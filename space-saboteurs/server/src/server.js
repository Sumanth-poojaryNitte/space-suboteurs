const http = require("http");
const os = require("os");
const express = require("express");
const { Server } = require("socket.io");
const attachSocketHandlers = require("./socket");

const PORT = process.env.PORT || 3001;
// Comma-separated list of allowed origins, e.g.
// "http://localhost:3000,https://space-saboteurs.vercel.app"
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:3000";
const allowedOrigins = [
  ...CLIENT_ORIGIN.split(",").map((s) => s.trim()).filter(Boolean),
  "http://localhost",
  "https://localhost",
  "http://localhost:3000",
  "capacitor://localhost",
  "ionic://localhost",
];

const app = express();
app.get("/health", (req, res) => res.json({ ok: true, uptime: process.uptime() }));

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: (origin, callback) => {
      // Allow requests with no origin (mobile apps, curl, etc.)
      if (!origin || allowedOrigins.includes("*") || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      try {
        const u = new URL(origin);
        // Allow localhost and local area network IP addresses for mobile testing
        if (
          u.hostname === "localhost" ||
          u.hostname === "127.0.0.1" ||
          /^192\.168\./.test(u.hostname) ||
          /^10\./.test(u.hostname) ||
          /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(u.hostname)
        ) {
          return callback(null, true);
        }
      } catch (err) {}
      callback(null, true);
    },
    methods: ["GET", "POST"],
  },
});

attachSocketHandlers(io);

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Space Saboteurs game server listening on :${PORT}`);
  console.log(`Allowed client origins: ${allowedOrigins.join(", ")}`);

  const interfaces = os.networkInterfaces();
  const lanUrls = [];
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (iface.family === "IPv4" && !iface.internal) {
        lanUrls.push(`http://${iface.address}:${PORT}`);
      }
    }
  }
  if (lanUrls.length > 0) {
    lanUrls.forEach((url) => {
      console.log(`Connect via hotspot / LAN: ${url}`);
    });
  } else {
    console.log(`No active LAN/hotspot IPv4 interface detected (use http://localhost:${PORT}).`);
  }
  console.log(`Note: Ensure inbound TCP traffic on port ${PORT} is allowed through the host firewall.`);
});
