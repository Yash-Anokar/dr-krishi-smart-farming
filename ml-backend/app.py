"""Dr. Krishi ML + IoT backend.

* /api/diagnose      leaf image  -> CNN disease prediction
* /api/sensor-data   ESP32 push  -> stores reading, runs fertilizer model,
                                    returns queued relay commands
* /api/control       web UI      -> queue a relay command for the ESP32
* /api/sensors/*     web UI      -> live + historical readings
"""
import os
import threading
import time

from dotenv import load_dotenv
from flask import Flask, jsonify, request
from flask_cors import CORS

load_dotenv()

import api_client  # noqa: E402
import disease_service  # noqa: E402
import fertilizer_service  # noqa: E402
import store  # noqa: E402

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 12 * 1024 * 1024  # 12 MB uploads
CORS(app, origins=os.getenv("ALLOWED_ORIGINS", "http://localhost:9002,http://localhost:3000").split(","))

DEVICE_API_KEY = os.getenv("DEVICE_API_KEY", "").strip()
OFFLINE_AFTER_SEC = 30

store.init()
print("Loading fertilizer model...")
fertilizer_service.warm_up()
if os.getenv("PRELOAD_DISEASE_MODEL", "1") == "1":
    threading.Thread(target=disease_service.load, daemon=True).start()  # don't block startup


def err(message, code=400):
    return jsonify({"status": "error", "message": message}), code


def _num(value, lo, hi):
    """Parse a sensor value; None when missing/invalid/out of range."""
    try:
        v = float(value)
    except (TypeError, ValueError):
        return None
    return v if lo <= v <= hi else None


# --------------------------------------------------------------------------
@app.get("/api/health")
def health():
    latest = store.latest_reading()
    return jsonify({
        "status": "ok",
        "disease_model_loaded": disease_service.is_loaded(),
        "device_online": bool(latest and latest["age_sec"] < OFFLINE_AFTER_SEC),
        "time": time.time(),
    })


@app.get("/api/options")
def options():
    return jsonify({**fertilizer_service.options(), "actuators": store.ACTUATORS})


# ------------------------------ vision ------------------------------------
@app.post("/api/diagnose")
def diagnose():
    try:
        if "image" in request.files:
            data = request.files["image"].read()
        else:
            body = request.get_json(silent=True) or {}
            uri = body.get("image") or body.get("photoDataUri")
            if not uri:
                return err("Send an 'image' file or a JSON 'image' data URI.")
            data = disease_service.decode_data_uri(uri)
        if not data:
            return err("Empty image.")
        return jsonify({"status": "success", **disease_service.predict(data)})
    except (ValueError, OSError) as exc:  # bad/undecodable image
        return err(f"Could not read the image: {exc}")
    except Exception as exc:  # noqa: BLE001
        app.logger.exception("diagnose failed")
        return err(str(exc), 500)


# ------------------------------ device ------------------------------------
def _decide_auto_actions(settings, moisture, relays):
    """Auto mode only drives the water pump. Fertilizer/pesticide dosing is
    always an explicit user action."""
    if settings["mode"] != "auto" or not settings["auto_water"] or moisture is None:
        return
    if moisture >= settings["moisture_low"] or relays.get("water"):
        return
    last = store.last_command_time("water")
    if last and time.time() - last < settings["water_cooldown_min"] * 60:
        return
    store.queue_command("water", True, settings["water_seconds"], source="auto")


@app.route("/api/sensor-data", methods=["POST"])
@app.route("/predict", methods=["POST"])  # legacy path used by the old firmware
def sensor_data():
    if DEVICE_API_KEY and request.headers.get("X-API-Key") != DEVICE_API_KEY:
        return err("Invalid or missing X-API-Key.", 401)
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return err("Body must be JSON.")

    settings = store.get_settings()
    n = _num(data.get("nitrogen"), 0, 3000)
    p = _num(data.get("phosphorus"), 0, 3000)
    k = _num(data.get("potassium"), 0, 3000)
    moisture = _num(data.get("moisture"), 0, 100)
    raw = data.get("moisture_raw")
    relays = data.get("relays") if isinstance(data.get("relays"), dict) else {}
    lat = _num(data.get("latitude"), -90, 90) or settings["latitude"]
    lon = _num(data.get("longitude"), -180, 180) or settings["longitude"]
    crop = data.get("crop") or settings["crop"]
    soil = data.get("soil") or settings["soil_color"]

    recommendation = None
    env = api_client.get_environmental_data(lat, lon)
    if None not in (n, p, k):
        try:
            recommendation = fertilizer_service.predict(
                n, p, k, env["ph_value"], env["temperature"], crop, soil)
            recommendation["inputs"] = {"crop": crop, "soil_color": soil,
                                        "temperature": env["temperature"], "ph": env["ph_value"]}
        except Exception as exc:  # noqa: BLE001
            app.logger.exception("fertilizer prediction failed")
            recommendation = {"error": str(exc)}

    store.add_reading(str(data.get("device_id", "esp32-1")), n, p, k, moisture,
                      raw if isinstance(raw, int) else None, relays, recommendation)
    _decide_auto_actions(settings, moisture, relays)

    return jsonify({
        "status": "success",
        "commands": store.pop_pending_commands(),
        "recommendation": recommendation,
        "environment": env,
        "mode": settings["mode"],
    })


@app.get("/api/sensors/latest")
def sensors_latest():
    latest = store.latest_reading()
    settings = store.get_settings()
    return jsonify({
        "status": "success",
        "reading": latest,
        "device_online": bool(latest and latest["age_sec"] < OFFLINE_AFTER_SEC),
        "settings": settings,
        "pending_commands": store.pending_count(),
        "recent_commands": store.recent_commands(8),
    })


@app.get("/api/sensors/history")
def sensors_history():
    limit = max(1, min(int(request.args.get("limit", 60)), 500))
    return jsonify({"status": "success", "readings": store.history(limit)})


# ------------------------------ control -----------------------------------
@app.post("/api/control")
def control():
    body = request.get_json(silent=True) or {}
    try:
        cmd = store.queue_command(
            body.get("actuator"), bool(body.get("on", True)), body.get("duration_sec"), source="user")
    except ValueError as exc:
        return err(str(exc))
    return jsonify({"status": "success", "command": cmd})


@app.route("/api/settings", methods=["GET", "POST"])
def settings():
    if request.method == "POST":
        body = request.get_json(silent=True) or {}
        clean = {}
        if body.get("mode") in ("auto", "manual"):
            clean["mode"] = body["mode"]
        if "auto_water" in body:
            clean["auto_water"] = bool(body["auto_water"])
        for key, lo, hi in (("moisture_low", 0, 100), ("water_seconds", 1, 3600),
                            ("water_cooldown_min", 1, 1440), ("latitude", -90, 90), ("longitude", -180, 180)):
            if key in body:
                v = _num(body[key], lo, hi)
                if v is None:
                    return err(f"{key} must be between {lo} and {hi}.")
                clean[key] = v
        opts = fertilizer_service.options()
        if "crop" in body:
            if body["crop"] not in opts["crops"]:
                return err(f"crop must be one of {opts['crops']}")
            clean["crop"] = body["crop"]
        if "soil_color" in body:
            if body["soil_color"] not in opts["soil_colors"]:
                return err(f"soil_color must be one of {opts['soil_colors']}")
            clean["soil_color"] = body["soil_color"]
        return jsonify({"status": "success", "settings": store.set_settings(clean)})
    return jsonify({"status": "success", "settings": store.get_settings()})


if __name__ == "__main__":
    port = int(os.getenv("PORT", "5000"))
    # debug reloader would load TensorFlow twice, so it is off unless asked for
    app.run(host="0.0.0.0", port=port, debug=os.getenv("FLASK_DEBUG") == "1", use_reloader=False, threaded=True)
