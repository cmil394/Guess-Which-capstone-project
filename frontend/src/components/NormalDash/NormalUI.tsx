type ActionSize = "sm" | "md" | "lg";

const sizeStyles: Record<ActionSize, string> = {
  sm: "h-11 text-sm",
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
        rounded-2xl border border-white/50 bg-indigo-500/30 
        text-white shadow-sm transition-all duration-200
        hover:bg-indigo-500/60 hover:shadow-lg disabled:opacity-60
        focus:outline-none focus:ring-2 focus:ring-sky-400 focus:ring-offset-0
        ${sizeStyles[size]} ${fullWidth ? "w-full" : ""} ${className}
        ${isSmall ? "px-3 py-2" : ""}
      `}
    >
      <div
        className={`flex items-center justify-center ${
          isSmall ? "flex-row gap-2" : "flex-col"
        } ${!isSmall ? "gap-3" : ""}`}
      >
        <span className={`${isSmall ? "text-sm" : "text-xl"} text-sky-300`}>
          {icon}
        </span>
        <span className={`${isSmall ? "font-medium" : "font-semibold"} text-white/90`}>
          {label}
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
        rounded-2xl bg-rose-600 hover:bg-rose-500 text-white shadow-md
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