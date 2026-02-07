export function Card({ className = "", children }: { className?: string; children: React.ReactNode }) {
  return (
    <div
      className={`dash-container-tw` }
    >
      {children}
    </div>
  );
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h3 className="text-white-900 text-base font-semibold tracking-tight">{children}</h3>;
}



export function Toolbar({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-lg border border-slate-300/80 bg-white/70 shadow-sm border backdrop-blur">
      {children}
    </div>
  );
}

//Used in auth
export const inputUI = "w-full rounded-2xl bg-white/20 px-4 py-3 text-white placeholder-white/70 outline-none border border-sky-400/30 focus:border-sky-300/80 focus:ring-4 focus:ring-sky-400/25 transition"



//--- GENERAL USE BUTTONS ---


import { Loader2 } from "lucide-react";

type ActionSize = "sm" | "md" | "lg";

const sizeStyles: Record<ActionSize, string> = {
  sm: "h-12 text-sm",
  md: "h-28 text-base gap-3",
  lg: "h-36 text-lg gap-4",
};

export function Action({
  icon,
  label,
  onClick,
  disabled = false,
  size = "md",
  className = "",
  fullWidth = false,
  isLoading = false,         // NEW (optional)
  loadingLabel,              // NEW (optional)
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  size?: ActionSize;
  className?: string;
  fullWidth?: boolean;
  isLoading?: boolean;       // NEW
  loadingLabel?: string;     // NEW
}) {
  const isSmall = size === "sm";
  const handleClick = () => {
    if (disabled || isLoading) return;
    onClick();
  };

  return (
    <button
      onClick={handleClick}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      aria-disabled={disabled || isLoading || undefined}
      className={`
        rounded-2xl border border-white/50 bg-indigo-500/30 
        text-white shadow-sm transition-all duration-200
        hover:bg-indigo-500/60 hover:shadow-lg disabled:opacity-60
        focus:outline-none focus:ring-2 focus:ring-sky-400 focus:ring-offset-0
        ${sizeStyles[size]} ${fullWidth ? "w-full" : ""} ${className}
        ${isSmall ? "px-3 py-2" : ""}
        ${disabled || isLoading ? "cursor-not-allowed" : ""}
      `}
    >
      <div className={`flex items-center justify-center ${isSmall ? "flex-row gap-2" : "flex-col"} ${!isSmall ? "gap-3" : ""}`}>
        <span className={`${isSmall ? "text-sm" : "text-xl"} text-sky-300`}>
          {isLoading ? (
            <Loader2 className={isSmall ? "h-4 w-4 animate-spin" : "h-5 w-5 animate-spin"} />
          ) : (
            icon
          )}
        </span>
        <span className={`${isSmall ? "font-medium" : "font-semibold"} text-white/90`}>
          {isLoading ? loadingLabel ?? "Loading…" : label}
        </span>
      </div>
    </button>
  );
}

export function ActionPrimary({
  icon,
  label,
  onClick,
  disabled = false,
  size = "md",
  className = "",
  fullWidth = false,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  size?: ActionSize;
  className?: string;
  fullWidth?: boolean;
}) {
  const isSmall = size === "sm";
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`
        rounded-2xl
        bg-gradient-to-br from-indigo-500 via-violet-600 to-fuchsia-600
        text-white shadow-md hover:shadow-lg hover:brightness-110
        transition-all duration-200
        focus:outline-none focus:ring-2 focus:ring-violet-400 focus:ring-offset-0
        border border-white disabled:opacity-60
        ${sizeStyles[size]} ${fullWidth ? "w-full" : ""} ${className}
        ${isSmall ? "px-3 py-2" : ""}
      `}
    >
      <div
        className={`flex items-center justify-center ${
          isSmall ? "flex-row gap-2" : "flex-col gap-3"
        }`}
      >
        <span className={`${isSmall ? "text-sm" : "text-xl"}`}>{icon}</span>
        <span className={`${isSmall ? "font-medium" : "font-semibold"}`}>{label}</span>
      </div>
    </button>
  );
}

export function ActionDestructive({
  icon,
  label,
  onClick,
  disabled = false,
  size = "md",
  className = "",
  fullWidth = false,
}: {
  icon?: React.ReactNode;
  label?: string;
  onClick: () => void;
  disabled?: boolean;
  size?: ActionSize;
  className?: string;
  fullWidth?: boolean;
}) {
  const isSmall = size === "sm";
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={` 
        rounded-2xl bg-rose-600/30 hover:bg-rose-600/50 text-white shadow-md
        transition-all duration-200
        focus:outline-none focus:ring-2 focus:ring-rose-400 focus:ring-offset-0
        disabled:opacity-60 border border-white
        ${sizeStyles[size]} ${fullWidth ? "w-full" : ""} ${className}
        ${isSmall ? "px-3 py-2" : ""}
      `}
    >
      <div
        className={`flex items-center justify-center ${
          isSmall ? "flex-row gap-2" : "flex-col gap-3"
        }`}
      >
        {icon && (
          <span className={`${isSmall ? "text-sm" : "text-xl"} text-white`}>
            {icon}
          </span>
        )}
        {label && (
          <span className={`${isSmall ? "font-medium" : "font-semibold"}`}>
            {label}
          </span>
        )}
      </div>
    </button>
  );
}