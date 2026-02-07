// src/components/teacher/TeacherEntityManager.tsx
import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { RefreshButton } from "../UI/TeacherComponents";
import { useConfirm } from "../modals/ConfirmModal";
import type { ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import { ActionPrimary, ActionDestructive } from "./AdvancedUI";

const clear = " text-md text-slate-400 underline decoration-dotted hover:text-slate-300 bg-transparent border-0  ml-auto appearance-none" 

type Id = string;

export type TeacherEntityManagerProps<T> = {
  title: string;
  subtitle?: string;

  /** Fetch all items */
  fetchItems: (signal?: AbortSignal) => Promise<T[]>;

  /** List basics */
  keyFor: (item: T) => Id;
  nameFor: (item: T) => string;

  /** Optional CRUD */
  onCreate?: () => Promise<T>;
  onDelete?: (id: Id) => Promise<void>;
    deleteConfirm?: {
    title?: string;
    message?: string;
    confirmText?: string;
    cancelText?: string;
  };

  onUpdateLocal?: (id: Id, patch: Partial<T>) => void; // to reflect external modals/edits

  /** Custom right-side content */
  renderActions?: (args: {
    selected: T | null;
    busy: boolean;
    setBusy: (b: boolean) => void;
    deleteSelected: () => Promise<void>;
    DeleteButton: (props: { className?: string; children?: React.ReactNode }) => ReactNode;
  }) => React.ReactNode;

  renderDetails?: (args: { selected: T | null }) => React.ReactNode;

  /** Styling */
  maxWidthClass?: string; // default 7xl to match your dashboard
};

export default function TeacherEntityManager<T>({
  title,
  subtitle,
  fetchItems,
  keyFor,
  nameFor,
  onCreate,
  onDelete,
  deleteConfirm,
  onUpdateLocal,
  renderActions,
  renderDetails,
  maxWidthClass = "max-w-6xl",
}: TeacherEntityManagerProps<T>) {
  const [items, setItems] = useState<T[]>([]);
  const [selectedId, setSelectedId] = useState<Id | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>("");

  const listRef = useRef<HTMLUListElement | null>(null);

  const confirm = useConfirm();

  const selected = useMemo(
    () => items.find((x) => keyFor(x) === selectedId) ?? null,
    [items, selectedId, keyFor]
  );

  const deleteSelected = async () => {
    await handleDelete(); // confirm -> onDelete -> local remove
  };

  const DeleteButton = ({ className = "" }: { className?: string }) => (
    <ActionDestructive
      icon={<Trash2 className="h-4 w-4" />}
      label="Delete"
      size="sm"
      disabled={!selected || busy}
      onClick={deleteSelected}
      className={className}
    />
  );

function load({ isRefresh = false }: { isRefresh?: boolean } = {}) {
  setError("");
  isRefresh ? setRefreshing(true) : setLoading(true);

  const controller = new AbortController();

  (async () => {
    try {
      const data = await fetchItems(controller.signal);
      setItems(data ?? []);
      if (data?.[0]) setSelectedId(keyFor(data[0]));
    } catch (e: any) {
      if (e?.name !== "AbortError") setError(e?.message ?? "Failed to load");
    } finally {
      isRefresh ? setRefreshing(false) : setLoading(false);
    }
  })();

  // return a synchronous cleanup fn
  return () => controller.abort();
}

useEffect(() => {
  const cancel = load();
  return cancel; // <- now a function
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, []);

  // Allow parent to patch a single item (e.g., after modal save)
  useEffect(() => {
    if (!onUpdateLocal) return;
    // parent can call onUpdateLocal(id, patch); we just expose setItems to them via closure if needed
  }, [onUpdateLocal]);

  const handleCreate = async () => {
    if (!onCreate) return;
    setBusy(true);
    try {
      const created = await onCreate();
      setItems((prev) => [...prev, created]);
      setSelectedId(keyFor(created));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!onDelete || !selectedId) return;
    setBusy(true);
    try {
      const ok = await confirm({
        title: deleteConfirm?.title ?? "Delete item?",
        message: deleteConfirm?.message ?? "Are you sure you want to delete this item?",
        confirmText: deleteConfirm?.confirmText ?? "Delete",
        cancelText: deleteConfirm?.cancelText ?? "Cancel",
        dangerous: true,
      });

      if (!ok) return;

      await onDelete(selectedId); 

      setItems((prev) => prev.filter((x) => keyFor(x) !== selectedId));
      setSelectedId(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`w-full  mx-auto ${maxWidthClass} px-3 sm:px-6 lg:px-8 xl:px-10 2xl:px-12`}>
      {/* header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white">{title}</h1>
          {subtitle && <p className="text-sm text-white/70">{subtitle}</p>}
        </div>
        <RefreshButton title="Refresh" refreshing={refreshing || loading} onClick={() => load({ isRefresh: true })} />
      </div>

      {/* body */}
      <div className="mt-6 grid grid-cols-12 gap-6 items-stretch">
        {/* Left list */}
        <aside className="col-span-12 lg:col-span-4">
          <div className="manager-container-tw h-full flex flex-col max-h-[80vh] 2xl:max-h-[70vh]">
            <div className="px-4 py-3 border-b border-white/10 text-white/90 font-semibold 2xl:text-xl">Created</div>
            <div className="flex-1 min-h-0 overflow-y-auto">
              <ul className="p-3 space-y-2 list-none" ref={listRef}>
                {loading && <li className="text-white/70 text-sm px-1 py-2">Loading…</li>}
                {error && <li className="text-rose-300 text-sm px-1 py-2">{error}</li>}
                {!loading && !error && items.length === 0 && (
                  <li className="text-white/60 text-sm px-1 py-2">No items yet.</li>
                )}
                {!loading &&
                  !error &&
                  items.map((it) => {
                    const id = keyFor(it);
                    const active = id === selectedId;
                    return (
                      <li key={id}>
                        <button
                          onClick={() => setSelectedId((prev) => (prev === id ? null : id))}
                          className={`w-full text-left rounded-xl border px-4 py-3 transition ${
                            active
                              ? "bg-indigo-500/15 border-indigo-400/30 text-white"
                              : "bg-white/5 hover:bg-white/10 border-white/10 text-white/90"
                          }`}
                        >
                          <div className="font-medium truncate">{nameFor(it)}</div>
                        </button>
                      </li>
                    );
                  })}
              </ul>
              
            </div>

            {/* footer */}
            <div className="px-4 py-3 border-t border-white/10 flex flex-col items-start gap-2">
              {selectedId && (
                <button
                  onClick={() => setSelectedId(null)}
                  className={clear}
                >
                  Clear
                </button>
              )}

              {onCreate && (
                <ActionPrimary
                  icon={<Plus className="h-4 w-4" />}
                  label="Create"
                  size="sm"
                  disabled={busy}
                  onClick={handleCreate}
                  fullWidth
                />
              )}
            </div>
          </div>
        </aside>

        {/* Right pane */}  
        <section className="col-span-12 lg:col-span-8 flex flex-col space-y-6 h-full max-h-[80vh] 2xl:max-h-[70vh]">
          {/* actions card */}
          {renderActions && (
            <motion.div
              className="manager-container-tw p-3 shrink-0 "
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
            >
              {renderActions({ selected, busy, setBusy, deleteSelected, DeleteButton })}
            </motion.div>
            
          )}
          

          {/* details card */}
          <motion.div
            className="manager-container-tw p-3 2xl:p-5 flex-1"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
          >
            {renderDetails ? (
              renderDetails({ selected })
            ) : selected ? (
              <div className="text-white/80">Details for <span className="font-semibold">{nameFor(selected)}</span></div>
            ) : (
              <div className="h-full grid place-items-center text-white/60">No selection</div>
            )}
          </motion.div>
        </section>
      </div>
    </div>
  );
}
