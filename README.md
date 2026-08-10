# NEON MATRIX // Real-Time AI Hand Tracking & Neon Gesture Visualizer

A futuristic browser-based computer vision web application that uses your webcam to detect and track up to 2 hands in real time. It renders dynamic glowing neon laser webs between hand landmarks, fingertip cross-connections, particle trails, and interactive cyberpunk HUD telemetry with real-time gesture recognition.

---

## 🚀 Features

- **Real-Time 2-Hand Tracking**: Uses Google MediaPipe Hands to track all 21 joint landmarks per hand simultaneously.
- **Webcam Mirroring & Controls**: Live webcam feed rendered with horizontal mirroring, start/stop toggle buttons, and permission fallback overlays.
- **Inter-Hand Neon Laser Matrix**:
  - Direct fingertip cross-connections (`Thumb -> Thumb`, `Index -> Index`, `Middle -> Middle`, `Ring -> Ring`, `Pinky -> Pinky`).
  - Geometric cross-hand web matrix linking nearby landmarks.
  - Single-hand internal pentagram energy starburst fallback.
- **Dynamic HSL Spectrum & Themes**: Smooth color cycling over time with selectable themes (Rainbow Spectrum, Cyberpunk Cyan, Neon Magenta, Solar Plasma, Matrix Green).
- **Fingertip Particle Spark Engine**: Physics-based neon spark particles spawning at active fingertips.
- **Real-Time Gesture Classifier**: Detects `Open Palm`, `Fist`, `Pointing`, `Victory / Peace`, `Thumbs Up`, and `Rock / Horns` with HUD confidence scores.
- **Futuristic Cyberpunk HUD**: Glassmorphic UI panels with live FPS diagnostic meter, latency tracker, status indicators, and smoothing sliders.

---

## 📂 Project Structure

```
/
├── index.html        # Main HTML5 UI markup, HUD overlays, & CDN script imports
├── style.css         # Cyberpunk dark theme, glassmorphism, responsive styles
├── script.js         # Core MediaPipe integration, Canvas visual engine & gesture classifier
└── README.md         # Technical documentation & usage instructions
```

---

## 🛠️ How to Run

Because modern web browsers require a **Secure Context** (HTTPS or `localhost`) to grant webcam access (`navigator.mediaDevices.getUserMedia`), run the application using any simple local HTTP server:

### Option A: Python (Built-in)
```bash
# In the project directory, run:
python -m http.server 8000
```
Then open [http://localhost:8000](http://localhost:8000) in Chrome or Edge.

### Option B: Node.js / npx
```bash
# In the project directory, run:
npx serve .
```
Then open the provided `http://localhost:3000` URL in Chrome.

### Option C: VS Code Live Server Extension
Right-click `index.html` in VS Code and select **"Open with Live Server"**.

---

## 🔑 Browser Permissions Required

- **Webcam Access**: When you click **START CAMERA**, the browser will prompt for camera access. Click **Allow**.

---

## 📦 Dependencies & CDNs Used

No local `npm install` or backend required! The app imports the following light CDN resources directly:

1. **Google MediaPipe Hands**:
   - `https://cdn.jsdelivr.net/npm/@mediapipe/hands/hands.js`
   - Dynamically loads model binary assets from `cdn.jsdelivr.net`.
2. **Google MediaPipe Camera Utils**:
   - `https://cdn.jsdelivr.net/npm/@mediapipe/camera_utils/camera_utils.js`
3. **Google Fonts**:
   - `Orbitron`, `Rajdhani`, and `Share Tech Mono` for sci-fi HUD typography.

---

## 🧠 How Hand Tracking Works

1. **Camera Feed Capture**: The browser's `navigator.mediaDevices.getUserMedia` streams video frames into an invisible `<video>` element.
2. **MediaPipe Inference**: `MediaPipe Hands` processes each frame on the GPU via WebGL/WASM to locate 3D hand bounding boxes and extract 21 keypoint landmarks per hand in real-time.
3. **LERP Noise Smoothing**: Raw keypoints are filtered through Exponential Moving Average (LERP) algorithms to eliminate camera jitter while maintaining high responsiveness.
4. **Gesture Analysis**: Relative Euclidean distances between fingertip keypoints (4, 8, 12, 16, 20), joint MCP bases (2, 5, 9, 13, 17), and the wrist (0) are evaluated against geometric heuristics to classify gestures instantly.
5. **Canvas Visual Engine**: The HTML5 Canvas context applies additive blending (`globalCompositeOperation = 'lighter'`), shadow blur bloom, and particle updates to render the neon matrix at 60 FPS.
