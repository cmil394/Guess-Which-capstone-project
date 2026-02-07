import { useState } from "react";
import { Modal, BtnPrimary, BtnSecondary, UI } from "../QuickEdit/ModalUICmpnts";
import { api } from "../../../lib/http";

import { ColorChip } from "./ColorChip";

export function CategoryManagerModal({
  open,
  onClose,
  categories,
  counts,
  categoryColors,
  setCategoryColors,
  setCategories,
  openColorFor,
  removeCategory,
  deckId,
}: {
  open: boolean;
  onClose: () => void;
  categories: string[];
  counts: Map<string, number> | Array<[string, number]>;
  categoryColors: Record<string, string>;
  setCategoryColors: (u: Record<string, string> | ((p: Record<string, string>) => Record<string, string>)) => void;
  setCategories: (u: string[] | ((p: string[]) => string[])) => void;
  openColorFor: (cat: string) => void;
  removeCategory: (cat: string) => void;
  deckId: string;
}) {
  const [name, setName] = useState("");
  const countMap = Array.isArray(counts) ? new Map(counts) : counts;
  const list: Array<[string, number]> = Array.from(
    new Set([
      ...categories.map((c) => (c ?? "").trim()),
      ...Array.from(countMap.keys()).map((k) => (k ?? "").trim()),
    ])
  ).map((cat) => [cat, countMap.get(cat) ?? 0] as [string, number]);

  const handleAdd = async () => {
    const v = name.trim();
    if (!v) return;

    setCategories((prev) => {
      const updatedCats = prev.includes(v) ? prev : [...prev, v];

      const newColor = "hsl(210 80% 55%)";
      const updatedColors = {
        ...categoryColors,
        [v]: categoryColors[v] || newColor,
      };
      setCategoryColors(updatedColors);

      if (deckId) {
        try {
          api.patch(`/api/decks/${deckId}`, {
            categories: updatedCats,
            category_colors: updatedColors,
          });
          console.log("New category and color saved to backend");
        } catch (error) {
          console.error("Failed to save new category:", error);
        }
      }

      return updatedCats;
    });

    setName("");
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Manage Categories"
      size="md"
      footer={<BtnSecondary onClick={onClose}>Close</BtnSecondary>}
    >
      <div className="space-y-3 text-sky-100">
        <div className="flex gap-2">
          <input
            className={UI.input}
            placeholder="New category name…"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleAdd()}
          />
          <BtnPrimary onClick={handleAdd}>Add</BtnPrimary>
        </div>

        <div className="max-h-[60vh] overflow-auto divide-y divide-slate-700/30">
          {list.length === 0 && (
            <div className="text-sm text-slate-400 p-2">No categories yet.</div>
          )}
          {list.map(([cat, n]) => (
            <div key={cat || "uncat"} className="flex items-center justify-between py-2">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="inline-block h-4 w-4 rounded-sm ring-1 ring-black/10"
                  style={{ background: categoryColors[cat] }}
                />
                <span className="truncate text-sm font-medium text-slate-200">
                  {cat || "Uncategorized"}
                </span>
                <span className="text-xs text-slate-400 ml-1">({n ?? 0})</span>
              </div>
              <div className="flex items-center gap-2">
                {cat && (
                  <ColorChip
                    color={categoryColors[cat]}
                    size={18}
                    title="Change color"
                    onClick={() => openColorFor(cat)}
                  />
                )}
                {cat && (
                  <button
                    className="rounded-md border border-red-500/50 px-2 py-1 text-xs text-red-400 hover:bg-red-500/20"
                    onClick={async () => {
                      if (!confirm(`Delete "${cat}"? Cards in this category will be deleted.`)) return;

                      removeCategory(cat);

                      if (deckId) {
                        try {
                          const updatedCategories = categories.filter((c) => c !== cat);
                          const updatedColors = { ...categoryColors };
                          delete updatedColors[cat];

                          await api.patch(`/api/decks/${deckId}`, {
                            categories: updatedCategories,
                            category_colors: updatedColors,
                          });

                          console.log(`Category "${cat}" deleted from backend`);
                          setCategoryColors(updatedColors);
                          setCategories(updatedCategories);
                        } catch (error) {
                          console.error(`Failed to delete category "${cat}":`, error);
                        }
                      }
                    }}
                  >
                    Delete
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
}