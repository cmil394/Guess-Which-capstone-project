import type { LobbyDTO, SettingDTO } from "../../pages/types";
import { useState } from "react";
import { Clipboard, Check } from "lucide-react"

type Props = {
  lobby: LobbyDTO | null;
  settings: SettingDTO | null;
  onPreview: () => void;
  blueBtn: string;
};

function fmtMMSS(sec?: number | null) {
  if (sec == null || isNaN(sec as any) || sec <= 0) return "—";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}
function fmtMinutes(sec?: number | null) {
  if (sec == null || isNaN(sec as any) || sec <= 0) return "—";
  return `${Math.floor(sec / 60)}m`;
}

export default function InfoPanel({
  lobby,
  settings,
  onPreview,
  blueBtn,
}: Props) {
  const canPreview = !!lobby?.settings?.deck?.id && !lobby?.started;

  const label = "font-andika text-white/85 italic text-sm md:text-base xl:text-lg 2xl:text-2xl"
  const value = "font-inter text-white font-bold text-lg md:text-xl xl:text-2xl 2xl:text-4xl"

  // Copy-to-clipboard state/handler
  const [copied, setCopied] = useState(false);
  const code = lobby?.code ? String(lobby.code) : "";
  async function copyCode() {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = code;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      } catch {
        /* ignore */
      }
    }
  }

return (
  <aside className="col-span-4 h-full bg-[#003366]/30 rounded ring-1 ring-white/25 backdrop-blur-md border-2 border-white/25">
    <div className="h-full rounded-lg">
      {/* Use a simple column flow with consistent vertical rhythm */}
      <div className="flex h-full flex-col sm:space-y-2 xl:space-y-3 2xl:space-y-1">
        {/* Lobby Code card */}
        <section className="rounded-lg m-2 border border-blue-700/60 bg-blue-500 p-4 ring-1 ring-blue-700/40">
          <h2 className="font-andika text-white text-base md:text-sm lg:text-lg xl:text-2xl 2xl:text-3xl">Lobby Code</h2>

          <div className="mt-2 flex items-center justify-center gap-3">
            <span className="font-inter italic font-extrabold text-white sm:text-3xl lg:text-6xl xl:text-7xl 2xl:text-8xl 2xl:pr-4 leading-none text-center">
              {code || "—"}
            </span>

            {(() => {
              const btnBase =
                "btn-reset inline-flex items-center justify-center rounded-lg px-3 py-2 shadow focus:outline-none focus:ring-2 disabled:opacity-60 transition-colors";
              const btnIdle =
                "bg-white/20 text-[#0b223f] hover:bg-white/60 focus:ring-white/50";
              const btnOk =
                "bg-emerald-600 text-white hover:bg-emerald-500 focus:ring-emerald-200";
              return (
                <button
                  onClick={copyCode}
                  disabled={!code}
                  title={copied ? "Copied!" : "Copy lobby code"}
                  aria-live="polite"
                  className={`${btnBase} ${copied ? btnOk : btnIdle} ${copied ? "animate-pulse" : ""}`}
                >
                  <span aria-hidden className="inline-flex items-center">
                    {copied ? (
                      <Check className="h-4 w-4" strokeWidth={2} />
                    ) : (
                      <Clipboard className="h-6 w-6 xl:h-8 xl:w-8 2xl:h-12 2xl:h-12" strokeWidth={2} />
                    )}
                  </span>
                  {copied && (
                    <span className="ml-2 text-xs font-bold tracking-wide">
                      Copied!
                    </span>
                  )}
                </button>
              );
            })()}
          </div>
        </section>



        {/* Details + Actions */}
        <div className="grid m-2 grid-rows-[1fr_auto] sm:gap-2 xl:gap-3 2xl:gap-5 h-full">
          {/* Details panel */}
          <section className="rounded-lg ring-1 ring-white/10 border border-white/10 bg-white/15 sm:p-2 2xl:p-10">
            {/* Definition list for aligned labels/values xxx */}
            <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-1 xl:gap-y-3 2xl:gap-y-6 items-start">
              <dt className={label}>Mode:</dt>
              <dd className={value}>
                {lobby?.mode ? lobby.mode[0].toUpperCase() + lobby.mode.slice(1) : "—"}
              </dd>

              <dt className={label}>Player limit:</dt>
              <dd className={value}>
                {lobby?.cap ?? "—"}
              </dd>

              <dt className={label}>Game time:</dt>
              <dd className={value}>
                {fmtMMSS(settings?.time_limit)}
              </dd>

              <dt className={label}>Increment:</dt>
              <dd className={value}>
                {typeof settings?.move_increment === "number" ? `${settings.move_increment}s` : "—"}
              </dd>

              {lobby?.mode === "arena" && (
                <>
                  <dt className={label}>Lobby time:</dt>
                  <dd className={value}>
                    {fmtMinutes((lobby as any)?.lobby_time)}
                  </dd>
                </>
              )}

              <dt className={label}>Board size:</dt>
              <dd className={value}>
                {settings?.card_num ?? "—"}
              </dd>

              <dt className={label}>Deck:</dt>
              <dd className="font-inter text-white font-bold text-lg md:text-xl truncate">
                {settings?.deck?.name ?? "—"}
              </dd>

              <dt className={label}>Question type:</dt>
              <dd className={value}>
                {typeof settings?.allow_fs === "boolean"
                  ? settings.allow_fs
                    ? "Freestyle"
                    : "Preset"
                  : "—"}
              </dd>
            </dl>
          </section>

          {/* Action area */}
          <section className="rounded-lg ">
            {!lobby?.started ? (
              <div className="grid h-full  grid-cols-1">
                <button
                  onClick={onPreview}
                  disabled={!canPreview}
                  className={blueBtn}
                  title={
                    lobby?.started
                      ? "Lobby already started"
                      : !lobby?.settings?.deck?.id
                      ? "Deck not loaded yet"
                      : "Preview the deck"
                  }
                >
                  Preview Deck
                </button>
              </div>
            ) : (
              <div className="flex h-full items-center justify-center text-white text-lg font-semibold">
                Lobby has started
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  </aside>
);

}

/*

<div className="row-span-1">
                {!lobby?.started ? (
                  
                  
                  <div className="grid grid-cols-1 h-full  pt-3">
                    <button
                      onClick={onPreview}
                      disabled={!canPreview}
                      className={blueBtn}
                      title={
                        lobby?.started
                          ? "Lobby already started"
                          : !lobby?.settings?.deck?.id
                          ? "Deck not loaded yet"
                          : "Preview the deck"
                      }
                    >
                      Preview Deck
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-center h-full text-white text-lg font-semibold">
                    Lobby has started
                  </div>
                )}
              </div>

*/
