"""Train and evaluate a TensorFlow Lite wait-time regression model.

The input CSV is synthetic. Metrics describe only this simulated test split.
Run with Python 3.11 in a clean virtual environment.
"""
from __future__ import annotations
import csv
import json
from pathlib import Path
import numpy as np
import tensorflow as tf

ROOT = Path(__file__).resolve().parent
CSV_PATH = ROOT / "data" / "synthetic_wait_times.csv"
MODEL_PATH = ROOT / "waitwise_wait_time.tflite"
METRICS_PATH = ROOT / "evaluation.json"
SCALER_PATH = ROOT / "normalization.json"
FEATURES = [
    "people_ahead", "avg_service_minutes", "current_delay_minutes",
    "walk_in_extra_minutes", "is_night_shift",
]
TARGET = "actual_wait_minutes"


def load_rows():
    with CSV_PATH.open(newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    rows.sort(key=lambda r: r["sample_date"])
    x = np.asarray([[float(r[k]) for k in FEATURES] for r in rows], dtype=np.float32)
    y = np.asarray([float(r[TARGET]) for r in rows], dtype=np.float32).reshape(-1, 1)
    dates = np.asarray([r["sample_date"] for r in rows])
    # Time-ordered holdout: newest 20% of dates are never used for training.
    cutoff = np.quantile(np.arange(len(dates)), 0.8)
    split_date = dates[int(cutoff)]
    train_mask = dates < split_date
    test_mask = ~train_mask
    if train_mask.sum() < 100 or test_mask.sum() < 100:
        raise RuntimeError("Not enough rows for a meaningful train/test split.")
    return x[train_mask], y[train_mask], x[test_mask], y[test_mask]


def main():
    tf.keras.utils.set_random_seed(20261207)
    x_train, y_train, x_test, y_test = load_rows()
    mean = x_train.mean(axis=0)
    std = x_train.std(axis=0)
    std[std < 1e-6] = 1.0
    x_train_n = (x_train - mean) / std
    x_test_n = (x_test - mean) / std

    model = tf.keras.Sequential([
        tf.keras.layers.Input(shape=(len(FEATURES),), name="queue_features"),
        tf.keras.layers.Dense(32, activation="relu"),
        tf.keras.layers.Dense(16, activation="relu"),
        tf.keras.layers.Dense(1, activation="relu", name="predicted_wait_minutes"),
    ])
    model.compile(optimizer=tf.keras.optimizers.Adam(learning_rate=0.001), loss="mse", metrics=["mae"])
    stop = tf.keras.callbacks.EarlyStopping(monitor="val_loss", patience=12, restore_best_weights=True)
    model.fit(
        x_train_n, y_train, validation_split=0.15, epochs=150, batch_size=64,
        callbacks=[stop], verbose=2,
    )

    pred = model.predict(x_test_n, verbose=0).reshape(-1)
    actual = y_test.reshape(-1)
    baseline = np.maximum(
        0.0,
        x_test[:, 0] * x_test[:, 1] + x_test[:, 2] + x_test[:, 3],
    )
    mae = float(np.mean(np.abs(actual - pred)))
    rmse = float(np.sqrt(np.mean(np.square(actual - pred))))
    baseline_mae = float(np.mean(np.abs(actual - baseline)))
    baseline_rmse = float(np.sqrt(np.mean(np.square(actual - baseline))))

    converter = tf.lite.TFLiteConverter.from_keras_model(model)
    converter.optimizations = [tf.lite.Optimize.DEFAULT]
    tflite_model = converter.convert()
    MODEL_PATH.write_bytes(tflite_model)
    SCALER_PATH.write_text(json.dumps({
        "features": FEATURES,
        "mean": mean.tolist(),
        "std": std.tolist(),
        "target": TARGET,
        "units": "minutes",
    }, indent=2), encoding="utf-8")
    metrics = {
        "model": "WaitWise TensorFlow Lite wait-time regressor",
        "dataset": "synthetic_wait_times.csv",
        "data_source": "SIMULATED_NOT_REAL_PATIENT_DATA",
        "training_rows": int(len(x_train)),
        "test_rows": int(len(x_test)),
        "real_training_samples": 0,
        "test_mae_minutes": round(mae, 3),
        "test_rmse_minutes": round(rmse, 3),
        "queue_baseline_mae_minutes": round(baseline_mae, 3),
        "queue_baseline_rmse_minutes": round(baseline_rmse, 3),
        "beats_baseline_mae": bool(mae < baseline_mae),
        "interpretation": "Metrics apply only to simulated evaluation data; they are not real-clinic accuracy.",
    }
    METRICS_PATH.write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    print(json.dumps(metrics, indent=2))
    print(f"TFLite model saved: {MODEL_PATH}")


if __name__ == "__main__":
    main()
