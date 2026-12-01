"""Leaf-disease CNN inference (MobileNetV2, 38 PlantVillage classes)."""
import base64
import io
import os
import threading

os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "3")
os.environ.setdefault("TF_ENABLE_ONEDNN_OPTS", "0")

import numpy as np
from PIL import Image

from disease_classes import NUM_CLASSES, describe

MODEL_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "scopus_plant_disease_model.keras")
LOW_CONFIDENCE = 60.0  # percent

_model = None
_lock = threading.Lock()


def load():
    """Load the Keras model once (lazy, thread-safe)."""
    global _model
    with _lock:
        if _model is None:
            import tensorflow as tf  # imported late: slow, and optional for sensor-only use

            _model = tf.keras.models.load_model(MODEL_PATH, compile=False)
            out = _model.output_shape[-1]
            if out != NUM_CLASSES:
                raise RuntimeError(f"Model has {out} outputs but disease_classes.py lists {NUM_CLASSES}")
    return _model


def is_loaded() -> bool:
    return _model is not None


def _to_image(data: bytes) -> Image.Image:
    img = Image.open(io.BytesIO(data))
    return img.convert("RGB")  # drops alpha channel of PNGs, handles grayscale


def decode_data_uri(data_uri: str) -> bytes:
    if "," not in data_uri:
        raise ValueError("Invalid data URI")
    return base64.b64decode(data_uri.split(",", 1)[1])


def predict(image_bytes: bytes) -> dict:
    model = load()
    img = _to_image(image_bytes).resize((224, 224))
    # The model's MobileNetV2 backbone does its own rescaling, so it expects
    # raw 0-255 pixels. (Dividing by 255 collapses every image to one class.)
    arr = np.asarray(img, dtype="float32")[None, ...]
    with _lock:
        probs = model.predict(arr, verbose=0)[0]

    order = np.argsort(probs)[::-1]
    best = int(order[0])
    confidence = float(probs[best]) * 100
    result = describe(best)
    result["confidence"] = round(confidence, 2)
    result["low_confidence"] = confidence < LOW_CONFIDENCE
    result["top3"] = [
        {**describe(int(i)), "confidence": round(float(probs[i]) * 100, 2)} for i in order[:3]
    ]
    return result
