import React, { useEffect, useState } from "react";
import { GAME_MARKUP } from "./gameMarkup.js";

export default function App() {
  const [hostIp, setHostIp] = useState(() => {
    try {
      return localStorage.getItem("ss_server_url") || "";
    } catch {
      return "";
    }
  });
  const [savedMsg, setSavedMsg] = useState("");
  const [inGame, setInGame] = useState(false);

  useEffect(() => {
    if (!window.__ssEngineLoaded) {
      window.__ssEngineLoaded = true;
      import("./game/main.js");
    }

    const handleVisibility = () => {
      const audio = window.__spaceSaboteursAudio;
      if (!audio) return;
      if (document.visibilityState === "hidden") {
        audio.pauseForBackground();
      } else {
        audio.resumeFromBackground();
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);

    // Hide Host IP bar once gameplay screen is active
    const interval = setInterval(() => {
      const gameScreen = document.getElementById("screen-game");
      const active = !!(gameScreen && gameScreen.classList.contains("active"));
      setInGame(active);
    }, 400);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      clearInterval(interval);
    };
  }, []);

  const handleSaveHostIp = () => {
    const trimmed = hostIp.trim();
    try {
      if (trimmed) {
        const normalized = window.__normalizeServerUrl
          ? window.__normalizeServerUrl(trimmed)
          : trimmed;
        localStorage.setItem("ss_server_url", normalized);
        setHostIp(normalized);
        if (window.__spaceSaboteursSocket) {
          window.__spaceSaboteursSocket.setServerUrl(normalized);
        }
        setSavedMsg(`Saved: ${normalized}`);
      } else {
        localStorage.removeItem("ss_server_url");
        const fallback = window.__getEffectiveGameServerUrl
          ? window.__getEffectiveGameServerUrl()
          : "http://localhost:3001";
        if (window.__spaceSaboteursSocket) {
          window.__spaceSaboteursSocket.setServerUrl(fallback);
        }
        setSavedMsg(`Auto: ${fallback}`);
      }
    } catch {}
  };

  return (
    <>
      <div dangerouslySetInnerHTML={{ __html: GAME_MARKUP }} />
      {!inGame && (
        <div
          id="host-ip-floating-bar"
          style={{
            position: "fixed",
            bottom: 12,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 90,
            display: "flex",
            alignItems: "center",
            gap: 6,
            padding: "6px 12px",
            borderRadius: 10,
            background: "rgba(15, 23, 42, 0.90)",
            border: "1px solid rgba(56, 189, 248, 0.45)",
            fontSize: 12,
            color: "#e2e8f0",
            backdropFilter: "blur(6px)",
            boxShadow: "0 4px 16px rgba(0,0,0,0.5)",
          }}
        >
          <label htmlFor="host-ip-input" style={{ fontWeight: 700, whiteSpace: "nowrap" }}>
            Host IP:
          </label>
          <input
            id="host-ip-input"
            type="text"
            placeholder="e.g. 192.168.43.1:3001"
            value={hostIp}
            onChange={(e) => setHostIp(e.target.value)}
            style={{
              width: 175,
              padding: "4px 8px",
              borderRadius: 6,
              border: "1px solid #334155",
              background: "#0f172a",
              color: "#f8fafc",
              fontSize: 12,
            }}
          />
          <button
            id="btn-save-host-ip"
            type="button"
            onClick={handleSaveHostIp}
            style={{
              padding: "4px 10px",
              borderRadius: 6,
              border: "1px solid #38bdf8",
              background: "rgba(14, 116, 144, 0.8)",
              color: "#fff",
              fontWeight: 700,
              fontSize: 12,
              cursor: "pointer",
            }}
          >
            Save
          </button>
          {savedMsg && <span style={{ color: "#4ade80", fontSize: 11 }}>{savedMsg}</span>}
        </div>
      )}
    </>
  );
}
