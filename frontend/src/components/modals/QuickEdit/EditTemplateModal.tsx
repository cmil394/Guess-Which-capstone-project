// src/components/modals/Quick Edit/EditTemplateModal.tsx
import type { DeckDTO, SettingTemplate } from "../../../pages/types";
import { useState, useEffect } from "react";
import { LIMITS } from "../../Limits";
import { Field, NumberInput } from "../../UI/TeacherComponents";
import { BtnPrimary, BtnSecondary, UI, Modal, InputField } from "./ModalUICmpnts"; // adjust path if different

export function EditTemplateModal({
  setting,
  onClose,
  onSave,
  open = true,
  decks,
}: {
  setting: SettingTemplate;
  onClose: () => void;
  onSave: (patch: Partial<SettingTemplate>) => void | Promise<void>;
  open?: boolean;
  decks: DeckDTO[];
}) {
  // loading (for Save)
  const [loading, setLoading] = useState(false);

  // TEXT
  const [name, setName] = useState<string>(setting.name ?? "");
  const [description, setDescription] = useState<string>(setting.description ?? "");

  // MODE (arena | private)
  const [mode, setMode] = useState<"arena" | "private">(
    (setting.mode as "arena" | "private") ?? "arena"
  );

  // NUMBERS (as strings to allow clearing)
  const [cap, setCap] = useState<string>(setting.cap?.toString() ?? "");
  const [timeLimit, setTimeLimit] = useState<string>(setting.time_setting?.toString() ?? "");
  const [moveIncrement, setMoveIncrement] = useState<string>(setting.increment?.toString() ?? "");
  const [cardNum, setCardNum] = useState<string>(setting.card_num?.toString() ?? "");
  const [lobbyTime, setLobbyTime] = useState<string>(setting.lobby_time?.toString() ?? "");

  // BOOLEANS
  const [allowFs, setAllowFs] = useState<boolean>(setting.allow_fs ?? false);
  const [playing, setPlaying] = useState<boolean>(setting.playing ?? false);

  // NULLABLE (number | null)
  const [maxPen, setMaxPen] = useState<string>(
    setting.max_pen == null ? "" : String(setting.max_pen)
  );
  const [deck, setDeck] = useState<DeckDTO | null>(null)

  // When switching to private, enforce cap=2 and playing=true.
  useEffect(() => {
    if (mode === "private") {
      setCap("2");
      setPlaying(true);
    }
  }, [mode]);

  // Helpers
  const parseNumberOrUndefined = (s: string): number | undefined => {
    if (s.trim() === "") return undefined;
    const n = Number(s);
    return Number.isFinite(n) ? n : undefined;
  };

  const addIfDefined = <T extends object, K extends keyof any>(
    obj: T,
    key: K,
    value: unknown
  ) => {
    if (value !== undefined) {
      // @ts-expect-error index access ok
      obj[key] = value;
    }
  };

  const save = async () => {
    setLoading(true);
    try {
      const patch: Partial<SettingTemplate> = {};

      // Name
      const nameTrim = name.trim();
      if (nameTrim) addIfDefined(patch, "name", nameTrim);

      // Description (include even if empty to allow explicit clear; remove if you prefer omit-on-empty)
      addIfDefined(patch, "description", description);

      // Mode (always include)
      addIfDefined(patch, "mode", mode);

      // Numeric fields
      addIfDefined(patch, "time_setting", parseNumberOrUndefined(timeLimit)); // game time limit
      addIfDefined(patch, "increment", parseNumberOrUndefined(moveIncrement));
      addIfDefined(patch, "card_num", parseNumberOrUndefined(cardNum));

      // Booleans
      addIfDefined(patch, "allow_fs", allowFs);

      // Private mode rules
      if (mode === "private") {
        addIfDefined(patch, "cap", 2);
        addIfDefined(patch, "playing", true);
      } else {
        addIfDefined(patch, "cap", parseNumberOrUndefined(cap));
        addIfDefined(patch, "playing", playing);
        addIfDefined(patch, "lobby_time", parseNumberOrUndefined(lobbyTime));
      }
      if (deck) addIfDefined(patch, "deck", deck);

      // max_pen (nullable)
      addIfDefined(patch, "max_pen", parseNumberOrUndefined(maxPen));
      console.log(patch)
      console.log(patch.deck)
      await onSave(patch);
      onClose(); // close on success to match EditClassModal behavior
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      title="Edit Template"
      size="lg"
      loading={loading}
      onClose={onClose}
      footer={
        <>
          <BtnSecondary onClick={onClose} disabled={loading}>
            Cancel
          </BtnSecondary>
          <BtnPrimary onClick={save} loading={loading}>
            Save
          </BtnPrimary>
        </>
      }
    >
      {/* Form */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <InputField label="Name">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={UI.input}
            placeholder="e.g., Blitz Default"
            disabled={loading}
          />
        </InputField>

        <InputField label="Description">
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className={UI.input}
            placeholder="Optional"
            disabled={loading}
          />
        </InputField>

        <InputField label="Mode">
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as "arena" | "private")}
            className={UI.input}
            disabled={loading}
          >
            <option value="arena">arena</option>
            <option value="private">private</option>
          </select>
        </InputField>

        <InputField label={`Player Cap (${LIMITS.cap.min}–${LIMITS.cap.max})`}>
          <NumberInput
            value={mode === "private" ? "2" : cap}
            onChange={setCap}
            min={LIMITS.cap.min}
            max={LIMITS.cap.max}
            step={1}
            placeholder={mode === "private" ? "2 (forced in private)" : "Leave blank to omit"}
            disabled={mode === "private" || loading}
            className={UI.input}   // <<— important
          />
        </InputField>

        <InputField label={`Game Time (time_limit) (${LIMITS.time_limit.min}–${LIMITS.time_limit.max})`}>
          <NumberInput
            value={timeLimit}
            onChange={setTimeLimit}
            min={LIMITS.time_limit.min}
            max={LIMITS.time_limit.max}
            step={30}
            placeholder="Leave blank to omit"
            disabled={loading}
            className={UI.input}
          />
        </InputField>

        <InputField label={`Move Increment (${LIMITS.increment.min}–${LIMITS.increment.max})`}>
          <NumberInput
            value={moveIncrement}
            onChange={setMoveIncrement}
            min={LIMITS.increment.min}
            max={LIMITS.increment.max}
            step={1}
            placeholder="Leave blank to omit"
            disabled={loading}
            className={UI.input}
          />
        </InputField>

        <InputField label={`Card Count (card_num) (${LIMITS.card_num.min}–${LIMITS.card_num.max})`}>
          <NumberInput
            value={cardNum}
            onChange={setCardNum}
            min={LIMITS.card_num.min}
            max={LIMITS.card_num.max}
            step={1}
            placeholder="Leave blank to omit"
            disabled={loading}
            className={UI.input}
          />
        </InputField>

                {/* 🔹 Deck selection (DeckDTO | null) */}
        <InputField label="Deck">
          {decks.length === 0 ? (
            <div className="px-3 py-2 rounded-md border border-slate-200 bg-slate-50 text-slate-600">
              You have no decks.
            </div>
          ) : (
            <select
              value={deck?.id ?? ""}                // empty means "none selected"
              onChange={(e) => {
                const chosen = decks.find(d => d.id === e.target.value) || null;
                setDeck(chosen);
              }}
              className={UI.input}
              disabled={loading}
            >
              <option value="">— Select a deck —</option>
              {decks.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          )}
        </InputField>

        {mode !== "private" && (
          <InputField label={`Lobby Time (${LIMITS.lobby_time.min}–${LIMITS.lobby_time.max})`}>
            <NumberInput
              value={lobbyTime}
              onChange={setLobbyTime}
              min={LIMITS.lobby_time.min}
              max={LIMITS.lobby_time.max}
              step={300}
              placeholder="Leave blank to omit"
              disabled={loading}
              className={UI.input}
            />
          </InputField>
        )}

        {/*
        <InputField label="Question Type">
          <select
            value={allowFs ? "true" : "false"}
            onChange={(e) => setAllowFs(e.target.value === "true")}
            className={UI.input}
            disabled={loading}
          >
            <option value="true">Freestyle</option>
            <option value="false">Set Questions</option>
          </select>
        </InputField>
        */}
        
        <InputField label={`Player Role (playing)`}>
          {mode === "private" ? (
            <div className="px-3 py-2 rounded-md border border-slate-200 bg-slate-50 text-slate-700">
              Playing (forced)
            </div>
          ) : (
            <select
              value={playing ? "true" : "false"}
              onChange={(e) => setPlaying(e.target.value === "true")}
              className={UI.input}
              disabled={loading}
            >
              <option value="true">Playing</option>
              <option value="false">Spectating</option>
            </select>
          )}
        </InputField>

        <InputField label={`Max Penalties (max_pen) (${LIMITS.max_pen.min}–${LIMITS.max_pen.max})`}>
          <NumberInput
            value={maxPen}
            onChange={setMaxPen}
            min={LIMITS.max_pen.min}
            max={LIMITS.max_pen.max}
            step={1}
            placeholder="Leave blank to omit"
            disabled={loading}
            className={UI.input}
          />
        </InputField>
      </div>
    </Modal>
  );
}
