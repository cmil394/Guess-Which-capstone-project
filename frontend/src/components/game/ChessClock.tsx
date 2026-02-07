import { useEffect, useRef, useState } from "react";
import { socket } from "../../lib/socket";
import styles from "../../pages/Game.module.css";

type Side = "A" | "B";

type WireClock = {
    activePlayer: Side;
    clocks: { A: number; B: number };
    paused?: boolean;
    gameOver?: boolean;
    loser?: Side;
    preselect?: boolean;
    serverNow?: number;
    t0?: number;
    frozenAt?: { A: number | null; B: number | null };
};

type ChessClockProps = {
    onTimeExpired: (loser: Side) => void;
    timeLimit: number | null;
};

export default function ChessClock({ timeLimit, onTimeExpired }: ChessClockProps) {
    const limit = timeLimit ?? 300;
    const [myPlayerId, setMyPlayerId] = useState<Side | null>(null);
    const [display, setDisplay] = useState<Record<Side, number>>({ A: limit, B: limit });

    // These refs hold the last backend clock and the time it was received
    const backendClockRef = useRef<{ A: number; B: number }>({ A: limit, B: limit });
    const backendUpdateAtRef = useRef<number>(performance.now());
    const activeRef = useRef<Side>("A");
    const pausedRef = useRef<boolean>(true);
    const stoppedRef = useRef<boolean>(false);

    const fmt = (s: number) => {
        const x = Math.max(0, Math.floor(s));
        const mm = Math.floor(x / 60);
        const ss = (x % 60).toString().padStart(2, "0");
        return `${mm}:${ss}`;
    };

    useEffect(() => {
        backendClockRef.current = { A: limit, B: limit };
        backendUpdateAtRef.current = performance.now();
        setDisplay({ A: limit, B: limit });
    }, [limit]);

    const hardStop = (final?: { A: number; B: number }) => {
        if (stoppedRef.current) return;
        stoppedRef.current = true;
        if (final) {
            backendClockRef.current = { A: Math.max(0, final.A), B: Math.max(0, final.B) };
            backendUpdateAtRef.current = performance.now();
            setDisplay({
                A: Math.floor(final.A),
                B: Math.floor(final.B),
            });
        }
    };

    useEffect(() => {
        const onAssign = (d: { playerId: Side }) => setMyPlayerId(d.playerId);

        const onClockUpdate = (wire: WireClock) => {
            if (stoppedRef.current) return;
            if (wire.clocks && typeof wire.clocks.A === "number" && typeof wire.clocks.B === "number") {
                backendClockRef.current = { ...wire.clocks };
                backendUpdateAtRef.current = performance.now();
                setDisplay({ A: Math.floor(wire.clocks.A), B: Math.floor(wire.clocks.B) });
            }
            activeRef.current = wire.activePlayer;
            pausedRef.current = !!wire.paused;
            if (wire.gameOver) {
                const final = wire.clocks ?? backendClockRef.current;
                hardStop(final);
                if (wire.loser) onTimeExpired(wire.loser);
                return;
            }
        };

        const onGameOver = () => hardStop();
        const onWin = () => hardStop();
        const onLoss = () => hardStop();

        socket.on("assignPlayer", onAssign);
        socket.on("clockUpdate", onClockUpdate);
        socket.on("game_over", onGameOver);
        socket.on("win", onWin);
        socket.on("loss", onLoss);

        return () => {
            socket.off("assignPlayer", onAssign);
            socket.off("clockUpdate", onClockUpdate);
            socket.off("game_over", onGameOver);
            socket.off("win", onWin);
            socket.off("loss", onLoss);
        };
    }, [onTimeExpired]);

    useEffect(() => {
        if (stoppedRef.current) return;
        let raf: number;
        function animate() {
            if (stoppedRef.current) return;
            const now = performance.now();
            const elapsed = (now - backendUpdateAtRef.current) / 1000;
            const paused = pausedRef.current;
            const active = activeRef.current;
            let nextA = backendClockRef.current.A;
            let nextB = backendClockRef.current.B;
            if (!paused) {
                if (active === "A") {
                    nextA = Math.max(0, backendClockRef.current.A - elapsed);
                    // Inactive clock stays at backend value
                    nextB = backendClockRef.current.B;
                } else {
                    nextB = Math.max(0, backendClockRef.current.B - elapsed);
                    // Inactive clock stays at backend value
                    nextA = backendClockRef.current.A;
                }
            }
            setDisplay(prev => {
                const da = Math.floor(nextA);
                const db = Math.floor(nextB);
                if (da !== prev.A || db !== prev.B) {
                    return { A: da, B: db };
                }
                return prev;
            });
            raf = requestAnimationFrame(animate);
        }
        raf = requestAnimationFrame(animate);
        return () => cancelAnimationFrame(raf);
    }, []);

    if (!myPlayerId) return <p>Waiting for assignment...</p>;

    const oppId: Side = myPlayerId === "A" ? "B" : "A";
    const yourActive = activeRef.current === myPlayerId && !pausedRef.current && !stoppedRef.current;
    const oppActive = activeRef.current === oppId && !pausedRef.current && !stoppedRef.current;

    return (
        <div className={styles.chessclockContainer} aria-live="polite">
            <div className={`${styles.chessclockCard} ${yourActive ? styles.active : ""}`}>
                <h4>You</h4>
                <p className={styles.time}>{fmt(display[myPlayerId])}</p>
            </div>
            <div className={`${styles.chessclockCard} ${oppActive ? styles.active : ""}`}>
                <h4>Opponent</h4>
                <p className={styles.time}>{fmt(display[oppId])}</p>
            </div>
        </div>
    );
}
