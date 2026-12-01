"""Environmental data: ambient weather + estimated soil temperature / pH.

Uses Open-Meteo (free, no API key). If OPENWEATHER_API_KEY is set it is used
instead. Any network failure returns safe defaults so the device loop never
breaks.
"""
import datetime
import os
import time

import requests

DEFAULT_PH = 7.2  # Nagpur black-cotton soil baseline (no pH probe fitted)
FALLBACK = {"temperature": 28.5, "humidity": 65, "ph_value": 7.0, "source": "fallback"}

_cache = {}
CACHE_SECONDS = 600  # weather barely changes; avoids a web call per sensor push


def _fetch_air(lat: float, lon: float):
    key = os.getenv("OPENWEATHER_API_KEY", "").strip()
    if key:
        r = requests.get(
            "https://api.openweathermap.org/data/2.5/weather",
            params={"lat": lat, "lon": lon, "appid": key, "units": "metric"},
            timeout=4,
        )
        r.raise_for_status()
        j = r.json()
        return float(j["main"]["temp"]), float(j["main"]["humidity"]), "openweathermap"
    r = requests.get(
        "https://api.open-meteo.com/v1/forecast",
        params={"latitude": lat, "longitude": lon, "current": "temperature_2m,relative_humidity_2m"},
        timeout=4,
    )
    r.raise_for_status()
    cur = r.json()["current"]
    return float(cur["temperature_2m"]), float(cur["relative_humidity_2m"]), "open-meteo"


def get_environmental_data(lat: float, lon: float) -> dict:
    cache_key = (round(lat, 2), round(lon, 2))
    hit = _cache.get(cache_key)
    if hit and time.time() - hit[0] < CACHE_SECONDS:
        return hit[1]
    try:
        air_temp, humidity, source = _fetch_air(lat, lon)
        hour = datetime.datetime.now().hour
        # Soil lags air temperature: cooler by day, warmer at night
        soil_temp = air_temp - 2.0 if 6 <= hour < 18 else air_temp + 3.0
        data = {
            "temperature": round(soil_temp, 2),
            "air_temperature": round(air_temp, 2),
            "humidity": humidity,
            "ph_value": DEFAULT_PH,
            "source": source,
        }
        _cache[cache_key] = (time.time(), data)
        return data
    except Exception as exc:  # noqa: BLE001
        print(f"[weather] fallback used: {type(exc).__name__}")
        data = dict(FALLBACK)
        # remember the failure for 60 s so the ESP32 isn't kept waiting on timeouts
        _cache[cache_key] = (time.time() - CACHE_SECONDS + 60, data)
        return data
