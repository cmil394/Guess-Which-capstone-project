import { useMemo, useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ChevronLeft, Pencil, Download, Link as LinkIcon, Loader2, Copy, Check, Search, RefreshCw, Trash, Play, UploadIcon, } from "lucide-react";
import { getClassroomAPI, patchClassroomAPI, deleteClassroomAPI, removeClassroomDeckAPI, getDecksAPI, attachDeckAPI,  } from "../../lib/service";
import { testHardestCards, testRecentGames, fakeFetch } from "../../test/classroomData";
import type { DeckDTO, ClassRoomDTO, ClassRoomPatch } from "../types";
import { useConfirm } from "../../components/modals/ConfirmModal";
import CreateLobbyModal from "../../components/lobby/CreateLobby";
import RiseIn from "../../components/UI/RiseIn";
import { Card, SectionTitle, Action, ActionPrimary, ActionDestructive } from "../../components/advanced/AdvancedUI";
import { Toggle, Progress, Badge,  } from "../../components/UI/TeacherComponents";
import { EditClassModal } from "../../components/modals/QuickEdit/EditClassroomModal";

import DeckAttachModal  from "../../components/modals/AttachItems/DeckAttacher";


export default function ClassroomView() {
  
  //Hooks
  const navigate = useNavigate();

  //data state
  const { id } = useParams<{ id: string }>();
  const [classroom, setClassroom] = useState<ClassRoomDTO | null>(null);
  const [recentGames, setRecentGames] = useState<typeof testRecentGames >([]);
  const [hardestCards, setHardestCards] = useState<typeof testHardestCards >([]);
  const [myDecks, setMyDecks] = useState<DeckDTO[]>([]);

  //UI state
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false);
  const [joinSaving, setJoinSaving] = useState(false);
  const [refreshing, setRefreshing] = useState({ students: false, decks: false });
  const [deleting, setDeleting] = useState(false);
  
  const isRefreshing = refreshing.students || refreshing.decks;
  const disableButtons = loading || busy || isRefreshing || joinSaving || deleting;


  const [copied, setCopied] = useState(false);
  const [studentQuery, setStudentQuery] = useState("");
  const [rowsPerPage, setRowsPerPage] = useState(5);
  const [page, setPage] = useState(0);

  const [showEdit, setShowEdit] = useState(false); //edit modal
  const [showDeckEditor, setShowDeckEditor] = useState(false);  //attach decks modal
  const [ShowApiTester, setShowApiTester] = useState(false);
  const [showCreateLobby, setshowCreateLobby] = useState(false);
  const [showDebugRaw, setShowDebugRaw] = useState(false);

  const confirm = useConfirm();
  
//testing



  const [showDeckAttach, setShowDeckAttach] = useState(false);


  //-----

  useEffect(() => {
    let cancelled = false; // prevents state updates if unmounted

    async function load() {
      setLoading(true);
      setError(null);

      if (!id) {
        // If your route always has an id, you can remove this guard.
        setError("Missing classroom id");
        setLoading(false);
        return;
      }

      try {
        // --- choose ONE of the following for the first Promise entry ---

        const [c, d, g, h] = await Promise.all([
          // REAL API (default):
          getClassroomAPI(id),
          getDecksAPI(),  //Get decks for when attaching

          // MOCK (swap in by uncommenting this line and commenting the line above):
          // fakeFetch(testClassroom, 700),

          // Other demo data (still mocked):
          fakeFetch(testRecentGames, 500),
          fakeFetch(testHardestCards, 500),
          
        ]);

        if (cancelled) return;

        setClassroom(c);
        setRecentGames(g);
        setHardestCards(h);
        setMyDecks(d ?? []);
      } catch (e: any) {
        if (!cancelled) setError(e?.message ?? "Failed to load");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [id]);
  

  /*const [classroom, setClassroom] = useState<ClassRoomDTO>(initial);*/  

  //ONLY send deck ids to backend
  const toDeckIds = (decks: (DeckDTO | string)[] = []) =>
    decks.map((d: any) => (typeof d === "string" ? d : d.id));

  const isLoaded = !!classroom && !loading && !error;
  const students = classroom?.students ?? [];   // safe array
  const decks    = classroom?.decks ?? [];      // safe array
  const joinDisabled = !isLoaded || joinSaving || busy;

  const refreshStudents = async () => {
    if (!id) return;
    setRefreshing((s) => ({ ...s, students: true }));
    try {
      const fresh = await getClassroomAPI(id);
      setClassroom((prev) =>
        prev ? { ...prev, students: fresh.students ?? [] } : fresh
      );
    } catch (e) {
      console.error(e);
    } finally {
      setRefreshing((s) => ({ ...s, students: false }));
    }
  };

  const refreshDecks = async () => {
    if (!id) return;
    setRefreshing((s) => ({ ...s, decks: true }));
    try {
      const fresh = await getClassroomAPI(id);
      setClassroom((prev) =>
        prev ? { ...prev, decks: fresh.decks ?? [] } : fresh
      );
    } catch (e) {
      console.error(e);
    } finally {
      setRefreshing((s) => ({ ...s, decks: false }));
    }
  };


  async function handleDeleteClassroom() {
      if (!id) return;
      setBusy(true);
      const ok = await confirm({
        title: "Delete Classroom?",       //Modal Title
        message: "All data inside will be deleted",   //Modal Message
        confirmText: "Delete",   
        cancelText: "Cancel",
        dangerous: true,
      });
      if (!ok) {setBusy(false); return}
      setDeleting(true);
      try {
        await deleteClassroomAPI(id);
        navigate("/", { state: { tab: "classes" } });
      } catch (e: any) {
        console.error("Failed to delete classroom:", e);
        alert(e.message ?? "Error deleting classroom");
      } finally {
        setBusy(false);
        setDeleting(false);
      }
    }

  // --- derived stats (now safe) --------------------------------
  const totals = useMemo(
    () => ({
      games: recentGames.length,
      students: students.length,
    }),
    [recentGames.length, students.length]
  );

  // --- search + pagination (now safe) --------------------------
  const filteredStudents = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    const all = q ? students.filter((s) => s.name.toLowerCase().includes(q)) : students;
    const start = page * rowsPerPage;
    return all.slice(start, start + rowsPerPage);
  }, [students, studentQuery, page, rowsPerPage]);

  const totalFiltered = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    return q ? students.filter((s) => s.name.toLowerCase().includes(q)).length : students.length;
  }, [students, studentQuery]);

  
  const attachedDecks = useMemo(() => {
  const raw = classroom?.decks ?? [];
  return raw.map((d: any) =>
    typeof d === "string" ? { id: d, name: d } : d
  );
}, [classroom?.decks]);


  const removeDeck = async (deckId: string) => {
    if (!classroom || !id || busy) return;

    // --- optimistic update
    const prevDecks = classroom.decks ?? [];
    const nextDecks = prevDecks.filter((d: any) => (typeof d === "string" ? d !== deckId : d.id !== deckId));
    setClassroom((prev) => (prev ? { ...prev, decks: nextDecks } : prev));

    setBusy(true);
    try {
      await removeClassroomDeckAPI(classroom.id, deckId); // 204 expected
      // optional but safest: reconcile with server truth
      const fresh = await getClassroomAPI(classroom.id);
      setClassroom(fresh);
    } catch (e: any) {
      console.error("Failed to remove deck:", e);
      alert(e?.message ?? "Failed to remove deck");
      // rollback on error
      setClassroom((prev) => (prev ? { ...prev, decks: prevDecks } : prev));
    } finally {
      setBusy(false);
    }
  };


  const exportStats = () => {
    if (!isLoaded) return; // barrier
    // TODO: implement real export (CSV/PDF)
    setBusy(true);
    alert("Exporting stats (CSV/PDF) – stub");
    setBusy(false);
  };

  const copyJoinCode = async () => {
    if (!classroom?.code) return; // barrier
    try {
      await navigator.clipboard.writeText(classroom.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {}
  };

  const applyPatchToCurrentClassroom = (patch: Partial<ClassRoomDTO>) => {
    setClassroom(prev => (prev ? { ...prev, ...patch } : prev));
  };

  const handlePatchClassroom = async (patch: ClassRoomPatch) => {
    setBusy(true);
    try {
      const updated = await patchClassroomAPI(patch, id!);  
      //const data = res.data
      applyPatchToCurrentClassroom(updated);
    } catch (e: any) {
      console.error("Failed to update classroom:", e);
      alert(e.message ?? "Error updating classroom");
    } finally {
      setShowEdit(false);
      setBusy(false);
    }
  };
  async function handleToggleJoin(next: boolean) {
    if (!classroom || joinSaving) return;           // block while saving
    const prev = classroom.open;

    setJoinSaving(true);

    // optimistic update
    applyPatchToCurrentClassroom({ open: next });

    try {
      const updated = await patchClassroomAPI({ open: next }, id!);
      // prefer replacing with server truth (avoids stale/partial state)
      setClassroom(cur => (cur ? { ...cur, ...updated } : cur));
    } catch (e: any) {
      // rollback on error
      applyPatchToCurrentClassroom({ open: prev });
      console.error(e);
      alert(e?.message ?? "Failed to update join status");
    } finally {
      setJoinSaving(false);
    }
  }

  const isBusyScreen = loading || deleting;

  // Show ONLY a centered “Loading/Deleting” screen (no header or content)
  if (isBusyScreen) {
    return (
      <div className="px-3 sm:px-6 lg:px-8 xl:px-10 2xl:px-12">
          <div className="grid place-items-center min-h-[60vh]">
            <div className="flex flex-col items-center gap-3 text-white transition-opacity duration-200">
              <Loader2 className="h-10 w-10 animate-spin" />
              <p className="text-lg">
                {deleting ? "Deleting classroom…" : "Loading…"}
              </p>
            </div>
          </div>
      </div>
    );
  }

  return (
    <>
      <RiseIn fade durationMs={1500} distancePx={60}>
          <div className="px-3 sm:px-6 lg:px-8 xl:px-10 2xl:px-12">
              <div className="relative mx-auto w-full max-w-7xl px-6 lg:px-10 py-8 space-y-8">
                {/* Header */}
                <div className="mb-3 flex items-start justify-between gap-4 ">
                  
                    <div className="flex flex-col items-start gap-3 relative">
                        <div className="flex items-start gap-3">
                          <Action
                            icon={<ChevronLeft className="h-5 w-5" />}
                            label="Back"                 
                            size="sm"                  
                            onClick={() => navigate("/", { state: { tab: "classes" } })}
                            disabled={disableButtons}
                            className="
                              h-10 w-10      /* fixed, compact button */
                              flex items-center justify-center
                              [&>div]:gap-0              /* remove gap between icon & (hidden) label */
                              [&>div>span:last-child]:sr-only  /* visually hide label, keep for screen readers */
                            "
                          />                      <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h1 className="text-3xl font-bold text-white">
                                {isLoaded ? classroom!.name : "Classroom"}
                            </h1>
                            {isLoaded && (
                                <>
                                <button
                                    className="rounded-lg p-1.5 bg-sky-50 text-sky-600 border border-sky-200/70 shadow-sm hover:bg-sky-100 focus-visible:ring-2 focus-visible:ring-sky-400/40 focus-visible:ring-offset-2"
                                    onClick={() => setShowEdit(true)}
                                    disabled={joinSaving || busy}
                                    aria-label="Edit class details"
                                    title="Edit class details"
                                >
                                    <Pencil className="md:h-4 md:w-4 xl:h-5 xl:w-5 stroke-[2.5]" />
                                </button>

                                <Badge tone={classroom!.open ? "green" : "red"}>
                                    {classroom!.open ? "Open" : "Closed"}
                                </Badge>
                                </>
                            )}
                            </div>

                            {isLoaded && (
                            <p className="mt-1 max-w-prose text-white/80">
                                {classroom!.description || "—"}
                            </p>
                            )}
                            
                        </div>
                        </div>
                    </div>
                    <div className="flex flex-col items-end gap-2 ">
                    {isLoaded && (
                    <>
                        <div className="flex items-center gap-2">
                        <div className="text-right">
                            <div className="md:text-3xl xl:text-4xl font-semibold tracking-wider text-white">
                            {classroom!.code}
                            </div>
                            <div className="md:text-xs xl:text-lg uppercase tracking-wide text-slate-500">
                            Join code
                            </div>
                        </div>
                        <button
                            onClick={copyJoinCode}
                            className="rounded-lg p-1.5 bg-sky-50 text-sky-600 border border-sky-200/70 shadow-sm hover:bg-sky-100 focus-visible:ring-2 focus-visible:ring-sky-400/40 focus-visible:ring-offset-2"
                            title="Copy join code"
                        >
                            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                        </button>
                        </div>
                        <Toggle
                                checked={!!classroom?.open}
                                onChange={(v) => handleToggleJoin(v)}
                                labels={["Closed", "Open"]}
                            />
                    </>
                    )}
                </div>
                
              </div>

              {/* Quick actions */}
              {isLoaded && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <ActionPrimary
                      icon={<Play className="h-5 w-5" />}
                      label="Play Now"
                      onClick={() => setshowCreateLobby(true)}
                      disabled={disableButtons}
                  />
                  <Action
                      icon={<Pencil className="h-5 w-5" />}
                      label="Edit Details"
                      onClick={() => setShowEdit(true)}
                      disabled={disableButtons}
                  />
                  <Action
                      icon={<Download className="h-5 w-5" />}
                      label="Export Stats"
                      onClick={exportStats}
                      disabled={disableButtons}
                  />
                  <Action
                      icon={
                          <RefreshCw
                          className={`h-5 w-5 transition-transform duration-300 ${
                              refreshing.students ? "animate-spin text-sky-300" : ""
                          }`}
                          />
                      }
                      label="Refresh Stats"
                      onClick={refreshStudents}
                      disabled={disableButtons}
                      />
                  </div>
              )}

              {/* KPIs */}
              {isLoaded && (
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  <Card className="p-4">
                      <div className="text-white/80 text-sm">Total Students</div>
                      <div className="mt-1 text-2xl md:text-3xl font-bold text-indigo-500">
                      {totals.students}
                      </div>
                  </Card>
                  <Card className="p-4">
                      <div className="text-white/80 text-sm">Attached Decks</div>
                      <div className="mt-2">
                      <div className="mt-1 text-2xl md:text-3xl font-bold text-indigo-500">
                      {classroom.decks.length}
                      </div>
                      </div>
                  </Card>
                  <Card className="p-4">
                      <div className="text-white/80 text-sm">Games Played </div>
                      <div className="mt-1 text-2xl md:text-3xl font-bold text-indigo-500">
                      {totals.games}
                      </div>
                  </Card>
                  </div>
              )}

              {/* Main grid (Students / Right rail) */}
              {loading || deleting ? (
                  <Card className="p-6">
                  <p className="text-slate-600">
                      {deleting ? "Deleting classroom…" : "Loading…"}
                  </p>
                  </Card>
              ) : error ? (
                  <Card className="p-6">
                  <p className="text-red-600">{error}</p>
                  </Card>
              ) : isLoaded ? (
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                  {/* Left: Activity + Students */}
                  <div className="space-y-8 lg:col-span-2">
                      <Card className="p-6 min-h-[360px]">
                      <SectionTitle>Class Activity</SectionTitle>
                      <p className="text-slate-500 text-sm mt-1">All time</p>
                      <div className="mt-4 grid place-items-center h-64 text-slate-400 bg-white/5 rounded-xl border border-white/10">
                          Activity chart placeholder
                      </div>
                      </Card>

                      <Card className="p-6">
                      <div className="flex items-center justify-between">
                          <SectionTitle>
                          Students <span className="ml-2 text-slate-400">({totals.students})</span>
                          </SectionTitle>
                          <div className="flex items-center gap-2">
                          <div className="relative">
                              <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                              <input
                              className="pl-8 pr-3 h-9 rounded-lg border border-slate-200/80 bg-white/80 text-sm placeholder-slate-400 outline-none focus:ring-2 focus:ring-blue-500/30"
                              placeholder="Search students by name"
                              value={studentQuery}
                              onChange={(e) => { setPage(0); setStudentQuery(e.target.value); }}
                              />
                          </div>
                          <button
                              onClick={refreshStudents}
                              disabled={refreshing.students}
                              className="rounded-lg p-1.5 bg-sky-50 text-sky-600 border border-sky-200/70 shadow-sm hover:bg-sky-100 disabled:opacity-50"
                              title="Refresh students"
                          >
                              <RefreshCw className={`h-4 w-4 ${refreshing.students ? "animate-spin" : ""}`} />
                          </button>
                          </div>
                      </div>

                      {/* table */}
                      <div className="mt-4 overflow-x-auto">
                          <table className="min-w-full text-left text-sm">
                          <thead>
                              <tr className="text-slate-500 text-xs uppercase tracking-wide">
                              <th className="px-2 py-2">Name</th>
                              <th className="px-2 py-2">Games</th>
                              <th className="px-2 py-2">Wins</th>
                              <th className="px-2 py-2">Avg. Accuracy</th>
                              <th className="px-2 py-2">Last Active</th>
                              <th className="px-2 py-2"></th>
                              </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                              {filteredStudents.map((s, i) => (
                                <tr key={s.id || `${s.name}-${i}`}  className="hover:bg-slate-50/80 transition-colors">
                                  <td className="px-2 py-2">
                                  <div className="flex items-center gap-2">
                                      <div className="h-7 w-7 rounded-full bg-slate-200" />
                                      <span className="font-medium text-slate-900">{s.name}</span>
                                  </div>
                                  </td>
                                  <td className="px-2 py-2">{Math.floor(Math.random() * 15)}</td>
                                  <td className="px-2 py-2">{Math.floor(Math.random() * 10)}</td>
                                  <td className="px-2 py-2">
                                  <div className="w-28">
                                      <Progress value={40 + ((i + page * rowsPerPage) * 7) % 60} />
                                  </div>
                                  </td>
                                  <td className="px-2 py-2 text-slate-500">
                                  {new Date(Date.now() - (i + page * rowsPerPage) * 864e5).toLocaleDateString()}
                                  </td>
                                  <td className="px-2 py-2 text-right">
                                  <button
                                      className="rounded border border-slate-200 px-2 py-1 text-xs hover:bg-slate-50"
                                      onClick={() => alert(`Open student modal for ${s.name}`)}
                                  >
                                      View
                                  </button>
                                  </td>
                              </tr>
                              ))}
                              {totalFiltered === 0 && (
                              <tr>
                                  <td className="px-2 py-8 text-center text-slate-500" colSpan={6}>
                                  No students found
                                  </td>
                              </tr>
                              )}
                          </tbody>
                          </table>
                      </div>

                      {/* pagination */}
                      <div className="mt-3 flex items-center justify-between text-xs text-slate-600">
                          <span>
                          Page <b>{page + 1}</b> of {Math.max(1, Math.ceil(totalFiltered / rowsPerPage))}
                          </span>
                          <div className="flex gap-1">
                          <button
                              className="rounded border border-slate-200 px-2 py-1 hover:bg-slate-50 disabled:opacity-40"
                              onClick={() => setPage((p) => Math.max(0, p - 1))}
                              disabled={page === 0}
                          >
                              Prev
                          </button>
                          <button
                              className="rounded border border-slate-200 px-2 py-1 hover:bg-slate-50 disabled:opacity-40"
                              onClick={() => setPage((p) => p + 1)}
                              disabled={(page + 1) * rowsPerPage >= totalFiltered}
                          >
                              Next
                          </button>
                          </div>
                      </div>
                      </Card>
                      {/* destructive */}
                      <div className="mt-6 flex justify-end">
                          
                            <ActionDestructive
                                icon={deleting ? <Loader2 className="h-4 w-4 lg:h-6 lg:w-6 animate-spin" /> : <Trash className="h-4 w-4 lg:h-6 lg:w-6" />}
                                label={deleting ? "Deleting…" : "Delete Classroom"}
                                size="sm"
                                disabled={busy || deleting}
                                onClick={handleDeleteClassroom}
                                
                                
                              />
         
                    </div>
                      
                  </div>
                  

                  {/* Right rail */}
                  <div className="space-y-8">
                      <Card className="p-6">
                          <SectionTitle>Decks ({attachedDecks.length})</SectionTitle>
                          <div className="mt-3 max-h-80 overflow-y-auto divide-y divide-white/10">
                              {attachedDecks.map((d) => (
                              <div key={d.id} className="py-2 flex items-center justify-between gap-3">
                                  <div className="min-w-0">
                                  <div className="truncate font-medium text-white">{d.name ?? d.id}</div>
                                  {d.description && <div className="truncate text-xs text-white/70">{d.description}</div>}
                                  <div className="text-[11px] text-white/50">id: {d.id}</div>
                                  </div>
                                  <button
                                  onClick={() => removeDeck(d.id)}
                                  disabled={busy}
                                  className="flex-shrink-0 rounded-md border border-slate-300 px-3 py-1 text-sm hover:bg-slate-50 disabled:opacity-50"
                                  >
                                  ← Detach
                                  </button>
                              
                              </div>
                              ))}
                              {attachedDecks.length === 0 && (
                              <div className="py-6 text-center text-sm text-slate-500">No decks attached</div>
                              )}
                              
                              <Action
                                icon={<UploadIcon className="h-4 w-4" />}
                                label="Manage Decks"
                                size="sm"
                                disabled={busy}
                                onClick= {() => setShowDeckAttach(true)}
                              />
                          
                          
                          </div>
                      </Card>

                      <Card className="p-6">
                      <SectionTitle>Recent Games</SectionTitle>
                      <div className="dashboard-list mt-4 max-h-64 overflow-y-auto pr-2">
                          <ul className="space-y-2 list-none">
                          {recentGames.slice(0, 6).map((g) => (
                              <li key={g.id} className="p-3 rounded-xl border border-white/10 bg-white/5 shadow">
                              <div className="flex items-center justify-between gap-3">
                                  <div className="min-w-0">
                                  <div className="truncate font-medium text-white">{g.deckName}</div>
                                  <div className="text-white/70 text-xs truncate">
                                      {new Date(g.dateISO).toLocaleString()} · {g.players.join(", ")}
                                  </div>
                                  </div>
                                  <span className="text-indigo-200 text-xs">{g.winner ? `Winner: ${g.winner}` : "—"}</span>
                              </div>
                              </li>
                          ))}
                          {recentGames.length === 0 && (
                              <li className="py-6 text-center text-sm text-slate-500">No games yet</li>
                          )}
                          </ul>
                      </div>
                      </Card>

                      <Card className="p-6">
                      <SectionTitle>Hardest Cards</SectionTitle>
                      <div className="dashboard-list mt-4 max-h-72 overflow-y-auto pr-2">
                          <ul className="space-y-3 list-none">
                          {hardestCards.slice(0, 6).map((hc) => (
                              <li key={hc.id} className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 shadow">
                              <div className="flex items-center justify-between">
                                  <p className="text-white font-medium">{hc.card}</p>
                                  <span className="text-indigo-200 text-sm font-semibold">
                                  {Math.round(hc.incorrectRate * 100)}% wrong
                                  </span>
                              </div>
                              <p className="text-white/70 text-xs mt-1">Deck: {hc.deck}</p>
                              </li>
                          ))}
                          {hardestCards.length === 0 && (
                              <li className="py-6 text-center text-sm text-slate-500">No data yet</li>
                          )}
                          </ul>
                      </div>
                      </Card>

                      
                  </div>
                  </div>
              ) : null}

              
              </div>
          </div>
      </RiseIn>
      
      {/* Modals */}
      {isLoaded && (
        <EditClassModal
          open={showEdit}
          classroom={classroom!}
          onClose={() => setShowEdit(false)}
          onSave={handlePatchClassroom}
        />
      )}
      {isLoaded && showCreateLobby && (
          <CreateLobbyModal
            open={showCreateLobby}
            onClose={() => setshowCreateLobby(false)}
            onCreated={() => {}}
            classroomId={id}
          />
        )}
        {isLoaded && showDeckAttach && classroom && (
        <DeckAttachModal 
          open={showDeckAttach}
          classroom={classroom}
          myDecks={myDecks}
          onClose={() => setShowDeckAttach(false)}
          onSave={async (patch) => {
            const nextIds: string[] = patch.decks ?? [];

            // Current attached IDs from page state
            const currentIds = new Set(
              (classroom.decks ?? []).map(d => (typeof d === "string" ? d : d.id))
            );

            // Diff
            const toAddIds = nextIds.filter(id => !currentIds.has(id));
            const toRemoveIds = [...currentIds].filter(id => !nextIds.includes(id));

            // Map ids -> DeckDTO[] for attachDeckAPI
            const toAddDecks: DeckDTO[] = myDecks.filter(d => toAddIds.includes(d.id));

            // ---- Optimistic UI update (instant feedback) ----
            const hydratedNextDecks: DeckDTO[] =
              // hydrate nextIds using myDecks; fall back to minimal objects for unknown ids
              nextIds.map(id => myDecks.find(d => d.id === id) ?? ({ id, name: id } as DeckDTO));

            setClassroom(prev => (prev ? { ...prev, decks: hydratedNextDecks } : prev));

            setBusy(true);
            try {
              // Add new decks in one call (backend expects DeckDTO[])
              if (toAddDecks.length) {
                await attachDeckAPI(classroom.id, toAddDecks);
              }

              // Remove decks individually
              if (toRemoveIds.length) {
                await Promise.all(toRemoveIds.map(id => removeClassroomDeckAPI(classroom.id, id)));
              }

              // Final reconcile with server truth (always)
              const fresh = await getClassroomAPI(classroom.id);
              setClassroom(fresh);
              setShowDeckAttach(false);
            } catch (e: any) {
              alert(e?.message ?? "Failed to update attached decks");
              // Optional: rollback (re-fetch)
              const fresh = await getClassroomAPI(classroom.id).catch(() => null);
              if (fresh) setClassroom(fresh);
            } finally {
              setBusy(false);
            }
          }}
        />
      )}
    </>
    
  )
}    
