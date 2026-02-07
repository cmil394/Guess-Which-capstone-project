import type { SettingTemplate } from "../pages/types";
import { useEffect, useState } from "react";

//LIMITS controls field limits when creating a game, or making a new template
export const LIMITS = {
  card_num:   { min: 5,   max: 32   },
  time_limit: { min: 30,  max: 600  },   // seconds
  increment:  { min: 0,   max: 15   },
  cap:        { min: 2,   max: 50   },
  lobby_time: { min: 300, max: 3600 },   // seconds
  max_pen:    { min: 3,   max: 10   },
} as const;



//----- Helper functions for CreateLobby fields -----

export function parseNumOrEmptyLoose(s: string): number | "" {
  if (s === "") return "";
  const n = Number(s);
  return Number.isFinite(n) ? n : "";
}

export function LabeledNumber({
  label,
  placeholder,
  value,
  onChange,
  min,
  max,
  disabled,
  inputCls,
  labelCls,
}: {
  label: string;
  placeholder?: string;
  value: number | "";
  onChange: (val: string) => void; // keep your existing signature
  min?: number;
  max?: number;
  disabled?: boolean;
  inputCls: string;
  labelCls: string;
}) {
  return (
    <div className="grid gap-1.5">
      <span className={labelCls}>{label}</span>
      <input
        type="number"
        inputMode="numeric"
        placeholder={placeholder}
        value={value}
        onChange={(e) => {
          // Let user type freely (no clamp here)
          onChange(e.target.value);
        }}
        onBlur={(e) => {
          const raw = e.target.value;
          if (raw === "") {
            onChange("");
            return;
          }
          const n = Number(raw);
          if (!Number.isFinite(n)) {
            onChange("");
            return;
          }
          let v = n;
          if (min != null) v = Math.max(min, v);
          if (max != null) v = Math.min(max, v);
          if (String(v) !== raw) {
            onChange(String(v));
          }
        }}
        min={min}
        max={max}
        disabled={disabled}
        className={inputCls}
      />
    </div>
  );
}

/* Minutes/seconds control that stores total seconds */
export function LabeledTime({
  label,
  seconds,
  onChange,
  minSec,
  maxSec,
  stepSec,
  showSeconds = true,
  disabled,
  inputCls,
  labelCls,
}: {
  label: string;
  seconds: number | "";
  onChange: (sec: number | "") => void;
  minSec: number;
  maxSec: number;
  stepSec: number;         // e.g., 30 for game time, 300 for lobby (5m)
  showSeconds?: boolean;   // false => minutes-only UI
  disabled?: boolean;
  inputCls: string;
  labelCls: string;
}) {
  // Local drafts so we don't clamp while the user types
  const [minsDraft, setMinsDraft] = useState<string>("");
  const [secsDraft, setSecsDraft] = useState<string>("0");

  // Keep drafts in sync when external value changes
  useEffect(() => {
    if (seconds === "") {
      setMinsDraft("");
      setSecsDraft("0");
    } else {
      const total = Number(seconds) || 0;
      setMinsDraft(String(Math.floor(total / 60)));
      setSecsDraft(String(total % 60));
    }
  }, [seconds]);

  const clampTotal = (total: number) =>
    Math.max(minSec, Math.min(maxSec, total));

  // Snap seconds to stepSec only if seconds are shown and stepSec < 60
  const snapSeconds = (s: number) => {
    if (!showSeconds || stepSec >= 60) return Math.max(0, Math.min(59, s));
    let snapped = Math.round(s / stepSec) * stepSec;
    if (snapped > 59) snapped = 0; // rollover handled below
    return snapped;
  };

  // Called on blur (minutes and/or seconds) to clamp & snap, then emit
  const commit = () => {
    if (minsDraft === "") {
      onChange("");
      return;
    }

    let m = Math.max(0, Math.floor(Number(minsDraft) || 0));
    let s = Math.max(0, Math.min(59, Math.floor(Number(secsDraft) || 0)));

    // Snap seconds for game time
    s = snapSeconds(s);

    // If snapping jumped over 59, roll into minutes
    if (s === 0 && Number(secsDraft) > 59 && stepSec < 60) m += 1;

    // If seconds are hidden (lobby), optionally snap minutes to step (e.g. 5-min)
    if (!showSeconds && stepSec >= 60) {
      const minStep = Math.max(1, Math.floor(stepSec / 60));
      m = Math.round(m / minStep) * minStep;
      s = 0;
    }

    const clamped = clampTotal(m * 60 + s);
    onChange(clamped);
  };

  return (
    <div className="grid gap-1.5">
      <span className={labelCls}>{label}</span>
      <div className="flex gap-2 items-center">
        {/* Minutes */}
        <input
          type="number"
          inputMode="numeric"
          placeholder="min"
          value={minsDraft}
          onChange={(e) => {
            const raw = e.target.value;
            // allow empty & digits only; no clamping while typing
            setMinsDraft(raw === "" ? "" : raw.replace(/[^\d]/g, ""));
          }}
          onBlur={commit}
          min={Math.floor(minSec / 60)}
          max={Math.floor(maxSec / 60)}
          step={1}
          disabled={disabled}
          className={inputCls + " w-24"}
        />
        <span className="text-slate-200">min</span>

        {showSeconds && (
          <>
            <input
              type="number"
              inputMode="numeric"
              placeholder="sec"
              value={secsDraft}
              onChange={(e) => {
                const raw = e.target.value;
                // keep digits; treat empty as 0 on blur
                setSecsDraft(raw.replace(/[^\d]/g, ""));
              }}
              onBlur={() => {
                if (secsDraft === "") setSecsDraft("0");
                commit();
              }}
              min={0}
              max={59}
              step={stepSec >= 60 ? 1 : stepSec} // e.g., 30s for game time
              disabled={disabled}
              className={inputCls + " w-24"}
            />
            <span className="text-slate-200">sec</span>
          </>
        )}
      </div>
    </div>
  );
}



  