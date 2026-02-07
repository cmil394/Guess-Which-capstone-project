import { useState, useRef, useEffect } from "react";
import type { UICard } from "../../pages/AdvancedDash/AdvDeckEditor";
import type { DeckImportProps } from "../modals/DeckEditor/DeckImporter";
import { Action, ActionDestructive } from "./AdvancedUI";
import { ChevronLeft, Download, Pencil, Plus, Trash2 } from "lucide-react";
import RiseIn from "../UI/RiseIn";
import { downloadTemplate } from "../TemplateDeck";

// Types kept the same so you don't need to change callers
// (removed unused imports/hooks and undefined vars from the original)


type ImportMode = "append" | "replace";

type Props = {
  // data
  cards: UICard[];
  visible: { c: UICard; i: number }[];
  deckMeta: { name: string; description: string };
  warnings: string[];
  categories: string[];
  categoryCounts: [string, number][];
  categoryColors: Record<string, string>;
  selectedCat: string | null;

  // actions
  setSelectedCat: (v: string | null) => void;
  setIsAddOpen: (v: boolean) => void;
  setIsCatMgrOpen: (v: boolean) => void;
  setIsDeckEditOpen: (v: boolean) => void;
  setIsColorPickerOpen: (v: boolean) => void;
  setColorTarget: (v: string | null) => void;
  setHasChanges: (v: boolean) => void;
  openPreview: (i: number) => void;
  openIconPicker: (t: "add" | "edit") => void;
  onDeleteAllCards: () => void;

  // utils
  DEFAULT_COLOR: string;
  colorOf: (cat?: string) => string;
  toSrc: (path?: string) => string;
  tintBg: (color?: string) => any;
  withAlpha: (c: string, a?: number) => string;

  // toolbar/file
  mode: ImportMode;
  setMode: (m: ImportMode) => void;
  onImport: (payload: { cards: UICard[]; warnings: string[] }) => void;
  onSaveFile: () => void;
  hasChanges: boolean;
  navigateBack: () => void;
  DeckImport?: React.ComponentType<DeckImportProps>;
};

// ✅ keep makeId here if you use it elsewhere in this file later
const makeId = () =>
  (typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);

export function DeckEditorView(p: Props) {
  const {
    cards,
    visible,
    warnings,
    categories,
    selectedCat,
    setSelectedCat,
    setIsAddOpen,
    setIsCatMgrOpen,
    setIsDeckEditOpen,
    openPreview,
    colorOf,
    toSrc,
    withAlpha,
    mode,
    setMode,
    onImport,
    onSaveFile,
    hasChanges,
    navigateBack,
    deckMeta,
    DeckImport,
  } = p;

  const [tplHover, setTplHover] = useState<"csv" | "txt" | null>(null);

  // --- Category Filter (self‑contained dropdown) ---
  function CategoryFilter({
    value,
    options,
    onChange,
  }: {
    value: string | null;
    options: string[];
    onChange: (v: string) => void;
  }) {
    const [open, setOpen] = useState(false);
    const currentLabel = value || "All";

    useEffect(() => {
      const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
      document.addEventListener("keydown", onKey);
      return () => document.removeEventListener("keydown", onKey);
    }, []);

    return (
      <div className="relative">
        <button
          onClick={() => setOpen((s) => !s)}
          className="
            inline-flex items-center justify-between w-40
            rounded-2xl border border-white/30 bg-white/10
            px-4 py-2 text-sm text-white/90 shadow-sm backdrop-blur-sm
            transition-all hover:bg-white/15 focus:outline-none
            focus:ring-2 focus:ring-violet-400
          "
        >
          <span className="truncate">{currentLabel}</span>
          <svg
            width="16" height="16" viewBox="0 0 24 24"
            className={`ml-2 transition-transform ${open ? "rotate-180" : ""}`}
            stroke="currentColor" strokeWidth="2" fill="none"
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>

        {open && (
          <>
            {/* Backdrop: page-wide click-off target */}
            <div
              className="fixed inset-0 z-40"
              onClick={() => setOpen(false)}
              aria-hidden="true"
            />

            {/* Menu stays anchored to the trigger */}
            <ul
              className="
                absolute z-50 mt-2 w-48 overflow-hidden
                rounded-2xl border border-white/20 bg-slate-900/70
                backdrop-blur-md shadow-xl ring-1 ring-white/10
              "
            >
              {["", ...options].map((opt) => {
                const active = (value ?? "") === opt;
                return (
                  <li
                    key={opt || "__all"}
                    onClick={() => {
                      onChange(opt);
                      setOpen(false);
                    }}
                    className={`
                      px-3 py-2 text-sm cursor-pointer transition-colors
                      ${active
                        ? "bg-gradient-to-r from-indigo-500/40 to-violet-600/40 text-white font-semibold"
                        : "text-white/90 hover:bg-white/10"}
                    `}
                  >
                    {opt || "All"}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    );
  }



  // --- Card visual styles (keep grid rendering the same) ---
  const cardStyles = (baseColor: string) => ({
    outerBg: {
      background: `linear-gradient(135deg, ${withAlpha(baseColor, 0.28)} 0%, ${withAlpha(baseColor, 0.12)} 100%)`,
      boxShadow: `inset 0 0 0 2px ${withAlpha(baseColor, 0.30)}`,
    },
    innerBox: {
      background: "#fff",
      borderRadius: "0.5rem",
      padding: "0.75rem",
      border: `2px solid ${withAlpha(baseColor, 0.35)}`,
      boxShadow: `inset 0 0 0 8px ${withAlpha(baseColor, 0.08)}`,
    },
    titleBox: {
      border: `1px solid ${withAlpha(baseColor, 0.35)}`,
      background: "#fff",
    },
    chipBg: {
      background: withAlpha(baseColor, 0.22),
      color: "rgb(15 23 42)",
      border: `1px solid ${withAlpha(baseColor, 0.35)}`,
    },
  });

  // ---------- Render ----------
  return (
    <RiseIn fade durationMs={1500} distancePx={60}>
      <div className="px-3 sm:px-6 lg:px-8 xl:px-10 2xl:px-12">
        <div className="relative mx-auto w-full max-w-8xl px-6 lg:px-10  space-y-8">
          {/* Header */}
          <div className="max-w-6xl mx-auto px-6 mb-3 flex items-end justify-between gap-4">
            <div className="flex flex-col items-start gap-3 relative">
              <div className="flex items-start gap-3">
                <Action
                  icon={<ChevronLeft className="h-5 w-5" />}
                  label="Back"
                  size="sm"
                  onClick={navigateBack}
                  className="h-10 w-10 flex items-center justify-center [&>div]:gap-0 [&>div>span:last-child]:sr-only"
                />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-3xl font-bold text-white">{deckMeta.name || "Untitled Deck"}</h1>
                    <button
                      className="rounded-lg p-1 ml-2 bg-sky-50 text-sky-600 border border-sky-200/70 shadow-sm hover:bg-sky-100 focus-visible:ring-2 focus-visible:ring-sky-400/40 focus-visible:ring-offset-2"
                      onClick={() => setIsDeckEditOpen(true)}
                      aria-label="Edit deck details"
                      title="Edit deck details"
                    >
                      <Pencil className="md:h-4 md:w-4 xl:h-5 xl:w-5 stroke-[2.5]" />
                    </button>
                  </div>
                  <p className="mt-1 max-w-prose text-white/80">{deckMeta.description || "—"}</p>
                </div>
              </div>
            </div>




            <div className="flex flex-col items-end gap-2">
              <div className="flex items-center gap-2">
                <div className="inline-flex items-center gap-1 rounded-2xl border border-white/20 bg-white/5 p-1 text-sm shadow-inner backdrop-blur-sm">
                                    <button
                    onClick={() => setMode("append")}
                    className={`px-4 py-1.5 rounded-xl font-medium transition-all duration-200 border-0 ${
                      mode === "append"
                        ? " bg-orange-400 text-black shadow-[inset_0_0_8px_rgba(0,0,0,0.3)]"
                        : "text-white/70  bg-sky-800/20 hover:bg-indigo-600/20 hover:text-white"
                    }`}
                  >
                    Append
                  </button>
                  <button
                    onClick={() => setMode("replace")}
                    className={`px-4 py-1.5 rounded-xl font-medium transition-all duration-200 border-0 ${
                      mode === "replace"
                        ? "bg-orange-400 text-black shadow-[inset_0_0_8px_rgba(0,0,0,0.3) ]"
                        : "text-white/70  bg-sky-800/20 hover:bg-indigo-600/20 hover:text-white"
                    }`}
                  >
                    Replace
                  </button>
                </div>
              </div>
            </div>
            
              
            
          </div>
          <div className="max-w-6xl mx-auto grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Action icon={<Plus className="h-5 w-5" />} label="Add card" onClick={() => setIsAddOpen(true)} />
            <Action icon={<Plus className="h-5 w-5" />} label="Add category" onClick={() => setIsCatMgrOpen(true)} />
            <Action icon={<Download className="h-5 w-5" />} label="Download Deck" onClick={onSaveFile} disabled={!cards.length && !hasChanges} />
            {DeckImport && (
              <DeckImport
                onImported={({ cards, warnings }) => onImport({ cards, warnings })}
                accept={["csv", "txt"]}
                showPreview
                showTemplateButtons
                label="Import deck"
                className="inline-flex items-center gap-3"
              />
            )}
          </div>
          <div className="max-w-7xl px-3 mx-auto flex items-center justify-between mt-4">
            <CategoryFilter
              value={selectedCat ?? ""}
              options={categories}
              onChange={(v) => setSelectedCat(v || null)}
            />
            {/* Templates with hover preview */}
            <div className="relative flex items-center gap-2 overflow-visible">
              <span className="text-sm font-medium text-slate-300">Templates:</span>

              {/* ================= CSV ================= */}
              <div
                className="relative inline-block"
                onMouseEnter={() => setTplHover("csv")}
                onMouseLeave={() => setTplHover(null)}
              >
                <button
                  onClick={() => downloadTemplate("csv")}
                  className="px-3 py-1.5 text-xs rounded-lg border bg-white hover:bg-gray-50 transition"
                >
                  CSV
                </button>

                {tplHover === "csv" && (
                  <>
                    <div
                      className="absolute left-0 top-full h-2 w-[380px]"
                      onMouseEnter={() => setTplHover("csv")}
                      onMouseLeave={() => setTplHover(null)}
                    />
                    <div
                      className="absolute left-0 top-full mt-2 z-[9999] w-[380px] max-h-80 overflow-auto
                                rounded-xl border border-slate-300 bg-white shadow-xl ring-1 ring-black/10"
                      onMouseEnter={() => setTplHover("csv")}
                      onMouseLeave={() => setTplHover(null)}
                    >
                      <div className="px-3 py-2 text-[11px] text-slate-500 border-b">CSV format</div>
                      <div className="p-3 space-y-2 text-[11px] text-slate-700">
                        <p>
                          The first line must be <b>headers</b>:
                          <code className="ml-1 text-rose-600 font-semibold">
                            title, description, category, tags
                          </code>
                        </p>
                        <p>
                          <b>Descriptions should start with</b>{" "}
                          <code className="text-indigo-600">This card is described as ...</code>
                          <br />
                          <b>Assume all descriptions already start with that prefix.</b>
                        </p>
                        <pre className="font-mono text-[11px] leading-5 bg-slate-100 text-slate-800 p-2 rounded border border-slate-300 overflow-auto">
                          {`title,description,category,tags
                          "Advocacy or Participatory","This card is described as reality is critically...","Paradigm","qualitative, critical"
                          "Kaupapa Māori Research","This card is described as centres Māori...","Approach","indigenous; community"
                          "Focus Groups","This card is described as group discussions...","Methods","qualitative, interview"`}
                        </pre>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* ================= TXT ================= */}
              <div
                className="relative inline-block"
                onMouseEnter={() => setTplHover("txt")}
                onMouseLeave={() => setTplHover(null)}
              >
                <button
                  onClick={() => downloadTemplate("txt")}
                  className="px-3 py-1.5 text-xs rounded-lg border bg-white hover:bg-gray-50 transition"
                >
                  TXT
                </button>

                {tplHover === "txt" && (
                  <>
                    <div
                      className="absolute left-0 top-full h-2 w-[380px]"
                      onMouseEnter={() => setTplHover("txt")}
                      onMouseLeave={() => setTplHover(null)}
                    />
                    <div
                      className="absolute left-0 top-full mt-2 z-[9999] w-[380px] max-h-80 overflow-auto
                                rounded-xl border border-slate-300 bg-white shadow-xl ring-1 ring-black/10"
                      onMouseEnter={() => setTplHover("txt")}
                      onMouseLeave={() => setTplHover(null)}
                    >
                      <div className="px-3 py-2 text-[11px] text-slate-500 border-b">TXT format</div>
                      <div className="p-3 space-y-2 text-[11px] text-slate-700">
                        <p>
                          One line ={" "}
                          <code className="text-rose-600 font-semibold">
                            title | description | category | tags
                          </code>{" "}
                          (pipe-delimited)
                        </p>
                        <p>
                          <b>Descriptions should start with</b>{" "}
                          <code className="text-indigo-600">This card is described as ...</code>
                          <br />
                          <b>Assume all descriptions already start with that prefix.</b>
                        </p>
                        <pre className="font-mono text-[11px] leading-5 bg-slate-100 text-slate-800 p-2 rounded border border-slate-300 overflow-auto">
                          {`title | description | category | tags
                          Advocacy or Participatory | This card is described as reality is critically... | Paradigm | qualitative, critical
                          Kaupapa Māori Research | This card is described as centres Māori... | Approach | indigenous; community
                          Focus Groups | This card is described as group discussions... | Methods | qualitative, interview`}
                        </pre>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>

            <ActionDestructive
              icon={<Trash2 className="h-5 w-5" />}
              label="Delete all cards"
              onClick={p.onDeleteAllCards}
              size="sm"
            />
          </div>
          
          


          {/* ===== Import warnings ===== */}
          {warnings.length > 0 && (
            <div className="rounded-2xl border border-amber-300/50 bg-amber-50/70 p-3">
              <div className="font-medium text-amber-900">Import warnings</div>
              <ul className="list-disc pl-5 text-sm text-amber-900/90">
                {warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {/* ===== Card grid ===== */}
          <div className="w-full max-w-7xl mx-auto px-6">
          <ul className="grid list-none gap-6 p-1" style={{ gridTemplateColumns: "repeat(auto-fill,minmax(220px,220px))" }}>
            {visible.map(({ c, i }) => {
              const baseColor = (c as UICard).color || p.colorOf(c.category);
              const S = cardStyles(baseColor);

              return (
                <li key={`${c.id}-${i}`}>
                  <button
                    onClick={() => openPreview(i)}
                    className="group w-full cursor-pointer rounded-xl border border-white/15 bg-white/8 p-1 text-left shadow-sm ring-1 ring-black/5 transition hover:-translate-y-0.5 hover:shadow-lg"
                    style={{ aspectRatio: "2 / 3", ...S.outerBg }}
                  >
                    <div className="h-full w-full rounded-lg p-2">
                      <div className="flex h-full min-h-0 flex-col gap-2 rounded-md p-2" style={S.innerBox}>
                        <div className="rounded-sm bg-white px-2 py-1 ring-1 ring-black/10">
                          <span className="block truncate text-[13px] font-semibold text-slate-800">{c.title || "Untitled"}</span>
                        </div>

                        <div className="flex shrink-0 items-center justify-center overflow-hidden rounded-sm ring-1 ring-black/10" style={{ aspectRatio: "6/4" }}>
                          {c.icon ? (
                            <img src={toSrc(c.icon)} alt="" className="h-full w-full object-contain p-4" />
                          ) : (
                            <div className="h-full w-full bg-gradient-to-tr from-stone-300 via-stone-200 to-stone-100" />
                          )}
                        </div>

                        <div className="shrink-0 rounded-sm px-2 py-1 text-[11px] ring-1 ring-black/10" style={S.chipBg}>
                          {c.category || "—"}
                        </div>

                        <div
                          className="min-h-0 flex-1 overflow-hidden rounded-sm bg-white p-2 text-[11px] leading-5 text-stone-800 ring-1 ring-black/10"
                          style={{ display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical" }}
                        >
                          {c.description || <span className="opacity-50">No description.</span>}
                        </div>
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>

          {/* No cards help */}
          {visible.length === 0 && (
            <div className="rounded-xl border border-white/15 bg-white/8 p-4">
              <p className="text-sm text-white/80">No cards yet. Click “Add card” or upload a .txt/.csv file.</p>
            </div>
          )}
        </div>
        </div>
      </div>
    </RiseIn>
  );
}


