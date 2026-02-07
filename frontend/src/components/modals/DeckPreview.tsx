// src/components/modals/PreviewDeckModal.tsx
import { useEffect, useMemo, useState } from "react";
import { Modal, BtnSecondary } from "./QuickEdit/ModalUICmpnts";
import api from "../../lib/http"; // axios instance


// === category color map: read from localStorage ===
const colorsKeyCandidates = (deckId?: string) => [
  deckId ? `deck:${deckId}:categoryColors` : "",
  deckId ? `categoryColors:${deckId}` : "",
  deckId ? `deck_colors_${deckId}` : "",
  "categoryColors",
].filter(Boolean);

function readLocalColors(deckId?: string): Record<string, string> {
  for (const k of colorsKeyCandidates(deckId)) {
    try {
      const raw = localStorage.getItem(k);
      if (raw) return JSON.parse(raw);
    } catch {}
  }
  return {};
}

const norm = (s?: string) =>
  (s ?? "").trim().toLowerCase().replace(/\s+/g, " ");

const buildMap = (m?: Record<string, string>) =>
  Object.fromEntries(Object.entries(m ?? {}).map(([k, v]) => [norm(k), v]));

const withAlpha = (color: string, a = 1) => {
  if (!color) return `rgba(100,116,139,${a})`;
  const c = color.trim();
  const m6 = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(c);
  const m3 = /^#?([a-f\d])([a-f\d])([a-f\d])$/i.exec(c);
  if (m6 || m3) {
    const R = (h: string) => parseInt(h.length === 1 ? h + h : h, 16);
    const [r, g, b] = m6
      ? [R(m6[1]), R(m6[2]), R(m6[3])]
      : [R(m3![1]), R(m3![2]), R(m3![3])];
    return `rgba(${r},${g},${b},${a})`;
  }
  const pct = Math.round(a * 100);
  return `color-mix(in srgb, ${c} ${pct}%, transparent)`;
};

// Minimal UICard shape used by the preview
export type UICard = {
  id: string;
  title?: string;
  description?: string;
  category?: string;
  color?: string;
  icon?: string; // path or URL
};

export default function PreviewDeckModal({
  open,
  onClose,
  deckId,
  initialCards,
}: {
  open: boolean;
  onClose: () => void;
  deckId?: string;          // if provided, we fetch
  initialCards?: UICard[];  // optional fast path (skip fetch)
}) {
  // ---------- helpers (local fallbacks so call site stays simple) ----------
  const colorOf = (cat?: string) => {
    const map: Record<string, string> = {
      Paradigm: "#f59e0b",
      Method: "#3b82f6",
      Approach: "#10b981",
    };
    return (cat && map[cat]) || "#64748b"; // slate-ish default
  };


  const toSrc = (p?: string) => (p ? p : "/Images/placeholder.svg");

  // ---------- state ----------
  const demo: UICard[] = useMemo(
    () => [
      { id: "E190A2", title: "Focus Groups", description: "Group interview technique for rich, qualitative data.", category: "Approach" },
      { id: "321536", title: "Qualitative Research", description: "Inquiry focusing on meaning, context, and experiences.", category: "Method" },
      { id: "237544", title: "Observational Research", description: "Systematically watching subjects to understand behavior in context.", category: "Method" },
      { id: "685AE3", title: "Interpretivism", description: "Emphasizes understanding meaning behind social phenomena.", category: "Paradigm" },
    ],
    []
  );

  const [cards, setCards] = useState<UICard[]>(initialCards ?? []);
  const [index, setIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string>("");

  const mergedColorMap = useMemo(() => buildMap(readLocalColors(deckId)), [deckId]);

  const getColor = (card?: UICard) => {
    const fallback = colorOf();
    if (!card) return fallback;
    const key = norm(card.category);
    return mergedColorMap[key] || card.color || colorOf(card.category) || fallback;
  };

  // Reset index whenever we open or card count changes
  useEffect(() => {
    if (!open) return;
    setIndex(0);
  }, [open, cards.length]);

  // Fetch by deckId when opened (unless initialCards provided)
  useEffect(() => {
    if (!open) return;

    if (!deckId) {
      setCards(initialCards ?? demo);
      return;
    }

    let aborted = false;

    (async () => {
      try {
        setLoading(true);
        setErr("");
        setCards([]);

        const url = `/api/decks/${encodeURIComponent(deckId)}/cards`;
        const { data } = await api.get<any>(url);

        // Support both [{...}] or { cards: [{...}] }
        const list: UICard[] = Array.isArray(data) ? data : Array.isArray(data?.cards) ? data.cards : [];

        if (!aborted) {
          setCards(list);
          setIndex(0);
        }
      } catch (e: any) {
        if (!aborted) {
          const msg = e?.response?.data?.detail || e?.response?.statusText || e?.message || "Failed to load deck.";
          setErr(msg);
        }
      } finally {
        if (!aborted) setLoading(false);
      }
    })();

    return () => {
      aborted = true;
    };
  }, [open, deckId, initialCards, demo]);

  // Keyboard nav when content is present
  useEffect(() => {
    if (!open || !cards.length) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setIndex((i) => Math.min(i + 1, cards.length - 1));
      if (e.key === "ArrowLeft") setIndex((i) => Math.max(i - 1, 0));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, cards.length]);

  // ---------- derived ----------
  const previewCard = cards[index];

  // ---------- styles ----------
  const baseColor = getColor(previewCard);
  const S = {
    outerBg: {
      background: `linear-gradient(135deg, ${withAlpha(baseColor, 0.28)} 0%, ${withAlpha(baseColor, 0.12)} 100%)`,
      boxShadow: `inset 0 0 0 2px ${withAlpha(baseColor, 0.3)}`,
    },
    innerBox: {
      background: "#fff",
      borderRadius: "0.5rem",
      padding: "0.75rem",
      border: `2px solid ${withAlpha(baseColor, 0.35)}`,
      boxShadow: `inset 0 0 0 8px ${withAlpha(baseColor, 0.08)}`,
    },
    chipBg: {
      background: withAlpha(baseColor, 0.22),
      color: "rgb(15 23 42)",
      border: `1px solid ${withAlpha(baseColor, 0.35)}`,
    },
  } as const;

  // ---------- guards ----------
  if (!open) return null;

  // ---------- UI ----------
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={previewCard?.title || "Deck Preview"}
      size="lg"
      zIndex={1000}
      footer={
        // read-only: just Close (no Edit/Delete)
        <BtnSecondary onClick={onClose}>Close</BtnSecondary>
      }
    >
      {/* Loading / Error / Empty */}
      {loading && <div className="py-10 text-center text-slate-500">Loading deck…</div>}
      {!loading && err && (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {err}
        </div>
      )}
      {!loading && !err && cards.length === 0 && (
        <div className="py-10 text-center text-slate-500">No cards found.</div>
      )}

      {!loading && !err && cards.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-start justify-between">
            <div className="flex gap-2">
              <BtnSecondary onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0}>
                ‹ Prev
              </BtnSecondary>
              <BtnSecondary
                onClick={() => setIndex((i) => Math.min(cards.length - 1, i + 1))}
                disabled={index >= cards.length - 1}
              >
                Next ›
              </BtnSecondary>
            </div>
            <span className="text-xs text-slate-400 mt-2">
              Card {index + 1} of {cards.length}
            </span>
          </div>

          <div className="flex justify-center">
            <div
              className="rounded-xl bg-stone-200 p-[10px] shadow-xl"
              style={{ width: "clamp(240px, min(70vw, calc(60vh / 1.5)), 520px)",
                aspectRatio: "2 / 3" }}
            >
              <div className="h-full w-full rounded-lg p-1" style={S.outerBg}>
                <div className="h-full w-full rounded-md flex flex-col gap-3" style={S.innerBox}>
                  {/* Title */}
                  <div className="rounded-sm bg-white px-3 py-2 ring-1 ring-black/10">
                    <span className="block truncate text-[15px] font-bold text-slate-900">
                      {previewCard.title || "Untitled"}
                    </span>
                  </div>

                  {/* Icon */}
                  <div
                    className="w-full overflow-hidden rounded-sm ring-1 ring-black/10 flex items-center justify-center"
                    style={{ aspectRatio: "6 / 4" }}
                  >
                    {previewCard.icon ? (
                      <img
                        src={toSrc(previewCard.icon)}
                        alt=""
                        className="h-full w-full object-contain p-6"
                      />
                    ) : (
                      <div className="h-full w-full bg-gradient-to-tr from-stone-300 via-stone-200 to-stone-100" />
                    )}
                  </div>

                  {/* Category */}
                  <div className="rounded-sm px-3 py-2 text-[12px] ring-1 ring-black/10" style={S.chipBg}>
                    {previewCard.category || "—"}
                  </div>

                  {/* Description */}
                  <div className="grow rounded-sm bg-white p-3 text-[12px] leading-6 text-slate-800 ring-1 ring-black/10 overflow-auto">
                    {previewCard.description || "No description."}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
