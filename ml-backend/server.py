import os
import sys
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import List

import cv2
import numpy as np
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

ROOT_DIR = Path(__file__).resolve().parent.parent
ML_DIR = ROOT_DIR / "Pothole-Vision-main-machine-learning"
if str(ML_DIR) not in sys.path:
    sys.path.insert(0, str(ML_DIR))

from src.model import PotholeDetector  # noqa: E402

DETECTOR: PotholeDetector | None = None


@asynccontextmanager
async def lifespan(_app: FastAPI):
    global DETECTOR
    weights_env = os.getenv("MODEL_WEIGHTS", "yolov8s.pt")
    weights_candidate = ML_DIR / weights_env
    weights_path = str(weights_candidate) if weights_candidate.exists() else weights_env
    device = os.getenv("DEVICE", "cpu")
    DETECTOR = PotholeDetector(
        weights_path=weights_path,
        conf_threshold=float(os.getenv("CONF_THRESHOLD", "0.40")),
        iou_threshold=float(os.getenv("IOU_THRESHOLD", "0.45")),
        device=device,
        use_preprocessing=True,
    )
    yield
    DETECTOR = None


app = FastAPI(
    title="IndiaRoad AI Pothole Detection Service",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "modelLoaded": DETECTOR is not None and DETECTOR.model is not None,
        "mode": "yolov8" if (DETECTOR and DETECTOR.model is not None) else "heuristic_fallback",
        "weightsPath": DETECTOR.weights_path if DETECTOR else None,
    }


@app.post("/api/detect-pothole")
async def detect_pothole(image: UploadFile = File(...)):
    if DETECTOR is None:
        raise HTTPException(status_code=503, detail="Detector not initialized")

    contents = await image.read()
    if not contents:
        raise HTTPException(status_code=400, detail="Empty image upload")

    nparr = np.frombuffer(contents, np.uint8)
    bgr = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    if bgr is None:
        raise HTTPException(status_code=400, detail="Invalid image format")

    t0 = time.perf_counter()
    result = DETECTOR.detect(bgr, return_annotated=False)
    inference_ms = round((time.perf_counter() - t0) * 1000, 1)

    dims = result.get("image_dimensions", {})
    img_h = max(1, int(dims.get("height", bgr.shape[0])))
    img_w = max(1, int(dims.get("width", bgr.shape[1])))

    boxes: List[dict] = []
    max_conf = 0.0

    for det in result.get("detections", []):
        x1, y1, x2, y2 = det.get("bbox", [0, 0, 0, 0])
        conf = float(det.get("confidence", 0.0))
        label = str(det.get("class_name", "pothole")).capitalize()
        max_conf = max(max_conf, conf)

        nx = max(0.0, min(1.0, x1 / img_w))
        ny = max(0.0, min(1.0, y1 / img_h))
        nw = max(0.0, min(1.0 - nx, (x2 - x1) / img_w))
        nh = max(0.0, min(1.0 - ny, (y2 - y1) / img_h))

        boxes.append(
            {
                "x": round(nx, 4),
                "y": round(ny, 4),
                "w": round(nw, 4),
                "h": round(nh, 4),
                "confidence": round(conf, 4),
                "label": label,
            }
        )

    detected = len(boxes) > 0
    return {
        "detected": detected,
        "confidence": round(max_conf, 4),
        "count": len(boxes),
        "boxes": boxes,
        "inferenceMs": inference_ms,
    }
