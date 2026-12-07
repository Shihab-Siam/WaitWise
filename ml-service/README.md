# WaitWise TensorFlow Lite inference service

Separate Render Python web service. It loads the committed `.tflite` artifact once at startup and exposes authenticated `/predict` and `/health` endpoints.

## Render settings
- Runtime: Python 3
- Root directory: `ml-service`
- Build command: `pip install -r requirements.txt`
- Start command: `uvicorn app:app --host 0.0.0.0 --port $PORT`
- Environment variable: `ML_SERVICE_TOKEN` (set a long random secret)

Set the same `ML_SERVICE_TOKEN` on the existing Node backend and set `ML_SERVICE_URL` to the Python service's internal/private URL when available, otherwise its HTTPS service URL. Do not expose the token in the mobile app.

The model was trained on simulated data only. It is for demonstration/evaluation and is not validated for clinical or real-world accuracy. The model currently has no variation in `walk_in_extra_minutes`; the backend sends zero for that feature.
