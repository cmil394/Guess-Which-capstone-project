import { useMemo } from "react";
import CardComponent from "./CardComponent";
import styles from "../../pages/Game.module.css";
import type { CardDTO } from "../../pages/types";

export interface Card {
  id: string;
  title: string;
  category: string;
  description: string;
  icon?: string;
}

interface GameBoardProps {
  rows?: number;
  cols?: number;
  cards?: CardDTO[]; // Taken from backend
  mode?: "select" | "play" | "view" | "guess";
  onSingleSelect?: (card: Card) => void;
  onToggle?: (id: string) => void;
  flippedIds?: string[];
  size?: "small" | "normal";
  selectedId?: string | null;
  setSelectedId?: (id: string | null) => void;
  onInspect?: (card: Card) => void;
  categoryColors?: Record<string, string>;
}

const GameBoard = ({
  rows = 3,
  cols = 4,
  cards: cardDTOs = [],
  mode = "select",
  onSingleSelect,
  onToggle,
  onInspect,
  flippedIds = [],
  size = "normal",
  selectedId,
  setSelectedId,
  categoryColors,
}: GameBoardProps) => {
  // Convert DTOs -> UI cards and clamp to the grid size
  const cards: Card[] = useMemo(() => {
    const limit = rows * cols;
    return cardDTOs.slice(0, limit).map((c) => ({
      id: c.id,
      title: c.title,
      category: c.category,
      description: c.description,
      icon: c.icon,
    }));
  }, [cardDTOs, rows, cols]);

  return (
    <div className={styles.boardSection} style={{ position: "relative" }}>
      {/* The actual grid */}
      <div
        className={`${styles.board} ${size === "small" ? styles.small : ""}`}
        style={{ "--cols": cols } as React.CSSProperties}
      >
        {cards.map((card) => {
          const isFlipped = flippedIds.includes(card.id);
          const isSelected = (mode === "guess" && selectedId === card.id) || (mode === "select" && selectedId === card.id);

          return (
            <CardComponent
              key={card.id}
              card={card}
              isFlipped={isFlipped}
              isSelected={isSelected}
              hidden={mode === "view"}
              isInteractive={mode !== "view"}
              onClick={() => {
                if (mode === "select" && onSingleSelect) onSingleSelect(card);
                if (mode === "play" && onToggle) onToggle(card.id);
                if (mode === "guess" && setSelectedId) {
                  setSelectedId(card.id === selectedId ? null : card.id);
                }
              }}
              onRightClick={onInspect}
              categoryColors={categoryColors}
            />
          );
        })}
      </div>
    </div>
  );
};

export default GameBoard;
