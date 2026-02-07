// src/components/lobby/ArenaBoard.tsx
import React from "react";
import type { UserDTO, LeaderboardSnapshotDTO } from "../../pages/types";

type YouStats = { games?: number; wins?: number; losses?: number };

type Props = {
  users: UserDTO[];
  uid?: string | null;
  host?: UserDTO | null;
  leaderboard?: LeaderboardSnapshotDTO | null; // { order: string[]; entries: Record<userId, { points:number; wins:number; losses:number }> }
  // NEW: timer + "you" stats (optional)
  remainingMs?: number | null;
  totalMs?: number; // optional total to animate a progress bar
  youStats?: YouStats;
};

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1)
    return (
      <div
        className="h-8 w-8 shrink-0 rounded-full grid place-items-center text-sm font-bold text-[#2b1e00]
                   bg-gradient-to-b from-yellow-300 via-yellow-400 to-yellow-500 ring-2 ring-yellow-700/40"
        title="1st"
      >
        🥇
      </div>
    );
  if (rank === 2)
    return (
      <div
        className="h-8 w-8 shrink-0 rounded-full grid place-items-center text-sm font-bold text-[#1f2024]
                   bg-gradient-to-b from-gray-200 via-gray-300 to-gray-400 ring-2 ring-gray-600/30"
        title="2nd"
      >
        🥈
      </div>
    );
  if (rank === 3)
    return (
      <div
        className="h-8 w-8 shrink-0 rounded-full grid place-items-center text-sm font-bold text-[#2a140a]
                   bg-gradient-to-b from-amber-200 via-amber-300 to-amber-400 ring-2 ring-amber-700/30"
        title="3rd"
      >
        🥉
      </div>
    );
  return (
    <div
      className="h-8 w-8 shrink-0 rounded-full grid place-items-center text-sm font-bold
                 bg-white/15 text-white ring-1 ring-white/20"
      aria-label={`Rank ${rank}`}
    >
      {rank}
    </div>
  );
}

function Chip({
  children,
  tone = "slate",
}: {
  children: React.ReactNode;
  tone?: "red" | "slate" | "gold";
}) {
  const base = "px-2 py-0.5 rounded-full text-xs font-semibold";
  const toneCls =
    tone === "red"
      ? "bg-red-500/20 text-red-200 ring-1 ring-red-400/30"
      : tone === "gold"
      ? "bg-yellow-500/20 text-yellow-200 ring-1 ring-yellow-400/30"
      : "bg-white/10 text-white ring-1 ring-white/20";
  return <span className={`${base} ${toneCls}`}>{children}</span>;
}

function formatSmartSeconds(ms: number) {
  const t = Math.max(0, Math.floor(ms / 1000)); // whole seconds
  if (t >= 60) {
    const m = Math.floor(t / 60);
    const s = t % 60;
    return `${m}:${String(s).padStart(2, "0")}`; // m:ss
  }
  return `${t}s`; // under a minute: just seconds
}

function TimerCard({ ms, totalMs }: { ms?: number | null; totalMs?: number }) {
  if (ms == null || !Number.isFinite(ms)) {
    return (
      <div className="rounded-2xl bg-white/5 ring-1 ring-white/10 p-4 mb-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.15)]">
        <div className="text-white/70 text-sm">Time Remaining</div>
        <div className="mt-1 text-white/75 font-extrabold tracking-wide tabular-nums text-4xl">
          —
        </div>
      </div>
    );
  }

  const t = Math.max(0, ms);
  const crit = t <= 30_000;
  const text = formatSmartSeconds(t);
  const pct =
    typeof totalMs === "number" && totalMs > 0
      ? Math.max(0, Math.min(100, 100 - (t / totalMs) * 100))
      : null;

  return (
    <div className="rounded-2xl bg-white/5 ring-1 ring-white/10 p-4 mb-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.15)]">
      <div className="text-white/70 text-sm">Time Remaining</div>
      <div
        className={`mt-1 font-extrabold tracking-wide tabular-nums text-5xl ${
          crit ? "text-red-500" : "text-white"
        }`}
        aria-live="polite"
      >
        {text}
      </div>
      {pct !== null && (
        <div className="mt-3 h-2 rounded-full bg-white/10 overflow-hidden">
          <div
            className={`h-full ${crit ? "bg-red-400" : "bg-white/70"} transition-[width] duration-500 ease-out`}
            style={{ width: `${pct}%` }}
          />
        </div>
      )}
    </div>
  );
}

export default function ArenaBoard({
  users,
  uid,
  host,
  leaderboard,
  remainingMs,
  totalMs,
  youStats,
}: Props) {
  // Respect server-specified order; otherwise fall back to current users order.
  const order = leaderboard?.order ?? users.map((u) => u.id);
  const byId = new Map(users.map((u) => [u.id, u]));
  const displayUsers = order.map((id) => byId.get(id)).filter(Boolean) as UserDTO[];

  // derive "your" position from current list
  const youIndex = typeof uid === "string" ? displayUsers.findIndex((u) => u.id === uid) : -1;
  const yourPosition = youIndex >= 0 ? youIndex + 1 : null;

  // Build podium (top 3)
  const podium = displayUsers.slice(0, 3);
  const second = podium[1]; // left visually
  const first = podium[0];
  const third = podium[2];

  const youName = youIndex >= 0 ? displayUsers[youIndex]?.name : undefined;

  return (
    <div className="h-full flex flex-col min-h-0">
      <div className="grid grid-cols-2 gap-4 flex-1 min-h-0">
        {/* LEFT: Leaderboard column (title + podium + list) */}
        <div className="col-span-1 flex flex-col min-h-0">
          <div className="sticky top-0 z-10 mb-3">
            <div className="flex bg-blue-500 justify-left border-4 rounded border-blue-700 py-3 mb-2 px-3 border-l-b-only">
              <div>
                <span className="text-xl" aria-hidden>🏆</span>
                <span className="font-andika text-white text-2xl ml-1">Leaderboard</span>
              </div>
            </div>
            <div className="mt-2 h-px bg-white/15" />
          </div>

          {/* Podium */}
          {displayUsers.length > 0 && (
            <div className="rounded-2xl bg-white/5 ring-1 ring-white/10 p-4 mb-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.15)]">
              <div className="grid grid-cols-3 gap-3 items-end text-center">
                {/* 2nd */}
                <div className="flex flex-col items-center">
                  {second ? (
                    <>
                      <div
                        className="w-full rounded-t-xl bg-gradient-to-b from-slate-200/90 to-slate-400/70 ring-1 ring-white/20"
                        style={{ height: 110 }}
                        title={`${second.name} (2nd)`}
                      />
                      <div className="mt-2 text-white/90 text-sm truncate w-full">
                        {second.name}
                      </div>
                      <RankBadge rank={2} />
                    </>
                  ) : (
                    <div className="h-[110px]" />
                  )}
                </div>

                {/* 1st (tallest) */}
                <div className="flex flex-col items-center">
                  {first ? (
                    <>
                      <div
                        className="w-full rounded-t-xl bg-gradient-to-b from-yellow-300/90 to-yellow-500/70 ring-1 ring-yellow-700/30"
                        style={{ height: 150 }}
                        title={`${first.name} (1st)`}
                      />
                      <div className="mt-2 text-white text-base font-semibold truncate w-full">
                        {first.name}
                      </div>
                      <RankBadge rank={1} />
                    </>
                  ) : (
                    <div className="h-[150px]" />
                  )}
                </div>

                {/* 3rd */}
                <div className="flex flex-col items-center">
                  {third ? (
                    <>
                      <div
                        className="w-full rounded-t-xl bg-gradient-to-b from-amber-200/90 to-amber-400/70 ring-1 ring-amber-700/30"
                        style={{ height: 90 }}
                        title={`${third.name} (3rd)`}
                      />
                      <div className="mt-2 text-white/90 text-sm truncate w-full">
                        {third.name}
                      </div>
                      <RankBadge rank={3} />
                    </>
                  ) : (
                    <div className="h-[90px]" />
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Scrollable list */}
          <div className="flex-1 min-h-0 overflow-y-auto pr-1 pb-3">
            <div className="grid grid-cols-1 gap-3">
              {displayUsers.map((u, i) => {
                const rank = i + 1;
                const isYou = uid === u.id;
                const isHost = host?.id === u.id;
                const rowCls = isYou
                  ? "bg-red-900/35 ring-1 ring-red-300/20"
                  : rank <= 3
                  ? "bg-blue-900/50 ring-1 ring-white/10"
                  : "bg-blue-900/40 ring-1 ring-white/10";

                const entry = leaderboard?.entries?.[u.id];

                return (
                  <div
                    key={u.id}
                    className={`flex items-center gap-3 rounded-xl px-4 py-3 shadow ${rowCls}`}
                  >
                    <RankBadge rank={rank} />

                    <div
                      className={`h-10 w-10 rounded-full bg-blue-700 grid place-items-center ${
                        isYou ? "ring-2 ring-red-300/70" : "ring-0"
                      }`}
                    >
                      <span aria-hidden>🤖</span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="truncate text-white text-lg font-medium" title={u.name}>
                        {u.name}
                      </div>
                      <div className="flex gap-2 mt-0.5">
                        {isYou && <Chip tone="red">you</Chip>}
                        {isHost && <Chip tone="gold">host 👑</Chip>}
                      </div>
                    </div>

                    {entry && (
                      <div className="text-right text-white/80 text-sm">
                        <div>
                          <span className="opacity-70">Pts</span>{" "}
                          <strong>{entry.points}</strong>
                        </div>
                        <div className="opacity-80">
                          {entry.wins}W-{entry.losses}L
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIGHT: Timer + "You" panel */}
        <div className="col-span-1 min-h-0 pt-3">
          <TimerCard ms={remainingMs ?? undefined} totalMs={totalMs} />

          <div className="rounded-2xl bg-white/5 ring-1 ring-white/10 p-4 flex flex-col shadow-[inset_0_1px_0_rgba(255,255,255,0.15)]">
            <div className="text-white/90 font-andika text-2xl mb-3">
              🤖 {youName ?? "—"}
            </div>

            <div className="rounded-xl bg-blue-900/40 p-4 ring-1 ring-white/10 mb-3">
              <div className="text-white/70 text-sm">Current Position</div>
              <div className="text-white text-5xl font-extrabold leading-tight">
                {yourPosition ?? "—"}
                {typeof yourPosition === "number" && (
                  <span className="text-white/60 text-lg align-top ml-1">/{users.length}</span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl bg-blue-900/30 p-3 ring-1 ring-white/10">
                <div className="text-white/70 text-xs">Games</div>
                <div className="text-white text-2xl font-bold">{youStats?.games ?? "—"}</div>
              </div>
              <div className="rounded-xl bg-blue-900/30 p-3 ring-1 ring-white/10">
                <div className="text-white/70 text-xs">Wins</div>
                <div className="text-white text-2xl font-bold">{youStats?.wins ?? "—"}</div>
              </div>
              <div className="rounded-xl bg-blue-900/30 p-3 ring-1 ring-white/10">
                <div className="text-white/70 text-xs">Losses</div>
                <div className="text-white text-2xl font-bold">{youStats?.losses ?? "—"}</div>
              </div>
            </div>

            <div className="mt-auto" />
          </div>
        </div>
      </div>
    </div>
  );
}