import { useEffect, useMemo, useState } from "react";
import { getAuth, onAuthStateChanged } from "firebase/auth";
import { useAuth } from "../../auth/AuthProvider";
import RiseIn from "../../components/UI/RiseIn";
import { ListPanel } from "../../components/UI/TeacherComponents";
import { AVATAR_PATHS } from "../../components/modals/Profile/AvatarPickerModal";
import { StatCard } from "../../components/UI/TeacherComponents";

import { useStudentProfile } from "../../components/auth/AuthHooks";

function readLocalAvatar(): string | null {
  try {
    const saved = localStorage.getItem("avatarSpriteIdx");
    const n = saved ? Number(saved) : NaN;
    if (!Number.isFinite(n)) return null;
    const i = Math.max(0, Math.min(AVATAR_PATHS.length - 1, n));
    return AVATAR_PATHS[i] ?? null;
  } catch { return null; }
}

export default function StudentProfile() {

  const { name, avatarUrl, initial } = useStudentProfile();

  const { avatarUrl: ctxAvatar, safeName: ctxName } = useAuth();
  const auth = getAuth();

  const [fbName, setFbName] = useState<string>(ctxName ?? "");
  const [fbPhotoURL, setFbPhotoURL] = useState<string | null>(ctxAvatar ?? null);
  const [localAvatar, setLocalAvatar] = useState<string | null>(() => readLocalAvatar());

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      const name = user?.displayName?.trim() || (user?.email ? user.email.split("@")[0] : "Student");
      setFbName(name);
      setFbPhotoURL(user?.photoURL ?? null);
    });
    return () => unsub();
  }, [auth]);

  useEffect(() => {
    const refreshLocal = () => setLocalAvatar(readLocalAvatar());
    const onVis = () => document.visibilityState === "visible" && refreshLocal();
    const onStorage = (e: StorageEvent) => { if (e.key === "avatarSpriteIdx") refreshLocal(); };
    window.addEventListener("focus", refreshLocal);
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("focus", refreshLocal);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const effectiveAvatar = useMemo(() => fbPhotoURL || localAvatar || null, [localAvatar, fbPhotoURL]);
  const effectiveName = fbName || ctxName || "Student";
  //const initial = (effectiveName?.[0] || "S").toUpperCase();

  // -------------------------
  //  Sample Data (Profile)
  // -------------------------
  const mockClasses = ["class a", "class b"];
  const mockStats = {
    wins: 18,
    losses: 7,
    total: 25,
    avgAccuracy: 78,
    recent7dGames: 6,
    streak: 3,
    hardestCards: [
      { front: "Interpretivism vs Positivism", wrongRate: 72 },
      { front: "Paradigms", wrongRate: 63 },
      { front: "Sampling", wrongRate: 58 },
    ],
  };
  const mockRecent = [
    { playedAt: new Date().toISOString(), deck: "Research Methods", result: "win", accuracy: 82 },
    { playedAt: new Date(Date.now() - 864e5).toISOString(), deck: "Ethics", result: "loss", accuracy: 64 },
    { playedAt: new Date(Date.now() - 2 * 864e5).toISOString(), deck: "Paradigms", result: "win", accuracy: 75 },
  ] as Array<{ playedAt: string; deck: string; result: "win" | "loss"; accuracy: number }>;

  const winRate = mockStats.total ? Math.round((mockStats.wins / mockStats.total) * 100) : 0;

return (
  <RiseIn durationMs={1500} distancePx={60}>
    <section aria-labelledby="profile-heading" className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
      <div className="space-y-8">
        <header>
          <h1 id="profile-heading" className="text-3xl font-bold">Profile</h1>
          <p className="text-sm text-white/60">Your performance overview at a glance</p>
        </header>

        {/* Centered Header Card */}
        <section aria-labelledby="profile-summary-heading" className="w-full max-w-xl mx-auto text-center flex flex-col items-center justify-center">
          <h2 id="profile-summary-heading" className="sr-only">Profile summary</h2>
          {effectiveAvatar ? (
            <img
              src={effectiveAvatar}
              alt={`${effectiveName}'s avatar`}
              className="w-20 h-20 rounded-full border-4 border-indigo-200 shadow-sm mb-3"
            />
          ) : (
            <span
              role="img"
              aria-label={`${effectiveName} avatar placeholder`}
              className="w-20 h-20 rounded-full bg-pink-500 text-white grid place-items-center text-3xl font-semibold mb-3"
            >
              {initial}
            </span>
          )}
          <div className="font-extrabold text-sky-300 italic text-3xl">{effectiveName}</div>
          <div className="text-sm text-white/60 mt-1" aria-label="Classes, games and wins summary">
            {mockClasses.length} classes • games • wins
          </div>
        </section>

        {/* Stat Cards */}
        <section aria-labelledby="profile-stats-heading" className="grid grid-cols-1 md:grid-cols-4 gap-4 min-w-0">
          <h2 id="profile-stats-heading" className="sr-only">Statistics</h2>
          {/* Ensure StatCard uses role="group" and (if it has a meter/progress) role="progressbar" with aria-valuenow/min/max */}
          <StatCard
            title="Win rate"
            value={`${winRate}%`}
            progress={winRate}
            subtext={`${mockStats.wins}W • ${mockStats.losses}L (${mockStats.total} games)`}
            color="bg-indigo-600"
            /* example: aria props inside StatCard's progress element:
               role="progressbar" aria-label="Win rate"
               aria-valuemin={0} aria-valuemax={100} aria-valuenow={winRate} */
          />
          <StatCard
            title="Avg. accuracy"
            value={`${mockStats.avgAccuracy}%`}
            progress={mockStats.avgAccuracy}
            color="bg-emerald-600"
          />
          <StatCard title="Games (7d)" value={mockStats.recent7dGames} subtext={`of ${mockStats.total} total`} />
          <StatCard title="Streak" value={mockStats.streak} subtext="days" />
        </section>

        {/* Lists */}
        <section aria-labelledby="recent-games-heading" className="grid grid-cols-1 lg:grid-cols-3 gap-4 min-w-0">
          <h2 id="recent-games-heading" className="sr-only">Recent games and classes</h2>

          <ListPanel
            title="Recent games"
            className="lg:col-span-2 min-w-0"
            items={mockRecent}
            keyFor={(g) => `${g.playedAt}-${g.deck}`}
            empty={<div className="text-slate-500 text-sm">No games yet</div>}
            listClassName="divide-y"
            itemClassName="py-2"
            renderItem={(g) => (
              <div className="flex items-center justify-between" role="listitem" aria-label={`Game ${g.deck} played on ${new Date(g.playedAt).toLocaleString()}`}>
                <div className="min-w-0">
                  <div className="font-medium truncate">{g.deck}</div>
                  <div className="text-xs text-slate-500">
                    <time dateTime={new Date(g.playedAt).toISOString()}>
                      {new Date(g.playedAt).toLocaleString()}
                    </time>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <span
                    className={`text-sm font-medium ${g.result === "win" ? "text-emerald-600" : "text-rose-600"}`}
                    aria-label={`Result: ${g.result}`}
                  >
                    {g.result.toUpperCase()}
                  </span>
                  <span className="text-sm text-slate-700" aria-label={`Accuracy ${g.accuracy} percent`}>
                    {g.accuracy}%
                  </span>
                </div>
              </div>
            )}
          />

          <div className="space-y-4 min-w-0">
            <ListPanel
              title="Classes"
              items={mockClasses}
              keyFor={(c) => c}
              listClassName="flex flex-wrap gap-2"
              itemClassName=""
              renderItem={(c) => (
                <span className="px-2.5 py-1 rounded-full text-xs bg-slate-100 text-slate-700 border" role="listitem" aria-label={`Class ${c}`}>
                  {c}
                </span>
              )}
            />

            <ListPanel
              title="Hardest cards"
              items={mockStats.hardestCards}
              keyFor={(c, i) => `${c.front}-${i}`}
              listClassName="space-y-1"
              itemClassName="text-sm flex items-center justify-between"
              renderItem={(c) => (
                <>
                  <span className="truncate" aria-label={`Card front ${c.front}`}>{c.front}</span>
                  <span className="text-slate-500" aria-label={`Wrong rate ${c.wrongRate} percent`}>{c.wrongRate}% wrong</span>
                </>
              )}
            />
          </div>
        </section>
      </div>
    </section>
  </RiseIn>
);

}
