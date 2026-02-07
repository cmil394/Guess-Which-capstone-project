import React, { useMemo } from "react";
import type { LeaderboardSnapshotDTO, UserDTO } from "../../pages/types";

type Props = {
  users: UserDTO[];
  leaderboard: LeaderboardSnapshotDTO;
};

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1) return <div className="h-8 w-8 rounded-full grid place-items-center text-sm font-bold text-[#2b1e00] bg-gradient-to-b from-yellow-300 via-yellow-400 to-yellow-500 ring-2 ring-yellow-700/40">🥇</div>;
  if (rank === 2) return <div className="h-8 w-8 rounded-full grid place-items-center text-sm font-bold text-[#1f2024] bg-gradient-to-b from-gray-200 via-gray-300 to-gray-400 ring-2 ring-gray-600/30">🥈</div>;
  if (rank === 3) return <div className="h-8 w-8 rounded-full grid place-items-center text-sm font-bold text-[#2a140a] bg-gradient-to-b from-amber-200 via-amber-300 to-amber-400 ring-2 ring-amber-700/30">🥉</div>;
  return <div className="h-8 w-8 rounded-full grid place-items-center text-sm font-bold bg-white/15 text-white ring-1 ring-white/20">{rank}</div>;
}

export default function Podium({ users, leaderboard }: Props) {
  const byId = useMemo(() => new Map(users.map(u => [u.id, u])), [users]);

  const rows = useMemo(() => {
    const ids = leaderboard.order?.length ? leaderboard.order : users.map(u => u.id);
    return ids.map((id) => {
      const u = byId.get(id);
      const e = leaderboard.entries?.[id];
      return {
        id,
        name: u?.name ?? id,
        points: e?.points ?? 0,
        wins: e?.wins ?? 0,
        losses: e?.losses ?? 0,
        games: e?.games ?? 0,
      };
    });
  }, [leaderboard, byId, users]);

  const top3 = useMemo(() => {
    const sorted = [...rows].sort((a, b) => b.points - a.points || b.wins - a.wins);
    return [sorted[1], sorted[0], sorted[2]]; // [2nd, 1st, 3rd] for visual middle-taller
  }, [rows]);

  return (
    <div className="flex-1 min-h-0 overflow-visible">
      <div className="grid grid-cols-2 gap-3 h-full min-h-0">
        {/* Leaderboard list */}
        <div className="col-span-1 flex flex-col min-h-0">
          <div className="sticky top-0 z-10 mb-2">
            <div className="bg-blue-500 border-4 rounded border-blue-700 py-3 mb-2 px-3 border-l-b-only">
              <span className="text-xl">🏁</span>
              <span className="font-andika text-white text-2xl">Final Leaderboard</span>
            </div>
            <div className="mt-2 h-px bg-white/15" />
          </div>
          <div className="user-list flex-1 min-h-0 overflow-y-auto pr-1 pb-4">
            <div className="grid grid-cols-1 gap-2.5">
              {rows.map((u, i) => {
                const rank = i + 1;
                const rowBg = rank <= 3 ? "bg-blue-900/50" : "bg-blue-900/40";
                return (
                  <div key={u.id} className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 shadow ${rowBg}`}>
                    <RankBadge rank={rank} />
                    <div className="h-10 w-10 rounded-full bg-blue-700 grid place-items-center">
                      <span aria-hidden>🤖</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-white text-base font-medium" title={u.name}>
                        {u.name}
                      </div>
                      <div className="text-white/70 text-xs">{u.wins}W-{u.losses}L • {u.games} games</div>
                    </div>
                    <div className="text-white/90 font-bold text-sm md:text-base">
                      {u.points.toLocaleString()}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Podium + placeholders */}
        <div className="col-span-1 flex flex-col min-h-0">
          <div className="rounded bg-white/8 ring-2 ring-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.15)] p-3 mb-3">
            <div className="text-white/85 font-andika text-xl mb-2">Podium</div>
            <div className="flex items-end h-[220px]">
              <div className="grid grid-cols-3 gap-3 w-full items-end">
                <PodiumBlock user={top3[0]} rank={2} height={140} />
                <PodiumBlock user={top3[1]} rank={1} height={180} />
                <PodiumBlock user={top3[2]} rank={3} height={110} />
              </div>
            </div>
          </div>

          <div className="h-full rounded bg-white/8 ring-2 ring-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.15)] p-3">
            <div className="text-white/85 font-andika text-xl mb-2">Class Highlights</div>
            <div className="grid grid-cols-3 gap-2.5">
              <PlaceholderStat label="Most Wins" />
              <PlaceholderStat label="Best Guess" />
              <PlaceholderStat label="Highest Accuracy" />
            </div>
          </div>

          <div className="mt-auto" />
        </div>
      </div>
    </div>
  );
}

function PodiumBlock({
  user,
  rank,
  height,
}: {
  user?: { name: string; points: number };
  rank: 1 | 2 | 3;
  height: number;
}) {
  if (!user) return <div />;
  return (
    <div className="text-center">
      <div className="relative flex items-end justify-center rounded-t-xl bg-blue-900/60 border border-white/10" style={{ height }}>
        <div className="absolute -top-6 left-1/2 -translate-x-1/2 h-12 w-12 rounded-full grid place-items-center bg-blue-700 ring-2 ring-white/30 text-xl">
          🤖
        </div>
        <div className="absolute bottom-2 right-2 rounded-lg bg-black/50 text-white px-2 py-0.5 font-bold">
          {rank}
        </div>
      </div>
      <div className="mt-2 text-white font-semibold">{user.name}</div>
      <div className="text-white/90 font-bold">{user.points.toLocaleString()} pts</div>
    </div>
  );
}

function PlaceholderStat({ label }: { label: string }) {
  return (
    <div className="rounded-xl bg-blue-900/30 p-3 border border-white/10 text-center">
      <div className="text-white/70 text-xs">{label}</div>
      <div className="text-white text-lg font-bold truncate">—</div>
    </div>
  );
}