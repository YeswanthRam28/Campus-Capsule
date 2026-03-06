# 🛰️ CampusCapsule: Tactical Incident Intelligence

CampusCapsule is a high-tech, real-time campus safety and incident management engine. It combines computer vision, biometric authentication, live geospatial tracking, and a premium intelligence dashboard to provide a unified command center for campus security and volunteer responders.

## 🚀 Key Features

### 📡 Tactical Command Dashboard (SOC-grade UI)
- **3-Column HUD**: A highly organized, premium interface dividing responsibilities into Tactical Communications, Center Workspace (Map/Feed), and Active Sensors/Network Topology.
- **Surveillance Analytics**: A dynamic **Tactical Radar (Spider Graph)** synthesizing metrics across Vision, Audio, Security, Personnel, and Infrastructure.
- **Live Ops Command**: Role-based access delivering Global Controls to Admins, Sector Feeds to Volunteers, and a one-click Emergency Form to Students.

### 🛡️ AI Sentinel (Multimodal Incident Analysis)
- **Local Vision**: Powered by **YOLOv11** for object detection, weapon identification, and crowd density anomaly detection.
- **Audio Intelligence**: Employs **AST (Audio Spectrogram Transformer)** (`ast-finetuned-audioset` from Hugging Face) to detect screams, alarms, and gunfire in real-time.
- **Multimodal Fusion Engine**: Detects the overriding incident type based on disparate signals (e.g. `CROWD_PANIC`, `FIRE`, `WEAPON_THREAT`) and synthesizes them into actionable dispatch orders.
- **Local AI Execution**: Heavy lifting object and audio anomaly detection runs fully locally without requiring external cloud inference.

### 🎙️ Encrypted Tactical Comms
- **Walkie-Talkie Protocol**: Push-to-Talk (PTT) voice communication powered by true low-latency **FastAPI WebSockets**.
- **Cross-Node Subnet**: Allows Admins and Volunteers to communicate directly and deploy faster.

### 🧬 Biometric Sentinel (Face Auth)
- **Secure Access**: Zero-knowledge facial verification for high-clearance access.
- **Edge Enrollment**: Users can register their biometric profile directly from the dashboard.
- **Double-Layer Auth**: Combines standard credentials with visual feature mapping for high-security areas.

## 🛠️ Tech Stack

- **Frontend**: React, Vite, Tailwind CSS, Framer Motion, Lucide React, Recharts/Custom SVGs.
- **Backend**: FastAPI, Python, Uvicorn, WebSockets.
- **AI/ML**: YOLOv11 (Vision), AST Transformer (Audio), Custom Fusion Rules, Google Gemini 2.5 Flash (Situational Cognitive Analysis).
- **Database / Logic**: In-memory optimized queues (demo ready) & SQLite/Postgres schemas.
- **Tracking**: HTML5 Geolocation API & Leaflet Integration.

## 🏁 Getting Started

### Prerequisites
- Python 3.10+
- Node.js 18+
- Google Gemini API Key

### Backend Setup
1. `cd backend`
2. `python -m venv venv`
3. Activate the venv: `.\venv\Scripts\Activate.ps1` (Windows)
4. `pip install -r requirements.txt`
5. Create a `.env` file in the root backend directory with `GEMINI_API_KEY=your_key_here`.
6. Start the backend: `uvicorn main:app --reload --host 0.0.0.0 --port 8000`

### Frontend Setup
1. `cd frontend`
2. `npm install`
3. `npm run dev`
4. Visit `http://localhost:3000`

## 🛡️ Security Protocols
- JWT-based authentication.
- Scoped access controls (Admin, Volunteer, Student).
- Encrypted biometric storage (Base64 Anchors).

---
*Built for ensuring a safer campus through Tactical AI.*
