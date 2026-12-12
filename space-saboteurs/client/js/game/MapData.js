// ============================================================
// SPACE SABOTEURS - REALISTIC MAP DATA
// Client-side rendering data.
// Server MapData.js must use the same room/corridor geometry.
// ============================================================

export const WORLD = {
  width: 2000,
  height: 800,
};

// ------------------------------------------------------------
// ROOMS
// ------------------------------------------------------------

export const ROOMS = {
  cafeteria: {
    x: 700,
    y: 80,
    w: 500,
    h: 320,
    label: "Cafeteria",
    theme: "cafeteria",
  },

  reactor: {
    x: 60,
    y: 80,
    w: 320,
    h: 260,
    label: "Reactor",
    theme: "reactor",
  },

  electrical: {
    x: 60,
    y: 420,
    w: 300,
    h: 260,
    label: "Electrical",
    theme: "electrical",
  },

  medbay: {
    x: 460,
    y: 460,
    w: 260,
    h: 220,
    label: "Medbay",
    theme: "medical",
  },

  security: {
    x: 820,
    y: 460,
    w: 240,
    h: 200,
    label: "Security",
    theme: "security",
  },

  navigation: {
    x: 1620,
    y: 120,
    w: 300,
    h: 260,
    label: "Navigation",
    theme: "navigation",
  },

  oxygen: {
    x: 1620,
    y: 460,
    w: 300,
    h: 240,
    label: "Oxygen",
    theme: "oxygen",
  },

  storage: {
    x: 1180,
    y: 460,
    w: 320,
    h: 260,
    label: "Storage",
    theme: "storage",
  },

  admin: {
    x: 1180,
    y: 80,
    w: 300,
    h: 260,
    label: "Command",
    theme: "admin",
  },
};

// ------------------------------------------------------------
// CORRIDORS
// ------------------------------------------------------------

export const CORRIDORS = [
  {
    id: "corridor_reactor_cafeteria",
    x: 380,
    y: 180,
    w: 320,
    h: 100,
    type: "horizontal",
  },

  {
    id: "corridor_reactor_electrical",
    x: 360,
    y: 340,
    w: 60,
    h: 180,
    type: "vertical",
  },

  {
    id: "corridor_electrical_medbay",
    x: 360,
    y: 480,
    w: 100,
    h: 100,
    type: "horizontal",
  },

  {
    id: "corridor_medbay_security",
    x: 720,
    y: 480,
    w: 100,
    h: 100,
    type: "horizontal",
  },

  {
    id: "corridor_cafeteria_admin",
    x: 900,
    y: 200,
    w: 280,
    h: 80,
    type: "horizontal",
  },

  {
    id: "corridor_admin_navigation",
    x: 1480,
    y: 160,
    w: 140,
    h: 100,
    type: "horizontal",
  },

  {
    id: "corridor_security_storage",
    x: 1060,
    y: 500,
    w: 120,
    h: 100,
    type: "horizontal",
  },

  {
    id: "corridor_storage_comms",
    x: 1500,
    y: 500,
    w: 120,
    h: 100,
    type: "horizontal",
  },

  {
    id: "corridor_admin_storage",
    x: 1320,
    y: 340,
    w: 60,
    h: 140,
    type: "vertical",
  },
];

// ------------------------------------------------------------
// DOORS
// ------------------------------------------------------------

export const DOORS = [
  {
    id: "door_reactor_cafeteria",
    x: 690,
    y: 210,
    w: 30,
    h: 70,
    orientation: "vertical",
    rooms: ["reactor", "cafeteria"],
  },

  {
    id: "door_reactor_electrical",
    x: 350,
    y: 335,
    w: 30,
    h: 45,
    orientation: "horizontal",
    rooms: ["reactor", "electrical"],
  },

  {
    id: "door_electrical_medbay",
    x: 440,
    y: 500,
    w: 40,
    h: 30,
    orientation: "horizontal",
    rooms: ["electrical", "medbay"],
  },

  {
    id: "door_medbay_security",
    x: 710,
    y: 500,
    w: 40,
    h: 30,
    orientation: "horizontal",
    rooms: ["medbay", "security"],
  },

  {
    id: "door_cafeteria_admin",
    x: 1165,
    y: 190,
    w: 35,
    h: 70,
    orientation: "vertical",
    rooms: ["cafeteria", "admin"],
  },

  {
    id: "door_admin_navigation",
    x: 1470,
    y: 175,
    w: 35,
    h: 70,
    orientation: "vertical",
    rooms: ["admin", "navigation"],
  },

  {
    id: "door_security_storage",
    x: 1050,
    y: 510,
    w: 35,
    h: 70,
    orientation: "vertical",
    rooms: ["security", "storage"],
  },

  {
    id: "door_storage_comms",
    x: 1490,
    y: 510,
    w: 35,
    h: 70,
    orientation: "vertical",
    rooms: ["storage", "oxygen"],
  },

  {
    id: "door_admin_storage",
    x: 1310,
    y: 330,
    w: 40,
    h: 35,
    orientation: "horizontal",
    rooms: ["admin", "storage"],
  },
];

// ------------------------------------------------------------
// WALL SEGMENTS
// Used only for realistic client rendering.
// Gameplay collision remains controlled by server geometry.
// ------------------------------------------------------------

export const WALLS = [
  // Reactor
  { x: 60, y: 80, w: 320, h: 14 },
  { x: 60, y: 326, w: 290, h: 14 },
  { x: 60, y: 80, w: 14, h: 260 },
  { x: 366, y: 80, w: 14, h: 100 },
  { x: 366, y: 280, w: 14, h: 60 },

  // Electrical
  { x: 60, y: 420, w: 300, h: 14 },
  { x: 60, y: 666, w: 300, h: 14 },
  { x: 60, y: 420, w: 14, h: 260 },
  { x: 346, y: 420, w: 14, h: 60 },
  { x: 346, y: 580, w: 14, h: 100 },

  // Medbay
  { x: 460, y: 460, w: 260, h: 14 },
  { x: 460, y: 666, w: 260, h: 14 },
  { x: 460, y: 460, w: 14, h: 20 },
  { x: 460, y: 560, w: 14, h: 120 },
  { x: 706, y: 460, w: 14, h: 20 },
  { x: 706, y: 560, w: 14, h: 120 },

  // Security
  { x: 820, y: 460, w: 240, h: 14 },
  { x: 820, y: 646, w: 240, h: 14 },
  { x: 820, y: 460, w: 14, h: 200 },
  { x: 1046, y: 460, w: 14, h: 200 },

  // Cafeteria
  { x: 700, y: 80, w: 500, h: 14 },
  { x: 700, y: 386, w: 500, h: 14 },
  { x: 700, y: 80, w: 14, h: 100 },
  { x: 700, y: 280, w: 14, h: 120 },
  { x: 1186, y: 80, w: 14, h: 100 },
  { x: 1186, y: 280, w: 14, h: 120 },

  // Admin
  { x: 1180, y: 80, w: 300, h: 14 },
  { x: 1180, y: 326, w: 130, h: 14 },
  { x: 1350, y: 326, w: 130, h: 14 },
  { x: 1180, y: 80, w: 14, h: 260 },
  { x: 1466, y: 80, w: 14, h: 80 },
  { x: 1466, y: 260, w: 14, h: 80 },

  // Navigation
  { x: 1620, y: 120, w: 300, h: 14 },
  { x: 1620, y: 366, w: 300, h: 14 },
  { x: 1620, y: 120, w: 14, h: 260 },
  { x: 1906, y: 120, w: 14, h: 260 },

  // Storage
  { x: 1180, y: 460, w: 320, h: 14 },
  { x: 1180, y: 706, w: 320, h: 14 },
  { x: 1180, y: 460, w: 14, h: 260 },
  { x: 1486, y: 460, w: 14, h: 40 },
  { x: 1486, y: 600, w: 14, h: 120 },

  // Communications
  { x: 1620, y: 460, w: 300, h: 14 },
  { x: 1620, y: 686, w: 300, h: 14 },
  { x: 1620, y: 460, w: 14, h: 240 },
  { x: 1906, y: 460, w: 14, h: 240 },
];

// ------------------------------------------------------------
// DECORATIVE / COLLISION-SAFE OBSTACLES
// ------------------------------------------------------------

export const OBSTACLES = [
  // Cafeteria tables
  { id: "caf_table_1", x: 790, y: 155, w: 115, h: 55, type: "table" },
  { id: "caf_table_2", x: 940, y: 155, w: 115, h: 55, type: "table" },
  { id: "caf_table_3", x: 790, y: 285, w: 115, h: 55, type: "table" },
  { id: "caf_table_4", x: 940, y: 285, w: 115, h: 55, type: "table" },

  // Reactor machinery
  { id: "reactor_core", x: 155, y: 145, w: 110, h: 110, type: "reactor" },
  { id: "reactor_console", x: 285, y: 170, w: 55, h: 75, type: "console" },

  // Electrical equipment
  { id: "electrical_panel_1", x: 100, y: 465, w: 65, h: 85, type: "panel" },
  { id: "electrical_panel_2", x: 250, y: 465, w: 65, h: 85, type: "panel" },
  { id: "electrical_generator", x: 125, y: 590, w: 150, h: 50, type: "generator" },

  // Medbay
  { id: "med_scanner", x: 540, y: 520, w: 100, h: 70, type: "scanner" },

  // Security consoles
  { id: "security_console", x: 865, y: 500, w: 150, h: 55, type: "console" },

  // Admin consoles
  { id: "admin_console_1", x: 1220, y: 130, w: 90, h: 55, type: "console" },
  { id: "admin_console_2", x: 1350, y: 130, w: 90, h: 55, type: "console" },

  // Storage crates
  { id: "storage_crates_1", x: 1215, y: 510, w: 70, h: 70, type: "crate" },
  { id: "storage_crates_2", x: 1300, y: 510, w: 70, h: 70, type: "crate" },
  { id: "storage_crates_3", x: 1215, y: 610, w: 70, h: 70, type: "crate" },

  // Navigation console
  { id: "nav_console", x: 1700, y: 160, w: 120, h: 65, type: "navigation" },

  // Communications
  { id: "communications_console", x: 1690, y: 510, w: 130, h: 60, type: "communications" },
];

// ------------------------------------------------------------
// CEILING LIGHTS
// ------------------------------------------------------------

export const LIGHTS = [
  { x: 120, y: 115, radius: 80, color: "cyan", intensity: 0.65 },
  { x: 300, y: 115, radius: 80, color: "cyan", intensity: 0.55 },

  { x: 470, y: 230, radius: 75, color: "white", intensity: 0.45 },

  { x: 780, y: 115, radius: 90, color: "white", intensity: 0.7 },
  { x: 950, y: 115, radius: 90, color: "white", intensity: 0.7 },
  { x: 1120, y: 115, radius: 75, color: "white", intensity: 0.6 },

  { x: 1250, y: 115, radius: 80, color: "blue", intensity: 0.55 },
  { x: 1400, y: 115, radius: 80, color: "blue", intensity: 0.55 },

  { x: 1680, y: 155, radius: 75, color: "blue", intensity: 0.65 },
  { x: 1840, y: 155, radius: 75, color: "blue", intensity: 0.65 },

  { x: 105, y: 445, radius: 70, color: "yellow", intensity: 0.45 },
  { x: 285, y: 445, radius: 70, color: "yellow", intensity: 0.45 },

  { x: 510, y: 485, radius: 70, color: "cyan", intensity: 0.65 },
  { x: 675, y: 485, radius: 70, color: "cyan", intensity: 0.55 },

  { x: 865, y: 485, radius: 70, color: "blue", intensity: 0.55 },
  { x: 1010, y: 485, radius: 70, color: "blue", intensity: 0.5 },

  { x: 1220, y: 485, radius: 75, color: "orange", intensity: 0.5 },
  { x: 1400, y: 485, radius: 75, color: "orange", intensity: 0.5 },

  { x: 1680, y: 485, radius: 75, color: "purple", intensity: 0.55 },
  { x: 1850, y: 485, radius: 75, color: "purple", intensity: 0.55 },
];

// ------------------------------------------------------------
// ROOM ACCENT COLORS
// ------------------------------------------------------------

export const ROOM_THEMES = {
  cafeteria: {
    floor: "#182331",
    floorAlt: "#1d2a3a",
    accent: "#55d6ff",
  },

  reactor: {
    floor: "#211b29",
    floorAlt: "#2a202f",
    accent: "#ff5f56",
  },

  electrical: {
    floor: "#25251d",
    floorAlt: "#2e2d23",
    accent: "#ffd166",
  },

  medbay: {
    floor: "#172b2d",
    floorAlt: "#1d3538",
    accent: "#55f5d0",
  },

  security: {
    floor: "#17202e",
    floorAlt: "#1d2939",
    accent: "#65a9ff",
  },

  navigation: {
    floor: "#18202d",
    floorAlt: "#202b3b",
    accent: "#7aa7ff",
  },

  oxygen: {
    floor: "#13293d",
    floorAlt: "#19354f",
    accent: "#38bdf8",
  },

  storage: {
    floor: "#28231b",
    floorAlt: "#302a20",
    accent: "#f0a64b",
  },

  admin: {
    floor: "#1b2430",
    floorAlt: "#23303e",
    accent: "#70b7ff",
  },
};

// ------------------------------------------------------------
// TASKS
// ------------------------------------------------------------

export const TASKS = [
  {
    id: "reactor_calibrate",
    room: "reactor",
    x: 180,
    y: 200,
    type: "hold",
    duration: 3000,
    label: "Calibrate Reactor",
  },

  {
    id: "electrical_wires",
    room: "electrical",
    x: 180,
    y: 540,
    type: "sequence",
    duration: 2500,
    label: "Fix Wiring",
  },

  {
    id: "medbay_scan",
    room: "medbay",
    x: 580,
    y: 560,
    type: "hold",
    duration: 4000,
    label: "Submit Scan",
  },

  {
    id: "security_cams",
    room: "security",
    x: 930,
    y: 550,
    type: "hold",
    duration: 2000,
    label: "Review Cameras",
  },

  {
    id: "navigation_chart",
    room: "navigation",
    x: 1760,
    y: 220,
    type: "sequence",
    duration: 2500,
    label: "Chart Course",
  },

  {
    id: "comms_array",
    room: "oxygen",
    x: 1760,
    y: 560,
    type: "hold",
    duration: 3000,
    label: "Calibrate O2 Filters",
  },

  {
    id: "storage_fuel",
    room: "storage",
    x: 1330,
    y: 560,
    type: "hold",
    duration: 2500,
    label: "Transfer Fuel",
  },

  {
    id: "admin_swipe",
    room: "admin",
    x: 1320,
    y: 180,
    type: "hold",
    duration: 1500,
    label: "Swipe Card",
  },
];

// ------------------------------------------------------------
// VENTILATION SYSTEM (Used by Imposters & Engineers)
// ------------------------------------------------------------

export const VENTS = [
  { id: "vent-cafeteria", x: 740, y: 120, room: "cafeteria", label: "Cafeteria", neighbors: ["vent-admin", "vent-reactor", "vent-medbay"], targetId: "vent-admin" },
  { id: "vent-admin", x: 1240, y: 240, room: "admin", label: "Command", neighbors: ["vent-cafeteria", "vent-navigation", "vent-storage"], targetId: "vent-navigation" },
  { id: "vent-navigation", x: 1740, y: 240, room: "navigation", label: "Navigation", neighbors: ["vent-admin", "vent-oxygen"], targetId: "vent-oxygen" },
  { id: "vent-oxygen", x: 1760, y: 610, room: "oxygen", label: "Oxygen", neighbors: ["vent-storage", "vent-navigation"], targetId: "vent-storage" },
  { id: "vent-storage", x: 1350, y: 640, room: "storage", label: "Storage", neighbors: ["vent-security", "vent-admin", "vent-oxygen"], targetId: "vent-security" },
  { id: "vent-security", x: 840, y: 600, room: "security", label: "Security", neighbors: ["vent-medbay", "vent-storage"], targetId: "vent-medbay" },
  { id: "vent-medbay", x: 490, y: 620, room: "medbay", label: "Medbay", neighbors: ["vent-electrical", "vent-security", "vent-cafeteria"], targetId: "vent-electrical" },
  { id: "vent-electrical", x: 200, y: 510, room: "electrical", label: "Electrical", neighbors: ["vent-reactor", "vent-medbay"], targetId: "vent-reactor" },
  { id: "vent-reactor", x: 100, y: 250, room: "reactor", label: "Reactor", neighbors: ["vent-cafeteria", "vent-electrical"], targetId: "vent-cafeteria" },
];

// ------------------------------------------------------------
// SABOTAGE
// ------------------------------------------------------------

export const SABOTAGE_ROOMS = {
  oxygen: ["oxygen"],
  reactor: ["reactor"],
  electrical: ["electrical"],
  doors: [],
  gravity: [],
};

// ------------------------------------------------------------
// SPAWN POINTS
// ------------------------------------------------------------

export const SPAWN_POINTS = [
  { x: 950, y: 240 },
  { x: 900, y: 200 },
  { x: 1000, y: 200 },
  { x: 950, y: 280 },
  { x: 900, y: 300 },
  { x: 1000, y: 300 },
  { x: 850, y: 240 },
  { x: 1050, y: 240 },
  { x: 850, y: 300 },
  { x: 1050, y: 300 },
];

// ------------------------------------------------------------
// ROOM DETECTION
// ------------------------------------------------------------

export function roomAt(x, y) {
  for (const [name, room] of Object.entries(ROOMS)) {
    if (
      x >= room.x &&
      x <= room.x + room.w &&
      y >= room.y &&
      y <= room.y + room.h
    ) {
      return name;
    }
  }

  return null;
}

// ------------------------------------------------------------
// WALKABLE AREA HELPER
// Client-side helper only.
// Server remains authoritative for collision.
// ------------------------------------------------------------

export function isWalkable(x, y) {
  const rectangles = [
    ...Object.values(ROOMS),
    ...CORRIDORS,
  ];

  return rectangles.some(
    (r) =>
      x >= r.x &&
      x <= r.x + r.w &&
      y >= r.y &&
      y <= r.y + r.h
  );
}

// ------------------------------------------------------------
// NEAREST ROOM
// ------------------------------------------------------------

export function nearestRoom(x, y) {
  let nearest = null;
  let nearestDistance = Infinity;

  for (const [name, room] of Object.entries(ROOMS)) {
    const centerX = room.x + room.w / 2;
    const centerY = room.y + room.h / 2;

    const distance = Math.hypot(
      x - centerX,
      y - centerY
    );

    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearest = name;
    }
  }

  return nearest;
}

// ============================================================
// SOLID WALL & BOUNDARY COLLISION DETECTION
// Enforces exact same physics restrictions in solo play as multiplayer
// ============================================================

export function pointInRect(x, y, rect) {
  return (
    x >= rect.x &&
    x <= rect.x + rect.w &&
    y >= rect.y &&
    y <= rect.y + rect.h
  );
}

export function circleIntersectsRect(x, y, radius, rect) {
  const closestX = Math.max(
    rect.x,
    Math.min(x, rect.x + rect.w)
  );

  const closestY = Math.max(
    rect.y,
    Math.min(y, rect.y + rect.h)
  );

  const dx = x - closestX;
  const dy = y - closestY;

  return dx * dx + dy * dy < radius * radius;
}

export const PLAYABLE_AREAS = [
  ...Object.values(ROOMS),
  ...CORRIDORS,
];

export function pointInPlayableArea(x, y) {
  return PLAYABLE_AREAS.some((rect) =>
    pointInRect(x, y, rect)
  );
}

export function circleInsidePlayableArea(x, y, radius = 14) {
  if (!pointInPlayableArea(x, y)) {
    return false;
  }

  const samples = 24;
  for (let i = 0; i < samples; i++) {
    const angle = (Math.PI * 2 * i) / samples;
    const px = x + Math.cos(angle) * radius;
    const py = y + Math.sin(angle) * radius;

    if (!pointInPlayableArea(px, py)) {
      return false;
    }
  }

  return true;
}

let _doorsSabotaged = false;

export function setDoorsSabotaged(active) {
  _doorsSabotaged = !!active;
  if (typeof window !== "undefined") {
    window._doorsSabotaged = _doorsSabotaged;
  }
}

export function isDoorsSabotaged() {
  const netSabotaged = typeof window !== "undefined" && !!(
    window._doorsSabotaged ||
    (window._netStateRef && window._netStateRef.sabotage && window._netStateRef.sabotage.type === "doors")
  );
  return _doorsSabotaged || netSabotaged;
}

export function walkableAt(x, y, radius = 14) {
  if (!circleInsidePlayableArea(x, y, radius)) {
    return false;
  }

  for (const obstacle of OBSTACLES) {
    if (circleIntersectsRect(x, y, radius, obstacle)) {
      return false;
    }
  }

  // When Doors sabotage is active, all closed blast doors block movement!
  if (isDoorsSabotaged()) {
    for (const door of DOORS) {
      if (circleIntersectsRect(x, y, radius, door)) {
        return false;
      }
    }
  }

  return true;
}

export function clampToWalkable(x, y, radius = 14) {
  if (walkableAt(x, y, radius)) {
    return { x, y };
  }

  const maxDistance = 160;
  const step = 4;

  let best = null;
  let bestDistance = Infinity;

  for (let d = step; d <= maxDistance; d += step) {
    const candidates = [
      { x: x - d, y },
      { x: x + d, y },
      { x, y: y - d },
      { x, y: y + d },
      { x: x - d, y: y - d },
      { x: x + d, y: y - d },
      { x: x - d, y: y + d },
      { x: x + d, y: y + d },
    ];

    for (const c of candidates) {
      if (!walkableAt(c.x, c.y, radius)) continue;
      const distSq = (c.x - x) ** 2 + (c.y - y) ** 2;
      if (distSq < bestDistance) {
        bestDistance = distSq;
        best = c;
      }
    }

    if (best) break;
  }

  if (best) return best;

  for (const spawn of SPAWN_POINTS) {
    if (walkableAt(spawn.x, spawn.y, radius)) {
      return { x: spawn.x, y: spawn.y };
    }
  }

  // Safe interior spaceship fallback: never outer space
  return {
    x: 950,
    y: 240,
  };
}

export function resolvePlayerMovement(x, y, nx, ny, radius = 14) {
  // If current position is invalid, clamp safely into ship
  if (!walkableAt(x, y, radius)) {
    const safe = clampToWalkable(x, y, radius);
    x = safe.x;
    y = safe.y;
  }

  // 1. Direct diagonal move
  if (walkableAt(nx, ny, radius)) {
    return { x: nx, y: ny };
  }

  // 2. Horizontal slide
  if (walkableAt(nx, y, radius)) {
    return { x: nx, y };
  }

  // 3. Vertical slide
  if (walkableAt(x, ny, radius)) {
    return { x, y: ny };
  }

  // 4. Blocked firmly against solid boundary/wall/door
  return { x, y };
}