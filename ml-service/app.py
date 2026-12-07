import json
import os
import threading
from pathlib import Path
from typing import Annotated

import numpy as np
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field
from ai_edge_litert.interpreter import Interpreter

BASE_DIR = Path(__file__).resolve().parent
MODEL_DIR = BASE_DIR / "model"

MODEL_PATH = MODEL_DIR / "waitwise_wait_time.tflite"
NORMALIZATION_PATH = MODEL_DIR / "normalization.json"
EVALUATION_PATH = MODEL_DIR / "evaluation.json"

TOKEN = os.environ.get("ML_SERVICE_TOKEN", "")

FEATURES = [
    "people_ahead",
    "avg_service_minutes",
    "current_delay_minutes",
    "walk_in_extra_minutes",
    "is_night_shift",
]

app = FastAPI(
    title="WaitWise TensorFlow Lite Inference",
    version="1.1.0",
)

interpreter = None
input_index = None
output_index = None

feature_mean = None
feature_std = None
evaluation = {}

model_lock = threading.Lock()


class PredictionInput(BaseModel):
    people_ahead: float = Field(ge=0, le=100)
    avg_service_minutes: float = Field(ge=0, le=180)
    current_delay_minutes: float = Field(ge=0, le=600)
    walk_in_extra_minutes: float = Field(ge=0, le=180)
    is_night_shift: int = Field(ge=0, le=1)


@app.on_event("startup")
def load_model():
    global interpreter, input_index, output_index
    global feature_mean, feature_std, evaluation

    if not MODEL_PATH.exists():
        raise RuntimeError(f"TFLite model not found: {MODEL_PATH}")

    if not NORMALIZATION_PATH.exists():
        raise RuntimeError(
            f"Normalization file not found: {NORMALIZATION_PATH}"
        )

    if not EVALUATION_PATH.exists():
        raise RuntimeError(
            f"Evaluation file not found: {EVALUATION_PATH}"
        )

    with NORMALIZATION_PATH.open("r", encoding="utf-8") as handle:
        normalization = json.load(handle)

    if normalization.get("features") != FEATURES:
        raise RuntimeError("Normalization feature order does not match model inputs.")

    feature_mean = np.array(normalization["mean"], dtype=np.float32)
    feature_std = np.array(normalization["std"], dtype=np.float32)

    if feature_mean.shape != (5,) or feature_std.shape != (5,):
        raise RuntimeError("Invalid normalization dimensions.")

    if not np.all(np.isfinite(feature_mean)):
        raise RuntimeError("Invalid normalization means.")

    if not np.all(np.isfinite(feature_std)) or np.any(feature_std <= 0):
        raise RuntimeError("Invalid normalization standard deviations.")

    with EVALUATION_PATH.open("r", encoding="utf-8") as handle:
        evaluation = json.load(handle)

    interpreter = Interpreter(
        model_path=str(MODEL_PATH),
        num_threads=1,
    )

    interpreter.allocate_tensors()

    input_details = interpreter.get_input_details()[0]
    output_details = interpreter.get_output_details()[0]

    input_index = input_details["index"]
    output_index = output_details["index"]

    if tuple(input_details["shape"]) != (1, 5):
        raise RuntimeError(
            f"Unexpected model input shape: {input_details['shape']}"
        )


@app.get("/health")
def health():
    ready = (
        interpreter is not None
        and feature_mean is not None
        and feature_std is not None
    )

    return {
        "status": "ok" if ready else "not_ready",
        "model": "waitwise_wait_time.tflite",
        "normalization_loaded": feature_mean is not None,
    }


@app.post("/predict")
def predict(
    payload: PredictionInput,
    x_ml_token: Annotated[str | None, Header()] = None,
):
    if not TOKEN or x_ml_token != TOKEN:
        raise HTTPException(status_code=401, detail="Unauthorized")

    if interpreter is None or feature_mean is None or feature_std is None:
        raise HTTPException(
            status_code=503,
            detail="Model or normalization is not loaded",
        )

    vector = np.array([[
        payload.people_ahead,
        payload.avg_service_minutes,
        payload.current_delay_minutes,
        payload.walk_in_extra_minutes,
        payload.is_night_shift,
    ]], dtype=np.float32)

    # Apply the exact normalization used during model training.
    normalized_vector = (vector - feature_mean) / feature_std

    with model_lock:
        interpreter.set_tensor(input_index, normalized_vector)
        interpreter.invoke()

        value = float(
            interpreter.get_tensor(output_index).reshape(-1)[0]
        )

    return {
        "predicted_minutes": max(0.0, value),
        "model": "TensorFlow Lite",
        "data_status": "SIMULATED_NOT_REAL_PATIENT_DATA",
        "evaluation": {
            "model_mae_minutes": evaluation.get("test_mae_minutes"),
            "baseline_mae_minutes": evaluation.get(
                "queue_baseline_mae_minutes"
            ),
            "beats_baseline_mae": evaluation.get("beats_baseline_mae"),
            "real_training_samples": evaluation.get("real_training_samples", 0),
            "real_world_validated": False,
        },
    }
