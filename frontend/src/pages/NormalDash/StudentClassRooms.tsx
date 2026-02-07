import { useEffect, useRef, useState } from "react";
import RiseIn from "../../components/UI/RiseIn";
import { RefreshButton, ListPanel } from "../../components/UI/TeacherComponents";
import { joinClassroomAPI, leaveClassroomAPI } from "../../lib/service";
import { api } from "../../lib/http";
import type { ClassRoomDTO } from "../types";


const btnP = `
  rounded-2xl px-4 py-2.5
  bg-gradient-to-br from-indigo-500 via-violet-600 to-fuchsia-600
  text-white shadow-md hover:shadow-lg hover:brightness-110
  transition-all duration-200
  focus:outline-none focus:ring-2 focus:ring-violet-400 focus:ring-offset-0
  border border-white disabled:opacity-60
`.trim();

/* ========================
   Page
======================== */
export default function StudentClassRooms() {
  // state
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string>("");
  const [enrolled, setEnrolled] = useState<ClassRoomDTO[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  const [joining, setJoining] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);

  // api helpers (mirrors StudentLibrary style)
  async function fetchEnrolledClassrooms(signal?: AbortSignal): Promise<ClassRoomDTO[]> {
    const res = await api.get<ClassRoomDTO[]>("/api/classrooms/enrolled", { signal });
    return res.data ?? [];
  }

  async function load({ isRefresh = false }: { isRefresh?: boolean } = {}) {
    // cancel in-flight request
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setError("");
    isRefresh ? setRefreshing(true) : setLoading(true);

    try {
      const classes = await fetchEnrolledClassrooms(controller.signal);
      setEnrolled(classes);
    } catch (e: any) {
      if (e?.name !== "CanceledError" && e?.name !== "AbortError") {
        setError(e?.response?.data?.detail || e?.message || "Failed to load.");
      }
    } finally {
      if (isRefresh) setRefreshing(false);
      else setLoading(false);
    }
  }

  useEffect(() => {
    load();
    return () => abortRef.current?.abort();
  }, []);

  // join / leave (then refresh)
  const joinByCode = async (code: string) => {
    if (!code) return;
    setJoining(code); // mark this code as joining
    try {
      await joinClassroomAPI(code);
      await load({ isRefresh: true });
    } catch (err) {
      console.error(err);
      alert("Failed to join classroom.");
    } finally {
      setJoining(null);
    }
  };

  const leaveClassroom = async (id: string) => {
    if (!id) return;
    setLeaving(id); // mark this class as leaving
    try {
      await leaveClassroomAPI(id);
      await load({ isRefresh: true });
    } catch (err) {
      console.error(err);
      alert("Failed to leave classroom.");
    } finally {
      setLeaving(null);
    }
  };

  /* ========================
    Small input for joining by code
  ======================== */
  function JoinByCode({ onSubmit }: { onSubmit: (value: string) => void }) {
    const [value, setValue] = useState("");
    const handleSubmit = (e?: React.FormEvent) => {
      e?.preventDefault();
      onSubmit(value.trim());
    };
    return (
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          placeholder="Enter game code..."
          className={`flex-1 px-4 py-2.5 rounded-xl 
                      bg-white/10 border border-white/10 shadow-inner backdrop-blur-sm
                      text-white placeholder:text-white/60
                      focus:outline-none focus:ring-2 focus:ring-sky-400 focus:bg-white/20
                      transition-all duration-200
                      disabled:opacity-60 disabled:cursor-not-allowed`}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />

        <button
          type="submit"
          disabled={value.trim() === "" || joining !== null}
          className={btnP}
        >
          {joining ? "Joining..." : "Join"}
        </button>
      </form>
    );
  }

return (
  <RiseIn durationMs={1500} distancePx={60}>
    <section aria-labelledby="classrooms-heading" className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
      <header className="flex items-center justify-between">
        <div>
          <h1 id="classrooms-heading" className="text-3xl font-bold">Classrooms</h1>
          <p className="text-sm text-slate-200">
            Join a classroom by code and manage your enrolled classes
          </p>
        </div>
        <RefreshButton
          onClick={() => load({ isRefresh: true })}
          refreshing={refreshing || loading}
          title="Refresh classrooms"
          aria-label="Refresh classrooms"
        />
      </header>

      {/* Loading / error live region */}
      <div aria-live="polite" aria-atomic="true">
        {loading && (
          <div className="rounded-2xl border p-4 bg-white" role="status">
            Loading…
          </div>
        )}
        {!loading && error && (
          <div className="rounded-2xl border p-4 text-red-600" role="alert">
            {error}
          </div>
        )}
      </div>

      {/* Content */}
      {!loading && !error && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Join a class */}
          <section aria-labelledby="join-class-heading" className="rounded-2xl container-tw backdrop-blur-sm shadow-xl p-4">
            <h2 id="join-class-heading" className="text-xl font-semibold mb-3 text-white">Join a class</h2>
            <JoinByCode onSubmit={joinByCode} />
          </section>

          {/* Enrolled classes */}
          <ListPanel<ClassRoomDTO>
            title="Enrolled Classes"
            items={enrolled}
            keyFor={(c) => c.id}
            empty={<div className="text-slate-300">You are not enrolled in any classes.</div>}
            listClassName="grid gap-2 list-none p-0 m-0"
            itemDelayMs={120}
            /* ensure ListPanel uses <ul role="list"> and wraps each renderItem in <li role="listitem"> */
            renderItem={(c) => (
              <div
                className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 p-3 shadow"
                role="listitem"
                aria-label={`Class ${c.name}`}
              >
                <div className="min-w-0 flex items-center gap-3">
                  <span className="rounded-lg bg-white/10 px-2 py-1 text-sm">{c.name}</span>
                </div>

                <button
                  type="button"
                  aria-label={`Leave class ${c.name}`}
                  aria-disabled={leaving === c.id}
                  disabled={leaving === c.id}
                  onClick={() => leaveClassroom(c.id)}
                  className={`btn-reset rounded-md px-3 py-1.5 text-sm ${
                    leaving === c.id
                      ? "bg-slate-500/60 text-white/70 cursor-not-allowed"
                      : "bg-indigo-600 hover:bg-indigo-400 text-white/90"
                  }`}
                >
                  {leaving === c.id ? "Leaving..." : "Leave"}
                </button>
              </div>
            )}
          />
        </div>
      )}
    </section>
  </RiseIn>
);

}
