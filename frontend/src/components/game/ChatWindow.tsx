import React, { useState, useRef, useEffect } from "react";
import styles from "../../pages/Game.module.css";

function formatAnswer(a?: string) {
  const s = String(a ?? "").trim().toLowerCase();
  if (s === "yes" || s === "y" || s === "true") return "Yes";
  if (s === "no" || s === "n" || s === "false") return "No";
  // handle legacy forms like "YES", " → Yes"
  if (s.includes("yes")) return "Yes";
  if (s.includes("no")) return "No";
  return a ?? "";
}

function ChatWindow({
  history,
  chatHistoryRef,
  controlsEnabled,
  isGuessMode,
  question,
  setQuestion,
  handleAskQuestion,
  handleStartGuess,
  handleCancelGuess,
  handleConfirmGuess,
  finalGuess,
}: any) {
  const [showHistory, setShowHistory] = useState(false);
  // Reflect UI cursor
  const [isDragging, setIsDragging] = useState(false);

  // Draggable logic
  const chatRef = useRef<HTMLDivElement>(null);
  const pos = useRef({ x: 0, y: 0 });
  const offset = useRef({ x: 0, y: 0 });
  const dragging = useRef(false);
  const rafId = useRef<number | null>(null);
  // Track handle element and pointer id for capture/release
  const handleRef = useRef<HTMLButtonElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const maxChatLength = 120;

  const updatePosition = (x: number, y: number) => {
    if (chatRef.current) {
      chatRef.current.style.transform = `translate(${x}px, ${y}px)`;
    }
  };

  // RENAMED: pointer-based start
  const handlePointerDown = (e: React.PointerEvent) => {
    dragging.current = true;
    setIsDragging(true);
    pointerIdRef.current = e.pointerId;
    handleRef.current?.setPointerCapture(e.pointerId);
    e.stopPropagation();
    e.preventDefault();
    offset.current = {
      x: e.clientX - pos.current.x,
      y: e.clientY - pos.current.y,
    };
  };

  // RENAMED: pointer-based move
  const handlePointerMove = (e: PointerEvent) => {
    if (!dragging.current) return;
    const newX = e.clientX - offset.current.x;
    const newY = e.clientY - offset.current.y;
    pos.current = { x: newX, y: newY };
    if (!rafId.current) {
      rafId.current = requestAnimationFrame(() => {
        updatePosition(pos.current.x, pos.current.y);
        rafId.current = null;
      });
    }
  };

  // Unified stop (up/cancel/blur)
  const stopDragging = (_e?: Event | PointerEvent) => {
    if (!dragging.current) return;
    dragging.current = false;
    setIsDragging(false);

    // releasePointerCapture must get a non-null pointer id
    const pid = pointerIdRef.current;
    if (pid !== null && handleRef.current) {
      try {
        if ((handleRef.current as any).hasPointerCapture?.(pid)) {
          handleRef.current.releasePointerCapture(pid);
        } else {
          // Even if not captured, calling release on some browsers is harmless
          handleRef.current.releasePointerCapture(pid);
        }
      } catch {
        // Ignore if release fails (e.g., already released)
      }
    }
    pointerIdRef.current = null;
  };

  useEffect(() => {
    // Pointer events only
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", stopDragging);
    window.addEventListener("pointercancel", stopDragging);
    window.addEventListener("blur", stopDragging);

    updatePosition(pos.current.x, pos.current.y);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", stopDragging);
      window.removeEventListener("pointercancel", stopDragging);
      window.removeEventListener("blur", stopDragging);
    };
  }, []);

  return (
    <div
      ref={chatRef}
      className={`${styles.chatWrapper} ${showHistory ? styles.open : ""} pointer-events-auto`}
      style={{
        position: "fixed",
        zIndex: 1000,
        // A few visual polish tweaks without touching module CSS:
        borderRadius: 12,
        boxShadow: "0 12px 32px rgba(0,0,0,0.2)",
        overflow: "hidden",
        backdropFilter: "saturate(120%) blur(4px)",
      }}
    >
      {/* Header: left = toggle, right = drag handle */}
      <div
        className={styles.chatHeader}
        // Don't attach onMouseDown here; drag starts from the handle button.
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          padding: "10px 12px",
          userSelect: "none",
          cursor: "default",
        }}
      >
        {/* Toggle button */}
        <button
          type="button"
          onClick={() => setShowHistory(!showHistory)}
          aria-expanded={showHistory}
          aria-controls="chat-panel"
          title={showHistory ? "Close Chat" : "Open Chat"}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            background: "transparent",
            border: "none",
            color: "inherit",
            font: "inherit",
            cursor: "pointer",
            padding: 0,
            margin: 0,
          }}
        >
          <span
            aria-hidden="true"
            style={{
              display: "inline-block",
              transform: showHistory ? "rotate(180deg)" : "none",
              transition: "transform 120ms ease",
              fontWeight: 600,
            }}
          >
            ▲
          </span>
          <span className={styles.chatTitle} style={{ fontWeight: 600 }}>
            {showHistory ? "Close Chat" : "Open Chat"}
          </span>
        </button>

        {/* Drag handle (top-right) */}
        <button
          type="button"
          className={styles.dragHandle}
          onPointerDown={handlePointerDown}
          ref={handleRef}
          aria-label="Drag chat window"
          title="Drag"
          style={{
            position: "relative",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            width: 77,
            height: 34,
            borderRadius: 6,
            background: "rgba(255,255,255,0.15)",
            border: "1px solid rgba(255,255,255,0.25)",
            cursor: isDragging ? "grabbing" : "grab",
          }}
        >
          <svg
            className={styles.dragGrip}
            width="14"
            height="14"
            viewBox="0 0 16 16"
            aria-hidden="true"
            focusable="false"
            style={{ opacity: 0.9 }}
          >
            <circle cx="3" cy="3" r="1.3" />
            <circle cx="8" cy="3" r="1.3" />
            <circle cx="13" cy="3" r="1.3" />
            <circle cx="3" cy="8" r="1.3" />
            <circle cx="8" cy="8" r="1.3" />
            <circle cx="13" cy="8" r="1.3" />
            <circle cx="3" cy="13" r="1.3" />
            <circle cx="8" cy="13" r="1.3" />
            <circle cx="13" cy="13" r="1.3" />
          </svg>
        </button>
      </div>

      {showHistory && (
        <div id="chat-panel" className={styles.chatWindow}>
          <div className={styles.chatHistory} ref={chatHistoryRef}>
            {history.map((h: any, i: number) => (
              <div
                key={i}
                className={`${styles.chatMessage} ${
                  h.kind === "mod"
                    ? styles.moderatorMessage
                    : h.user?.name === "You"
                    ? styles.fromMe
                    : styles.fromThem
                }`}
              >
                <div className={styles.msgBubble}>
                  <strong>{h.user?.name || "Unknown"}:</strong>{" "}
                  {h.q}
                  {h.a && (
                    <>
                      {" "}
                      <span className={styles.arrow} style={{ marginLeft: 6 }}>
                        <em>{formatAnswer(h.a)}</em>
                      </span>
                    </>
                  )}
                </div>
                <span className={styles.timestamp}>
                  {new Date(h.time).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
            ))}
          </div>

          {/* input row */}
          <div
            className={`${styles.chatInputRow} ${
              !controlsEnabled ? `pe-none opacity-50 ${styles.disabled}` : ""
            }`}
            aria-disabled={!controlsEnabled}
          >
            {!isGuessMode ? (
              <>
                {question.length >= maxChatLength && (
                  <div className={styles.charLimitPopup}>
                    You’ve reached the maximum character limit!
                  </div>
                )}
                <input
                  type="text"
                  placeholder="Type your question..."
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  className={styles.chatInput}
                  disabled={!controlsEnabled}
                  maxLength={maxChatLength}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && question.trim()) {
                      e.preventDefault();
                      handleAskQuestion();
                    }
                  }}
                />
                <button
                  className={styles.sendButton}
                  onClick={handleAskQuestion}
                  disabled={!question.trim()}
                  title="Send"
                >
                  ➤
                </button>
                <button
                  className={styles.guessButton}
                  onClick={handleStartGuess}
                  disabled={!controlsEnabled}
                  title="Start Guess"
                >
                  Guess
                </button>
              </>
            ) : (
              <div className={styles.guessControls}>
                <p>Click a card to make your guess</p>
                <div className={styles.buttonRow}>
                  <button
                    className={styles.cancelButton}
                    onClick={handleCancelGuess}
                  >
                    Cancel
                  </button>
                  <button
                    className={styles.confirmButton}
                    onClick={handleConfirmGuess}
                    disabled={!finalGuess}
                  >
                    Confirm
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default ChatWindow;