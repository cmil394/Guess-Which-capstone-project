import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useParams, useLocation, useNavigate } from "react-router-dom";
import { useMusic } from "../audio/MusicProvider";

import CardComponent from "../components/game/CardComponent";
import GameBoard from "../components/game/GameBoard";
import ChessClock from "../components/game/ChessClock";
import ChatWindow from "../components/game/ChatWindow";
import PostGameScreen from "../components/game/PostGameScreen";
import type { Card } from "../components/game/GameBoard";
import { socket } from "../lib/socket";
import { api } from "../lib/http";
import { getAuth } from "firebase/auth"; 
import type { BoardAck, BoardState, UserDTO, ModerationOutcome } from "./types";

import styles from "./Game.module.css";
import { useSFX } from "../audio/useSFX";
import VolumeControl from "../components/VolumeControl";




/* --- Helpers for shuffling Opponent board --- */
// Fisher–Yates shuffle using an optional RNG
function shuffle<T>(arr: T[], rng: () => number = Math.random): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Tiny seeded RNG (mulberry32)
function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type PlayerId = "A" | "B";

type ChatEntry = {
  q: string
  a?: string
  user?: UserDTO | { name: string }
  time: string
  kind?: "qa" | "mod" | "sys"
}

const Game = () => {
  // User Authentication
  const { gameId } = useParams<{ gameId: string }>();

  // GameBoard generation
  const [board, setBoard] = useState<BoardState>({ rows: 0, cols: 0, cards: [] });
  
  // Gameplay and UI
  const [myTurn, setMyTurn] = useState(false);
  const [oppSelected, setOppSelected] = useState(false);
  const [selectedCard, setSelectedCard] = useState<Card | null>(null);
  const [confirmedCard, setConfirmedCard] = useState<Card | null>(null);
  const [question, setQuestion] = useState("");
  const [flippedCards, setFlippedCards] = useState<string[]>([]);
  const [oppFlipped, setOppFlipped] = useState<string[]>([]);
  const [mustAnswer, setMustAnswer] = useState(false);
  const [history, setHistory] = useState<ChatEntry[]>([]);
  const [isGuessMode, setIsGuessMode] = useState(false);
  const [finalGuess, setFinalGuess] = useState<string | null>(null);
  const [inspectCard, setInspectCard] = useState<Card | null>(null);
  const [clockTimelimit, setClockTimeLimit] = useState<number | null>(null);
  const [showForfeitPopup, setShowForfeitPopup] = useState(false);
  // set time limit only once per mount; avoid reset on reconnect
  const limitSetRef = useRef(false);
  const [myUserId, setMyUserId] = useState<string | null>(null);
  const [myPlayerId, setMyPlayerId] = useState<PlayerId | null>(null);
  const [showPostGame, setShowPostGame] = useState(false);
  const [opponentCard, setOpponentCard] = useState<Card | null>(null);
  const [oppDisconnected, setOppDisconnected] = useState(false);
  const [oppDisconnectTimer, setOppDisconnectTimer] = useState<number | null>(null);
  const [gameOver, setGameOver] = useState(false);
  const [win, setWin] = useState(false);
  const [interrupted, setInterrupted] = useState(false);
  const [myPenalties, setMyPenalties] = useState(0); 
  const [oppPenalties, setOppPenalties] = useState(0); 
  const [maxPenalties, setMaxPenalties] = useState<number>(0);
  const [categoryColors, setCategoryColors] = useState<Record<string, string>>({});
  const navigate = useNavigate();
  const { playBgm, stopBgm } = useMusic();
  const location = useLocation();
  const auth = getAuth();
  const sfx = useSFX();

  // Keep a ref to the latest board so event handlers can resolve cards by id
  const boardRef = useRef(board);

  // Stable per game/opponent (seeded shuffle)
  const oppSeed = useMemo(() => {
    const s = `${gameId}:opp`;
    return Array.from(s).reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 0);
  }, [gameId]);

  const oppCards = useMemo(
    () => shuffle(board.cards, mulberry32(oppSeed)),
    [board.cards, oppSeed]
  );

  // Helper to fire sockets outside of useEffects (queues until connected)
  const emit = useCallback((event: string, payload?: any, ack?: (...args: any[]) => void) => {
    const send = () => {
      if (ack) socket.emit(event, payload, ack);
      else socket.emit(event, payload);
    };
    if (socket.connected) send();
    else socket.once("connect", send);
  }, []);

  // Keep a per-game client sequence that only increases while in this game tab.
  const clientSeqRef = useRef<{ [gid: string]: number }>({});

  // Helper: next seq for this game
  function nextSeq(gid: string) {
    const cur = clientSeqRef.current[gid] ?? 0;
    const nxt = cur + 1;
    clientSeqRef.current[gid] = nxt;
    return nxt;
  }

  // emit with ack, attaching _seq for write ops
  const emitAck = useCallback(<T = any>(event: string, payload?: any, isWrite = false) => {
    return new Promise<T>((resolve) => {
      const body = isWrite ? { ...(payload || {}), _seq: nextSeq(String((payload || {}).game_id ?? gameId)) } : payload;
      const send = () => socket.emit(event, body, (ack: any) => resolve(ack as T));
      if (socket.connected) send();
      else socket.once("connect", send);
    });
  }, [socket, gameId]);

  useEffect(() => {
    if (!gameId) return;

    if (!socket.connected) socket.connect();

    // mark first-time init so we don't reset on reconnect
    const didInitRef = { current: false };

    let board_made = false;

    const RequestBoard = async () => {
      const user_token = await auth.currentUser?.getIdToken(false).catch(() => undefined);
      if(!user_token){
        console.warn("User token could not be authenticated.")
        return
      }

      const payload = { game_id: gameId, token: user_token };
      socket.emit("hello", payload, (ack: { ok: boolean; error?: string }) => {
        if (!ack?.ok) {
          console.error("hello failed:", ack?.error);
          return;
        }
        socket.emit("make_board", { game_id: gameId }, (ack: BoardAck & {
          activePlayer?: "A" | "B";
          clocks?: { A: number; B: number };
          paused?: boolean;
          my_selected_id?: string;
          max_penalties?: number;
        }) => {
          console.log("make_board response:", ack);
          if (board_made) return;

          if (ack.ok) {
            setBoard(ack.board);
            if (ack.board?.category_colors) {
              setCategoryColors(ack.board.category_colors);
            }
            if (ack.my_turn != null) setMyTurn(ack.my_turn);
            if (ack.clockSeconds && !limitSetRef.current) {
              setClockTimeLimit(ack.clockSeconds);
              limitSetRef.current = true;
            }
            if (ack.me) setMyUserId(ack.me.id);
            if (ack.opp_selected) setOppSelected(true);
            // Restore my confirmed card from server snapshot
            const mySel = ack.my_selected_id ?? (ack.me as any)?.selected_id;
            if (mySel) {
              const card = (ack.board?.cards || []).find((c: any) => c.id === mySel) || null;
              setConfirmedCard(card);
              setSelectedCard(null);
            }
            if (ack.max_penalties != null) {
              setMaxPenalties(ack.max_penalties);
            }
            // Only clear penalty counters on first load, not on reconnect
            if (!didInitRef.current) {
              setMyPenalties(0);
              setOppPenalties(0);
              didInitRef.current = true;
            }
          } else {
            console.error(ack.error);
          }
        });
      });
    };

    const onAssignPlayer = ({ playerId }: { playerId: PlayerId }) => {
      setMyPlayerId(playerId);
    };

    // Opp selected a card
    const onOppSelected = () => {
      setOppSelected(true);
      console.log("Opponent has selected a card.");
    };

    // Opponent flipped a card on their board
    const onOppToggle = ({ card_id, flipped }: { card_id: string; flipped?: boolean }) => {
      console.log("Opponent just flipped a card!");
      setOppFlipped(prev => {
        if (flipped === true) return prev.includes(card_id) ? prev : [...prev, card_id]; // set ON
        if (flipped === false) return prev.filter(c => c !== card_id); // set OFF
        // fallback: single event without boolean to toggle once
        return prev.includes(card_id) ? prev.filter(c => c !== card_id) : [...prev, card_id];
      });
    };

    const onAnswerQuestion = ({ question, user }: { question: string; user: UserDTO }) => {
      console.log("Question received. Must answer!");
      sfx.questionAsk();
      setHistory(prev => [...prev, { q: question, user, time: new Date().toISOString(), kind: "qa" }]);
      setMustAnswer(true);
    };

    const onAnswer = ({ answer }: { answer: string }) => {
      sfx.questionAnswer();
      const norm = (() => {
        const s = String(answer ?? "").trim().toLowerCase();
        if (s.startsWith("y")) return "yes";
        if (s.startsWith("n")) return "no";
        return s.replace(/^→\s*/i, "");
      })();
      // Attach only to the most recent unanswered question entry
      setHistory((prev) => {
        const next = [...prev];
        for (let i = next.length - 1; i >= 0; i--) {
          const e = next[i];
          if (e.kind === "qa" && typeof e.a === "undefined") {
            next[i] = { ...e, a: norm };
            return next;
          }
        }
        return prev; // no unanswered question found; ignore
      });
    };

    const onPassTurn = ({ my_turn }: { my_turn: boolean }) => {
      setMyTurn(my_turn);
      console.log(my_turn ? "This is my turn." : "This is not my turn.");
    };

    // Helper to resolve a Card from payload (supports either opponent_card_id or opponent_card with id)
    const resolveOpponentCard = (payload: any): Card | null => {
      // If full card object provided, prefer it
      if (payload?.opponent_card && (payload.opponent_card as any).id) {
        const id = (payload.opponent_card as any).id as string;
        return boardRef.current.cards.find(c => c.id === id) || (payload.opponent_card as Card);
      }
      // Otherwise, look up by id
      const id = payload?.opponent_card_id as string | undefined;
      if (!id) return null;
      return boardRef.current.cards.find(c => c.id === id) || null;
    };

    const onWin = (data: { opponent_card_id?: string; opponent_card?: Partial<Card> }) => {
      sfx.win();
      setWin(true);
      setGameOver(true);
      setOpponentCard(resolveOpponentCard(data));
      setOppDisconnected(false);
      setOppDisconnectTimer(null);
      console.log("This player has won!", data);
    };

    const onLoss = (data: { opponent_card_id?: string; opponent_card?: Partial<Card> }) => {
      sfx.lose();
      setWin(false);
      setGameOver(true);
      setOpponentCard(resolveOpponentCard(data));
      setOppDisconnected(false);
      setOppDisconnectTimer(null);
      console.log("This player has lost!", data);
    };

    const onGameOver = ({winner_id, loser_id, reason
    }: { winner_id?: string; loser_id?: string; reason?: string;
    }) => {
      setGameOver(true);
      const isForfeit = reason === "forfeit" || (!reason && !!loser_id && !winner_id);
      if (isForfeit && myUserId) {
        const iWon = myUserId === winner_id;
        setWin(iWon);
        setHistory((prev) => [
          ...prev,
          {
            q: iWon
              ? "Your opponent has forfeited the game."
              : "You have forfeited the game.",
            user: { name: "System" },
            time: new Date().toISOString(),
          },
        ]);
      }
      setOppDisconnected(false);
      setOppDisconnectTimer(null);
      console.log("Game over (room broadcast). Winner:", winner_id);
    };

    const onOppDisconnected = () => {
      setOppDisconnected(true);
      setOppDisconnectTimer(30); // countdown handled by a separate effect below
    };

    const onForceStop = (_payload?: any) => {
      setInterrupted(true);
      setGameOver(true); // block normal flows
      setOppDisconnected(false);
      setOppDisconnectTimer(null);
    };

    // Moderation verdict -> update chat and penalties
    const onAnswerModerated = (payload: ModerationOutcome) => {
      const isMe = !!myUserId && payload.user?.id === myUserId;
      const answererName = payload.user?.name || (isMe ? "You" : "Opponent");
      const questionText = payload.question;
      const answerText = payload.answer; // "yes" or "no"
      const oppositeAnswer = answerText === "yes" ? "no" : answerText === "no" ? "yes" : "unknown";
      let message: string = "";

      // Play sound and update penalties
      if (payload.penalty) sfx.wrong();
      // Update penalty counters
      if (payload.penalty) {
        if (isMe) setMyPenalties((p) => p + 1);
        else setOppPenalties((p) => p + 1);
      }
      const correct = payload.correct;
      const isStrongAnswer = payload.mod_decision === "yes" || payload.mod_decision === "no";
      const isUncertain = payload.mod_decision === "uncertain";
      if (isUncertain) {
        message = `Moderator is too uncertain and is unable to make a judgement on '${questionText}'.`;
      } else if (!correct && isStrongAnswer) {
        message = `Moderator disagrees with ${answererName} and asserts that the answer to '${questionText}' is '${oppositeAnswer}'. Penalty is applied to ${answererName}.`;
      } else if (!correct && !isStrongAnswer) {
        message = `Moderator disagrees with ${answererName} and believes that '${oppositeAnswer}' is likely the answer to '${questionText}'.`;
      } else if (correct && !isStrongAnswer) {
        message = `Moderator agrees with ${answererName} and believes that '${answerText}' is likely the answer to '${questionText}'.`;
      } else if (correct && isStrongAnswer) {
        message = `Moderator agrees with ${answererName} and is confident that '${answerText}' is the correct response to '${questionText}'.`;
      } else {
        message = `Moderator made an unknown decision (${payload.mod_decision}) for '${questionText}'.`;
      }

      setHistory((prev) => [
        ...prev,
        {
          q: message,
          user: { name: "Moderator" },
          time: new Date().toISOString(),
          kind: "mod",
        },
      ]);
    };

    // Request board immediately if already connected; otherwise on first connect
    if (socket.connected) {
      RequestBoard();
    } else {
      socket.once("connect", RequestBoard);
    }

    // Mount sockets
    socket.on("assignPlayer", onAssignPlayer);
    socket.on("opp_selected", onOppSelected);
    socket.on("opp_toggle", onOppToggle);
    socket.on("answer_question", onAnswerQuestion);
    socket.on("answer", onAnswer);
    socket.on("pass_turn", onPassTurn);
    socket.on("win", onWin);
    socket.on("loss", onLoss);
    socket.on("game_over", onGameOver);
    socket.on("opp_disconnected", onOppDisconnected);
    socket.on("force_stop", onForceStop);
    socket.on("answer_moderated", onAnswerModerated);

    // Cleanup/Dismount sockets
    return () => {
      board_made = true;
      socket.off("connect", RequestBoard);
      socket.off("assignPlayer", onAssignPlayer);
      socket.off("opp_selected", onOppSelected);
      socket.off("opp_toggle", onOppToggle);
      socket.off("answer_question", onAnswerQuestion);
      socket.off("answer", onAnswer);
      socket.off("pass_turn", onPassTurn);
      socket.off("win", onWin);
      socket.off("loss", onLoss);
      socket.off("game_over", onGameOver);
      socket.off("opp_disconnected", onOppDisconnected);
      socket.off("force_stop", onForceStop);
      socket.off("answer_moderated", onAnswerModerated);
    };
  }, [gameId, myUserId]);
  
  const chatHistoryRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (chatHistoryRef.current) {
      chatHistoryRef.current.scrollTop = chatHistoryRef.current.scrollHeight;
    }
  }, [history]);

  // Countdown for opponent disconnect overlay (centralized and self-cleaning)
  useEffect(() => {
    if (!oppDisconnected || oppDisconnectTimer == null) return;
    const id = window.setInterval(() => {
      setOppDisconnectTimer(prev => (prev == null || prev <= 1 ? null : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [oppDisconnected, oppDisconnectTimer]);

  useEffect(() => {
    const onGuessResult = ({
      user,
      card_id,
      correct,
    }: {
      user: UserDTO;
      card_id: string;
      correct: boolean;
    }) => {
      const card = boardRef.current.cards.find((c) => c.id === card_id);
      const cardTitle = card ? card.title : card_id;
      const isMe = !!myUserId && user.id === myUserId;

      if (correct) sfx.guessRight();
      else sfx.guessWrong();

      const line = `Guessed "${cardTitle}" → ${correct ? "Correct!" : "Wrong"}`;
      setHistory((prev) => [
        ...prev,
        { q: line, user: isMe ? { name: "You" } : user, time: new Date().toISOString(), kind: "sys" },
      ]);
    };

    socket.on("guess_result", onGuessResult);
    return () => {
      socket.off("guess_result", onGuessResult);
    };
  }, [myUserId]);

  function ForfeitButton({
    onClick,
    showPopup,
    confirmForfeit,
    cancelForfeit,
  }: {
    onClick: () => void;
    showPopup: boolean;
    confirmForfeit: () => void;
    cancelForfeit: () => void;
  }) {
    return (
      <div className={styles.forfeitWrapper} style={{ marginTop: "0.5rem" }}>
        <button className={styles.forfeitButton} onClick={onClick}>
          Forfeit
        </button>

        {showPopup && (
          <div className={styles.popupOverlay2}>
            <div className={styles.popup2}>
              <p>Are you sure you want to forfeit this game?</p>
              <button onClick={confirmForfeit}>Yes</button>
              <button onClick={cancelForfeit}>No</button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Blocks back button on game page
  useEffect(() => {
    // Add dummy entry
    window.history.pushState(null, '', window.location.href);

    const handlePopState = () => {
      alert("Not allowed to return to lobby. Please forfeit if you wish to leave");
      window.history.go(1); 
    };

    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  // Handlers
  const handleCardSelect = (card: Card) => {
    if (!isGuessMode) {
      setSelectedCard(card);
    }
  };

  const handleForfeitClick = () => {
    setShowForfeitPopup(true);
  };

  const confirmForfeit = () => {
    if (!socket || !gameId || !myUserId) return;
    setGameOver(true);
    setWin(false);
    socket.emit("forfeit", { game_id: gameId });
    setShowForfeitPopup(false);
  };

  const cancelForfeit = () => {
    setShowForfeitPopup(false);
  };


  const handleConfirmSelection = useCallback(async () => {
    if (!selectedCard) return;
    const prevSelected = selectedCard;
    setConfirmedCard(selectedCard);
    setSelectedCard(null);
    playBgm().catch(() => {
      // 필요하면 토스트: "브라우저가 자동재생을 막았어요. 상단 'Enable Sound'를 눌러주세요."
    });
    const ack: any = await emitAck("select_card", { game_id: gameId, card_id: prevSelected.id }, true);
    if (!ack?.ok) {
      // rollback
      setConfirmedCard(null);
      setSelectedCard(prevSelected);
      console.error("select_card failed:", ack?.error);
    }
  }, [emitAck, gameId, selectedCard, playBgm]);

  const handleToggleCard = useCallback(
    async (id: string) => {
      sfx.cardFlip();
      // optimistic toggle
      let rolledBack = false;
      setFlippedCards((prev) => {
        const willFlipOn = !prev.includes(id);
        const next = willFlipOn ? [...prev, id] : prev.filter((c) => c !== id);
        // send and rollback if needed
        emitAck("toggle_card", { game_id: gameId, card_id: id, flipped: willFlipOn }, true).then((ack: any) => {
          if (!ack?.ok) {
            // rollback to previous state
            setFlippedCards(prev);
            rolledBack = true;
            console.error("toggle_card failed:", ack?.error);
          }
        });
        return next;
      });
    },
    [emitAck, gameId]
  );

  const handleAskQuestion = useCallback(async () => {
    if (!question.trim()) return;
    const entry: ChatEntry = { q: question, user: { name: "You" }, time: new Date().toISOString(), kind: "qa" };
    setHistory((prev) => [...prev, entry]);
    const sent = question;
    setQuestion("");
    const ack: any = await emitAck("ask_question", { game_id: gameId, text: sent }, true);
    if (!ack?.ok) {
      // rollback: remove the last entry and restore input
      setHistory((prev) => prev.slice(0, -1));
      setQuestion(sent);
      console.error("ask_question failed:", ack?.error);
    }
  }, [emitAck, gameId, question]);

  const handleAnswer = useCallback(
    async (ans: "yes" | "no") => {
      if (!mustAnswer) return;
      if (ans === "yes") {
        sfx.correct();
      } else {
        sfx.wrong();
      }
      setMustAnswer(false);
      // Optimistic: attach to the most recent unanswered question entry
      setHistory((prev) => {
        const next = [...prev];
        for (let i = next.length - 1; i >= 0; i--) {
          const e = next[i];
          if (e.kind === "qa" && typeof e.a === "undefined") {
            next[i] = { ...e, a: ans };
            return next;
          }
        }
        return prev;
      });
      const ack: any = await emitAck("send_answer", { game_id: gameId, answer: ans }, true);
      if (!ack?.ok) {
        // rollback: re-open answer and clear the last answer
        setMustAnswer(true);
        setHistory((prev) => {
          const next = [...prev];
          for (let i = next.length - 1; i >= 0; i--) {
            const e = next[i];
            if (e.kind === "qa" && typeof e.a !== "undefined") {
              const { a, ...rest } = e as any;
              next[i] = rest as ChatEntry;
              return next;
            }
          }
          return prev;
         });
        console.error("send_answer failed:", ack?.error);
      }
    },
    [emitAck, gameId, mustAnswer]
  );

  const handleStartGuess = () => {
    setIsGuessMode(true);
    setFinalGuess(null);
  };

  const handleConfirmGuess = useCallback(async () => {
    if (!finalGuess) return;
    const prevGuess = finalGuess;
    setIsGuessMode(false);
    setFinalGuess(null);
    const ack: any = await emitAck("guess_card", { game_id: gameId, card_id: prevGuess }, true);
    if (!ack?.ok) {
      // rollback UI to guessing state
      setIsGuessMode(true);
      setFinalGuess(prevGuess);
      console.error("guess_card failed:", ack?.error);
    }
  }, [emitAck, gameId, finalGuess]);

  const handleCancelGuess = () => {
    setIsGuessMode(false);
    setFinalGuess(null);
  };

  const handleTimeExpired = useCallback((loser: PlayerId) => {
    setGameOver(true);
    if (myPlayerId) {
      const didILose = loser === myPlayerId;
      setWin(!didILose);
    }
  }, [myPlayerId]);

  // Flags specifically for generating UI
  const canAskOrGuess  = myTurn && !mustAnswer;  
  const controlsEnabled = Boolean(confirmedCard && oppSelected && canAskOrGuess);
  const lastQuestion = history.length > 0 ? history[history.length - 1] : null;




  useEffect(() => {
    const handleDisconnect = () => {
      if (gameId && socket.connected) {
        socket.emit("disconnect_game", { game_id: gameId });
      }
    };

    window.addEventListener("beforeunload", handleDisconnect);
    window.addEventListener("offline", handleDisconnect);

    return () => {
      window.removeEventListener("beforeunload", handleDisconnect);
      window.removeEventListener("offline", handleDisconnect);
      handleDisconnect(); // Also emit on React unmount/navigation
    };
  }, [gameId]);

  useEffect(() => {
    const onConnect = () => {
      if (gameId) {
        socket.emit("reconnect_game", { game_id: gameId }, (ack: {
          ok: boolean;
          my_turn?: boolean;
          opp_selected?: boolean;
          my_selected_id?: string;
        }) => {
          if (!ack?.ok) return;
          if (typeof ack.my_turn === "boolean") setMyTurn(ack.my_turn);
          if (typeof ack.opp_selected === "boolean") setOppSelected(ack.opp_selected);
          if (ack.my_selected_id && boardRef.current.cards.length) {
            const card = boardRef.current.cards.find(c => c.id === ack.my_selected_id) || null;
            setConfirmedCard(card);
            setSelectedCard(null);
          }
        });
      }
    };
    socket.on("connect", onConnect);
    return () => {
      socket.off("connect", onConnect);
    };
  }, [gameId]);

  useEffect(() => {
    const handleOppReconnected = () => {
      setOppDisconnected(false);
      setOppDisconnectTimer(null);
    };

    socket.on("opp_reconnected", handleOppReconnected);

    return () => {
      socket.off("opp_reconnected", handleOppReconnected);
    };
  }, []);

  useEffect(() => {
    boardRef.current = board;
  }, [board]);

  // Persist lobbyId passed via router state so refresh still works
  useEffect(() => {
    const st = (location.state as any) ?? {};
    const lobbyFromState = typeof st?.lobbyId === "string" ? st.lobbyId : undefined;
    if (gameId && lobbyFromState) {
      sessionStorage.setItem(`game:fromLobby:${gameId}`, lobbyFromState);
    }
  }, [location.state, gameId]);

  // Read lobby id from state or sessionStorage
  const lobbyId =
    (location.state as any)?.lobbyId ??
    (gameId ? sessionStorage.getItem(`game:fromLobby:${gameId}`) ?? null : null);

  const handleExitGameToHome = useCallback(async () => {
    try {
      if (lobbyId) {
        await api.post(`/api/lobby/${lobbyId}/leave`, {});
      }
    } catch {
      // ignore; still navigate
    } finally {
      if (gameId) sessionStorage.removeItem(`game:fromLobby:${gameId}`);
      navigate("/");
    }
  }, [lobbyId, navigate, gameId]);

  const backToLobby = useCallback(() => { // NEW
    if (gameId) sessionStorage.removeItem(`game:fromLobby:${gameId}`);
    if (lobbyId) navigate(`/lobby/${lobbyId}`, { replace: true });
    else navigate("/", { replace: true });
  }, [navigate, lobbyId, gameId]);

  return (
    <div className="min-h-screen text-slate-100 relative bg-gradient-to-b from-[#15538a] via-[#122c42] to-black">
    <img
      alt=""
      className="pointer-events-none select-none fixed inset-0 h-full w-full object-cover opacity-30"
      src="/Images/background.svg"
    />
      <div className={styles.game}>
        {/* Interrupt modal */}
        {interrupted && (
          <div className={styles.overlay}>
            <div className={styles.splitModal}>
              <div className={`${styles.leftSide} ${styles.centered}`}>
                <div className={styles.resultText}>
                  <strong>Game interrupted</strong>
                  <br />
                  <span>The lobby was stopped by the host.</span>
                </div>
                <div className={styles.actions}>
                  <button className={styles.continueBtn} onClick={backToLobby}>
                    Back to Lobby
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Opponent disconnect banner/modal */}
        {oppDisconnected && !gameOver && (
          <div className={styles.overlay}>
            <div className={styles.splitModal}>
              <div className={`${styles.leftSide} ${styles.centered}`}>
                <div className={styles.resultText}>
                  <span>Opponent disconnected.</span>
                  <br />
                  <strong>
                    {oppDisconnectTimer
                      ? <>
                          Waiting for them to reconnect...
                          <br />
                          <span>({oppDisconnectTimer}s)</span>
                        </>
                      : <>
                          <span>Forfeit imminent...</span>
                        </>
                    }
                  </strong>
                </div>
                <div className={styles.actions}>
                  <span className={styles.forfeitWarning}>
                    If your opponent does not reconnect within <strong>30 seconds</strong>, you will win by forfeit.
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
        <div className={styles.mainContent}>
          {/* Left panel, main board, ask/answer/guess */}
          <div className={styles.leftPanel}>
            <div>
              <GameBoard
                rows={board.rows}
                cols={board.cols}
                cards={board.cards}
                mode={!confirmedCard ? "select" : isGuessMode ? "guess" : "play"}
                onSingleSelect={
                  !confirmedCard
                    ? handleCardSelect
                    : (isGuessMode && canAskOrGuess ? handleCardSelect : undefined)
                }
                onToggle={confirmedCard && !isGuessMode ? handleToggleCard : undefined}
                flippedIds={flippedCards}
                size="normal"
                onInspect={(card) => setInspectCard(card)}
                selectedId={
                  !confirmedCard && selectedCard
                    ? selectedCard.id
                    : isGuessMode && canAskOrGuess
                    ? finalGuess
                    : undefined
                }
                setSelectedId={
                  isGuessMode && canAskOrGuess ? setFinalGuess : undefined
                }
                categoryColors={categoryColors}
              />
            </div>
              {/* Info Banner */}
              {!confirmedCard ? (
                <div className={styles.infoBanner}>
                  <div className={styles.bannerContent}>
                    <strong>Please select your card!</strong>
                  </div>
                </div>
              ) : !oppSelected ? (
                <div className={styles.infoBanner} role="status" aria-live="polite">
                  <div className={styles.bannerContent}>
                    <div className={styles.spinner} aria-hidden="true" />
                    <strong>Waiting for opponent to select a card...</strong>
                  </div>
                </div>
              ) : (
              <div className={styles.infoBanner}>
                <div className={styles.bannerContent}>
                  {!canAskOrGuess && !mustAnswer && <div className={styles.spinner} aria-hidden="true" />}

                  {mustAnswer ? (
                    <>
                      <strong>{lastQuestion?.user?.name || "Opponent"} asks:</strong>
                      <span>"{lastQuestion?.q}"</span>
                      <div className={styles.answerButtons}>
                        <button className={styles.yesButton} onClick={() => handleAnswer("yes")}>
                          Yes
                        </button>
                        <button className={styles.noButton} onClick={() => handleAnswer("no")}>
                          No
                        </button>
                      </div>
                    </>
                  ) : !canAskOrGuess ? (
                    <>
                      <strong>Opponent’s turn.</strong>
                      <span>Please wait.</span>
                    </>
                  ) : (
                    <>
                      <strong>Your turn!</strong>
                      <span>Ask a question with the chat box.</span>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

        {/* Right panel */}
        <div className={styles.rightPanel}>
          <div className={styles.topRow}>
            {/* Timer */}
            <div className={styles.timerBox}>
              <ChessClock timeLimit={clockTimelimit} onTimeExpired={handleTimeExpired}/>
            </div>

            {/* Buttons/Moderation Strikes */}
            <div
              className={styles.actionBox}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "0.5rem",
              }}
            >
              {/* Volume Control on top */}
              <div style={{ marginBottom: "0.5rem" }}>
                <VolumeControl />
              </div>

              {/* Buttons row */}
              <div className={styles.buttonsContainer}>
                <ForfeitButton
                  onClick={handleForfeitClick}
                  showPopup={showForfeitPopup}
                  confirmForfeit={confirmForfeit}
                  cancelForfeit={cancelForfeit}
                />
                {canAskOrGuess && !mustAnswer && oppSelected ? (
                  !isGuessMode ? (
                    <button className={styles.guessButton} onClick={handleStartGuess}>
                      Guess
                    </button>
                  ) : (
                    <>
                      <button className={styles.cancelButton} onClick={handleCancelGuess}>
                        Cancel
                      </button>
                      <button
                        className={styles.confirmButton}
                        onClick={handleConfirmGuess}
                        disabled={!finalGuess}
                      >
                        Confirm
                      </button>
                    </>
                  )
                ) : (
                  <button className={styles.guessButton} disabled>
                    Guess
                  </button>
                )}
              </div>

              {/* Hearts stacked with labels */}
              <div className={styles.heartsContainer}>
                {/* My Penalties */}
                <div className={styles.heartRowContainer}>
                  <div className={styles.heartRowLabel}>My Penalties</div>
                  <div className={styles.heartRow}>
                    {Array.from({ length: maxPenalties }).map((_, i) => (
                      <span key={i} className={styles.heart}>
                        {i < maxPenalties - myPenalties ? "❤️" : "🖤"}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Opponent Penalties */}
                <div className={styles.heartRowContainer}>
                  <div className={styles.heartRowLabel}>Opponent Penalties</div>
                  <div className={styles.heartRow}>
                    {Array.from({ length: maxPenalties }).map((_, i) => (
                      <span key={i} className={styles.heart}>
                        {i < maxPenalties - oppPenalties ? "❤️" : "🖤"}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
            {/* Selected Card */}
            <div className={styles.cardInfo}>
              <h3>Your Card</h3>
              {(confirmedCard || selectedCard) && (
                <div className={styles.selectedCard}>
                  <CardComponent card={confirmedCard ? confirmedCard : selectedCard!} onClick={() => {}} canFlip = {false} categoryColors={categoryColors}/>
                </div>
              )}
              {!confirmedCard && (
                <button
                  className={styles.selectButton}
                  onClick={handleConfirmSelection}
                  disabled={!selectedCard}
                >
                  Confirm Card
                </button>
              )}
            </div>
          </div>

            {/* Penalties (simple inline styles to avoid CSS changes) */}
            {/* <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
              <div style={{ flex: 1, background: "rgba(255, 99, 71, 0.18)", border: "1px solid rgba(255,255,255,0.25)", borderRadius: 8, padding: 8, color: "#fff", textAlign: "center" }}>
                <div style={{ fontWeight: 700 }}>Your Penalties</div>
                <div style={{ fontSize: 22 }}>{myPenalties}</div>
              </div>
              <div style={{ flex: 1, background: "rgba(255, 255, 255, 0.10)", border: "1px solid rgba(255,255,255,0.25)", borderRadius: 8, padding: 8, color: "#fff", textAlign: "center" }}>
                <div style={{ fontWeight: 700 }}>Opponent</div>
                <div style={{ fontSize: 22 }}>{oppPenalties}</div>
              </div>
            </div> */}

            {/* Opponent board */}
            <div className={styles.opponentBoard}>
              <h3 className={styles.oppBoardTitle}>Opponent’s Board</h3>
              <GameBoard
                rows={board.rows}
                cols={board.cols}
                cards={oppCards}
                mode="view"
                flippedIds={oppFlipped}
                size="small"
              />
              {/* Chatbox */}
              <ChatWindow
                history={history}
                chatHistoryRef={chatHistoryRef}
                controlsEnabled={controlsEnabled}
                isGuessMode={isGuessMode}
                question={question}
                setQuestion={setQuestion}
                handleAskQuestion={handleAskQuestion}
                handleStartGuess={handleStartGuess}
                handleCancelGuess={handleCancelGuess}
                handleConfirmGuess={handleConfirmGuess}
                finalGuess={finalGuess}
              />
            </div>
          </div>
        </div>
        
        {/* Inspect Card Popup */}
        {inspectCard && (
          <div className={styles.popup} onClick={() => setInspectCard(null)}>
            <div className={styles.popupContent} onClick={(e) => e.stopPropagation()}>
              <h2 className={styles.popupTitle}>{inspectCard.title}</h2>
              <p><strong>Category:</strong> {inspectCard.category}</p>
              <p>{inspectCard.description}</p>
              <button className={styles.closeButton} onClick={() => setInspectCard(null)}>
                Close
              </button>
            </div>
          </div>
        )}

        {/* End Screen (Bootstrap modal) */}
        {gameOver && !interrupted && (
          <div className={styles.overlay}>
            <div className={styles.splitModal}>
              <div className={styles.leftSide}>
                <div className={styles.resultText}>
                  <span>You</span> <strong>{win ? "WIN!" : "LOSE."}</strong>
                </div>
                <div className={styles.actions}>
                  <button className={styles.continueBtn} onClick={() => setShowPostGame(true)}>
                    Continue
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {gameOver && !interrupted && showPostGame && (
          <PostGameScreen
            win={win}
            myCard={confirmedCard || selectedCard}
            oppCard={opponentCard}
            history={history}
            onExit={handleExitGameToHome} // <— changed
            onPlayAgain={() => {}} // fallback if no lobbyId
            lobbyId={lobbyId}
          />
        )}
      </div>
    </div>
  );
};

export default Game;