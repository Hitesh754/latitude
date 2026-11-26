import os
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Dict, List

import cv2
import numpy as np
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

try:
    from ultralytics import YOLO

    HAS_ULTRALYTICS = True
except ImportError:
    HAS_ULTRALYTICS = False

ROOT_DIR = Path(__file__).resolve().parent.parent
LEGACY_ML_DIR = ROOT_DIR / "Pothole-Vision-main-machine-learning"


class StandalonePotholeDetector:
    """Self-contained pothole detector (YOLOv8 when available, OpenCV fallback otherwise)."""

    def __init__(
        self,
        weights_path: str = "yolov8s.pt",
        conf_threshold: float = 0.40,
        iou_threshold: float = 0.45,
        device: str = "cpu",
    ):
        self.weights_path = weights_path
        self.conf_threshold = conf_threshold
        self.iou_threshold = iou_threshold
        self.device = device
        self.model = None
        self._clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
        self._load_model()

    def _load_model(self) -> None:
        if not HAS_ULTRALYTICS:
            return
        try:
            self.model = YOLO(self.weights_path)
        except Exception:
            try:
                self.model = YOLO("yolov8n.pt")
            except Exception:
                self.model = None

    def _preprocess(self, image: np.ndarray) -> np.ndarray:
        lab = cv2.cvtColor(image, cv2.COLOR_BGR2LAB)
        l_chan, a_chan, b_chan = cv2.split(lab)
        l_eq = self._clahe.apply(l_chan)
        merged = cv2.merge((l_eq, a_chan, b_chan))
        enhanced = cv2.cvtColor(merged, cv2.COLOR_LAB2BGR)
        return cv2.bilateralFilter(enhanced, 9, 75, 75)

    def detect(self, image: np.ndarray) -> Dict[str, Any]:
        orig_h, orig_w = image.shape[:2]
        processed = self._preprocess(image)
        detections: List[Dict[str, Any]] = []

        if self.model is not None:
            results = self.model.predict(
                source=processed,
                conf=self.conf_threshold,
                iou=self.iou_threshold,
                device=self.device,
                verbose=False,
            )
            for r in results:
                for box in r.boxes:
                    xyxy = box.xyxy[0].cpu().numpy().astype(int)
                    conf = float(box.conf[0].cpu().numpy())
                    cls_id = int(box.cls[0].cpu().numpy())
                    class_name = self.model.names.get(cls_id, "pothole")
                    detections.append(
                        {
                            "class_name": class_name,
                            "confidence": round(conf, 3),
                            "bbox": [
                                int(xyxy[0]),
                                int(xyxy[1]),
                                int(xyxy[2]),
                                int(xyxy[3]),
                            ],
                        }
                    )
        else:
            detections = self._heuristic_fallback(image)

        return {
            "detections": detections,
            "image_dimensions": {"height": orig_h, "width": orig_w},
        }

    def _heuristic_fallback(self, image: np.ndarray) -> List[Dict[str, Any]]:
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        blurred = cv2.GaussianBlur(gray, (7, 7), 0)
        _, thresh = cv2.threshold(blurred, 60, 255, cv2.THRESH_BINARY_INV)
        contours, _ = cv2.findContours(
            thresh, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE
        )
        h, w = image.shape[:2]
        min_area = (h * w) * 0.005
        max_area = (h * w) * 0.25

        results: List[Dict[str, Any]] = []
        for cnt in contours:
            area = cv2.contourArea(cnt)
            if min_area < area < max_area:
                x, y, bw, bh = cv2.boundingRect(cnt)
                results.append(
                    {
                        "class_name": "pothole",
                        "confidence": 0.55,
                        "bbox": [x, y, x + bw, y + bh],
                    }
                )
        return results


DETECTOR: StandalonePotholeDetector | None = None


@asynccontextmanager
async def lifespan(_app: FastAPI):
    global DETECTOR
    weights_env = os.getenv("MODEL_WEIGHTS", "yolov8s.pt")
    weights_candidate = LEGACY_ML_DIR / weights_env
    weights_path = (
        str(weights_candidate) if weights_candidate.exists() else weights_env
    )
    DETECTOR = StandalonePotholeDetector(
        weights_path=weights_path,
        conf_threshold=float(os.getenv("CONF_THRESHOLD", "0.40")),
        iou_threshold=float(os.getenv("IOU_THRESHOLD", "0.45")),
        device=os.getenv("DEVICE", "cpu"),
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
        "mode": "yolov8"
        if (DETECTOR and DETECTOR.model is not None)
        else "heuristic_fallback",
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
    result = DETECTOR.detect(bgr)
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
