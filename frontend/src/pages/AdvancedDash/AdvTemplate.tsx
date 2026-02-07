import { useEffect, useState } from "react";
import TeacherEntityManager from "../../components/advanced/ManagerFrame";
import { Pencil, Trash2, Plus } from "lucide-react";
import { useConfirm } from "../../components/modals/ConfirmModal";
import { EditTemplateModal } from "../../components/modals/QuickEdit/EditTemplateModal";
import { api } from "../../lib/http";
import { createTemplateApi, getMyTemplatesAPI, deleteTemplateAPI, patchTemplateAPI, getDecksAPI } from "../../lib/service";
import type { DeckDTO, SettingTemplate } from "../types";
import RiseIn from "../../components/UI/RiseIn";
import { Action } from "../../components/advanced/AdvancedUI";


/**
 * Game Templates (Refactored to use TeacherEntityManager)
 */
export default function AdvTemplates() {

  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string>("");

  const [editTarget, setEditTarget] = useState<SettingTemplate | null>(null);
  const [showEdit, setShowEdit] = useState(false);
  const [decks, setDecks] = useState<DeckDTO[]>([]);

 



  async function getDecks() {
    setLoading(true);
    setErr("");
    try {
      const res = await getDecksAPI();
      setDecks(res);
    } catch (err: any) {
      // Safely extract message from Axios error
      const message =
        err.response?.data?.error ||
        err.response?.data?.message ||
        err.message ||
        "Failed to fetch decks.";
      setErr(message);
      alert("Error fetching decks: " + err);
    } finally {
      setLoading(false);
    }
  }

  // Load decks once on mount
  useEffect(() => {
    getDecks();
  }, []);

  return (
    <>
      <RiseIn  durationMs={1500} distancePx={60}>
        <TeacherEntityManager<SettingTemplate>
          title="Game Templates"
          subtitle="Manage reusable Arena & Private match templates"
          fetchItems={getMyTemplatesAPI}
          keyFor={(t) => t.id}
          nameFor={(t) => t.name}
          /** CRUD */
          onCreate={createTemplateApi}
          onDelete={async (id) => {
            await deleteTemplateAPI(id);
          }}
          deleteConfirm={{
            title: "Delete Template?",
            message: "This template will be deleted forever",
            confirmText: "Delete",
            cancelText: "Cancel",
          }}
          renderActions={({ selected, busy, setBusy, DeleteButton }) => (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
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

              {/* <- rightmost delete */}
              <DeleteButton className="col-span-2 sm:col-span-1">
                <span className="inline-flex items-center gap-2"><Trash2 className="h-4 w-4" /> Delete</span>
              </DeleteButton>
            </div>
          )}

          /** Details view */
          renderDetails={({ selected }) => {
            if (!selected) return <div className="h-40 grid place-items-center text-white/60">No Template selected</div>;
            return (
              <div className="space-y-3">
              <div className="rounded-xl border border-white/10 bg-white/5  p-3">
                <div className="text-white font-semibold flex items-center gap-2 text-md 2xl:text-2xl">
                  {selected.name}
                
                </div>
                <p className="text-white/70 mt-1 text-sm">
                  {selected.description || "No description"}
                </p>
                <dl className="mt-3 grid grid-cols-4 2xl:grid-cols-2 gap-2 text-white/80 text-md 2xl:text-lg">
                  <div>
                    <dt className="text-white/60">Mode</dt>
                    <dd>{selected.mode ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-white/60">Cap</dt>
                    <dd>{selected.cap ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-white/60">Time Limit</dt>
                    <dd>{selected.time_setting ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-white/60">Increment</dt>
                    <dd>{selected.increment ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-white/60">Card Num</dt>
                    <dd>{selected.card_num ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-white/60">Deck</dt>
                    <dd>{selected.deck?.name ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-white/60">Lobby Time</dt>
                    <dd>{selected.lobby_time ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-white/60">Playing</dt>
                    <dd>
                    {selected.playing === true
                      ? "Participating"
                      : selected.playing === false
                      ? "Spectating"
                      : "—"}
                  </dd>
                  </div>
                  <div>
                    <dt className="text-white/60">Max Penalties</dt>
                    <dd>{selected.max_pen ?? "—"}</dd>
                  </div>
                </dl>
              </div>
              <p className="text-white/60 text-xs">
                Tip: After creating a template, you can use it when creating a lobby.
              </p>
            </div>

            );
          }}
        />
      </RiseIn>
      {editTarget && (
        <EditTemplateModal
          decks={decks}
          open={showEdit}
          setting={editTarget}
          onClose={() => {
            setShowEdit(false);
            setEditTarget(null);
          }}
          onSave={async (patch) => { const res = await patchTemplateAPI(patch, editTarget.id); 
            Object.assign(editTarget, res); setEditTarget({ ...editTarget }); 
            setEditTarget(null); }}
        />
      )}
    </>
  );
}
