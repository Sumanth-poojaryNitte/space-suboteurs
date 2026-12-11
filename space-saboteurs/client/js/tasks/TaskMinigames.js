/**
 * TaskMinigames.js
 * Interactive, innovative, and entertaining minigame system for Space Saboteurs.
 * 
 * Provides unique, engaging mini-games for all 8 station tasks:
 * 1. reactor_calibrate: Oscilloscope Quantum Resonance Synchronizer
 * 2. electrical_wires: Cyber-Conduit Power Distribution & Main Breaker
 * 3. medbay_scan: Biometric Hologram & Bio-Spore Neutralization Laser
 * 4. security_cams: 4-Monitor CCTV Surveillance & Satellite Dish Decryption
 * 5. navigation_chart: Gravitational Slingshot Waypoints & Hyperdrive Throttle
 * 6. comms_array: Quantum Orbital Radio Scope & 360° Antenna Beam Alignment
 * 7. storage_fuel: Antimatter Fuel Hydraulic Transfer & Pressure Relief Valve
 * 8. admin_swipe: Holographic ID Card Reader & 4-Digit Cyber Cipher Keypad
 */

export class TaskMinigames {
  constructor({ audio, onTaskComplete, onTaskClose }) {
    this.audio = audio;
    this.onTaskComplete = onTaskComplete;
    this.onTaskClose = onTaskClose;

    this.modalEl = null;
    this.contentEl = null;
    this.titleEl = null;
    this.roomEl = null;
    this.hintEl = null;
    this.pillEl = null;
    this.closeBtn = null;

    this.activeTask = null;
    this.activeCleanup = null;
    this.isCompleted = false;
    this.isOpenState = false;

    this._setupDOM();
  }

  _setupDOM() {
    this.modalEl = document.getElementById("modal-task-minigame");
    this.contentEl = document.getElementById("task-modal-content");
    this.titleEl = document.getElementById("task-modal-title");
    this.roomEl = document.getElementById("task-modal-room");
    this.hintEl = document.getElementById("task-modal-hint");
    this.pillEl = document.getElementById("task-status-pill");
    this.closeBtn = document.getElementById("btn-task-close");

    if (this.closeBtn) {
      this.closeBtn.onclick = (e) => {
        e.stopPropagation();
        this.close();
      };
    }
  }

  isOpen() {
    return this.isOpenState;
  }

  getCurrentTaskId() {
    return this.activeTask ? this.activeTask.id : null;
  }

  open(task) {
    if (!task) return;
    this._setupDOM();
    if (!this.modalEl || !this.contentEl) return;

    // Clean previous task if any
    this._cleanup();

    this.activeTask = task;
    this.isCompleted = false;
    this.isOpenState = true;

    if (this.titleEl) this.titleEl.textContent = task.label || "STATION TASK";
    if (this.roomEl) this.roomEl.textContent = (task.room || "STATION").toUpperCase();
    if (this.pillEl) {
      this.pillEl.textContent = "STATUS: IN PROGRESS";
      this.pillEl.className = "task-status-pill in-progress";
    }

    this.modalEl.style.display = "flex";
    this.modalEl.classList.add("active");
    this.contentEl.innerHTML = "";

    // Route to the corresponding minigame
    switch (task.id) {
      case "reactor_calibrate":
        this._initReactorCalibrate();
        break;
      case "electrical_wires":
        this._initElectricalWires();
        break;
      case "medbay_scan":
        this._initMedbayScan();
        break;
      case "security_cams":
        this._initSecurityCams();
        break;
      case "navigation_chart":
        this._initNavigationChart();
        break;
      case "comms_array":
        this._initCommsArray();
        break;
      case "storage_fuel":
        this._initStorageFuel();
        break;
      case "admin_swipe":
        this._initAdminSwipe();
        break;
      case "oxygen_o2":
        this._initOxygenO2();
        break;
      case "reactor_meltdown":
        this._initReactorMeltdown();
        break;
      default:
        this._initFallbackTask(task);
        break;
    }
  }

  close() {
    if (!this.isOpenState) return;
    this._cleanup();
    this.isOpenState = false;
    this.activeTask = null;

    if (this.modalEl) {
      this.modalEl.classList.remove("active");
      this.modalEl.style.display = "none";
    }

    if (this.onTaskClose) {
      this.onTaskClose();
    }
  }

  _cleanup() {
    this.onCurrentTaskGesture = null;
    if (typeof this.activeCleanup === "function") {
      try {
        this.activeCleanup();
      } catch (e) {}
      this.activeCleanup = null;
    }
    if (this.audio && typeof this.audio.stopHarmonicHum === "function") {
      this.audio.stopHarmonicHum();
    }
  }

  handleGesture(output) {
    if (!this.isOpenState || !output) return;
    const g = output.gesture || "NONE";

    if (this.hintEl && g !== "NONE") {
      let badge = this.hintEl.querySelector(".gesture-live-pill");
      if (!badge) {
        badge = document.createElement("span");
        badge.className = "gesture-live-pill";
        badge.style.cssText = "display:inline-block; margin-left:8px; padding:2px 8px; border-radius:12px; font-size:11px; font-weight:700; background:rgba(56,189,248,0.2); color:#38bdf8; border:1px solid rgba(56,189,248,0.4);";
        this.hintEl.appendChild(badge);
      }
      badge.textContent = `🎥 ${g}`;
    }

    if (typeof this.onCurrentTaskGesture === "function") {
      this.onCurrentTaskGesture(output);
    }
  }

  _handleSuccess() {
    if (this.isCompleted) return;
    this.isCompleted = true;

    if (this.audio) {
      this.audio.playSuccess();
    }

    if (this.pillEl) {
      this.pillEl.textContent = "STATUS: COMPLETED ✓";
      this.pillEl.className = "task-status-pill completed";
    }

    // Show completion banner overlay
    const banner = document.createElement("div");
    banner.className = "task-success-banner animate-pop";
    banner.innerHTML = `
      <div class="success-icon">✓</div>
      <div class="success-text">TASK COMPLETED</div>
      <div class="success-sub">SYSTEM STABILIZED</div>
    `;
    this.contentEl.appendChild(banner);

    const taskId = this.activeTask ? this.activeTask.id : null;

    setTimeout(() => {
      if (this.onTaskComplete && taskId) {
        this.onTaskComplete(taskId);
      }
      this.close();
    }, 650);
  }

  // =========================================================================
  // 1. REACTOR CALIBRATE: Quantum Wave Synchronizer
  // =========================================================================
  _initReactorCalibrate() {
    if (this.hintEl) {
      this.hintEl.textContent = "Tune Frequency & Amplitude sliders to match the glowing quantum resonance wave!";
    }

    const container = document.createElement("div");
    container.className = "minigame-reactor";
    container.innerHTML = `
      <div class="scope-header">
        <span class="scope-label">PLASMA HARMONIC OSCILLOSCOPE</span>
        <div class="resonance-gauge">
          <span>MATCH:</span>
          <div class="gauge-bar"><div class="gauge-fill" id="res-fill" style="width:0%"></div></div>
          <strong id="res-val">0%</strong>
        </div>
      </div>
      <canvas id="scope-canvas" class="scope-canvas" width="460" height="200"></canvas>
      <div class="scope-controls">
        <div class="control-row">
          <label>FREQUENCY (Hz)</label>
          <input type="range" id="slider-freq" min="1" max="5" step="0.05" value="1.8" />
          <span id="lbl-freq">1.8</span>
        </div>
        <div class="control-row">
          <label>AMPLITUDE (V)</label>
          <input type="range" id="slider-amp" min="20" max="80" step="1" value="35" />
          <span id="lbl-amp">35</span>
        </div>
        <div class="control-row">
          <label>PHASE SHIFT</label>
          <input type="range" id="slider-phase" min="0" max="360" step="5" value="45" />
          <span id="lbl-phase">45°</span>
        </div>
      </div>
    `;
    this.contentEl.appendChild(container);

    const canvas = container.querySelector("#scope-canvas");
    const ctx = canvas.getContext("2d");
    const resFill = container.querySelector("#res-fill");
    const resVal = container.querySelector("#res-val");
    const sliderFreq = container.querySelector("#slider-freq");
    const sliderAmp = container.querySelector("#slider-amp");
    const sliderPhase = container.querySelector("#slider-phase");
    const lblFreq = container.querySelector("#lbl-freq");
    const lblAmp = container.querySelector("#lbl-amp");
    const lblPhase = container.querySelector("#lbl-phase");

    // Randomize target wave parameters
    const targetFreq = 2.4 + Math.random() * 1.8;
    const targetAmp = 45 + Math.random() * 25;
    const targetPhase = Math.floor(Math.random() * 240 + 30);

    let animId = null;
    let t = 0;
    let matchedFrames = 0;

    if (this.audio) {
      this.audio.startHarmonicHum(220);
    }

    const updateControls = () => {
      lblFreq.textContent = Number(sliderFreq.value).toFixed(2);
      lblAmp.textContent = Math.round(sliderAmp.value);
      lblPhase.textContent = `${Math.round(sliderPhase.value)}°`;

      if (this.audio) {
        this.audio.setHarmonicHumFreq(160 + sliderFreq.value * 70);
      }
    };

    sliderFreq.oninput = updateControls;
    sliderAmp.oninput = updateControls;
    sliderPhase.oninput = updateControls;

    const render = () => {
      t += 0.04;
      const w = canvas.width;
      const h = canvas.height;
      const midY = h / 2;

      ctx.fillStyle = "#030b17";
      ctx.fillRect(0, 0, w, h);

      // CRT Grid
      ctx.strokeStyle = "rgba(0, 240, 255, 0.12)";
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 30) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y < h; y += 30) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      const pFreq = parseFloat(sliderFreq.value);
      const pAmp = parseFloat(sliderAmp.value);
      const pPhase = parseFloat(sliderPhase.value);

      // Draw Target Plasma Wave (Cyan)
      ctx.save();
      ctx.strokeStyle = "#00f0ff";
      ctx.lineWidth = 3;
      ctx.shadowColor = "#00f0ff";
      ctx.shadowBlur = 10;
      ctx.beginPath();
      for (let x = 0; x < w; x += 2) {
        const rad = (x / w) * Math.PI * 2 * targetFreq + (targetPhase * Math.PI) / 180 + t;
        const y = midY + Math.sin(rad) * targetAmp;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();

      // Calculate Match
      const df = Math.abs(pFreq - targetFreq) / 4;
      const da = Math.abs(pAmp - targetAmp) / 60;
      const dp = Math.abs(pPhase - targetPhase) / 360;
      const error = (df * 0.45 + da * 0.35 + dp * 0.2);
      const match = Math.max(0, Math.min(100, Math.round((1 - error) * 100)));

      resFill.style.width = `${match}%`;
      resVal.textContent = `${match}%`;

      // Draw Player Wave (Neon Amber or Emerald if matched)
      const isLocked = match >= 90;
      ctx.save();
      ctx.strokeStyle = isLocked ? "#10b981" : "#f59e0b";
      ctx.lineWidth = 3;
      ctx.shadowColor = isLocked ? "#10b981" : "#f59e0b";
      ctx.shadowBlur = isLocked ? 18 : 8;
      ctx.beginPath();
      for (let x = 0; x < w; x += 2) {
        const rad = (x / w) * Math.PI * 2 * pFreq + (pPhase * Math.PI) / 180 + t;
        const y = midY + Math.sin(rad) * pAmp;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();

      if (isLocked) {
        matchedFrames++;
        resFill.style.background = "#10b981";
        resFill.style.boxShadow = "0 0 12px #10b981";
        if (matchedFrames > 35 && !this.isCompleted) {
          this._handleSuccess();
          return;
        }
      } else {
        matchedFrames = Math.max(0, matchedFrames - 1);
        resFill.style.background = "#00f0ff";
        resFill.style.boxShadow = "none";
      }

      animId = requestAnimationFrame(render);
    };

    render();

    this.onCurrentTaskGesture = (output) => {
      if (output.movement && Math.abs(output.movement.x) > 0.05) {
        sliderFreq.value = (parseFloat(sliderFreq.value) + output.movement.x * 0.05).toFixed(2);
        updateControls();
      }
      if (output.movement && Math.abs(output.movement.y) > 0.05) {
        sliderAmp.value = Math.round(parseFloat(sliderAmp.value) - output.movement.y * 1.5);
        updateControls();
      }
      if (output.gesture === "OPEN_PALM" || output.gesture === "FIST") {
        sliderPhase.value = (parseFloat(sliderPhase.value) + 5) % 360;
        updateControls();
      }
    };

    this.activeCleanup = () => {
      if (animId) cancelAnimationFrame(animId);
    };
  }

  // =========================================================================
  // 2. ELECTRICAL WIRES: Cyber-Conduit Power Distribution
  // =========================================================================
  _initElectricalWires() {
    if (this.hintEl) {
      this.hintEl.textContent = "Connect matching colored power conduits, then flip the Main Grid Breaker!";
    }

    const COLORS = [
      { id: "red", name: "Ruby Pulse", hex: "#ef4444" },
      { id: "blue", name: "Cobalt Surge", hex: "#3b82f6" },
      { id: "yellow", name: "Solar Flux", hex: "#eab308" },
      { id: "green", name: "Cyber Matrix", hex: "#10b981" },
    ];

    const leftOrder = [...COLORS];
    const rightOrder = [...COLORS].sort(() => Math.random() - 0.5);

    const container = document.createElement("div");
    container.className = "minigame-wires";
    container.innerHTML = `
      <div class="wires-board">
        <canvas id="wires-canvas" class="wires-canvas"></canvas>
        <div class="terminals-col left" id="left-terminals">
          ${leftOrder.map(c => `
            <div class="terminal-node" data-color="${c.id}" style="--c:${c.hex}">
              <div class="terminal-pin"></div>
              <span>${c.name}</span>
            </div>
          `).join("")}
        </div>
        <div class="terminals-col right" id="right-terminals">
          ${rightOrder.map(c => `
            <div class="terminal-socket" data-color="${c.id}" style="--c:${c.hex}">
              <span>${c.name}</span>
              <div class="terminal-hole"></div>
            </div>
          `).join("")}
        </div>
      </div>
      <div class="breaker-panel">
        <button id="btn-breaker" class="breaker-switch locked" disabled>
          <span class="breaker-handle"></span>
          <span class="breaker-lbl">MAIN BREAKER // LOCKED</span>
        </button>
      </div>
    `;
    this.contentEl.appendChild(container);

    const canvas = container.querySelector("#wires-canvas");
    const ctx = canvas.getContext("2d");
    const board = container.querySelector(".wires-board");
    const leftNodes = container.querySelectorAll(".terminal-node");
    const rightSockets = container.querySelectorAll(".terminal-socket");
    const breakerBtn = container.querySelector("#btn-breaker");

    const resizeCanvas = () => {
      canvas.width = board.clientWidth;
      canvas.height = board.clientHeight;
    };
    resizeCanvas();

    const connections = new Map(); // colorId -> rightSocketEl
    let dragging = null; // { color, startX, startY, currentX, currentY }

    const getNodePos = (node, isLeft) => {
      const bRect = board.getBoundingClientRect();
      const nRect = node.getBoundingClientRect();
      return {
        x: isLeft ? nRect.right - bRect.left - 4 : nRect.left - bRect.left + 4,
        y: nRect.top + nRect.height / 2 - bRect.top,
      };
    };

    const redraw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Draw confirmed connections
      connections.forEach((socket, colorId) => {
        const leftNode = [...leftNodes].find(n => n.dataset.color === colorId);
        const p1 = getNodePos(leftNode, true);
        const p2 = getNodePos(socket, false);
        const col = COLORS.find(c => c.id === colorId).hex;

        ctx.save();
        ctx.strokeStyle = col;
        ctx.lineWidth = 8;
        ctx.lineCap = "round";
        ctx.shadowColor = col;
        ctx.shadowBlur = 12;

        const cp1x = p1.x + (p2.x - p1.x) * 0.45;
        const cp2x = p1.x + (p2.x - p1.x) * 0.55;

        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.bezierCurveTo(cp1x, p1.y + 10, cp2x, p2.y - 10, p2.x, p2.y);
        ctx.stroke();

        // High-voltage core
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.restore();
      });

      // Draw active dragging wire
      if (dragging) {
        const col = COLORS.find(c => c.id === dragging.color).hex;
        ctx.save();
        ctx.strokeStyle = col;
        ctx.lineWidth = 7;
        ctx.lineCap = "round";
        ctx.shadowColor = col;
        ctx.shadowBlur = 10;

        const cp1x = dragging.startX + (dragging.currentX - dragging.startX) * 0.5;

        ctx.beginPath();
        ctx.moveTo(dragging.startX, dragging.startY);
        ctx.bezierCurveTo(cp1x, dragging.startY, cp1x, dragging.currentY, dragging.currentX, dragging.currentY);
        ctx.stroke();

        // Drag tip spark
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(dragging.currentX, dragging.currentY, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    };

    const checkAllConnected = () => {
      if (connections.size === 4) {
        breakerBtn.classList.remove("locked");
        breakerBtn.classList.add("ready");
        breakerBtn.disabled = false;
        breakerBtn.querySelector(".breaker-lbl").textContent = "FLIP TO ENERGIZE GRID ⚡";
        if (this.audio) this.audio.playClick();
      }
    };

    // Pointer event handling for dragging wires
    const onPointerDown = (e) => {
      const node = e.target.closest(".terminal-node");
      if (!node) return;
      const color = node.dataset.color;
      if (connections.has(color)) return; // already connected

      const pos = getNodePos(node, true);
      dragging = {
        color,
        startX: pos.x,
        startY: pos.y,
        currentX: pos.x,
        currentY: pos.y,
      };
      if (this.audio) this.audio.playZap();
      redraw();
    };

    const onPointerMove = (e) => {
      if (!dragging) return;
      const bRect = board.getBoundingClientRect();
      dragging.currentX = Math.max(0, Math.min(canvas.width, e.clientX - bRect.left));
      dragging.currentY = Math.max(0, Math.min(canvas.height, e.clientY - bRect.top));
      redraw();
    };

    const onPointerUp = (e) => {
      if (!dragging) return;
      const color = dragging.color;
      const bRect = board.getBoundingClientRect();

      let matchedSocket = null;
      rightSockets.forEach(socket => {
        const sPos = getNodePos(socket, false);
        const dist = Math.hypot(dragging.currentX - sPos.x, dragging.currentY - sPos.y);
        if (dist < 40 && socket.dataset.color === color) {
          matchedSocket = socket;
        }
      });

      if (matchedSocket) {
        connections.set(color, matchedSocket);
        matchedSocket.classList.add("connected");
        const node = [...leftNodes].find(n => n.dataset.color === color);
        if (node) node.classList.add("connected");
        if (this.audio) this.audio.playZap();
        checkAllConnected();
      } else {
        if (this.audio) this.audio.playError();
      }

      dragging = null;
      redraw();
    };

    board.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);

    breakerBtn.onclick = () => {
      if (connections.size < 4) return;
      breakerBtn.classList.add("active");
      if (this.audio) {
        this.audio.playClank();
        this.audio.playZap();
      }
      this._handleSuccess();
    };

    let lastWireGestureTime = 0;
    this.onCurrentTaskGesture = (output) => {
      const g = output.gesture;
      if (g === "SCISSORS" || g === "PINCH") {
        const now = Date.now();
        if (now - lastWireGestureTime > 700) {
          lastWireGestureTime = now;
          const unconn = COLORS.find(c => !connections.has(c.id));
          if (unconn) {
            const socket = [...rightSockets].find(s => s.dataset.color === unconn.id);
            const node = [...leftNodes].find(n => n.dataset.color === unconn.id);
            if (socket) {
              connections.set(unconn.id, socket);
              socket.classList.add("connected");
              if (node) node.classList.add("connected");
              if (this.audio) this.audio.playZap();
              redraw();
              checkAllConnected();
            }
          } else if (connections.size >= 4) {
            breakerBtn.click();
          }
        }
      }
    };

    this.activeCleanup = () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }

  // =========================================================================
  // 3. MEDBAY SCAN: Biometric Hologram & Cytological Decontamination
  // =========================================================================
  _initMedbayScan() {
    if (this.hintEl) {
      this.hintEl.textContent = "Hold your palm on the sensor to initiate scan, then neutralize all 3 alien spores!";
    }

    const container = document.createElement("div");
    container.className = "minigame-medbay";
    container.innerHTML = `
      <div class="medbay-layout">
        <div class="hologram-screen">
          <canvas id="med-canvas" width="280" height="260"></canvas>
          <div class="vitals-overlay">
            <div>HEART: <span id="vit-bpm">72 BPM</span></div>
            <div>O2: <span id="vit-o2">99%</span></div>
            <div>STATUS: <span id="vit-status">STANDBY</span></div>
          </div>
        </div>
        <div class="medbay-action-zone">
          <div id="scan-phase-hold" class="scan-phase active">
            <button id="btn-palm-sensor" class="palm-sensor">
              <div class="sensor-rings"></div>
              <div class="sensor-hand-icon">✋</div>
              <span>HOLD PALM ON SENSOR</span>
            </button>
            <div class="scan-progress-bar"><div id="scan-hold-fill" style="width:0%"></div></div>
          </div>
          <div id="scan-phase-spores" class="scan-phase" style="display:none;">
            <div class="spore-prompt">⚠️ 3 ALIEN BIO-SPORES DETECTED!<br>TAP EACH SPORE TO VAPORIZE</div>
            <div class="spore-counter" id="spore-count">REMAINING: 3</div>
          </div>
        </div>
      </div>
    `;
    this.contentEl.appendChild(container);

    const canvas = container.querySelector("#med-canvas");
    const ctx = canvas.getContext("2d");
    const palmBtn = container.querySelector("#btn-palm-sensor");
    const holdFill = container.querySelector("#scan-hold-fill");
    const vitStatus = container.querySelector("#vit-status");
    const vitBpm = container.querySelector("#vit-bpm");
    const phaseHold = container.querySelector("#scan-phase-hold");
    const phaseSpores = container.querySelector("#scan-phase-spores");
    const sporeCountLbl = container.querySelector("#spore-count");

    let isHolding = false;
    let holdProgress = 0;
    let animId = null;
    let laserY = 0;
    let laserDir = 2;
    let spores = [];
    let phase = "HOLD"; // 'HOLD' -> 'SPORES' -> 'DONE'

    const drawHologramBody = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Sci-fi scan ring background
      ctx.strokeStyle = "rgba(16, 185, 129, 0.15)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 90, 0, Math.PI * 2);
      ctx.stroke();

      // Astronaut wireframe silhouette
      ctx.strokeStyle = "#10b981";
      ctx.fillStyle = "rgba(16, 185, 129, 0.1)";
      ctx.lineWidth = 2.5;
      ctx.shadowColor = "#10b981";
      ctx.shadowBlur = 8;

      const cx = w / 2;
      // Helmet
      ctx.beginPath();
      ctx.arc(cx, 55, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Torso
      ctx.beginPath();
      ctx.roundRect(cx - 28, 85, 56, 75, 10);
      ctx.fill();
      ctx.stroke();

      // Legs
      ctx.beginPath();
      ctx.roundRect(cx - 26, 165, 22, 70, 6);
      ctx.roundRect(cx + 4, 165, 22, 70, 6);
      ctx.fill();
      ctx.stroke();

      // Arms
      ctx.beginPath();
      ctx.roundRect(cx - 48, 90, 16, 65, 6);
      ctx.roundRect(cx + 32, 90, 16, 65, 6);
      ctx.fill();
      ctx.stroke();

      // Laser scan beam
      if (isHolding || phase === "SPORES") {
        laserY += laserDir;
        if (laserY > h - 20 || laserY < 20) laserDir *= -1;

        ctx.strokeStyle = "#00f0ff";
        ctx.lineWidth = 3;
        ctx.shadowColor = "#00f0ff";
        ctx.shadowBlur = 15;
        ctx.beginPath();
        ctx.moveTo(cx - 70, laserY);
        ctx.lineTo(cx + 70, laserY);
        ctx.stroke();
      }

      // Draw Spores in phase SPORES
      if (phase === "SPORES") {
        spores.forEach((s) => {
          if (!s.alive) return;
          s.x += s.vx;
          s.y += s.vy;
          if (s.x < 30 || s.x > w - 30) s.vx *= -1;
          if (s.y < 30 || s.y > h - 30) s.vy *= -1;

          ctx.fillStyle = "#ef4444";
          ctx.shadowColor = "#ef4444";
          ctx.shadowBlur = 14;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 1.5;
          ctx.stroke();
        });
      }
    };

    const loop = () => {
      drawHologramBody();
      if (phase === "HOLD" && isHolding) {
        holdProgress += 1.2;
        holdFill.style.width = `${Math.min(100, holdProgress)}%`;
        vitBpm.textContent = `${70 + Math.floor(Math.sin(Date.now() / 200) * 8)} BPM`;

        if (holdProgress >= 100) {
          phase = "SPORES";
          vitStatus.textContent = "⚠️ PARASITES FOUND";
          vitStatus.style.color = "#ef4444";
          phaseHold.style.display = "none";
          phaseSpores.style.display = "block";
          if (this.audio) this.audio.playError();

          // Spawn 3 spores
          spores = [
            { x: 80, y: 70, r: 14, vx: 0.8, vy: 0.6, alive: true },
            { x: 190, y: 120, r: 15, vx: -0.7, vy: 0.9, alive: true },
            { x: 140, y: 190, r: 14, vx: 0.9, vy: -0.8, alive: true },
          ];
        }
      }
      animId = requestAnimationFrame(loop);
    };
    loop();

    // Palm hold handlers
    const startHold = (e) => {
      e.preventDefault();
      if (phase !== "HOLD") return;
      isHolding = true;
      vitStatus.textContent = "SCANNING...";
      vitStatus.style.color = "#00f0ff";
      palmBtn.classList.add("active");
      if (this.audio) this.audio.playBeep(440, 0.1);
    };
    const endHold = () => {
      if (phase !== "HOLD") return;
      isHolding = false;
      palmBtn.classList.remove("active");
      if (holdProgress < 100) {
        vitStatus.textContent = "ABORTED";
        vitStatus.style.color = "#f59e0b";
      }
    };

    palmBtn.addEventListener("pointerdown", startHold);
    window.addEventListener("pointerup", endHold);

    // Spore tap handlers on canvas
    canvas.onpointerdown = (e) => {
      if (phase !== "SPORES") return;
      const rect = canvas.getBoundingClientRect();
      const clickX = e.clientX - rect.left;
      const clickY = e.clientY - rect.top;

      spores.forEach((s) => {
        if (!s.alive) return;
        const d = Math.hypot(clickX - s.x, clickY - s.y);
        if (d <= s.r + 14) {
          s.alive = false;
          if (this.audio) this.audio.playZap();

          const remaining = spores.filter(sp => sp.alive).length;
          sporeCountLbl.textContent = `REMAINING: ${remaining}`;

          if (remaining === 0) {
            phase = "DONE";
            vitStatus.textContent = "100% CLEAN ✓";
            vitStatus.style.color = "#10b981";
            this._handleSuccess();
          }
        }
      });
    };

    this.onCurrentTaskGesture = (output) => {
      const g = output.gesture;
      if (phase === "HOLD") {
        if (g === "OPEN_PALM" || g === "PINCH" || output.handDetected) {
          if (!isHolding) {
            isHolding = true;
            vitStatus.textContent = "SCANNING (CAMERA DETECTED)...";
            vitStatus.style.color = "#00f0ff";
            palmBtn.classList.add("active");
            if (this.audio) this.audio.playBeep(440, 0.08);
          }
        } else if (isHolding) {
          isHolding = false;
          palmBtn.classList.remove("active");
        }
      } else if (phase === "SPORES") {
        if (g === "PINCH" || g === "FIST" || Math.abs(output.movement?.x || 0) > 0.35) {
          const liveSpore = spores.find(s => s.alive);
          if (liveSpore) {
            liveSpore.alive = false;
            if (this.audio) this.audio.playZap();
            const remaining = spores.filter(sp => sp.alive).length;
            sporeCountLbl.textContent = `REMAINING: ${remaining}`;
            if (remaining === 0) {
              phase = "DONE";
              vitStatus.textContent = "100% CLEAN ✓";
              vitStatus.style.color = "#10b981";
              this._handleSuccess();
            }
          }
        }
      }
    };

    this.activeCleanup = () => {
      if (animId) cancelAnimationFrame(animId);
      window.removeEventListener("pointerup", endHold);
    };
  }

  // =========================================================================
  // 4. SECURITY CAMS: 4-Monitor Surveillance & Decryption
  // =========================================================================
  _initSecurityCams() {
    if (this.hintEl) {
      this.hintEl.textContent = "Cam 03 is encrypted! Rotate Satellite Azimuth to 135° and Bandwidth to 94 MHz to clear feed.";
    }

    const container = document.createElement("div");
    container.className = "minigame-security";
    container.innerHTML = `
      <div class="cctv-grid">
        <div class="cctv-screen"><span class="cctv-tag">CAM 01 // CAFETERIA</span><canvas class="cctv-cv" width="180" height="90" data-id="1"></canvas></div>
        <div class="cctv-screen"><span class="cctv-tag">CAM 02 // CORRIDOR</span><canvas class="cctv-cv" width="180" height="90" data-id="2"></canvas></div>
        <div class="cctv-screen corrupted"><span class="cctv-tag alert">CAM 03 // REACTOR [ENCRYPTED]</span><canvas id="cv-cam3" class="cctv-cv" width="180" height="90"></canvas></div>
        <div class="cctv-screen"><span class="cctv-tag">CAM 04 // NAV</span><canvas class="cctv-cv" width="180" height="90" data-id="4"></canvas></div>
      </div>
      <div class="security-tuner">
        <div class="tuner-row">
          <label>DISH AZIMUTH: <strong id="lbl-azimuth">45°</strong> (TARGET: 135°)</label>
          <input type="range" id="slider-azimuth" min="0" max="360" value="45" />
        </div>
        <div class="tuner-row">
          <label>BANDWIDTH: <strong id="lbl-band">60.0 MHz</strong> (TARGET: 94.0 MHz)</label>
          <input type="range" id="slider-band" min="40" max="120" step="0.5" value="60" />
        </div>
        <button id="btn-sync-feed" class="primary" disabled>SYNC & SECURE SURVEILLANCE FEED</button>
      </div>
    `;
    this.contentEl.appendChild(container);

    const cvCam3 = container.querySelector("#cv-cam3");
    const ctx3 = cvCam3.getContext("2d");
    const sliderAz = container.querySelector("#slider-azimuth");
    const sliderBand = container.querySelector("#slider-band");
    const lblAz = container.querySelector("#lbl-azimuth");
    const lblBand = container.querySelector("#lbl-band");
    const syncBtn = container.querySelector("#btn-sync-feed");
    const camCanvases = container.querySelectorAll(".cctv-cv[data-id]");

    const targetAz = 135;
    const targetBand = 94.0;
    let animId = null;

    // Draw static feed on Cam 1, 2, 4
    camCanvases.forEach(cv => {
      const c = cv.getContext("2d");
      c.fillStyle = "#091220";
      c.fillRect(0, 0, cv.width, cv.height);
      c.strokeStyle = "rgba(0, 240, 255, 0.3)";
      c.strokeRect(10, 10, cv.width - 20, cv.height - 20);
      c.fillStyle = "#00f0ff";
      c.font = "9px monospace";
      c.fillText("FEED SECURE // 25 FPS", 20, 48);
    });

    const updateCam3 = () => {
      const curAz = parseFloat(sliderAz.value);
      const curBand = parseFloat(sliderBand.value);
      lblAz.textContent = `${Math.round(curAz)}°`;
      lblBand.textContent = `${curBand.toFixed(1)} MHz`;

      const dAz = Math.abs(curAz - targetAz);
      const dBand = Math.abs(curBand - targetBand);
      const clarity = Math.max(0, 1 - (dAz / 40 + dBand / 15));

      const w = cvCam3.width;
      const h = cvCam3.height;

      ctx3.fillStyle = "#050b14";
      ctx3.fillRect(0, 0, w, h);

      if (clarity > 0.85) {
        // Clear reactor security feed
        ctx3.fillStyle = "#1e293b";
        ctx3.fillRect(20, 20, w - 40, h - 40);
        ctx3.strokeStyle = "#10b981";
        ctx3.lineWidth = 2;
        ctx3.strokeRect(20, 20, w - 40, h - 40);
        ctx3.fillStyle = "#10b981";
        ctx3.font = "10px monospace";
        ctx3.fillText("REACTOR CORE: STABLE", 28, 48);

        syncBtn.disabled = false;
        syncBtn.classList.add("pulse");
      } else {
        // Render TV static noise
        const imgData = ctx3.createImageData(w, h);
        const data = imgData.data;
        for (let i = 0; i < data.length; i += 4) {
          const v = Math.random() * 255;
          data[i] = v;
          data[i + 1] = v;
          data[i + 2] = v;
          data[i + 3] = (1 - clarity) * 200;
        }
        ctx3.putImageData(imgData, 0, 0);

        ctx3.fillStyle = "#ef4444";
        ctx3.font = "10px monospace";
        ctx3.fillText("SIGNAL SCRAMBLED", 35, 48);
        syncBtn.disabled = true;
        syncBtn.classList.remove("pulse");
      }
    };

    sliderAz.oninput = () => {
      updateCam3();
      if (this.audio) this.audio.playClick();
    };
    sliderBand.oninput = () => {
      updateCam3();
      if (this.audio) this.audio.playClick();
    };
    updateCam3();

    syncBtn.onclick = () => {
      if (this.audio) this.audio.playClank();
      this._handleSuccess();
    };
  }

  // =========================================================================
  // 5. NAVIGATION CHART: Slingshot Waypoints & Hyperdrive Throttle
  // =========================================================================
  _initNavigationChart() {
    if (this.hintEl) {
      this.hintEl.textContent = "Connect all 3 Waypoints in sequence to the Jump Gate, then push the Warp Throttle!";
    }

    const container = document.createElement("div");
    container.className = "minigame-nav";
    container.innerHTML = `
      <div class="nav-layout">
        <canvas id="nav-canvas" width="360" height="260" class="nav-canvas"></canvas>
        <div class="nav-throttle-zone">
          <span class="throttle-lbl">WARP THROTTLE</span>
          <div class="throttle-track" id="throttle-track">
            <div class="throttle-handle" id="throttle-handle">ENGAGE</div>
          </div>
        </div>
      </div>
    `;
    this.contentEl.appendChild(container);

    const canvas = container.querySelector("#nav-canvas");
    const ctx = canvas.getContext("2d");
    const throttleTrack = container.querySelector("#throttle-track");
    const throttleHandle = container.querySelector("#throttle-handle");

    const waypoints = [
      { id: 1, label: "ALPHA", x: 60, y: 70, hit: false, r: 18 },
      { id: 2, label: "BETA", x: 180, y: 190, hit: false, r: 18 },
      { id: 3, label: "GAMMA", x: 260, y: 80, hit: false, r: 18 },
      { id: 4, label: "GATE", x: 320, y: 220, hit: false, r: 22 },
    ];

    let currentWpIndex = 0;
    let isDrawing = false;
    let pathPoints = [{ x: waypoints[0].x, y: waypoints[0].y }];
    waypoints[0].hit = true;

    const render = () => {
      ctx.fillStyle = "#050b16";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Celestial grid
      ctx.strokeStyle = "rgba(124, 148, 255, 0.1)";
      ctx.lineWidth = 1;
      for (let x = 0; x < canvas.width; x += 35) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
      }
      for (let y = 0; y < canvas.height; y += 35) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
      }

      // Draw Course Path
      if (pathPoints.length > 1) {
        ctx.save();
        ctx.strokeStyle = "#00f0ff";
        ctx.lineWidth = 3.5;
        ctx.shadowColor = "#00f0ff";
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.moveTo(pathPoints[0].x, pathPoints[0].y);
        for (let i = 1; i < pathPoints.length; i++) {
          ctx.lineTo(pathPoints[i].x, pathPoints[i].y);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Draw Waypoints
      waypoints.forEach((wp, idx) => {
        ctx.save();
        ctx.beginPath();
        ctx.arc(wp.x, wp.y, wp.r, 0, Math.PI * 2);
        ctx.fillStyle = wp.hit ? "#10b981" : (idx === currentWpIndex + 1 ? "#f59e0b" : "#1e293b");
        ctx.fill();

        ctx.strokeStyle = wp.hit ? "#ffffff" : "#7c94ff";
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 9px Arial";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(wp.label, wp.x, wp.y);
        ctx.restore();
      });
    };
    render();

    // Canvas touch/pointer path dragging
    const onPointerMove = (e) => {
      if (!isDrawing) return;
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;

      pathPoints.push({ x: px, y: py });
      if (pathPoints.length > 150) pathPoints.splice(1, 1);

      // Check next waypoint collision
      const nextWp = waypoints[currentWpIndex + 1];
      if (nextWp) {
        const d = Math.hypot(px - nextWp.x, py - nextWp.y);
        if (d <= nextWp.r + 10) {
          nextWp.hit = true;
          currentWpIndex++;
          if (this.audio) this.audio.playZap();

          if (currentWpIndex === waypoints.length - 1) {
            // All waypoints connected!
            isDrawing = false;
            throttleHandle.classList.add("ready");
            if (this.hintEl) this.hintEl.textContent = "WAYPOINTS LOCKED! PUSH THROTTLE UP!";
            if (this.audio) this.audio.playClick();
          }
        }
      }
      render();
    };

    canvas.onpointerdown = (e) => {
      if (currentWpIndex === waypoints.length - 1) return;
      isDrawing = true;
    };
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", () => { isDrawing = false; });

    // Throttle Dragging
    let throttleDragging = false;
    throttleHandle.onpointerdown = () => {
      if (currentWpIndex < waypoints.length - 1) return;
      throttleDragging = true;
    };

    window.addEventListener("pointermove", (e) => {
      if (!throttleDragging) return;
      const tRect = throttleTrack.getBoundingClientRect();
      const relY = Math.max(0, Math.min(tRect.height - 40, e.clientY - tRect.top));
      throttleHandle.style.top = `${relY}px`;

      if (relY <= 15 && !this.isCompleted) {
        throttleDragging = false;
        throttleHandle.style.top = "0px";
        if (this.audio) this.audio.playWarp();
        this._handleSuccess();
      }
    });

    window.addEventListener("pointerup", () => { throttleDragging = false; });

    this.activeCleanup = () => {
      window.removeEventListener("pointermove", onPointerMove);
    };
  }

  // =========================================================================
  // 6. COMMS ARRAY: Quantum Orbital Radio Scope
  // =========================================================================
  _initCommsArray() {
    if (this.hintEl) {
      this.hintEl.textContent = "Rotate Antenna Dish to zero in on the satellite transmission, then establish quantum uplink!";
    }

    const container = document.createElement("div");
    container.className = "minigame-comms";
    container.innerHTML = `
      <div class="comms-layout">
        <div class="radar-scope-wrapper">
          <canvas id="radar-canvas" width="240" height="240" class="radar-canvas"></canvas>
          <div class="radar-sweep-line"></div>
        </div>
        <div class="comms-panel">
          <div class="dish-rotator">
            <label>ANTENNA ANGLE: <strong id="lbl-dish-angle">0°</strong></label>
            <input type="range" id="slider-dish" min="0" max="360" value="0" />
          </div>
          <div class="signal-readout">
            <span>UPLINK STRENGTH:</span>
            <div class="signal-bars">
              <div class="s-bar" id="sb-1"></div>
              <div class="s-bar" id="sb-2"></div>
              <div class="s-bar" id="sb-3"></div>
              <div class="s-bar" id="sb-4"></div>
              <div class="s-bar" id="sb-5"></div>
            </div>
            <strong id="lbl-sig-quality">0%</strong>
          </div>
          <button id="btn-uplink" class="primary" disabled>ESTABLISH QUANTUM UPLINK</button>
        </div>
      </div>
    `;
    this.contentEl.appendChild(container);

    const canvas = container.querySelector("#radar-canvas");
    const ctx = canvas.getContext("2d");
    const sliderDish = container.querySelector("#slider-dish");
    const lblAngle = container.querySelector("#lbl-dish-angle");
    const lblQuality = container.querySelector("#lbl-sig-quality");
    const uplinkBtn = container.querySelector("#btn-uplink");
    const sBars = container.querySelectorAll(".s-bar");

    const targetAngle = Math.floor(Math.random() * 320 + 20);
    let animId = null;
    let sweepAngle = 0;

    const renderRadar = () => {
      sweepAngle += 0.035;
      const w = canvas.width;
      const h = canvas.height;
      const cx = w / 2;
      const cy = h / 2;

      ctx.fillStyle = "#020914";
      ctx.fillRect(0, 0, w, h);

      // Radar Concentric Circles
      ctx.strokeStyle = "rgba(16, 185, 129, 0.25)";
      ctx.lineWidth = 1.5;
      for (let r = 30; r <= 100; r += 35) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Radar Crosshairs
      ctx.beginPath();
      ctx.moveTo(cx, 10); ctx.lineTo(cx, h - 10);
      ctx.moveTo(10, cy); ctx.lineTo(w - 10, cy);
      ctx.stroke();

      // Satellite target ping
      const radTarget = (targetAngle * Math.PI) / 180;
      const satX = cx + Math.cos(radTarget) * 75;
      const satY = cy + Math.sin(radTarget) * 75;

      const curAngle = parseFloat(sliderDish.value);
      const radCur = (curAngle * Math.PI) / 180;
      const dishX = cx + Math.cos(radCur) * 90;
      const dishY = cy + Math.sin(radCur) * 90;

      // Draw Dish Vector Beam
      ctx.strokeStyle = "#00f0ff";
      ctx.lineWidth = 3;
      ctx.shadowColor = "#00f0ff";
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(dishX, dishY);
      ctx.stroke();

      // Diff & Quality
      let diff = Math.abs(curAngle - targetAngle);
      if (diff > 180) diff = 360 - diff;
      const quality = Math.max(0, Math.min(100, Math.round((1 - diff / 50) * 100)));

      // Draw satellite blip if radar sweep is near or quality is high
      ctx.fillStyle = quality > 85 ? "#10b981" : "rgba(239, 68, 68, 0.7)";
      ctx.beginPath();
      ctx.arc(satX, satY, quality > 85 ? 7 : 5, 0, Math.PI * 2);
      ctx.fill();

      // Update bars
      const activeCount = Math.floor(quality / 20);
      sBars.forEach((bar, idx) => {
        bar.className = idx < activeCount ? "s-bar active" : "s-bar";
      });
      lblQuality.textContent = `${quality}%`;

      if (quality >= 90) {
        uplinkBtn.disabled = false;
        uplinkBtn.classList.add("pulse");
      } else {
        uplinkBtn.disabled = true;
        uplinkBtn.classList.remove("pulse");
      }

      animId = requestAnimationFrame(renderRadar);
    };
    renderRadar();

    sliderDish.oninput = () => {
      lblAngle.textContent = `${sliderDish.value}°`;
      if (this.audio) this.audio.playClick();
    };

    uplinkBtn.onclick = () => {
      if (this.audio) this.audio.playSuccess();
      this._handleSuccess();
    };

    this.activeCleanup = () => {
      if (animId) cancelAnimationFrame(animId);
    };
  }

  // =========================================================================
  // 7. STORAGE FUEL: Antimatter Transfer & Pressure Relief
  // =========================================================================
  _initStorageFuel() {
    if (this.hintEl) {
      this.hintEl.textContent = "Hold PUMP FUEL to fill the canister. When pressure enters the RED danger zone, tap VENT VALVE!";
    }

    const container = document.createElement("div");
    container.className = "minigame-fuel";
    container.innerHTML = `
      <div class="fuel-layout">
        <div class="tank-col">
          <span class="tank-title">RESERVOIR</span>
          <div class="tank-frame"><div class="fuel-liquid" id="res-liquid" style="height:90%"></div></div>
        </div>
        <div class="pipe-bridge">
          <div class="fuel-pipe"><div class="flow-pulse" id="flow-pulse"></div></div>
          <div class="pressure-gauge">
            <span class="gauge-title">PRESSURE (PSI)</span>
            <div class="gauge-dial">
              <div class="gauge-needle" id="gauge-needle" style="transform: rotate(-60deg)"></div>
              <div class="gauge-danger-arc"></div>
            </div>
            <strong id="gauge-psi">35 PSI</strong>
          </div>
        </div>
        <div class="tank-col">
          <span class="tank-title">AUX CANISTER</span>
          <div class="tank-frame"><div class="fuel-liquid aux" id="aux-liquid" style="height:0%"></div></div>
          <strong id="aux-pct">0%</strong>
        </div>
      </div>
      <div class="fuel-actions">
        <button id="btn-pump-fuel" class="fuel-btn pump">
          <span>⚡ HOLD TO PUMP FUEL</span>
        </button>
        <button id="btn-vent-valve" class="fuel-btn vent">
          <span>💨 TAP TO VENT PRESSURE</span>
        </button>
      </div>
    `;
    this.contentEl.appendChild(container);

    const auxLiquid = container.querySelector("#aux-liquid");
    const auxPct = container.querySelector("#aux-pct");
    const resLiquid = container.querySelector("#res-liquid");
    const needle = container.querySelector("#gauge-needle");
    const psiLbl = container.querySelector("#gauge-psi");
    const pumpBtn = container.querySelector("#btn-pump-fuel");
    const ventBtn = container.querySelector("#btn-vent-valve");
    const flowPulse = container.querySelector("#flow-pulse");

    let isPumping = false;
    let auxLevel = 0;
    let pressure = 35; // 35 to 110 PSI
    let intervalId = null;

    const tick = () => {
      if (isPumping) {
        pressure += 1.4;
        flowPulse.classList.add("active");

        // Optimal pressure transfer
        if (pressure < 90) {
          auxLevel += 0.85;
        } else {
          // Overpressure stalls pump
          auxLevel += 0.15;
          if (this.audio) this.audio.playError();
        }

        resLiquid.style.height = `${Math.max(10, 90 - auxLevel * 0.8)}%`;
        auxLiquid.style.height = `${Math.min(100, auxLevel)}%`;
        auxPct.textContent = `${Math.min(100, Math.round(auxLevel))}%`;

        if (auxLevel >= 100 && !this.isCompleted) {
          if (this.audio) this.audio.playClank();
          this._handleSuccess();
          return;
        }
      } else {
        flowPulse.classList.remove("active");
        pressure = Math.max(35, pressure - 0.4);
      }

      // Needle rotation (-60deg to 60deg)
      const deg = -60 + ((pressure - 35) / 75) * 120;
      needle.style.transform = `rotate(${deg}deg)`;
      psiLbl.textContent = `${Math.round(pressure)} PSI`;
      psiLbl.style.color = pressure > 85 ? "#ef4444" : "#10b981";
    };

    intervalId = setInterval(tick, 50);

    const startPump = (e) => {
      e.preventDefault();
      isPumping = true;
      pumpBtn.classList.add("active");
    };
    const stopPump = () => {
      isPumping = false;
      pumpBtn.classList.remove("active");
    };

    pumpBtn.addEventListener("pointerdown", startPump);
    window.addEventListener("pointerup", stopPump);

    ventBtn.onclick = () => {
      pressure = Math.max(35, pressure - 28);
      if (this.audio) this.audio.playHiss();
      ventBtn.classList.add("active");
      setTimeout(() => ventBtn.classList.remove("active"), 150);
    };

    this.activeCleanup = () => {
      if (intervalId) clearInterval(intervalId);
      window.removeEventListener("pointerup", stopPump);
    };
  }

  // =========================================================================
  // 8. ADMIN SWIPE: Holographic ID Card & Cyber Cipher Keypad
  // =========================================================================
  _initAdminSwipe() {
    if (this.hintEl) {
      this.hintEl.textContent = "Swipe your Crew ID card into the scanner, then enter the 4-digit security code!";
    }

    const correctCode = [
      Math.floor(Math.random() * 9 + 1),
      Math.floor(Math.random() * 9 + 1),
      Math.floor(Math.random() * 9 + 1),
      Math.floor(Math.random() * 9 + 1),
    ];
    let enteredCode = [];
    let cardInserted = false;

    const container = document.createElement("div");
    container.className = "minigame-admin";
    container.innerHTML = `
      <div class="admin-terminal">
        <div class="card-slot-zone" id="card-slot">
          <div class="slot-opening"></div>
          <span class="slot-status" id="slot-status">INSERT CREW ID CARD</span>
        </div>
        <div class="id-card-draggable" id="crew-card">
          <div class="card-chip"></div>
          <div class="card-meta">
            <strong>CREW PASS</strong>
            <span>CLEARANCE L5</span>
          </div>
        </div>
        <div class="keypad-zone" id="keypad-zone" style="opacity:0.3; pointer-events:none;">
          <div class="cipher-display">
            <span class="target-code">CODE: <strong>${correctCode.join(" - ")}</strong></span>
            <div class="code-dots" id="code-dots">
              <span class="dot">_</span><span class="dot">_</span><span class="dot">_</span><span class="dot">_</span>
            </div>
          </div>
          <div class="keypad-grid">
            ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button class="key-btn" data-key="${n}">${n}</button>`).join("")}
            <button class="key-btn action" data-key="clr">CLR</button>
            <button class="key-btn" data-key="0">0</button>
            <button class="key-btn action enter" data-key="ok">OK</button>
          </div>
        </div>
      </div>
    `;
    this.contentEl.appendChild(container);

    const crewCard = container.querySelector("#crew-card");
    const slotStatus = container.querySelector("#slot-status");
    const keypadZone = container.querySelector("#keypad-zone");
    const codeDots = container.querySelectorAll(".code-dots .dot");
    const keyBtns = container.querySelectorAll(".key-btn");

    // Card Swipe / Click
    const handleCardInsert = () => {
      if (cardInserted) return;
      cardInserted = true;
      crewCard.classList.add("inserted");
      slotStatus.textContent = "CREW ID VERIFIED ✓";
      slotStatus.style.color = "#10b981";
      keypadZone.style.opacity = "1";
      keypadZone.style.pointerEvents = "all";
      if (this.hintEl) this.hintEl.textContent = "Card verified! Now enter the 4-digit code on the keypad.";
      if (this.audio) this.audio.playZap();
    };

    crewCard.onclick = handleCardInsert;

    // Keypad Logic
    keyBtns.forEach(btn => {
      btn.onclick = () => {
        if (!cardInserted || this.isCompleted) return;
        const key = btn.dataset.key;

        if (key === "clr") {
          enteredCode = [];
          if (this.audio) this.audio.playClick();
        } else if (key === "ok") {
          if (enteredCode.length === 4 && enteredCode.join("") === correctCode.join("")) {
            if (this.audio) this.audio.playSuccess();
            this._handleSuccess();
            return;
          } else {
            enteredCode = [];
            if (this.audio) this.audio.playError();
            slotStatus.textContent = "INVALID CODE // RETRY";
            slotStatus.style.color = "#ef4444";
          }
        } else {
          if (enteredCode.length < 4) {
            enteredCode.push(Number(key));
            if (this.audio) this.audio.playClick();
          }
        }

        // Update dots
        codeDots.forEach((d, idx) => {
          d.textContent = enteredCode[idx] !== undefined ? "•" : "_";
          d.className = enteredCode[idx] !== undefined ? "dot filled" : "dot";
        });

        // Auto verify upon 4th digit
        if (enteredCode.length === 4) {
          if (enteredCode.join("") === correctCode.join("")) {
            this._handleSuccess();
          } else {
            setTimeout(() => {
              enteredCode = [];
              codeDots.forEach(d => { d.textContent = "_"; d.className = "dot"; });
              if (this.audio) this.audio.playError();
            }, 300);
          }
        }
      };
    });

    this.onCurrentTaskGesture = (output) => {
      if (!cardInserted && (output.gesture === "PINCH" || output.gesture === "OPEN_PALM" || Math.abs(output.movement?.x || 0) > 0.35)) {
        handleCardInsert();
      }
    };
  }

  // 9. AMONG US O2 KEYPAD (Oxygen Sabotage Fix)
  _initOxygenO2() {
    const code = String(Math.floor(10000 + Math.random() * 90000));
    let entered = "";
    if (this.hintEl) this.hintEl.textContent = "Enter the 5-digit O2 override code from the sticky note and press OK!";

    const container = document.createElement("div");
    container.style.cssText = "display:flex; flex-direction:column; align-items:center; gap:14px; padding:12px;";
    container.innerHTML = `
      <div style="display:flex; align-items:center; gap:16px; width:100%; justify-content:center;">
        <div style="background:#fef08a; color:#1e293b; padding:12px 16px; border-radius:4px; transform:rotate(-3deg); box-shadow:0 4px 10px rgba(0,0,0,0.4); font-family:monospace; text-align:center;">
          <div style="font-size:10px; font-weight:800; color:#64748b;">TODAY'S O2 CODE</div>
          <div style="font-size:24px; font-weight:900; letter-spacing:3px; color:#0f172a;">${code}</div>
        </div>
        <div style="background:#0f172a; border:2px solid #38bdf8; border-radius:8px; padding:10px 18px; min-width:145px; text-align:center;">
          <div style="font-size:10px; color:#38bdf8; letter-spacing:1px;">O2 OVERRIDE</div>
          <div id="o2-display" style="font-family:monospace; font-size:22px; font-weight:900; letter-spacing:4px; color:#22c55e; min-height:28px;">_____</div>
        </div>
      </div>
      <div id="o2-pad" style="display:grid; grid-template-columns:repeat(3, 62px); gap:8px;">
        ${[1,2,3,4,5,6,7,8,9,"CLR",0,"OK"].map(k => `
          <button data-o2key="${k}" style="height:46px; font-size:16px; font-weight:800; border-radius:8px; border:1px solid #334155; background:${k === "OK" ? "#16a34a" : k === "CLR" ? "#dc2626" : "#1e293b"}; color:#fff; cursor:pointer;">${k}</button>
        `).join("")}
      </div>
    `;
    this.contentEl.appendChild(container);
    const display = container.querySelector("#o2-display");
    const renderDisp = () => {
      display.textContent = entered.padEnd(5, "_");
    };

    container.querySelectorAll("[data-o2key]").forEach((btn) => {
      btn.onclick = () => {
        const k = btn.dataset.o2key;
        if (k === "CLR") {
          entered = "";
          if (this.audio) this.audio.playClick();
          renderDisp();
        } else if (k === "OK") {
          if (entered === code) {
            this._handleSuccess();
          } else {
            entered = "";
            renderDisp();
            if (this.audio) this.audio.playError();
            if (this.hintEl) this.hintEl.textContent = "Wrong O2 code! Check the sticky note and try again.";
          }
        } else if (entered.length < 5) {
          entered += k;
          if (this.audio) this.audio.playClick();
          renderDisp();
        }
      };
    });
  }

  // 10. AMONG US REACTOR HANDPRINT SCANNER (Reactor Sabotage Fix)
  _initReactorMeltdown() {
    if (this.hintEl) this.hintEl.textContent = "HOLD the Reactor Hand Scanner pad until stability reaches 100%!";
    let progress = 0;
    let holding = false;
    let timer = null;

    const container = document.createElement("div");
    container.style.cssText = "display:flex; flex-direction:column; align-items:center; gap:16px; padding:14px;";
    container.innerHTML = `
      <div style="width:100%; max-width:260px; background:#0f172a; border:2px solid #ef4444; border-radius:10px; padding:10px;">
        <div style="display:flex; justify-content:space-between; font-size:12px; font-weight:800; color:#fca5a5; margin-bottom:6px;">
          <span>REACTOR CORE STABILITY</span>
          <span id="reactor-pct">0%</span>
        </div>
        <div style="width:100%; height:14px; background:#1e293b; border-radius:7px; overflow:hidden;">
          <div id="reactor-bar" style="width:0%; height:100%; background:linear-gradient(90deg, #ef4444, #22d3ee); transition:width 0.05s linear;"></div>
        </div>
      </div>
      <button id="reactor-hand-btn" style="width:150px; height:150px; border-radius:18px; border:3px solid #38bdf8; background:radial-gradient(circle, rgba(14,165,233,0.35), rgba(15,23,42,0.95)); color:#e0f2fe; font-size:14px; font-weight:900; cursor:pointer; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:8px; user-select:none;">
        <span style="font-size:46px;">🖐️</span>
        <span>HOLD HAND HERE</span>
      </button>
    `;
    this.contentEl.appendChild(container);

    const btn = container.querySelector("#reactor-hand-btn");
    const pctEl = container.querySelector("#reactor-pct");
    const barEl = container.querySelector("#reactor-bar");

    const startHold = (e) => {
      if (e) e.preventDefault();
      holding = true;
      btn.style.borderColor = "#22c55e";
      btn.style.boxShadow = "0 0 24px rgba(34,197,94,0.65)";
    };
    const stopHold = () => {
      holding = false;
      btn.style.borderColor = "#38bdf8";
      btn.style.boxShadow = "none";
    };

    btn.addEventListener("pointerdown", startHold);
    window.addEventListener("pointerup", stopHold);
    btn.addEventListener("pointerleave", stopHold);

    timer = setInterval(() => {
      if (!this.isOpenState) {
        clearInterval(timer);
        window.removeEventListener("pointerup", stopHold);
        return;
      }
      if (holding) {
        progress = Math.min(100, progress + 2.5);
        if (Math.floor(progress) % 20 === 0 && this.audio) this.audio.playClick();
      } else {
        progress = Math.max(0, progress - 1.5);
      }
      pctEl.textContent = `${Math.round(progress)}%`;
      barEl.style.width = `${progress}%`;
      if (progress >= 100) {
        clearInterval(timer);
        window.removeEventListener("pointerup", stopHold);
        this._handleSuccess();
      }
    }, 50);
  }

  // Fallback interactive task if any future task is added
  _initFallbackTask(task) {
    if (this.hintEl) this.hintEl.textContent = `Interact with the terminal to complete ${task.label || "task"}.`;
    const container = document.createElement("div");
    container.style.cssText = "padding:30px; text-align:center;";
    container.innerHTML = `
      <div style="font-size:42px; margin-bottom:12px;">🛠️</div>
      <p style="font-size:14px; color:#7c94ff; margin-bottom:20px;">CALIBRATING SYSTEM INTERFACE...</p>
      <button class="primary" id="btn-fallback-complete" style="padding:12px 28px; font-size:16px;">
        COMPLETE CALIBRATION
      </button>
    `;
    this.contentEl.appendChild(container);
    container.querySelector("#btn-fallback-complete").onclick = () => {
      this._handleSuccess();
    };
  }
}
