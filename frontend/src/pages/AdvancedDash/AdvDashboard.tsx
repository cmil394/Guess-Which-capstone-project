import { Play, School, Spade, Gamepad2, ChartNoAxesCombined, Users, GraduationCap } from "lucide-react";
import { useNavigate } from "react-router-dom";
import CreateLobbyModal from "../../components/lobby/CreateLobby";
import { useState, useEffect } from "react";
import { useAuth } from "../../auth/AuthProvider";
import RiseIn from "../../components/UI/RiseIn";
import { addClassroomApi, addDeckApi, getMyClassroomsAPI } from "../../lib/service";
import { Card, SectionTitle, Action, ActionPrimary } from "../../components/advanced/AdvancedUI";

export default function TeacherDashboard() {

const navigate = useNavigate();
 const [open, setOpen] = useState(false);  //create lobby modal
 const [busy, setBusy] = useState(false);

 const [totalClasses, setTotalClasses] = useState<string | null>(null);
 const [totalStudents, setTotalStudents] = useState<string | null>(null);
 const [loading, setLoading] = useState(false);

 //Creation states
 const [creatingDeck, setCreatingDeck] = useState(false);
 const [creatingClassroom, setCreatingClassroom] = useState(false);

 const { user } = useAuth();

 

  async function quickCreateClassroom() {
    setBusy(true);
    setCreatingClassroom(true);
    try {
      const newClassroom = await addClassroomApi();
      navigate(`/classroom/${newClassroom.id}`, { state: { tab: "classes" } })
    } catch (e: any) {
      console.error("Failed to create classroom:", e);
      alert(e.message ?? "Error creating classroom");
    } finally {
      setCreatingClassroom(false);
      setBusy(false);
    }
  }

  async function quickCreateDeck() {
    setBusy(true);
    setCreatingDeck(true);
    try {
      const newDeck = await addDeckApi();
      navigate(`/deck/${newDeck.id}`) //navigates to new deck
    } catch (e: any) {
      console.error("Failed to create deck:", e);
      alert(e.message ?? "Error creating deck");
    } finally {
      setCreatingDeck(false); 
      setBusy(false);
    }
  }
  async function loadClassroomData() {
    setLoading(true);
    try {
      const classrooms = await getMyClassroomsAPI();

      const numClasses = classrooms.length;
      const numStudents = classrooms.reduce(
        (sum: number, classroom: any) => sum + (classroom.students?.length ?? 0),
        0
      );

      setTotalClasses(numClasses.toString());
      setTotalStudents(numStudents.toString());
    } catch (e: any) {
      console.error("Failed to get classroom data:", e);
      alert(e.message ?? "Error loading classroom data");
    } finally {
      setLoading(false);
    }
  }

    useEffect(() => {
      loadClassroomData();
    }, []);

  const tz = "Pacific/Auckland";

  // ---- mock data (tester) ----
  const weeklyOverview = [
    { day: "Mon", played: 12 },
    { day: "Tue", played: 11 },
    { day: "Wed", played: 16 },
    { day: "Thu", played: 13 },
    { day: "Fri", played: 18 },
    { day: "Sat", played: 6 },
    { day: "Sun", played: 9 },
  ];

  const recentClasses = [
    { name: "Research Methods", date: "Oct 02, 14:30", status: "Completed" },
    { name: "Ethics",            date: "Oct 01, 11:00", status: "Completed" },
    { name: "Paradigms",         date: "Sep 30, 09:20", status: "In review" },
    { name: "Statistics 101",    date: "Sep 29, 13:10", status: "Scheduled" },
  ];

  const leaderboard = [
    { name: "Maggie",   score: 98 },
    { name: "Pavan",    score: 93 },
    { name: "Maya",     score: 91 },
    { name: "Alan",     score: 88 },
    { name: "Grace",    score: 85 },
  ];

  const hardestCards = [
    { title: "Interpretivism vs Positivism", deck: "Paradigms", wrong: 72 },
    { title: "Informed Consent",             deck: "Ethics",     wrong: 58 },
    { title: "Null vs Alt Hypothesis",       deck: "Stats",      wrong: 54 },
  ];
  const maxPlayed = Math.max(...weeklyOverview.map(d => d.played), 1);

return (
  <RiseIn fade durationMs={1500} distancePx={60}>
  <div className="px-3 sm:px-6 lg:px-8 xl:px-10 2xl:px-12">
    {/*
    <div
    className="
      relative isolate overflow-hidden
      min-h-full rounded-2xl ring-4 ring-[#0b2230]/90
      bg-gradient-to-b from-[#5f24d1]/70 via-[#6d5dfc]/60 to-[#1a1c3a]
      mb-3 px-5 pb-8 pt-4
    "
  >*/}
      {/* 3) Centered, width-capped content */}
      <div className="relative  mx-auto w-full max-w-7xl px-6 lg:px-10 py-8 space-y-10">
        <div className="pb-4 border-b border-slate-300">
          <h1 className="text-3xl font-bold text-white">
            Good {getTimeOfDay()},{" "}
            {user ? (user.displayName ) : ""}
          </h1>
          <p className="text-xl text-white">
            {formatNiceDate(new Date(), tz, "en-GB")}
          </p>
        </div>

        {/* ===== 2) Quick actions ===== */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <ActionPrimary icon={<Play className="h-5 w-5" />} label="Quick Play" onClick={() => setOpen(true) } disabled={busy} />
          <Action icon={<School className="h-5 w-5" />} label={creatingClassroom ? "Creating..." : "Create a Classroom"} onClick={quickCreateClassroom} disabled={busy}/>
          <Action icon={<Spade className="h-5 w-5" />} label={creatingDeck ? "Creating..." : "Create a Deck"} onClick={quickCreateDeck} disabled={busy}/>
          <Action icon={<Gamepad2 className="h-5 w-5" />} label="Create a Setting Template" onClick={() =>
            navigate("/", {
              state: { goTo: { mode: "advanced", aTab: "templates" } },
            })
          } disabled={busy}/>
        </div>

        {/* ===== 3) KPIs ===== */}
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <Kpi
            icon={<GraduationCap className="h-4 w-4" />}
            title="Total classes"
            value={loading ? "Loading..." : totalClasses ?? "--"}
            badge={{ text: "+12% WoW", tone: "sky" }}
          />
          <Kpi
            icon={<Users className="h-4 w-4" />}
            title="Total students"
            value={loading ? "Loading..." : totalStudents ?? "--"}
            badge={{ text: "+5% WoW", tone: "emerald" }}
          />
          <Kpi
            icon={<ChartNoAxesCombined className="h-4 w-4" />}
            title="Games played"
            value="128"
            badge={{ text: "week", tone: "indigo" }}
          />
        </div>

        {/* ===== 4) Main content ===== */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left column: Weekly overview + Recent classes */}
          <div className="space-y-8 lg:col-span-2">
            {/* Weekly Overview */}
            <Card className="p-6 min-h-[360px]">
              <SectionTitle>Weekly Overview</SectionTitle>
              <p className="text-slate-500 text-sm mt-1">Games played per day</p>

              <div className="mt-6 grid grid-cols-7 gap-4">
                {weeklyOverview.map((d) => (
                  <div key={d.day} className="flex flex-col items-center">
                    <div className="w-7 h-48 rounded-lg bg-indigo-500/20 overflow-hidden relative">
                      <div
                        className="absolute bottom-0 w-full bg-indigo-500 rounded-t-lg"
                        style={{ height: `${(d.played / maxPlayed) * 100}%` }}
                        title={`${d.played} plays`}
                      />
                    </div>
                    <span className="mt-2 text-xs text-slate-600">{d.day}</span>
                  </div>
                ))}
              </div>
            </Card>

            {/* Recent Classes */}
            <Card className="p-6 h-[400px]">
              <SectionTitle>Recent Classes</SectionTitle>
              <div className="dashboard-list mt-4 h-[calc(100%-40px)] overflow-y-auto pr-2">
                <ul className=" space-y-2 ">
                  {recentClasses.map((c, i) => (
                    <li
                      key={i}
                      className="p-3 flex items-center justify-between rounded-xl border border-white/10 bg-white/5 shadow"
                    >
                      <div className="min-w-0">
                        <p className="text-white font-medium truncate">{c.name}</p>
                        <p className="text-white/70 text-sm">{c.date}</p>
                      </div>

                      <span
                        className={
                          "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ring-1 " +
                          (c.status === "Completed"
                            ? "bg-emerald-500/15 text-emerald-200 ring-emerald-400/30"
                            : c.status === "Scheduled"
                            ? "bg-sky-500/15 text-sky-200 ring-sky-400/30"
                            : "bg-amber-500/15 text-amber-200 ring-amber-400/30")
                        }
                      >
                        {c.status}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </Card>
          </div>

          {/* Right column: Leaderboard + Hardest Cards */}
          <div className="space-y-8">
            {/* Leaderboard */}
            <Card className="p-6 h-[360px] ">
              <SectionTitle>Student Leaderboard</SectionTitle>
              <div className="dashboard-list mt-4 h-[calc(100%-40px)] overflow-y-auto pr-2">
                <ol className="space-y-3">
                  {leaderboard.map((s, i) => (
                    <li key={s.name} className="flex items-center gap-3">
                      <div className="h-9 w-9 rounded-full bg-slate-800 text-white flex items-center justify-center text-sm">
                        {s.name[0]}
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center justify-between">
                          <p className="text-slate-800 font-medium">
                            {i + 1}. {s.name}
                          </p>
                          <span className="text-slate-500 text-sm">{s.score}</span>
                        </div>
                        <div className="mt-1 h-2.5 bg-indigo-500/20 rounded-full overflow-hidden">
                          <div className="h-full bg-indigo-500" style={{ width: `${s.score}%` }} />
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </Card>

            {/* Hardest Cards */}
            <Card className="p-6 h-[400px] overflow-hidden">
              <SectionTitle>Hardest Cards</SectionTitle>
              <div className="dashboard-list mt-4 h-[calc(100%-40px)] overflow-y-auto pr-2">
                <ul className="space-y-3">
                  {hardestCards.map((h, i) => (
                    <li
                      key={i}
                      className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 shadow"
                    >
                      <div className="flex items-center justify-between">
                        <p className="text-white font-medium">{h.title}</p>
                        <span className="text-indigo-200 text-sm font-semibold">{h.wrong}% wrong</span>
                      </div>
                      <p className="text-white/70 text-xs mt-1">Deck: {h.deck}</p>
                    </li>
                  ))}
                </ul>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </div>

    {/* Modals */}
    <CreateLobbyModal open={open} onClose={() => setOpen(false)} onCreated={() => {}} />
  {/*</div>*/}
  </RiseIn>
);

}

/* ---------- Reusable bits ---------- */



function Kpi({
  icon,
  title,
  value,
  badge,
}: {
  icon: React.ReactNode;
  title: string;
  value: string;
  badge?: { text: string; tone: "sky" | "emerald" | "indigo" };
}) {
  const tones: Record<string, string> = {
    sky: "bg-sky-50 text-sky-700",
    emerald: "bg-emerald-50 text-emerald-700",
    indigo: "bg-indigo-50 text-indigo-700",
  };

  return (
    <Card className="p-4 ">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-slate-500 text-sm">
          <span className="text-white">{icon}</span>
          <span>{title}</span>
        </div>
        {badge && (
          <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs ${tones[badge.tone]}`}>
            {badge.text}
          </span>
        )}
      </div>
      <div className="mt-2 text-2xl md:text-3xl font-bold text-indigo-500">{value}</div>
    </Card>
  );
}

/* ---------- date helpers (원본 로직 유지) ---------- */

function getTimeOfDay(date: Date = new Date(), timeZone?: string): "morning" | "afternoon" | "evening" {
  const hour = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hour12: false, timeZone }).format(date));
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  return "evening";
}

function formatNiceDate(date: Date = new Date(), timeZone?: string, locale: string = "en-GB"): string {
  const parts = new Intl.DateTimeFormat(locale, { weekday: "long", month: "short", day: "numeric", timeZone }).formatToParts(date);
  const weekday = parts.find((p) => p.type === "weekday")!.value;
  const dayNum = Number(parts.find((p) => p.type === "day")!.value);
  const month = parts.find((p) => p.type === "month")!.value;
  return `${weekday} ${ordinal(dayNum)} ${month}`;
}

function ordinal(n: number): string {
  if (n % 100 >= 11 && n % 100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}


/*

                  <button
                    className="h-full bg-[#BFDBFE] hover:bg-[#93C5FD]
                              border-2 border-[#93C5FD] border-solid
                              rounded-xl px-4 py-2 w-full text-white ] "
                  >
                    <div className=" flex items-center justify-center gap-2 text-slate-900">
                      <Spade className="h-6 w-6" />
                      <span className=" text-lg font-medium ">Create a Deck</span>
                    </div>
                  </button>

                  filling text
                  <p className="text-[4vw] leading-none">Test</p>

*/

