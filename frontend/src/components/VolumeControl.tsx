import { useMusic } from "../audio/MusicProvider";

export default function VolumeControl() {
  const { volume, setVolume, muted, toggleMute } = useMusic();

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: "8px",
        color: "white",
      }}
    >
      {/* 🔇 음소거 버튼 */}
      <button
        onClick={toggleMute}
        style={{
          background: "rgba(255,255,255,0.1)",
          border: "none",
          color: "white",
          padding: "4px 8px",
          borderRadius: "6px",
          cursor: "pointer",
        }}
        title={muted ? "Unmute" : "Mute"}
      >
        {muted ? "🔇" : "🔊"}
      </button>

      {/* 🎚️ 볼륨 슬라이더 */}
      <input
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={volume}
        onChange={(e) => setVolume(parseFloat(e.target.value))}
        style={{ width: "100px" }}
      />

      {/* 퍼센트 표시 */}
      <span style={{ fontSize: "0.9em" }}>
        {Math.round(volume * 100)}%
      </span>
    </div>
  );
}
