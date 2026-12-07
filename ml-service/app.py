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
MODEL_PATH = BASE_DIR / "model" / "waitwise_wait_time.tflite"
EVALUATION_PATH = BASE_DIR / "model" / "evaluation.json"
TOKEN = os.environ.get("ML_SERVICE_TOKEN", "")

app = FastAPI(title="WaitWise TensorFlow Lite Inference", version="1.0.0")
interpreter = None
input_index = None
output_index = None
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
    if not MODEL_PATH.exists():
        raise RuntimeError(f"TFLite model not found: {MODEL_PATH}")
    interpreter = Interpreter(model_path=str(MODEL_PATH), num_threads=1)
    interpreter.allocate_tensors()
    input_index = interpreter.get_input_details()[0]["index"]
    output_index = interpreter.get_output_details()[0]["index"]

@app.get("/health")
def health():
    return {"status": "ok" if interpreter is not None else "not_ready", "model": "waitwise_wait_time.tflite"}

@app.post("/predict")
def predict(payload: PredictionInput, x_ml_token: Annotated[str | None, Header()] = None):
    if not TOKEN or x_ml_token != TOKEN:
        raise HTTPException(status_code=401, detail="Unauthorized")
    if interpreter is None:
        raise HTTPException(status_code=503, detail="Model is not loaded")
    vector = np.array([[
        payload.people_ahead,
        payload.avg_service_minutes,
        payload.current_delay_minutes,
        payload.walk_in_extra_minutes,
        payload.is_night_shift,
    ]], dtype=np.float32)
    with model_lock:
        interpreter.set_tensor(input_index, vector)
        interpreter.invoke()
        value = float(interpreter.get_tensor(output_index).reshape(-1)[0])
    evaluation = {}
    if EVALUATION_PATH.exists():
        with EVALUATION_PATH.open("r", encoding="utf-8") as handle:
            evaluation = json.load(handle)
    return {
        "predicted_minutes": max(0.0, value),
        "model": "TensorFlow Lite",
        "data_status": "SIMULATED_NOT_REAL_PATIENT_DATA",
        "evaluation": {
            "model_mae_minutes": evaluation.get("model_mae_minutes"),
            "baseline_mae_minutes": evaluation.get("baseline_mae_minutes"),
            "mae_improvement_percent": evaluation.get("mae_improvement_percent"),
            "real_world_validated": False,
        },
    }
