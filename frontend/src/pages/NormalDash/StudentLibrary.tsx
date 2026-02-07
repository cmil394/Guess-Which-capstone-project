import { useEffect, useRef, useState } from "react";
import api from "../../lib/http";
import RiseIn from "../../components/UI/RiseIn";
import { RefreshButton, ListPanel } from "../../components/UI/TeacherComponents";
import type { DeckDTO } from "../types";

/* --------------- Skeleton --------------- */
function PanelSkeleton() {
  return (
    <div className="rounded-2xl container-tw backdrop-blur-sm shadow-xl p-4 bg-white/70">
      <div className="h-5 w-40 bg-slate-200/70 rounded mb-4" />
      <ul className="space-y-2 list-none p-0 m-0">
        {Array.from({ length: 4 }).map((_, i) => (
          <li key={i} className="h-12 bg-slate-200/70 rounded-xl" />
        ))}
      </ul>
    </div>
  );
}

/* --------------- Page --------------- */
export default function StudentLibrary({
  onOpenDeckPreview,
}: {
  onOpenDeckPreview: (deckId: string) => void;
}) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string>("");

  const [myDecks, setMyDecks] = useState<DeckDTO[]>([]);
  const [sharedDecks, setSharedDecks] = useState<DeckDTO[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  async function fetchPersonalDecks(signal?: AbortSignal): Promise<DeckDTO[]> {
    const res = await api.get<DeckDTO[]>("/api/decks/mine", { signal });
    return res.data ?? [];
  }

  async function fetchSharedDecks(signal?: AbortSignal): Promise<DeckDTO[]> {
    const res = await api.get<DeckDTO[]>("/api/classrooms/enrolled/decks", { signal });
    return res.data ?? [];
  }

  async function load({ isRefresh = false }: { isRefresh?: boolean } = {}) {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setError("");
    isRefresh ? setRefreshing(true) : setLoading(true);

    try {
      const [mine, shared] = await Promise.all([
        fetchPersonalDecks(controller.signal),
        fetchSharedDecks(controller.signal),
      ]);

      setMyDecks(mine);
      setSharedDecks(shared);
    } catch (e: any) {
      if (e?.name === "CanceledError" || e?.name === "AbortError") return;
      setError(e?.response?.data?.detail || e?.message || "Failed to load.");
    } finally {
      isRefresh ? setRefreshing(false) : setLoading(false);
    }
  }

  useEffect(() => {
    load();
    return () => abortRef.current?.abort();
  }, []);

return (
  <RiseIn durationMs={1500} distancePx={60}>
    <section aria-labelledby="library-heading" className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
      <header className="flex items-center justify-between">
        <div>
          <h1 id="library-heading" className="text-3xl font-bold">Library</h1>
          <p className="text-sm text-slate-200">Personal decks and classroom decks</p>
        </div>
        <RefreshButton
          onClick={() => load({ isRefresh: true })}
          refreshing={refreshing || loading}
          title="Refresh"
          aria-label="Refresh library"
        />
      </header>

      <div aria-live="polite" aria-atomic="true">
        {!loading && error && (
          <div className="rounded-2xl border p-4 text-red-600" role="alert">{error}</div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* My Decks */}
        {loading ? (
          <PanelSkeleton />
        ) : (
          <ListPanel
            title="My decks"
            items={myDecks}
            keyFor={(d) => d.id}
            empty={<div className="text-slate-300">You have no personal decks yet.</div>}
            listClassName="grid gap-2 list-none p-0 m-0"
            itemDelayMs={120}
            renderItem={(d) => (
              <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 p-3 shadow" role="listitem" aria-label={`Deck ${d.name}`}>
                <div className="flex items-center gap-3 min-w-0">
                  <span className="rounded-lg bg-white/10 px-2 py-1 text-sm">{d.name}</span>
                  {d.description && (
                    <span className="text-sm text-white/80 truncate">{d.description}</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onOpenDeckPreview(d.id)}
                  className="btn-reset rounded-md px-3 py-1.5 bg-indigo-600 hover:bg-indigo-400 text-white/90 text-sm"
                  aria-label={`Open deck ${d.name}`}
                >
                  Open
                </button>
              </div>
            )}
          />
        )}

        {/* Shared Decks */}
        {loading ? (
          <PanelSkeleton />
        ) : (
          <ListPanel
            title="Shared with me"
            items={sharedDecks}
            keyFor={(d) => d.id}
            empty={<div className="text-slate-300">No shared decks found.</div>}
            listClassName="grid gap-2 list-none p-0 m-0"
            itemDelayMs={120}
            renderItem={(d) => (
              <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 p-3 shadow" role="listitem" aria-label={`Shared deck ${d.name}`}>
                <div className="flex items-center gap-3 min-w-0">
                  <span className="rounded-lg bg-white/10 px-2 py-1 text-sm">{d.name}</span>
                  {d.description && (
                    <span className="text-sm text-white/80 truncate">{d.description}</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onOpenDeckPreview(d.id)}
                  className="btn-reset rounded-md px-3 py-1.5 bg-indigo-600 hover:bg-indigo-400 text-white/90 text-sm"
                  aria-label={`Open shared deck ${d.name}`}
                >
                  Open
                </button>
              </div>
            )}
          />
        )}
      </div>
    </section>
  </RiseIn>
);

}
