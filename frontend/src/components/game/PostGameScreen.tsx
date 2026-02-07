import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import styles from "./PostGameScreen.module.css";
import CardComponent from "./CardComponent";
import type { Card } from "./GameBoard";
import type { UserDTO } from "../../pages/types";
import { useConfirm } from "../modals/ConfirmModal";

interface HistoryEntry {
  q: string;
  a?: string;
  user?: UserDTO | { name: string };
  time: string;
}

interface Props {
  win: boolean;
  myCard: Card | null;
  oppCard: Card | null;
  history: HistoryEntry[];
  onExit: () => void;
  onPlayAgain: () => void;
  lobbyId: string;
  finalClocks?: { A: number; B: number } | null;
}

export default function PostGameScreen({
  win,
  myCard,
  oppCard,
  history,
  onExit,
  onPlayAgain,
  lobbyId,
}: Props) {
  const [inspectCard, setInspectCard] = useState<Card | null>(null);
  const navigate = useNavigate();
  const confirm = useConfirm();

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "auto";
    };
  }, []);

  // confirm before exiting
  async function handleExitClick() {
    const ok = await confirm({
      title: "Leave game?",
      message: "You will return to the home page and you will leave the lobby.",
      confirmText: "Leave",
      cancelText: "Stay",
      dangerous: true,
    });
    if (!ok) return;
    onExit();
  }

  return (
    <div className={styles.overlay}>
      <div className={styles.popup}>
        {/* LEFT PANEL */}
        <div className={`${styles.panel} ${styles.left}`}>
          <div className={styles.cardRow}>
            <div className={styles.cardSlot}>
              <h4 className={styles.cardTitle}>Your Card</h4>
              <div className={styles.cardWrap}>
                {myCard ? (
                  <CardComponent
                    card={myCard}
                    onClick={() => {}}
                    onRightClick={(card) => setInspectCard(card)}
                  />
                ) : (
                  <div className={styles.placeholder}>?</div>
                )}
              </div>
            </div>

            <div className={styles.cardSlot}>
              <h4 className={styles.cardTitle}>Opponents Card</h4>
              <div className={styles.cardWrap}>
                {oppCard ? (
                  <CardComponent
                    card={oppCard}
                    onClick={() => {}}
                    onRightClick={(card) => setInspectCard(card)}
                  />
                ) : (
                  <div className={styles.placeholder}>?</div>
                )}
              </div>
            </div>
          </div>

        </div>

        {/* CENTER */}
        <div className={styles.center}>
          <h1 className={win ? styles.victory : styles.defeat}>
            {win ? "Victory!" : "Defeat"}
          </h1>

          <div className={styles.actions}>
            <button
              className={styles.playAgain}
              onClick={() => {
                navigate(`/lobby/${encodeURIComponent(lobbyId)}`);
              }}
            >
              Play Again
            </button>
            <button className={styles.exit} onClick={handleExitClick}>
              Exit
            </button>
          </div>
        </div>

        {/* RIGHT PANEL */}
        <div className={`${styles.panel} ${styles.right}`}>
          <h3 className={styles.chatLog}>Chat log</h3>
          <div className={styles.historyLog}>
            <ul>
              {history.map((entry, i) => (
                <li key={i} className={styles.logEntry}>
                  <span className={styles.time}>
                    [{new Date(entry.time).toLocaleTimeString()}]
                  </span>{" "}
                  <strong className={styles.user}>
                    {entry.user?.name || "Unknown"}:
                  </strong>{" "}
                  <span className={styles.question}>{entry.q}</span>
                  {entry.a && <span className={styles.answer}> {entry.a}</span>}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {inspectCard && (
        <div className={styles.popup1} onClick={() => setInspectCard(null)}>
          <div
            className={styles.popupContent}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className={styles.popupTitle}>{inspectCard.title}</h2>
            <p>
              <strong>Category:</strong> {inspectCard.category}
            </p>
            <p>{inspectCard.description}</p>
            <button
              className={styles.closeButton}
              onClick={() => setInspectCard(null)}
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}