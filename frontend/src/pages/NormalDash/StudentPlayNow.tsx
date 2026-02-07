// /src/Student/StudentPlayNow.tsx
import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import RiseIn from "../../components/UI/RiseIn";
import { RefreshButton } from "../../components/UI/TeacherComponents";
import { Action, ActionPrimary } from "../../components/NormalDash/NormalUI";
import api from "../../lib/http";

/* =========================================================
   ========================================================= */
type ApiLobby = {
  cap: number;
  classroom_id: string;
  code: string;
  host_id: string;
  host_spec: boolean;
  id: string;
  mode: string;
  settings: Record<string, unknown> | null;
  started: boolean;
};

type ApiActiveLobbiesResponse =
  | { active_lobbies?: unknown }
  | { data?: { active_lobbies?: unknown } }
  | unknown;

// What the component actually needs to render
type Lobby = {
  id: string;
  code: string;
  mode: string;
  started: boolean;
  cap: number;
};

export type JoinLobbySuccess = { lobby_id: string };


/* =========================================================
    Safe extraction + type guard + mapper
   ========================================================= */
function isApiLobby(x: any): x is ApiLobby {
  return (
    x &&
    typeof x === "object" &&
    typeof x.id === "string" &&
    typeof x.code === "string" &&
    typeof x.mode === "string" &&
    typeof x.started === "boolean"
  );
}

function extractActiveLobbies(data: ApiActiveLobbiesResponse): ApiLobby[] {
  const root = (data as any)?.active_lobbies ?? (data as any)?.data?.active_lobbies;
  if (!Array.isArray(root)) return [];
  return root.filter(isApiLobby);
}

function mapApiToLobby(a: ApiLobby): Lobby {
  return {
    id: a.id,
    code: a.code,
    mode: a.mode,
    started: a.started,
    cap: typeof a.cap === "number" ? a.cap : Number(a.cap ?? 0),
  };
}



/* =========================================================
   Component
   ========================================================= */
export default function PlayNow({
  joinLobbyByCode,
  onOpenCreateLobby,
}: {
  joinLobbyByCode: (code: string) => Promise<JoinLobbySuccess>;
  onOpenCreateLobby: () => void;
}) {
  const [code, setCode] = useState("");
  const [joining, setJoining] = useState(false);
  const [err, setErr] = useState("");

  const [lobbies, setLobbies] = useState<Lobby[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string>("");

  const abortRef = useRef<AbortController | null>(null);
  const navigate = useNavigate();

  async function fetchLiveLobbies(signal?: AbortSignal): Promise<Lobby[]> {
    const res = await api.get<ApiActiveLobbiesResponse>("api/lobby/active", { signal });
    // Look specifically for { active_lobbies: [...] }
    const apiLobbies = extractActiveLobbies(res.data);
    // Map to the UI shape this page needs
    return apiLobbies.map(mapApiToLobby);
  }

  async function load({ isRefresh = false }: { isRefresh?: boolean } = {}) {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setError("");
    isRefresh ? setRefreshing(true) : setLoading(true);

    try {
      const list = await fetchLiveLobbies(controller.signal);
      setLobbies(list);
      // console.debug("live lobbies:", preview(list));
    } catch (e: any) {
      if (e?.name !== "CanceledError" && e?.name !== "AbortError") {
        setError(e?.response?.data?.detail || e?.message || "Failed to load.");
      }
    } finally {
      isRefresh ? setRefreshing(false) : setLoading(false);
    }
  }

  useEffect(() => {
    load();
    return () => abortRef.current?.abort();
  }, []);

  async function submitCode(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    const trimmed = code.trim();
    if (!trimmed) return setErr("Enter a code to continue.");

    setJoining(true);
    try {
      const { lobby_id } = await joinLobbyByCode(trimmed);
      if (lobby_id) navigate(`/lobby/${lobby_id}`);
      else setErr("Wrong code. Try again.");
    } catch (error: any) {
      setErr(error?.response?.data?.error || error?.message || "Wrong code.");
    } finally {
      setJoining(false);
    }
  }

  async function joinWithCodeFromList(lobbyCode: string) {
    setErr("");
    setCode(lobbyCode);
    setJoining(true);
    try {
      const { lobby_id } = await joinLobbyByCode(lobbyCode);
      if (lobby_id) navigate(`/lobby/${lobby_id}`);
      else setErr("Wrong code. Try again.");
    } catch (error: any) {
      setErr(error?.response?.data?.error || error?.message || "Wrong code.");
    } finally {
      setJoining(false);
    }
  }

  const lobbyList: Lobby[] = Array.isArray(lobbies) ? lobbies : [];

return (
  <RiseIn durationMs={1500} distancePx={60}>
    <section aria-labelledby="playnow-heading" className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
      <header className="flex items-center justify-between">
        <div>
          <h1 id="playnow-heading" className="text-3xl font-bold">Play Now</h1>
          <p className="text-sm text-slate-200/90">Play now, create game, live games</p>
        </div>
        <RefreshButton
          onClick={() => load({ isRefresh: true })}
          refreshing={refreshing || loading}
          title="Refresh"
          aria-label="Refresh Play Now"
        />
      </header>

      <div aria-live="polite" aria-atomic="true">
        {!loading && error && (
          <div className="rounded-2xl border p-4 text-red-600" role="alert">{error}</div>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {/* Join by code */}
        <section aria-labelledby="join-game-heading" className="rounded-2xl container-tw backdrop-blur-sm shadow-xl p-4">
          <h2 id="join-game-heading" className="text-xl font-semibold text-white mb-3">Join by code</h2>

          <form onSubmit={submitCode} className="relative flex w-full gap-2" noValidate>
            {/* Visible label for input (sr-only keeps layout unchanged) */}
            <label htmlFor="game-code" className="sr-only">Game code</label>
            <input
              id="game-code"
              name="game-code"
              type="text"
              inputMode="text"
              autoComplete="off"
              placeholder="Enter game code…"
              className={`flex-1 px-4 py-2.5 rounded-xl 
                          bg-white/10 border border-white/10 shadow-inner backdrop-blur-sm
                          text-white placeholder:text-white/60
                          focus:outline-none focus:ring-2 focus:ring-sky-400 focus:bg-white/20
                          transition-all duration-200
                          disabled:opacity-60 disabled:cursor-not-allowed`}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              disabled={joining}
              aria-invalid={!!err}
              aria-describedby={err ? "game-code-error" : undefined}
            />

            <ActionPrimary
              icon={null}
              label={joining ? "Joining..." : "Join"}
              onClick={submitCode as any}
              size="sm"
              disabled={joining}
              className="shrink-0"
              aria-label={joining ? "Joining game" : "Join game by code"}
            />

            {!!err && (
              <p id="game-code-error" className="absolute -bottom-6 left-0 text-sm text-rose-300" role="alert">
                {err}
              </p>
            )}
          </form>

          <ActionPrimary
            icon={null}
            label="Create a game"
            onClick={onOpenCreateLobby}
            size="sm"
            disabled={joining}
            className="mt-2 w-full"
            aria-label="Create a new game"
          />
        </section>

        {/* Live lobbies */}
        <section aria-labelledby="live-games-heading" className="rounded-2xl container-tw backdrop-blur-sm shadow-xl p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="live-games-heading" className="text-xl font-semibold text-sky-300">Live games</h2>
          </div>

          <div aria-live="polite" aria-atomic="true">
            {lobbyList.length === 0 ? (
              <div className="text-slate-300 text-sm">No live games at the moment.</div>
            ) : (
              <ul className="grid gap-3" role="list" aria-label="Available live games">
                {lobbyList.map((g) => (
                  <li
                    key={`${g.id}-${g.code}`}
                    className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 p-3 shadow"
                    role="listitem"
                    aria-label={`Game ${g.mode}, ${g.started ? "Live" : "Waiting"}, code ${g.code}`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="rounded-md bg-white/10 px-2 py-0.5 text-xs">{g.mode}</span>
                        <span className="text-white/80 text-sm">{g.started ? "Live" : "Waiting"}</span>
                        <span className="text-white/60 text-sm break-all">
                          Code: <code className="font-mono">{g.code}</code>
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Action
                        icon={null}
                        label="Copy code"
                        onClick={() => navigator.clipboard?.writeText(g.code)}
                        size="sm"
                        className="px-3"
                        disabled={joining}
                        aria-label={`Copy game code ${g.code}`}
                      />
                      <ActionPrimary
                        icon={null}
                        label={joining ? "Joining..." : "Join"}
                        onClick={() => joinWithCodeFromList(g.code)}
                        size="sm"
                        className="px-3"
                        disabled={joining}
                        aria-label={joining ? "Joining selected game" : `Join game with code ${g.code}`}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </section>
  </RiseIn>
);

}
