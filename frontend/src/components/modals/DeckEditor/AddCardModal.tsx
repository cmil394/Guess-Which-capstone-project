import type { RefObject } from "react";
import type { UICard, IconManifest } from "../../../pages/AdvancedDash/AdvDeckEditor";
import { Modal, InputField, InputDropdown, BtnPrimary, BtnSecondary, UI } from "../QuickEdit/ModalUICmpnts";

export function AddCardModal({
  open,
  onClose,
  categories,
  toSrc,
  iconManifest,
  setIconPickerOpen,
  setIconPickerTarget,
  newTitle, setNewTitle,
  newDesc, setNewDesc,
  newCat, setNewCat,
  newIcon, setNewIcon,
  addFirstRef,
  handleAddCard,
}: {
  open: boolean;
  onClose: () => void;
  categories: string[];
  toSrc: (p?: string) => string;
  iconManifest: IconManifest | null;
  setIconPickerOpen: (v: boolean) => void;
  setIconPickerTarget: (t: "add" | "edit") => void;

  newTitle: string; setNewTitle: (v: string) => void;
  newDesc: string; setNewDesc: (v: string) => void;
  newCat: string; setNewCat: (v: string) => void;
  newIcon: string; setNewIcon: (v: string) => void;

  // IMPORTANT: allow null in the ref type so useRef<HTMLInputElement>(null) is assignable
  addFirstRef: RefObject<HTMLInputElement | null>;

  handleAddCard: (payload: Omit<UICard, "id">) => Promise<void> | void;
}) {
  if (!open) return null;

  const submit = () => {
    const title = newTitle.trim();
    if (!title) return;

    handleAddCard({
      title,
      description: newDesc.trim(),
      category: newCat.trim(),
      icon: newIcon.trim() || undefined,
    });

    // reset local inputs to your existing defaults
    setNewTitle("");
    setNewDesc("");
    setNewCat("");
    setNewIcon("");

    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="Add a new card" size="md" zIndex={1000}>
      <div className="space-y-4">
        <InputField label="Title">
          <input
            ref={addFirstRef}
            className={UI.input}
            placeholder="Title"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
          />
        </InputField>

        <InputField label="Description">
          <textarea
            className={UI.input}
            rows={4}
            placeholder="Optional…"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
          />
        </InputField>

        <InputDropdown
          label="Category"
          value={newCat}
          onChange={(e) => setNewCat(e.target.value)}
          options={[
            { label: "Uncategorized", value: "" },
            ...categories.map((c) => ({ label: c, value: c })),
          ]}
        />

        <InputField label="Card Icon">
          <div className="flex items-center gap-2">
            <input
              className={UI.input + " flex-1 bg-white/20"}
              value={newIcon}
              readOnly
              placeholder="Choose your icon"
            />
            <button
              type="button"
              onClick={() => {
                setIconPickerTarget("add");
                setIconPickerOpen(true);
              }}
              disabled={!iconManifest}
              className="btn-indigo rounded px-4 text-slate-200 border-0 disabled:opacity-50"
              title={iconManifest ? "Open icon picker" : "No icon manifest loaded"}
            >
              Choose…
            </button>
            {newIcon && (
              <button
                type="button"
                onClick={() => setNewIcon("")}
                className="btn-indigo rounded px-3 text-slate-200 border-0"
              >
                Clear
              </button>
            )}
          </div>

          {newIcon && (
            <img
              src={toSrc(newIcon)}
              alt=""
              className="mt-3 h-24 w-24 object-contain rounded ring-1 ring-white/20"
            />
          )}
        </InputField>
      </div>

      <div className="mt-6 flex justify-end gap-2">
        <BtnSecondary onClick={onClose}>Cancel</BtnSecondary>
        <BtnPrimary onClick={submit} disabled={!newTitle.trim()}>
          Add
        </BtnPrimary>
      </div>
    </Modal>
  );
}