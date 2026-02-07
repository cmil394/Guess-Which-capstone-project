// src/audio/useSFX.tsx
import { useCallback } from "react";

export function useSFX() {
  const play = useCallback((name: string) => {
    const audio = new Audio(`/audio/sfx/${name}.wav`);
    audio.volume = 0.6;
    audio.play().catch(() => {});
  }, []);

  return {
    cardFlip: () => play("card_flip"),
    correct: () => play("correct"),
    wrong: () => play("wrong"),
    guessRight: () => play("guess_right"),
    guessWrong: () => play("guess_wrong"),
    questionAsk: () => play("question_ask"),
    questionAnswer: () => play("question_answer"),
    win: () => play("win"),
    lose: () => play("lose"),
  };
}
