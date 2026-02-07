import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../../lib/http";
import DeckImport from "../../components/modals/DeckEditor/DeckImporter";
import { DeckEditorView } from "../../components/advanced/DeckEditorView";
import { DeckEditorModals } from "../../components/modals/DeckEditor/DeckEditorModals";
import type { CardDTO } from "../types";
import { useConfirm } from "../../components/modals/ConfirmModal";
import { Loader2 } from "lucide-react";

/* ---------- types ---------- */
type ImportMode = "replace" | "append";
export type UICard = CardDTO & {
  category?: string;
  imageUrl?: string;
  icon?: string;
  color?: string;
};
export type IconManifest = Record<string, string[]>;

// === 공통 카드 스타일 ===
export function cardStyles(baseColor: string) {
  return {
    outerBg: {
      background: `linear-gradient(135deg, ${withAlpha(baseColor, 0.12)} 0%, ${withAlpha(baseColor, 0.04)} 100%)`,
    } as React.CSSProperties,

    innerBox: {
      background: "white",
      borderRadius: "0.5rem",
      padding: "0.5rem",
      boxShadow: `inset 0 0 0 6px ${withAlpha(baseColor, 0.06)}`,
      border: "1px solid rgba(0,0,0,.1)",
    } as React.CSSProperties,

    chipBg: {
      background: withAlpha(baseColor, 0.10),
      color: "rgb(51 65 85)",
    } as React.CSSProperties,
  };
}


/* ---------- helpers (shared via props) ---------- */
const DEFAULT_COLOR = "hsl(210 80% 55%)";
const norm = (s?: string) => (s ?? "").trim().toLowerCase();

const deckColorsKey = (id?: string) => (id ? `deck_colors_${id}` : null);

function readLocalColors(id?: string): Record<string, string> | null {
  const k = deckColorsKey(id);
  if (!k) return null;
  try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; }
}

function writeLocalColors(id: string, colors: Record<string, string>) {
  const k = deckColorsKey(id);
  if (!k) return;
  localStorage.setItem(k, JSON.stringify(colors));
}
const deckCatsKey = (id?: string) => (id ? `deck_categories_${id}` : null);

function readLocalCategories(id?: string): string[] | null {
  const k = deckCatsKey(id);
  if (!k) return null;
  try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; }
}
function writeLocalCategories(id: string, cats: string[]) {
  const k = deckCatsKey(id);
  if (!k) return;
  localStorage.setItem(k, JSON.stringify(Array.from(new Set(cats))));
}
const toSrc = (path?: string) => {
  if (!path) return path as any;
  if (path.startsWith("data:")) return path;
  const local = path.startsWith("/") ? path : `/${path}`;
  return encodeURI(local);
};

const makeId = () =>
  (typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);

function normalizeCardForApi(c: Partial<UICard>): Omit<UICard, "id"> {
  return {
    title: (c.title ?? "").trim(),
    description: (c.description ?? "").trim(),
    category: (c.category ?? "").trim(),
    imageUrl: c.imageUrl ?? undefined,
    icon: c.icon ?? undefined,
    color: c.color ?? undefined,
  };
}

function hexToHslCss(hex: string) {
  let r = 0, g = 0, b = 0; const m = hex.replace("#", "");
  if (m.length === 3) { r = parseInt(m[0]+m[0],16); g = parseInt(m[1]+m[1],16); b = parseInt(m[2]+m[2],16); }
  else { r = parseInt(m.slice(0,2),16); g = parseInt(m.slice(2,4),16); b = parseInt(m.slice(4,6),16); }
  r/=255; g/=255; b/=255;
  const max=Math.max(r,g,b), min=Math.min(r,g,b);
  let h=0, s=0, l=(max+min)/2, d=max-min;
  if (d) {
    s = d / (1 - Math.abs(2*l-1));
    switch (max) {
      case r: h=60*(((g-b)/d)%6); break;
      case g: h=60*(((b-r)/d)+2); break;
      case b: h=60*(((r-g)/d)+4); break;
    }
  }
  if (h<0) h+=360;
  return `hsl(${Math.round(h)} ${Math.round(s*100)}% ${Math.round(l*100)}%)`;
}
function toHsla(c: string, a: number) {
  if (!c) return `hsla(210 80% 55% / ${a})`;
  if (c.startsWith("#")) c = hexToHslCss(c);
  const m = c.match(/hsl[a]?\(\s*([\d.]+)[,\s]+([\d.]+)%[,\s]+([\d.]+)%/i);
  if (!m) return `hsla(210 80% 55% / ${a})`;
  const [, h, s, l] = m;
  return `hsla(${h} ${s}% ${l}% / ${a})`;
}
const withAlpha = (c: string, a = 0.35) => toHsla(c, a);
const tintBg = (color?: string) => {
  if (!color) return undefined;
  return {
    background: `linear-gradient(135deg, ${toHsla(color, 0.9)} 0%, ${toHsla(color, 0.6)} 100%)`,
  } as const;
};

/* ---------- local deck meta override (fallback) ---------- */
const deckMetaKey = (id?: string) => (id ? `deck_meta_${id}` : null);
const readLocalDeckMeta = (id?: string) => {
  const k = deckMetaKey(id);
  if (!k) return null;
  try {
    return JSON.parse(localStorage.getItem(k) || "null");
  } catch {
    return null;
  }
};
const writeLocalDeckMeta = (id: string, meta: { name: string; description: string }) => {
  const k = deckMetaKey(id);
  if (!k) return;
  localStorage.setItem(k, JSON.stringify(meta));
};

/* ---------- page component ---------- */
export default function AdvDeckEditor() {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const { id: deckId } = useParams();

  // UI/data states
  const [cards, setCards] = useState<UICard[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [mode, setMode] = useState<ImportMode>("append");
  const [selectedCat, setSelectedCat] = useState<string | null>(null);
  const [hasChanges, setHasChanges] = useState(false);
  const [deletingAll, setDeletingAll] = useState(false);
  const [loading, setLoading] = useState(false);
  const [deleting, setdeleting] = useState(false);
  const isBusyScreen = loading;

  // categories + colors
  const [categories, setCategories] = useState<string[]>(["Paradigm", "Approach", "Methods"]);
  const [categoryColors, setCategoryColors] = useState<Record<string, string>>({
    Paradigm: "hsl(210 80% 55%)",
    Approach: "hsl(35 85% 55%)",
    Methods: "hsl(140 60% 45%)",
  });
  const colorOf = (cat?: string) => {
    if (!cat) return DEFAULT_COLOR;
    const table = Object.fromEntries(Object.entries(categoryColors).map(([k, v]) => [norm(k), v]));
    return table[norm(cat)] ?? DEFAULT_COLOR;
  };

  // deck meta
  const [deckMeta, setDeckMeta] = useState({ name: "", description: "" });
  const [isDeckEditOpen, setIsDeckEditOpen] = useState(false);
  const [deckNameInput, setDeckNameInput] = useState("");
  const [deckDescInput, setDeckDescInput] = useState("");

  // icons
  const [iconManifest, setIconManifest] = useState<IconManifest | null>(null);
  const [customIcons, setCustomIcons] = useState<string[]>([]);
  const [isIconPickerOpen, setIsIconPickerOpen] = useState(false);
  const [iconPickerTarget, setIconPickerTarget] = useState<"add" | "edit">("add");

  // modals
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [isColorPickerOpen, setIsColorPickerOpen] = useState(false);
  const [colorTarget, setColorTarget] = useState<string | null>(null);
  const [isCatMgrOpen, setIsCatMgrOpen] = useState(false);

  /* ---------- derived ---------- */
  const visible = useMemo(
    () =>
      cards
        .map((c, i) => ({ c, i }))
        .filter(({ c }) => !selectedCat || norm(c.category) === norm(selectedCat)),
    [cards, selectedCat]
  );

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of cards) {
      const key = norm(c.category);
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([k, n]) => [k || "", n] as [string, number])
      .sort((a, b) => b[1] - a[1]);
  }, [cards]);

  /* ---------- effects ---------- */
  useEffect(() => {
    const base = import.meta.env.BASE_URL || "/";
    fetch(`${base}icons/index.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setIconManifest)
      .catch(() => setIconManifest(null));
  }, []);

  useEffect(() => {
    if (!deckId) return;
    api
      .get(`/api/decks/${deckId}`)
      .then((res) => {
        const serverName = res.data?.name ?? "Untitled Deck";
        const serverDesc = res.data?.description ?? "";
        const serverColors = res.data?.category_colors ?? null;
        const local = readLocalDeckMeta(deckId);
        const name = local?.name?.trim?.() || serverName;
        const description = local?.description?.trim?.() || serverDesc;
        setDeckMeta({ name, description });
        setDeckNameInput(name);
        setDeckDescInput(description);
        if (serverColors && Object.keys(serverColors).length > 0) {
          setCategoryColors(serverColors);
          console.log("✅ Loaded category colors from backend:", serverColors);
        }
      })
      .catch(() => {
        const local = readLocalDeckMeta(deckId);
        if (local) {
          setDeckMeta(local);
          setDeckNameInput(local.name);
          setDeckDescInput(local.description);
        } else {
          setDeckMeta({ name: "Untitled Deck", description: "" });
        }
      });
  }, [deckId]);



  useEffect(() => {
    if (!deckId) return;

    let aborted = false;
    setLoading(true);

    (async () => {
      try {
        const res = await api.get(`/api/decks/${deckId}/cards`);
        if (aborted) return;

        const raw = res.data.cards || res.data || [];
        const withIds = (raw as UICard[]).map((c) => ({
          ...c,
          id: c.id && String(c.id).trim() ? c.id : makeId(),
        }));
        setCards(withIds);
      } catch {
        if (aborted) return;
        setCards([]);
      } finally {
        if (!aborted) setLoading(false);
      }
    })();

    return () => { aborted = true; };
  }, [deckId]);

  useEffect(() => {
    if (!deckId) return;

    const localCats = readLocalCategories(deckId) ?? [];
    const fromCards = Array.from(
      new Set(cards.map(c => (c.category ?? "").trim()).filter(Boolean))
    );
    const merged = Array.from(new Set([...categories, ...localCats, ...fromCards]));
    setCategories(merged);

    setCatsHydrated(true);
  }, [deckId, cards]);



  const [colorsHydrated, setColorsHydrated] = useState(false);
  const [catsHydrated, setCatsHydrated] = useState(false);

  useEffect(() => {
    if (!deckId || !catsHydrated) return;
    writeLocalCategories(deckId, categories);
  }, [categories, deckId, catsHydrated]);

  useEffect(() => {
    if (!deckId) return;
    const local = readLocalColors(deckId);
    if (local) setCategoryColors(local);
    // 이제부터 write 허용
    setColorsHydrated(true);
  }, [deckId]);

  useEffect(() => {
    if (!deckId || !colorsHydrated) return;
    writeLocalColors(deckId, categoryColors);
  }, [categoryColors, deckId, colorsHydrated]);


  useEffect(() => {
    const dataIcons = cards
      .map((c) => c.icon)
      .filter((x): x is string => !!x && x.startsWith("data:"));
    setCustomIcons((prev) => Array.from(new Set([...prev, ...dataIcons])));
  }, [cards]);

  /* ---------- deck meta save ---------- */
  const handleSaveDeckMeta = async () => {
    if (!deckId) return;
    const payload = { name: deckNameInput.trim(), description: deckDescInput.trim() };
    writeLocalDeckMeta(deckId, payload);
    try {
      await api.patch(`/api/decks/${deckId}`, payload);
    } catch {}
    setDeckMeta(payload);
    setIsDeckEditOpen(false);
    window.dispatchEvent(new CustomEvent("deck:updated", { detail: { id: deckId, ...payload } }));
  };



  const handleAddCard = async (body: Omit<UICard, "id">) => {
    if (!deckId) return;

    const tempId = makeId();
    setCards(prev => [...prev, { ...body, id: tempId } as UICard]);
    setHasChanges(true);

    try {
      const res = await api.post(`/api/decks/${deckId}/cards`, body);
      const added = (res.data.card ?? res.data) as UICard;
      const realId = added?.id && String(added.id).trim() ? added.id : tempId;

      setCards(prev => prev.map(c => (c.id === tempId ? { ...added, id: realId } : c)));
    } catch {
      setCards(prev => prev.filter(c => c.id !== tempId));
    }
  };


  const handleEditCard = async (cardId: string, body: Partial<UICard>) => {
    if (!deckId) return;
    try {
      const res = await api.patch(`/api/decks/${deckId}/cards/${cardId}`, body);
      const updated = res.data.card ?? res.data;
      setCards((prev) => prev.map((c) => (c.id === cardId ? { ...c, ...updated } : c)));
      setHasChanges(true);
    } catch {
      setCards((prev) => prev.map((c) => (c.id === cardId ? { ...c, ...body } as UICard : c)));
      setHasChanges(true);
    }
  };

  const handleDeleteCard = async (cardId: string) => {
    if (!deckId) return;

    const ok = await confirm({
      title: "Delete this card?",
      message: (
        <div className="space-y-2 text-sm">
          <p>
            Are you sure you want to permanently delete this card?
          </p>
          <p className="text-amber-400">
            This action cannot be undone.
          </p>
        </div>
      ),
      confirmText: "Delete card",
      cancelText: "Cancel",
      dangerous: true,
      width: 400,
    });

    if (!ok) return;

    try {
      await api.delete(`/api/decks/${deckId}/cards/${cardId}`);
      setCards((prev) => prev.filter((c) => c.id !== cardId));
      setHasChanges(true);
    } catch {
      // Even if the request fails, remove locally
      setCards((prev) => prev.filter((c) => c.id !== cardId));
      setHasChanges(true);
    }
  };

  const removeCategory = (cat: string) => {
    const target = norm(cat);
    setCategories((prev) => prev.filter((c) => norm(c) !== target));
    setCategoryColors((prev) => {
      const next = { ...prev };
      delete next[target];
      return next;
    });
    setCards((prev) => prev.filter((c) => norm(c.category) !== target));
    setSelectedCat((s) => (s && norm(s) === target ? null : s));
    setHasChanges(true);
  };

    const handleDeleteAllCards = async () => {
    if (!cards.length) return;

    const ok = await confirm({
      title: "Delete all cards?",
      message: (
        <div className="space-y-2">
          <p>This will permanently remove <b>{cards.length}</b> cards from this deck.</p>
          <p className="text-amber-400">This action cannot be undone.</p>
        </div>
      ),
      confirmText: "Delete all",
      cancelText: "Cancel",
      dangerous: true,
      width: 460,
    });
    if (!ok) return;

    setDeletingAll(true);
    const original = cards.slice();
    setCards([]);
    setHasChanges(true);

    try {

      await api.delete(`/api/decks/${deckId}/cards`);

    } catch (e) {
        setCards(original);
    } finally {
      setDeletingAll(false);
    }
  };

  /* ---------- import ---------- */
  const handleImported = async ({
    cards: imported,
    warnings,
  }: {
    cards: CardDTO[];
    warnings: string[];
  }) => {
    setWarnings(warnings);
    if (!deckId) return;

    try {
      const ok = await confirm({
        title: mode === "replace" ? "Replace current deck?" : "Append to deck?",
        message: (
          <div className="space-y-2 text-sm">
            <p>
              You’re about to{" "}
              <b>{mode === "replace" ? "replace" : "append to"}</b> the current deck,
              importing <b>{imported.length}</b> cards in one request.
            </p>
            <ul className="list-disc pl-5">
              <li>Current cards: <b>{cards.length}</b></li>
              <li>Imported cards: <b>{imported.length}</b></li>
              {warnings.length > 0 && <li>Import warnings: <b>{warnings.length}</b></li>}
            </ul>
          </div>
        ),
        confirmText: mode === "replace" ? "Replace deck" : "Append cards",
        cancelText: "Cancel",
        dangerous: mode === "replace",
        width: 480,
      });
      if (!ok) return;

      // ✅ Replace mode: clear old cards first
      if (mode === "replace" && cards.length > 0) {
        try {
          await api.delete(`/api/decks/${deckId}/cards`);
          setCards([]);
        } catch (err) {
          console.warn("Failed to delete existing cards, continuing:", err);
        }
      }

      // ✅ Bulk add all imported cards at once
      console.log("🚀 Sending bulk import request...");
      const res = await api.post(`/api/decks/${deckId}/cards/bulk`, { cards: imported });
      const added = res.data.added ?? imported;

      // Update local state
      setCards((prev) => [...prev, ...added.map((c: any) => ({
        ...c,
        id: c.id && String(c.id).trim() ? c.id : makeId(),
      }))]);

      console.log(`✅ Finished bulk importing ${added.length} cards.`);
      setHasChanges(true);
    } catch (e) {
      console.error("Bulk import failed:", e);
    }
  };

  /* ---------- save to txt ---------- */
  const saveDeckAsTxt = () => {
    const sanitize = (v?: string) => (v ?? "").replaceAll("\n", "\\n").replaceAll("|", "\\|");
    const lines = cards.map(
      (raw) => `${sanitize(raw.title)} | ${sanitize(raw.description)} | ${sanitize(raw.category)}`
    );
    const text = ["# One card per line: title | description | category", "# Comments are ignored", "", ...lines].join("\n");
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    a.download = `deck-${stamp}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setHasChanges(false);
  };

  if (isBusyScreen) {
    return (
      <div className="mx-auto w-full max-w-[1800px] px-4 sm:px-6 2xl:px-8 py-6">
        <div className="grid place-items-center min-h-[60vh]">
          <div className="flex flex-col items-center gap-3 text-white transition-opacity duration-200"
              role="status" aria-busy="true" aria-live="polite">
            <Loader2 className="h-10 w-10 animate-spin" />
            <p className="text-lg">
              {deleting ? "Deleting Deck" : "Loading…"}
            </p>
          </div>
        </div>
      </div>
    );
  }

  /* ---------- render ---------- */
  return (
    <div className="mx-auto w-full max-w-[1800px] px-4 sm:px-6 2xl:px-8 py-6 space-y-8">
      <DeckEditorView
        // data
        cards={cards}
        visible={visible}
        warnings={warnings}
        deckMeta={deckMeta}
        categories={categories}
        categoryCounts={categoryCounts}
        categoryColors={categoryColors}
        selectedCat={selectedCat}
        onDeleteAllCards={handleDeleteAllCards}
        // actions
        setSelectedCat={setSelectedCat}
        setIsAddOpen={setIsAddOpen}
        setIsCatMgrOpen={setIsCatMgrOpen}
        setIsDeckEditOpen={setIsDeckEditOpen}
        setIsColorPickerOpen={setIsColorPickerOpen}
        setColorTarget={setColorTarget}
        setHasChanges={setHasChanges}
        openPreview={setPreviewIndex}
        openIconPicker={(t) => {
          setIconPickerTarget(t);
          setIsIconPickerOpen(true);
        }}
        // utils
        DEFAULT_COLOR={DEFAULT_COLOR}
        colorOf={colorOf}
        toSrc={toSrc}
        tintBg={tintBg}
        withAlpha={withAlpha}
        // toolbar/file
        mode={mode}
        setMode={setMode}
        onImport={({ cards, warnings }) => handleImported({ cards, warnings })}
        onSaveFile={saveDeckAsTxt}
        hasChanges={hasChanges}
        navigateBack={() => navigate("/", { state: { tab: "advanced-library" } })}
        // external importer (render prop)
        DeckImport={DeckImport}
      />

      <DeckEditorModals
        // toggles
        isAddOpen={isAddOpen}
        setIsAddOpen={setIsAddOpen}
        isEditOpen={isEditOpen}
        setIsEditOpen={setIsEditOpen}
        isDeckEditOpen={isDeckEditOpen}
        setIsDeckEditOpen={setIsDeckEditOpen}
        isIconPickerOpen={isIconPickerOpen}
        setIsIconPickerOpen={setIsIconPickerOpen}
        isColorPickerOpen={isColorPickerOpen}
        setIsColorPickerOpen={setIsColorPickerOpen}
        isCatMgrOpen={isCatMgrOpen}
        setIsCatMgrOpen={setIsCatMgrOpen}
        previewIndex={previewIndex}
        setPreviewIndex={setPreviewIndex}
        iconPickerTarget={iconPickerTarget}
        setIconPickerTarget={setIconPickerTarget}
        colorTarget={colorTarget}
        setColorTarget={setColorTarget}
        // data
        deckId={deckId!}
        cards={cards}
        setCards={setCards}
        deckMeta={deckMeta}
        deckNameInput={deckNameInput}
        setDeckNameInput={setDeckNameInput}
        deckDescInput={deckDescInput}
        setDeckDescInput={setDeckDescInput}
        categories={categories}
        setCategories={setCategories}
        categoryColors={categoryColors}
        setCategoryColors={setCategoryColors}
        iconManifest={iconManifest}
        customIcons={customIcons}
        setCustomIcons={setCustomIcons}
        // actions
        handleSaveDeckMeta={handleSaveDeckMeta}
        handleAddCard={handleAddCard}
        handleEditCard={handleEditCard}
        handleDeleteCard={handleDeleteCard}
        removeCategory={removeCategory}
        // utils
        colorOf={colorOf}
        toSrc={toSrc}
        tintBg={tintBg}
        withAlpha={withAlpha}
        setHasChanges={setHasChanges}
      />
    </div>
  );
}
