// src/components/modals/AttachItemsModal.tsx
import { useEffect, useMemo, useState } from "react";
import { Modal, BtnPrimary, BtnSecondary } from "../QuickEdit/ModalUICmpnts";

export type AttachItem = {
  id: string;
  name: string;
  description?: string | null;
};

type AttachItemsModalProps = {
  open: boolean;
  title: string;                       // e.g., "Attach decks", "Attach templates"
  /** All candidate items to choose from */
  items: AttachItem[];
  /** Which IDs are currently selected/attached */
  initialSelectedIds: string[];

  /** Button handlers */
  onClose: () => void;

  /**
   * Called on Save with:
   * - selectedIds: string[]
   * - selectedSummaries: AttachItem[] (sorted by name)
   */
  onSave: (selectedIds: string[], selectedSummaries: AttachItem[]) => void;
};

export default function AttachItemsModal({
  open,
  title,
  items,
  initialSelectedIds,
  onClose,
  onSave,
}: AttachItemsModalProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(initialSelectedIds)
  );

  useEffect(() => {
    if (open) setSelectedIds(new Set(initialSelectedIds));
  }, [open, initialSelectedIds]);

  const [available, attached] = useMemo(() => {
    const a: AttachItem[] = [];
    const b: AttachItem[] = [];
    for (const it of items) (selectedIds.has(it.id) ? b : a).push(it);
    a.sort((x, y) => x.name.localeCompare(y.name));
    b.sort((x, y) => x.name.localeCompare(y.name));
    return [a, b] as const;
  }, [items, selectedIds]);

  const attach = (id: string) =>
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });

  const detach = (id: string) =>
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });

  const save = () => {
    const ids = Array.from(selectedIds);
    const summaries = ids
      .map(id => items.find(i => i.id === id))
      .filter(Boolean) as AttachItem[];
    onSave(ids, summaries);
    onClose();
  };

  if (!open) return null;

  return (
    <Modal
      open={open}
      title={title}
      size="md"
      onClose={onClose}
      footer={
        <>
          <BtnSecondary onClick={onClose}>Cancel</BtnSecondary>
          <BtnPrimary onClick={save}>Save</BtnPrimary>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-4">
        {/* Available */}
        <div>
          <div className="text-sm font-medium text-sky-200 mb-2">
            Available ({available.length})
          </div>
          <ul className="space-y-2 max-h-72 overflow-auto m-0 p-0 list-none">
            {available.map(d => (
              <li
                key={d.id}
                className="rounded-xl border border-white/10 bg-white/5 p-2 flex items-center justify-between"
              >
                <div className="min-w-0">
                  <div className="font-medium text-white truncate">{d.name}</div>
                  {d.description && (
                    <div className="text-xs text-white/70 truncate">{d.description}</div>
                  )}
                </div>
                <button
                  className="text-xs rounded-md bg-indigo-600 hover:bg-indigo-500 text-white px-2 py-1"
                  onClick={() => attach(d.id)}
                >
                  Attach →
                </button>
              </li>
            ))}
            {available.length === 0 && (
              <li className="text-sm text-white/60">No more items.</li>
            )}
          </ul>
        </div>

        {/* Attached */}
        <div>
          <div className="text-sm font-medium text-sky-200 mb-2">
            Attached ({attached.length})
          </div>
          <ul className="space-y-2 max-h-72 overflow-auto m-0 p-0 list-none">
            {attached.map(d => (
              <li
                key={d.id}
                className="rounded-xl border border-white/10 bg-white/5 p-2 flex items-center justify-between"
              >
                <div className="min-w-0">
                  <div className="font-medium text-white truncate">{d.name}</div>
                  {d.description && (
                    <div className="text-xs text-white/70 truncate">{d.description}</div>
                  )}
                </div>
                <button
                  className="text-xs rounded-md bg-white/10 hover:bg-white/20 text-white px-2 py-1"
                  onClick={() => detach(d.id)}
                >
                  ← Detach
                </button>
              </li>
            ))}
            {attached.length === 0 && <li className="text-sm text-white/60">None attached.</li>}
          </ul>
        </div>
      </div>
    </Modal>
  );
}
