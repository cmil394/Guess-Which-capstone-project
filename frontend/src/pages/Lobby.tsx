// src/pages/Lobby.tsx
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import type { UserDTO, LobbyDTO, SettingDTO, LeaderboardSnapshotDTO, LobbyStatsSnapshot } from "./types";
import { api } from "../lib/http";
import { getAuth } from "firebase/auth";
import { socket } from "../lib/socket";
import PreviewDeckModal from "../components/modals/DeckPreview";
import InfoPanel from "../components/lobby/InfoPanel";
import ArenaBoard from "../components/lobby/ArenaBoard";
import LobbyBoard from "../components/lobby/LobbyBoard";
import Podium from "../components/lobby/Podium";
import { useConfirm } from "../components/modals/ConfirmModal";
import Loading from "../components/UI/Loading";
import { blueBtn, redBtn, orangeBtn, refreshBtn } from "../components/UI/Buttons";

const POLL_MS = 8000;              // Match Polling
const RESYNC_IDLE_MS = 15000;      // Full Fetch (when idle, or >=30s left)
const RESYNC_CRIT_MS = 3000;       // Full Fetch <30s left
const CRITICAL_MS = 30_000;


export default function Lobby() {
  const navigate = useNavigate();
  const { id = "default" } = useParams();
  const confirm = useConfirm();  // <-- Hooks must be inside the component

  const [lobby, setLobby] = useState<LobbyDTO | null>(null);
  const [settings, setSettings] = useState<SettingDTO | null>(null);
  const [users, setUsers] = useState<UserDTO[]>([]);
  const [host, setHost] = useState<UserDTO | null>(null);

  const [err, setErr] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);

  // Require at least 2 users to start
  const canStart = useMemo(() => users.length >= 2, [users.length]);

  // intervals
  const startedPollRef = useRef<number | null>(null);
  const matchPollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const statusResyncRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const resyncPeriodRef = useRef<number | null>(null);

  // countdown
  const [remainingMs, setRemainingMs] = useState<number | null>(null);
  const skewRef = useRef<number>(0); // Date.now() - server_now

  const auth = getAuth();
  const uid = auth.currentUser?.uid;

  // snapshots for Arena (leaderboard) and Lobby (stats)
  const [lbSnap, setLbSnap] = useState<LeaderboardSnapshotDTO | null>(null);
  const [statsSnap, setStatsSnap] = useState<LobbyStatsSnapshot | null>(null);
  const [finalSnap, setFinalSnap] = useState<LeaderboardSnapshotDTO | null>(null);
  // Only show Podium when the Arena has actually ended
  const [arenaEnded, setArenaEnded] = useState(false);

  // Prevent reverting from Podium back to ArenaBoard after final
  const finalizedRef = useRef(false);

  // Keep the latest lobby in a ref to avoid stale closures inside socket handlers
  const lobbyRef = useRef<LobbyDTO | null>(null);
  useEffect(() => { lobbyRef.current = lobby; }, [lobby]);

  // Keep the latest leaderboard in a ref so goToFinal can always grab it
  const lbSnapRef = useRef<LeaderboardSnapshotDTO | null>(null);
  useEffect(() => { lbSnapRef.current = lbSnap; }, [lbSnap]);

  // Derive the full lobby duration (ms) from server timestamps, fallback to game time_setting
  const arenaTotalMs = useMemo(() => {
    const endIso = lobby?.end_time_utc;
    const serverIso = lobby?.server_time_utc;
    if (endIso && serverIso) {
      const diff = Date.parse(endIso) - Date.parse(serverIso);
      if (Number.isFinite(diff) && diff > 0) return diff;
    }
    // fallback to per-game timer
    const s = settings?.time_limit;
    return typeof s === "number" && s > 0 ? s * 1000 : undefined;
  }, [lobby?.end_time_utc, lobby?.server_time_utc, settings?.time_limit]);

  // ===== API =====
  async function fetchLobby(): Promise<LobbyDTO | null> {
    try {
      const { data } = await api.get<{ lobby: LobbyDTO }>(`/api/lobby/${id}`);
      const live = data?.lobby;
      if (!live) throw new Error("Lobby not found");



      setLobby(live);

      const s: SettingDTO | undefined = (live as any)?.settings ?? (live as any)?.setting;
      setSettings(s ?? null);

      // Resolve host user (inline or via host_id)
      const inlineHostRes = await api.get<UserDTO>(`/api/users/${(live as any).host_id}`);
      setHost(inlineHostRes.data ?? null);

      return live;
    } catch (e: any) {
      const msg = e?.response?.data?.detail || e?.message || "Failed to fetch lobby";
      setErr(msg);
      return null;
    }
  }

  async function fetchUsers(): Promise<UserDTO[]> {
    try {
      const { data } = await api.get<any>(`/api/lobby/${id}/users`);
      const list: UserDTO[] = Array.isArray(data)
        ? data
        : Array.isArray(data?.users)
        ? data.users
        : [];
      setUsers(list);
      return list;
    } catch (e: any) {
      const msg = e?.response?.data?.detail || e?.message || "Failed to fetch users";
      setErr(msg);
      return [];
    }
  }

  async function refetchStatus(): Promise<LobbyDTO | null> {
    return await fetchLobby();
  }

  // ===== helpers (countdown/timers) =====
  function computeSkewMs(serverIso?: string) {
    if (!serverIso) return 0;
    return Date.now() - Date.parse(serverIso);
  }
  function remainingFromUtc(endIso?: string, skewMs = 0) {
    if (!endIso) return null;
    const endsAt = Date.parse(endIso);
    return Math.max(0, endsAt - (Date.now() - skewMs));
  }
  function stopInterval(ref: React.MutableRefObject<ReturnType<typeof setInterval> | null>) {
    if (ref.current) clearInterval(ref.current);
    ref.current = null;
  }

  function seedCountdownFromLobby(next: LobbyDTO | null) {
    // stop timers if not 'started' or missing end time
    if (!next?.started || !next.end_time_utc) {
      setRemainingMs(null);
      stopInterval(tickRef);
      stopInterval(statusResyncRef);
      resyncPeriodRef.current = null;
      return;
    }

    // update skew and initial remaining
    skewRef.current = computeSkewMs(next.server_time_utc);
    const initialRemaining = remainingFromUtc(next.end_time_utc, skewRef.current);
    setRemainingMs(initialRemaining);

    // (re)start 1s UI tick
    stopInterval(tickRef);
    const endsAt = Date.parse(next.end_time_utc);
    tickRef.current = setInterval(() => {
      const nowCorrected = Date.now() - skewRef.current;
      setRemainingMs(Math.max(0, endsAt - nowCorrected));
    }, 1000);

    // start resync interval at the idle period
    setupResyncInterval(initialRemaining);
  }

  function setupResyncInterval(remaining: number | null) {
    const period =
      remaining !== null && remaining <= CRITICAL_MS ? RESYNC_CRIT_MS : RESYNC_IDLE_MS;

    if (resyncPeriodRef.current === period) return;

    stopInterval(statusResyncRef);
    resyncPeriodRef.current = period;

    statusResyncRef.current = setInterval(() => {
      // Only refetch lobby status; users are kept in sync via sockets
      void refetchStatus();
      // void fetchUsers();  // removed to avoid polling storm
    }, period);
  }

  useEffect(() => {
    seedCountdownFromLobby(lobby);
  }, [lobby?.started, lobby?.end_time_utc, lobby?.server_time_utc]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (remainingMs === null) return;

    // Client does not handle timer, server does
    /**
    if (remainingMs === 0) {
      stopInterval(tickRef);
      stopInterval(statusResyncRef);
      resyncPeriodRef.current = null;
      stopMatchPolling();
      goToFinal();
      return;
    }
    **/

    if (remainingMs <= CRITICAL_MS) {
      setupResyncInterval(remainingMs);
    }
  }, [remainingMs]);

  // ===== started polling (server flip to started) =====
  function startStartedPolling() {
    if (startedPollRef.current) return;
    startedPollRef.current = window.setInterval(async () => {
      try {
        const status = await fetchLobby();
        // await fetchUsers(); // not needed; users updated by socket
        if (status?.started) {
          setLobby(status);
          stopStartedPolling();
          startMatchPolling();
        }
      } catch {
        /* ignore and keep polling */
      }
    }, POLL_MS);
  }
  function stopStartedPolling() {
    if (startedPollRef.current) {
      clearInterval(startedPollRef.current);
      startedPollRef.current = null;
    }
  }

  // ===== match polling =====
  function startMatchPolling() {
    if (matchPollRef.current) return;
    if (!lobby?.started) return;
    matchPollRef.current = setInterval(async () => {
      try {
        const res = await api.post(`/api/lobby/${id}/match`);
        const data = res.data;
        if (data?.lobby) setLobby(data.lobby);
        // If REST returns a game, navigate (in addition to socket path)
        const gameId = data?.game?.id ?? data?.game_id;
        if (gameId) {
          stopInterval(matchPollRef);
          navigate(`/game/${gameId}`, { replace: true, state: { lobbyId: id } });
          return;
        }
      } catch (e: any) {
        const status = e?.response?.status;
        // Stop polling if lobby ended or was removed
        if (status === 404 || status === 409 || status === 410) {
          stopInterval(matchPollRef);
          setLobby((prev) => (prev ? { ...prev, started: false, end_time_utc: undefined } : prev));
        }
        // otherwise ignore and keep polling
      }
    }, POLL_MS);
  }
  function stopMatchPolling() {
    stopInterval(matchPollRef);
  }

  // ===== lifecycle =====
  useEffect(() => {
    let mounted = true;

    (async () => {
      setErr("");
      setLoading(true);

      // 1) Initial lobby+users
      const initial = await fetchLobby();
      await fetchUsers(); // one full fetch to seed the list
      if (!mounted) return;

      // 2) Attempt join (non-fatal)
      try {
        const joinRes = await api.post(`/api/lobby/${id}/join`, {});
        if (!mounted) return;
        if (joinRes.data?.lobby) setLobby(joinRes.data.lobby);
      } catch {/* ignore */}
      if (initial?.started) startMatchPolling(); else startStartedPolling();
      setLoading(false);
    })();

    // --- SOCKETS ---
    if (!socket.connected) socket.connect();

    // helper: emit hello and wait for ACK
    const helloLobby = async () => {
      if (finalizedRef.current) return false; // nothing to do if page finalized

      const user_token = await auth.currentUser?.getIdToken(false).catch(() => undefined);
      if (!user_token) {
        //console.warn("No idToken; not sending lobby/hello");
        return false;
      }

      const payload = { lobby_id: id, token: user_token};

      return new Promise<boolean>((resolve) => {
        // use an ACK with timeout so we never hang the UI
        socket.emit("lobby/hello", payload, (ack?: { ok: boolean; error?: string }) => {
          if (ack === undefined) {
            // Socket timed out (no response from backend)
            //console.warn("lobby/hello timed out: no ack received after 5s");
            return resolve(false);
          }
          //console.log(ack)
          if (!ack?.ok) {
            //console.warn("lobby/hello failed:", ack?.error);
            return resolve(false);
          }
          resolve(true);
        });
      });
    };

    // first connect
    const onConnect = async () => {
      const ok = await helloLobby();
      if (!ok) return;
      void fetchUsers();
      void refetchStatus();
    };

    // after reconnect
    const onReconnect = async () => {
      const ok = await helloLobby();
      if (!ok) return;
      void fetchUsers();
      void refetchStatus();
    };

    function onStats(snap: any) {
      if (snap && Array.isArray(snap.order)) {
        // arena leaderboard snapshot
        setLbSnap(snap as LeaderboardSnapshotDTO);
      } else if (snap && typeof snap === "object") {
        // lobby stats map
        setStatsSnap(snap as LobbyStatsSnapshot);
      }
    }

    // host started lobby
    function onLobbyStarted(payload?: Partial<LobbyDTO>) {
      if (finalizedRef.current) return;
      setLobby((prev) =>
        prev
          ? {
              ...prev,
              started: true,
              end_time_utc: payload?.end_time_utc ?? prev.end_time_utc,
              server_time_utc: payload?.server_time_utc ?? prev.server_time_utc,
            }
          : prev
      );
      setArenaEnded(false);
      stopStartedPolling();
      startMatchPolling();
      if (!payload?.end_time_utc) void refetchStatus();
      setStarting(false);
    }

    function onLobbyError(payload?: { detail?: string }) { // <— new
      if (payload?.detail) setErr(payload.detail);
      setStarting(false);
    }

    // lobby reached its final state (server-initiated)
    function onLobbyFinal(payload?: { leaderboard?: LeaderboardSnapshotDTO; mode?: string }) {
      goToFinal(payload);
    }

    if (socket.connected) onConnect();
    socket.on("connect", onConnect);
    socket.on("reconnect", onReconnect);
    socket.on("lobby/stats", onStats);
    socket.on("lobby/started", onLobbyStarted);
    socket.on("lobby/error", onLobbyError);
    socket.on("lobby/final", onLobbyFinal);
    socket.on("arena/final", onLobbyFinal);

    // user joined: { user }
    function onUserJoined({ user }: { user: UserDTO }) {
      setUsers((prev) => {
        const exists = prev.find((u) => u.id === user.id);
        return exists ? prev : [...prev, user];
      });
    }

    // user left: { user_id, host_id }
    function onUserLeft({ user_id, host_id }: { user_id: string; host_id: string }) {
      setUsers((prev) => prev.filter((u) => u.id !== user_id));
      setHost(host_id ? { id: host_id } as UserDTO : null);
    }

    // optional: backend emits lobby/user_status with { ids: string[], status: "IN_LOBBY" | ... }
    async function onUserStatus(payload: { ids?: string[]; status?: string }) {
      const ids = payload?.ids ?? [];
      if (!ids.length) return;
      // Hydrate any missing users once
      const missing = ids.filter((id) => !users.some((u) => u.id === id));
      if (missing.length) {
        try {
          const fetched = await Promise.all(
            missing.map((id) => api.get<UserDTO>(`/api/users/${id}`).then((r) => r.data).catch(() => null))
          );
          const add = fetched.filter(Boolean) as UserDTO[];
          if (add.length) {
            setUsers((prev) => {
              const known = new Set(prev.map((u) => u.id));
              const merged = [...prev, ...add.filter((u) => !known.has(u.id))];
              return merged;
            });
          }
        } catch {
          /* ignore */
        }
      }
    }

    // host stopped lobby
    function onLobbyStopped() {
      setLobby((prev) =>
        prev ? { ...prev, started: false, end_time_utc: undefined } : prev
      );
      setArenaEnded(false);
      stopMatchPolling();
      stopStartedPolling();
    }

    // server matched this player
    function onGameFound({ game_id }: { game_id: string }) {
      navigate(`/game/${game_id}`, { replace: true, state: { lobbyId: id } });
    }

    socket.on("lobby/user_joined", onUserJoined);
    socket.on("lobby/user_left", onUserLeft);
    socket.on("lobby/user_status", onUserStatus);
    socket.on("lobby/stopped", onLobbyStopped);
    socket.on("lobby/game_found", onGameFound);

    return () => {
      mounted = false;
      stopMatchPolling();
      stopStartedPolling();
      stopInterval(statusResyncRef);
      stopInterval(tickRef);

      socket.off("connect", onConnect);
      socket.off("reconnect", onReconnect);
      socket.off("lobby/stats", onStats);
      socket.off("lobby/started", onLobbyStarted);
      socket.off("lobby/error", onLobbyError);
      socket.off("lobby/final", onLobbyFinal);
      socket.off("arena/final", onLobbyFinal);
      socket.off("lobby/user_joined", onUserJoined);
      socket.off("lobby/user_left", onUserLeft);
      socket.off("lobby/user_status", onUserStatus);
      socket.off("lobby/stopped", onLobbyStopped);
      socket.off("lobby/game_found", onGameFound);
    };
  }, [id, navigate]);

  // countdown hook: when timer hits 0, go to final automatically
  useEffect(() => {
    if (remainingMs === null || finalizedRef.current) return;
    /**
    if (remainingMs === 0) {
      // Server also emits final; keep local finalization but do not refetch afterwards
      stopInterval(tickRef);
      stopInterval(statusResyncRef);
      resyncPeriodRef.current = null;
      stopMatchPolling();
      goToFinal();
      return;
    }
    */

    if (remainingMs <= CRITICAL_MS) {
      setupResyncInterval(remainingMs);
    }
  }, [remainingMs]);

  // react to started flips from any source
  useEffect(() => {
    if (finalizedRef.current) return;
    if (lobby?.started) startMatchPolling();
    else stopMatchPolling();
  }, [lobby?.started]);

  const isHost = useMemo<boolean | null>(() => {
    if (!uid) return null;
    return host?.id === uid;
  }, [host, uid]);

  // ordered users by either leaderboard (arena AFTER start) or stats (before start)
  const isArenaMode = (lobby?.mode === "arena");
  const isArenaStarted = isArenaMode && !!lobby?.started;
  const orderedUsers = useMemo(() => {
    const byId = new Map(users.map((u) => [u.id, u]));
    if (isArenaStarted && lbSnap?.order?.length) {
      const ranked = lbSnap.order.map((id) => byId.get(id)).filter(Boolean) as UserDTO[];
      const remaining = users.filter((u) => !lbSnap.order.includes(u.id));
      return [...ranked, ...remaining];
    }
    // Before start (any mode), sort by basic lobby stats if available
    if (!isArenaStarted && statsSnap) {
      const ids = users.map(u => u.id);
      ids.sort((a, b) => {
        const sa = statsSnap?.[a] ?? { won: 0, lost: 0, game_no: 0 };
        const sb = statsSnap?.[b] ?? { won: 0, lost: 0, game_no: 0 };
        if (sb.won !== sa.won) return sb.won - sa.won;
        if (sa.lost !== sb.lost) return sa.lost - sb.lost;
        if (sa.game_no !== sb.game_no) return sa.game_no - sb.game_no;
        return a.localeCompare(b);
      });
      return ids.map(id => byId.get(id)!).filter(Boolean) as UserDTO[];
    }
    return users;
  }, [users, lbSnap, statsSnap, isArenaStarted]);

  // derive "you" stats box
  const youStats = useMemo(() => {
    if (!uid) return undefined;
    if (isArenaMode) {
      const e = lbSnap?.entries?.[uid];
      return e ? { games: e.games, wins: e.wins, losses: e.losses } : undefined;
    } else {
      const s = statsSnap?.[uid];
      return s ? { games: s.game_no, wins: s.won, losses: s.lost } : undefined;
    }
  }, [uid, isArenaMode, lbSnap, statsSnap]);

  // helper: persist final leaderboard (so PostGame can read it)
  function saveFinalSnapshot(snap?: LeaderboardSnapshotDTO | null) {
    try {
      if (!snap) return;
      sessionStorage.setItem(`arena:final:${id}`, JSON.stringify(snap));
    } catch {}
  }

  // navigate/show final depending on mode
  function goToFinal(payload?: { leaderboard?: LeaderboardSnapshotDTO; mode?: string }) {
    if (finalizedRef.current) return;
    finalizedRef.current = true;

    // Stop everything that can flip state back
    stopMatchPolling();
    stopStartedPolling();
    stopInterval(statusResyncRef);
    stopInterval(tickRef);
    resyncPeriodRef.current = null;
    setRemainingMs(null);

    const mode = payload?.mode ?? lobbyRef.current?.mode; // latest lobby, or payload
    if (mode === "arena") {
      // Prefer payload > latest lbSnap ref > keep current finalSnap
      const snap = payload?.leaderboard || lbSnapRef.current || finalSnap || null;
      setFinalSnap(snap);
      setArenaEnded(true);
      saveFinalSnapshot(snap);
      setLobby((prev) => (prev ? { ...prev, started: false, end_time_utc: undefined } : prev));
      return;
    }
    // Private (or others): just mark stopped locally
    setLobby((prev) => (prev ? { ...prev, started: false, end_time_utc: undefined } : prev));
  }
  
  // ===== actions =====
  async function handleLeave() {
    try {
      const classroomId = lobbyRef.current?.classroom_id; //NEW find latest classroom id
      const msg = classroomId
      ? "You will return to the classroom overview"
      : "You will return to the home screen";

      const ok = await confirm({
        title: "Leave lobby?",       //Modal Title
        message: msg,   //Modal Message
        confirmText: "Leave",   
        cancelText: "Stay",
      });
      if (!ok) return;                 // Do nothing on cancel

      setLoading(true);
      await api.post(`/api/lobby/${id}/leave`, {});

      navigate("/", { state: { tab: "play" }, replace: true });

    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }

  async function handleStart() {
    if (!isHost || !canStart) return;
    setStarting(true);
    try {
      if (socket.connected) {
        // sockets → require { ok: true } ack
        socket.emit("lobby/start", { room: id, uid }, (ack?: { ok?: boolean; error?: string }) => {
          if (!ack?.ok) {
            setErr(ack?.error || "Start failed (host only).");
            setStarting(false);
          }
          // on success, wait for lobby/started broadcast
        });
      } else {
        // HTTP → rely on status code only (no {ok} contract)
        const { data } = await api.post<{ game_id?: string }>(`/api/lobby/${id}/start`);
        await refetchStatus();
        if (data?.game_id) {
          stopMatchPolling();
          navigate(`/game/${data.game_id}`, { replace: true, state: { lobbyId: id } });
        }
        setStarting(false);
      }
    } catch (e: any) {
      const msg = e?.response?.data?.detail || e?.message || "Start failed (host only).";
      setErr(msg);
      setStarting(false);
    }
  }

  async function handleStop() {
    if (!isHost) return;
    try {
      if (socket.connected) {
        // sockets emits require { ok: true } ack
        socket.emit("lobby/stop", { room: id, uid }, (ack?: { ok?: boolean; error?: string }) => {
          if (!ack?.ok) setErr(ack?.error || "Stop failed (host only).");
          setStarting(false);
        });
      } else {
        // HTTP → rely on status code only
        await api.post(`/api/lobby/${id}/stop`, {});
      }
      // Wait for lobby/stopped event to flip UI
    } catch (e: any) {
      setErr(e?.response?.data?.detail || e?.message || "Stop failed (host only).");
    }
  }

  // ===== modal (preview deck) =====
  type ModalState = { id: null } | { id: "preview"; deckId: string };
  const [modal, setModal] = useState<ModalState>({ id: null });
  function openPreview() {
    const deckId = lobby?.settings?.deck?.id;
    if (!deckId || lobby?.started) return;
    setModal({ id: "preview", deckId });
  }
  function closeModal() {
    setModal({ id: null });
  }

  // ===== UI =====
  if (loading) {
    return (
      <Loading />
    );
  }

  if (err) {
    return (
      <main className="hero">
        <img className="hero-bg" src="/Images/background.svg" alt="" />
        <div className="form-frame">
          <div className="form-inner signin-layout">
            <p style={{ color: "salmon", margin: 0 }}>{err}</p>
            <div style={{ marginTop: 10 }}>
              <button className="btn-light" onClick={() => navigate("/")}>
                Back
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main
  className="h-[100dvh] box-border overflow-hidden w-full bg-no-repeat bg-cover bg-center p-4"
  style={{
    backgroundImage:
      "url('/Images/background.svg'), linear-gradient(to bottom, #6B98C5, #15538A, #122C42)",
    backgroundSize: "contain,100% 100%",
    backgroundPosition: "center,center",
    backgroundRepeat: "no-repeat,no-repeat",
  }}
>
  <section className="h-full">
    <div className="grid grid-cols-12 gap-4 h-full min-h-0">
      {/* LEFT */}
      <div className="col-span-8 backdrop-blur-sm bg-[#6B98C5]/70 rounded border-2 border-white/25 p-4 h-full min-h-0 flex flex-col border-2 border-solid border-[#FFFFFF] border-opacity-25">
        {/* This fills remaining height and can scroll if needed */}
        <div className="flex-1 min-h-0 overflow-auto">
          {/* Only show Podium once arena has ended */}
          {isArenaMode && arenaEnded && (finalSnap || lbSnap) ? (
                <Podium users={users} leaderboard={(finalSnap || lbSnap)!} />
              ) : isArenaStarted ? (
                <ArenaBoard
                  users={orderedUsers}
                  uid={uid}
                  host={host}
                  leaderboard={lbSnap}
                  remainingMs={remainingMs}
                  totalMs={arenaTotalMs} // <-- use derived total
                  youStats={youStats}
                />
              ) : (
                <LobbyBoard
                  users={orderedUsers}
                  uid={uid}
                  host={host}
                  stats={statsSnap}
                  header={
                    <div className="text-center font-bold italic font-inter text-3xl text-white/90 mb-2">
                      Waiting for {!host ? "host reassignment" : uid && host?.id === uid ? "you to start" : (host?.name || "host") + " to start"}…
                    </div>
                  }
                />
              )}
        </div>

        {/* Actions (stay pinned to bottom) */}
        <div className="mt-3 shrink-0">
          <div className=" pt-3 flex gap-3">
              {isHost && !finalSnap && (
                lobby?.started ? (
                  <button onClick={handleStop} className={redBtn}>Stop Lobby</button>
                ) : (
                  <button
                    onClick={handleStart}
                    className={orangeBtn}
                    disabled={starting || !canStart}
                    title={!canStart ? "Need at least 2 players to start" : undefined}
                  >
                    {starting ? "Starting…" : "Start Lobby"}
                  </button>
                )
              )}
              <button onClick={() => fetchUsers()} className={blueBtn}>Refresh Users</button>
              <button onClick={handleLeave} className={redBtn}>Exit Lobby</button>
            </div>
        </div>
      </div>

      {/* RIGHT */}
      <div className="col-span-4 h-full min-h-0 overflow-auto">
        <InfoPanel
            lobby={lobby}
            settings={settings}
            onPreview={openPreview}
            blueBtn={blueBtn}
          />
      </div>
    </div>
  </section>


 <PreviewDeckModal
        open={modal.id === "preview"}
        onClose={closeModal}
        deckId={modal.id === "preview" ? modal.deckId : undefined}
      />



</main>
  );
}
