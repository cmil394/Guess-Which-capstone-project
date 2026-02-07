import React, { useMemo } from "react";
import type { UserDTO, LobbyStatsSnapshot } from "../../pages/types";

type Props = {
  users: UserDTO[];
  uid?: string | null;
  host?: UserDTO | null;
  stats?: LobbyStatsSnapshot | null;
  header?: React.ReactNode;
};

function Chip({ children, tone = "slate" }: { children: React.ReactNode; tone?: "red" | "slate" | "gold" }) {
  const base = "px-2 py-0.5 rounded-full text-xs font-semibold";
  const toneCls =
    tone === "red"
      ? "bg-red-500/20 text-red-200 ring-1 ring-red-400/30"
      : tone === "gold"
      ? "bg-yellow-500/20 text-yellow-200 ring-1 ring-yellow-400/30"
      : "bg-white/10 text-white ring-1 ring-white/20";
  return <span className={`${base} ${toneCls}`}>{children}</span>;
}

export default function LobbyBoard({ users, uid, host, stats, header }: Props) {
  const order = useMemo(() => {
    if (!stats) return users.map(u => u.id);
    const scored = users.map(u => {
      const s = stats[u.id] || { won: 0, lost: 0, game_no: 0 };
      return { id: u.id, ...s };
    });
    scored.sort((a, b) => {
      if (b.won !== a.won) return b.won - a.won;
      if (a.lost !== b.lost) return a.lost - b.lost;
      if (a.game_no !== b.game_no) return a.game_no - b.game_no;
      return a.id.localeCompare(b.id);
    });
    return scored.map(s => s.id);
  }, [users, stats]);

  const byId = new Map(users.map(u => [u.id, u]));
  const displayUsers = order.map(id => byId.get(id)).filter(Boolean) as UserDTO[];

  return (
    <div className="flex-1 min-h-0 overflow-y-auto pr-1">
      {header}
      <div className="grid grid-cols-2 gap-4">
        {displayUsers.map((u) => {
          const isYou = uid === u.id;
          const isHostRow = host?.id === u.id;
          const rowCls = isYou ? "bg-red-900/35 ring-1 ring-red-300/20" : "bg-blue-900/40 ring-1 ring-white/10";
          const s = stats?.[u.id];
          return (
            <div key={u.id} className={`flex items-center gap-3 rounded-2xl px-4 py-3 shadow ${rowCls}`} title={u.name}>
              <div className={`h-10 w-10 rounded-full bg-blue-700 grid place-items-center ${isYou ? "ring-2 ring-red-300/70" : "ring-0"}`}>
                <span aria-hidden>🤖</span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-white text-lg font-medium">{u.name}</div>
                <div className="flex gap-2 mt-0.5">
                  {isYou && <Chip tone="red">you</Chip>}
                  {isHostRow && <Chip tone="gold">host 👑</Chip>}
                </div>
              </div>
              {s && (
                <div className="text-right text-white/80 text-sm">
                  <div className="opacity-80">{s.won}W-{s.lost}L</div>
                  <div className="opacity-60">{s.game_no} games</div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}