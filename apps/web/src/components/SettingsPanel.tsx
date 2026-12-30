import React, { useEffect, useRef, useState, useCallback } from "react";
import { voice } from "../lib/voice";

interface SettingsPanelProps {
  user: { id: string; username: string; characterId: string | null };
  onClose: () => void;
  micEnabled: boolean;
  setMicEnabled: (v: boolean) => void;
  micMuted: boolean;
  setMicMuted: (v: boolean) => void;
}

export default function SettingsPanel({ user, onClose, micEnabled, setMicEnabled, micMuted, setMicMuted }: SettingsPanelProps) {
  const [masterVol, setMasterVol] = useState(1);
  const [incomingVol, setIncomingVol] = useState(1);
  const [micLevel, setMicLevel] = useState(0);

  useEffect(() => {
    voice.setMasterVolume(masterVol);
    voice.setIncomingVolume(incomingVol);
    voice.setEnabled(micEnabled);
    voice.setMuted(micMuted);
    const t = setInterval(() => { setMicLevel(voice.getMicLevel()); }, 50);
    return () => clearInterval(t);
  }, [masterVol, incomingVol, micEnabled, micMuted]);

  const handleMicTest = useCallback(() => {
    setMicMuted(false);
    setMicEnabled(true);
  }, [setMicEnabled, setMicMuted]);

  return (
    <div className="settings-overlay" onClick={onClose}>
      <div className="settings-panel glass" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 22 }}>
          <h2>Settings</h2>
          <button className="btn" style={{ padding: 6, fontSize: "0.8rem" }} onClick={onClose}>Close</button>
        </div>

        <div className="settings-section">
          <h3>Audio</h3>
          <div className="setting-row">
            <span className="setting-label">Microphone</span>
            <div className={`toggle ${micEnabled ? "on" : ""}`} onClick={() => setMicEnabled(!micEnabled)}></div>
          </div>
          <div className="setting-row">
            <span className="setting-label">Microphone mute</span>
            <div className={`toggle ${micMuted ? "on" : ""}`} onClick={() => setMicMuted(!micMuted)}></div>
          </div>
          <div className="setting-row">
            <span className="setting-label">Microphone input level</span>
            <span className="setting-value">{Math.round(micLevel * 100)}%</span>
          </div>
          <div className="mic-meter"><div className="mic-meter-fill" style={{ width: `${micLevel * 100}%` }}></div></div>
          <div className="setting-row">
            <span className="setting-label">Mic test</span>
            <button className="btn" style={{ padding: 6, fontSize: "0.8rem" }} onClick={handleMicTest}>Enable Mic</button>
          </div>
          <div className="setting-row">
            <span className="setting-label">Master volume</span>
            <span className="setting-value">{Math.round(masterVol * 100)}%</span>
          </div>
          <input type="range" min="0" max="1" step="0.05" value={masterVol} onChange={(e) => setMasterVol(parseFloat(e.target.value))} style={{ width: "100%", marginTop: 4, accentColor: "#00f3ff" }} />
          <div className="setting-row">
            <span className="setting-label">Incoming voice volume</span>
            <span className="setting-value">{Math.round(incomingVol * 100)}%</span>
          </div>
          <input type="range" min="0" max="1" step="0.05" value={incomingVol} onChange={(e) => setIncomingVol(parseFloat(e.target.value))} style={{ width: "100%", marginTop: 4, accentColor: "#7b2cbf" }} />
          <p className="notice">Proximity voice: nearby players are heard clearly; voices fade with distance and are silent beyond range.</p>
        </div>

        <div className="settings-section">
          <h3>Profile</h3>
          <div className="profile-row"><span className="label">Username</span><span className="value">{user.username}</span> <span style={{ color: "#666", fontSize: "0.75rem" }}>(assigned, read-only)</span></div>
          <div className="profile-row"><span className="label">Character</span><span className="value">{user.characterId ?? "assigned"}</span></div>
        </div>

        <p className="notice">Your avatar was randomly assigned when you joined and stays the same on every return.</p>
      </div>
    </div>
  );
}
