# IndiaRoad HUD — Crowdsourced Road-Hazard Navigation

A mobile-first, automotive dark-first **crowdsourced road-hazard navigation** web application (inspired by IndiaRoad Map, Waze, and Apple Maps night driving HUD) built with **React 19, TypeScript, Vite, Tailwind CSS v4, MapLibre GL JS, Framer Motion, and FastAPI**. Runs with **zero external API keys**.

---

## Key Features

- **State-Driven Navigation Flow (`idle` → `planning` → `preview` → `navigating`)**
  - **Explore Mode (`idle`)**: Clean map with live GPS blue dot, local hazard markers, and a floating **"Where to?"** search pill.
  - **Route Planner (`planning`)**: Free live place autocomplete via **Komoot Photon API**, Start/Destination swap, **"Pick on map"** with reverse geocoding, and an optional **Demo Gurugram Route** preset.
  - **Multi-Route Preview (`preview`)**: Real driving routes & alternatives from **OSRM**, clickable alternative routes, procedurally snapped route hazards, **Start Navigation (Real GPS)**, and **Simulate Drive (60fps)**.
  - **Active Navigation (`navigating`)**: 3D tilted driving perspective (`pitch: 52`), directional chevron with heading cone, real OSRM turn-by-turn maneuver banner, and an **End** button.
- **Live GPS Service**
  - Dedicated `gpsService` (`navigator.geolocation.watchPosition`) with live accuracy indicator (`GPS ±Xm`), automatic bearing/speed fallback, and one-tap **Locate / Refresh** controls.
- **AI Pothole Detection & Photo Verification**
  - Tapping **Pothole** in the **Report (`+`)** sheet opens the **AI Pothole Reporter** (Take Photo or Choose from Gallery).
  - Client-side `<canvas>` compression (`1024px` max), `240px` thumbnail generation, and **EXIF GPS** extraction (`exifr`).
  - Local **FastAPI** microservice (`ml-backend/server.py`) powered by `Pothole-Vision-main-machine-learning` (`PotholeDetector` with YOLOv8s / OpenCV contour fallback) returning normalized bounding boxes, confidence, and inference time.
  - Interactive SVG bounding-box overlay, **"Place Verified Pothole Pin"**, emerald-accented AI-verified map pins, and a **Hazard Detail Popover** on tap.
- **Phone Jolt Sensor Simulator**
  - Floating **Simulate Jolt** control with live Z-axis (`a_z`) accelerometer waveform sparkline, haptic vibration, synthesized Web Audio chime, and automatic pothole pin drop.
- **Automotive HUD, Profiles & OLED Battery Saver**
  - 60fps MapLibre GL JS rendering with OpenFreeMap Dark/Light basemap toggle (`style.load` layer persistence).
  - Dynamic proximity hazard alerts (`max(100m, v·10s)` / `max(200m, v·15s)`), Web Speech voice warnings, **"Not there?"** crowd-downvoting, Car/Bike sensitivity profiles (`localStorage`), and a pure `#000000` **OLED Battery Saver** mode.

---

## How to Run (3 Terminals)

### Prerequisites
- **Node.js** (v18+) & **npm**
- **Python** (3.10+)

Install dependencies once:
```powershell
npm install
pip install -r ml-backend/requirements.txt
```

### Terminal 1 — ML Pothole Detection Server
```powershell
npm run ml:dev
```
*(Starts FastAPI on `http://0.0.0.0:8000` · Health check: `GET /api/health`)*

### Terminal 2 — Frontend Vite App
```powershell
npm run dev
```
*(Starts Vite with `/api` proxy to `:8000`)*

### Terminal 3 — Run on Mobile Phone

**Option A: Android via USB (Recommended — enables Real GPS, Camera & Haptics)**  
*(Enable USB Debugging on your phone and connect via USB)*
```powershell
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" reverse tcp:5173 tcp:5173
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" shell am start -a android.intent.action.VIEW -d "http://localhost:5173/"
```

**Option B: Any Phone over Wi-Fi (HTTPS Tunnel)**
```powershell
npx localtunnel --port 5173
```
Open the generated `https://` URL on your phone.

---

## 👥 Project Team & Mentorship

**Supervisor:** Dr. M. Suresh *(Faculty Mentor, EPICS Program)*

**Team Members:**
- Kevin George
- Hitesh Chaudhary
- Parth Jangir
- Shrisai Kolkondi
- Ishika Mittal
- Darsana Shaji
