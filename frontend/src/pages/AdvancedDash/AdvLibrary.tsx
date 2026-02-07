import { Eye, Trash2, Pencil } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import TeacherEntityManager from "../../components/advanced/ManagerFrame";
import type { DeckDTO } from "../types";
import { addDeckApi, getDecksAPI, deleteDeckAPI } from "../../lib/service";
import PreviewDeckModal from "../../components/modals/DeckPreview";
import RiseIn from "../../components/UI/RiseIn";
import { Action, ActionDestructive, ActionPrimary } from "../../components/advanced/AdvancedUI";

/** Safe fetch that matches TeacherEntityManager’s expectations */
async function fetchDecks(signal?: AbortSignal): Promise<DeckDTO[]> {
  // If your getDecksAPI supports AbortSignal, pass it through; otherwise ignore it.
  const res = await getDecksAPI(/* signal */); // <-- let this throw if it fails

  const list: DeckDTO[] = Array.isArray(res) ? res : [];

  return list.map((d) => {
    const raw = localStorage.getItem(`deck_meta_${d.id}`);
    if (!raw) return d;
    try {
      const parsed = JSON.parse(raw) ?? {};
      return {
        ...d,
        name: parsed.name || d.name,
        description: parsed.description || d.description,
      };
    } catch {
      return d; // ignore malformed local JSON
    }
  });
}



export default function TeacherDecksV2() {
  const [showPreview, setShowPreview] = useState(false);
  const [previewDeckId, setPreviewDeckId] = useState<string | null>(null);
  const navigate = useNavigate();

  // helper
  const isDefaultDeck = (d?: DeckDTO | null) => d?.id === "default";

  return (
    <RiseIn durationMs={1500} distancePx={60}>
      <TeacherEntityManager<DeckDTO>
        title="Decks"
        subtitle="Create, preview, edit and manage your game decks"
        fetchItems={fetchDecks}
        keyFor={(d) => d.id}
        nameFor={(d) => d.name ?? "(untitled deck)"}
        onCreate={addDeckApi}
        onDelete={async (id) => {
          // backend safety: don't allow deleting the default deck
          if (id === "default") {
            throw new Error("Default deck cannot be deleted.");
          }
          await deleteDeckAPI(id);
        }}
        deleteConfirm={{
          title: "Delete Deck?",
          message: "All cards inside will be deleted.",
          confirmText: "Delete",
          cancelText: "Cancel",
        }}
        renderActions={({ selected, busy, DeleteButton }) => {
          const isDefault = isDefaultDeck(selected);

          return (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {/* Quick View */}
              <ActionPrimary
                icon={<Eye className="h-4 w-4" />}
                label="Quick View"
                size="sm"
                disabled={!selected || busy}
                onClick={() => {
                  if (!selected) return;
                  setPreviewDeckId(selected.id);
                  setShowPreview(true);
                }}
              />

              {/* Edit */}
              <Action
                icon={<Pencil className="h-4 w-4" />}
                label="Edit Deck"
                size="sm"
                disabled={!selected || busy || isDefault}
                onClick={() => selected && !isDefault && navigate(`/deck/${selected.id}`)}
              />

              {/* Delete */}
              {isDefault ? (
                <ActionDestructive
                  icon={<Trash2 className="h-4 w-4" />}
                  label="Delete"
                  size="sm"
                  disabled={true}
                  onClick={() => {}}
                  className={"col-span-2 sm:col-span-1"}
                />
              
              ) : (
                <DeleteButton className="col-span-2 sm:col-span-1" >
                  <span className="inline-flex items-center gap-2">
                    <Trash2 className="h-4 w-4" /> shuuush
                  </span>
                </DeleteButton>
              )}
            </div>
          );
        }}
        renderDetails={({ selected }) => {
          if (!selected)
            return (
              <div className="h-40 grid place-items-center text-white/60">
                No deck selected
              </div>
            );

          const isDefault = isDefaultDeck(selected);

          return (
            <div className="space-y-3">
              <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                <div className="text-white font-semibold flex items-center gap-2 text-md 2xl:text-2xl">
                  {selected.name}
                  {isDefault && (
                    <span className="text-xs bg-white/10 border border-white/10 rounded px-2 py-0.5 text-white/80">
                      Default
                    </span>
                  )}
                </div>
                <p className="text-white/70 mt-1 text-sm">
                  {selected.description || "No description"}
                </p>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-white/80 text-md 2xl:text-lg">
                  <div>
                    <dt className="text-white/60">Deck ID</dt>
                    <dd>{selected.id}</dd>
                  </div>
                </dl>
              </div>
              <p className="text-white/60 text-xs">
                Tip: After creating a deck, you can use it in games or attach it to classrooms.
              </p>
            </div>
          );
        }}
      />

      {/* Deck Preview Modal */}
      {showPreview && previewDeckId && (
        <PreviewDeckModal
          open={showPreview}
          onClose={() => setShowPreview(false)}
          deckId={previewDeckId}
        />
      )}
    </RiseIn>
  );
}
