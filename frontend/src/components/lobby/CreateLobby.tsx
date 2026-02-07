import  { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { DeckDTO, Moderation, Mode, SettingDTO, LobbyCreateDTO, SettingTemplate } from "../../pages/types";
import { api } from "../../lib/http";
import ModalShell from "../modals/ModalShell";
import { LIMITS, parseNumOrEmptyLoose, LabeledNumber, LabeledTime } from "../Limits";
import { blueBtn, redBtn, orangeBtn } from "../UI/Buttons";
import { getMyTemplatesAPI, getDecksAPI } from "../../lib/service";

/**
* TODO: 
* #1: adjust useeffect()  when load to get all users game templates (currently gets preset ones from Limits.tsx)
* #2: adjust to use state presets (load presets into this state on mount,   #4) instead of const PRESETS
* #3: adjust to searcg state presets (#4) instead of const PRESETS
* max_pen added to package when sent (last field)
 */


export default function CreateLobbyModal({
  open,
  onClose,
  onCreated,
  classroomId,
}: {
  open: boolean;
  onClose: () => void;
  onCreated?: (lobbyId: string) => void;
  classroomId?: string | undefined;
}) {
  const navigate = useNavigate();

  // state
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  const d1: DeckDTO = { id: "default", name: "Default Deck", description: "Default Deck Desc" };
  const [decks, setDecks] = useState<DeckDTO[]>([d1]);

  const [mode, setMode] = useState<Mode | null>(null);
  const [classroom_id, setClassroom_id] = useState<string | undefined>(undefined);
  const [card_num, setCard_num] = useState<number | "">("");
  const [time_limit, setTime_limit] = useState<number | "">("");
  const [increment, setIncrement] = useState<number | "">("");
  const [deck_id, setDeck_id] = useState<string | null>(null);
  const [allow_fs, setAllow_fs] = useState<boolean>(true);
  const [mod_types, setMod_types] = useState<Moderation | "">("");   //Only 1 mod type, 
  const [cap, setCap] = useState<number | "">("");
  const [role, setRole] = useState<boolean>(true);
  const [lobby_time, setLobbyTime] = useState<number | "">("");
  const [max_pen, setMaxPen] = useState<number | "">("");   //NEW - max penalties
  const inputsDisabled = mode === null;
 
  const [templates, setTemplates] = useState<SettingTemplate[]>([]);    //#4
  const [presetId, setPresetId] = useState<string>(""); //template id

  useEffect(() => {
    if (!open) return;
    if (classroomId && classroomId !== classroom_id) {
      setClassroom_id(classroomId);
    }
  }, [open, classroomId, classroom_id]);

  //Inidividual Form field errors 
  
  const [errors, setErrors] = useState({
    mode: false,
    card_num: false,
    cap: false,
    time_limit: false,
    increment: false,
    deck_id: false,
    lobby_time: false, // arena only
    max_pen: false,  //new, can set max penalties
  });
  const [shakeNonce, setShakeNonce] = useState(0);
  const [validated, setValidated] = useState(false);

  const initialErrors = {
    mode: false,
    card_num: false,
    cap: false,
    time_limit: false,
    increment: false,
    deck_id: false,
    lobby_time: false,
    max_pen: false,   //new, can set max penalties
  };
  
  //Reset form on start
  function resetForm() {
    setMode(null);
    setCard_num("");
    setTime_limit("");
    setIncrement("");
    setDeck_id(null);
    setAllow_fs(true);
    setMod_types("");
    setCap("");
    setRole(true);
    setLobbyTime("");
    setMaxPen("")

    setErrors(initialErrors);
    setValidated(false);
    setShakeNonce(0);
    setErr("");
    setLoading(false);
  }

  const fieldLabels: Record<keyof typeof errors, string> = {
    mode: "Mode",
    card_num: "Board Size",
    cap: "Player Limit",
    time_limit: "Game time",
    increment: "Increment",
    deck_id: "Deck",
    lobby_time: "Lobby time",
    max_pen: "Max Penalties",
  };




  //Validate inputs (for error when starting)
  function validate(): typeof errors {
    const e = {
      mode: mode === null,
      card_num: card_num === "",
      cap: mode === "private" ? false : cap === "",
      time_limit: time_limit === "",
      increment: increment === "",
      deck_id: deck_id === null,
      lobby_time: mode === "arena" ? lobby_time === "" : false,
      max_pen: max_pen === "",
    };
    return e;
  }

  function hasAnyError(obj: Record<string, boolean>) {
    return Object.values(obj).some(Boolean);
  }

  // fetch decks on open  #1 Add thread for getting game templates when BE ready
useEffect(() => {
  if (!open) return;

  let cancelled = false;

  resetForm();
  setErr("");
  setLoading(true);

  (async () => {
    try {
      const [decksRes, templatesRes] = await Promise.all([
        getDecksAPI(),
        getMyTemplatesAPI(), // assumes it returns { templates: SettingTemplate[] }
      ]);

      if (cancelled) return;

      setDecks(decksRes);
      setTemplates(templatesRes);
    } catch (e: any) {
      if (cancelled) return;
      const msg =
        e?.response?.data?.detail || e?.message || "Failed to fetch decks/templates";
      setErr(msg);
    } finally {
      if (!cancelled) setLoading(false);
    }
  })();

  return () => {
    cancelled = true;
  };
}, [open]);

  async function handleStart() {
    try {
      setErr("");

      // validate before doing anything
      setValidated(true);  
      const e = validate();
    if (hasAnyError(e)) {
      setErrors(e);
      setShakeNonce(n => n + 1);

      // Build a friendly message listing what’s missing
      const missing = Object.entries(e)
        .filter(([, bad]) => bad)
        .map(([k]) => fieldLabels[k as keyof typeof fieldLabels]);

      setErr(
        missing.length
          ? `Please complete: ${missing.join(", ")}.`
          : "Please complete all required fields."
      );
      return;
    }

    setLoading(true);

      // Validate deck
      const deck = decks.find((d) => String(d.id) === String(deck_id));
      if (!deck) {
        throw new Error("Please select a deck.");
      }
      if (mode === null) {
        throw new Error("Please select a mode.");
      }

      // Build settings (SettingDTO)
      const settings: SettingDTO = {
        time_limit: (time_limit as number) ?? 0,
        move_increment: (increment as number) ?? 0,
        allow_fs: true,
        card_num: (card_num as number) ?? 0,
        deck,
        max_pen: (max_pen as number) ?? 0,
      };

      // Build request payload (LobbyCreateDTO)
      const lobbyReq: LobbyCreateDTO = {
        settings,
        cap: mode === "private" ? 2 : (cap as number),
        classroom_id: classroom_id || undefined,
        host_spec: !role,
        mode: mode,
        lobby_time: mode === "arena" && lobby_time !== "" ? (lobby_time as number) : undefined,
      };

      // POST and extract id correctly
      const { data } = await api.post<{ lobby_id: string | undefined }>("/api/lobby/create", lobbyReq);

      if (!data.lobby_id) {
        throw new Error("Failed to create lobby: missing lobby_id.");
      }
      
      onCreated?.(data.lobby_id);
      navigate(`/lobby/${data.lobby_id}`);
      onClose();
    } catch (e: any) {
      const msg = e?.response?.data?.detail || e?.message || "Failed to create lobby";
      setErr(msg);
    } finally {
      setLoading(false);
    }
  }

  function testPayload() {
    const payload = {
      classroom_id,
      card_num: card_num === "" ? null : card_num,
      time_limit: time_limit === "" ? null : time_limit,
      increment: increment === "" ? null : increment,
      deck_id,
      allow_fs,
      cap,
      host_spec: !role,
      mode,
      lobby_time,
      max_pen,   
    };
    alert("DRY RUN — payload: " + JSON.stringify(payload, null, 2));
  }

    // shared classes
  const cardBase =
    "btn-reset rounded-xl ring-1 ring-white/10 bg-white/5 backdrop-blur-xl shadow-md transition active:scale-[.95] focus:outline-none px-2 py-2 text-sm " +
    "hover:bg-[#2A4475] " +
    "data-[active=true]:bg-[#385C9E] data-[active=true]:text-white data-[active=true]:ring-0 " +
    "data-[active=true]:shadow-[0_6px_20px_rgba(59,130,246,.35)] data-[active=true]:hover:bg-[#385C9E] " +
    "disabled:opacity-50 disabled:saturate-0 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-slate-300 disabled:ring-white/10" + 
    "sm:text-sm lg:text-md 2xl:text-lg";

    const inputCls = 
    "w-full  rounded-md border-0 ring-1 ring-white/10 bg-white/50 px-2 py-1.5  text-slate-800" + 
    "placeholder:text-slate-400 focus:bg-white/70 focus:placeholder:text-slate-500 disabled:opacity-50 appearance-none shadow-none focus:outline-none" + 
    "sm:text-sm lg:text-md 2xl:text-lg font-medium";
    const labelCls = "text-xs font-medium text-slate-100/90 sm:text-sm lg:text-md  font-medium ";




  //--------- PRESET handler ---------

  //Normilise any values if illegal values in template
  const asMode = (m?: string | null): Mode | null => {
    if (!m) return null;
    const v = m.toLowerCase();
    return v === "arena" || v === "private" ? v : null;
  };

  const within = (n: number, min: number, max: number) =>
  Math.max(min, Math.min(max, n));

  /** clamp a number if present; returns {val, adjusted, reason} */
  function clampIfNeeded(
    v: number | undefined,
    min: number,
    max: number,
    label: string
  ): { val?: number; adjusted: boolean; reason?: string } {
    if (v === undefined) return { val: undefined, adjusted: false };
    const clamped = within(v, min, max);
    if (clamped !== v) {
      return {
        val: clamped,
        adjusted: true,
        reason: `${label} out of range; clamped to ${clamped}`,
      };
    }
    return { val: v, adjusted: false };
  }

  /** mark a specific field error flag */
  function flag<K extends keyof typeof initialErrors>(
    e: typeof initialErrors,
    k: K
  ) {
    e[k] = true;
  }

  function loadTemplateIntoForm(t: SettingTemplate) {
    // 0) we’ll collect warnings + field flags
    const notes: string[] = [];
    const newErrors = { ...initialErrors };

    // 1) reset first
    resetForm();

    // 2) set mode first (so rules apply)
    const m = asMode(t.mode);
    setMode(m);

    // 3) enforce mode rules and handle mode-specific fields
    if (m === "private") {
      // force-only values
      setCap(2);
      setRole(true);
      setLobbyTime("");

      // if template tried to override private rules, note it
      if (t.cap !== undefined && t.cap !== 2) {
        notes.push("Private mode forces Player Limit to 2.");
        flag(newErrors, "cap");
      }
      if (t.playing === false) {
        notes.push("Private mode forces participation (can't spectate).");
      }
      if (t.lobby_time !== undefined) {
        notes.push("Lobby time is ignored in private mode.");
        flag(newErrors, "lobby_time");
      }
    } else if (m === "arena") {
      // cap
      if (t.cap !== undefined) {
        const { val, adjusted, reason } = clampIfNeeded(
          t.cap,
          LIMITS.cap.min,
          LIMITS.cap.max,
          "Player Limit"
        );
        if (adjusted) {
          notes.push(reason!);
          flag(newErrors, "cap");
        }
        setCap(val!);
      }

      // lobby time
      if (t.lobby_time !== undefined) {
        const { val, adjusted, reason } = clampIfNeeded(
          t.lobby_time,
          LIMITS.lobby_time.min,
          LIMITS.lobby_time.max,
          "Lobby time"
        );
        if (adjusted) {
          notes.push(reason!);
          flag(newErrors, "lobby_time");
        }
        setLobbyTime(val!);
      }

      // playing (optional boolean)
      if (t.playing !== undefined) setRole(!!t.playing);
    }

    // 4) common fields (card_num, time_limit, move_increment, allow_fs)
    if (t.card_num !== undefined) {
      const { val, adjusted, reason } = clampIfNeeded(
        t.card_num,
        LIMITS.card_num.min,
        LIMITS.card_num.max,
        "Board Size"
      );
      if (adjusted) {
        notes.push(reason!);
        flag(newErrors, "card_num");
      }
      setCard_num(val!);
    }

    if (t.time_setting !== undefined) {
      const { val, adjusted, reason } = clampIfNeeded(
        t.time_setting,
        LIMITS.time_limit.min,
        LIMITS.time_limit.max,
        "Game time"
      );
      if (adjusted) {
        notes.push(reason!);
        flag(newErrors, "time_limit");
      }
      setTime_limit(val!);
    }

    if (t.increment !== undefined) {
      const { val, adjusted, reason } = clampIfNeeded(
        t.increment,
        LIMITS.increment.min,
        LIMITS.increment.max,
        "Increment"
      );
      if (adjusted) {
        notes.push(reason!);
        flag(newErrors, "increment");
      }
      setIncrement(val!);
    }

    if (t.allow_fs !== undefined) setAllow_fs(!!t.allow_fs);

    // 5) deck resolution — ONLY set if it exists in current decks
    const tplDeckId = t.deck?.id ?? null;
    const existsInDecks =
      tplDeckId != null && decks.some((d) => String(d.id) === String(tplDeckId));

    setDeck_id(existsInDecks ? tplDeckId : null);

    if (tplDeckId && !existsInDecks) {
      notes.push("The deck saved in this preset no longer exists. Please choose another deck.");
      flag(newErrors, "deck_id");
    }

    // 6) max_pen: allow number | null | blank
    if (t.max_pen === null) {
      setMaxPen(""); // treat null as “not set” in the form
    } else if (t.max_pen !== undefined) {
      const { val, adjusted, reason } = clampIfNeeded(
        t.max_pen,
        LIMITS.max_pen.min,
        LIMITS.max_pen.max,
        "Max penalties"
      );
      if (adjusted) {
        notes.push(reason!);
        flag(newErrors, "max_pen");
      }
      setMaxPen(val!);
    }

    // 7) clear validation UI, but show any notes and highlight affected fields
    setErrors(newErrors);
    setValidated(false);

    if (notes.length) {
      setErr(`Some values were adjusted or ignored:\n• ${notes.join("\n• ")}`);
      // nudge the UI if you want the shake animation on first paint
      setShakeNonce((n) => n + 1);
    } else {
      setErr("");
    }
  }
  //--------- END PRESET handler ---------


    return (
      <ModalShell
        open={open}
        onClose={onClose}
        title={"Create a game lobby"}
        width={720}
      >
        
        <div className="grid  gap-3">
          {/* Mode selector */}
          <div
            key={`mode-${validated ? shakeNonce : 0}`}
            className={`grid border-solid rounded-lg border-white/30 bg-white/30 p-3 grid-cols-3 gap-3 ${
              validated && errors.mode ? "outline outline-2 outline-red-500 animate-shake " : ""
            }`}
          >
            <button
              type="button"
              data-active={mode === "private"}
              className={`${cardBase} h-12`}
              onClick={() => { setMode("private"); setCap(2); setLobbyTime(""); setRole(true);}}
            >
              Private
            </button>

            <button
              type="button"
              data-active={mode === "arena"}
              className={`${cardBase} h-12`}
              onClick={() => { setMode("arena"); setCap(""); }}
            >
              Arena
            </button>

            <button
              type="button"
              data-active={false}
              disabled
              aria-disabled="true"
              title="Coming soon"
              className={`${cardBase} h-12`}
            >
              Tournament
            </button>
          </div>

        {/* Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 border-solid rounded-lg border-white/30 bg-white/30 p-3">
          
          {/* Board Size (card_num)*/}
          <LabeledNumber
            key={`card_num-${validated ? shakeNonce : 0}`}             
            label={`Board Size (${LIMITS.card_num.min}–${LIMITS.card_num.max})`}
            placeholder="e.g. 16"
            value={card_num}
            onChange={(val) => {
              setCard_num(parseNumOrEmptyLoose(val));
              setErrors((x) => ({ ...x, card_num: false })); // clear this field's error
            }}
            min={LIMITS.card_num.min}
            max={LIMITS.card_num.max}
            disabled={inputsDisabled}
            inputCls={`${inputCls} ${
              validated && errors.card_num
                ? " outline outline-2 outline-red-500 bg-red-50 animate-shake"
                : ""
            }`}
            labelCls={labelCls}
          />

          {/* Player Limit (cap) */}
          <LabeledNumber
            key={`cap-${validated ? shakeNonce : 0}`}
            label={`Player Limit (${LIMITS.cap.min}–${LIMITS.cap.max})`}
            placeholder="e.g. 8"
            value={cap}
            onChange={(val) => {
              setCap(parseNumOrEmptyLoose(val));
              setErrors((x) => ({ ...x, cap: false }));
            }}
            min={LIMITS.cap.min}
            max={LIMITS.cap.max}
            disabled={inputsDisabled || mode === "private"}
            inputCls={`${inputCls} ${
              validated && errors.cap
                ? " outline outline-2 outline-red-500 bg-red-50 animate-shake"
                : ""
            }`}
            labelCls={labelCls}
          />

          {/* Lobby Time — Arena only */}
          {mode === "arena" && (
            <LabeledTime
              key={`lobby-${validated ? shakeNonce : 0}`}
              label={`Lobby time (${Math.floor(LIMITS.lobby_time.min/60)}–${Math.floor(LIMITS.lobby_time.max/60)} min)`}
              seconds={lobby_time}
              onChange={(v) => {
                setLobbyTime(v);
                setErrors((x) => ({ ...x, lobby_time: false }));
              }}
              minSec={LIMITS.lobby_time.min}
              maxSec={LIMITS.lobby_time.max}
              stepSec={60}               // 5 minutes
              showSeconds={false}
              disabled={inputsDisabled}
              inputCls={`${inputCls} ${validated && errors.lobby_time ? "outline outline-2 outline-red-500 bg-red-50 animate-shake" : ""}`}
              labelCls={labelCls}
            />
          )}

          {/* Game time — 30s increments, shows mm:ss */}
          <LabeledTime
            key={`time-${validated ? shakeNonce : 0}`}
            label={`Game time (${Math.floor(LIMITS.time_limit.min/60)}–${Math.floor(LIMITS.time_limit.max/60)} min)`}
            seconds={time_limit}
            onChange={(v) => {
              setTime_limit(v);
              setErrors((x) => ({ ...x, time_limit: false }));
            }}
            minSec={LIMITS.time_limit.min}
            maxSec={LIMITS.time_limit.max}
            stepSec={30}
            showSeconds
            disabled={inputsDisabled}
            inputCls={`${inputCls} ${validated && errors.time_limit ? "outline outline-2 outline-red-500 bg-red-50 animate-shake" : ""}`}
            labelCls={labelCls}
          />

          {/* Increment */}
          <LabeledNumber
            key={`inc-${validated ? shakeNonce : 0}`}
            label={`Increment (${Math.floor(LIMITS.increment.min)}–${Math.floor(LIMITS.increment.max)} sec)`}
            placeholder="e.g. 2"
            value={increment}
            onChange={(val) => {
              setIncrement(parseNumOrEmptyLoose(val));
              setErrors((x) => ({ ...x, increment: false }));
            }}
            min={LIMITS.increment.min}
            max={LIMITS.increment.max}
            disabled={inputsDisabled}
            inputCls={`${inputCls} ${validated && errors.increment ? "outline outline-2 outline-red-500 bg-red-50 animate-shake" : ""}`}
            labelCls={labelCls}
          />

          {/* Deck */}
          <div
            key={`deck-${validated ? shakeNonce : 0}`}
            className="grid gap-1.5"
          >
            <span className={labelCls}>Deck</span>
            <select
              value={deck_id ?? ""}
              onChange={(e) => {
                setDeck_id(e.target.value === "" ? null : e.target.value);
                setErrors((x) => ({ ...x, deck_id: false }));
              }}
              disabled={inputsDisabled}
              aria-invalid={validated && errors.deck_id || undefined}
              className={`${inputCls} ${validated && errors.deck_id ? "outline outline-2 outline-red-500 bg-red-50 animate-shake" : ""}`}
            >
              <option value="">-- Select a deck --</option>
              {decks.map((d) => (
                <option key={d.id} value={String(d.id)}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          
          {/* Moderation (has default -> not validated; no error styling)    UNCOMMENT to include, not included currently
          
          <div className="grid gap-1.5">
            <span className={labelCls}>Moderation</span>
            <div className="relative">
              <select
                value={mod_types === "" ? "" : String(mod_types)}
                onChange={(e) => setMod_types((e.target.value || "") as Moderation | "")}
                disabled={inputsDisabled}
                className={`${inputCls} pr-8`}
              >
                <option value="">AI (default)</option>
                <option value="manual">Manual</option>
              </select>
              <svg
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
              </svg>
            </div>
          </div>*/}

          <LabeledNumber
            key={`max_pen-${validated ? shakeNonce : 0}`}
            label={`Max Penalties (${Math.floor(LIMITS.max_pen.min)}–${Math.floor(LIMITS.max_pen.max)} )`}

            placeholder="e.g. 5"
            value={max_pen}
            onChange={(val) => {
              setMaxPen(parseNumOrEmptyLoose(val));
              setErrors((x) => ({ ...x, max_pen: false }));
            }}
            min={LIMITS.max_pen.min}
            max={LIMITS.max_pen.max}
            disabled={inputsDisabled}
            inputCls={`${inputCls} ${
              validated && errors.max_pen ? "outline outline-2 outline-red-500 bg-red-50 animate-shake" : ""
            }`}
            labelCls={labelCls}
          />
          
          {/* Participation (has default -> not validated; no error styling) */}
          <div className="flex gap-4 " role="radiogroup" aria-label="Participation mode">
            <button
              type="button"
              role="radio"
              data-active={!role}
              className={`${cardBase} ml-2 w-full my-1.5`}
              onClick={() => setRole(false)}
              disabled={inputsDisabled || mode === "private"}   //have to participate in a private game
            >
              Spectate
            </button>

            <button
              type="button"
              role="radio"
              data-active={role}
              className={`${cardBase} mr-2 w-full my-1.5`}
              onClick={() => setRole(true)}
              disabled={inputsDisabled}
            >
              Participate
            </button>
          </div>
        </div>

        {/* Actions & error block */}
        <div className="create-actions mt-2 flex flex-col gap-2 w-full">

          {/* Error/message row (full width) */}
          {err ? (
            <div
              role="alert"
              aria-live="polite"
              className="text-sm font-semibold text-[#D2564B] bg-red-50 rounded px-3 py-2 w-full"
            >
              <span className="block whitespace-normal break-words">
                {err}
              </span>
            </div>
          ) : null}

          {/* Actions row */}
          <div className="flex items-center justify-between gap-3 w-full">
            {/* Left side: preset picker + apply + clear */}
            <div className="flex items-center gap-2">
              <select
                className={inputCls}
                value={presetId}
                onChange={(e) => setPresetId(e.target.value)}
                aria-label="Choose a preset"
              >
                <option value="">— Choose preset —</option>
                {templates.map((p) => (       // #2  maps presets, should be adjusted to use presets state instead of const from Limits.tsx once BE ready
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>

              <button
                className={blueBtn}
                disabled={!presetId}
                onClick={(e) => {
                  e.preventDefault();
                  const tpl = templates.find(p => p.id === presetId);    // #3  apply preset of given id to the form,  needs to be changed to reflect state, not the const when BE ready
                  if (tpl) loadTemplateIntoForm(tpl); 
                }}
              >
                Apply
              </button>

              <button
                className={redBtn}
                onClick={(e) => { e.preventDefault(); resetForm(); }}
                title="Clear all fields"
              >
                Clear
              </button>
            </div>

            {/* Right side: start button */}
            <button className={orangeBtn} onClick={handleStart} disabled={loading}>
              {loading ? "Loading" : "Start Game"}
            </button>
          </div>
        </div>
      </div>
    </ModalShell>
  );
}



/**
 * Example usage:
 *
 * const [open, setOpen] = useState(false);
 * <>
 *   <button className="rounded-xl bg-blue-600 text-white px-4 py-2" onClick={() => setOpen(true)}>New Game</button>
 *   <CreateLobbyModal open={open} onClose={() => setOpen(false)} onCreated={(id) => console.log(id)} />
 * </>
 */