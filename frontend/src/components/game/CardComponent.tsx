import styles from "../../pages/Game.module.css";
import type { Card } from "../game/GameBoard";

interface CardProps {
  card: Card;
  isFlipped?: boolean;
  isSelected?: boolean;
  onClick: (id: string) => void;
  onRightClick?: (card: Card) => void;
  hidden?: boolean;
  isInteractive?: boolean;
  canFlip?: boolean;
  categoryColors?: Record<string, string>;
}

const CardComponent = ({
  card,
  isFlipped,
  isSelected,
  onClick,
  onRightClick,
  categoryColors,
  hidden = false,
  isInteractive = true,
  canFlip = true,
}: CardProps) => {
  const handleActivate = () => {
    if (isInteractive) onClick(card.id);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isInteractive) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handleActivate();
    }
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    if (onRightClick) {
      e.preventDefault();
      onRightClick(card);
    }
  };
  const getCategoryColor = () => {
    if (categoryColors && card.category in categoryColors) {
      return categoryColors[card.category];
    }
    return "#3f7fa6"; // fallback color
  };

  const categoryColor = getCategoryColor();

  return (
    <div
      className={`${styles.card} ${isSelected ? styles.selected : ""} ${
        !isInteractive ? styles.nonInteractive : ""
      }`}
      tabIndex={isInteractive ? 0 : -1} 
      role={isInteractive ? "button" : "presentation"}
      aria-pressed={isSelected}
      onClick={handleActivate}
      onKeyDown={handleKeyDown}
      onContextMenu={handleContextMenu}
    >
      <div className={`${styles.cardInner} ${isFlipped ? styles.flipped : ""}`}>
        {/* Front */}
        <div 
          className={styles["card-front"]}
          style={{
            background: hidden 
              ? undefined 
              : `linear-gradient(to bottom, ${categoryColor}, #f4f7f8, ${categoryColor})`
          }}
        >
          {hidden ? (
            <div className={styles.opponentsFront}>
              <div className={styles.hiddenQuestionMark}>?</div>
            </div>
          ) : (
            <>
              {canFlip && (
                <img
                  src="/Images/repeat.png"
                  alt="flip hint"
                  className={styles.repeatIcon}
                />
              )}
              <div
                className={styles.infoIconWrapper}
                onClick={(e) => {
                  e.stopPropagation();
                  if (onRightClick) onRightClick(card);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    e.stopPropagation();
                    if (onRightClick) onRightClick(card);
                  }
                }}
              >
                <img
                  src="/Images/info.png"
                  alt="info icon"
                  className={styles.infoIcon}
                />
              </div>

              <img
                src={
                  card.icon ||
                  "https://www.qualtrics.com/m/assets/wp-content/uploads/2023/07/focus-group-5-people-en.webp"
                }
                className={styles["card-img-top"]}
                alt={card.title}
              />
              <div className={styles["card-body"]}>
                <h5 className={styles["card-title"]}>{card.title}</h5>
                <p className={styles["card-text"]}>{card.category}</p>
              </div>
            </>
          )}
        </div>

        {/* Back */}
        <div className={styles["card-back"]}>
          {hidden ? (
            <div className={styles.opponentsBack}>
              <div className={styles.redX}>✖</div>
            </div>
          ) : (
            <div className={styles["card-back-text"]}>
              <div>GUESS</div>
              <div className={styles.which}>WHICH</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CardComponent;

