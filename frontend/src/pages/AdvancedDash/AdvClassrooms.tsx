// src/pages/Teacher/TeacherClassRooms.v2.tsx
import { Eye, Play, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import TeacherEntityManager from "../../components/advanced/ManagerFrame";
import { addClassroomAsSummary, patchClassroomAPI, deleteClassroomAPI, getClassroomsSummaryAPI } from "../../lib/service";
import type { ClassRoomSummary } from "../types";
import CreateLobbyModal from "../../components/lobby/CreateLobby";
import { EditClassModal } from "../../components/modals/QuickEdit/EditClassroomModal";
import { useNavigate } from "react-router-dom";
import RiseIn from "../../components/UI/RiseIn";
import { ActionPrimary, Action } from "../../components/advanced/AdvancedUI";

export default function TeacherClassRoomsV2() {
  const [openCreateLobby, setOpenCreateLobby] = useState(false);
  const [lobbyClassroom, setLobbyClassroom] = useState<ClassRoomSummary | null>(null);
  const [editTarget, setEditTarget] = useState<ClassRoomSummary | null>(null);

  const [showEdit, setShowEdit] = useState(false);

  const navigate = useNavigate();


  return (
    <>
    <RiseIn  durationMs={1500} distancePx={60}>
      <TeacherEntityManager<ClassRoomSummary>
        title="Classrooms"
        subtitle="Create, preview, edit and launch games for your classes"
        fetchItems={getClassroomsSummaryAPI}
        keyFor={(c) => c.id}
        nameFor={(c) => c.name ?? "(untitled)"}
        onCreate={addClassroomAsSummary}
        onDelete={async (id) => {
          await deleteClassroomAPI(id);
        }}
        deleteConfirm={{
          title: "Delete Classroom?",
          message: "All data inside will be deleted.",
          confirmText: "Delete",
          cancelText: "Cancel",
        }}
        renderActions={({ selected, busy, setBusy, DeleteButton }) => (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          
          <ActionPrimary
            icon={<Play className="h-4 w-4" />}
            label="Start Lobby"
            size="sm"
            disabled={!selected || busy}
            onClick={() => {
              if (selected) {
                setLobbyClassroom(selected);
                setOpenCreateLobby(true);
              }
            }}
          />
          <Action
            icon={<Pencil className="h-4 w-4" />}
            label="Quick Edit"
            size="sm"
            disabled={!selected || busy}
            onClick={() => {
              if (selected) {
                setEditTarget(selected);
                setShowEdit(true);
              }
            }}
          /> 
          <Action icon={<Eye className="h-4 w-4" />} label="View" onClick={() => selected && navigate(`/classroom/${selected.id}`)} size="sm" disabled={!selected || busy}/>
          <DeleteButton className="col-span-2 sm:col-span-1">
            <span className="inline-flex items-center gap-2"><Trash2 className="h-4 w-4" /> Delete</span>
          </DeleteButton>
                    {/*}
          <button
            className="rounded-xl px-3 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm disabled:opacity-60 col-span-2 sm:col-span-1"
            disabled={!selected || busy}
              onClick={() => {
                if (selected) {
                  setLobbyClassroom(selected);
                  setOpenCreateLobby(true);
                }
              }}
          >
            <span className="inline-flex items-center gap-2"><Play className="h-4 w-4" /> Start Lobby</span>
          </button>

          <button
            className="rounded-xl px-3 py-2 bg-white/10 hover:bg-white/15 border border-white/10 text-white text-sm disabled:opacity-60 col-span-2 sm:col-span-1"
            disabled={!selected || busy}
            onClick={() => selected && navigate(`/classroom/${selected.id}`)}
          >
            <span className="inline-flex items-center gap-2"><Eye className="h-4 w-4" /> View</span>
          </button>

          <button
            className="rounded-xl px-3 py-2 bg-white/10 hover:bg-white/15 border border-white/10 text-white text-sm disabled:opacity-60 col-span-2 sm:col-span-1"
            disabled={!selected || busy}
            onClick={() => {
              if (selected) {
                setEditTarget(selected);
                setShowEdit(true);
              }
            }}
          >
            <span className="inline-flex items-center gap-2"><Pencil className="h-4 w-4" /> Quick Edit</span>
          </button>

          {/* <- rightmost delete 
          <DeleteButton className="col-span-2 sm:col-span-1">
            <span className="inline-flex items-center gap-2"><Trash2 className="h-4 w-4" /> Delete</span>
          </DeleteButton>
          */}
        </div>
      )}
        renderDetails={({ selected }) => {
          if (!selected) return <div className="h-40 grid place-items-center text-white/60">No classroom selected</div>;
          return (
            <div className="space-y-3">
              <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                <div className="text-white font-semibold text-md 2xl:text-2xl 2xl:pb-4">{selected.name}</div>
                <dl className="mt-2 grid grid-cols-2 gap-2 text-white/80 text-sm 2xl:text-lg">
                  <div><dt className="text-white/60">Description</dt><dd>{selected.description ?? "—"}</dd></div>
                  <div><dt className="text-white/60">Join Code</dt><dd>{selected.code ?? "—"}</dd></div>
                  <div><dt className="text-white/60">Students</dt><dd>{selected.studentCount}</dd></div>
                  <div><dt className="text-white/60">Decks</dt><dd>{selected.deckCount}</dd></div>
                  <div className="col-span-2">
                    <dt className="text-white/60">Join Status</dt>
                    <dd className={selected.open ? "text-emerald-300" : "text-rose-300"}>
                      {selected.open ? "Open" : "Closed"}
                    </dd>
                  </div>
                </dl>
              </div>
              <p className="text-white/60 text-xs">Tip: Use View to see more in-depth classroom analysis.</p>
            </div>
          );
        }}
      />
      </RiseIn>


      {/* Modals */}
      {openCreateLobby && lobbyClassroom && (
      <CreateLobbyModal
        open={openCreateLobby}
        onClose={() => {
          setOpenCreateLobby(false);
          setLobbyClassroom(null);
        }}
        onCreated={() => setOpenCreateLobby(false)}
        classroomId={lobbyClassroom.id}
      />
    )}

      {editTarget && (
        <EditClassModal
          open={showEdit}
          classroom={editTarget}
          onClose={() => {
            setShowEdit(false);
            setEditTarget(null);
          }}
          onSave={async (patch) => { const res = await patchClassroomAPI(patch, editTarget.id); 
            Object.assign(editTarget, res); setEditTarget({ ...editTarget }); 
            setEditTarget(null); }}
        />
      )}
    
    </>
  );
}
