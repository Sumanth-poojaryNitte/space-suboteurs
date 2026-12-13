import { SocketClient } from "./network/SocketClient.js";
import { NetworkState } from "./network/NetworkState.js";
import { HandTracker } from "./gesture/HandTracker.js";
import { GestureController } from "./gesture/GestureController.js";
import { Renderer } from "./game/Renderer.js";
import { Minimap } from "./ui/Minimap.js";
import { SABOTAGE_ROOMS, TASKS, VENTS, roomAt, resolvePlayerMovement, clampToWalkable, walkableAt, setDoorsSabotaged } from "./game/MapData.js";
import { TaskAudio } from "./audio/TaskAudio.js";
import { TaskMinigames } from "./tasks/TaskMinigames.js";
import { AudioManager } from "./audio/AudioManager.js";
import { TouchControls } from "./ui/TouchControls.js";
import { Haptics } from "./ui/Haptics.js";

// =====================================================================
// SPACE SABOTEURS - MAIN
// =====================================================================
//
// Dual/Triple Input Pipeline:
// 1. Mobile Touch Controls:
//    TouchControls (Virtual Joystick + ergonomic Action buttons)
//    ↓
//    Normalized vector {x, y}
//    ↓
//    player_input → server
//
// 2. Hand Gesture Controls:
//    Webcam → HandTracker → MediaPipe → GestureController → player_input
//
// 3. Desktop Keyboard Controls:
//    WASD / Arrows → computeKeyboardVector() → player_input
// =====================================================================


// =====================================================================
// SETUP & NETWORK
// =====================================================================

function isPrivateOrLocalHost(hostname) {
  if (!hostname) return false;
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    /^192\.168\./.test(hostname) ||
    /^10\./.test(hostname) ||
    /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(hostname)
  );
}

function normalizeServerUrl(raw) {
  let val = String(raw || "").trim();
  if (!val) return "";
  if (!/^https?:\/\//i.test(val)) {
    val = `http://${val}`;
  }
  try {
    const u = new URL(val);
    if (!u.port && isPrivateOrLocalHost(u.hostname)) {
      u.port = "3001";
    }
    // Explicitly use http:// for local hotspot/LAN IPs (never inherit https:)
    if (isPrivateOrLocalHost(u.hostname)) {
      u.protocol = "http:";
    }
    return u.origin;
  } catch {
    return val;
  }
}

function getEffectiveGameServerUrl() {
  try {
    const saved = localStorage.getItem("ss_server_url");
    if (saved && saved.trim()) {
      return normalizeServerUrl(saved);
    }
  } catch {}

  const viteUrl = typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_GAME_SERVER_URL;
  const envUrl = viteUrl || (window.__ENV__ && window.__ENV__.GAME_SERVER_URL);
  if (envUrl && !envUrl.includes("localhost") && !envUrl.includes("127.0.0.1")) {
    return normalizeServerUrl(envUrl);
  }
  if (typeof window !== "undefined" && window.location && window.location.hostname) {
    const host = window.location.hostname;
    if (host !== "localhost" && host !== "127.0.0.1") {
      return `http://${host}:3001`;
    }
  }
  return normalizeServerUrl(envUrl) || "http://localhost:3001";
}

const GAME_SERVER_URL = getEffectiveGameServerUrl();

const socketClient = new SocketClient(GAME_SERVER_URL);
window.__spaceSaboteursSocket = socketClient;
window.__getEffectiveGameServerUrl = getEffectiveGameServerUrl;
window.__normalizeServerUrl = normalizeServerUrl;
const net = new NetworkState();
window._netStateRef = net;

const canvas = document.getElementById("game-canvas");
const renderer = new Renderer(canvas);

const minimap = new Minimap(
  document.getElementById("minimap-canvas")
);


// ---------------------------------------------------------------------
// AUDIO
// ---------------------------------------------------------------------

const audioManager = new AudioManager();
window.__spaceSaboteursAudio = audioManager;
const taskAudio = new TaskAudio();
const taskMinigames = new TaskMinigames({
  audio: taskAudio,
  onTaskComplete: (taskId) => {
    Haptics.taskSuccess();
    taskAudio.playSuccess();
    if (taskId === "oxygen_o2" || taskId === "reactor_meltdown") {
      const fixRoom = taskId === "oxygen_o2" ? "oxygen" : "reactor";
      if (net.isSoloPractice) {
        repairSoloSabotage(fixRoom);
      } else {
        socketClient.request("repair_sabotage", { room: fixRoom });
      }
      return;
    }
    if (net.isSoloPractice) {
      completeSoloTask(taskId);
    } else {
      socketClient.request("complete_task", { taskId });
    }
  },
  onTaskClose: () => {},
});


// =====================================================================
// TOUCH CONTROLS
// =====================================================================

const touchControls = new TouchControls({
  dynamicPosition: true,
  haptics: true,
});

let isGamePaused = false;


// =====================================================================
// CONTROL MODE MANAGEMENT
// =====================================================================

function isMobileDevice() {
  if (typeof navigator === "undefined") return false;
  const ua = (navigator.userAgent || navigator.vendor || window.opera || "").toLowerCase();
  const isTouchOnly = ("ontouchstart" in window || (navigator.maxTouchPoints && navigator.maxTouchPoints > 1));
  const hasMobileUa = /android|iphone|ipad|ipod|blackberry|iemobile|opera mini|mobile/i.test(ua);
  const isCoarse = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
  return hasMobileUa || (isTouchOnly && (isCoarse || (typeof window !== "undefined" && window.innerWidth < 850)));
}

function detectDefaultControlMode() {
  if (isMobileDevice() || (typeof window !== "undefined" && !window.isSecureContext)) {
    return isMobileDevice() ? "touch" : "keyboard";
  }
  try {
    const saved = localStorage.getItem("ss_control_mode");
    if (saved === "keyboard" || saved === "gesture") {
      return saved;
    }
  } catch {}
  return "keyboard";
}

let controlChoiceModalShown = false;

function promptControlChoiceIfNeeded() {
  if (isMobileDevice() || (typeof window !== "undefined" && !window.isSecureContext)) {
    setControlMode(isMobileDevice() ? "touch" : "keyboard");
    finishCalibration();
    return;
  }

  if (controlChoiceModalShown) return;
  controlChoiceModalShown = true;

  const modal = el("modal-control-choice");
  if (modal) {
    showModal("modal-control-choice", true);
  }
}

let controlMode = detectDefaultControlMode();
let usingKeyboard = controlMode === "keyboard";

function setControlMode(newMode, persist = true) {
  if (newMode !== "touch" && newMode !== "gesture" && newMode !== "keyboard") {
    return;
  }

  controlMode = newMode;
  usingKeyboard = controlMode === "keyboard";

  if (persist) {
    try {
      localStorage.setItem("ss_control_mode", controlMode);
    } catch {}
  }

  console.log(`[Controls] Control mode set to: ${controlMode}`);
  updateControlModeUI();

  if (gameScreenEntered) {
    applyControlModeToGame();
  }
}

function updateControlModeUI() {
  // Update main menu pills
  document.querySelectorAll("#menu-control-mode-toggle .mode-pill").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.mode === controlMode);
  });

  // Update pause menu buttons
  document.querySelectorAll("#pause-control-mode-group .mode-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.pauseMode === controlMode);
  });

  // Toggle touch options visibility in pause menu
  const touchOpts = el("pause-touch-options");
  if (touchOpts) {
    touchOpts.style.display = controlMode === "touch" ? "" : "none";
  }
}

function applyControlModeToGame() {
  if (!gameScreenEntered) return;

  const cameraPanel = el("camera-panel");

  if (controlMode === "touch") {
    touchControls.show();
    touchControls.setEnabled(true);
    if (cameraPanel) cameraPanel.style.display = "none";
    stopCamera();
  } else if (controlMode === "gesture") {
    touchControls.hide();
    if (cameraPanel) cameraPanel.style.display = "";
    if (!handTracker || !handTracker.isRunning()) {
      startCameraForGestureMode();
    }
  } else if (controlMode === "keyboard") {
    touchControls.hide();
    if (cameraPanel) cameraPanel.style.display = "none";
    stopCamera();
  }
}

async function startCameraForGestureMode() {
  try {
    const video = el("game-video") || el("calibration-video");
    if (!video) return;
    if (!handTracker) {
      handTracker = createHandTracker(video);
    }
    if (!handTracker.isRunning()) {
      await handTracker.start();
    }
    await attachGameCamera();
  } catch (err) {
    console.warn("[Controls] Could not start gesture camera:", err);
  }
}


// =====================================================================
// GESTURE / CAMERA STATE
// =====================================================================

let handTracker = null;
let gestureController = new GestureController();

let currentMovement = {
  x: 0,
  y: 0,
};

let calibrationLandmarks = null;

let calibrationStarted = false;
let gameScreenEntered = false;

let calibrationCanvas = null;
let gameHandCanvas = null;


// =====================================================================
// GAME STATE
// =====================================================================

let pendingRoomName = "";
let pendingAction = null;
let joinRoomCode = "";


// ---------------------------------------------------------------------
// IMPORTANT:
// null means "no vote selected yet".
// Once the player clicks a player or SKIP, the value is preserved
// throughout the meeting.
// ---------------------------------------------------------------------

let latestVoteTarget = null;

let fps = 0;
let frameCount = 0;
let fpsTimer = performance.now();
let lastFrameTime = performance.now();

let movementIntervalStarted = false;
let pingIntervalStarted = false;
let gameLoopStarted = false;
let socketEventsWired = false;
let rendererResizeAttached = false;

let lastObservedPhase = "LOBBY";


// =====================================================================
// CAMERA RESULT STATE
// =====================================================================

let latestHandResult = null;


// =====================================================================
// HELPERS
// =====================================================================

const el = (id) => document.getElementById(id);

function hasElement(id) {
  return !!document.getElementById(id);
}


// =====================================================================
// SCREEN MANAGEMENT
// =====================================================================

function showScreen(id) {
  document
    .querySelectorAll(".screen")
    .forEach((screen) => {
      screen.classList.remove("active");
      screen.classList.add("hidden");
      screen.style.display = "none";
    });

  const screen = el(id);

  if (screen) {
    screen.classList.remove("hidden");
    screen.classList.add("active");
    screen.style.display = "flex";
  }
}

function showModal(id, show) {
  const modal = el(id);

  if (!modal) {
    return;
  }

  modal.style.display = show ? "flex" : "none";
}


// =====================================================================
// MENU
// =====================================================================

if (el("btn-create-game")) {
  el("btn-create-game").onclick = () => {
    pendingAction = "create";

    if (el("modal-name-title")) {
      el("modal-name-title").textContent =
        "Create Game";
    }

    showModal("modal-name", true);
  };
}


if (el("btn-join-game")) {
  el("btn-join-game").onclick = () => {
    showModal("modal-join", true);
  };
}


if (el("btn-join-cancel")) {
  el("btn-join-cancel").onclick = () => {
    showModal("modal-join", false);
  };
}


if (el("btn-join-confirm")) {
  el("btn-join-confirm").onclick = () => {
    const code =
      el("input-room-code")?.value
        .trim()
        .toUpperCase();

    const name =
      el("input-join-name")?.value.trim();

    if (!code || !name) {
      return;
    }

    joinRoomCode = code;
    pendingRoomName = name;

    localStorage.setItem(
      "ss_name",
      pendingRoomName
    );

    showModal("modal-join", false);

    doJoin();
  };
}


if (el("btn-quick-play")) {
  el("btn-quick-play").onclick = () => {
    pendingAction = "quickplay";

    if (el("modal-name-title")) {
      el("modal-name-title").textContent =
        "Quick Play";
    }

    showModal("modal-name", true);
  };
}


if (el("btn-name-cancel")) {
  el("btn-name-cancel").onclick = () => {
    showModal("modal-name", false);
  };
}


if (el("btn-name-confirm")) {
  el("btn-name-confirm").onclick = () => {
    const name =
      el("input-name")?.value.trim();

    if (!name) {
      return;
    }

    pendingRoomName = name;

    localStorage.setItem(
      "ss_name",
      pendingRoomName
    );

    showModal("modal-name", false);

    if (pendingAction === "create") {
      doCreate();
    }

    if (pendingAction === "quickplay") {
      doQuickPlay();
    }
  };
}


if (el("btn-how-to-play")) {
  el("btn-how-to-play").onclick = () => {
    showModal("modal-help", true);
  };
}


// =====================================================================
// SOLO PRACTICE / OFFLINE BOT MODE
// =====================================================================

let soloDriftVx = 0;
let soloDriftVy = 0;
let lastFootstepTime = 0;
let lastHeartbeatTime = 0;
let lastFistKillTime = 0;

const SOLO_ROLES = ["CREWMATE", "IMPOSTER", "ENGINEER", "SCIENTIST", "JESTER"];
let currentSoloRoleIndex = 0;

function cycleSoloRole() {
  if (!net.isSoloPractice) return;
  currentSoloRoleIndex = (currentSoloRoleIndex + 1) % SOLO_ROLES.length;
  const newRole = SOLO_ROLES[currentSoloRoleIndex];
  net.privateState.role = newRole;
  net.role = newRole.toLowerCase();
  if (net.me) net.me.role = newRole.toLowerCase();
  updateHud();
  updateActionBar();
  Haptics.tap();
  showToast(`Role switched to: ${newRole}! (Click role badge to cycle)`);
}

function startSoloMeeting(reason) {
  Haptics.alarm();
  taskAudio.playAlarm();
  net.phase = "MEETING";
  latestVoteTarget = null;
  const reasonEl = el("meeting-reason");
  if (reasonEl) reasonEl.textContent = reason || "EMERGENCY MEETING";
  const timerEl = el("meeting-timer");
  if (timerEl) timerEl.textContent = "30";
  const overlay = el("meeting-overlay");
  if (overlay) overlay.style.display = "flex";
  renderMeeting();
}

function endSoloMeeting(ejectedId) {
  const overlay = el("meeting-overlay");
  if (overlay) overlay.style.display = "none";
  net.phase = "PLAYING";
  if (ejectedId && ejectedId !== "skip") {
    const ejected = net.players.get(ejectedId);
    if (ejected) {
      ejected.alive = false;
      showToast(`🚀 ${ejected.name} was ejected into deep space.`);
      if (net.privateState.role === "JESTER" && ejectedId === net.playerId) {
        showToast("🎉 JESTER VICTORY! You were voted out and won the game!");
      }
    }
  } else {
    showToast("No one was ejected (Skipped vote).");
  }
  updateActionBar();
}

const botWaypoints = [
  { x: 950, y: 240 },  // Cafeteria
  { x: 100, y: 250 },  // Reactor
  { x: 200, y: 510 },  // Electrical
  { x: 490, y: 620 },  // Medbay
  { x: 1240, y: 240 }, // Admin
  { x: 1750, y: 300 }, // Navigation
  { x: 1350, y: 620 }, // Storage
  { x: 840, y: 600 },  // Security
];
const botTargets = new Map();

function startSoloPracticeMode() {
  console.log("[Practice] Starting Offline Solo Practice Mode...");
  Haptics.tap();

  if (!isMobileDevice() && !controlChoiceModalShown) {
    promptControlChoiceIfNeeded();
  }

  net.isSoloPractice = true;
  net.serverTimeOffset = 0;
  net.roomId = "PRACTICE-SOLO";
  net.playerId = "pilot-01";
  net.role = "crewmate";
  net.privateState.role = "CREWMATE";
  net.phase = "PLAYING";
  net.bodies = [];

  const hostPlayer = {
    id: "pilot-01",
    name: localStorage.getItem("ss_name") || "Astronaut",
    color: localStorage.getItem("ss_color") || "#3b82f6",
    hat: localStorage.getItem("ss_hat") || "none",
    torchColor: localStorage.getItem("ss_torch") || "cyan",
    x: 950,
    y: 240,
    renderX: 950,
    renderY: 240,
    targetX: 950,
    targetY: 240,
    alive: true,
    connected: true,
    facingAngle: Math.PI / 2,
    role: "crewmate",
    ready: true,
  };

  const bot1 = {
    id: "bot-1",
    name: "Bot Cyan",
    color: "#06b6d4",
    hat: "antenna",
    x: 880,
    y: 260,
    renderX: 880,
    renderY: 260,
    targetX: 880,
    targetY: 260,
    alive: true,
    connected: true,
    facingAngle: 0,
    role: "crewmate",
  };

  const bot2 = {
    id: "bot-2",
    name: "Bot Orange",
    color: "#f97316",
    hat: "chef",
    x: 1020,
    y: 260,
    renderX: 1020,
    renderY: 260,
    targetX: 1020,
    targetY: 260,
    alive: true,
    connected: true,
    facingAngle: Math.PI,
    role: "crewmate",
  };

  const bot3 = {
    id: "bot-3",
    name: "Bot Pink",
    color: "#ec4899",
    hat: "horns",
    x: 950,
    y: 320,
    renderX: 950,
    renderY: 320,
    targetX: 950,
    targetY: 320,
    alive: true,
    connected: true,
    facingAngle: -Math.PI / 2,
    role: "saboteur",
  };

  net.players.clear();
  net.players.set(hostPlayer.id, hostPlayer);
  net.players.set(bot1.id, bot1);
  net.players.set(bot2.id, bot2);
  net.players.set(bot3.id, bot3);

  net.privateState.tasks = TASKS.map((t) => ({
    id: t.id,
    type: t.type,
    roomId: t.roomId,
    x: t.x,
    y: t.y,
    completed: false,
  }));

  const roleBadge = el("role-badge");
  if (roleBadge) {
    roleBadge.style.cursor = "pointer";
    roleBadge.onclick = cycleSoloRole;
  }

  updateTaskCounterUI();
  updateRoleDisplay();

  if (el("main-menu")) el("main-menu").style.display = "none";
  if (el("lobby-screen")) el("lobby-screen").style.display = "none";
  if (el("game-screen")) el("game-screen").style.display = "block";

  enterGameScreen();

  showToast("🚀 Solo Practice Mode: Click role badge to switch roles, explore, and test gestures!");
  if (isMobileDevice() && touchControls) {
    touchControls.setEnabled(true);
  }
}

function stepSoloBots() {
  const bots = ["bot-1", "bot-2", "bot-3"];
  const isZeroG = !!(net.sabotage && net.sabotage.type === "gravity");
  bots.forEach((id, idx) => {
    const bot = net.players.get(id);
    if (!bot || !bot.alive) return;

    if (isZeroG) {
      const t = Date.now() * 0.0022 + idx * 1.9;
      const targetNx = bot.x + Math.cos(t) * 2.8;
      const targetNy = bot.y + Math.sin(t * 1.3) * 2.8;
      const resolved = resolvePlayerMovement(bot.x, bot.y, targetNx, targetNy, 14);
      bot.x = resolved.x;
      bot.y = resolved.y;
      bot.renderX = resolved.x;
      bot.renderY = resolved.y;
      bot.targetX = resolved.x;
      bot.targetY = resolved.y;
      return;
    }

    if (!botTargets.has(id)) {
      botTargets.set(id, botWaypoints[(idx * 2) % botWaypoints.length]);
    }

    let target = botTargets.get(id);
    const dx = target.x - bot.x;
    const dy = target.y - bot.y;
    const dist = Math.hypot(dx, dy);

    if (dist < 40) {
      const nextIdx = Math.floor(Math.random() * botWaypoints.length);
      botTargets.set(id, botWaypoints[nextIdx]);
    } else {
      const speed = 1.7;
      const targetNx = bot.x + (dx / dist) * speed;
      const targetNy = bot.y + (dy / dist) * speed;
      const resolved = resolvePlayerMovement(bot.x, bot.y, targetNx, targetNy, 14);

      if (Math.hypot(resolved.x - bot.x, resolved.y - bot.y) < 0.2) {
        const nextIdx = Math.floor(Math.random() * botWaypoints.length);
        botTargets.set(id, botWaypoints[nextIdx]);
      } else {
        bot.x = resolved.x;
        bot.y = resolved.y;
        bot.renderX = resolved.x;
        bot.renderY = resolved.y;
        bot.targetX = resolved.x;
        bot.targetY = resolved.y;
        bot.facingAngle = Math.atan2(dy, dx);
      }
    }
  });
}

function completeSoloTask(taskId) {
  const tasks = net.privateState.tasks || [];
  const task = tasks.find((t) => t.id === taskId);
  if (task && !task.completed) {
    task.completed = true;
    showToast(`Task Complete: ${task.type || "Task"}!`);
    updateTaskCounterUI();
  }
}

if (el("btn-solo-practice")) {
  el("btn-solo-practice").onclick = () => {
    startSoloPracticeMode();
  };
}


if (el("btn-help-close")) {
  el("btn-help-close").onclick = () => {
    showModal("modal-help", false);
  };
}


function setMenuError(message) {
  if (el("menu-error")) {
    el("menu-error").textContent =
      message || "";
  }
}


// =====================================================================
// CONNECTION
// =====================================================================

async function ensureConnected() {
  if (socketClient.connected) {
    wireSocketEvents();
    return;
  }

  setConnectionUi("connecting");

  await socketClient.connect();

  wireSocketEvents();

  setConnectionUi("online");
}


// =====================================================================
// CREATE ROOM
// =====================================================================

async function doCreate() {
  try {
    await ensureConnected();

    const res =
      await socketClient.request(
        "create_room",
        {
          name: pendingRoomName,
          color: localStorage.getItem("ss_color") || undefined,
          hat: localStorage.getItem("ss_hat") || "none",
          torchColor: localStorage.getItem("ss_torch") || "cyan",
        }
      );

    if (res?.error) {
      setMenuError(
        describeError(res.error)
      );

      return;
    }

    onJoinedRoom(res);

  } catch (err) {
    console.error(
      "[Room] Create room error:",
      err
    );

    setMenuError(
      "Could not reach the game server. Check GAME_SERVER_URL."
    );
  }
}


// =====================================================================
// JOIN ROOM
// =====================================================================

async function doJoin() {
  try {
    await ensureConnected();

    const res =
      await socketClient.request(
        "join_room",
        {
          roomId: joinRoomCode,
          name: pendingRoomName,
          color: localStorage.getItem("ss_color") || undefined,
          hat: localStorage.getItem("ss_hat") || "none",
          torchColor: localStorage.getItem("ss_torch") || "cyan",
        }
      );

    if (res?.error) {
      setMenuError(
        describeError(res.error)
      );

      return;
    }

    onJoinedRoom(res);

  } catch (err) {
    console.error(
      "[Room] Join room error:",
      err
    );

    setMenuError(
      "Could not reach the game server. Check GAME_SERVER_URL."
    );
  }
}


// =====================================================================
// QUICK PLAY
// =====================================================================

async function doQuickPlay() {
  try {
    await ensureConnected();

    const res =
      await socketClient.request(
        "quick_play",
        {
          name: pendingRoomName,
          color: localStorage.getItem("ss_color") || undefined,
          hat: localStorage.getItem("ss_hat") || "none",
          torchColor: localStorage.getItem("ss_torch") || "cyan",
        }
      );

    if (res?.error) {
      setMenuError(
        describeError(res.error)
      );

      return;
    }

    onJoinedRoom(res);

  } catch (err) {
    console.error(
      "[Room] Quick play error:",
      err
    );

    setMenuError(
      "Could not reach the game server. Check GAME_SERVER_URL."
    );
  }
}


// =====================================================================
// SERVER ERRORS
// =====================================================================

function describeError(code) {
  const map = {
    ROOM_FULL:
      "That room is full (10/10 players).",

    GAME_ALREADY_STARTED:
      "That game has already started.",

    ROOM_NOT_FOUND:
      "No room with that code.",

    INVALID_ROOM_CODE:
      "Room codes are 6 letters/numbers.",

    INVALID_NAME:
      "Enter a name (1-16 characters).",
  };

  return map[code] || code;
}


// =====================================================================
// JOINED ROOM
// =====================================================================

function onJoinedRoom(res) {
  net.roomId = res.roomId;
  net.playerId = res.playerId;
  lastObservedPhase = "LOBBY";

  localStorage.setItem(
    `ss_reconnect_${res.roomId}`,
    res.reconnectToken || ""
  );

  localStorage.setItem(
    "ss_last_room",
    res.roomId
  );

  localStorage.setItem(
    "ss_name",
    pendingRoomName
  );

  setMenuError("");

  // Reset camera/game state.
  stopCamera();
  resetCameraState();

  // Reset vote selection when entering a room.
  latestVoteTarget = null;

  // Stop any previous game music.
  audioManager.stopBackgroundMusic();

  // Stop any previous meeting buzzer.
  audioManager.stopMeetingBuzzer();

  showModal(
    "modal-name",
    false
  );

  showModal(
    "modal-join",
    false
  );

  showScreen("screen-lobby");

  renderLobbyIfActive();
}


// =====================================================================
// SOCKET EVENTS
// =====================================================================

function wireSocketEvents() {
  if (socketEventsWired) {
    return;
  }

  socketEventsWired = true;

  // -------------------------------------------------------------------
  // FULL GAME STATE
  // -------------------------------------------------------------------

  socketClient.on(
    "game_state",
    (state) => {
      if (!state) {
        return;
      }

      const previousPhase =
        net.phase;

      net.applyFullState(state);

      if (net.sabotage) {
        const banner = el("sabotage-banner");
        if (banner && banner.style.display !== "block") {
          showSabotageBanner(net.sabotage);
        }
      } else {
        hideSabotageBanner();
      }

      renderLobbyIfActive();

      // ---------------------------------------------------------------
      // GAME START
      // ---------------------------------------------------------------

      if (
        state.phase === "PLAYING" &&
        previousPhase !== "PLAYING"
      ) {
        console.log(
          "[Game] PLAYING received."
        );

        beginPlayingSetup();
      }

      // ---------------------------------------------------------------
      // MEETING
      // ---------------------------------------------------------------

      if (state.phase === "MEETING") {

        // -------------------------------------------------------------
        // IMPORTANT:
        // Only clear the previous vote when a NEW meeting starts.
        //
        // Do NOT clear it every time showMeetingOverlay(true) runs.
        // game_state can arrive repeatedly during the meeting.
        // -------------------------------------------------------------

        if (previousPhase !== "MEETING") {
          latestVoteTarget = null;

          // Start the buzzer only when entering the meeting.
          // It will loop until the meeting closes.
          audioManager.startMeetingBuzzer();
        }

        showMeetingOverlay(true);

        renderMeeting();

      } else {

        // Meeting has closed.
        if (previousPhase === "MEETING") {
          audioManager.stopMeetingBuzzer();
        }

        showMeetingOverlay(false);
      }

      // ---------------------------------------------------------------
      // RETURN TO LOBBY
      // ---------------------------------------------------------------

      if (
        state.phase === "LOBBY" &&
        previousPhase !== "LOBBY"
      ) {
        resetGameStateForLobby();
      }

      updateHud();
    }
  );


  // -------------------------------------------------------------------
  // PLAYER MOVEMENT
  // -------------------------------------------------------------------

  socketClient.on(
    "player_moved",
    (list) => {
      net.applyMovementSnapshot(list);
    }
  );


  // -------------------------------------------------------------------
  // PRIVATE STATE
  // -------------------------------------------------------------------

  socketClient.on(
    "private_state",
    (priv) => {
      net.applyPrivateState(priv);
      updateHud();
    }
  );


  // -------------------------------------------------------------------
  // PLAYER JOINED
  // -------------------------------------------------------------------

  socketClient.on(
    "player_joined",
    (p) => {
      if (p) {
        logEvent(
          `${p.name} joined the room.`
        );
      }
    }
  );


  // -------------------------------------------------------------------
  // PLAYER LEFT
  // -------------------------------------------------------------------

  socketClient.on(
    "player_left",
    () => {
      renderLobbyIfActive();
    }
  );


  // -------------------------------------------------------------------
  // SYSTEM MESSAGE
  // -------------------------------------------------------------------

  socketClient.on(
    "system_message",
    (m) => {
      if (m?.text) {
        logEvent(m.text);
      }
    }
  );


  // -------------------------------------------------------------------
  // TASK
  // -------------------------------------------------------------------

  socketClient.on(
    "task_updated",
    (data) => {
      if (data?.progress) {
        net.taskProgress = data.progress;
      }
      updateHud();
    }
  );


  // -------------------------------------------------------------------
  // KILL
  // -------------------------------------------------------------------

  socketClient.on(
    "player_killed",
    (d) => {
      audioManager.playKillSound();

      const killer = d?.killerId ? net.players.get(d.killerId) : null;
      const victim = d?.victimId ? net.players.get(d.victimId) : null;
      if (killer && victim && renderer.triggerKarateKick) {
        renderer.triggerKarateKick(killer, victim);
      }

      if (d?.victimName) {
        logEvent(
          `${d.victimName} was killed.`
        );
      }
    }
  );


  // -------------------------------------------------------------------
  // BODY
  // -------------------------------------------------------------------

  socketClient.on(
    "body_created",
    () => {}
  );


  // -------------------------------------------------------------------
  // MEETING
  // -------------------------------------------------------------------

  socketClient.on(
    "meeting_started",
    () => {

      // Close any active task minigame
      if (taskMinigames && taskMinigames.isOpen()) {
        taskMinigames.close();
      }

      // A meeting_started event represents a fresh meeting.
      latestVoteTarget = null;

      showMeetingOverlay(true);

      // Start the looping meeting buzzer.
      audioManager.startMeetingBuzzer();

      renderMeeting();
    }
  );


  // -------------------------------------------------------------------
  // VOTE
  // -------------------------------------------------------------------

  socketClient.on(
    "vote_updated",
    () => {
      // Do NOT reset latestVoteTarget here.
      // The selected card must remain highlighted.
      renderMeeting();
    }
  );


  // -------------------------------------------------------------------
  // VOTING RESULTS
  // -------------------------------------------------------------------

  socketClient.on(
    "voting_results",
    (r) => {
      if (!r) {
        return;
      }

      if (r.tie) {
        logEvent(
          "The vote was tied — no one was ejected."
        );
      } else if (r.ejectedName) {
        logEvent(
          `${r.ejectedName} was ejected. They were ${
            r.ejectedRole === "IMPOSTER"
              ? "an Imposter"
              : "not an Imposter"
          }.`
        );
      } else {
        logEvent(
          "No one was ejected."
        );
      }
    }
  );


  // -------------------------------------------------------------------
  // SABOTAGE
  // -------------------------------------------------------------------

  socketClient.on(
    "sabotage_started",
    (s) => {
      net.sabotage = s;
      setDoorsSabotaged(!!(s && s.type === "doors"));
      Haptics.alarm();
      taskAudio.playAlarm();
      showSabotageBanner(s);
      updateActionBar();
    }
  );


  socketClient.on(
    "sabotage_updated",
    (s) => {
      net.sabotage = s;
      setDoorsSabotaged(!!(s && s.type === "doors"));
      showSabotageBanner(s);
    }
  );


  socketClient.on(
    "sabotage_repaired",
    () => {
      net.sabotage = null;
      setDoorsSabotaged(false);
      hideSabotageBanner();
      updateActionBar();

      logEvent(
        "Sabotage repaired."
      );
    }
  );


  // -------------------------------------------------------------------
  // CHAT
  // -------------------------------------------------------------------

  socketClient.on(
    "meeting_chat",
    (entry) => {
      appendChat(entry);
    }
  );


  // -------------------------------------------------------------------
  // GAME OVER
  // -------------------------------------------------------------------

  socketClient.on(
    "game_over",
    (results) => {
      showResults(results);
    }
  );


  // -------------------------------------------------------------------
  // DISCONNECT
  // -------------------------------------------------------------------

  if (socketClient.socket) {
    socketClient.socket.on(
      "disconnect",
      () => {
        setConnectionUi("offline");

        // Stop meeting buzzer if connection is lost.
        audioManager.stopMeetingBuzzer();

        if (el("connection-lost-banner")) {
          el(
            "connection-lost-banner"
          ).style.display =
            "block";
        }
      }
    );


    // -----------------------------------------------------------------
    // CONNECT
    // -----------------------------------------------------------------

    socketClient.socket.on(
      "connect",
      () => {
        setConnectionUi("online");

        if (el("connection-lost-banner")) {
          el(
            "connection-lost-banner"
          ).style.display =
            "none";
        }

        attemptReconnect();
      }
    );
  }
}


// =====================================================================
// RECONNECT
// =====================================================================

function attemptReconnect() {
  const roomId =
    net.roomId;

  if (!roomId) {
    return;
  }

  const token =
    localStorage.getItem(
      `ss_reconnect_${roomId}`
    );

  if (!token) {
    return;
  }

  socketClient.emit(
    "reconnect_to_room",
    {
      roomId,
      reconnectToken: token,
    }
  );
}


// =====================================================================
// CONNECTION UI
// =====================================================================

function setConnectionUi(state) {
  const dot =
    document.querySelector(
      "#connection-status .dot"
    );

  const text =
    el("connection-text");

  if (dot) {
    dot.className =
      "dot " + state;
  }

  if (text) {
    text.textContent =
      state.toUpperCase();
  }
}


// =====================================================================
// LOBBY
// =====================================================================

function renderLobbyIfActive() {
  const lobby =
    el("screen-lobby");

  if (
    !lobby ||
    !lobby.classList.contains("active")
  ) {
    return;
  }

  if (el("lobby-room-code")) {
    el("lobby-room-code").textContent =
      net.roomId || "------";
  }

  if (el("lobby-player-count")) {
    el("lobby-player-count").textContent =
      `${net.players.size}/10`;
  }

  const container =
    el("lobby-players");

  if (container) {
    container.innerHTML = "";

    net.players.forEach(
      (p) => {
        const row =
          document.createElement(
            "div"
          );

        row.className =
          "entry";

        row.innerHTML = `
          <span
            class="dot"
            style="background:${p.color}"
          ></span>

          <span>
            ${escapeHtml(p.name)}
            ${p.id === net.hostId ? " (host)" : ""}
            ${!p.connected ? " (disconnected)" : ""}
          </span>

          <span
            style="
              margin-left:auto;
              color:${p.ready ? "#2ecc71" : "#9aa5c7"}
            "
          >
            ${p.ready ? "READY" : ""}
          </span>
        `;

        container.appendChild(row);
      }
    );
  }

  if (el("setting-imposters")) {
    el("setting-imposters").textContent =
      net.settings.imposters ?? 1;
  }

  if (el("setting-cooldown")) {
    el("setting-cooldown").textContent =
      `${Math.round(
        (net.settings.killCooldownMs ?? 20000) / 1000
      )}s`;
  }

  if (el("setting-tasks")) {
    el("setting-tasks").textContent =
      net.settings.taskCount ?? 4;
  }

  const isHost =
    net.hostId === net.playerId;

  if (el("btn-start-game")) {
    el("btn-start-game").style.display =
      isHost
        ? "inline-block"
        : "none";
  }

  if (el("lobby-status")) {
    el("lobby-status").textContent =
      isHost
        ? "You are the host — start when ready."
        : "Waiting for host...";
  }

  if (net.phase === "COUNTDOWN") {
    if (el("lobby-status")) {
      el("lobby-status").textContent =
        "Starting...";
    }

    startCountdownUi();
  }
}


// =====================================================================
// READY
// =====================================================================

if (el("btn-ready")) {
  el("btn-ready").onclick = () => {
    const me =
      net.me;

    const nextReady =
      !(me && me.ready);

    socketClient.emit(
      "player_ready",
      {
        ready: nextReady,
      }
    );
  };
}


// =====================================================================
// START GAME
// =====================================================================

if (el("btn-start-game")) {
  el("btn-start-game").onclick =
    async () => {
      try {
        if (!isMobileDevice() && !controlChoiceModalShown) {
          promptControlChoiceIfNeeded();
        }
        const res =
          await socketClient.request(
            "start_game",
            {}
          );

        if (res?.error) {
          setMenuError(
            describeError(res.error)
          );
        }
      } catch (err) {
        console.error(
          "[Game] Start game failed:",
          err
        );
      }
    };
}


// =====================================================================
// LEAVE LOBBY
// =====================================================================

if (el("btn-leave-lobby")) {
  el("btn-leave-lobby").onclick =
    () => {
      socketClient.emit(
        "leave_room",
        {}
      );

      net.roomId = null;
      net.playerId = null;
      lastObservedPhase = "LOBBY";

      stopCamera();
      resetCameraState();

      latestVoteTarget = null;

      audioManager.stopBackgroundMusic();
      audioManager.stopMeetingBuzzer();

      showScreen(
        "screen-menu"
      );
    };
}


function startCountdownUi() {
  // Server-driven countdown.
}


// =====================================================================
// CAMERA CANVAS
// =====================================================================

function createHandCanvas(
  video,
  existingCanvas = null
) {
  if (!video) {
    return null;
  }

  const parent =
    video.parentElement;

  if (!parent) {
    return null;
  }

  const computed =
    getComputedStyle(parent);

  if (computed.position === "static") {
    parent.style.position =
      "relative";
  }

  let canvasOverlay =
    existingCanvas;

  if (!canvasOverlay) {
    canvasOverlay =
      document.createElement(
        "canvas"
      );

    canvasOverlay.className =
      "hand-landmark-overlay";

    canvasOverlay.setAttribute(
      "aria-hidden",
      "true"
    );

    parent.appendChild(
      canvasOverlay
    );
  }

  canvasOverlay.style.position =
    "absolute";

  canvasOverlay.style.left =
    "0";

  canvasOverlay.style.top =
    "0";

  canvasOverlay.style.width =
    "100%";

  canvasOverlay.style.height =
    "100%";

  canvasOverlay.style.pointerEvents =
    "none";

  canvasOverlay.style.zIndex =
    "5";

  return canvasOverlay;
}


// =====================================================================
// RESIZE HAND CANVAS
// =====================================================================

function resizeHandCanvas(
  video,
  canvasOverlay
) {
  if (
    !video ||
    !canvasOverlay
  ) {
    return;
  }

  const width =
    video.videoWidth ||
    video.clientWidth ||
    640;

  const height =
    video.videoHeight ||
    video.clientHeight ||
    480;

  if (
    canvasOverlay.width !== width ||
    canvasOverlay.height !== height
  ) {
    canvasOverlay.width =
      width;

    canvasOverlay.height =
      height;
  }
}


// =====================================================================
// DRAW HAND
// =====================================================================

function drawHandLandmarks(
  canvasOverlay,
  video,
  landmarks
) {
  if (
    !canvasOverlay ||
    !video
  ) {
    return;
  }

  const ctx =
    canvasOverlay.getContext("2d");

  if (!ctx) {
    return;
  }

  resizeHandCanvas(
    video,
    canvasOverlay
  );

  const width =
    canvasOverlay.width;

  const height =
    canvasOverlay.height;

  ctx.clearRect(
    0,
    0,
    width,
    height
  );

  if (
    !landmarks ||
    landmarks.length === 0
  ) {
    return;
  }

  const connections = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],

    [0, 5],
    [5, 6],
    [6, 7],
    [7, 8],

    [5, 9],
    [9, 10],
    [10, 11],
    [11, 12],

    [9, 13],
    [13, 14],
    [14, 15],
    [15, 16],

    [13, 17],
    [17, 18],
    [18, 19],
    [19, 20],

    [0, 17],
  ];

  // -------------------------------------------------------------------
  // Skeleton
  // -------------------------------------------------------------------

  ctx.lineWidth =
    3;

  ctx.strokeStyle =
    "#00ff88";

  ctx.lineCap =
    "round";

  connections.forEach(
    ([a, b]) => {
      const p1 =
        landmarks[a];

      const p2 =
        landmarks[b];

      if (!p1 || !p2) {
        return;
      }

      ctx.beginPath();

      ctx.moveTo(
        p1.x * width,
        p1.y * height
      );

      ctx.lineTo(
        p2.x * width,
        p2.y * height
      );

      ctx.stroke();
    }
  );


  // -------------------------------------------------------------------
  // Points
  // -------------------------------------------------------------------

  landmarks.forEach(
    (point, index) => {
      if (!point) {
        return;
      }

      const x =
        point.x * width;

      const y =
        point.y * height;

      ctx.beginPath();

      ctx.arc(
        x,
        y,
        index === 0
          ? 6
          : 4,
        0,
        Math.PI * 2
      );

      ctx.fillStyle =
        index === 0
          ? "#ffffff"
          : "#00ff88";

      ctx.fill();
    }
  );
}


// =====================================================================
// CLEAR HAND CANVAS
// =====================================================================

function clearHandCanvas(
  canvasOverlay
) {
  if (!canvasOverlay) {
    return;
  }

  const ctx =
    canvasOverlay.getContext("2d");

  if (!ctx) {
    return;
  }

  ctx.clearRect(
    0,
    0,
    canvasOverlay.width,
    canvasOverlay.height
  );
}


// =====================================================================
// CALIBRATION STATUS
// =====================================================================

function setCalibrationStatus(text) {
  const status =
    el("calibration-status");

  if (status) {
    status.textContent =
      text;
  }
}


// =====================================================================
// CAMERA ERROR MESSAGE
// =====================================================================

function cameraErrorMessage(err) {
  if (!err) {
    return "Camera could not be started.";
  }

  switch (err.message) {
    case "CAMERA_PERMISSION_DENIED":
      return (
        "Camera permission was denied. " +
        "Allow camera access in the browser and retry."
      );

    case "CAMERA_NOT_FOUND":
      return (
        "No camera was found. Connect a webcam or use keyboard controls."
      );

    case "CAMERA_IN_USE":
      return (
        "The camera is already being used by another application. " +
        "Close Camera, Teams, Zoom, Discord or other webcam apps."
      );

    case "CAMERA_SECURITY_ERROR":
      return (
        "Camera access is blocked. Use HTTPS or localhost."
      );

    case "CAMERA_UNSUPPORTED":
      return (
        "This browser does not support webcam access. Try Chrome or Edge."
      );

    case "CAMERA_VIDEO_ELEMENT_MISSING":
      return (
        "Camera video element was not found in index.html."
      );

    case "MEDIAPIPE_HANDS_NOT_LOADED":
      return (
        "MediaPipe Hands did not load. Check your internet connection and refresh."
      );

    case "MEDIAPIPE_CAMERA_NOT_LOADED":
      return (
        "MediaPipe Camera Utils did not load. Check your internet connection and refresh."
      );

    case "CAMERA_ABORTED":
      return (
        "Camera startup was interrupted. Please retry."
      );

    case "CAMERA_CONSTRAINT_ERROR":
      return (
        "The camera does not support the requested settings."
      );

    case "CAMERA_VIDEO_ERROR":
      return (
        "The browser could not play the camera video."
      );

    case "CAMERA_VIDEO_TIMEOUT":
      return (
        "The camera did not start in time. Please retry."
      );

    default:
      return (
        `Camera error: ${err.message || "Unknown error"}`
      );
  }
}


// =====================================================================
// PERMANENT HANDTRACKER RESULT CALLBACK
// =====================================================================

function handleHandTrackerResult(result) {
  if (!result) {
    return;
  }

  latestHandResult =
    result;

  const calibrationVideo =
    el("calibration-video");

  const gameVideo =
    el("game-video");

  // -------------------------------------------------------------------
  // CALIBRATION MODE
  // -------------------------------------------------------------------

  if (
    calibrationStarted &&
    !gameScreenEntered
  ) {
    if (result.detected) {
      calibrationLandmarks =
        result.landmarks;

      drawHandLandmarks(
        calibrationCanvas,
        calibrationVideo,
        result.landmarks
      );

      setCalibrationStatus(
        "HAND DETECTED ✓ — Hold your hand steady and press CALIBRATE."
      );

    } else {
      calibrationLandmarks =
        null;

      clearHandCanvas(
        calibrationCanvas
      );

      setCalibrationStatus(
        "Show your open hand clearly inside the camera box."
      );
    }

    return;
  }


  // -------------------------------------------------------------------
  // GAME MODE
  // -------------------------------------------------------------------

  if (
    gameScreenEntered &&
    !usingKeyboard
  ) {
    if (result.detected) {
      drawHandLandmarks(
        gameHandCanvas,
        gameVideo,
        result.landmarks
      );
    } else {
      clearHandCanvas(
        gameHandCanvas
      );
    }

    // ---------------------------------------------------------------
    // Gesture Controller
    // ---------------------------------------------------------------

    try {
      const output =
        gestureController.update(
          result
        );

      if (output) {
        currentMovement =
          output.movement || {
            x: 0,
            y: 0,
          };

        updateGestureIndicator(
          output,
          result
        );
      }

    } catch (err) {
      console.error(
        "[Gesture] Controller update failed:",
        err
      );

      currentMovement = {
        x: 0,
        y: 0,
      };
    }
  }
}


// =====================================================================
// CREATE HAND TRACKER
// =====================================================================

function createHandTracker(video) {
  if (!video) {
    throw new Error(
      "CAMERA_VIDEO_ELEMENT_MISSING"
    );
  }

  console.log(
    "[Camera] Creating HandTracker..."
  );

  return new HandTracker({
    videoEl: video,

    onResults: handleHandTrackerResult,

    onError: (error) => {
      console.error(
        "[Camera] HandTracker error:",
        error
      );

      // Automatically fall back to Touch/Keyboard if insecure hotspot URL blocks camera
      if (error && (error.code === "CAMERA_SECURITY_ERROR" || !window.isSecureContext)) {
        const fallbackMode = isMobileDevice() ? "touch" : "keyboard";
        setControlMode(fallbackMode);
        showToast(`Camera unavailable over HTTP hotspot — switched to ${fallbackMode.toUpperCase()} controls.`);
        finishCalibration();
        return;
      }

      const message =
        cameraErrorMessage(error);

      if (
        calibrationStarted &&
        !gameScreenEntered
      ) {
        setCalibrationStatus(
          message
        );
      }
    },
  });
}


// =====================================================================
// START CALIBRATION
// =====================================================================

async function startCalibration() {
  if (calibrationStarted) {
    return;
  }

  if (net.phase !== "PLAYING") {
    return;
  }

  calibrationStarted = true;
  gameScreenEntered = false;

  usingKeyboard = false;

  console.log(
    "[Camera] ========================================"
  );

  console.log(
    "[Camera] Starting camera calibration..."
  );

  console.log(
    "[Camera] ========================================"
  );

  showScreen(
    "screen-lobby"
  );

  const overlay =
    el("calibration-overlay");

  if (overlay) {
    overlay.classList.add(
      "active"
    );
  }

  setCalibrationStatus(
    "Requesting camera access..."
  );

  const video =
    el("calibration-video");

  if (!video) {
    calibrationStarted = false;

    setCalibrationStatus(
      "Camera video element was not found in index.html."
    );

    return;
  }

  const oldRetry =
    el("camera-retry-btn");

  if (oldRetry) {
    oldRetry.remove();
  }

  if (handTracker) {
    try {
      handTracker.stop();
    } catch (err) {
      console.warn(
        "[Camera] Previous tracker stop failed:",
        err
      );
    }

    handTracker = null;
  }

  calibrationLandmarks =
    null;

  latestHandResult =
    null;

  gestureController =
    new GestureController();

  currentMovement = {
    x: 0,
    y: 0,
  };

  video.autoplay =
    true;

  video.muted =
    true;

  video.playsInline =
    true;

  video.setAttribute(
    "autoplay",
    ""
  );

  video.setAttribute(
    "playsinline",
    ""
  );

  video.setAttribute(
    "muted",
    ""
  );

  video.style.display =
    "block";

  calibrationCanvas =
    createHandCanvas(
      video,
      calibrationCanvas
    );

  clearHandCanvas(
    calibrationCanvas
  );

  try {
    handTracker =
      createHandTracker(
        video
      );

    await handTracker.start();

    try {
      await video.play();
    } catch (playError) {
      console.warn(
        "[Camera] Video play warning:",
        playError
      );
    }

    resizeHandCanvas(
      video,
      calibrationCanvas
    );

    setCalibrationStatus(
      "Camera active — show your open hand inside the camera box."
    );

    console.log(
      "[Camera] Webcam started successfully."
    );

    console.log(
      "[Camera] MediaPipe hand tracking started successfully."
    );

  } catch (err) {
    console.error(
      "[Camera] Calibration startup failed:",
      err
    );

    if (handTracker) {
      try {
        handTracker.stop();
      } catch {}
    }

    handTracker = null;

    calibrationLandmarks =
      null;

    latestHandResult =
      null;

    clearHandCanvas(
      calibrationCanvas
    );

    calibrationStarted =
      false;

    currentMovement = {
      x: 0,
      y: 0,
    };

    let message =
      cameraErrorMessage(
        err
      );

    if (
      !window.isSecureContext &&
      location.hostname !== "localhost" &&
      location.hostname !== "127.0.0.1"
    ) {
      message +=
        " Open the game using HTTPS or localhost.";
    }

    setCalibrationStatus(
      message
    );

    createCameraRetryButton();
  }
}


// =====================================================================
// CAMERA RETRY
// =====================================================================

function createCameraRetryButton() {
  const overlay =
    el("calibration-overlay");

  if (!overlay) {
    return;
  }

  const oldRetry =
    el("camera-retry-btn");

  if (oldRetry) {
    oldRetry.remove();
  }

  const retry =
    document.createElement(
      "button"
    );

  retry.id =
    "camera-retry-btn";

  retry.textContent =
    "RETRY CAMERA";

  retry.className =
    "primary";

  retry.style.marginTop =
    "10px";

  retry.onclick =
    async () => {
      retry.disabled =
        true;

      retry.textContent =
        "STARTING...";

      calibrationStarted =
        false;

      await startCalibration();

      if (
        retry.parentElement
      ) {
        retry.remove();
      }
    };

  overlay.appendChild(
    retry
  );
}


// =====================================================================
// CALIBRATE BUTTON
// =====================================================================

if (el("btn-calibrate")) {
  el("btn-calibrate").onclick =
    () => {
      console.log(
        "[Camera] Calibrating gesture controller..."
      );

      try {
        if (
          calibrationLandmarks &&
          calibrationLandmarks.length >= 21
        ) {
          gestureController.calibrate(
            calibrationLandmarks
          );
        } else {
          // Reliable fallback: calibrate to center so player is NEVER blocked
          gestureController.neutral = { x: 0.5, y: 0.5 };
          gestureController.calibrated = true;
        }

        usingKeyboard = false;
        setControlMode("gesture");

        console.log(
          "[Camera] Gesture calibration complete.",
          gestureController.neutral
        );

        finishCalibration();

      } catch (err) {
        console.warn(
          "[Camera] Gesture calibration fallback used:",
          err
        );
        gestureController.neutral = { x: 0.5, y: 0.5 };
        gestureController.calibrated = true;
        usingKeyboard = false;
        setControlMode("gesture");
        finishCalibration();
      }
    };
}


// =====================================================================
// CALIBRATION FALLBACK BUTTONS (TOUCH & KEYBOARD)
// =====================================================================

if (el("btn-use-touch")) {
  el("btn-use-touch").onclick = () => {
    console.log("[Game] Switching to touch control from calibration.");
    setControlMode("touch");
    currentMovement = { x: 0, y: 0 };
    stopCamera();
    calibrationStarted = true;
    finishCalibration();
  };
}

if (el("btn-use-keyboard")) {
  el("btn-use-keyboard").onclick =
    () => {
      console.log(
        "[Game] Switching to keyboard control."
      );

      setControlMode("keyboard");

      currentMovement = {
        x: 0,
        y: 0,
      };

      stopCamera();

      calibrationStarted =
        true;

      finishCalibration();
    };
}


// =====================================================================
// STOP CAMERA
// =====================================================================

function stopCamera() {
  console.log(
    "[Camera] Stopping camera..."
  );

  if (handTracker) {
    try {
      handTracker.stop();
    } catch (err) {
      console.warn(
        "[Camera] HandTracker stop failed:",
        err
      );
    }

    handTracker =
      null;
  }

  const calibrationVideo =
    el("calibration-video");

  const gameVideo =
    el("game-video");

  [
    calibrationVideo,
    gameVideo,
  ].forEach(
    (video) => {
      if (!video) {
        return;
      }

      try {
        video.pause();
      } catch {}

      try {
        video.srcObject =
          null;
      } catch {}
    }
  );

  calibrationLandmarks =
    null;

  latestHandResult =
    null;

  currentMovement = {
    x: 0,
    y: 0,
  };

  clearHandCanvas(
    calibrationCanvas
  );

  clearHandCanvas(
    gameHandCanvas
  );

  updateGestureIndicator(
    {
      movement: {
        x: 0,
        y: 0,
      },
      gesture: "NONE",
      handDetected: false,
      confidence: 0,
    },
    {
      detected: false,
    }
  );

  console.log(
    "[Camera] Camera stopped."
  );
}


// =====================================================================
// RESET CAMERA STATE
// =====================================================================

function resetCameraState() {
  calibrationStarted =
    false;

  gameScreenEntered =
    false;

  calibrationLandmarks =
    null;

  latestHandResult =
    null;

  currentMovement = {
    x: 0,
    y: 0,
  };

  gestureController =
    new GestureController();

  clearHandCanvas(
    calibrationCanvas
  );

  clearHandCanvas(
    gameHandCanvas
  );

  const retry =
    el("camera-retry-btn");

  if (retry) {
    retry.remove();
  }

  const overlay =
    el("calibration-overlay");

  if (overlay) {
    overlay.classList.remove(
      "active"
    );
  }
}


// =====================================================================
// RESET GAME STATE FOR LOBBY
// =====================================================================

function resetGameStateForLobby() {
  // Prevent routing to lobby screen if the client is not currently in an active room
  if (!net.roomId) {
    return;
  }

  controlChoiceModalShown = false;
  showModal("modal-control-choice", false);
  stopCamera();

  resetCameraState();

  touchControls.hide();
  isGamePaused = false;
  showModal("modal-pause", false);

  // Reset meeting vote.
  latestVoteTarget = null;

  // Stop game background music.
  audioManager.stopBackgroundMusic();

  // Stop meeting buzzer.
  audioManager.stopMeetingBuzzer();

  showMeetingOverlay(
    false
  );

  hideSabotageBanner();

  if (el("results-overlay")) {
    el("results-overlay").classList.remove(
      "active"
    );
  }

  if (el("camera-panel")) {
    el("camera-panel").style.display =
      "";
  }

  showScreen(
    "screen-lobby"
  );

  renderLobbyIfActive();
}


// =====================================================================
// FINISH CALIBRATION
// =====================================================================

function finishCalibration() {
  const overlay =
    el("calibration-overlay");

  if (overlay) {
    overlay.classList.remove(
      "active"
    );
  }

  enterGameScreen();
}


// =====================================================================
// ATTACH GAME CAMERA
// =====================================================================

async function attachGameCamera() {
  if (usingKeyboard) {
    return;
  }

  if (!handTracker) {
    console.warn(
      "[Game] Cannot attach camera: HandTracker missing."
    );

    return;
  }

  if (!handTracker.isRunning()) {
    console.warn(
      "[Game] Cannot attach camera: HandTracker is not running."
    );

    return;
  }

  const gameVideo =
    el("game-video");

  if (!gameVideo) {
    console.error(
      "[Game] #game-video not found."
    );

    return;
  }

  gameVideo.autoplay =
    true;

  gameVideo.muted =
    true;

  gameVideo.playsInline =
    true;

  gameVideo.setAttribute(
    "autoplay",
    ""
  );

  gameVideo.setAttribute(
    "playsinline",
    ""
  );

  gameVideo.setAttribute(
    "muted",
    ""
  );

  gameVideo.style.display =
    "block";

  gameHandCanvas =
    createHandCanvas(
      gameVideo,
      gameHandCanvas
    );

  clearHandCanvas(
    gameHandCanvas
  );

  const stream =
    handTracker.getStream();

  if (!stream) {
    console.error(
      "[Game] HandTracker has no active stream."
    );

    return;
  }

  gameVideo.srcObject =
    stream;

  try {
    await gameVideo.play();

    console.log(
      "[Game] Game camera preview started."
    );

  } catch (err) {
    console.warn(
      "[Game] Game video play warning:",
      err
    );
  }

  resizeHandCanvas(
    gameVideo,
    gameHandCanvas
  );

  console.log(
    "[Game] Same camera stream attached to game preview."
  );
}


// =====================================================================
// ENTER GAME SCREEN
// =====================================================================

async function enterGameScreen() {
  if (gameScreenEntered) {
    showScreen(
      "screen-game"
    );

    // Make sure music is running.
    audioManager.startBackgroundMusic();

    return;
  }

  if (controlMode === "gesture") {
    if (!handTracker) {
      console.warn(
        "[Game] HandTracker is not ready for gesture mode."
      );

      return;
    }

    if (!handTracker.isRunning()) {
      console.warn(
        "[Game] HandTracker exists but is not running."
      );

      return;
    }
  }

  gameScreenEntered =
    true;

  showScreen(
    "screen-game"
  );

  // -------------------------------------------------------------------
  // START GAME MUSIC
  // -------------------------------------------------------------------

  audioManager.startBackgroundMusic();

  renderer.resize();

  if (net?.me) {
    const mx = Number.isFinite(net.me.renderX) ? net.me.renderX : net.me.x;
    const my = Number.isFinite(net.me.renderY) ? net.me.renderY : net.me.y;
    if (Number.isFinite(mx) && Number.isFinite(my)) {
      renderer.camera.x = mx;
      renderer.camera.y = my;
      renderer.camera.targetX = mx;
      renderer.camera.targetY = my;
    }
  }

  if (!rendererResizeAttached) {
    rendererResizeAttached =
      true;

    window.addEventListener(
      "resize",
      () => {
        renderer.resize();

        if (controlMode === "gesture") {
          resizeHandCanvas(
            el("game-video"),
            gameHandCanvas
          );

          resizeHandCanvas(
            el("calibration-video"),
            calibrationCanvas
          );
        }
      }
    );
  }

  // Initialize and configure touch controls container
  touchControls.init(el("touch-controls"));

  const cameraPanel = el("camera-panel");

  if (controlMode === "touch") {
    touchControls.show();
    touchControls.setEnabled(true);
    if (cameraPanel) {
      cameraPanel.style.display = "none";
    }
  } else if (controlMode === "gesture") {
    touchControls.hide();
    if (cameraPanel) {
      cameraPanel.style.display = "";
    }
    await attachGameCamera();
  } else {
    // keyboard
    touchControls.hide();
    if (cameraPanel) {
      cameraPanel.style.display = "none";
    }
    currentMovement = {
      x: 0,
      y: 0,
    };
  }

  if (!gameLoopStarted) {
    gameLoopStarted =
      true;

    lastFrameTime =
      performance.now();

    fpsTimer =
      performance.now();

    requestAnimationFrame(
      gameLoop
    );
  }

  if (!movementIntervalStarted) {
    movementIntervalStarted =
      true;

    setInterval(
      sendMovementInput,
      1000 / 18
    );
  }

  if (!pingIntervalStarted) {
    pingIntervalStarted =
      true;

    setInterval(
      pingServer,
      2000
    );
  }

  console.log(
    "[Game] Game screen entered."
  );
}


// =====================================================================
// GESTURE INDICATOR
// =====================================================================

function updateGestureIndicator(
  output,
  rawResult
) {
  if (!output) {
    return;
  }

  const handDetected =
    output.handDetected ??
    rawResult?.detected ??
    false;

  if (el("gesture-name")) {
    el("gesture-name").textContent =
      output.gesture ||
      "NONE";
  }

  if (el("hand-control-state")) {
    el("hand-control-state").textContent =
      handDetected
        ? "ON"
        : "SEARCHING";
  }

  if (el("dbg-hand")) {
    el("dbg-hand").textContent =
      handDetected
        ? "DETECTED"
        : "LOST";
  }

  if (el("dbg-conf")) {
    const confidence =
      Number(
        output.confidence
      ) || 0;

    el("dbg-conf").textContent =
      confidence > 0
        ? `${Math.round(
            confidence * 100
          )}%`
        : "-";
  }

  if (el("dbg-gesture")) {
    el("dbg-gesture").textContent =
      output.gesture ||
      "NONE";
  }

  const x =
    Number(
      output.movement?.x
    ) || 0;

  const y =
    Number(
      output.movement?.y
    ) || 0;

  if (el("dbg-movement")) {
    el("dbg-movement").textContent =
      `x:${x.toFixed(2)} y:${y.toFixed(2)}`;
  }

  if (el("gesture-move")) {
    let direction =
      "STOP";

    if (
      Math.abs(x) > 0.2
    ) {
      direction =
        x > 0
          ? "RIGHT"
          : "LEFT";
    }

    if (
      Math.abs(y) > 0.2
    ) {
      direction =
        y > 0
          ? "DOWN"
          : "UP";
    }

    if (
      Math.abs(x) > 0.2 &&
      Math.abs(y) > 0.2
    ) {
      if (x > 0 && y > 0) {
        direction =
          "DOWN-RIGHT";
      } else if (x > 0 && y < 0) {
        direction =
          "UP-RIGHT";
      } else if (x < 0 && y > 0) {
        direction =
          "DOWN-LEFT";
      } else if (x < 0 && y < 0) {
        direction =
          "UP-LEFT";
      }
    }

    el("gesture-move").textContent =
      `MOVE — ${direction}`;
  }

  // -------------------------------------------------------------------
  // GESTURE MICRO-MECHANICS
  // -------------------------------------------------------------------

  // 1. Minigame Hand Gesture Routing
  if (taskMinigames && taskMinigames.isOpen()) {
    taskMinigames.handleGesture(output);
  }

  // 2. Physical Hand Raise during Voting Meetings
  if (net.phase === "MEETING") {
    const me = net.me;
    if (me) {
      const isRaising = output.gesture === "RAISE_HAND";
      if (me.wantsToSpeak !== isRaising) {
        me.wantsToSpeak = isRaising;
        renderMeeting();
      }
    }
  }

  // 3. Saboteur Sneak Attack: Fist Clench / Karate Chop Kill
  if (output.gesture === "FIST") {
    const role = (net.privateState.role || net.role || "").toUpperCase();
    if (role === "IMPOSTER" || role === "SABOTEUR") {
      const now = Date.now();
      if (now - lastFistKillTime > 1600) {
        const target = findNearestKillTarget();
        if (target) {
          lastFistKillTime = now;
          handleKillAction();
        }
      }
    }
  }
}


// =====================================================================
// CAMERA HIDE / SHOW
// =====================================================================

if (el("hide-camera-btn")) {
  el("hide-camera-btn").onclick =
    () => {
      const panel =
        el("camera-panel");

      if (!panel) {
        return;
      }

      panel.classList.toggle(
        "hidden"
      );

      el("hide-camera-btn").textContent =
        panel.classList.contains(
          "hidden"
        )
          ? "SHOW"
          : "HIDE";
    };
}


// =====================================================================
// KEYBOARD
// =====================================================================

const keysDown =
  new Set();


window.addEventListener(
  "keydown",
  (e) => {
    const key =
      e.key.toLowerCase();

    keysDown.add(
      key
    );

    if (key === "e" || key === " ") {
      const activeEl = document.activeElement;
      const isInput = activeEl && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA");
      if (!isInput && taskMinigames && !taskMinigames.isOpen()) {
        handleUseAction();
      }
    }

    if (key === "v") {
      const activeEl = document.activeElement;
      const isInput = activeEl && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA");
      if (!isInput && taskMinigames && !taskMinigames.isOpen() && window._nearestVent) {
        handleVentAction();
      }
    }

    if (e.key === "F3") {
      e.preventDefault();

      const debug =
        el("debug-panel");

      if (debug) {
        debug.classList.toggle(
          "active"
        );
      }
    }
  }
);


window.addEventListener(
  "keyup",
  (e) => {
    keysDown.delete(
      e.key.toLowerCase()
    );
  }
);


function computeKeyboardVector() {
  let x = 0;
  let y = 0;

  if (
    keysDown.has("a") ||
    keysDown.has("arrowleft")
  ) {
    x -= 1;
  }

  if (
    keysDown.has("d") ||
    keysDown.has("arrowright")
  ) {
    x += 1;
  }

  if (
    keysDown.has("w") ||
    keysDown.has("arrowup")
  ) {
    y -= 1;
  }

  if (
    keysDown.has("s") ||
    keysDown.has("arrowdown")
  ) {
    y += 1;
  }

  const magnitude =
    Math.hypot(
      x,
      y
    );

  if (magnitude > 0) {
    return {
      x:
        x / magnitude,

      y:
        y / magnitude,
    };
  }

  return {
    x: 0,
    y: 0,
  };
}


// =====================================================================
// MOVEMENT
// =====================================================================

function sendMovementInput() {
  if (
    net.phase !== "PLAYING"
  ) {
    return;
  }

  if (isGamePaused) {
    socketClient.emit(
      "player_input",
      {
        x: 0,
        y: 0,
      }
    );
    return;
  }

  let vector = { x: 0, y: 0 };
  if (controlMode === "touch") {
    vector = touchControls.getMovementVector();
    if (vector.x === 0 && vector.y === 0 && keysDown.size > 0) {
      vector = computeKeyboardVector();
    }
  } else if (controlMode === "keyboard") {
    vector = computeKeyboardVector();
  } else {
    vector = currentMovement;
  }

  const x =
    Math.max(
      -1,
      Math.min(
        1,
        Number(vector?.x) || 0
      )
    );

  const y =
    Math.max(
      -1,
      Math.min(
        1,
        Number(vector?.y) || 0
      )
    );

  if (Math.hypot(x, y) > 0.05 && net.me) {
    net.me.facingAngle = Math.atan2(y, x);
  }

  const roleStr = String(net.privateState?.role || net.role || "").toUpperCase();
  const isImposter = roleStr === "IMPOSTER" || roleStr === "SABOTEUR";
  const isZeroG = !!(net.sabotage && net.sabotage.type === "gravity");

  if (net.isSoloPractice) {
    const me = net.me;
    if (me && me.alive && !me.inVent) {
      let vx = x;
      let vy = y;

      if (isZeroG) {
        // Both crewmates and imposters lose manual control and float in Zero-G
        const t = Date.now() * 0.0022;
        vx = Math.cos(t) * 0.72;
        vy = Math.sin(t * 1.3) * 0.72;
      }

      const speed = 4.2;
      const targetX = me.x + vx * speed;
      const targetY = me.y + vy * speed;

      // Enforce strict solid wall collisions and sliding physics!
      const resolved = resolvePlayerMovement(me.x, me.y, targetX, targetY, 14);
      me.x = resolved.x;
      me.y = resolved.y;
      me.renderX = resolved.x;
      me.renderY = resolved.y;
      me.targetX = resolved.x;
      me.targetY = resolved.y;
    }
    stepSoloBots();
    return;
  }

  socketClient.emit(
    "player_input",
    {
      x: (isZeroG || net.me?.inVent) ? 0 : x,
      y: (isZeroG || net.me?.inVent) ? 0 : y,
    }
  );
}


// =====================================================================
// GAME LOOP
// =====================================================================

function gameLoop(now) {
  const dt =
    Math.min(
      0.1,
      (now - lastFrameTime) / 1000
    );

  lastFrameTime =
    now;

  net.step(dt);

  const me =
    net.me;

  if (me) {
    renderer.centerCameraOn(
      me.renderX,
      me.renderY
    );
  }

  const localTasks =
    net.privateState.tasks ||
    [];

  renderer.draw(
    net,
    localTasks
  );

  minimap.draw(
    net,
    !!net.sabotage &&
      net.sabotage.type ===
        "electrical"
  );

  // Procedural audio: footsteps & heartbeat proximity tension
  if (me && me.alive) {
    const isMoving = Math.hypot(Number(me.input?.x) || 0, Number(me.input?.y) || 0) > 0.08 || (net.isSoloPractice && Math.hypot(currentMovement.x, currentMovement.y) > 0.08);
    if (isMoving && now - lastFootstepTime > 320) {
      lastFootstepTime = now;
      taskAudio.playFootstep();
    }

    if (now - lastHeartbeatTime > 1400) {
      let dangerClose = false;
      const allPlayers = net.players instanceof Map ? Array.from(net.players.values()) : (Array.isArray(net.players) ? net.players : []);
      for (const p of allPlayers) {
        if (p.id !== net.playerId && p.alive && (p.role === "saboteur" || p.role === "imposter")) {
          const d = Math.hypot(me.renderX - (p.renderX ?? p.x), me.renderY - (p.renderY ?? p.y));
          if (d < 240) {
            dangerClose = true;
            break;
          }
        }
      }
      if (dangerClose) {
        lastHeartbeatTime = now;
        taskAudio.playHeartbeat();
        Haptics.heartbeat();
      }
    }
  }

  updateInteractPrompt();

  // Auto-close minigame if player walks away or dies
  if (taskMinigames && taskMinigames.isOpen() && me) {
    const activeTaskId = taskMinigames.getCurrentTaskId();
    const activeTaskDef = TASKS.find((t) => t.id === activeTaskId);
    if (activeTaskDef) {
      const dist = Math.hypot(me.renderX - activeTaskDef.x, me.renderY - activeTaskDef.y);
      if (dist > 120 || !me.alive) {
        taskMinigames.close();
      }
    }
  }

  updateActionBar();

  updateDebugPanel();

  frameCount +=
    1;

  if (
    now - fpsTimer >
    500
  ) {
    fps =
      Math.round(
        (frameCount * 1000) /
          (now - fpsTimer)
      );

    frameCount =
      0;

    fpsTimer =
      now;
  }

  requestAnimationFrame(
    gameLoop
  );
}


// =====================================================================
// INTERACTION PROMPT
// =====================================================================

function updateInteractPrompt() {
  const me =
    net.me;

  const prompt =
    el("interact-prompt");

  if (!prompt) {
    return;
  }

  if (
    !me ||
    !me.alive
  ) {
    prompt.style.display =
      "none";

    window._nearestInteractable =
      null;
    window._canRepairSabotage =
      null;
    window._nearestVent =
      null;

    return;
  }

  const localTasks =
    net.privateState.tasks ||
    [];

  const nearest =
    renderer.nearestInteractable(
      me.renderX,
      me.renderY,
      localTasks,
      net.bodies,
      net.privateState.taskRange ||
        70
    );

  window._nearestInteractable =
    nearest;

  // Check if player is standing in a room that repairs active sabotage
  window._canRepairSabotage = null;
  if (net.sabotage) {
    const currentRoom = roomAt(me.renderX, me.renderY);
    const needed = SABOTAGE_ROOMS[net.sabotage.type] || [];
    if (needed.includes(currentRoom)) {
      window._canRepairSabotage = currentRoom;
    }
  }

  // Check if Imposter or Engineer is near a Vent
  window._nearestVent = null;
  const roleStr = String(net.privateState?.role || net.role || "").toLowerCase();
  if (roleStr === "imposter" || roleStr === "engineer") {
    const vent = VENTS.find((v) => Math.hypot(v.x - me.renderX, v.y - me.renderY) < 75);
    if (vent) {
      window._nearestVent = vent;
    }
  }

  if (nearest) {
    prompt.style.display =
      "block";

    if (
      nearest.type ===
      "task"
    ) {
      prompt.textContent =
        `Press USE to: ${nearest.task.label}`;

    } else {
      prompt.textContent =
        `Press USE to report ${nearest.body.victimName}'s body`;
    }
  } else if (window._canRepairSabotage) {
    prompt.style.display =
      "block";
    prompt.textContent =
      `Press USE to repair ${net.sabotage.label || "sabotage"}`;
  } else if (window._nearestVent) {
    const targetVent = VENTS.find((v) => v.id === window._nearestVent.targetId);
    prompt.style.display =
      "block";
    prompt.textContent =
      `Press USE / E / V to Vent → ${targetVent ? targetVent.label : "Next Vent"}`;
  } else {
    prompt.style.display =
      "none";
  }
}


// =====================================================================
// ACTION BAR
// =====================================================================

function updateActionBar() {
  const me =
    net.me;

  const role =
    (net.privateState.role || net.role || "").toUpperCase();

  const isImposter =
    role === "IMPOSTER" || role === "SABOTEUR";

  const isEngineer =
    role === "ENGINEER";

  const isScientist =
    role === "SCIENTIST";

  const isZeroG =
    !!(net.sabotage && net.sabotage.type === "gravity");

  if (isZeroG && taskMinigames && taskMinigames.isOpen()) {
    taskMinigames.close();
  }

  // During Zero-G, ALL buttons are disabled for everyone EXCEPT Kill for Imposter
  ["btn-use", "btn-report", "btn-meeting", "btn-vitals", "btn-sabotage"].forEach((id) => {
    const btn = el(id);
    if (btn) btn.disabled = isZeroG;
  });

  if (el("btn-kill")) {
    el("btn-kill").style.display =
      isImposter
        ? "inline-flex"
        : "none";
  }

  if (el("btn-sabotage")) {
    el("btn-sabotage").style.display =
      isImposter
        ? "inline-flex"
        : "none";
  }

  if (el("btn-vent")) {
    el("btn-vent").style.display =
      (isImposter || isEngineer)
        ? "inline-flex"
        : "none";

    if (me && (isImposter || isEngineer)) {
      const px = me.renderX ?? me.x;
      const py = me.renderY ?? me.y;
      const nearestVent = VENTS.find(v => Math.hypot(v.x - px, v.y - py) < 95);
      el("btn-vent").disabled = isZeroG;
      if (me.inVent) {
        el("btn-vent").textContent = "EXIT VENT";
      } else {
        el("btn-vent").textContent = nearestVent ? "VENT (READY)" : "VENT";
      }
    }
  }

  if (el("btn-vitals")) {
    el("btn-vitals").style.display =
      isScientist
        ? "inline-flex"
        : "none";
  }

  if (el("btn-report")) {
    el("btn-report").style.display =
      net.bodies.length > 0
        ? "inline-flex"
        : "none";
  }

  if (
    isImposter &&
    me &&
    el("btn-kill")
  ) {
    const cooldownUntil =
      Number(
        net.privateState.killCooldownUntil
      ) || 0;

    const remainingMs =
      cooldownUntil -
      net.serverTimeOffset -
      Date.now();

    const onCooldown = remainingMs > 0;

    const nearestTarget =
      findNearestKillTarget();

    el("btn-kill").disabled =
      onCooldown ||
      !nearestTarget;

    if (onCooldown) {
      const sec = Math.ceil(remainingMs / 1000);
      el("btn-kill").textContent = `KILL (${sec}s)`;
    } else {
      el("btn-kill").textContent = "KILL";
    }
  }

  if (el("btn-use")) {
    const canUse = !!(window._nearestInteractable || window._canRepairSabotage);
    el("btn-use").disabled = !canUse;

    if (window._canRepairSabotage) {
      el("btn-use").textContent = "REPAIR";
    } else {
      el("btn-use").textContent = "USE";
    }
  }

  if (el("btn-report")) {
    el("btn-report").disabled =
      net.bodies.length === 0;
  }
}


// =====================================================================
// FIND KILL TARGET
// =====================================================================

function findNearestKillTarget() {
  const me =
    net.me;

  if (!me) {
    return null;
  }

  let best =
    null;

  let bestDistance =
    net.privateState.killRange ||
    90;

  net.players.forEach(
    (p) => {
      if (
        p.id === net.playerId ||
        !p.alive ||
        !p.connected
      ) {
        return;
      }

      const distance =
        Math.hypot(
          p.renderX -
            me.renderX,
          p.renderY -
            me.renderY
        );

      if (
        distance <
        bestDistance
      ) {
        bestDistance =
          distance;

        best =
          p;
      }
    }
  );

  return best;
}


// =====================================================================
// ACTION HANDLERS
// =====================================================================

function repairSoloSabotage(room) {
  if (!net.sabotage) return;
  const sab = net.sabotage;
  const needed = SABOTAGE_ROOMS[sab.type] || [];
  if (!needed.includes(room)) return;

  sab.fixedRooms = sab.fixedRooms || new Set();
  if (Array.isArray(sab.fixedRooms)) {
    sab.fixedRooms = new Set(sab.fixedRooms);
  }
  sab.fixedRooms.add(room);

  Haptics.taskSuccess();
  taskAudio.playSuccess();
  showToast(`🔧 Repaired station terminal in ${room.toUpperCase()}!`);

  const allFixed = needed.every((r) => sab.fixedRooms.has(r));
  if (allFixed || needed.length <= 1) {
    const sabType = sab.type;
    if (sabType === "doors") {
      setDoorsSabotaged(false);
    }
    net.sabotage = null;
    hideSabotageBanner();
    showToast(`✅ ${sabType.toUpperCase().replace('_', ' ')} SABOTAGE RESOLVED!`);
    updateActionBar();
  }
}

function handleUseAction() {
  if (window._canRepairSabotage) {
    if (net.sabotage?.type === "oxygen" && taskMinigames) {
      taskMinigames.open({ id: "oxygen_o2", label: "O2 Emergency Override" });
      return;
    }
    if (net.sabotage?.type === "reactor" && taskMinigames) {
      taskMinigames.open({ id: "reactor_meltdown", label: "Reactor Meltdown Stabilizer" });
      return;
    }
    if (net.isSoloPractice) {
      repairSoloSabotage(window._canRepairSabotage);
      return;
    }
    socketClient.request(
      "repair_sabotage",
      {
        room: window._canRepairSabotage,
      }
    );
    return;
  }

  const nearest =
    window._nearestInteractable;

  if (!nearest) {
    if (window._nearestVent) {
      handleVentAction();
    }
    return;
  }

  if (
    nearest.type ===
    "task"
  ) {
    if (taskMinigames) {
      taskMinigames.open(nearest.task);
    }

  } else if (
    nearest.type ===
    "body"
  ) {
    socketClient.request(
      "report_body",
      {
        bodyId:
          nearest.body.id,
      }
    );
  }
}

function handleReportAction() {
  const body =
    net.bodies[0];

  if (!body) {
    return;
  }

  if (net.isSoloPractice) {
    startSoloMeeting("DEAD BODY REPORTED!");
    return;
  }

  socketClient.request(
    "report_body",
    {
      bodyId:
        body.id,
    }
  );
}

function handleKillAction() {
  const target =
    findNearestKillTarget();

  if (!target) {
    return;
  }

  if (net.isSoloPractice) {
    const me = net.me;
    net.privateState.killCooldownUntil = Date.now() + 15000;
    Haptics.kill();
    audioManager.playKillSound();

    const finishSoloKill = () => {
      target.alive = false;
      net.bodies.push({
        id: "body-" + target.id,
        victimId: target.id,
        victimName: target.name,
        color: target.color,
        x: target.renderX ?? target.x,
        y: target.renderY ?? target.y,
      });
      showToast(`🥋 Karate Kicked ${target.name}!`);
      updateActionBar();
    };

    if (me && renderer.triggerKarateKick) {
      renderer.triggerKarateKick(me, target, finishSoloKill);
    } else {
      finishSoloKill();
    }
    return;
  }

  socketClient.request(
    "kill_request",
    {
      targetId:
        target.id,
    }
  );
}

function handleMeetingAction() {
  if (net.isSoloPractice) {
    startSoloMeeting("EMERGENCY BUTTON CALLED");
    return;
  }

  socketClient.request(
    "emergency_meeting",
    {}
  );
}

function renderVentNavBar() {
  const bar = el("vent-nav-bar");
  if (!bar) return;
  const me = net.me;
  if (!me || !me.inVent || !me.alive) {
    bar.style.display = "none";
    bar.innerHTML = "";
    return;
  }

  const currentVent = VENTS.find((v) => v.id === me.inVent);
  if (!currentVent) {
    bar.style.display = "none";
    return;
  }

  const others = VENTS.filter((v) => v.id !== currentVent.id);
  const pickDir = (filterFn, scoreFn) => {
    const candidates = others.filter(filterFn);
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => scoreFn(a) - scoreFn(b));
    return candidates[0];
  };

  const upVent = pickDir((v) => v.y < currentVent.y - 20, (v) => Math.hypot(v.x - currentVent.x, v.y - currentVent.y));
  const downVent = pickDir((v) => v.y > currentVent.y + 20, (v) => Math.hypot(v.x - currentVent.x, v.y - currentVent.y));
  const leftVent = pickDir((v) => v.x < currentVent.x - 20, (v) => Math.hypot(v.x - currentVent.x, v.y - currentVent.y));
  const rightVent = pickDir((v) => v.x > currentVent.x + 20, (v) => Math.hypot(v.x - currentVent.x, v.y - currentVent.y));

  const dirBtn = (arrow, target, posStyle) => {
    const disabled = !target;
    const label = target ? `${arrow} ${escapeHtml(target.label)}` : `${arrow} —`;
    return `<button data-vent-move="${target ? target.id : ""}" ${disabled ? "disabled" : ""} style="pointer-events:auto; position:absolute; ${posStyle} padding:8px 14px; border-radius:999px; border:2px solid ${disabled ? "#334155" : "#22d3ee"}; background:${disabled ? "rgba(15,23,42,0.45)" : "rgba(8,51,68,0.92)"}; color:${disabled ? "#64748b" : "#ecfeff"}; font-weight:800; font-size:13px; cursor:${disabled ? "default" : "pointer"}; white-space:nowrap; box-shadow:0 4px 14px rgba(0,0,0,0.55);">${label}</button>`;
  };

  bar.style.display = "block";
  bar.style.width = "300px";
  bar.style.height = "220px";
  bar.innerHTML = `
    ${dirBtn("⬆️", upVent, "top:0; left:50%; transform:translateX(-50%);")}
    ${dirBtn("⬇️", downVent, "bottom:0; left:50%; transform:translateX(-50%);")}
    ${dirBtn("⬅️", leftVent, "left:0; top:50%; transform:translateY(-50%);")}
    ${dirBtn("➡️", rightVent, "right:0; top:50%; transform:translateY(-50%);")}
    <button id="btn-vent-exit" style="pointer-events:auto; position:absolute; top:50%; left:50%; transform:translate(-50%,-50%); padding:10px 16px; border-radius:999px; border:2px solid #ef4444; background:rgba(185,28,28,0.92); color:#fff; font-weight:900; font-size:12px; cursor:pointer; box-shadow:0 4px 18px rgba(239,68,68,0.5);">EXIT VENT</button>
  `;

  bar.querySelectorAll("[data-vent-move]").forEach((btn) => {
    const targetId = btn.dataset.ventMove;
    if (!targetId) return;
    btn.onclick = () => {
      const targetVent = VENTS.find((v) => v.id === targetId);
      if (!targetVent || !net.me) return;
      net.me.inVent = targetVent.id;
      net.me.x = targetVent.x;
      net.me.y = targetVent.y;
      net.me.renderX = targetVent.x;
      net.me.renderY = targetVent.y;
      net.me.targetX = targetVent.x;
      net.me.targetY = targetVent.y;
      taskAudio.playVent();
      Haptics.taskStep();
      showToast(`💨 Crawled to ${targetVent.label} vent`);
      if (!net.isSoloPractice) {
        socketClient.request("vent", { action: "move", ventId: targetVent.id });
      }
      renderVentNavBar();
      updateActionBar();
    };
  });

  const exitBtn = bar.querySelector("#btn-vent-exit");
  if (exitBtn) {
    exitBtn.onclick = () => handleVentAction();
  }
}

function handleVentAction() {
  const me = net.me;
  if (!me) return;

  // If already inside a vent, exit the current vent
  if (me.inVent) {
    const currentVent = VENTS.find((v) => v.id === me.inVent);
    me.inVent = null;
    taskAudio.playVent();
    Haptics.tap();
    showToast(`💨 Exited vent in ${currentVent ? currentVent.label : "room"}!`);
    if (!net.isSoloPractice) {
      socketClient.request("vent", { action: "exit" });
    }
    renderVentNavBar();
    updateActionBar();
    return;
  }

  const px = me.renderX ?? me.x;
  const py = me.renderY ?? me.y;
  const nearestVent = VENTS.find(v => Math.hypot(v.x - px, v.y - py) < 95);
  if (!nearestVent) {
    showToast("⚠️ Move closer to a vent grate to crawl inside.");
    return;
  }

  me.inVent = nearestVent.id;
  me.x = nearestVent.x;
  me.y = nearestVent.y;
  me.renderX = nearestVent.x;
  me.renderY = nearestVent.y;
  me.targetX = nearestVent.x;
  me.targetY = nearestVent.y;

  taskAudio.playVent();
  Haptics.taskStep();
  showToast(`💨 Entered ${nearestVent.label} vent! Choose a room or Exit.`);

  if (!net.isSoloPractice) {
    socketClient.request("vent", { action: "enter", ventId: nearestVent.id });
  }
  renderVentNavBar();
  updateActionBar();
}

function handleVitalsAction() {
  const grid = el("vitals-grid");
  if (!grid) return;
  grid.innerHTML = "";
  Haptics.tap();

  net.players.forEach((p) => {
    if (!p.connected && !net.isSoloPractice) return;
    const row = document.createElement("div");
    row.style.cssText = "display:flex; align-items:center; justify-content:space-between; background:rgba(15,23,42,0.75); padding:8px 12px; border-radius:6px; border:1px solid rgba(255,255,255,0.08);";
    row.innerHTML = `
      <div style="display:flex; align-items:center; gap:8px;">
        <span style="width:12px; height:12px; border-radius:50%; background:${p.color}; display:inline-block;"></span>
        <span style="font-weight:700; color:#e2e8f0; font-size:13px;">${escapeHtml(p.name)}</span>
      </div>
      <span style="font-size:12px; font-weight:800; color:${p.alive ? '#22c55e' : '#ef4444'};">
        ${p.alive ? '🟢 STABLE' : '💀 D.O.A (FLATLINE)'}
      </span>
    `;
    grid.appendChild(row);
  });

  showModal("modal-vitals", true);
}

function handleSabotageAction() {
  showModal(
    "modal-sabotage",
    true
  );
}

function handlePauseToggle() {
  isGamePaused = !isGamePaused;
  showModal("modal-pause", isGamePaused);
  updateControlModeUI();
}

// Bind action buttons with both fast touch feedback and standard clicks
if (el("btn-use")) {
  // Canvas direct click / tap to interact with task
if (canvas) {
  canvas.addEventListener("pointerdown", () => {
    if (taskMinigames && taskMinigames.isOpen()) return;
    const nearest = window._nearestInteractable;
    if (nearest && nearest.type === "task") {
      taskMinigames.open(nearest.task);
    } else if (window._nearestVent) {
      handleVentAction();
    }
  });
}

// Host setting task count toggle in lobby
if (el("setting-tasks-card")) {
  el("setting-tasks-card").style.cursor = "pointer";
  el("setting-tasks-card").onclick = () => {
    if (net.hostId !== net.playerId) return;
    const current = net.settings.taskCount ?? 8;
    let next = current - 1;
    if (next < 4) next = 8;
    socketClient.request("update_settings", { taskCount: next });
  };
}

touchControls.bindActionButton(el("btn-use"), handleUseAction);
}

if (el("btn-report")) {
  touchControls.bindActionButton(el("btn-report"), handleReportAction);
}

if (el("btn-kill")) {
  touchControls.bindActionButton(el("btn-kill"), handleKillAction);
}

if (el("btn-meeting")) {
  touchControls.bindActionButton(el("btn-meeting"), handleMeetingAction);
}

if (el("btn-sabotage")) {
  touchControls.bindActionButton(el("btn-sabotage"), handleSabotageAction);
}

if (el("btn-vent")) {
  touchControls.bindActionButton(el("btn-vent"), handleVentAction);
}

if (el("btn-vitals")) {
  touchControls.bindActionButton(el("btn-vitals"), handleVitalsAction);
}

if (el("btn-vitals-close")) {
  touchControls.bindActionButton(el("btn-vitals-close"), () => {
    showModal("modal-vitals", false);
  });
}

// ---------------------------------------------------------------------
// WARDROBE & COSMETICS CUSTOMIZER
// ---------------------------------------------------------------------
if (el("btn-wardrobe")) {
  el("btn-wardrobe").onclick = () => {
    showModal("modal-wardrobe", true);
  };
}

if (el("btn-wardrobe-close")) {
  el("btn-wardrobe-close").onclick = () => {
    showModal("modal-wardrobe", false);
  };
}

function syncCosmeticsToServer() {
  if (!net.isSoloPractice && socketClient.connected && net.roomId) {
    socketClient.request("set_cosmetics", {
      color: localStorage.getItem("ss_color") || undefined,
      hat: localStorage.getItem("ss_hat") || "none",
      torchColor: localStorage.getItem("ss_torch") || "cyan",
    });
  }
}

document.querySelectorAll(".wardrobe-color-btn").forEach((btn) => {
  btn.onclick = () => {
    const color = btn.dataset.color;
    document.querySelectorAll(".wardrobe-color-btn").forEach((b) => b.style.borderColor = "transparent");
    btn.style.borderColor = "#fff";
    localStorage.setItem("ss_color", color);
    if (net.me) net.me.color = color;
    syncCosmeticsToServer();
    Haptics.tap();
  };
});

document.querySelectorAll(".wardrobe-hat-btn").forEach((btn) => {
  btn.onclick = () => {
    const hat = btn.dataset.hat;
    document.querySelectorAll(".wardrobe-hat-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    localStorage.setItem("ss_hat", hat);
    if (net.me) net.me.hat = hat;
    syncCosmeticsToServer();
    Haptics.tap();
  };
});

document.querySelectorAll(".wardrobe-torch-btn").forEach((btn) => {
  btn.onclick = () => {
    const torch = btn.dataset.torch;
    document.querySelectorAll(".wardrobe-torch-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    localStorage.setItem("ss_torch", torch);
    if (net.me) net.me.torchColor = torch;
    syncCosmeticsToServer();
    Haptics.tap();
  };
});

if (el("btn-pause")) {
  touchControls.bindActionButton(el("btn-pause"), handlePauseToggle);
}

if (el("btn-pause-resume")) {
  touchControls.bindActionButton(el("btn-pause-resume"), () => {
    isGamePaused = false;
    showModal("modal-pause", false);
  });
}

if (el("btn-pause-leave")) {
  touchControls.bindActionButton(el("btn-pause-leave"), () => {
    isGamePaused = false;
    showModal("modal-pause", false);
    socketClient.emit("leave_room");
    resetGameStateForLobby();
    showScreen("screen-menu");
  });
}

// Pause menu mode buttons
document.querySelectorAll("#pause-control-mode-group .mode-btn").forEach((btn) => {
  btn.onclick = () => {
    setControlMode(btn.dataset.pauseMode);
  };
});

// Pause menu dynamic joystick toggle
if (el("btn-toggle-dynamic-joy")) {
  el("btn-toggle-dynamic-joy").onclick = () => {
    const active = touchControls.options.dynamicPosition;
    touchControls.setDynamicPosition(!active);
    el("btn-toggle-dynamic-joy").classList.toggle("active", !active);
    el("btn-toggle-dynamic-joy").textContent = !active ? "ON" : "OFF";
  };
}

// Pause menu haptics toggle
if (el("btn-toggle-haptics")) {
  el("btn-toggle-haptics").onclick = () => {
    touchControls.options.haptics = !touchControls.options.haptics;
    el("btn-toggle-haptics").classList.toggle("active", touchControls.options.haptics);
    el("btn-toggle-haptics").textContent = touchControls.options.haptics ? "ON" : "OFF";
  };
}

// Pause menu music toggle
if (el("btn-toggle-music")) {
  el("btn-toggle-music").onclick = () => {
    if (audioManager.started) {
      audioManager.stopBackgroundMusic();
      el("btn-toggle-music").classList.remove("active");
      el("btn-toggle-music").textContent = "OFF";
    } else {
      audioManager.startBackgroundMusic();
      el("btn-toggle-music").classList.add("active");
      el("btn-toggle-music").textContent = "ON";
    }
  };
}

// Menu control mode pills (legacy fallback)
document.querySelectorAll("#menu-control-mode-toggle .mode-pill").forEach((btn) => {
  btn.onclick = () => {
    setControlMode(btn.dataset.mode);
  };
});

// PC / Laptop Control Choice Modal Buttons
if (el("btn-choice-gesture")) {
  el("btn-choice-gesture").onclick = () => {
    showModal("modal-control-choice", false);
    setControlMode("gesture");
    startCalibration();
  };
}

if (el("btn-choice-keyboard")) {
  el("btn-choice-keyboard").onclick = () => {
    showModal("modal-control-choice", false);
    setControlMode("keyboard");
    finishCalibration();
  };
}


if (el("btn-sabotage-cancel")) {
  touchControls.bindActionButton(el("btn-sabotage-cancel"), () => {
    showModal(
      "modal-sabotage",
      false
    );
  });
}


document
  .querySelectorAll(
    "#modal-sabotage [data-sab]"
  )
  .forEach(
    (button) => {
      touchControls.bindActionButton(button, () => {
        const sabType = button.dataset.sab;
        Haptics.tap();

        if (net.isSoloPractice) {
          triggerSoloSabotage(sabType);
          showModal(
            "modal-sabotage",
            false
          );
          return;
        }

        socketClient.request(
          "start_sabotage",
          {
            type:
              sabType,
          }
        );

        showModal(
          "modal-sabotage",
          false
        );
      });
    }
  );

function triggerSoloSabotage(sabType) {
  Haptics.alarm();
  taskAudio.playAlarm();

  const timerMap = {
    oxygen: 60000,
    reactor: 60000,
    electrical: 60000,
    doors: 15000,
    gravity: 10000,
  };
  const labelMap = {
    oxygen: "OXYGEN",
    reactor: "REACTOR",
    electrical: "ELECTRICAL",
    doors: "DOORS",
    gravity: "ZERO-G",
  };
  const timerMs = timerMap[sabType] || 60000;
  const label = labelMap[sabType] || sabType.toUpperCase();

  if (sabType === "doors") {
    setDoorsSabotaged(true);
  }

  const startedAt = Date.now();
  net.sabotage = {
    type: sabType,
    label,
    startedAt,
    timerMs,
    remaining: Math.ceil(timerMs / 1000),
    fixedRooms: new Set(),
  };

  showSabotageBanner(net.sabotage);
  if (sabType === "oxygen") {
    showToast("🚨 OXYGEN CUT! Fix O2 in OXYGEN room within 60s or Imposters win!");
  } else if (sabType === "reactor") {
    showToast("☢️ REACTOR MELTDOWN! Stabilize Reactor within 60s or Imposters win!");
  } else if (sabType === "doors") {
    showToast("🚪 BLAST DOORS LOCKED & LIGHTS OUT! Only your room is visible!");
  } else if (sabType === "gravity") {
    showToast("🌌 ZERO-G! Crewmates lost control for 10s! Imposter can still kill!");
  } else {
    showToast(`⚠️ SABOTAGE TRIGGERED: ${label}!`);
  }

  setTimeout(() => {
    if (net.sabotage && net.sabotage.type === sabType && net.sabotage.startedAt === startedAt) {
      if (sabType === "doors") {
        setDoorsSabotaged(false);
      }
      net.sabotage = null;
      hideSabotageBanner();

      if (sabType === "oxygen" || sabType === "reactor") {
        net.phase = "RESULTS";
        showResults({
          winner: "IMPOSTERS",
          reason: sabType === "oxygen"
            ? "Oxygen supply depleted! Imposters win!"
            : "Reactor meltdown! Imposters win!",
          players: Array.from(net.players.values()).map((p) => ({
            ...p,
            role: p.id === net.playerId ? (net.privateState.role || net.role || "CREWMATE") : (p.role || "CREWMATE"),
          })),
        });
      } else {
        showToast(`✅ ${label} sabotage expired.`);
      }
    }
  }, timerMs);
}


// =====================================================================
// SABOTAGE BANNER
// =====================================================================

function showSabotageBanner(s) {
  if (!s) {
    return;
  }

  const banner =
    el("sabotage-banner");

  if (!banner) {
    return;
  }

  banner.style.display =
    "block";

  banner.dataset.type =
    s.type;

  const tick =
    () => {
      if (!net.sabotage) {
        banner.style.display =
          "none";

        return;
      }

      const remaining =
        Math.max(
          0,
          s.startedAt +
            s.timerMs -
            net.serverNow()
        );

      banner.textContent =
        `${s.label.toUpperCase()} SABOTAGE — ${Math.ceil(
          remaining / 1000
        )}s`;

      if (
        remaining > 0 &&
        net.sabotage
      ) {
        requestAnimationFrame(
          tick
        );
      }
    };

  tick();
}


function hideSabotageBanner() {
  const banner =
    el("sabotage-banner");

  if (banner) {
    banner.style.display =
      "none";
  }
}


// =====================================================================
// SABOTAGE REPAIR
// =====================================================================

window.addEventListener(
  "keydown",
  (e) => {
    if (
      e.key.toLowerCase() !== "e" ||
      !net.sabotage
    ) {
      return;
    }

    const me =
      net.me;

    if (!me) {
      return;
    }

    const currentRoom =
      roomAt(
        me.renderX,
        me.renderY
      );

    const needed =
      SABOTAGE_ROOMS[
        net.sabotage.type
      ] || [];

    if (
      needed.includes(
        currentRoom
      )
    ) {
      if (net.sabotage.type === "oxygen" && taskMinigames) {
        if (!taskMinigames.isOpen()) taskMinigames.open({ id: "oxygen_o2", label: "O2 Emergency Override" });
        return;
      }
      if (net.sabotage.type === "reactor" && taskMinigames) {
        if (!taskMinigames.isOpen()) taskMinigames.open({ id: "reactor_meltdown", label: "Reactor Meltdown Stabilizer" });
        return;
      }
      if (net.isSoloPractice) {
        repairSoloSabotage(currentRoom);
        return;
      }
      socketClient.request(
        "repair_sabotage",
        {
          room:
            currentRoom,
        }
      );
    }
  }
);


// =====================================================================
// HUD
// =====================================================================

let checklistInitialized = false;
function updateChecklistHud(localTasks, pDone, pTotal) {
  const countEl = el("checklist-counter");
  if (countEl) {
    countEl.textContent = `(${pDone}/${pTotal})`;
  }

  const listEl = el("task-checklist-items");
  if (!listEl) return;

  if (!checklistInitialized) {
    checklistInitialized = true;
    const toggleBtn = el("btn-toggle-checklist");
    const collapseBtn = el("btn-collapse-tasks");
    const container = el("task-checklist-hud");
    const handleToggle = () => {
      if (container) {
        container.classList.toggle("collapsed");
        if (collapseBtn) {
          collapseBtn.textContent = container.classList.contains("collapsed") ? "▸" : "▾";
        }
      }
    };
    if (toggleBtn) toggleBtn.onclick = handleToggle;
  }

  listEl.innerHTML = "";
  if (!localTasks || localTasks.length === 0) {
    const li = document.createElement("li");
    li.className = "task-item-row";
    li.innerHTML = `<span class="task-item-bullet">•</span><span>No tasks assigned</span>`;
    listEl.appendChild(li);
    return;
  }

  localTasks.forEach((item) => {
    const def = TASKS.find((t) => t.id === item.id);
    const roomName = def
      ? def.room.charAt(0).toUpperCase() + def.room.slice(1)
      : "Station";
    const label = def ? def.label : item.id;

    const li = document.createElement("li");
    li.className = item.completed ? "task-item-row done" : "task-item-row";
    li.innerHTML = `
      <span class="task-item-bullet">${item.completed ? "✓" : "•"}</span>
      <span><strong class="task-item-room">${roomName}:</strong> ${label}</span>
    `;
    listEl.appendChild(li);
  });
}

function updateHud() {
  const role =
    (net.privateState.role || net.role || "").toUpperCase();

  const badge =
    el("role-badge");

  if (
    badge &&
    role
  ) {
    if (net.isSoloPractice) {
      badge.textContent = `${role} ⟳`;
      badge.title = "Click to cycle role (Crewmate, Imposter, Engineer, Scientist, Jester)";
    } else {
      badge.textContent = role;
    }

    badge.className =
      role === "IMPOSTER" || role === "SABOTEUR"
        ? "imposter"
        : (role === "ENGINEER" ? "engineer" : (role === "SCIENTIST" ? "scientist" : (role === "JESTER" ? "jester" : "crewmate")));
  }

  // 1. Update General Total Task Bar
  const total = net.taskProgress?.total ?? 0;
  const done = net.taskProgress?.done ?? 0;
  const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;

  const totalCounter = el("general-taskbar-counter");
  if (totalCounter) {
    totalCounter.textContent = `${done} / ${total} (${pct}%)`;
  }

  const totalFill = el("general-taskbar-fill");
  if (totalFill) {
    totalFill.style.width = `${pct}%`;
    totalFill.classList.toggle("full", pct >= 100 && total > 0);
  }

  // 2. Update Personal Scorecard (e.g. 3/8)
  const localTasks = net.privateState.tasks || [];
  const pDone = localTasks.filter((t) => t.completed).length;
  const pTotal =
    localTasks.length > 0 ? localTasks.length : (net.settings.taskCount || 8);

  const personalScore = el("personal-score-fraction");
  const personalCard = el("personal-scorecard");
  if (personalScore) {
    personalScore.textContent = `${pDone}/${pTotal}`;
  }
  if (personalCard) {
    personalCard.classList.toggle("all-done", pDone >= pTotal && pTotal > 0);
    personalCard.classList.toggle("imposter-card", role === "IMPOSTER");
    const lbl = personalCard.querySelector(".score-label");
    if (lbl) {
      lbl.textContent = role === "IMPOSTER" ? "FAKED TASKS:" : "YOUR TASKS:";
    }
  }

  // Legacy task-progress fallback
  const progress = el("task-progress");
  if (progress) {
    progress.textContent = `Tasks: ${done}/${total}`;
  }

  // 3. Update Mission Checklist HUD
  updateChecklistHud(localTasks, pDone, pTotal);
}


// =====================================================================
// TOAST & TASK COUNTER UI
// =====================================================================

let _toastTimer = null;
function showToast(msg) {
  if (!msg) return;
  logEvent(msg);
  let toast = document.getElementById("ss-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "ss-toast";
    toast.style.cssText =
      "position:fixed; bottom:112px; left:50%; transform:translateX(-50%); z-index:9999; " +
      "background:rgba(15,23,42,0.92); color:#f8fafc; border:1px solid rgba(56,189,248,0.65); " +
      "padding:8px 18px; border-radius:999px; font-weight:700; font-size:13px; " +
      "box-shadow:0 6px 20px rgba(0,0,0,0.55); pointer-events:none; transition:opacity 0.25s ease;";
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.style.opacity = "1";
  toast.style.display = "block";
  if (_toastTimer) clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => {
    toast.style.opacity = "0";
    setTimeout(() => {
      if (toast.style.opacity === "0") toast.style.display = "none";
    }, 260);
  }, 2600);
}

function updateTaskCounterUI() {
  if (typeof updateHud === "function") {
    updateHud();
  }
}

function updateRoleDisplay() {
  if (typeof updateHud === "function") {
    updateHud();
  }
}

// =====================================================================
// EVENT LOG
// =====================================================================

function logEvent(text) {
  const log =
    el("event-log");

  if (!log) {
    return;
  }

  const line =
    document.createElement(
      "div"
    );

  line.textContent =
    text;

  log.prepend(
    line
  );

  while (
    log.children.length >
    30
  ) {
    log.removeChild(
      log.lastChild
    );
  }
}


// =====================================================================
// MEETING OVERLAY
// =====================================================================

function showMeetingOverlay(show) {
  const overlay =
    el("meeting-overlay");

  if (!overlay) {
    return;
  }

  overlay.classList.toggle(
    "active",
    show
  );

  if (show) {
    touchControls.setEnabled(false);
  } else if (controlMode === "touch" && gameScreenEntered) {
    touchControls.setEnabled(true);
  }

  // IMPORTANT:
  // Do not reset the vote while the meeting is open.
  //
  // renderMeeting() can be called many times because:
  // - game_state updates
  // - vote_updated events
  // - meeting timer refresh
  //
  // Reset only when the meeting closes.
  if (!show) {
    latestVoteTarget =
      null;
  }
}


// =====================================================================
// RENDER MEETING
// =====================================================================

function renderMeeting() {
  if (!net.meeting) {
    return;
  }

  if (el("meeting-reason")) {
    el("meeting-reason").textContent =
      net.meeting.reason ||
      "";
  }

  const grid =
    el("vote-grid");

  if (!grid) {
    return;
  }

  grid.innerHTML =
    "";

  net.players.forEach(
    (p) => {
      if (!p.connected) {
        return;
      }

      const card =
        document.createElement(
          "div"
        );

      // ---------------------------------------------------------------
      // SELECTED CLASS
      // ---------------------------------------------------------------
      //
      // If this player's ID matches latestVoteTarget,
      // add "selected".
      //
      // CSS will visually highlight the card.
      // ---------------------------------------------------------------

      card.className =
        "vote-card" +
        (!p.alive
          ? " dead"
          : "") +
        (latestVoteTarget === p.id
          ? " selected"
          : "");

      card.innerHTML = `
        <span
          class="dot"
          style="background:${p.color}"
        ></span>

        <span>
          ${escapeHtml(p.name)}
        </span>
        ${p.wantsToSpeak ? '<span style="margin-left:auto; background:rgba(56,189,248,0.25); color:#38bdf8; border:1px solid #38bdf8; border-radius:12px; padding:2px 8px; font-size:10px; font-weight:800; box-shadow:0 0 10px rgba(56,189,248,0.5);">✋ WANTS TO SPEAK</span>' : ''}
      `;

      if (p.alive) {
        touchControls.bindActionButton(card, () => castVote(p.id));
      }

      grid.appendChild(
        card
      );
    }
  );


  // -------------------------------------------------------------------
  // Skip
  // -------------------------------------------------------------------

  const skipCard =
    document.createElement(
      "div"
    );

  skipCard.className =
    "vote-card" +
    (
      latestVoteTarget ===
      "skip"
        ? " selected"
        : ""
    );

  skipCard.innerHTML =
    "<span>SKIP VOTE</span>";

  touchControls.bindActionButton(skipCard, () => castVote("skip"));

  grid.appendChild(
    skipCard
  );


  // -------------------------------------------------------------------
  // Timer
  // -------------------------------------------------------------------

  const remaining =
    Math.max(
      0,
      net.meeting.startedAt +
        net.meeting.durationMs -
        net.serverNow()
    );

  if (el("meeting-timer")) {
    el("meeting-timer").textContent =
      Math.ceil(
        remaining / 1000
      );
  }


  // -------------------------------------------------------------------
  // Chat
  // -------------------------------------------------------------------

  if (el("chat-log")) {
    el("chat-log").innerHTML =
      "";

    (
      net.meeting.chat ||
      []
    ).forEach(
      appendChat
    );
  }
}


// =====================================================================
// VOTE
// =====================================================================

function castVote(targetId) {

  // ---------------------------------------------------------------
  // IMPORTANT:
  // Use an explicit null check.
  //
  // This prevents multiple votes while allowing "skip"
  // to be treated as a valid selected target.
  // ---------------------------------------------------------------

  if (latestVoteTarget !== null) {
    return;
  }

  // Store the selected player immediately.
  latestVoteTarget =
    targetId;

  if (net.isSoloPractice) {
    Haptics.tap();
    renderMeeting();
    setTimeout(() => {
      endSoloMeeting(targetId);
    }, 2400);
    return;
  }

  // Send vote to server.
  socketClient.request(
    "submit_vote",
    {
      targetId,
    }
  );

  // Immediately redraw so the selected card gets
  // the "selected" CSS class without waiting for
  // another server update.
  renderMeeting();
}


// =====================================================================
// CHAT
// =====================================================================

if (el("btn-chat-send")) {
  el("btn-chat-send").onclick =
    sendChat;
}


if (el("chat-input")) {
  el("chat-input").addEventListener(
    "keydown",
    (e) => {
      if (
        e.key === "Enter"
      ) {
        sendChat();
      }
    }
  );
}


function sendChat() {
  const input =
    el("chat-input");

  if (!input) {
    return;
  }

  const text =
    input.value.trim();

  if (!text) {
    return;
  }

  socketClient.emit(
    "meeting_chat",
    {
      text,
    }
  );

  input.value =
    "";
}

// Wire Quick-Chat chips for rapid mobile / meeting communication
document.querySelectorAll(".qc-chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    const msg = chip.getAttribute("data-msg");
    if (!msg) return;
    Haptics.tap();
    const input = el("chat-input");
    if (input) {
      input.value = msg;
      sendChat();
    }
  });
});

// Quick-Chat Radial Wheel
if (el("btn-open-radial")) {
  el("btn-open-radial").onclick = () => {
    Haptics.tap();
    showModal("modal-radial-wheel", true);
  };
}

if (el("btn-radial-close")) {
  el("btn-radial-close").onclick = () => {
    Haptics.tap();
    showModal("modal-radial-wheel", false);
  };
}

document.querySelectorAll(".radial-node").forEach((node) => {
  node.addEventListener("click", () => {
    const msg = node.getAttribute("data-msg");
    if (!msg) return;
    Haptics.tap();
    const input = el("chat-input");
    if (input) {
      input.value = msg;
      sendChat();
    }
    showModal("modal-radial-wheel", false);
  });
});


function appendChat(entry) {
  const log =
    el("chat-log");

  if (
    !log ||
    !entry
  ) {
    return;
  }

  const line =
    document.createElement(
      "div"
    );

  line.innerHTML =
    `<strong>${escapeHtml(
      entry.name
    )}:</strong> ${escapeHtml(
      entry.text
    )}`;

  log.appendChild(
    line
  );

  log.scrollTop =
    log.scrollHeight;
}


function escapeHtml(str) {
  const div =
    document.createElement(
      "div"
    );

  div.textContent =
    str ?? "";

  return div.innerHTML;
}


// =====================================================================
// MEETING TIMER
// =====================================================================

setInterval(
  () => {
    if (
      net.phase === "MEETING" &&
      net.meeting
    ) {
      // renderMeeting() preserves latestVoteTarget.
      renderMeeting();
    }
  },
  500
);


// =====================================================================
// RESULTS
// =====================================================================

function showResults(results) {
  if (taskMinigames && taskMinigames.isOpen()) {
    taskMinigames.close();
  }
  stopCamera();

  // Stop game music.
  audioManager.stopBackgroundMusic();

  // Stop meeting buzzer.
  audioManager.stopMeetingBuzzer();

  // Clear vote after meeting/game is over.
  latestVoteTarget = null;

  calibrationStarted =
    false;

  gameScreenEntered =
    false;

  touchControls.hide();

  const overlay =
    el("results-overlay");

  if (!overlay) {
    return;
  }

  overlay.classList.add(
    "active"
  );

  const title =
    el("results-title");

  if (title) {
    title.textContent =
      results?.winner ===
      "IMPOSTERS"
        ? "IMPOSTERS WIN"
        : "CREWMATES WIN";

    title.className =
      results?.winner ===
      "IMPOSTERS"
        ? "imposter-win"
        : "crew-win";
  }

  if (el("results-reason")) {
    el("results-reason").textContent =
      results?.reason ||
      "";
  }

  const list =
    el("results-list");

  if (!list) {
    return;
  }

  list.innerHTML =
    "";

  (
    results?.players ||
    []
  ).forEach(
    (p) => {
      const row =
        document.createElement(
          "div"
        );

      row.className =
        "result-row";

      row.innerHTML = `
        <span>
          ${escapeHtml(p.name)} —
          ${escapeHtml(p.role)}
          ${p.alive ? "" : " (dead)"}
        </span>

        <span>
          ${p.tasksDone}/${p.taskCount}
        </span>
      `;

      list.appendChild(
        row
      );
    }
  );

  if (el("btn-play-again")) {
    el("btn-play-again").style.display =
      net.hostId ===
      net.playerId
        ? "inline-block"
        : "none";
  }
}


// =====================================================================
// PLAY AGAIN
// =====================================================================

if (el("btn-play-again")) {
  el("btn-play-again").onclick =
    async () => {
      try {
        const res =
          await socketClient.request(
            "play_again",
            {}
          );

        if (res?.error) {
          console.warn(
            "Play again error:",
            res.error
          );
        }

      } catch (err) {
        console.error(
          "Play again failed:",
          err
        );
      }

      stopCamera();

      resetCameraState();

      touchControls.hide();
      isGamePaused = false;
      showModal("modal-pause", false);

      latestVoteTarget = null;

      audioManager.stopBackgroundMusic();
      audioManager.stopMeetingBuzzer();

      if (el("results-overlay")) {
        el("results-overlay").classList.remove(
          "active"
        );
      }

      showScreen(
        "screen-lobby"
      );
    };
}


// =====================================================================
// RETURN TO LOBBY
// =====================================================================

if (el("btn-return-lobby")) {
  el("btn-return-lobby").onclick =
    () => {
      stopCamera();

      resetCameraState();

      touchControls.hide();
      isGamePaused = false;
      showModal("modal-pause", false);

      latestVoteTarget = null;

      audioManager.stopBackgroundMusic();
      audioManager.stopMeetingBuzzer();

      if (el("results-overlay")) {
        el("results-overlay").classList.remove(
          "active"
        );
      }

      showScreen(
        "screen-lobby"
      );

      renderLobbyIfActive();
    };
}


// =====================================================================
// PING
// =====================================================================

let lastPing = 0;


function pingServer() {
  if (
    !socketClient.connected
  ) {
    return;
  }

  const start =
    performance.now();

  socketClient
    .request(
      "ping_check",
      {}
    )
    .then(() => {
      lastPing =
        Math.round(
          performance.now() -
            start
        );
    })
    .catch(() => {});
}


// =====================================================================
// DEBUG
// =====================================================================

function updateDebugPanel() {
  const debug =
    el("debug-panel");

  if (
    !debug ||
    !debug.classList.contains(
      "active"
    )
  ) {
    return;
  }

  if (el("dbg-fps")) {
    el("dbg-fps").textContent =
      fps;
  }

  if (el("dbg-ping")) {
    el("dbg-ping").textContent =
      lastPing;
  }

  if (el("dbg-server")) {
    el("dbg-server").textContent =
      socketClient.connected
        ? "ONLINE"
        : "OFFLINE";
  }

  if (el("dbg-room")) {
    el("dbg-room").textContent =
      net.roomId ||
      "-";
  }

  if (el("dbg-phase")) {
    el("dbg-phase").textContent =
      net.phase;
  }

  if (el("dbg-playerid")) {
    el("dbg-playerid").textContent =
      net.playerId ||
      "-";
  }

  if (el("dbg-role")) {
    el("dbg-role").textContent =
      net.privateState.role ||
      "-";
  }

  const me =
    net.me;

  if (me) {
    if (el("dbg-pos")) {
      el("dbg-pos").textContent =
        `${Math.round(
          me.renderX
        )}, ${Math.round(
          me.renderY
        )}`;
    }

    if (el("dbg-currentroom")) {
      el("dbg-currentroom").textContent =
        roomAt(
          me.renderX,
          me.renderY
        ) ||
        "corridor";
    }
  }
}


// =====================================================================
// PLAYING SETUP
// =====================================================================

function beginPlayingSetup() {
  if (net.phase !== "PLAYING") {
    return;
  }

  if (
    calibrationStarted ||
    gameScreenEntered
  ) {
    return;
  }

  if (isMobileDevice()) {
    setControlMode("touch");
    usingKeyboard = false;
    finishCalibration();
    return;
  }

  if (!controlChoiceModalShown) {
    promptControlChoiceIfNeeded();
    return;
  }

  console.log(
    `[Game] Beginning PLAYING setup (control mode: ${controlMode}).`
  );

  if (controlMode === "touch") {
    usingKeyboard = false;
    finishCalibration();
  } else if (controlMode === "keyboard") {
    usingKeyboard = true;
    finishCalibration();
  } else {
    usingKeyboard = false;
    startCalibration();
  }
}


// =====================================================================
// PHASE WATCHER
// =====================================================================

setInterval(
  () => {
    // Only monitor phase transitions when inside an active room
    if (!net.roomId) {
      return;
    }

    const phase =
      net.phase;

    if (
      phase === "PLAYING" &&
      lastObservedPhase !==
        "PLAYING"
    ) {
      beginPlayingSetup();
    }

    if (
      phase === "LOBBY" &&
      lastObservedPhase !==
        "LOBBY"
    ) {
      resetGameStateForLobby();
    }

    lastObservedPhase =
      phase;
  },
  250
);


// =====================================================================
// RESTORE SAVED NAME
// =====================================================================

const savedName =
  localStorage.getItem(
    "ss_name"
  );

if (savedName) {
  if (el("input-name")) {
    el("input-name").value =
      savedName;
  }

  if (el("input-join-name")) {
    el("input-join-name").value =
      savedName;
  }
}


// =====================================================================
// INITIAL CAMERA CANVAS PREPARATION
// =====================================================================

function prepareCameraCanvases() {
  const calibrationVideo =
    el("calibration-video");

  if (calibrationVideo) {
    calibrationCanvas =
      createHandCanvas(
        calibrationVideo,
        calibrationCanvas
      );
  }

  const gameVideo =
    el("game-video");

  if (gameVideo) {
    gameHandCanvas =
      createHandCanvas(
        gameVideo,
        gameHandCanvas
      );
  }
}


// =====================================================================
// DOM READY & INITIAL VIEW
// =====================================================================

function initApp() {
  prepareCameraCanvases();
  updateControlModeUI();
  // Explicitly ensure the initial view manager function renders the Main Menu screen container on load.
  showScreen("screen-menu");
}

if (
  document.readyState ===
  "loading"
) {
  document.addEventListener(
    "DOMContentLoaded",
    initApp,
    {
      once: true,
    }
  );
} else {
  initApp();
}

// Initial view manager call on startup
showScreen("screen-menu");


// =====================================================================
// INITIAL STATE
// =====================================================================

setConnectionUi(
  "offline"
);

console.log(
  "================================================="
);

console.log(
  "SPACE SABOTEURS"
);

console.log(
  "Main.js initialized."
);

console.log(
  "HandTracker integration ready."
);

console.log(
  "GestureController integration ready."
);

console.log(
  "AudioManager integration ready."
);

console.log(
  "Meeting buzzer integration ready."
);

console.log(
  "Voting selection highlight integration ready."
);

console.log(
  "Camera callback architecture: STABLE"
);

console.log(
  "================================================="
);