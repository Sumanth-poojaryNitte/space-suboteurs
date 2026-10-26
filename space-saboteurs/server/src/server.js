const http = require("http");
const express = require("express");
const { Server } = require("socket.io");
const attachSocketHandlers = require("./socket");

const PORT = process.env.PORT || 3001;
// Comma-separated list of allowed origins, e.g.
// "http://localhost:3000,https://space-saboteurs.vercel.app"
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:3000";
const allowedOrigins = CLIENT_ORIGIN.split(",").map((s) => s.trim()).filter(Boolean);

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

server.listen(PORT, () => {
  console.log(`Space Saboteurs game server listening on :${PORT}`);
  console.log(`Allowed client origins: ${allowedOrigins.join(", ")}`);
});
