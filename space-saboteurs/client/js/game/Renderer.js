import {
  WORLD,
  ROOMS,
  CORRIDORS,
  DOORS,
  TASKS,
  VENTS,
  roomAt,
} from "./MapData.js";

const PLAYER_RADIUS = 16;

// Slightly larger client interaction tolerance.
// Server remains authoritative.
const DEFAULT_INTERACTION_RANGE = 105;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;

    if (!this.canvas) {
      throw new Error("Renderer: game canvas not found.");
    }

    this.ctx = this.canvas.getContext("2d");

    if (!this.ctx) {
      throw new Error("Renderer: Canvas 2D context unavailable.");
    }

    this.camera = {
      x: WORLD.width / 2,
      y: WORLD.height / 2,
      targetX: WORLD.width / 2,
      targetY: WORLD.height / 2,
    };

    this.viewW = 0;
    this.viewH = 0;

    this.lastTime = performance.now();

    // ==========================================================
    // VISUAL EFFECT STATE
    // ==========================================================

    this.visualTime = 0;

    this.stars = [];
    this.spaceDust = [];

    this.activeKillAnimation = null;
    this.shakeMagnitude = 0;
    this.shakeDuration = 0;
    this.shakeStart = 0;

    this.createStars();
    this.createSpaceDust();

    this.resize();

    window.addEventListener("resize", () => {
      this.resize();
    });
  }

  // ============================================================
  // CANVAS
  // ============================================================

  resize() {
    if (!this.canvas || !this.ctx) return;

    const rect =
      this.canvas.getBoundingClientRect();

    const width =
      rect.width ||
      window.innerWidth ||
      1280;

    const height =
      rect.height ||
      window.innerHeight ||
      720;

    const dpr =
      Math.min(
        window.devicePixelRatio || 1,
        2
      );

    this.canvas.width =
      Math.max(
        1,
        Math.floor(width * dpr)
      );

    this.canvas.height =
      Math.max(
        1,
        Math.floor(height * dpr)
      );

    this.canvas.style.width =
      `${width}px`;

    this.canvas.style.height =
      `${height}px`;

    this.ctx.setTransform(
      dpr,
      0,
      0,
      dpr,
      0,
      0
    );

    this.viewW = width;
    this.viewH = height;
  }

  // ============================================================
  // STAR GENERATION
  // ============================================================

  createStars() {
    this.stars = [];

    /*
     * More stars than the original version.
     *
     * The positions are deterministic so the background
     * does not randomly jump every time the game redraws.
     */
    for (let i = 0; i < 360; i++) {
      const x =
        (
          i * 173.731 +
          47.13
        ) %
        WORLD.width;

      const y =
        (
          i * 91.417 +
          29.71
        ) %
        WORLD.height;

      const size =
        i % 17 === 0
          ? 2.1
          : i % 7 === 0
          ? 1.45
          : 0.55 +
            ((i * 13) % 100) /
              180;

      this.stars.push({
        x,
        y,
        size,

        baseAlpha:
          0.25 +
          ((i * 29) % 65) /
            100,

        twinkleSpeed:
          0.7 +
          ((i * 17) % 100) /
            80,

        twinkleOffset:
          ((i * 43) % 100) /
          10,

        depth:
          0.25 +
          ((i * 19) % 70) /
            100,
      });
    }
  }

  // ============================================================
  // SPACE DUST
  // ============================================================

  createSpaceDust() {
    this.spaceDust = [];

    for (let i = 0; i < 90; i++) {
      this.spaceDust.push({
        x:
          (i * 137.31) %
          WORLD.width,

        y:
          (i * 73.19) %
          WORLD.height,

        size:
          0.4 +
          ((i * 11) % 100) /
            180,

        alpha:
          0.04 +
          ((i * 7) % 30) /
            100,

        depth:
          0.15 +
          ((i * 23) % 80) /
            100,
      });
    }
  }

  // ============================================================
  // CAMERA
  // ============================================================

  centerCameraOn(x, y) {
    if (
      !Number.isFinite(x) ||
      !Number.isFinite(y)
    ) {
      return;
    }

    this.camera.targetX = x;
    this.camera.targetY = y;

    // Follow the player directly without artificial clamping pushing them off-screen
    const smooth = 0.22;

    this.camera.x +=
      (this.camera.targetX -
        this.camera.x) *
      smooth;

    this.camera.y +=
      (this.camera.targetY -
        this.camera.y) *
      smooth;
  }

  updateCamera(player) {
    if (!player) return;

    const x =
      Number.isFinite(player.renderX)
        ? player.renderX
        : player.x;

    const y =
      Number.isFinite(player.renderY)
        ? player.renderY
        : player.y;

    this.centerCameraOn(
      x,
      y
    );
  }

  // ============================================================
  // COORDINATE CONVERSION
  // ============================================================

  worldToScreen(x, y) {
    return {
      x:
        x -
        this.camera.x +
        this.viewW / 2,

      y:
        y -
        this.camera.y +
        this.viewH / 2,
    };
  }

  screenToWorld(x, y) {
    return {
      x:
        x -
        this.viewW / 2 +
        this.camera.x,

      y:
        y -
        this.viewH / 2 +
        this.camera.y,
    };
  }

  // ============================================================
  // MAIN DRAW
  // ============================================================

  draw(
    net,
    localTasks = [],
    showRoles = false
  ) {
    const now =
      performance.now();

    const dt =
      Math.min(
        now - this.lastTime,
        50
      ) / 1000;

    this.lastTime = now;

    this.visualTime += dt;

    this.clear();

    if (!net) {
      return;
    }

    const me =
      net.me;

    if (me) {
      this.updateCamera(me);
    }

    const ctx =
      this.ctx;

    ctx.save();

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeDuration > 0 && Date.now() - this.shakeStart < this.shakeDuration) {
      const remaining = 1 - (Date.now() - this.shakeStart) / this.shakeDuration;
      shakeX = (Math.random() - 0.5) * this.shakeMagnitude * remaining;
      shakeY = (Math.random() - 0.5) * this.shakeMagnitude * remaining;
    }

    ctx.translate(
      this.viewW / 2 + shakeX,
      this.viewH / 2 + shakeY
    );

    ctx.translate(
      -this.camera.x,
      -this.camera.y
    );

    // ==========================================================
    // SPACE
    // ==========================================================

    this.drawSpaceBackground();

    // ==========================================================
    // SHIP
    // ==========================================================

    this.drawStationHull();

    this.drawCorridors();

    this.drawRooms();

    this.drawRoomDetails();

    this.drawDoors(
      net.sabotage
    );

    this.drawObstacles();

    this.drawVents(
      net
    );

    if (net.sabotage && net.sabotage.type === "oxygen") {
      this.drawOxygenRepairTerminal(ctx, net);
    }

    this.drawTasks(
      localTasks
    );

    this.drawBodies(
      net.bodies || [],
      net
    );

    this.drawPlayers(
      net
    );

    if (this.activeKillAnimation) {
      this.renderKarateKickAnimation(ctx);
    }

    this.drawStationDetails();

    ctx.restore();

    // ==========================================================
    // SCREEN SPACE LIGHTING
    // ==========================================================

    this.drawFlashlight(
      net
    );

    if (net.sabotage) {
      this.drawSabotageOverlay(
        net.sabotage
      );
    }
  }

  // ============================================================
  // CLEAR
  // ============================================================

  clear() {
    const ctx =
      this.ctx;

    const dpr =
      Math.min(
        window.devicePixelRatio || 1,
        2
      );

    ctx.setTransform(
      dpr,
      0,
      0,
      dpr,
      0,
      0
    );

    ctx.clearRect(
      0,
      0,
      this.viewW,
      this.viewH
    );

    const gradient =
      ctx.createLinearGradient(
        0,
        0,
        0,
        this.viewH
      );

    gradient.addColorStop(
      0,
      "#02040a"
    );

    gradient.addColorStop(
      0.35,
      "#050a14"
    );

    gradient.addColorStop(
      0.65,
      "#070c15"
    );

    gradient.addColorStop(
      1,
      "#010208"
    );

    ctx.fillStyle =
      gradient;

    ctx.fillRect(
      0,
      0,
      this.viewW,
      this.viewH
    );
  }

  // ============================================================
  // SPACE BACKGROUND
  // ============================================================

  drawSpaceBackground() {
    const ctx =
      this.ctx;

    // ----------------------------------------------------------
    // Deep space
    // ----------------------------------------------------------

    const background =
      ctx.createRadialGradient(
        WORLD.width * 0.48,
        WORLD.height * 0.45,
        80,

        WORLD.width * 0.48,
        WORLD.height * 0.45,
        WORLD.width * 0.9
      );

    background.addColorStop(
      0,
      "#0b1628"
    );

    background.addColorStop(
      0.38,
      "#050b16"
    );

    background.addColorStop(
      0.72,
      "#02050c"
    );

    background.addColorStop(
      1,
      "#010208"
    );

    ctx.fillStyle =
      background;

    ctx.fillRect(
      -500,
      -500,
      WORLD.width + 1000,
      WORLD.height + 1000
    );

    // ----------------------------------------------------------
    // Nebula
    // ----------------------------------------------------------

    const nebula =
      ctx.createRadialGradient(
        1250,
        300,
        60,

        1250,
        300,
        850
      );

    nebula.addColorStop(
      0,
      "rgba(35,105,175,0.16)"
    );

    nebula.addColorStop(
      0.35,
      "rgba(20,70,140,0.08)"
    );

    nebula.addColorStop(
      0.7,
      "rgba(15,45,100,0.035)"
    );

    nebula.addColorStop(
      1,
      "rgba(0,0,0,0)"
    );

    ctx.fillStyle =
      nebula;

    ctx.fillRect(
      -100,
      -100,
      WORLD.width + 200,
      WORLD.height + 200
    );

    // ----------------------------------------------------------
    // Second subtle nebula
    // ----------------------------------------------------------

    const nebula2 =
      ctx.createRadialGradient(
        300,
        650,
        20,

        300,
        650,
        650
      );

    nebula2.addColorStop(
      0,
      "rgba(80,55,145,0.10)"
    );

    nebula2.addColorStop(
      0.45,
      "rgba(50,40,110,0.04)"
    );

    nebula2.addColorStop(
      1,
      "rgba(0,0,0,0)"
    );

    ctx.fillStyle =
      nebula2;

    ctx.fillRect(
      0,
      0,
      WORLD.width,
      WORLD.height
    );

    // ----------------------------------------------------------
    // Stars
    // ----------------------------------------------------------

    this.stars.forEach(
      (star) => {
        const driftX =
          this.camera.x *
          star.depth *
          0.018;

        const driftY =
          this.camera.y *
          star.depth *
          0.012;

        let x =
          star.x -
          driftX;

        let y =
          star.y -
          driftY;

        // Wrap stars around world edges.
        x =
          ((x % WORLD.width) +
            WORLD.width) %
          WORLD.width;

        y =
          ((y % WORLD.height) +
            WORLD.height) %
          WORLD.height;

        const twinkle =
          Math.sin(
            this.visualTime *
              star.twinkleSpeed +
              star.twinkleOffset
          );

        const alpha =
          Math.max(
            0.08,
            Math.min(
              1,
              star.baseAlpha +
                twinkle * 0.18
            )
          );

        // Star
        ctx.globalAlpha =
          alpha;

        ctx.fillStyle =
          "#e6f4ff";

        ctx.beginPath();

        ctx.arc(
          x,
          y,
          star.size,
          0,
          Math.PI * 2
        );

        ctx.fill();

        // Larger stars get a soft glow.
        if (
          star.size >= 1.4
        ) {
          ctx.globalAlpha =
            alpha * 0.16;

          ctx.beginPath();

          ctx.arc(
            x,
            y,
            star.size * 4,
            0,
            Math.PI * 2
          );

          ctx.fill();
        }

        // Occasional star sparkle.
        if (
          star.size >= 1.8 &&
          twinkle > 0.65
        ) {
          ctx.globalAlpha =
            alpha * 0.55;

          ctx.strokeStyle =
            "#dff7ff";

          ctx.lineWidth = 0.7;

          ctx.beginPath();

          ctx.moveTo(
            x - star.size * 3,
            y
          );

          ctx.lineTo(
            x + star.size * 3,
            y
          );

          ctx.moveTo(
            x,
            y - star.size * 3
          );

          ctx.lineTo(
            x,
            y + star.size * 3
          );

          ctx.stroke();
        }
      }
    );

    ctx.globalAlpha = 1;

    // ----------------------------------------------------------
    // Space dust
    // ----------------------------------------------------------

    this.spaceDust.forEach(
      (particle) => {
        let x =
          particle.x -
          this.camera.x *
            particle.depth *
            0.035;

        let y =
          particle.y -
          this.camera.y *
            particle.depth *
            0.025;

        x =
          ((x % WORLD.width) +
            WORLD.width) %
          WORLD.width;

        y =
          ((y % WORLD.height) +
            WORLD.height) %
          WORLD.height;

        ctx.globalAlpha =
          particle.alpha;

        ctx.fillStyle =
          "#9fb8d0";

        ctx.beginPath();

        ctx.arc(
          x,
          y,
          particle.size,
          0,
          Math.PI * 2
        );

        ctx.fill();
      }
    );

    ctx.globalAlpha = 1;
  }

  // ============================================================
  // STATION OUTER HULL
  // ============================================================

  drawStationHull() {
    const ctx =
      this.ctx;

    ctx.save();

    // Outer shadow
    ctx.shadowColor =
      "rgba(0,0,0,0.75)";

    ctx.shadowBlur = 30;

    ctx.fillStyle =
      "#0b111c";

    ctx.strokeStyle =
      "#41506d";

    ctx.lineWidth = 10;

    ctx.beginPath();

    ctx.roundRect(
      30,
      30,
      WORLD.width - 60,
      WORLD.height - 60,
      35
    );

    ctx.fill();

    ctx.stroke();

    ctx.shadowBlur = 0;

    // Inner hull line
    ctx.strokeStyle =
      "rgba(100,150,200,0.25)";

    ctx.lineWidth = 3;

    ctx.beginPath();

    ctx.roundRect(
      45,
      45,
      WORLD.width - 90,
      WORLD.height - 90,
      28
    );

    ctx.stroke();

    // Small outer lights
    const lights = [
      [90, 55],
      [250, 55],
      [410, 55],
      [570, 55],
      [730, 55],
      [890, 55],
      [1050, 55],
      [1210, 55],
      [1370, 55],
      [1530, 55],
      [1690, 55],
      [1850, 55],

      [90, WORLD.height - 55],
      [250, WORLD.height - 55],
      [410, WORLD.height - 55],
      [570, WORLD.height - 55],
      [730, WORLD.height - 55],
      [890, WORLD.height - 55],
      [1050, WORLD.height - 55],
      [1210, WORLD.height - 55],
      [1370, WORLD.height - 55],
      [1530, WORLD.height - 55],
      [1690, WORLD.height - 55],
      [1850, WORLD.height - 55],
    ];

    lights.forEach(
      ([x, y], index) => {
        const pulse =
          0.55 +
          Math.sin(
            this.visualTime * 2 +
              index
          ) *
            0.18;

        ctx.fillStyle =
          `rgba(100,190,255,${pulse})`;

        ctx.beginPath();

        ctx.arc(
          x,
          y,
          2,
          0,
          Math.PI * 2
        );

        ctx.fill();
      }
    );

    ctx.restore();
  }

  // ============================================================
  // CORRIDORS
  // ============================================================

  drawCorridors() {
    const ctx =
      this.ctx;

    CORRIDORS.forEach(
      (c) => {
        const horizontal = c.w >= c.h;
        ctx.save();

        // Corridor shadow
        ctx.shadowColor =
          "rgba(0,0,0,0.5)";

        ctx.shadowBlur = 10;

        ctx.fillStyle =
          "#202938";

        ctx.fillRect(
          c.x,
          c.y,
          c.w,
          c.h
        );

        ctx.shadowBlur = 0;

        // Inner floor
        ctx.fillStyle =
          "#171f2d";

        ctx.fillRect(
          c.x + 5,
          c.y + 5,
          Math.max(
            0,
            c.w - 10
          ),
          Math.max(
            0,
            c.h - 10
          )
        );

        // Border
        ctx.strokeStyle =
          "#44536e";

        ctx.lineWidth = 3;

        ctx.strokeRect(
          c.x,
          c.y,
          c.w,
          c.h
        );

        // Corridor Entrance Warning Hazard Stripes
        ctx.fillStyle = "#eab308";
        if (horizontal) {
          // Left & right threshold hazard marks
          ctx.fillRect(c.x + 2, c.y + 4, 8, c.h - 8);
          ctx.fillRect(c.x + c.w - 10, c.y + 4, 8, c.h - 8);
        } else {
          // Top & bottom threshold hazard marks
          ctx.fillRect(c.x + 4, c.y + 2, c.w - 8, 8);
          ctx.fillRect(c.x + 4, c.y + c.h - 10, c.w - 8, 8);
        }

        // Dual LED Runway Guide Strips (along walls)
        const ledPulse = 0.55 + Math.sin(this.visualTime * 3) * 0.2;
        ctx.fillStyle = `rgba(0, 240, 255, ${ledPulse})`;
        if (horizontal) {
          ctx.fillRect(c.x + 10, c.y + 6, c.w - 20, 2);
          ctx.fillRect(c.x + 10, c.y + c.h - 8, c.w - 20, 2);
        } else {
          ctx.fillRect(c.x + 6, c.y + 10, 2, c.h - 20);
          ctx.fillRect(c.x + c.w - 8, c.y + 10, 2, c.h - 20);
        }

        // Floor panels
        ctx.strokeStyle =
          "rgba(120,150,180,0.15)";

        ctx.lineWidth = 1;

        if (horizontal) {
          for (
            let x =
              c.x + 25;
            x <
              c.x + c.w;
            x += 50
          ) {
            ctx.beginPath();

            ctx.moveTo(
              x,
              c.y + 5
            );

            ctx.lineTo(
              x,
              c.y + c.h - 5
            );

            ctx.stroke();
          }
        } else {
          for (
            let y =
              c.y + 25;
            y <
              c.y + c.h;
            y += 50
          ) {
            ctx.beginPath();

            ctx.moveTo(
              c.x + 5,
              y
            );

            ctx.lineTo(
              c.x + c.w - 5,
              y
            );

            ctx.stroke();
          }
        }

        // Corridor ceiling lights
        const lightCount =
          horizontal
            ? Math.max(
                1,
                Math.floor(
                  c.w / 140
                )
              )
            : Math.max(
                1,
                Math.floor(
                  c.h / 140
                )
              );

        for (
          let i = 0;
          i < lightCount;
          i++
        ) {
          let lx;
          let ly;

          if (horizontal) {
            lx =
              c.x +
              ((i + 1) /
                (lightCount + 1)) *
                c.w;

            ly =
              c.y +
              c.h / 2;
          } else {
            lx =
              c.x +
              c.w / 2;

            ly =
              c.y +
              ((i + 1) /
                (lightCount + 1)) *
                c.h;
          }

          const glow =
            ctx.createRadialGradient(
              lx,
              ly,
              0,
              lx,
              ly,
              35
            );

          glow.addColorStop(
            0,
            "rgba(120,210,255,0.15)"
          );

          glow.addColorStop(
            1,
            "rgba(120,210,255,0)"
          );

          ctx.fillStyle =
            glow;

          ctx.beginPath();

          ctx.arc(
            lx,
            ly,
            35,
            0,
            Math.PI * 2
          );

          ctx.fill();

          ctx.fillStyle =
            "rgba(190,230,255,0.55)";

          ctx.fillRect(
            lx - 7,
            ly - 1,
            14,
            2
          );
        }

        ctx.restore();
      }
    );
  }

  // ============================================================
  // ROOMS
  // ============================================================

  drawRooms() {
    const ctx =
      this.ctx;

    const roomStyles = {
      cafeteria: "#26384b",
      reactor: "#342943",
      electrical: "#3a3521",
      medbay: "#213b3c",
      security: "#26334a",
      navigation: "#243c50",
      oxygen: "#303344",
      storage: "#34322c",
      admin: "#30394a",
    };

    Object.entries(
      ROOMS
    ).forEach(
      ([name, r]) => {
        ctx.save();

        const baseColor =
          roomStyles[name] ||
          "#263142";

        // Room shadow
        ctx.shadowColor =
          "rgba(0,0,0,0.45)";

        ctx.shadowBlur = 14;

        ctx.fillStyle =
          baseColor;

        ctx.fillRect(
          r.x,
          r.y,
          r.w,
          r.h
        );

        ctx.shadowBlur = 0;

        // Inner darkness
        ctx.fillStyle =
          "rgba(10,16,25,0.22)";

        ctx.fillRect(
          r.x + 7,
          r.y + 7,
          Math.max(
            0,
            r.w - 14
          ),
          Math.max(
            0,
            r.h - 14
          )
        );

        // Main room border
        ctx.strokeStyle =
          "#5a6985";

        ctx.lineWidth = 4;

        ctx.strokeRect(
          r.x,
          r.y,
          r.w,
          r.h
        );

        // Inner border
        ctx.strokeStyle =
          "rgba(150,180,210,0.18)";

        ctx.lineWidth = 1;

        ctx.strokeRect(
          r.x + 9,
          r.y + 9,
          Math.max(
            0,
            r.w - 18
          ),
          Math.max(
            0,
            r.h - 18
          )
        );

        // Header
        ctx.fillStyle =
          "rgba(5,9,16,0.48)";

        ctx.fillRect(
          r.x,
          r.y,
          r.w,
          34
        );

        // Room name
        ctx.fillStyle =
          "#dbe7f5";

        ctx.font =
          "bold 14px 'Segoe UI', Arial, sans-serif";

        ctx.textAlign =
          "left";

        ctx.textBaseline =
          "middle";

        ctx.fillText(
          String(
            r.label || name
          ).toUpperCase(),
          r.x + 12,
          r.y + 17
        );

        // Technical Sector Stencil on Floor
        ctx.save();
        ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
        ctx.font = "900 24px monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(
          `[SEC-${String(name).slice(0, 4).toUpperCase()} // 0${(r.x % 9) + 1}]`,
          r.x + r.w / 2,
          r.y + r.h / 2 + 15
        );

        // Corner reinforcing brackets
        ctx.strokeStyle = "rgba(0, 240, 255, 0.28)";
        ctx.lineWidth = 1.5;
        const bSize = 14;
        // Top-left
        ctx.strokeRect(r.x + 9, r.y + 9, bSize, bSize);
        // Top-right
        ctx.strokeRect(r.x + r.w - 9 - bSize, r.y + 9, bSize, bSize);
        // Bottom-left
        ctx.strokeRect(r.x + 9, r.y + r.h - 9 - bSize, bSize, bSize);
        // Bottom-right
        ctx.strokeRect(r.x + r.w - 9 - bSize, r.y + r.h - 9 - bSize, bSize, bSize);
        ctx.restore();

        // Ceiling lights
        this.drawRoomLighting(
          r
        );

        ctx.restore();
      }
    );
  }

  // ============================================================
  // ROOM LIGHTING
  // ============================================================

  drawRoomLighting(room) {
    const ctx =
      this.ctx;

    const count =
      Math.max(
        1,
        Math.floor(
          room.w / 140
        )
      );

    for (
      let i = 0;
      i < count;
      i++
    ) {
      const x =
        room.x +
        ((i + 1) /
          (count + 1)) *
          room.w;

      const y =
        room.y + 11;

      const glow =
        ctx.createRadialGradient(
          x,
          y,
          0,
          x,
          y,
          58
        );

      glow.addColorStop(
        0,
        "rgba(130,215,255,0.14)"
      );

      glow.addColorStop(
        0.45,
        "rgba(100,180,240,0.055)"
      );

      glow.addColorStop(
        1,
        "rgba(0,0,0,0)"
      );

      ctx.fillStyle =
        glow;

      ctx.beginPath();

      ctx.arc(
        x,
        y,
        58,
        0,
        Math.PI * 2
      );

      ctx.fill();

      ctx.fillStyle =
        "rgba(195,230,255,0.6)";

      ctx.fillRect(
        x - 10,
        y - 2,
        20,
        4
      );
    }
  }

  // ============================================================
  // ROOM DETAILS
  // ============================================================

  drawRoomDetails() {
    const ctx =
      this.ctx;

    const cafeteria =
      ROOMS.cafeteria;

    if (cafeteria) {
      const tables = [
        {
          x: 790,
          y: 155,
          w: 115,
          h: 55,
        },
        {
          x: 940,
          y: 155,
          w: 115,
          h: 55,
        },
        {
          x: 790,
          y: 285,
          w: 115,
          h: 55,
        },
        {
          x: 940,
          y: 285,
          w: 115,
          h: 55,
        },
      ];

      tables.forEach(
        (table) => {
          this.drawTable(
            table.x,
            table.y,
            table.w,
            table.h
          );
        }
      );
    }

    // ==========================================================
    // REACTOR
    // ==========================================================

    const reactor =
      ROOMS.reactor;

    if (reactor) {
      ctx.save();

      // Reactor glow
      const reactorGlow =
        ctx.createRadialGradient(
          210,
          200,
          10,
          210,
          200,
          100
        );

      reactorGlow.addColorStop(
        0,
        "rgba(168,85,247,0.20)"
      );

      reactorGlow.addColorStop(
        1,
        "rgba(168,85,247,0)"
      );

      ctx.fillStyle =
        reactorGlow;

      ctx.beginPath();

      ctx.arc(
        210,
        200,
        100,
        0,
        Math.PI * 2
      );

      ctx.fill();

      ctx.fillStyle =
        "#111827";

      ctx.beginPath();

      ctx.arc(
        210,
        200,
        58,
        0,
        Math.PI * 2
      );

      ctx.fill();

      ctx.strokeStyle =
        "#8b5cf6";

      ctx.lineWidth = 5;

      ctx.stroke();

      ctx.strokeStyle =
        "rgba(168,85,247,0.35)";

      ctx.lineWidth = 12;

      ctx.stroke();

      ctx.fillStyle =
        "#c084fc";

      ctx.beginPath();

      ctx.arc(
        210,
        200,
        18,
        0,
        Math.PI * 2
      );

      ctx.fill();

      // Rotating reactor detail
      const angle =
        this.visualTime * 0.5;

      ctx.strokeStyle =
        "rgba(220,180,255,0.65)";

      ctx.lineWidth = 2;

      ctx.beginPath();

      ctx.arc(
        210,
        200,
        42,
        angle,
        angle + 1.2
      );

      ctx.stroke();

      ctx.restore();

      this.drawConsole(
        300,
        175,
        "#9b87c8"
      );
    }

    // ==========================================================
    // ELECTRICAL
    // ==========================================================

    this.drawConsole(
      110,
      480,
      "#e0a93a"
    );

    this.drawConsole(
      260,
      480,
      "#e0a93a"
    );

    ctx.save();

    ctx.fillStyle =
      "#252b34";

    ctx.strokeStyle =
      "#6b7280";

    ctx.lineWidth = 3;

    ctx.fillRect(
      125,
      590,
      150,
      50
    );

    ctx.strokeRect(
      125,
      590,
      150,
      50
    );

    ctx.fillStyle =
      "#eab308";

    ctx.fillRect(
      140,
      605,
      30,
      8
    );

    ctx.fillRect(
      185,
      605,
      30,
      8
    );

    ctx.fillRect(
      230,
      605,
      30,
      8
    );

    ctx.restore();

    // ==========================================================
    // MEDBAY SCANNER
    // ==========================================================

    ctx.save();

    const scannerGlow =
      ctx.createRadialGradient(
        582,
        557,
        2,
        582,
        557,
        70
      );

    scannerGlow.addColorStop(
      0,
      "rgba(45,220,210,0.15)"
    );

    scannerGlow.addColorStop(
      1,
      "rgba(45,220,210,0)"
    );

    ctx.fillStyle =
      scannerGlow;

    ctx.beginPath();

    ctx.arc(
      582,
      557,
      70,
      0,
      Math.PI * 2
    );

    ctx.fill();

    ctx.fillStyle =
      "#b9c5d6";

    ctx.fillRect(
      540,
      535,
      85,
      45
    );

    ctx.strokeStyle =
      "#6f8198";

    ctx.lineWidth = 3;

    ctx.strokeRect(
      540,
      535,
      85,
      45
    );

    ctx.fillStyle =
      "rgba(80,200,220,0.4)";

    ctx.fillRect(
      550,
      545,
      65,
      20
    );

    ctx.restore();

    // ==========================================================
    // SECURITY
    // ==========================================================

    this.drawMonitor(
      875,
      510
    );

    this.drawMonitor(
      930,
      510
    );

    this.drawMonitor(
      985,
      510
    );

    // ==========================================================
    // NAVIGATION
    // ==========================================================

    this.drawConsole(
      1730,
      180,
      "#4fc3f7"
    );

    // ==========================================================
    // COMMUNICATIONS
    // ==========================================================

    ctx.save();

    ctx.strokeStyle =
      "#64748b";

    ctx.lineWidth = 5;

    ctx.beginPath();

    ctx.arc(
      1760,
      575,
      45,
      0,
      Math.PI * 2
    );

    ctx.stroke();

    ctx.strokeStyle =
      "#38bdf8";

    ctx.lineWidth = 2;

    ctx.beginPath();

    ctx.moveTo(
      1760,
      530
    );

    ctx.lineTo(
      1760,
      620
    );

    ctx.moveTo(
      1715,
      575
    );

    ctx.lineTo(
      1805,
      575
    );

    ctx.stroke();

    // Signal pulse
    const signal =
      Math.sin(
        this.visualTime * 3
      );

    ctx.strokeStyle =
      `rgba(56,189,248,${0.35 + signal * 0.12})`;

    ctx.beginPath();

    ctx.arc(
      1760,
      575,
      55 +
        signal * 5,
      0,
      Math.PI * 2
    );

    ctx.stroke();

    ctx.restore();

    // ==========================================================
    // STORAGE CRATES
    // ==========================================================

    const crates = [
      [1210, 520],
      [1280, 520],
      [1350, 520],
      [1210, 600],
      [1280, 600],
      [1350, 600],
    ];

    crates.forEach(
      ([x, y]) => {
        this.drawCrate(
          x,
          y
        );
      }
    );

    // ==========================================================
    // ADMIN TERMINAL
    // ==========================================================

    ctx.save();

    ctx.fillStyle =
      "#202936";

    ctx.strokeStyle =
      "#64748b";

    ctx.lineWidth = 3;

    ctx.fillRect(
      1250,
      145,
      150,
      50
    );

    ctx.strokeRect(
      1250,
      145,
      150,
      50
    );

    ctx.fillStyle =
      "#60a5fa";

    ctx.fillRect(
      1290,
      158,
      70,
      20
    );

    ctx.restore();
  }

  // ============================================================
  // TABLE
  // ============================================================

  drawTable(
    x,
    y,
    w,
    h
  ) {
    const ctx =
      this.ctx;

    ctx.save();

    ctx.shadowColor =
      "rgba(0,0,0,0.45)";

    ctx.shadowBlur = 8;

    ctx.fillStyle =
      "#34495e";

    ctx.strokeStyle =
      "#718096";

    ctx.lineWidth = 3;

    ctx.beginPath();

    ctx.roundRect(
      x,
      y,
      w,
      h,
      12
    );

    ctx.fill();

    ctx.stroke();

    ctx.shadowBlur = 0;

    ctx.fillStyle =
      "#1e293b";

    ctx.beginPath();

    ctx.arc(
      x + w / 2,
      y + h / 2,
      Math.min(w, h) * 0.22,
      0,
      Math.PI * 2
    );

    ctx.fill();

    ctx.strokeStyle =
      "rgba(150,180,210,0.3)";

    ctx.lineWidth = 2;

    ctx.stroke();

    ctx.restore();
  }

  // ============================================================
  // CONSOLE
  // ============================================================

  drawConsole(
    x,
    y,
    glow
  ) {
    const ctx =
      this.ctx;

    ctx.save();

    // Console glow
    const light =
      ctx.createRadialGradient(
        x + 27,
        y + 24,
        2,
        x + 27,
        y + 24,
        55
      );

    light.addColorStop(
      0,
      "rgba(80,190,255,0.12)"
    );

    light.addColorStop(
      1,
      "rgba(80,190,255,0)"
    );

    ctx.fillStyle =
      light;

    ctx.beginPath();

    ctx.arc(
      x + 27,
      y + 24,
      55,
      0,
      Math.PI * 2
    );

    ctx.fill();

    ctx.fillStyle =
      "#1b2430";

    ctx.strokeStyle =
      "#596b82";

    ctx.lineWidth = 3;

    ctx.fillRect(
      x,
      y,
      55,
      75
    );

    ctx.strokeRect(
      x,
      y,
      55,
      75
    );

    ctx.fillStyle =
      glow;

    ctx.fillRect(
      x + 10,
      y + 12,
      35,
      24
    );

    ctx.fillStyle =
      "#101720";

    ctx.fillRect(
      x + 8,
      y + 48,
      39,
      10
    );

    ctx.restore();
  }

  // ============================================================
  // MONITOR
  // ============================================================

  drawMonitor(
    x,
    y
  ) {
    const ctx =
      this.ctx;

    ctx.save();

    ctx.fillStyle =
      "#111827";

    ctx.strokeStyle =
      "#64748b";

    ctx.lineWidth = 2;

    ctx.fillRect(
      x,
      y,
      45,
      35
    );

    ctx.strokeRect(
      x,
      y,
      45,
      35
    );

    ctx.fillStyle =
      "#2563eb";

    ctx.fillRect(
      x + 6,
      y + 6,
      33,
      22
    );

    // Screen scan line
    ctx.strokeStyle =
      "rgba(125,211,252,0.35)";

    ctx.lineWidth = 1;

    const scanY =
      y +
      7 +
      ((this.visualTime * 20) %
        18);

    ctx.beginPath();

    ctx.moveTo(
      x + 7,
      scanY
    );

    ctx.lineTo(
      x + 38,
      scanY
    );

    ctx.stroke();

    ctx.fillStyle =
      "#6b7280";

    ctx.fillRect(
      x + 18,
      y + 35,
      10,
      10
    );

    ctx.restore();
  }

  // ============================================================
  // CRATE
  // ============================================================

  drawCrate(
    x,
    y
  ) {
    const ctx =
      this.ctx;

    ctx.save();

    ctx.shadowColor =
      "rgba(0,0,0,0.4)";

    ctx.shadowBlur = 7;

    ctx.fillStyle =
      "#4b5563";

    ctx.strokeStyle =
      "#9ca3af";

    ctx.lineWidth = 2;

    ctx.fillRect(
      x,
      y,
      45,
      45
    );

    ctx.strokeRect(
      x,
      y,
      45,
      45
    );

    ctx.shadowBlur = 0;

    ctx.strokeStyle =
      "#6b7280";

    ctx.beginPath();

    ctx.moveTo(
      x,
      y
    );

    ctx.lineTo(
      x + 45,
      y + 45
    );

    ctx.moveTo(
      x + 45,
      y
    );

    ctx.lineTo(
      x,
      y + 45
    );

    ctx.stroke();

    ctx.restore();
  }

  // ============================================================
  // SCREEN SHAKE & KILL ANIMATION CONTROLLERS
  // ============================================================

  screenShake(magnitude = 8, durationMs = 250) {
    this.shakeMagnitude = magnitude;
    this.shakeDuration = durationMs;
    this.shakeStart = Date.now();
  }

  triggerKarateKick(killer, victim, onDone) {
    if (!killer || !victim) {
      if (typeof onDone === "function") onDone();
      return;
    }
    this.activeKillAnimation = {
      killer,
      victim,
      startTime: Date.now(),
      duration: 900,
      startX: killer.renderX ?? killer.x,
      startY: killer.renderY ?? killer.y,
      targetX: victim.renderX ?? victim.x,
      targetY: victim.renderY ?? victim.y,
      onDone,
    };
    this.screenShake(14, 280);
  }

  // ============================================================
  // VENTS (Prominently visible & interactive for Imposters/Engineers)
  // ============================================================

  drawVents(net) {
    const ctx = this.ctx;
    const vents = VENTS || [];
    const me = net?.me;
    const role = (net?.privateState?.role || net?.role || me?.role || "").toUpperCase();
    const canVent = role === "IMPOSTER" || role === "SABOTEUR" || role === "ENGINEER" || net?.isSoloPractice;

    vents.forEach((v) => {
      ctx.save();
      ctx.translate(v.x, v.y);

      const dist = me ? Math.hypot(me.renderX - v.x, me.renderY - v.y) : Infinity;
      const isNearby = canVent && dist <= 75;

      // Compact Among Us style metallic steel bezel
      ctx.fillStyle = "#1e293b";
      ctx.beginPath();
      ctx.roundRect(-16, -11, 32, 22, 4);
      ctx.fill();

      // Outer chrome edge
      ctx.strokeStyle = isNearby ? "#22d3ee" : "#64748b";
      ctx.lineWidth = isNearby ? 2 : 1.5;
      ctx.stroke();

      // 4 corner chrome rivets
      const rivets = [
        [-12, -8],
        [12, -8],
        [-12, 8],
        [12, 8],
      ];
      ctx.fillStyle = isNearby ? "#38bdf8" : "#94a3b8";
      for (const [rx, ry] of rivets) {
        ctx.beginPath();
        ctx.arc(rx, ry, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Deep recessed duct pit
      ctx.fillStyle = "#020617";
      ctx.beginPath();
      ctx.roundRect(-12, -7, 24, 14, 3);
      ctx.fill();

      // Glowing interior ventilation back-glow
      const pulse = 0.45 + Math.sin(this.visualTime * 4 + v.x * 0.1) * 0.35;
      const glowGrad = ctx.createRadialGradient(0, 0, 1, 0, 0, 12);
      glowGrad.addColorStop(0, `rgba(6, 182, 212, ${pulse * 0.85})`);
      glowGrad.addColorStop(0.7, `rgba(14, 116, 144, ${pulse * 0.4})`);
      glowGrad.addColorStop(1, "rgba(2, 6, 23, 0)");
      ctx.fillStyle = glowGrad;
      ctx.beginPath();
      ctx.roundRect(-12, -7, 24, 14, 3);
      ctx.fill();

      // Compact horizontal metal slats
      for (let sy = -4; sy <= 4; sy += 4) {
        ctx.strokeStyle = "#475569";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-10, sy);
        ctx.lineTo(10, sy);
        ctx.stroke();
      }

      // Holographic marker & interaction prompts for Imposters / Engineers
      if (canVent) {
        // Overhead glowing badge
        ctx.save();
        ctx.fillStyle = isNearby ? "rgba(6, 182, 212, 0.35)" : "rgba(15, 23, 42, 0.85)";
        ctx.strokeStyle = isNearby ? "#22d3ee" : "#38bdf8";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(-30, -38, 60, 16, 4);
        ctx.fill();
        ctx.stroke();

        ctx.font = "bold 9px monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = isNearby ? "#e0f2fe" : "#38bdf8";
        ctx.fillText("💨 VENT", 0, -30);
        ctx.restore();

        // When in close range: draw expanding pulsing ring and action prompt!
        if (isNearby) {
          const ringPulse = (Math.sin(this.visualTime * 6) + 1) / 2;
          ctx.strokeStyle = `rgba(34, 211, 238, ${0.4 + 0.4 * ringPulse})`;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(0, 0, 36 + ringPulse * 5, 0, Math.PI * 2);
          ctx.stroke();

          // Action prompt text
          ctx.font = "bold 10px sans-serif";
          ctx.textAlign = "center";
          ctx.fillStyle = "#38bdf8";
          ctx.shadowColor = "#06b6d4";
          ctx.shadowBlur = 6;
          ctx.fillText("PRESS E / TAP", 0, 33);
          ctx.shadowBlur = 0;
        }
      }

      ctx.restore();
    });
  }

  // ============================================================
  // DOORS (Solid closed blast doors during Doors Sabotage)
  // ============================================================

  drawDoors(sabotage) {
    const ctx = this.ctx;
    const isLocked = !!(sabotage && sabotage.type === "doors");
    const doors = DOORS || [];

    doors.forEach((door) => {
      ctx.save();

      const isVert = door.orientation === "vertical" || door.h > door.w;

      if (isLocked) {
        // Closed blast door
        ctx.shadowColor = "rgba(239, 68, 68, 0.85)";
        ctx.shadowBlur = 14;

        // Heavy reinforced bulkhead outer frame
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(door.x - 2, door.y - 2, door.w + 4, door.h + 4);

        // Solid red/slate blast door leaves
        ctx.fillStyle = "#7f1d1d";
        ctx.fillRect(door.x, door.y, door.w, door.h);

        // Heavy red border
        ctx.strokeStyle = "#ef4444";
        ctx.lineWidth = 2.5;
        ctx.strokeRect(door.x, door.y, door.w, door.h);
        ctx.shadowBlur = 0;

        // Diagonal warning hazard stripes across blast doors
        ctx.save();
        ctx.beginPath();
        ctx.rect(door.x, door.y, door.w, door.h);
        ctx.clip();
        ctx.strokeStyle = "rgba(239, 68, 68, 0.5)";
        ctx.lineWidth = 4;
        const span = door.w + door.h;
        for (let s = -span; s < span * 2; s += 12) {
          ctx.beginPath();
          ctx.moveTo(door.x + s, door.y - 4);
          ctx.lineTo(door.x + s + 18, door.y + door.h + 4);
          ctx.stroke();
        }
        ctx.restore();

        // Central hydraulic locking bolt & glowing hazard strobe
        const cx = door.x + door.w / 2;
        const cy = door.y + door.h / 2;
        ctx.fillStyle = "#0f172a";
        ctx.strokeStyle = "#ef4444";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(cx - 8, cy - 8, 16, 16, 3);
        ctx.fill();
        ctx.stroke();

        // Pulsing red LED
        const strobe = (Math.sin(this.visualTime * 9) + 1) / 2;
        ctx.fillStyle = `rgba(239, 68, 68, ${0.5 + 0.5 * strobe})`;
        ctx.beginPath();
        ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
        ctx.fill();

        // Floating locked warning text
        ctx.font = "bold 8px monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#fecaca";
        ctx.shadowColor = "#ef4444";
        ctx.shadowBlur = 6;
        if (isVert) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(-Math.PI / 2);
          ctx.fillText("LOCKED", 0, -door.w / 2 - 8);
          ctx.restore();
        } else {
          ctx.fillText("LOCKED", cx, door.y - 8);
        }
        ctx.shadowBlur = 0;
      } else {
        // Open retracted doors
        ctx.fillStyle = "rgba(30, 41, 59, 0.45)";
        ctx.fillRect(door.x, door.y, door.w, door.h);

        // Retracted jamb panels
        ctx.fillStyle = "#334155";
        ctx.strokeStyle = "#475569";
        ctx.lineWidth = 1;
        if (isVert) {
          ctx.fillRect(door.x, door.y, 4, door.h);
          ctx.strokeRect(door.x, door.y, 4, door.h);
          ctx.fillRect(door.x + door.w - 4, door.y, 4, door.h);
          ctx.strokeRect(door.x + door.w - 4, door.y, 4, door.h);
        } else {
          ctx.fillRect(door.x, door.y, door.w, 4);
          ctx.strokeRect(door.x, door.y, door.w, 4);
          ctx.fillRect(door.x, door.y + door.h - 4, door.w, 4);
          ctx.strokeRect(door.x, door.y + door.h - 4, door.w, 4);
        }

        // Green status LED indicators
        ctx.fillStyle = "#10b981";
        if (isVert) {
          ctx.beginPath();
          ctx.arc(door.x + 2, door.y + 6, 1.5, 0, Math.PI * 2);
          ctx.arc(door.x + door.w - 2, door.y + 6, 1.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(door.x + 6, door.y + 2, 1.5, 0, Math.PI * 2);
          ctx.arc(door.x + 6, door.y + door.h - 2, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    });
  }

  // ============================================================
  // OXYGEN EMERGENCY TERMINAL IN CAFETERIA
  // ============================================================

  drawOxygenRepairTerminal(ctx, net) {
    if (!net || !net.sabotage) return;
    if (net.sabotage.type !== "oxygen" && net.sabotage.type !== "reactor") return;

    const isO2 = net.sabotage.type === "oxygen";
    const ox = isO2 ? 1760 : 180;
    const oy = isO2 ? 560 : 200;
    const pulse = (Math.sin(this.visualTime * 8) + 1) / 2;

    ctx.save();
    ctx.translate(ox, oy);

    // Flashing emergency beacon halo
    ctx.fillStyle = `rgba(239, 68, 68, ${0.28 + 0.35 * pulse})`;
    ctx.beginPath();
    ctx.arc(0, 0, 34 + pulse * 10, 0, Math.PI * 2);
    ctx.fill();

    // Terminal pedestal
    ctx.fillStyle = "#1e293b";
    ctx.strokeStyle = "#ef4444";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-18, -16, 36, 32, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isO2 ? "#0284c7" : "#dc2626";
    ctx.beginPath();
    ctx.roundRect(-10, -11, 20, 22, 4);
    ctx.fill();

    ctx.font = "bold 9px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = "#fee2e2";
    ctx.shadowColor = "#ef4444";
    ctx.shadowBlur = 8;
    ctx.fillText(isO2 ? "⚠️ O2 OVERRIDE" : "☢️ REACTOR FIX", 0, -22);
    ctx.shadowBlur = 0;

    ctx.restore();
  }

  // ============================================================
  // DYNAMIC KARATE KICK KILL ANIMATION SYSTEM
  // ============================================================

  renderKarateKickAnimation(ctx) {
    const anim = this.activeKillAnimation;
    if (!anim) return;

    const now = Date.now();
    const elapsed = now - anim.startTime;
    const p = Math.min(1, elapsed / anim.duration);

    const kx = anim.startX + (anim.targetX - anim.startX) * Math.min(1, p * 1.4);
    const ky = anim.startY + (anim.targetY - anim.startY) * Math.min(1, p * 1.4);
    const vx = anim.targetX;
    const vy = anim.targetY;
    const killerColor = anim.killer.color || "#ef4444";
    const victimColor = anim.victim.color || "#3b82f6";

    const facingAngle = Math.atan2(vy - anim.startY, vx - anim.startX);

    ctx.save();

    if (p < 0.28) {
      // PHASE 1: RAPID MARTIAL ARTS DASH & SPEED LINES
      ctx.strokeStyle = "rgba(255, 255, 255, 0.4)";
      ctx.lineWidth = 2;
      for (let i = -1; i <= 1; i++) {
        const perpX = -Math.sin(facingAngle) * i * 12;
        const perpY = Math.cos(facingAngle) * i * 12;
        ctx.beginPath();
        ctx.moveTo(anim.startX + perpX, anim.startY + perpY);
        ctx.lineTo(kx + perpX, ky + perpY);
        ctx.stroke();
      }

      // Killer running forward
      ctx.save();
      ctx.translate(kx, ky);
      ctx.rotate(facingAngle - Math.PI / 2);
      ctx.fillStyle = killerColor;
      ctx.beginPath();
      ctx.roundRect(-14, -20, 28, 40, 8);
      ctx.fill();
      ctx.restore();

      // Victim standing unaware
      ctx.save();
      ctx.translate(vx, vy);
      ctx.fillStyle = victimColor;
      ctx.beginPath();
      ctx.roundRect(-14, -20, 28, 40, 8);
      ctx.fill();
      ctx.restore();

    } else if (p < 0.65) {
      // PHASE 2: THE FLYING KARATE KICK & COMIC IMPACT STARBURST
      const kickProgress = (p - 0.28) / 0.37;
      const jumpHeight = Math.sin(kickProgress * Math.PI) * 22;

      // Killer in mid-air flying karate kick pose!
      ctx.save();
      ctx.translate(vx - Math.cos(facingAngle) * (18 * (1 - kickProgress)), vy - jumpHeight);
      ctx.rotate(facingAngle);

      // Torso angled
      ctx.fillStyle = killerColor;
      ctx.beginPath();
      ctx.roundRect(-16, -10, 32, 20, 6);
      ctx.fill();

      // Helmet visor
      ctx.fillStyle = "#38bdf8";
      ctx.beginPath();
      ctx.roundRect(4, -7, 12, 14, 4);
      ctx.fill();

      // Bent support leg
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.roundRect(-18, 4, 12, 8, 3);
      ctx.fill();

      // EXTENDED KARATE KICKING LEG!
      ctx.fillStyle = killerColor;
      ctx.beginPath();
      ctx.roundRect(10, -5, 24, 10, 4);
      ctx.fill();

      // Martial arts kicking foot / boot strike
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.roundRect(28, -6, 10, 12, 3);
      ctx.fill();
      ctx.restore();

      // COMIC IMPACT STARBURST: 💥 POW!
      ctx.save();
      ctx.translate(vx, vy - 10);
      const burstScale = 1 + Math.sin(kickProgress * Math.PI) * 0.4;
      ctx.scale(burstScale, burstScale);

      // Outer yellow/orange comic impact star
      ctx.fillStyle = "#facc15";
      ctx.strokeStyle = "#ef4444";
      ctx.lineWidth = 3;
      ctx.beginPath();
      const spikes = 12;
      for (let i = 0; i < spikes * 2; i++) {
        const rad = (Math.PI * 2 * i) / (spikes * 2);
        const dist = i % 2 === 0 ? 34 : 16;
        const sx = Math.cos(rad) * dist;
        const sy = Math.sin(rad) * dist;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner flash
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();

      // Comic action text: 💥 POW!
      ctx.font = "900 15px 'Impact', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#dc2626";
      ctx.shadowColor = "#ffffff";
      ctx.shadowBlur = 4;
      ctx.fillText("💥 POW!", 0, 0);
      ctx.shadowBlur = 0;
      ctx.restore();

      // Victim reacting to impact: tilted back violently
      ctx.save();
      ctx.translate(vx + Math.cos(facingAngle) * (kickProgress * 20), vy - jumpHeight * 0.3);
      ctx.rotate(facingAngle + (kickProgress * Math.PI) / 3);
      ctx.fillStyle = victimColor;
      ctx.beginPath();
      ctx.roundRect(-14, -20, 28, 40, 8);
      ctx.fill();
      ctx.restore();

    } else {
      // PHASE 3: KNOCKDOWN, COLLAPSE & DEAD BODY TRANSFORMATION
      const fallProgress = (p - 0.65) / 0.35;
      const knockDist = 20 + fallProgress * 15;
      const victimKnockX = vx + Math.cos(facingAngle) * knockDist;
      const victimKnockY = vy + Math.sin(facingAngle) * knockDist;

      // Killer landing in sweep martial arts stance
      ctx.save();
      ctx.translate(vx - Math.cos(facingAngle) * 8, vy);
      ctx.rotate(facingAngle);
      ctx.fillStyle = killerColor;
      ctx.beginPath();
      ctx.roundRect(-14, -12, 28, 24, 6);
      ctx.fill();
      // Visor
      ctx.fillStyle = "#38bdf8";
      ctx.beginPath();
      ctx.roundRect(2, -7, 10, 12, 3);
      ctx.fill();
      ctx.restore();

      // Victim collapsing to the floor into the classic Space Saboteurs dead body!
      ctx.save();
      ctx.translate(victimKnockX, victimKnockY);

      // Dead body shadow
      ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
      ctx.beginPath();
      ctx.ellipse(0, 4, 18, 9, 0, 0, Math.PI * 2);
      ctx.fill();

      // Blood pool
      ctx.fillStyle = "rgba(185, 28, 28, 0.75)";
      ctx.beginPath();
      ctx.ellipse(0, 5, 14 * fallProgress, 7 * fallProgress, 0, 0, Math.PI * 2);
      ctx.fill();

      // Lower astronaut suit half
      ctx.fillStyle = victimColor;
      ctx.beginPath();
      ctx.roundRect(-14, -2, 28, 16, [0, 0, 6, 6]);
      ctx.fill();

      // Central cartoon bone sticking up from body
      ctx.fillStyle = "#f8fafc";
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(-3, -15, 6, 14, 2);
      ctx.fill();
      ctx.stroke();

      // Bone head
      ctx.beginPath();
      ctx.arc(-3, -16, 3, 0, Math.PI * 2);
      ctx.arc(3, -16, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    }

    ctx.restore();

    if (p >= 1) {
      const callback = anim.onDone;
      this.activeKillAnimation = null;
      if (typeof callback === "function") {
        callback();
      }
    }
  }

  // ============================================================
  // OBSTACLES
  // ============================================================

  drawObstacles() {
    const obstacles = [
      {
        x: 790,
        y: 155,
        w: 115,
        h: 55,
        type: "table",
      },

      {
        x: 940,
        y: 155,
        w: 115,
        h: 55,
        type: "table",
      },

      {
        x: 790,
        y: 285,
        w: 115,
        h: 55,
        type: "table",
      },

      {
        x: 940,
        y: 285,
        w: 115,
        h: 55,
        type: "table",
      },

      {
        x: 155,
        y: 145,
        w: 110,
        h: 110,
        type: "reactor",
      },

      {
        x: 285,
        y: 170,
        w: 55,
        h: 75,
        type: "console",
      },

      {
        x: 100,
        y: 465,
        w: 65,
        h: 85,
        type: "panel",
      },

      {
        x: 250,
        y: 465,
        w: 65,
        h: 85,
        type: "panel",
      },

      {
        x: 125,
        y: 590,
        w: 150,
        h: 50,
        type: "generator",
      },

      {
        x: 540,
        y: 535,
        w: 85,
        h: 45,
        type: "scanner",
      },
    ];

    obstacles.forEach(
      (o) => {
        const ctx =
          this.ctx;

        ctx.save();

        // Shadow underneath object
        ctx.fillStyle =
          "rgba(0,0,0,0.20)";

        ctx.fillRect(
          o.x + 5,
          o.y + 6,
          o.w,
          o.h
        );

        ctx.restore();
      }
    );
  }

  // ============================================================
  // TASKS
  // ============================================================

  drawTasks(
    localTasks = []
  ) {
    if (
      !Array.isArray(
        localTasks
      ) ||
      localTasks.length === 0
    ) {
      return;
    }

    const ctx =
      this.ctx;

    const assignedIds =
      new Set(
        localTasks.map(
          (task) =>
            task.id
        )
      );

    const TASK_ICONS = {
      reactor_calibrate: "⚛",
      electrical_wires: "⚡",
      medbay_scan: "✚",
      security_cams: "👁",
      navigation_chart: "🧭",
      comms_array: "📡",
      storage_fuel: "⛽",
      admin_swipe: "💳",
    };

    TASKS
      .filter(
        (task) =>
          assignedIds.has(
            task.id
          )
      )
      .forEach(
        (task) => {
          const localTask =
            localTasks.find(
              (t) =>
                t.id ===
                task.id
            );

          const done =
            !!(
              localTask &&
              localTask.completed
            );

          const icon = TASK_ICONS[task.id] || "!";

          ctx.save();

          if (!done) {
            const pulse =
              1 +
              Math.sin(
                this.visualTime * 4
              ) *
                0.15;

            // Tech console base plate
            ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
            ctx.strokeStyle = "#00f0ff";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(task.x, task.y, 14, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            // Holographic rotating dashed ring
            ctx.save();
            ctx.translate(task.x, task.y);
            ctx.rotate(this.visualTime * 1.5);
            ctx.setLineDash([4, 4]);
            ctx.strokeStyle = "#facc15";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(0, 0, 18 * pulse, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();

            // Task inner core glow
            ctx.shadowColor = "#00f0ff";
            ctx.shadowBlur = 14;
            ctx.fillStyle = "#00f0ff";
            ctx.beginPath();
            ctx.arc(task.x, task.y, 10, 0, Math.PI * 2);
            ctx.fill();
            ctx.shadowBlur = 0;

            // Room Icon
            ctx.fillStyle = "#020617";
            ctx.font = "bold 11px Arial";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(icon, task.x, task.y);

            // Floating Label Pill
            ctx.font = "bold 10px 'Segoe UI', Arial";
            const labelText = `${task.label}`;
            const metrics = ctx.measureText(labelText);
            const pillW = metrics.width + 12;
            const pillH = 18;
            const pillX = task.x - pillW / 2;
            const pillY = task.y - 28;

            ctx.fillStyle = "rgba(3, 7, 18, 0.82)";
            ctx.strokeStyle = "rgba(0, 240, 255, 0.5)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.roundRect(pillX, pillY, pillW, pillH, 4);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = "#ffffff";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(labelText, task.x, pillY + pillH / 2);

          } else {
            // Completed console plate
            ctx.fillStyle = "rgba(16, 185, 129, 0.25)";
            ctx.strokeStyle = "#10b981";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(task.x, task.y, 12, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = "#10b981";
            ctx.beginPath();
            ctx.arc(task.x, task.y, 8, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = "#ffffff";
            ctx.font = "bold 10px Arial";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText("✓", task.x, task.y);
          }

          ctx.restore();
        }
      );
  }

  // ============================================================
  // BODIES
  // ============================================================

  isEntityVisible(entityX, entityY, net) {
    if (!net || !net.sabotage || !net.me) return true;
    const me = net.me;
    const myX = Number.isFinite(me.renderX) ? me.renderX : me.x;
    const myY = Number.isFinite(me.renderY) ? me.renderY : me.y;
    if (!Number.isFinite(myX) || !Number.isFinite(myY)) return true;

    // Electrical blackout affects BOTH crewmates and imposters
    if (net.sabotage.type === "electrical") {
      return Math.hypot(entityX - myX, entityY - myY) <= 95;
    }

    const roleStr = String(net.privateState?.role || me.role || net.role || "").toUpperCase();
    const isSaboteur = roleStr === "IMPOSTER" || roleStr === "SABOTEUR";
    if (isSaboteur) return true;

    if (net.sabotage.type === "doors") {
      const myRoom = roomAt(myX, myY);
      const targetRoom = roomAt(entityX, entityY);
      if (myRoom) {
        return targetRoom === myRoom;
      }
      return !targetRoom && Math.hypot(entityX - myX, entityY - myY) <= 155;
    }

    return true;
  }

  drawBodies(
    bodies = [],
    net = null
  ) {
    if (
      !Array.isArray(
        bodies
      )
    ) {
      return;
    }

    const ctx =
      this.ctx;

    bodies.forEach(
      (body) => {
        if (!body) return;

        const x =
          Number.isFinite(body.x)
            ? body.x
            : 0;

        const y =
          Number.isFinite(body.y)
            ? body.y
            : 0;

        if (net && !this.isEntityVisible(x, y, net)) {
          return;
        }

        ctx.save();

        ctx.translate(
          x,
          y
        );

        // Body glow
        ctx.shadowColor =
          "rgba(255,40,40,0.45)";

        ctx.shadowBlur = 12;

        ctx.fillStyle =
          "rgba(0,0,0,0.35)";

        ctx.beginPath();

        ctx.ellipse(
          2,
          5,
          23,
          13,
          0,
          0,
          Math.PI * 2
        );

        ctx.fill();

        ctx.shadowBlur = 0;

        ctx.fillStyle =
          "#b91c1c";

        ctx.beginPath();

        ctx.ellipse(
          0,
          0,
          20,
          12,
          0,
          0,
          Math.PI * 2
        );

        ctx.fill();

        ctx.strokeStyle =
          "#450a0a";

        ctx.lineWidth = 2;

        ctx.stroke();

        ctx.strokeStyle =
          "#f8fafc";

        ctx.lineWidth = 4;

        ctx.beginPath();

        ctx.moveTo(
          -5,
          -7
        );

        ctx.lineTo(
          7,
          7
        );

        ctx.moveTo(
          7,
          -7
        );

        ctx.lineTo(
          -5,
          7
        );

        ctx.stroke();

        ctx.fillStyle =
          "#f8fafc";

        ctx.font =
          "11px 'Segoe UI', Arial";

        ctx.textAlign =
          "left";

        ctx.textBaseline =
          "middle";

        ctx.fillText(
          `${body.victimName || "Unknown"}'s body`,
          25,
          -10
        );

        ctx.restore();
      }
    );
  }

  // ============================================================
  // PLAYERS
  // ============================================================

  drawPlayers(net) {
    if (!net) return;

    let players = [];

    if (
      net.players instanceof Map
    ) {
      players =
        Array.from(
          net.players.values()
        );
    } else if (
      Array.isArray(
        net.players
      )
    ) {
      players =
        net.players;
    } else if (
      net.players &&
      typeof net.players ===
        "object"
    ) {
      players =
        Object.values(
          net.players
        );
    }

    for (
      const player of players
    ) {
      if (!player) continue;

      if (
        player.connected ===
        false
      ) {
        continue;
      }

      if (player.inVent && player.id !== net.playerId) {
        continue;
      }

      if (player.id !== net.playerId) {
        const px = Number.isFinite(player.renderX) ? player.renderX : player.x;
        const py = Number.isFinite(player.renderY) ? player.renderY : player.y;
        if (!this.isEntityVisible(px, py, net)) {
          continue;
        }
      }

      if (
        player.alive ===
        false
      ) {
        this.drawGhost(
          player
        );

        continue;
      }

      this.drawPlayer(
        player,
        net
      );
    }
  }

  // ============================================================
  // PLAYER
  // ============================================================

  drawPlayer(
    player,
    net
  ) {
    const ctx =
      this.ctx;

    const x =
      Number.isFinite(
        player.renderX
      )
        ? player.renderX
        : player.x;

    const y =
      Number.isFinite(
        player.renderY
      )
        ? player.renderY
        : player.y;

    if (
      !Number.isFinite(x) ||
      !Number.isFinite(y)
    ) {
      return;
    }

    // Suppress drawing victim while Karate Kick animation is active
    if (this.activeKillAnimation && this.activeKillAnimation.victim?.id === player.id) {
      return;
    }

    const isLocal =
      player.id ===
      net.playerId;

    const myRoleStr = String(net.privateState?.role || net.me?.role || net.role || "").toUpperCase();
    const myIsSaboteur = myRoleStr === "IMPOSTER" || myRoleStr === "SABOTEUR";

    // Electrical blackout: for EVERYONE (including Imposter), only display the name of very near players
    if (net.sabotage?.type === "electrical" && !isLocal) {
      ctx.save();
      ctx.font = "bold 12px sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#f8fafc";
      ctx.shadowColor = "rgba(0,0,0,0.9)";
      ctx.shadowBlur = 4;
      ctx.fillText(player.name || "Crew", x, y - 24);
      ctx.restore();
      return;
    }

    const isZeroG = !!(net.sabotage && net.sabotage.type === "gravity");
    let floatY = 0;
    let floatRoll = 0;
    if (isZeroG) {
      floatY = Math.sin(this.visualTime * 4.5 + x * 0.05) * 11;
      floatRoll = this.visualTime * 2.4 + (x + y) * 0.01;
    }

    ctx.save();
    if (player.inVent && isLocal) {
      ctx.globalAlpha = 0.45;
    }

    ctx.translate(
      x,
      y + floatY
    );

    if (isZeroG) {
      ctx.rotate(floatRoll);
    }

    // Player shadow: on the floor (counteracts float offset to stay planted on floor)
    ctx.fillStyle =
      isZeroG ? "rgba(0,0,0,0.18)" : "rgba(0,0,0,0.40)";

    ctx.beginPath();

    ctx.ellipse(
      0,
      10 - floatY,
      isZeroG ? 12 : 18,
      isZeroG ? 4 : 7,
      0,
      0,
      Math.PI * 2
    );

    ctx.fill();

    // Local player glow
    if (isLocal) {
      ctx.shadowColor =
        "rgba(130,220,255,0.85)";

      ctx.shadowBlur = 18;
    }

    // Comms Jammer check: scrambles identity & color for other players
    const isJammed = net.sabotage && net.sabotage.type === "comms_jammer" && !isLocal;
    const bodyColor = isJammed ? "rgba(100, 116, 139, 0.88)" : (player.color || "#38bdf8");

    // Body
    ctx.fillStyle =
      bodyColor;

    ctx.beginPath();

    ctx.roundRect(
      -15,
      -16,
      30,
      34,
      9
    );

    ctx.fill();

    ctx.shadowBlur = 0;

    ctx.strokeStyle =
      "#0b1220";

    ctx.lineWidth = 3;

    ctx.stroke();

    // Backpack
    ctx.fillStyle =
      bodyColor;

    ctx.fillRect(
      -21,
      -8,
      7,
      17
    );

    // Visor
    const visor =
      ctx.createLinearGradient(
        -7,
        -12,
        9,
        0
      );

    visor.addColorStop(
      0,
      "#e9fbff"
    );

    visor.addColorStop(
      0.45,
      "#8ed8ef"
    );

    visor.addColorStop(
      1,
      "#286783"
    );

    ctx.fillStyle =
      visor;

    ctx.beginPath();

    ctx.roundRect(
      -7,
      -11,
      17,
      10,
      5
    );

    ctx.fill();

    ctx.strokeStyle =
      "#17384b";

    ctx.lineWidth = 1.5;

    ctx.stroke();

    // Visor reflection
    ctx.fillStyle =
      "rgba(255,255,255,0.58)";

    ctx.beginPath();

    ctx.ellipse(
      4,
      -7,
      3,
      1.5,
      -0.3,
      0,
      Math.PI * 2
    );

    ctx.fill();

    // ==========================================================
    // HELMET TACTICAL TORCH / HEADLAMP
    // ==========================================================
    ctx.save();
    const facingAngle = player.facingAngle !== undefined ? player.facingAngle : Math.PI / 2;
    const isFacingLeft = Math.cos(facingAngle) < -0.3;
    const isFacingRight = Math.cos(facingAngle) > 0.3;
    const headlampOffsetX = isFacingLeft ? -5 : (isFacingRight ? 5 : 0);

    // Tactical mounting bracket on top of helmet
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(headlampOffsetX - 6, -19, 12, 4);

    // Headlamp metallic casing
    ctx.fillStyle = "#334155";
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(headlampOffsetX - 5, -23, 10, 5, 2);
    ctx.fill();
    ctx.stroke();

    // High-power LED lens & reflector
    const torchActive = player.alive !== false;
    ctx.fillStyle = torchActive ? "#e0f2fe" : "#64748b";
    ctx.beginPath();
    ctx.arc(headlampOffsetX, -21, 2.5, 0, Math.PI * 2);
    ctx.fill();

    if (torchActive) {
      // Hotspot LED center
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(headlampOffsetX, -21, 1.2, 0, Math.PI * 2);
      ctx.fill();

      // Optical flare emission
      ctx.shadowColor = isLocal ? "rgba(0, 240, 255, 0.95)" : "rgba(224, 242, 254, 0.8)";
      ctx.shadowBlur = 10;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.restore();

    // ==========================================================
    // COSMETIC UNLOCKABLE HATS
    // ==========================================================
    const hat = player.hat;
    if (hat && hat !== "none") {
      ctx.save();
      if (hat === "antenna") {
        ctx.strokeStyle = "#94a3b8";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -20);
        ctx.lineTo(0, -32);
        ctx.stroke();

        const pingGlow = 0.6 + Math.sin(this.visualTime * 6) * 0.4;
        ctx.fillStyle = `rgba(239, 68, 68, ${pingGlow})`;
        ctx.shadowColor = "#ef4444";
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(0, -34, 3, 0, Math.PI * 2);
        ctx.fill();
      } else if (hat === "chef") {
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(-9, -28, 18, 9, 2);
        ctx.arc(-5, -30, 5, 0, Math.PI * 2);
        ctx.arc(0, -33, 6, 0, Math.PI * 2);
        ctx.arc(5, -30, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (hat === "catears") {
        ctx.fillStyle = "#ec4899";
        ctx.strokeStyle = "#be185d";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-11, -21);
        ctx.lineTo(-7, -32);
        ctx.lineTo(-3, -21);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(3, -21);
        ctx.lineTo(7, -32);
        ctx.lineTo(11, -21);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (hat === "horns") {
        ctx.fillStyle = "#dc2626";
        ctx.beginPath();
        ctx.moveTo(-9, -20);
        ctx.quadraticCurveTo(-15, -30, -10, -34);
        ctx.quadraticCurveTo(-5, -28, -5, -20);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(9, -20);
        ctx.quadraticCurveTo(15, -30, 10, -34);
        ctx.quadraticCurveTo(5, -28, 5, -20);
        ctx.fill();
      } else if (hat === "headband") {
        // Karate / Martial arts headband
        ctx.fillStyle = "#dc2626";
        ctx.beginPath();
        ctx.roundRect(-14, -22, 28, 5, 2);
        ctx.fill();
        const wave = Math.sin(this.visualTime * 6) * 4;
        ctx.strokeStyle = "#dc2626";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(13, -20);
        ctx.quadraticCurveTo(20, -22 + wave, 26, -18 + wave * 1.5);
        ctx.moveTo(13, -19);
        ctx.quadraticCurveTo(19, -17 + wave, 24, -13 + wave * 1.5);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Feet
    ctx.fillStyle =
      "#18232d";

    ctx.beginPath();

    ctx.roundRect(
      -11,
      13,
      8,
      7,
      3
    );

    ctx.roundRect(
      3,
      13,
      8,
      7,
      3
    );

    ctx.fill();

    // Name
    ctx.fillStyle = isJammed ? "#f97316" : "#ffffff";

    ctx.font =
      "bold 12px 'Segoe UI', Arial";

    ctx.textAlign =
      "center";

    ctx.textBaseline =
      "alphabetic";

    ctx.fillText(
      isJammed ? "??? [JAMMED]" : (player.name || "Player"),
      0,
      -25
    );

    // Local player selection ring
    if (isLocal) {
      const pulse =
        1 +
        Math.sin(
          this.visualTime * 3
        ) *
          0.06;

      ctx.strokeStyle =
        "rgba(255,255,255,0.85)";

      ctx.lineWidth = 2;

      ctx.beginPath();

      ctx.arc(
        0,
        0,
        23 * pulse,
        0,
        Math.PI * 2
      );

      ctx.stroke();
    }

    ctx.restore();
  }

  // ============================================================
  // GHOST
  // ============================================================

  drawGhost(
    player
  ) {
    const ctx =
      this.ctx;

    const x =
      Number.isFinite(
        player.renderX
      )
        ? player.renderX
        : player.x;

    const y =
      Number.isFinite(
        player.renderY
      )
        ? player.renderY
        : player.y;

    if (
      !Number.isFinite(x) ||
      !Number.isFinite(y)
    ) {
      return;
    }

    ctx.save();

    ctx.translate(
      x,
      y
    );

    ctx.globalAlpha =
      0.42;

    ctx.shadowColor =
      "rgba(180,230,255,0.5)";

    ctx.shadowBlur = 12;

    ctx.fillStyle =
      player.color ||
      "#94a3b8";

    ctx.beginPath();

    ctx.arc(
      0,
      0,
      PLAYER_RADIUS,
      0,
      Math.PI * 2
    );

    ctx.fill();

    ctx.shadowBlur = 0;

    ctx.globalAlpha = 1;

    ctx.fillStyle =
      "#ffffff";

    ctx.font =
      "11px 'Segoe UI', Arial";

    ctx.textAlign =
      "center";

    ctx.fillText(
      `${player.name || "Player"} (ghost)`,
      0,
      -24
    );

    ctx.restore();
  }

  // ============================================================
  // STATION DETAILS
  // ============================================================

  drawStationDetails() {
    const ctx =
      this.ctx;

    const lights = [
      [500, 220],
      [650, 220],
      [1250, 220],
      [1400, 220],
      [1550, 220],
      [500, 540],
      [750, 540],
      [1100, 550],
      [1450, 550],
      [1550, 550],
    ];

    ctx.save();

    lights.forEach(
      ([x, y], index) => {
        const pulse =
          0.45 +
          Math.sin(
            this.visualTime * 2 +
              index * 0.8
          ) *
            0.12;

        ctx.fillStyle =
          `rgba(100,190,255,${pulse})`;

        ctx.fillRect(
          x,
          y,
          18,
          3
        );
      }
    );

    // Hull floor strips
    ctx.strokeStyle =
      "rgba(100,150,190,0.25)";

    ctx.lineWidth = 2;

    for (
      let x = 60;
      x <
      WORLD.width - 60;
      x += 100
    ) {
      ctx.beginPath();

      ctx.moveTo(
        x,
        WORLD.height - 48
      );

      ctx.lineTo(
        x + 45,
        WORLD.height - 48
      );

      ctx.stroke();
    }

    ctx.restore();
  }

  // ============================================================
  // FLASHLIGHT / TORCH VISION
  // ============================================================

  drawFlashlight(net) {
    const me = net?.me;
    if (!me) return;

    const x = Number.isFinite(me.renderX) ? me.renderX : me.x;
    const y = Number.isFinite(me.renderY) ? me.renderY : me.y;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;

    const playerPos = this.worldToScreen(x, y);
    const ctx = this.ctx;
    const facingAngle = me.facingAngle !== undefined ? me.facingAngle : Math.PI / 2;
    const headX = playerPos.x;
    const headY = playerPos.y - 12;

    // GHOST / SPECTATOR VISION: Soft ethereal fog, full map visibility
    if (me.alive === false) {
      ctx.save();
      ctx.fillStyle = "rgba(6, 18, 36, 0.22)";
      ctx.fillRect(0, 0, this.viewW, this.viewH);
      ctx.restore();
      return;
    }

    // ==========================================================
    // 1. DIRECTIONAL HEADLAMP SPOTLIGHT BEAM (Screen blend mode)
    // ==========================================================
    ctx.save();
    ctx.globalCompositeOperation = "screen";

    const isElectricalSabotaged = !!(net.sabotage && net.sabotage.type === "electrical");
    const isDoorsSabotaged = !!(net.sabotage && net.sabotage.type === "doors");
    const roleStr = String(net.privateState?.role || me.role || net.role || "").toUpperCase();
    const isSaboteur = roleStr === "IMPOSTER" || roleStr === "SABOTEUR";
    const isBlind = isElectricalSabotaged || (isDoorsSabotaged && !isSaboteur);

    const flicker = isBlind ? Math.sin(this.visualTime * 20) * 12 : 0;
    const torchDist = isBlind ? Math.max(70, 115 + flicker) : 520;
    const haloRadius = isBlind ? 55 : 160;
    const clearRadius = isBlind ? 55 : 180;
    const darkRadius = isBlind ? 145 : 540;

    const halfSpread = isBlind ? 0.55 : 0.72; // narrower cone during power blackout
    const startAngle = facingAngle - halfSpread;
    const endAngle = facingAngle + halfSpread;

    // Atmospheric volumetric beam from player's helmet torch (supports custom colors)
    const beamGrad = ctx.createRadialGradient(headX, headY, 6, headX, headY, torchDist);
    if (isBlind) {
      beamGrad.addColorStop(0, "rgba(255, 120, 120, 0.85)");
      beamGrad.addColorStop(0.35, "rgba(239, 68, 68, 0.40)");
      beamGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
    } else if (me.torchColor === "red") {
      beamGrad.addColorStop(0, "rgba(255, 130, 130, 0.80)");
      beamGrad.addColorStop(0.20, "rgba(248, 113, 113, 0.50)");
      beamGrad.addColorStop(0.55, "rgba(220, 38, 38, 0.25)");
      beamGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
    } else if (me.torchColor === "green") {
      beamGrad.addColorStop(0, "rgba(167, 243, 208, 0.80)");
      beamGrad.addColorStop(0.20, "rgba(52, 211, 153, 0.50)");
      beamGrad.addColorStop(0.55, "rgba(16, 185, 129, 0.25)");
      beamGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
    } else if (me.torchColor === "gold") {
      beamGrad.addColorStop(0, "rgba(254, 240, 138, 0.80)");
      beamGrad.addColorStop(0.20, "rgba(251, 191, 36, 0.50)");
      beamGrad.addColorStop(0.55, "rgba(217, 119, 6, 0.25)");
      beamGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
    } else {
      beamGrad.addColorStop(0, "rgba(235, 250, 255, 0.70)");
      beamGrad.addColorStop(0.20, "rgba(180, 235, 255, 0.45)");
      beamGrad.addColorStop(0.55, "rgba(80, 190, 255, 0.20)");
      beamGrad.addColorStop(0.85, "rgba(30, 140, 240, 0.06)");
      beamGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
    }

    // During Electrical blackout, head lamps stop working for EVERYONE (including Imposter)
    if (!isElectricalSabotaged) {
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(headX, headY);
      ctx.arc(headX, headY, torchDist, startAngle, endAngle);
      ctx.closePath();
      ctx.fill();

      // Clear immediate halo around player
      const halo = ctx.createRadialGradient(playerPos.x, playerPos.y, 0, playerPos.x, playerPos.y, haloRadius);
      halo.addColorStop(0, isBlind ? "rgba(255, 100, 100, 0.45)" : "rgba(220, 245, 255, 0.35)");
      halo.addColorStop(0.5, isBlind ? "rgba(239, 68, 68, 0.20)" : "rgba(120, 210, 255, 0.15)");
      halo.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(playerPos.x, playerPos.y, haloRadius, 0, Math.PI * 2);
      ctx.fill();

      // Headlamp hot lens flare
      const flareGrad = ctx.createRadialGradient(headX, headY, 1, headX, headY, 24);
      flareGrad.addColorStop(0, "rgba(255, 255, 255, 0.95)");
      flareGrad.addColorStop(0.4, "rgba(0, 240, 255, 0.55)");
      flareGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = flareGrad;
      ctx.beginPath();
      ctx.arc(headX, headY, 24, 0, Math.PI * 2);
      ctx.fill();
    }

    // Also render other players' flashlights in screen mode (hidden during blackout/doors/vented)
    if (!isBlind) {
      const playersList = net.players instanceof Map ? Array.from(net.players.values()) : (Array.isArray(net.players) ? net.players : []);
      playersList.forEach((p) => {
        if (p.id === net.playerId || p.alive === false || p.inVent) return;
        const px = Number.isFinite(p.renderX) ? p.renderX : p.x;
        const py = Number.isFinite(p.renderY) ? p.renderY : p.y;
        if (!Number.isFinite(px) || !Number.isFinite(py)) return;
        const pScreen = this.worldToScreen(px, py);
        if (pScreen.x < -200 || pScreen.x > this.viewW + 200 || pScreen.y < -200 || pScreen.y > this.viewH + 200) return;

        const pFacing = p.facingAngle !== undefined ? p.facingAngle : Math.PI / 2;
        const pBeam = ctx.createRadialGradient(pScreen.x, pScreen.y - 10, 5, pScreen.x, pScreen.y - 10, 340);
        pBeam.addColorStop(0, "rgba(220, 245, 255, 0.40)");
        pBeam.addColorStop(0.4, "rgba(100, 200, 255, 0.18)");
        pBeam.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = pBeam;
        ctx.beginPath();
        ctx.moveTo(pScreen.x, pScreen.y - 10);
        ctx.arc(pScreen.x, pScreen.y - 10, 340, pFacing - 0.60, pFacing + 0.60);
        ctx.closePath();
        ctx.fill();
      });
    }

    ctx.restore();

    // ==========================================================
    // 2. AMONG US FOG-OF-WAR DARKNESS (Smooth vignette centered on player)
    // ==========================================================
    ctx.save();
    if (isDoorsSabotaged && !isSaboteur) {
      // Doors sabotage: turn off lights everywhere and isolate vision strictly to the current room
      const myX = Number.isFinite(me.renderX) ? me.renderX : me.x;
      const myY = Number.isFinite(me.renderY) ? me.renderY : me.y;
      const myRoomKey = roomAt(myX, myY);
      const myRoom = myRoomKey ? ROOMS[myRoomKey] : null;

      ctx.beginPath();
      ctx.rect(0, 0, this.viewW, this.viewH);
      if (myRoom) {
        const tl = this.worldToScreen(myRoom.x, myRoom.y);
        const br = this.worldToScreen(myRoom.x + myRoom.w, myRoom.y + myRoom.h);
        ctx.rect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
      } else {
        ctx.arc(playerPos.x, playerPos.y, 130, 0, Math.PI * 2);
      }
      ctx.fillStyle = "rgba(2, 5, 14, 0.97)";
      ctx.fill("evenodd");
    } else if (isElectricalSabotaged) {
      // Electrical sabotage: pitch black screen with only tiny personal visibility
      const darkness = ctx.createRadialGradient(
        playerPos.x, playerPos.y, 18,
        playerPos.x, playerPos.y, 82
      );
      darkness.addColorStop(0, "rgba(0, 0, 0, 0.15)");
      darkness.addColorStop(0.55, "rgba(0, 0, 0, 0.92)");
      darkness.addColorStop(1, "rgba(0, 0, 0, 0.99)");
      ctx.fillStyle = darkness;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    } else {
      const darkness = ctx.createRadialGradient(
        playerPos.x, playerPos.y, clearRadius,
        playerPos.x, playerPos.y, darkRadius
      );
      darkness.addColorStop(0, "rgba(0, 0, 0, 0)");
      darkness.addColorStop(0.35, isBlind ? "rgba(2, 6, 14, 0.55)" : "rgba(2, 6, 14, 0.20)");
      darkness.addColorStop(0.65, isBlind ? "rgba(2, 6, 14, 0.88)" : "rgba(2, 6, 14, 0.60)");
      darkness.addColorStop(0.85, isBlind ? "rgba(2, 6, 14, 0.96)" : "rgba(2, 6, 14, 0.85)");
      darkness.addColorStop(1, isBlind ? "rgba(2, 6, 14, 0.98)" : "rgba(2, 6, 14, 0.95)");

      ctx.fillStyle = darkness;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    }
    ctx.restore();
  }

  // ============================================================
  // VIGNETTE
  // ============================================================

  drawVignette() {
    const ctx =
      this.ctx;

    const gradient =
      ctx.createRadialGradient(
        this.viewW / 2,
        this.viewH / 2,

        Math.min(
          this.viewW,
          this.viewH
        ) * 0.25,

        this.viewW / 2,
        this.viewH / 2,

        Math.max(
          this.viewW,
          this.viewH
        ) * 0.75
      );

    gradient.addColorStop(
      0,
      "rgba(0,0,0,0)"
    );

    gradient.addColorStop(
      0.65,
      "rgba(0,0,0,0.06)"
    );

    gradient.addColorStop(
      0.85,
      "rgba(0,0,0,0.20)"
    );

    gradient.addColorStop(
      1,
      "rgba(0,0,0,0.48)"
    );

    ctx.fillStyle =
      gradient;

    ctx.fillRect(
      0,
      0,
      this.viewW,
      this.viewH
    );
  }

  // ============================================================
  // SABOTAGE OVERLAY
  // ============================================================

  drawSabotageOverlay(
    sabotage
  ) {
    if (!sabotage) {
      return;
    }

    const ctx =
      this.ctx;

    // ----------------------------------------------------------
    // Electrical sabotage
    // ----------------------------------------------------------

    if (
      sabotage.type ===
      "electrical"
    ) {
      ctx.save();

      const pulse =
        0.04 +
        Math.sin(
          this.visualTime * 5
        ) *
          0.025;

      ctx.fillStyle =
        `rgba(20,0,0,${Math.max(
          0.015,
          pulse
        )})`;

      ctx.fillRect(
        0,
        0,
        this.viewW,
        this.viewH
      );

      ctx.strokeStyle =
        "rgba(239,68,68,0.35)";

      ctx.lineWidth = 3;

      ctx.strokeRect(
        2,
        2,
        this.viewW - 4,
        this.viewH - 4
      );

      ctx.restore();
    }

    // ----------------------------------------------------------
    // Doors sabotage
    // ----------------------------------------------------------

    if (
      sabotage.type ===
      "doors"
    ) {
      ctx.save();

      ctx.strokeStyle =
        "rgba(239,68,68,0.16)";

      ctx.lineWidth = 2;

      ctx.strokeRect(
        5,
        5,
        this.viewW - 10,
        this.viewH - 10
      );

      ctx.restore();
    }

    // ----------------------------------------------------------
    // Oxygen & Reactor Emergency Lights Glow + Direction Arrow
    // ----------------------------------------------------------
    if (sabotage.type === "oxygen" || sabotage.type === "reactor") {
      ctx.save();
      const pulse = (Math.sin(this.visualTime * 7) + 1) / 2;
      // Red emergency alarm glow visible to ALL players (including Imposter)
      ctx.fillStyle = `rgba(220, 38, 38, ${0.06 + pulse * 0.14})`;
      ctx.fillRect(0, 0, this.viewW, this.viewH);

      ctx.strokeStyle = `rgba(239, 68, 68, ${0.35 + pulse * 0.55})`;
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, this.viewW - 6, this.viewH - 6);

      // Direction arrow pointing toward Oxygen (1760, 560) or Reactor (180, 200)
      const me = window._netStateRef?.me;
      if (me) {
        const isO2 = sabotage.type === "oxygen";
        const tx = isO2 ? 1760 : 180;
        const ty = isO2 ? 560 : 200;
        const mx = Number.isFinite(me.renderX) ? me.renderX : me.x;
        const my = Number.isFinite(me.renderY) ? me.renderY : me.y;
        const dx = tx - mx;
        const dy = ty - my;
        const dist = Math.hypot(dx, dy);
        if (dist > 70) {
          const angle = Math.atan2(dy, dx);
          const cx = this.viewW / 2 + Math.cos(angle) * 95;
          const cy = this.viewH / 2 + Math.sin(angle) * 95;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(angle);
          ctx.fillStyle = `rgba(239, 68, 68, ${0.75 + pulse * 0.25})`;
          ctx.strokeStyle = "#fef08a";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(18, 0);
          ctx.lineTo(-10, -11);
          ctx.lineTo(-5, 0);
          ctx.lineTo(-10, 11);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();

          ctx.font = "bold 11px sans-serif";
          ctx.textAlign = "center";
          ctx.fillStyle = "#fef08a";
          ctx.fillText(isO2 ? "OXYGEN" : "REACTOR", cx, cy + 24);
        }
      }
      ctx.restore();
    }

    // ----------------------------------------------------------
    // Zero-G Gravity Sabotage
    // ----------------------------------------------------------
    if (sabotage.type === "gravity") {
      ctx.save();
      const pulse = 0.08 + Math.sin(this.visualTime * 4) * 0.04;
      ctx.fillStyle = `rgba(147, 51, 234, ${pulse})`;
      ctx.fillRect(0, 0, this.viewW, this.viewH);

      ctx.strokeStyle = "rgba(168, 85, 247, 0.6)";
      ctx.lineWidth = 3;
      ctx.strokeRect(2, 2, this.viewW - 4, this.viewH - 4);

      ctx.fillStyle = "rgba(192, 132, 252, 0.6)";
      for (let i = 0; i < 8; i++) {
        const px = (i * 173 + this.visualTime * 25) % this.viewW;
        const py = (i * 127 + Math.sin(this.visualTime + i) * 50) % this.viewH;
        ctx.beginPath();
        ctx.arc(px, py, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // ----------------------------------------------------------
    // Comms Jammer Holographic Interference
    // ----------------------------------------------------------
    if (sabotage.type === "comms_jammer") {
      ctx.save();
      const pulse = 0.08 + Math.sin(this.visualTime * 5) * 0.03;
      ctx.fillStyle = `rgba(234, 88, 12, ${pulse})`;
      ctx.fillRect(0, 0, this.viewW, this.viewH);

      ctx.strokeStyle = "rgba(249, 115, 22, 0.65)";
      ctx.lineWidth = 3;
      ctx.strokeRect(2, 2, this.viewW - 4, this.viewH - 4);

      ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
      for (let y = 0; y < this.viewH; y += 6) {
        if ((y + Math.floor(this.visualTime * 35)) % 12 === 0) {
          ctx.fillRect(0, y, this.viewW, 2);
        }
      }
      ctx.restore();
    }
  }

  // ============================================================
  // INTERACTION
  // ============================================================

  nearestInteractable(
    worldX,
    worldY,
    localTasks,
    bodies,
    range
  ) {
    let nearest =
      null;

    const interactionRange =
      Number.isFinite(range)
        ? Math.max(
            range,
            DEFAULT_INTERACTION_RANGE
          )
        : DEFAULT_INTERACTION_RANGE;

    let nearestDistance =
      interactionRange;

    const tasks =
      Array.isArray(
        localTasks
      )
        ? localTasks
        : [];

    const assignedIds =
      new Set(
        tasks.map(
          (task) =>
            task.id
        )
      );

    // ----------------------------------------------------------
    // TASK INTERACTION
    // ----------------------------------------------------------

    TASKS
      .filter(
        (task) =>
          assignedIds.has(
            task.id
          )
      )
      .forEach(
        (task) => {
          const localTask =
            tasks.find(
              (t) =>
                t.id ===
                task.id
            );

          /*
           * Never show completed tasks.
           */
          if (
            localTask &&
            localTask.completed
          ) {
            return;
          }

          if (
            !Number.isFinite(
              task.x
            ) ||
            !Number.isFinite(
              task.y
            )
          ) {
            return;
          }

          const distance =
            Math.hypot(
              task.x -
                worldX,

              task.y -
                worldY
            );

          /*
           * Task markers represent the interaction
           * area around the actual equipment.
           *
           * The server performs the final validation.
           */
          if (
            distance <=
            nearestDistance
          ) {
            nearestDistance =
              distance;

            nearest = {
              type: "task",
              task,
              distance,
            };
          }
        }
      );

    // ----------------------------------------------------------
    // BODY REPORT INTERACTION
    // ----------------------------------------------------------

    if (
      Array.isArray(
        bodies
      )
    ) {
      bodies.forEach(
        (body) => {
          if (!body) return;

          if (
            !Number.isFinite(
              body.x
            ) ||
            !Number.isFinite(
              body.y
            )
          ) {
            return;
          }

          const distance =
            Math.hypot(
              body.x -
                worldX,

              body.y -
                worldY
            );

          if (
            distance <=
            nearestDistance
          ) {
            nearestDistance =
              distance;

            nearest = {
              type: "body",
              body,
              distance,
            };
          }
        }
      );
    }

    return nearest;
  }
}

export {
  ROOMS,
  roomAt,
};