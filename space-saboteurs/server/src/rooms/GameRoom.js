const {
  ROOMS,
  SPAWN_POINTS,
  TASK_DEFINITIONS,
  SABOTAGE_TYPES,
  VENTS,
  roomAt,
  clampToWalkable,
  resolvePlayerMovement,
} = require("../game/MapData");

const {
  MAX_PLAYER_SPEED,
  KILL_RANGE,
  REPORT_RANGE,
  TASK_RANGE,
  KILL_COOLDOWN_MS,
  MAX_PLAYERS,
  MIN_PLAYERS_TO_START,
  clampMovementVector,
  distance,
} = require("../validation/InputValidator");

const PLAYER_COLORS = [
  "#e74c3c",
  "#3498db",
  "#2ecc71",
  "#f1c40f",
  "#9b59b6",
  "#e67e22",
  "#1abc9c",
  "#ecf0f1",
  "#e84393",
  "#95a5a6",
];

const TICK_RATE = 25;
const TICK_MS = 1000 / TICK_RATE;
const MEETING_DURATION_MS = 45000;
const COUNTDOWN_MS = 5000;

/*
 * Task interaction is intentionally a little larger than the
 * movement collision radius. Several task coordinates are placed
 * on consoles/panels, so the player should interact from beside
 * the object rather than having to stand inside the object.
 */
const EFFECTIVE_TASK_RANGE = Math.max(TASK_RANGE, 105);

function genPlayerId() {
  return "player_" + Math.random().toString(36).slice(2, 10);
}

function genReconnectToken() {
  return (
    Math.random().toString(36).slice(2, 12) +
    Date.now().toString(36)
  );
}

class GameRoom {
  constructor(roomId, io) {
    this.roomId = roomId;
    this.io = io;
    this.players = new Map();
    this.hostId = null;
    this.phase = "LOBBY";
    this.bodies = [];
    this.sabotage = null;
    this.meeting = null;
    this.winner = null;
    this.jesterWon = false;
    this.jesterWinner = null;

    this.settings = {
      imposters: 1,
      killCooldownMs: KILL_COOLDOWN_MS,
      taskCount: 8,
      mapName: "Nebula Station",
    };

    this.countdownEndsAt = null;
    this.loopHandle = null;
    this.createdAt = Date.now();
    this._nextColorIdx = 0;

    this.startLoop();
  }

  // ---------- lifecycle ----------

  startLoop() {
    if (this.loopHandle) return;

    this.loopHandle = setInterval(() => {
      this.tick();
    }, TICK_MS);
  }

  destroy() {
    if (this.loopHandle) {
      clearInterval(this.loopHandle);
    }

    this.loopHandle = null;
  }

  isEmpty() {
    return [...this.players.values()].every(
      (p) => !p.connected
    );
  }

  // ---------- player management ----------

  addPlayer({ name, socketId, color, hat, torchColor }) {
    if (this.players.size >= MAX_PLAYERS) {
      return { error: "ROOM_FULL" };
    }

    if (this.phase !== "LOBBY") {
      return { error: "GAME_ALREADY_STARTED" };
    }

    const nameTrimmed = String(name || "")
      .trim()
      .slice(0, 16);

    if (!nameTrimmed) {
      return { error: "INVALID_NAME" };
    }

    const taken = new Set(
      [...this.players.values()].map((p) =>
        p.name.toLowerCase()
      )
    );

    let finalName = nameTrimmed;
    let suffix = 2;

    while (taken.has(finalName.toLowerCase())) {
      finalName = `${nameTrimmed}${suffix}`;
      suffix += 1;
    }

    const id = genPlayerId();

    const spawn =
      SPAWN_POINTS[
        this.players.size % SPAWN_POINTS.length
      ];

    const safeSpawn = clampToWalkable(
      spawn.x,
      spawn.y,
      14
    );

    const player = {
      id,
      socketId,
      name: finalName,

      color:
        color ||
        PLAYER_COLORS[
          this._nextColorIdx % PLAYER_COLORS.length
        ],

      hat: hat || "none",
      torchColor: torchColor || "cyan",

      x: safeSpawn.x,
      y: safeSpawn.y,

      input: {
        x: 0,
        y: 0,
      },

      role: null,
      alive: true,
      isAI: false,

      tasks: [],

      connected: true,
      lastInputAt: Date.now(),

      killCooldownUntil: 0,

      ready: false,

      reconnectToken: genReconnectToken(),

      disconnectedAt: null,
    };

    this._nextColorIdx += 1;

    this.players.set(id, player);

    if (!this.hostId) {
      this.hostId = id;
    }

    return {
      player,
    };
  }

  setCosmetics(playerId, { color, hat, torchColor }) {
    const p = this.players.get(playerId);
    if (!p) return;
    if (color) p.color = color;
    if (hat !== undefined) p.hat = hat;
    if (torchColor) p.torchColor = torchColor;
  }

  removePlayer(playerId) {
    const player = this.players.get(playerId);

    if (!player) return;

    if (this.phase === "LOBBY") {
      this.players.delete(playerId);
    } else {
      player.connected = false;
      player.disconnectedAt = Date.now();
      player.input = {
        x: 0,
        y: 0,
      };
    }

    if (this.hostId === playerId) {
      this.migrateHost();
    }
  }

  migrateHost() {
    const next = [...this.players.values()].find(
      (p) => p.connected
    );

    this.hostId = next ? next.id : null;

    if (next) {
      this.broadcastSystemMessage(
        `${next.name} is now the host.`
      );
    }
  }

  findPlayerBySocket(socketId) {
    return [...this.players.values()].find(
      (p) => p.socketId === socketId
    );
  }

  reconnectPlayer(reconnectToken, newSocketId) {
    const player = [...this.players.values()].find(
      (p) => p.reconnectToken === reconnectToken
    );

    if (!player) return null;

    player.socketId = newSocketId;
    player.connected = true;
    player.disconnectedAt = null;

    return player;
  }

  // ---------- lobby ----------

  setReady(playerId, ready) {
    const player = this.players.get(playerId);

    if (!player) return;

    player.ready = !!ready;
  }

  updateSettings(playerId, settings) {
    if (playerId !== this.hostId) {
      return { error: "NOT_HOST" };
    }

    if (this.phase !== "LOBBY") {
      return { error: "GAME_ALREADY_STARTED" };
    }

    const s = this.settings;

    if (Number.isInteger(settings.imposters)) {
      s.imposters = Math.max(
        1,
        Math.min(3, settings.imposters)
      );
    }

    if (Number.isInteger(settings.killCooldownMs)) {
      s.killCooldownMs = Math.max(
        5000,
        Math.min(60000, settings.killCooldownMs)
      );
    }

    if (Number.isInteger(settings.taskCount)) {
      s.taskCount = Math.max(
        2,
        Math.min(
          TASK_DEFINITIONS.length,
          settings.taskCount
        )
      );
    }

    return {
      ok: true,
    };
  }

  canStart(playerId) {
    if (playerId !== this.hostId) {
      return { error: "NOT_HOST" };
    }

    if (this.phase !== "LOBBY") {
      return { error: "GAME_ALREADY_STARTED" };
    }

    const connectedCount = [
      ...this.players.values(),
    ].filter((p) => p.connected).length;

    if (connectedCount < MIN_PLAYERS_TO_START) {
      return { error: "NOT_ENOUGH_PLAYERS" };
    }

    if (this.settings.imposters >= connectedCount) {
      return { error: "TOO_MANY_IMPOSTERS" };
    }

    return {
      ok: true,
    };
  }

  startCountdown(playerId) {
    const check = this.canStart(playerId);

    if (check.error) {
      return check;
    }

    this.phase = "COUNTDOWN";
    this.countdownEndsAt =
      Date.now() + COUNTDOWN_MS;

    return {
      ok: true,
    };
  }

  beginMatch() {
    this.phase = "PLAYING";

    this.bodies = [];
    this.sabotage = null;
    this.meeting = null;
    this.winner = null;
    this.jesterWon = false;
    this.jesterWinner = null;

    const connected = [
      ...this.players.values(),
    ].filter((p) => p.connected);

    const shuffled = [...connected].sort(
      () => Math.random() - 0.5
    );

    const imposterCount = Math.min(
      this.settings.imposters,
      shuffled.length - 1
    );

    shuffled.forEach((p, i) => {
      if (i < imposterCount) {
        p.role = "IMPOSTER";
      } else if (i === imposterCount && shuffled.length >= 3) {
        p.role = "ENGINEER";
      } else if (i === imposterCount + 1 && shuffled.length >= 4) {
        p.role = "SCIENTIST";
      } else if (i === imposterCount + 2 && shuffled.length >= 5) {
        p.role = "JESTER";
      } else {
        p.role = "CREWMATE";
      }

      p.alive = true;

      p.killCooldownUntil =
        Date.now() +
        this.settings.killCooldownMs;

      const spawn =
        SPAWN_POINTS[
          i % SPAWN_POINTS.length
        ];

      const safeSpawn = clampToWalkable(
        spawn.x,
        spawn.y,
        14
      );

      p.x = safeSpawn.x;
      p.y = safeSpawn.y;

      p.input = {
        x: 0,
        y: 0,
      };

      p.tasks = this.assignTasks();
    });
  }

  assignTasks() {
    const pool = [...TASK_DEFINITIONS]
      .sort(() => Math.random() - 0.5)
      .slice(0, this.settings.taskCount);

    return pool.map((t) => ({
      id: t.id,
      completed: false,
    }));
  }

  // ---------- movement ----------

  applyInput(playerId, x, y) {
    const player = this.players.get(playerId);

    if (!player || !player.connected) return;

    if (this.phase !== "PLAYING") return;

    if (!player.alive) return;

    player.input = clampMovementVector(x, y);
    player.lastInputAt = Date.now();
  }

  // ---------- tasks ----------

  completeTask(playerId, taskId) {
    if (this.phase !== "PLAYING") {
      return {
        error: "WRONG_PHASE",
      };
    }

    const player = this.players.get(playerId);

    if (
      !player ||
      !player.connected ||
      !player.alive
    ) {
      return {
        error: "INVALID_PLAYER",
      };
    }

    if (!taskId || typeof taskId !== "string") {
      return {
        error: "INVALID_TASK",
      };
    }

    const task = player.tasks.find(
      (t) => t.id === taskId
    );

    if (!task) {
      return {
        error: "TASK_NOT_ASSIGNED",
      };
    }

    if (task.completed) {
      return {
        error: "ALREADY_COMPLETE",
      };
    }

    const def = TASK_DEFINITIONS.find(
      (t) => t.id === taskId
    );

    if (!def) {
      return {
        error: "UNKNOWN_TASK",
      };
    }

    /*
     * The task definition contains x/y coordinates.
     * The player only needs to reach the interaction
     * radius around the object. This is important because
     * many task coordinates are deliberately placed on
     * consoles, scanners, panels, or other non-walkable
     * objects.
     */
    const taskDistance = distance(
      player,
      def
    );

    if (
      !Number.isFinite(taskDistance) ||
      taskDistance > EFFECTIVE_TASK_RANGE
    ) {
      return {
        error: "TOO_FAR",
        distance: Math.round(taskDistance),
        requiredRange: EFFECTIVE_TASK_RANGE,
      };
    }

    /*
     * Complete the task server-side.
     */
    task.completed = true;

    const progress = this.taskProgress();

    /*
     * Immediately push the updated private task list.
     * This prevents the client from continuing to show
     * an already-completed task after the server accepted it.
     */
    if (player.socketId) {
      this.io
        .to(player.socketId)
        .emit(
          "private_state",
          this.privateSnapshot(player.id)
        );
    }

    /*
     * Also notify everyone so the task progress bar/HUD
     * can update immediately.
     */
    this.io
      .to(this.roomId)
      .emit("task_updated", {
        playerId: player.id,
        taskId: task.id,
        progress,
      });

    // Check win condition immediately upon task completion
    const winResult = this.checkWinConditions();
    if (winResult) {
      this.io
        .to(this.roomId)
        .emit(
          "game_over",
          this.resultsSnapshot()
        );
    }

    return {
      ok: true,
      taskId: task.id,
      progress,
      task: {
        id: task.id,
        completed: true,
        label: def.label,
      },
    };
  }

  taskProgress() {
    const crew = [
      ...this.players.values(),
    ].filter(
      (p) => p.alive && p.role !== "IMPOSTER" && p.role !== "JESTER"
    );

    let total = 0;
    let done = 0;

    crew.forEach((p) => {
      total += p.tasks.length;

      done += p.tasks.filter(
        (t) => t.completed
      ).length;
    });

    return {
      total,
      done,
    };
  }

  // ---------- kill ----------

  requestKill(playerId, targetId) {
    if (this.phase !== "PLAYING") {
      return {
        error: "WRONG_PHASE",
      };
    }

    const killer = this.players.get(playerId);
    const target = this.players.get(targetId);

    if (!killer || !target) {
      return {
        error: "INVALID_PLAYER",
      };
    }

    if (killer.role !== "IMPOSTER") {
      return {
        error: "NOT_IMPOSTER",
      };
    }

    if (!killer.alive) {
      return {
        error: "DEAD",
      };
    }

    if (!target.alive) {
      return {
        error: "TARGET_DEAD",
      };
    }

    if (target.id === killer.id) {
      return {
        error: "SELF_TARGET",
      };
    }

    if (
      Date.now() <
      killer.killCooldownUntil
    ) {
      return {
        error: "ON_COOLDOWN",
      };
    }

    if (
      distance(killer, target) >
      KILL_RANGE
    ) {
      return {
        error: "TOO_FAR",
      };
    }

    target.alive = false;

    killer.killCooldownUntil =
      Date.now() +
      this.settings.killCooldownMs;

    const body = {
      id:
        "body_" +
        Math.random()
          .toString(36)
          .slice(2, 8),

      x: target.x,
      y: target.y,

      room: roomAt(
        target.x,
        target.y
      ),

      victimId: target.id,
      victimName: target.name,
    };

    this.bodies.push(body);

    return {
      ok: true,
      body,
      victim: target,
    };
  }

  // ---------- report ----------

  reportBody(playerId, bodyId) {
    if (this.phase !== "PLAYING") {
      return {
        error: "WRONG_PHASE",
      };
    }

    const reporter = this.players.get(playerId);

    if (!reporter || !reporter.alive) {
      return {
        error: "INVALID_PLAYER",
      };
    }

    const body = this.bodies.find(
      (b) => b.id === bodyId
    );

    if (!body) {
      return {
        error: "BODY_NOT_FOUND",
      };
    }

    if (
      distance(reporter, body) >
      REPORT_RANGE
    ) {
      return {
        error: "TOO_FAR",
      };
    }

    this.startMeeting(
      reporter,
      `${reporter.name} reported ${body.victimName}'s body.`
    );

    return {
      ok: true,
    };
  }

  callEmergencyMeeting(playerId) {
    if (this.phase !== "PLAYING") {
      return {
        error: "WRONG_PHASE",
      };
    }

    const caller = this.players.get(playerId);

    if (!caller || !caller.alive) {
      return {
        error: "INVALID_PLAYER",
      };
    }

    this.startMeeting(
      caller,
      `${caller.name} called an emergency meeting.`
    );

    return {
      ok: true,
    };
  }

  startMeeting(caller, reason) {
    this.phase = "MEETING";

    this.meeting = {
      calledBy: caller.id,
      reason,

      votes: new Map(),

      startedAt: Date.now(),

      durationMs:
        MEETING_DURATION_MS,

      chat: [],
    };
  }

  submitVote(playerId, targetId) {
    if (
      this.phase !== "MEETING" ||
      !this.meeting
    ) {
      return {
        error: "NO_MEETING",
      };
    }

    const voter = this.players.get(playerId);

    if (!voter || !voter.alive) {
      return {
        error: "INVALID_VOTER",
      };
    }

    if (
      this.meeting.votes.has(playerId)
    ) {
      return {
        error: "ALREADY_VOTED",
      };
    }

    if (targetId !== "skip") {
      const target =
        this.players.get(targetId);

      if (!target || !target.alive) {
        return {
          error: "INVALID_TARGET",
        };
      }
    }

    this.meeting.votes.set(
      playerId,
      targetId
    );

    return {
      ok: true,
    };
  }

  submitChat(playerId, text) {
    if (
      this.phase !== "MEETING" ||
      !this.meeting
    ) {
      return {
        error: "NO_MEETING",
      };
    }

    const player =
      this.players.get(playerId);

    if (!player) {
      return {
        error: "INVALID_PLAYER",
      };
    }

    const clean = String(text)
      .slice(0, 200)
      .trim();

    if (!clean) {
      return {
        error: "EMPTY",
      };
    }

    const entry = {
      playerId,
      name: player.name,
      text: clean,
      at: Date.now(),
    };

    this.meeting.chat.push(entry);

    if (this.meeting.chat.length > 100) {
      this.meeting.chat.shift();
    }

    return {
      ok: true,
      entry,
    };
  }

  resolveMeeting() {
    if (!this.meeting) {
      return null;
    }

    const tally = new Map();

    for (const target of this.meeting.votes.values()) {
      tally.set(
        target,
        (tally.get(target) || 0) + 1
      );
    }

    let ejectedId = null;
    let topCount = 0;
    let tie = false;

    for (const [target, count] of tally.entries()) {
      if (count > topCount) {
        topCount = count;
        ejectedId = target;
        tie = false;
      } else if (count === topCount) {
        tie = true;
      }
    }

    let ejectedPlayer = null;

    if (
      !tie &&
      ejectedId &&
      ejectedId !== "skip"
    ) {
      const player =
        this.players.get(ejectedId);

      if (player) {
        player.alive = false;
        ejectedPlayer = player;
        if (player.role === "JESTER") {
          this.jesterWon = true;
          this.jesterWinner = player;
        }
      }
    }

    const result = {
      ejectedPlayer,
      tie,
      votes: Object.fromEntries(
        this.meeting.votes
      ),
    };

    this.meeting = null;
    this.bodies = [];
    this.phase = "PLAYING";

    return result;
  }

  // ---------- vents ----------

  requestVent(playerId, payload) {
    if (this.phase !== "PLAYING") {
      return { error: "WRONG_PHASE" };
    }
    const player = this.players.get(playerId);
    if (!player || !player.alive) {
      return { error: "PLAYER_NOT_FOUND" };
    }
    if (player.role !== "IMPOSTER" && player.role !== "ENGINEER") {
      return { error: "CANNOT_VENT" };
    }

    const action = typeof payload === "object" && payload?.action ? payload.action : "enter";
    const ventId = typeof payload === "string" ? payload : payload?.ventId;

    if (action === "exit") {
      player.inVent = null;
      return { ok: true, inVent: null };
    }

    if (action === "move") {
      if (!player.inVent) return { error: "NOT_IN_VENT" };
      const currentVent = VENTS.find((v) => v.id === player.inVent);
      const nextVent = VENTS.find((v) => v.id === ventId);
      if (!nextVent) return { error: "VENT_NOT_FOUND" };
      if (currentVent && Array.isArray(currentVent.neighbors) && !currentVent.neighbors.includes(nextVent.id)) {
        return { error: "VENT_NOT_CONNECTED" };
      }
      player.inVent = nextVent.id;
      player.x = nextVent.x;
      player.y = nextVent.y;
      return { ok: true, inVent: nextVent.id, targetVent: nextVent };
    }

    // action === "enter"
    const vent = VENTS.find((v) => v.id === ventId);
    if (!vent) {
      return { error: "VENT_NOT_FOUND" };
    }
    const dist = Math.hypot(player.x - vent.x, player.y - vent.y);
    if (dist > 95) {
      return { error: "TOO_FAR_FROM_VENT" };
    }
    player.inVent = vent.id;
    player.x = vent.x;
    player.y = vent.y;
    return { ok: true, inVent: vent.id, targetVent: vent };
  }

  // ---------- sabotage ----------

  startSabotage(playerId, type) {
    if (this.phase !== "PLAYING") {
      return {
        error: "WRONG_PHASE",
      };
    }

    const player =
      this.players.get(playerId);

    if (
      !player ||
      player.role !== "IMPOSTER" ||
      !player.alive
    ) {
      return {
        error: "NOT_IMPOSTER",
      };
    }

    if (this.sabotage) {
      return {
        error: "ALREADY_ACTIVE",
      };
    }

    const def =
      SABOTAGE_TYPES[type];

    if (!def) {
      return {
        error: "UNKNOWN_SABOTAGE",
      };
    }

    this.sabotage = {
      type,
      startedAt: Date.now(),
      timerMs: def.timerMs,
      fixedRooms: new Set(),
      completedPlayers: new Set(),
    };

    return {
      ok: true,
      def,
    };
  }

  repairSabotage(playerId, roomName) {
    if (!this.sabotage) {
      return {
        error: "NONE_ACTIVE",
      };
    }

    const player =
      this.players.get(playerId);

    if (!player || !player.alive) {
      return {
        error: "INVALID_PLAYER",
      };
    }

    const def =
      SABOTAGE_TYPES[
        this.sabotage.type
      ];

    const playerRoom =
      roomAt(player.x, player.y);

    if (
      !def.fixRooms.includes(
        playerRoom
      )
    ) {
      return {
        error: "WRONG_LOCATION",
      };
    }

    this.sabotage.fixedRooms.add(
      playerRoom
    );
    this.sabotage.completedPlayers = this.sabotage.completedPlayers || new Set();
    this.sabotage.completedPlayers.add(playerId);

    let complete = false;
    if (this.sabotage.type === "oxygen" || this.sabotage.type === "reactor") {
      const aliveCrewmates = [...this.players.values()].filter(
        (p) => p.alive && p.role !== "IMPOSTER"
      );
      complete = aliveCrewmates.length === 0 || aliveCrewmates.every((p) =>
        this.sabotage.completedPlayers.has(p.id)
      );
    } else {
      complete = def.fixRooms.every((r) =>
        this.sabotage.fixedRooms.has(r)
      );
    }

    if (complete) {
      this.sabotage = null;

      return {
        ok: true,
        resolved: true,
      };
    }

    return {
      ok: true,
      resolved: false,
    };
  }

  // ---------- win conditions ----------

  checkWinConditions() {
    if (
      this.phase !== "PLAYING" ||
      this.winner
    ) {
      return null;
    }

    if (this.jesterWon) {
      return this.endGame(
        "JESTER",
        `${this.jesterWinner ? this.jesterWinner.name : "Jester"} tricked the crew and got voted out!`
      );
    }

    const alive = [
      ...this.players.values(),
    ].filter(
      (p) =>
        p.connected &&
        p.role
    );

    const aliveCrew = alive.filter(
      (p) =>
        p.alive &&
        p.role !== "IMPOSTER"
    );

    const aliveImposters = alive.filter(
      (p) =>
        p.alive &&
        p.role === "IMPOSTER"
    );

    if (aliveImposters.length === 0) {
      return this.endGame(
        "CREWMATES",
        "All imposters were eliminated."
      );
    }

    if (
      aliveImposters.length >=
      aliveCrew.length
    ) {
      return this.endGame(
        "IMPOSTERS",
        "Imposters equal or outnumber the crew."
      );
    }

    const {
      total,
      done,
    } = this.taskProgress();

    if (
      total > 0 &&
      done >= total
    ) {
      return this.endGame(
        "CREWMATES",
        "All tasks completed."
      );
    }

    if (this.sabotage) {
      const def =
        SABOTAGE_TYPES[
          this.sabotage.type
        ];

      const elapsed =
        Date.now() -
        this.sabotage.startedAt;

      const isFatal =
        this.sabotage.type === "oxygen" ||
        this.sabotage.type === "reactor";

      if (
        isFatal &&
        elapsed >= def.timerMs
      ) {
        return this.endGame(
          "IMPOSTERS",
          `${def.label} sabotage was not fixed in time.`
        );
      }
    }

    return null;
  }

  endGame(winner, reason) {
    this.phase = "RESULTS";
    this.winner = winner;
    this.winReason = reason;

    this.sabotage = null;
    this.meeting = null;

    return {
      winner,
      reason,
    };
  }

  playAgain(playerId) {
    if (playerId !== this.hostId) {
      return {
        error: "NOT_HOST",
      };
    }

    this.phase = "LOBBY";

    this.winner = null;
    this.jesterWon = false;
    this.jesterWinner = null;
    this.bodies = [];
    this.sabotage = null;
    this.meeting = null;

    this.players.forEach((p) => {
      p.role = null;
      p.alive = true;
      p.tasks = [];
      p.ready = false;
      p.killCooldownUntil = 0;

      const spawn =
        SPAWN_POINTS[
          [...this.players.keys()].indexOf(p.id) %
            SPAWN_POINTS.length
        ];

      const safeSpawn =
        clampToWalkable(
          spawn.x,
          spawn.y,
          14
        );

      p.x = safeSpawn.x;
      p.y = safeSpawn.y;

      p.input = {
        x: 0,
        y: 0,
      };
    });

    return {
      ok: true,
    };
  }

  // ---------- tick ----------

  tick() {
    const now = Date.now();

    if (
      this.phase === "COUNTDOWN" &&
      this.countdownEndsAt &&
      now >= this.countdownEndsAt
    ) {
      this.beginMatch();

      this.io
        .to(this.roomId)
        .emit(
          "game_state",
          this.publicSnapshot()
        );

      return;
    }

    if (this.phase === "PLAYING") {
      const dt =
        TICK_MS / 1000;

      // Auto-expire non-fatal sabotages (Zero-G 10s, Doors 15s, Electrical Lights 60s)
      if (
        this.sabotage &&
        (this.sabotage.type === "gravity" || this.sabotage.type === "doors" || this.sabotage.type === "electrical") &&
        now - this.sabotage.startedAt >= this.sabotage.timerMs
      ) {
        this.sabotage = null;
        if (this.io) {
          this.io.to(this.roomId).emit("sabotage_repaired", {});
          this.io.to(this.roomId).emit("game_state", this.publicSnapshot());
        }
      }

      const isZeroG = !!(this.sabotage && this.sabotage.type === "gravity");
      let pIndex = 0;

      this.players.forEach((p) => {
        pIndex += 1;
        if (
          !p.connected ||
          !p.alive ||
          !p.role ||
          p.inVent
        ) {
          return;
        }

        const speed =
          MAX_PLAYER_SPEED * dt;

        let ix = p.input.x;
        let iy = p.input.y;

        // During Zero-G, BOTH crewmates and imposters lose manual control and float autonomously
        if (isZeroG) {
          const t = now * 0.0022 + pIndex * 1.7;
          ix = Math.cos(t) * 0.72;
          iy = Math.sin(t * 1.3) * 0.72;
        }

        const nx =
          p.x +
          ix * speed;

        const ny =
          p.y +
          iy * speed;

        const doorsLocked = !!(this.sabotage && this.sabotage.type === "doors");
        const resolved =
          resolvePlayerMovement(
            p.x,
            p.y,
            nx,
            ny,
            14,
            doorsLocked
          );

        p.x = resolved.x;
        p.y = resolved.y;
      });

      const winResult =
        this.checkWinConditions();

      if (winResult) {
        this.io
          .to(this.roomId)
          .emit(
            "game_over",
            this.resultsSnapshot()
          );

        return;
      }
    }

    if (
      this.phase === "MEETING" &&
      this.meeting
    ) {
      const elapsed =
        now -
        this.meeting.startedAt;

      const aliveCount = [
        ...this.players.values(),
      ].filter(
        (p) =>
          p.connected &&
          p.alive
      ).length;

      const allVoted =
        this.meeting.votes.size >=
        aliveCount;

      if (
        elapsed >=
          this.meeting.durationMs ||
        allVoted
      ) {
        const result =
          this.resolveMeeting();

        this.io
          .to(this.roomId)
          .emit(
            "voting_results",
            result && {
              ejectedName:
                result.ejectedPlayer
                  ? result.ejectedPlayer.name
                  : null,

              ejectedRole:
                result.ejectedPlayer
                  ? result.ejectedPlayer.role
                  : null,

              tie: result.tie,
            }
          );

        const winResult =
          this.checkWinConditions();

        if (winResult) {
          this.io
            .to(this.roomId)
            .emit(
              "game_over",
              this.resultsSnapshot()
            );

          return;
        }

        this.io
          .to(this.roomId)
          .emit(
            "game_state",
            this.publicSnapshot()
          );

        return;
      }
    }

    if (this.phase === "PLAYING") {
      this.io
        .to(this.roomId)
        .emit(
          "player_moved",
          this.movementSnapshot()
        );
    }
  }

  // ---------- snapshots ----------

  movementSnapshot() {
    return [
      ...this.players.values(),
    ]
      .filter(
        (p) => p.connected
      )
      .map((p) => ({
        id: p.id,
        x: p.x,
        y: p.y,
        alive: p.alive,
        inVent: p.inVent || null,
      }));
  }

  publicSnapshot() {
    return {
      roomId: this.roomId,

      phase: this.phase,

      hostId: this.hostId,

      settings: this.settings,

      countdownEndsAt:
        this.countdownEndsAt,

      serverTime: Date.now(),

      players: [
        ...this.players.values(),
      ].map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        hat: p.hat || "none",
        torchColor: p.torchColor || "cyan",

        x: p.x,
        y: p.y,

        alive: p.alive,
        connected: p.connected,
        ready: p.ready,
        inVent: p.inVent || null,

        taskCount:
          p.tasks.length,

        tasksDone:
          p.tasks.filter(
            (t) => t.completed
          ).length,
      })),

      bodies: this.bodies.map(
        (b) => ({
          id: b.id,
          x: b.x,
          y: b.y,
          room: b.room,
          victimName:
            b.victimName,
        })
      ),

      sabotage: this.sabotage
        ? {
            type:
              this.sabotage.type,

            label:
              SABOTAGE_TYPES[
                this.sabotage.type
              ].label,

            startedAt:
              this.sabotage.startedAt,

            timerMs:
              this.sabotage.timerMs,

            fixedRooms: [
              ...this.sabotage.fixedRooms,
            ],

            fixRoomsNeeded:
              SABOTAGE_TYPES[
                this.sabotage.type
              ].fixRooms,
          }
        : null,

      meeting: this.meeting
        ? {
            calledBy:
              this.meeting.calledBy,

            reason:
              this.meeting.reason,

            startedAt:
              this.meeting.startedAt,

            durationMs:
              this.meeting.durationMs,

            votesCast:
              this.meeting.votes.size,

            chat:
              this.meeting.chat,
          }
        : null,

      taskProgress:
        this.taskProgress(),
    };
  }

  privateSnapshot(playerId) {
    const player =
      this.players.get(playerId);

    if (!player) {
      return null;
    }

    return {
      role: player.role,

      tasks: player.tasks,

      killCooldownUntil:
        player.killCooldownUntil,

      killRange:
        KILL_RANGE,

      reportRange:
        REPORT_RANGE,

      taskRange:
        EFFECTIVE_TASK_RANGE,
    };
  }

  resultsSnapshot() {
    return {
      winner: this.winner,

      reason: this.winReason,

      players: [
        ...this.players.values(),
      ].map((p) => ({
        id: p.id,
        name: p.name,
        role: p.role,
        alive: p.alive,

        tasksDone:
          p.tasks.filter(
            (t) => t.completed
          ).length,

        taskCount:
          p.tasks.length,
      })),
    };
  }

  broadcastSystemMessage(text) {
    this.io
      .to(this.roomId)
      .emit(
        "system_message",
        {
          text,
          at: Date.now(),
        }
      );
  }
}

module.exports = GameRoom;