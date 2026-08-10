/* ==========================================================================
   NEON MATRIX - HIGH-PERFORMANCE 60 FPS AI TRACKING ENGINE v3.2
   ========================================================================== */

class NeonHandVisualizer {
  constructor() {
    // DOM Handles
    this.video = document.getElementById('webcam-video');
    this.canvas = document.getElementById('output-canvas');
    this.ctx = this.canvas.getContext('2d');

    // MediaPipe & Processing Locks
    this.hands = null;
    this.isCameraActive = false;
    this.isProcessingFrame = false;
    this.animFrameId = null;

    // Smoothed Landmarks (LERP) & Tracking History
    this.smoothedHands = [];
    this.targetHands = [];
    this.prevLandmarks = [];

    // Aspect Ratio & Layout Metrics
    this.renderParams = { renderW: 0, renderH: 0, offsetX: 0, offsetY: 0 };

    // Diagnostics & FPS Counter
    this.fps = 0;
    this.frameCount = 0;
    this.lastFpsUpdate = performance.now();
    this.latency = 0;

    // Particle & Laser Animation Timers
    this.particles = [];
    this.laserPulseOffset = 0;
    this.hueShift = 0;

    // Toggles & Settings
    this.config = {
      neonWeb: true,
      skeleton: true,
      hudLabels: true,
      trails: true,
      particles: true,
      smoothing: 0.75,
      modelComplexity: 0, // 0 = Lite (Ultra Fast 60 FPS), 1 = Full
      theme: 'spectrum'
    };

    // Color Palette Definitions
    this.themes = {
      spectrum: ['#00f3ff', '#ff007f', '#ffe600', '#00ff66', '#b026ff'],
      cyan: ['#00f3ff', '#0099ff', '#00ffff', '#80efff', '#0066ff'],
      magenta: ['#ff007f', '#ff00cc', '#ff3399', '#cc00ff', '#ff66b2'],
      solar: ['#ffe600', '#ff6600', '#ff3300', '#ffaa00', '#ffff66'],
      matrix: ['#00ff66', '#00cc44', '#33ff88', '#99ffb3', '#00ff00']
    };

    // MediaPipe Hand Bone Connections
    this.handConnections = [
      [0, 1], [0, 5], [0, 9], [0, 13], [0, 17],
      [1, 2], [2, 3], [3, 4],
      [5, 6], [6, 7], [7, 8],
      [9, 10], [10, 11], [11, 12],
      [13, 14], [14, 15], [15, 16],
      [17, 18], [18, 19], [19, 20],
      [5, 9], [9, 13], [13, 17]
    ];

    // Fingertip Indices
    this.fingertips = [4, 8, 12, 16, 20];

    // Current Handedness Cache
    this.cachedHandedness = [];

    // Init UI & Check Protocol
    this.initUI();
    this.resizeCanvas();
    window.addEventListener('resize', () => this.resizeCanvas());

    // Check Protocol Context
    this.checkProtocolContext();

    // Load MediaPipe Engine
    this.initMediaPipe();
  }

  /* ------------------------------------------------------------------------
     1. UI INITIALIZATION & EVENT BINDINGS
     ------------------------------------------------------------------------ */
  initUI() {
    this.btnStart = document.getElementById('btn-start');
    this.btnStop = document.getElementById('btn-stop');
    this.toggleNeon = document.getElementById('toggle-neon');
    this.toggleSkeleton = document.getElementById('toggle-skeleton');
    this.toggleHudLabels = document.getElementById('toggle-hud-labels');
    this.toggleTrails = document.getElementById('toggle-trails');
    this.toggleParticles = document.getElementById('toggle-particles');
    this.inputSensitivity = document.getElementById('input-sensitivity');
    this.selectModel = document.getElementById('select-model');
    this.selectTheme = document.getElementById('select-theme');
    
    // Telemetry Outlets
    this.valStatus = document.getElementById('val-status');
    this.valHands = document.getElementById('val-hands');
    this.valGesture = document.getElementById('val-gesture');
    this.valHandType = document.getElementById('val-hand-type');
    this.valConfidence = document.getElementById('val-confidence');
    this.valConfidenceBar = document.getElementById('val-confidence-bar');
    this.valFps = document.getElementById('val-fps');
    this.valTracking = document.getElementById('val-tracking');
    this.valLatency = document.getElementById('val-latency');
    this.toastText = document.getElementById('toast-text');
    this.statusIndicator = document.getElementById('status-indicator');

    // Modals
    this.modalError = document.getElementById('modal-error');
    this.modalTitle = document.getElementById('modal-title');
    this.modalMsg = document.getElementById('modal-msg');
    this.btnModalDismiss = document.getElementById('btn-modal-dismiss');

    // Bind Core Trigger Buttons
    this.btnStart.addEventListener('click', () => this.startCamera());
    this.btnStop.addEventListener('click', () => this.stopCamera());
    this.btnModalDismiss.addEventListener('click', () => {
      this.modalError.style.display = 'none';
    });

    // Bind Toggle Controls
    this.bindToggle(this.toggleNeon, 'neonWeb');
    this.bindToggle(this.toggleSkeleton, 'skeleton');
    this.bindToggle(this.toggleHudLabels, 'hudLabels');
    this.bindToggle(this.toggleTrails, 'trails');
    this.bindToggle(this.toggleParticles, 'particles');

    // Bind Sensitivity Slider
    this.inputSensitivity.addEventListener('input', (e) => {
      const val = parseInt(e.target.value, 10);
      document.getElementById('val-sensitivity').innerText = `${val}%`;
      this.config.smoothing = val / 100;
    });

    // Bind Model Complexity Dropdown
    this.selectModel.addEventListener('change', (e) => {
      this.config.modelComplexity = parseInt(e.target.value, 10);
      if (this.hands) {
        this.hands.setOptions({ modelComplexity: this.config.modelComplexity });
      }
    });

    // Bind Theme Selector
    this.selectTheme.addEventListener('change', (e) => {
      this.config.theme = e.target.value;
    });
  }

  bindToggle(element, key) {
    element.addEventListener('click', () => {
      this.config[key] = !this.config[key];
      element.classList.toggle('active', this.config[key]);
    });
  }

  checkProtocolContext() {
    if (window.location.protocol === 'file:') {
      console.warn('Webcam APIs require HTTP/HTTPS secure context (e.g. http://localhost:8000).');
      this.toastText.innerText = 'NOTICE: Webcams require a local HTTP server (http://localhost:8000). Click START CAMERA when ready.';
    }
  }

  resizeCanvas() {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
    this.updateRenderParams();
  }

  updateRenderParams() {
    if (!this.video.videoWidth || !this.video.videoHeight) {
      this.renderParams = {
        renderW: this.canvas.width,
        renderH: this.canvas.height,
        offsetX: 0,
        offsetY: 0
      };
      return;
    }

    const vWidth = this.video.videoWidth;
    const vHeight = this.video.videoHeight;
    const vAspect = vWidth / vHeight;
    const cAspect = this.canvas.width / this.canvas.height;

    let renderW, renderH, offsetX, offsetY;

    if (cAspect > vAspect) {
      renderW = this.canvas.width;
      renderH = this.canvas.width / vAspect;
      offsetX = 0;
      offsetY = (this.canvas.height - renderH) / 2;
    } else {
      renderH = this.canvas.height;
      renderW = this.canvas.height * vAspect;
      offsetX = (this.canvas.width - renderW) / 2;
      offsetY = 0;
    }

    this.renderParams = { renderW, renderH, offsetX, offsetY };
  }

  showError(title, msg) {
    this.modalTitle.innerText = title;
    this.modalMsg.innerHTML = msg;
    this.modalError.style.display = 'flex';
    this.updateStatus('ERROR', 'highlight-magenta');
  }

  updateStatus(text, colorClass = 'highlight-cyan') {
    this.valStatus.innerText = text;
    this.valStatus.className = `data-value ${colorClass}`;
    
    if (text === 'ACTIVE' || text === 'TRACKING') {
      this.statusIndicator.className = 'hud-indicator active pulse';
    } else if (text === 'STOPPED') {
      this.statusIndicator.className = 'hud-indicator';
    } else {
      this.statusIndicator.className = 'hud-indicator pulse';
    }
  }

  /* ------------------------------------------------------------------------
     2. MEDIAPIPE INITIALIZATION (LITE MODEL DEFAULT)
     ------------------------------------------------------------------------ */
  async initMediaPipe(retries = 10) {
    try {
      this.updateStatus('LOADING AI...', 'highlight-yellow');
      this.toastText.innerText = 'INITIALIZING MEDIAPIPE LITE VISION MODEL (60 FPS)...';

      if (typeof window.Hands === 'undefined') {
        if (retries > 0) {
          setTimeout(() => this.initMediaPipe(retries - 1), 300);
          return;
        }
        throw new Error('MediaPipe Hands CDN script failed to load.');
      }

      this.hands = new window.Hands({
        locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
      });

      // Default to modelComplexity: 0 (Lite Model for 60 FPS zero-lag tracking)
      this.hands.setOptions({
        maxNumHands: 2,
        modelComplexity: this.config.modelComplexity,
        minDetectionConfidence: 0.5,
        minTrackingConfidence: 0.5
      });

      this.hands.onResults((results) => this.onHandResults(results));

      this.updateStatus('READY', 'highlight-green');
      this.toastText.innerText = 'CLICK "START CAMERA" TO ACTIVATE LIVE TRACKING';

    } catch (err) {
      console.error('MediaPipe Init Error:', err);
      this.showError('INITIALIZATION FAILURE', 'MediaPipe vision model failed to initialize. Make sure you are connected to the internet or running on http://localhost:8000.');
    }
  }

  /* ------------------------------------------------------------------------
     3. WEBCAM STREAM & HIGH-SPEED RENDER LOOP
     ------------------------------------------------------------------------ */
  async startCamera() {
    if (this.isCameraActive) return;

    try {
      this.updateStatus('CONNECTING...', 'highlight-yellow');
      this.toastText.innerText = 'REQUESTING CAMERA PERMISSION...';

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('MediaDevices API blocked or unsupported.');
      }

      // Optimized capture resolution (640x480 stream for 60 FPS fast GPU transfers)
      const constraints = {
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user'
        },
        audio: false
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      this.video.srcObject = stream;
      
      await new Promise((resolve) => {
        this.video.onloadedmetadata = () => {
          this.video.play();
          this.updateRenderParams();
          resolve();
        };
      });

      this.isCameraActive = true;
      this.btnStart.disabled = true;
      this.btnStop.disabled = false;
      this.valTracking.innerText = 'ON';
      this.valTracking.className = 'diag-value highlight-green';

      this.updateStatus('ACTIVE', 'highlight-cyan');
      this.toastText.innerText = 'MOVE YOUR HANDS IN FRONT OF THE CAMERA';

      // Start Dual Render & Process Loop
      this.renderAndProcessLoop();

    } catch (err) {
      console.error('Camera Access Error:', err);
      let errorMsg = 'Camera access is required for hand tracking.';
      if (window.location.protocol === 'file:') {
        errorMsg = 'Browsers block webcam access on <code>file://</code> files for security.<br><br>Please run a local server (e.g. <code>python -m http.server 8000</code>) and open <b>http://localhost:8000</b>.';
      } else if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        errorMsg = 'Camera permission denied. Please click the camera icon in your browser address bar to allow access.';
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        errorMsg = 'No webcam device detected on your system.';
      }
      this.showError('CAMERA ACCESS REQUIRED', errorMsg);
      this.stopCamera();
    }
  }

  stopCamera() {
    this.isCameraActive = false;
    this.isProcessingFrame = false;

    if (this.video.srcObject) {
      const tracks = this.video.srcObject.getTracks();
      tracks.forEach(track => track.stop());
      this.video.srcObject = null;
    }

    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }

    this.btnStart.disabled = false;
    this.btnStop.disabled = true;
    this.valTracking.innerText = 'OFF';
    this.valTracking.className = 'diag-value highlight-magenta';
    this.valHands.innerText = '0 / 2';
    this.valGesture.innerText = 'SEARCHING...';
    this.valHandType.innerText = 'STANDBY';
    this.valConfidence.innerText = '0%';
    this.valConfidenceBar.style.width = '0%';
    this.valFps.innerText = '00';
    this.valLatency.innerText = '-- ms';

    this.smoothedHands = [];
    this.targetHands = [];
    this.particles = [];

    // Clear Canvas
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    this.updateStatus('STOPPED', 'highlight-magenta');
    this.toastText.innerText = 'CAMERA STOPPED. CLICK "START CAMERA" TO RESUME.';
  }

  renderAndProcessLoop() {
    if (!this.isCameraActive) return;

    // 1. Process AI frame if worker is idle
    if (!this.isProcessingFrame && this.video.readyState >= 2 && this.hands) {
      this.isProcessingFrame = true;
      const startTime = performance.now();

      this.hands.send({ image: this.video }).catch(err => {
        console.warn('Frame send error:', err);
      }).finally(() => {
        this.latency = Math.round(performance.now() - startTime);
        this.valLatency.innerText = `${this.latency} ms`;
        this.isProcessingFrame = false;
      });
    }

    // 2. Render Canvas Frame at 60 FPS with LERP Sub-frame Smoothing
    this.updateSubFrameInterpolation();
    this.renderScene(this.smoothedHands, this.cachedHandedness);

    this.animFrameId = requestAnimationFrame(() => this.renderAndProcessLoop());
  }

  /* ------------------------------------------------------------------------
     4. MEDIAPIPE RESULTS & SUB-FRAME SMOOTHING
     ------------------------------------------------------------------------ */
  onHandResults(results) {
    if (!this.isCameraActive) return;

    // Update FPS Counter
    this.updateFPS();

    // Laser & Hue Timers
    this.laserPulseOffset = (this.laserPulseOffset + 0.06) % 1.0;
    this.hueShift = (this.hueShift + 1.5) % 360;

    const rawHandLandmarks = results.multiHandLandmarks || [];
    this.cachedHandedness = results.multiHandedness || [];

    // Update Hand Count UI
    const handCount = rawHandLandmarks.length;
    this.valHands.innerText = `${handCount} / 2`;

    if (handCount === 0) {
      this.targetHands = [];
      this.smoothedHands = [];
      this.prevLandmarks = [];
      this.valGesture.innerText = 'SEARCHING...';
      this.valHandType.innerText = 'NONE';
      this.valConfidence.innerText = '0%';
      this.valConfidenceBar.style.width = '0%';
      this.toastText.innerText = 'SEARCHING FOR HANDS... PLACE HANDS IN CAMERA VIEW';
    } else if (handCount === 1) {
      this.toastText.innerText = '1 HAND DETECTED // SINGLE NEON MATRIX ACTIVE';
    } else {
      this.toastText.innerText = '2 HANDS DETECTED // INTER-HAND NEON MATRIX LINK ACTIVE!';
    }

    // Convert Raw Landmarks to Target Screen Pixel Coordinates
    this.targetHands = this.transformLandmarksToScreen(rawHandLandmarks);

    // Classify Gestures
    if (this.targetHands.length > 0) {
      this.processGestures(this.targetHands, this.cachedHandedness);
    }
  }

  transformLandmarksToScreen(rawHands) {
    this.updateRenderParams();
    const { renderW, renderH, offsetX, offsetY } = this.renderParams;
    const currentTargets = [];

    rawHands.forEach((hand) => {
      const screenHand = [];
      hand.forEach((lm) => {
        // Mirrored X Mapping with Aspect Ratio Fitting
        const pixelX = offsetX + (1 - lm.x) * renderW;
        const pixelY = offsetY + lm.y * renderH;
        screenHand.push({ x: pixelX, y: pixelY, z: lm.z });
      });
      currentTargets.push(screenHand);
    });

    return currentTargets;
  }

  updateSubFrameInterpolation() {
    const factor = this.config.smoothing;

    if (this.targetHands.length === 0) {
      this.smoothedHands = [];
      return;
    }

    const nextSmoothed = [];

    this.targetHands.forEach((targetHand, hIdx) => {
      const prevHand = this.smoothedHands[hIdx];
      const smHand = [];

      targetHand.forEach((targetPt, lIdx) => {
        if (prevHand && prevHand[lIdx]) {
          const smX = prevHand[lIdx].x + (targetPt.x - prevHand[lIdx].x) * (1 - factor);
          const smY = prevHand[lIdx].y + (targetPt.y - prevHand[lIdx].y) * (1 - factor);
          const smZ = prevHand[lIdx].z + (targetPt.z - prevHand[lIdx].z) * (1 - factor);
          smHand.push({ x: smX, y: smY, z: smZ });
        } else {
          smHand.push({ x: targetPt.x, y: targetPt.y, z: targetPt.z });
        }
      });

      nextSmoothed.push(smHand);
    });

    this.smoothedHands = nextSmoothed;
  }

  /* ------------------------------------------------------------------------
     5. GESTURE RECOGNITION ALGORITHM
     ------------------------------------------------------------------------ */
  processGestures(hands, handedness) {
    if (hands.length === 0) return;

    let primaryGesture = 'UNKNOWN';
    let avgScore = 0;
    let handLabel = 'BOTH';

    if (hands.length === 1) {
      const gesture = this.classifyHandGesture(hands[0]);
      primaryGesture = gesture.name;
      avgScore = gesture.confidence;
      handLabel = handedness[0] ? handedness[0].label.toUpperCase() : 'HAND 1';
    } else {
      const g0 = this.classifyHandGesture(hands[0]);
      const g1 = this.classifyHandGesture(hands[1]);

      if (g0.name === g1.name) {
        primaryGesture = g0.name;
        avgScore = Math.round((g0.confidence + g1.confidence) / 2);
      } else {
        primaryGesture = `${g0.name} / ${g1.name}`;
        avgScore = Math.round((g0.confidence + g1.confidence) / 2);
      }
      handLabel = '2 HANDS';
    }

    this.valGesture.innerText = primaryGesture;
    this.valHandType.innerText = handLabel;
    this.valConfidence.innerText = `${avgScore}%`;
    this.valConfidenceBar.style.width = `${avgScore}%`;
  }

  classifyHandGesture(lm) {
    const wrist = lm[0];
    const dist = (p1, p2) => Math.hypot(p1.x - p2.x, p1.y - p2.y);

    const isIndexExtended = dist(lm[8], wrist) > dist(lm[6], wrist) * 1.15;
    const isMiddleExtended = dist(lm[12], wrist) > dist(lm[10], wrist) * 1.15;
    const isRingExtended = dist(lm[16], wrist) > dist(lm[14], wrist) * 1.15;
    const isPinkyExtended = dist(lm[20], wrist) > dist(lm[18], wrist) * 1.15;
    const isThumbExtended = dist(lm[4], lm[17]) > dist(lm[2], lm[17]) * 1.2;

    const extCount = [isIndexExtended, isMiddleExtended, isRingExtended, isPinkyExtended].filter(Boolean).length;

    // Pinch / OK gesture check
    const thumbIndexDist = dist(lm[4], lm[8]);
    if (thumbIndexDist < 40 && isMiddleExtended && isRingExtended) {
      return { name: 'PINCH / OK', confidence: 96 };
    }

    // Fist Check
    if (extCount === 0) {
      if (lm[4].y < lm[2].y - 25 && dist(lm[4], lm[5]) > 40) {
        return { name: 'THUMBS UP', confidence: 95 };
      }
      return { name: 'FIST', confidence: 96 };
    }

    if (extCount === 4 && isThumbExtended) {
      return { name: 'OPEN PALM', confidence: 98 };
    }

    if (isIndexExtended && extCount === 1) {
      return { name: 'POINTING', confidence: 95 };
    }

    if (isIndexExtended && isMiddleExtended && extCount === 2) {
      return { name: 'VICTORY / PEACE', confidence: 96 };
    }

    if (isIndexExtended && isPinkyExtended && extCount === 2) {
      return { name: 'ROCK / HORNS', confidence: 94 };
    }

    if (isThumbExtended && lm[4].y < lm[3].y && extCount <= 1) {
      return { name: 'THUMBS UP', confidence: 93 };
    }

    return { name: 'CUSTOM GESTURE', confidence: 88 };
  }

  /* ------------------------------------------------------------------------
     6. CANVAS NEON VISUAL ENGINE (60 FPS OPTIMIZED)
     ------------------------------------------------------------------------ */
  renderScene(hands, handedness) {
    // 1. Motion Trails / Clear Canvas
    if (this.config.trails) {
      this.ctx.fillStyle = 'rgba(3, 5, 10, 0.32)';
      this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    } else {
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }

    // 2. Draw Mirrored Video Background
    if (this.video.readyState >= 2) {
      const { renderW, renderH, offsetX, offsetY } = this.renderParams;
      this.ctx.save();
      this.ctx.globalAlpha = 0.38;
      this.ctx.scale(-1, 1);
      this.ctx.drawImage(this.video, -(offsetX + renderW), offsetY, renderW, renderH);
      this.ctx.restore();
    }

    // 3. Draw Neon Laser Matrix
    if (this.config.neonWeb && hands.length >= 1) {
      this.drawNeonMatrix(hands);
    }

    // 4. Draw Hand Skeletons & Reticles
    if (this.config.skeleton) {
      hands.forEach((hand, idx) => {
        const isLeft = handedness[idx] && handedness[idx].label === 'Left';
        this.drawHandSkeleton(hand, isLeft);
      });
    }

    // 5. Draw AR Holographic Labels
    if (this.config.hudLabels && hands.length >= 1) {
      hands.forEach((hand, idx) => {
        const label = handedness[idx] ? handedness[idx].label : `Hand ${idx + 1}`;
        this.drawARLabels(hand, label, idx);
      });
    }

    // 6. Update Spark Particles
    if (this.config.particles) {
      this.updateAndDrawParticles(hands);
    }
  }

  getThemeColor(index, alpha = 1) {
    const palette = this.themes[this.config.theme];
    if (this.config.theme === 'spectrum') {
      const hue = (this.hueShift + index * 45) % 360;
      return `hsla(${hue}, 100%, 55%, ${alpha})`;
    }
    const colorHex = palette[index % palette.length];
    return this.hexToRgba(colorHex, alpha);
  }

  hexToRgba(hex, alpha) {
    let c = hex.replace('#', '');
    if (c.length === 3) c = c.split('').map(x => x + x).join('');
    const num = parseInt(c, 16);
    return `rgba(${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}, ${alpha})`;
  }

  /* --- Inter-Hand & Geometric Laser Matrix --- */
  drawNeonMatrix(hands) {
    this.ctx.save();
    this.ctx.globalCompositeOperation = 'lighter';

    if (hands.length === 2) {
      const h0 = hands[0];
      const h1 = hands[1];

      // Cross Fingertip Laser Lines
      this.fingertips.forEach((tipIdx, fIdx) => {
        const p1 = h0[tipIdx];
        const p2 = h1[tipIdx];
        const color = this.getThemeColor(fIdx);

        // Outer Glow
        this.ctx.beginPath();
        this.ctx.moveTo(p1.x, p1.y);
        this.ctx.lineTo(p2.x, p2.y);
        this.ctx.strokeStyle = color;
        this.ctx.lineWidth = 5;
        this.ctx.shadowBlur = 18;
        this.ctx.shadowColor = color;
        this.ctx.stroke();

        // Inner Core
        this.ctx.beginPath();
        this.ctx.moveTo(p1.x, p1.y);
        this.ctx.lineTo(p2.x, p2.y);
        this.ctx.strokeStyle = '#ffffff';
        this.ctx.lineWidth = 2;
        this.ctx.shadowBlur = 0;
        this.ctx.stroke();

        // Moving Laser Pulse Bead
        const pulseX = p1.x + (p2.x - p1.x) * this.laserPulseOffset;
        const pulseY = p1.y + (p2.y - p1.y) * this.laserPulseOffset;

        this.ctx.beginPath();
        this.ctx.arc(pulseX, pulseY, 4.5, 0, Math.PI * 2);
        this.ctx.fillStyle = '#ffffff';
        this.ctx.shadowBlur = 14;
        this.ctx.shadowColor = color;
        this.ctx.fill();
      });

      // Geometric Cross-Hand Web Grid
      for (let i = 0; i < this.fingertips.length; i++) {
        for (let j = 0; j < this.fingertips.length; j++) {
          if (i !== j) {
            const p1 = h0[this.fingertips[i]];
            const p2 = h1[this.fingertips[j]];
            const d = Math.hypot(p1.x - p2.x, p1.y - p2.y);

            if (d < 350) {
              const alpha = (1 - d / 350) * 0.4;
              const color = this.getThemeColor(i + j, alpha);

              this.ctx.beginPath();
              this.ctx.moveTo(p1.x, p1.y);
              this.ctx.lineTo(p2.x, p2.y);
              this.ctx.strokeStyle = color;
              this.ctx.lineWidth = 1.2;
              this.ctx.shadowBlur = 6;
              this.ctx.shadowColor = color;
              this.ctx.stroke();
            }
          }
        }
      }

    } else if (hands.length === 1) {
      // Single Hand Fallback: Laser Starburst Matrix
      const h = hands[0];
      const wrist = h[0];

      this.fingertips.forEach((tipIdx, fIdx) => {
        const tip = h[tipIdx];
        const color = this.getThemeColor(fIdx);

        this.ctx.beginPath();
        this.ctx.moveTo(wrist.x, wrist.y);
        this.ctx.lineTo(tip.x, tip.y);
        this.ctx.strokeStyle = color;
        this.ctx.lineWidth = 2.5;
        this.ctx.shadowBlur = 10;
        this.ctx.shadowColor = color;
        this.ctx.stroke();
      });
    }

    this.ctx.restore();
  }

  /* --- Skeleton & Targeting Reticles --- */
  drawHandSkeleton(hand, isLeft) {
    this.ctx.save();

    const mainColor = isLeft ? '#00f3ff' : '#ff007f';
    const altColor = isLeft ? '#00ff66' : '#ffe600';

    // Bones
    this.handConnections.forEach(([i, j]) => {
      const p1 = hand[i];
      const p2 = hand[j];

      this.ctx.beginPath();
      this.ctx.moveTo(p1.x, p1.y);
      this.ctx.lineTo(p2.x, p2.y);
      this.ctx.strokeStyle = mainColor;
      this.ctx.lineWidth = 2.2;
      this.ctx.shadowBlur = 8;
      this.ctx.shadowColor = mainColor;
      this.ctx.stroke();
    });

    // Joints & Reticle
    hand.forEach((lm, idx) => {
      const isTip = this.fingertips.includes(idx);
      const radius = isTip ? 5.5 : 3.5;
      const nodeColor = isTip ? altColor : '#ffffff';

      this.ctx.beginPath();
      this.ctx.arc(lm.x, lm.y, radius, 0, Math.PI * 2);
      this.ctx.fillStyle = nodeColor;
      this.ctx.shadowBlur = isTip ? 14 : 6;
      this.ctx.shadowColor = nodeColor;
      this.ctx.fill();

      // Cyber Reticle around Index Tip (8)
      if (idx === 8) {
        this.ctx.save();
        this.ctx.translate(lm.x, lm.y);
        this.ctx.rotate(this.hueShift * 0.05);
        this.ctx.strokeStyle = nodeColor;
        this.ctx.lineWidth = 1.2;
        this.ctx.setLineDash([4, 4]);
        this.ctx.beginPath();
        this.ctx.arc(0, 0, 13, 0, Math.PI * 2);
        this.ctx.stroke();
        this.ctx.restore();
      }
    });

    this.ctx.restore();
  }

  /* --- Holographic AR HUD Labels --- */
  drawARLabels(hand, label, handIdx) {
    const wrist = hand[0];
    const color = handIdx === 0 ? '#00f3ff' : '#ff007f';

    this.ctx.save();
    this.ctx.font = '700 11px "Share Tech Mono", monospace';
    this.ctx.fillStyle = color;
    this.ctx.shadowBlur = 6;
    this.ctx.shadowColor = color;

    const x = wrist.x + 18;
    const y = wrist.y + 10;

    this.ctx.beginPath();
    this.ctx.moveTo(wrist.x, wrist.y);
    this.ctx.lineTo(x, y - 5);
    this.ctx.lineTo(x + 75, y - 5);
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth = 1;
    this.ctx.stroke();

    this.ctx.fillText(`[${label.toUpperCase()}] HAND`, x + 4, y + 7);
    this.ctx.font = '9px "Share Tech Mono", monospace';
    this.ctx.fillStyle = '#ffffff';
    this.ctx.fillText(`POS: ${Math.round(wrist.x)}, ${Math.round(wrist.y)}`, x + 4, y + 18);

    this.ctx.restore();
  }

  /* --- Fingertip Spark Particles Engine (Cap Max 40) --- */
  updateAndDrawParticles(hands) {
    if (this.particles.length < 40) {
      hands.forEach((hand) => {
        this.fingertips.forEach((tipIdx, fIdx) => {
          if (Math.random() < 0.25) {
            const tip = hand[tipIdx];
            const color = this.getThemeColor(fIdx);
            this.particles.push({
              x: tip.x,
              y: tip.y,
              vx: (Math.random() - 0.5) * 3,
              vy: (Math.random() - 0.5) * 3 - 1,
              size: Math.random() * 2.5 + 1,
              life: 1.0,
              decay: Math.random() * 0.05 + 0.03,
              color: color
            });
          }
        });
      });
    }

    this.ctx.save();
    this.ctx.globalCompositeOperation = 'lighter';

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life -= p.decay;

      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }

      this.ctx.beginPath();
      this.ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
      this.ctx.fillStyle = p.color;
      this.ctx.shadowBlur = 8;
      this.ctx.shadowColor = p.color;
      this.ctx.fill();
    }

    this.ctx.restore();
  }

  /* --- FPS Counter Utility --- */
  updateFPS() {
    this.frameCount++;
    const now = performance.now();
    const elapsed = now - this.lastFpsUpdate;

    if (elapsed >= 1000) {
      this.fps = Math.round((this.frameCount * 1000) / elapsed);
      this.valFps.innerText = this.fps < 10 ? `0${this.fps}` : `${this.fps}`;
      this.frameCount = 0;
      this.lastFpsUpdate = now;
    }
  }
}

/* ------------------------------------------------------------------------
   7. INITIALIZE APPLICATION UPON DOM READY
   ------------------------------------------------------------------------ */
document.addEventListener('DOMContentLoaded', () => {
  window.app = new NeonHandVisualizer();
});
