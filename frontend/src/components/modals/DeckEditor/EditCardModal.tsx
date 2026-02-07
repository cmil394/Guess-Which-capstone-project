import type { RefObject } from "react";
import type { UICard, IconManifest } from "../../../pages/AdvancedDash/AdvDeckEditor";
import { Modal, BtnPrimary, BtnSecondary, UI } from "../QuickEdit/ModalUICmpnts";

export function EditCardModal({
  open,
  onClose,
  categories,
  toSrc,
  iconManifest,
  setIconPickerOpen,
  setIconPickerTarget,
  editTitle, setEditTitle,
  editDesc, setEditDesc,
  editCat, setEditCat,
  editIcon, setEditIcon,
  editFirstRef,
  cards,
  editIndex,
  handleEditCard,
}: {
  open: boolean;
  onClose: () => void;
  categories: string[];
  toSrc: (p?: string) => string;
  iconManifest: IconManifest | null;
  setIconPickerOpen: (v: boolean) => void;
  setIconPickerTarget: (t: "add" | "edit") => void;

  editTitle: string; setEditTitle: (v: string) => void;
  editDesc: string; setEditDesc: (v: string) => void;
  editCat: string; setEditCat: (v: string) => void;
  editIcon: string; setEditIcon: (v: string) => void;
  editFirstRef: RefObject<HTMLInputElement | null>;
  cards: UICard[];
  editIndex: number | null;
  handleEditCard: (cardId: string, body: Partial<UICard>) => Promise<void> | void;
}) {
  if (!open || editIndex == null) return null;

  const handleSave = () => {
    const id = cards[editIndex].id;
    const body: Partial<UICard> = {
      title: editTitle.trim(),
      description: editDesc.trim(),
      category: editCat.trim(),
      icon: editIcon.trim() || undefined,
    };
    handleEditCard(id, body);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Edit Card"
      size="md"
      zIndex={1050}
      footer={
        <>
          <BtnSecondary onClick={onClose}>Cancel</BtnSecondary>
          <BtnPrimary onClick={handleSave} disabled={!editTitle.trim()}>
            Save
          </BtnPrimary>
        </>
      }
    >
      <div className="space-y-4 text-sky-100">
        <label className="block text-sm font-medium">Title</label>
        <input
          ref={editFirstRef}
          className={UI.input}
          value={editTitle}
          onChange={(e) => setEditTitle(e.target.value)}
        />

        <label className="block text-sm font-medium">Description</label>
        <textarea
          className={`${UI.input} min-h-[90px]`}
          value={editDesc}
          onChange={(e) => setEditDesc(e.target.value)}
        />

        <label className="block text-sm font-medium">Category</label>
        <select
          className={`${UI.select} w-full rounded-md border border-slate-300`}
          value={editCat}
          onChange={(e) => setEditCat(e.target.value)}
        >
          <option value="">Uncategorized</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <label className="block text-sm font-medium">Card Icon</label>
        <div className="flex items-center gap-2">
          <input
            className={`${UI.input} bg-slate-800/50`}
            value={editIcon}
            readOnly
            placeholder="Choose your icon"
          />
          <button
            type="button"
            onClick={() => {
              setIconPickerTarget("edit");
              setIconPickerOpen(true);
            }}
            disabled={!iconManifest}
            className="rounded-md border px-3 py-2 text-sm"
          >
            Choose…
          </button>
          {editIcon && (
            <button
              type="button"
              onClick={() => setEditIcon("")}
              className="rounded-md border px-2 py-2 text-sm"
            >
              Clear
            </button>
          )}
        </div>

        {editIcon && (
          <img
            src={toSrc(editIcon)}
            alt=""
            className="mt-2 h-24 w-24 object-contain"
          />
        )}
      </div>
    </Modal>
  );
}
