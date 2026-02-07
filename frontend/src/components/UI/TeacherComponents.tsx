import RiseIn from "./RiseIn";
import { RefreshCw } from "lucide-react";

//----- General use UI componenets 
export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <div className="text-sm font-medium text-sky-200 mb-1">{label}</div>
      {children}
    </label>
  );
}

export function KV({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="font-normal italic text-slate-700">{label}</dt>
      <dd className="break-words whitespace-pre-line text-slate-900 font-semibold">
        {value}
      </dd>
    </div>
  );
}

export function Action({
  label,
  icon,
  onClick,
  disabled,
  variant = "neutral",
}: {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  variant?: "neutral" | "primary" | "danger";
}) {
  const styles = {
    neutral: "bg-slate-200 hover:bg-slate-300 text-slate-900 border border-slate-300",
    primary: "bg-blue-200 hover:bg-blue-300 text-slate-900 border border-blue-300",
    danger: "bg-red-200/70 hover:bg-red-300 text-red-900 border border-red-300",
  } as const;

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={[
        "w-full flex items-center justify-center gap-2 rounded-xl px-5 py-4 shadow-sm text-base md:text-lg lg:text-lg 2xl:text-xl font-medium transition",
        styles[variant],
        disabled ? "opacity-60 cursor-not-allowed" : "",
      ].join(" ")}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}




//----- TeacherGames.tsx INPUT HELPERS (restrict inputs in templates based off limits) ------
function sanitizeDigits(s: string) {
  return s.replace(/[^\d]/g, "");
}

function clampNum(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

type NumberInputProps = {
  value: string;               // keep as string in state
  onChange: (s: string) => void;
  min: number;
  max: number;
  step?: number;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
};


export function NumberInput({
  value,
  onChange,
  min,
  max,
  step = 1,
  placeholder,
  disabled,
  className,
}: NumberInputProps) {
  return (
    <input
      type="number"
      inputMode="numeric"
      value={value}
      onChange={(e) => {
        // Let the user type freely; no clamping here.
        // Keep only digits (and allow empty)
        const raw = e.target.value;
        if (raw === "") return onChange("");

        const digits = sanitizeDigits(raw);
        // If user typed a dash/space/etc., convert to empty rather than blocking
        onChange(digits);
      }}
      onBlur={(e) => {
        const raw = e.target.value;
        if (raw === "") return; // leave empty as-is

        const n = Number(raw);
        if (!Number.isFinite(n)) {
          onChange(""); // invalid → empty
          return;
        }
        const clamped = clampNum(n, min, max);
        if (String(clamped) !== raw) onChange(String(clamped));
      }}
      min={min}
      max={max}
      step={step}
      placeholder={placeholder}
      disabled={disabled}
      className={className ?? "w-full rounded-md border border-slate-300 px-3 py-2"}
    />
  );
}




//----- TeacherDashboard.tsx Components

/** --- UI primitives --- */
export function Card({
  title,
  subtitle,
  action,
  children,
  className = "",
}: {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={[
        "rounded-2xl border bg-white/70 shadow-sm backdrop-blur overflow-hidden",      
        "shadow-sm ring-1 ring-black/5",
        "p-4 sm:p-5",
        className,
      ].join(" ")}
    >
      {(title || action || subtitle) && (
        <header className="mb-2 flex items-start justify-between gap-3">
          <div>
            {title ? (
              <h3 className="text-slate-900 font-semibold tracking-tight">{title}</h3>
            ) : (
              <div />
            )}
            {subtitle ? (
              <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
            ) : null}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function Badge({
  children,
  tone = "slate",
}: {
  children: React.ReactNode;
  tone?: "slate" | "green" | "amber" | "red";
}) {
  const toneMap = {
    slate: "bg-slate-100 text-slate-700",
    green: "bg-green-100 text-green-700",
    amber: "bg-amber-100 text-amber-700",
    red: "bg-red-100 text-red-700",
  } as const;
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${toneMap[tone]}`}
    >
      {children}
    </span>
  );
}

export function Toggle({
  checked,
  onChange,
  labels = ["Closed", "Open"],
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  labels?: [string, string] | string[];
}) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      onClick={() => onChange(!checked)}
      className={[
        "relative inline-flex h-8 w-14 items-center rounded-full p-1 transition-colors",
        checked
          ? "bg-gradient-to-r from-emerald-400 to-teal-500"
          : "bg-slate-300",
        "outline-none focus-visible:ring-2 focus-visible:ring-sky-300",
      ].join(" ")}
    >
      <span
        className={[
          "h-6 w-6 rounded-full bg-white shadow-sm transform transition-transform",
          checked ? "translate-x-6" : "-translate-x-1",
        ].join(" ")}
      />
      <span className="sr-only">{checked ? labels[1] : labels[0]}</span>
    </button>
  );
}


export function Progress({ value }: { value: number }) {
  return (
    <div className="h-2 w-full rounded-full bg-slate-100/80">
      <div
        className="h-2 rounded-full bg-gradient-to-br from-indigo-600 to-violet-600"
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  );
}

export function Toolbar({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-lg border border-slate-300/80 bg-white/70 shadow-sm border backdrop-blur">
      {children}
    </div>
  );
}

//--- Refresh Button

type Size = "sm" | "md" | "lg";

export type RefreshButtonProps = {
  onClick?: () => void;
  refreshing?: boolean;
  disabled?: boolean;
  title?: string;
  size?: Size;
  className?: string;
};

const sizeMap: Record<Size, { btn: string; icon: string }> = {
  sm: { btn: "p-1.5", icon: "h-4 w-4" },
  md: { btn: "p-2",   icon: "h-5 w-5" },
  lg: { btn: "p-2.5", icon: "h-6 w-6" },
};

export function RefreshButton({
  onClick,
  refreshing = false,
  disabled = false,
  title = "Refresh",
  size = "sm",
  className = "",
}: RefreshButtonProps) {
  const s = sizeMap[size];

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || refreshing}
      title={title}
      aria-label={title}
      className={[
        "rounded-lg bg-sky-50 text-sky-600 border border-sky-200/70 shadow-sm hover:bg-sky-100",
        "disabled:opacity-50",
        s.btn,
        className,
      ].join(" ")}
    >
      <RefreshCw className={`${s.icon} ${refreshing ? "animate-spin" : ""}`} />
    </button>
  );
}


//--- Container library & deck view page, student

type ListPanelProps<T> = {
  title?: React.ReactNode;
  actions?: React.ReactNode;                 // header-right actions
  items: T[];
  keyFor: (item: T, index: number) => React.Key;
  renderItem: (item: T, index: number) => React.ReactNode; // renders row content (NOT <li>)
  empty?: React.ReactNode;
  className?: string;                        // panel wrapper
  listClassName?: string;                    // ul classes
  itemClassName?: string;                    // li classes
  itemDelayMs?: number;                      // base delay
  animate?: boolean;                         // toggle animation
};

export function ListPanel<T>({
  title,
  actions,
  items,
  keyFor,
  renderItem,
  empty = <div className="text-slate-600">Nothing here yet.</div>,
  className = "",
  listClassName = "grid gap-2 list-none p-0 m-0",
  itemClassName = "",
  itemDelayMs = 120,
  animate = true,
}: ListPanelProps<T>) {
  return (
    <div className={`rounded-2xl container-tw backdrop-blur-sm shadow-xl p-4 ${className}`}>
      {(title || actions) && (
        <header className="mb-3 flex items-center justify-between">
          {title ? <h2 className="text-xl font-semibold text-sky-300">{title}</h2> : <span />}
          {actions}
        </header>
      )}

      {items.length === 0 ? (
        empty
      ) : (
        <ul className={listClassName}>
          {items.map((item, i) => {
            const k = keyFor(item, i);
            return (
              <li key={k} className={itemClassName}>
                {animate ? (
                  <RiseIn durationMs={1500} delayMs={i * itemDelayMs} distancePx={60}>
                    {renderItem(item, i)}
                  </RiseIn>
                ) : (
                  renderItem(item, i)
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}



interface StatCardProps {
  title: string;
  value: string | number;
  subtext?: string;
  progress?: number;
  color?: string; // Tailwind color class like "bg-indigo-600"
}

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subtext,
  progress,
  color = "bg-indigo-600",
}) => {
  return (
    <div className="container-tw p-4">
      <div className="text-lg font-semibold text-sky-300">{title}</div>
      <div className="mt-1 text-2xl text-white font-semibold">{value}</div>

      {typeof progress === "number" && (
        <div className="mt-2 h-2 rounded bg-slate-100 overflow-hidden">
          <div
            className={`h-full rounded ${color}`}
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      {subtext && <div className="mt-1 text-xs text-white/70">{subtext}</div>}
    </div>
  );
};

