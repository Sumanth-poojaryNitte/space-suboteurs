# Space Saboteurs

**Space Saboteurs** is an offline-ready social deduction game (inspired by Among Us) built as a **unified React + Vite + Capacitor + Node.js (Express & Socket.IO)** project. It supports:
- **Offline Solo Practice** with AI bots (no internet or server required)
- **Offline Local Hotspot / LAN Multiplayer** (no internet, no external CDNs)
- **Android Play Store Packaging** via **Capacitor** (`@capacitor/android`)
- **Touch Controls, Keyboard Controls, and Offline MediaPipe Hand-Gesture Controls**

---

## Project Architecture (Unified Single Repo)

```text
space-saboteurs/
├── index.html                  # Vite React entry (no external CDNs)
├── package.json                # Unified scripts & dependencies (React, Vite, Capacitor, Socket.IO, MediaPipe)
├── vite.config.js              # Vite bundler config (outputs to dist/)
├── capacitor.config.json       # Capacitor mobile config (cleartext HTTP enabled for hotspot)
├── .env.example                # Environment variable template
├── .gitignore                  # Excludes node_modules/, .env, dist/, build/
├── public/
│   ├── asset/                  # Audio & image assets
│   ├── css/style.css           # Game UI styles
│   └── mediapipe/              # Bundled offline MediaPipe Hands & Camera Utils WASM/models
├── src/
│   ├── main.jsx                # React root mount
│   ├── App.jsx                 # React wrapper, Host IP input bar, visibilitychange audio pause
│   ├── gameMarkup.js           # Game UI DOM markup
│   └── game/                   # Game renderer, physics, map, tasks, audio, gestures, networking
├── server/
│   ├── .gitignore              # Excludes server/node_modules/ and .env
│   ├── package.json            # Server CommonJS config
│   └── src/
│       ├── server.js           # HTTP + Socket.IO server (prints hotspot IPv4 URLs & CORS whitelist)
│       ├── socket.js           # Room, movement, kill, vent, sabotage & voting handlers
│       ├── game/MapData.js     # Authoritative ship map, rooms, doors, vents & collisions
│       ├── rooms/GameRoom.js   # Authoritative match state, roles, tasks & sabotages
│       └── validation/InputValidator.js # Configurable MIN_PLAYERS_TO_START via env
└── android/                    # Capacitor Android native project
```

---

## How the Project Works

1. **Client (React + Vite):**
   - Renders the Space Saboteurs UI and HTML5 Canvas game engine.
   - `socket.io-client` and MediaPipe (`@mediapipe/hands`, `@mediapipe/camera_utils`) are bundled locally—**zero external CDN requests** are made.
   - A **Host IP** bar on the main menu saves the server address (e.g. `192.168.43.1:3001`) to `localStorage` (`ss_server_url`) so phones on the same hotspot can connect without rebuilding the app.
   - If opened over an insecure `http://<lan-ip>` URL where browsers block webcam access (`!window.isSecureContext`), the app automatically falls back to **Touch Controls** (mobile) or **Keyboard Controls** (desktop).
   - When the mobile app is minimized (`document.visibilityState === "hidden"`), `AudioManager` pauses looping background music and meeting buzzers automatically.

2. **Server (Node.js + Express + Socket.IO):**
   - Authoritative game loop (`GameRoom.js`) handles player movement, wall/door collisions, 60s Oxygen/Reactor sabotages, 10s Zero-G, 15s Doors lock, 60s Electrical blackout, alive-only crewmate task progress, venting, and voting.
   - On startup, `server/src/server.js` inspects `os.networkInterfaces()` and prints your active hotspot/LAN IPv4 address(es) (e.g. `Connect via hotspot / LAN: http://192.168.43.1:3001`).

---

## Running Locally (Development)

### 1. Install Dependencies
From the project root:
```bash
npm install
```

### 2. Start the Game Server (Terminal 1)
```bash
npm run server
```
For testing multiplayer with 2 or 3 players on a hotspot:
```bash
# PowerShell
$env:MIN_PLAYERS_TO_START=2; npm run server
```

### 3. Start the React App (Terminal 2)
```bash
npm run dev
```
Open `http://localhost:3000` in your browser.

---

## Playing Offline Over a Mobile Hotspot (No Internet)

1. Turn on a mobile hotspot on one device (or connect all phones to the same local router).
2. On the host machine, start the server (`npm run server`).
3. Note the printed LAN URL, e.g. `Connect via hotspot / LAN: http://192.168.43.1:3001`, and ensure **inbound TCP port 3001** is allowed through the host firewall.
4. On each phone, open the installed Android app (or `http://<host-ip>:3000`), enter `192.168.43.1:3001` in the **Host IP** field at the bottom, and tap **Save**.
5. Tap **Create Game** on one phone and **Join Game** on the other phones.

---

## Building the Android APK / AAB for Google Play (Capacitor)

```bash
npm run cap:sync
npx cap open android
```
Then build a signed APK or `.aab` in Android Studio (`Build -> Generate Signed Bundle / APK`).

---

## Environment Variables (`.env`)

Copy `.env.example` to `.env` (never commit `.env` or `node_modules/` to GitHub):
- `PORT=3001` — Game server port
- `CLIENT_ORIGIN=http://localhost:3000` — Allowed CORS origins (Capacitor `http://localhost`, `https://localhost`, `capacitor://localhost`, and private LAN ranges `192.168.*`, `10.*`, `172.16-31.*` are whitelisted automatically)
- `MIN_PLAYERS_TO_START=4` — Minimum players required to start a match (set to `2` or `3` for small hotspot tests)
- `VITE_GAME_SERVER_URL=http://localhost:3001` — Default server URL compiled into the React app
