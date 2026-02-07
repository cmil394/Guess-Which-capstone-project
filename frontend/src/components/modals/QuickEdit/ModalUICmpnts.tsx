// ModalUICmpnts.tsx
import { createPortal } from "react-dom";
import { useEffect, useRef } from "react";
import { X } from "lucide-react";

let __lockCount = 0;
const __original = { overflow: "", paddingRight: "" };

function lockBody() {
  const b = document.body;
  if (__lockCount === 0) {
    __original.overflow = b.style.overflow;
    __original.paddingRight = b.style.paddingRight;
    const sbw = window.innerWidth - document.documentElement.clientWidth;
    if (sbw > 0) b.style.paddingRight = `${sbw}px`;
    b.style.overflow = "hidden";
  }
  __lockCount++;
}

function unlockBody() {
  const b = document.body;
  __lockCount = Math.max(0, __lockCount - 1);
  if (__lockCount === 0) {
    b.style.overflow = __original.overflow ?? "";
    b.style.paddingRight = __original.paddingRight ?? "";
  }
}

export const UI = {
  modalOverlay: "fixed inset-0 z-[1000] grid place-items-center p-4", // no bg here
  modalPanel:
    "modal-container-tw w-full max-w-5xl rounded-2xl  p-6  max-h-[90vh] overflow-y-auto",
  modalSmall: "max-w-lg",
  modalMedium: "max-w-3xl",
  modalLarge: "max-w-5xl",
  cardHeader: "flex items-center justify-between mb-4",
  cardTitle: "text-xl font-semibold text-sky-300",
  footer: "mt-6 flex justify-end gap-2",
  input:
    "w-full rounded-xl bg-white/20 px-4 py-2 text-slate-300 placeholder-white/70 outline-none border border-sky-400/30 focus:border-sky-300/80 focus:ring-2 focus:ring-sky-400 transition",
  select:
    "w-full rounded-md border border-slate-300 px-3 py-2 text-slate-900 " +
    "focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100",
  iconButton: "btn-indigo rounded border-0 text-slate-300",
};

type Size = "sm" | "md" | "lg";
const sizeClass: Record<Size, string> = {
  sm: UI.modalSmall,
  md: UI.modalMedium,
  lg: UI.modalLarge,
};

export function Modal({
  open,
  title,
  size = "lg",
  loading = false,
  onClose,
  children,
  footer,
  zIndex = 1000,
}: {
  open: boolean;
  title: string;
  size?: Size;
  loading?: boolean;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  zIndex?: number;
}) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    lockBody();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) onClose();
    };
    window.addEventListener("keydown", onKey);

    return () => {
      window.removeEventListener("keydown", onKey);
      unlockBody();
    };
  }, [open, loading, onClose]);


  if (!open) return null;

  return createPortal(
    // Handle outside-click only when the click target IS the wrapper (not children)
    <div
      className={UI.modalOverlay}
      style={{zIndex }}
      role="dialog"
      aria-modal="true"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !loading) onClose();
      }}
    >
      {/* Backdrop below panel */}
      <div className="absolute inset-0 backdrop-blur-sm" aria-hidden="true" />

      {/* Panel above backdrop, stop propagation so wrapper handler won't see inside clicks */}
      <div
        className={`${UI.modalPanel} ${sizeClass[size]} relative z-10`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className={UI.cardHeader}>
          <h3 className={UI.cardTitle}>{title}</h3>
          <button
            ref={closeBtnRef}
            onClick={onClose}
            className={UI.iconButton}
            aria-label="Close"
            disabled={loading}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {children}

        {footer && <div className={UI.footer}>{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

/* Optional buttons if you use them here */
export const BtnPrimary = ({
  children,
  loading,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean }) => (
  <button
    className="btn-sky border-0 rounded px-8 py-2 text-slate-800"
    disabled={loading || rest.disabled}
    {...rest}
  >
    {loading ? "Loading..." : children}
  </button>
);

export const BtnSecondary = (
  props: React.ButtonHTMLAttributes<HTMLButtonElement>
) => (
  <button
    className="btn-indigo border-0 rounded px-7 py-2 text-slate-300"
    {...props}
  />
);

export const BtnDestructive = ({
  children,
  loading,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean }) => (
  <button
    className="btn-rose border-0 rounded px-7 py-2 text-slate-300"
    disabled={loading || rest.disabled}
    {...rest}
  >
    {loading ? "Loading..." : children}
  </button>
);


export function InputField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <div className="text-sm font-medium text-sky-200 mb-1">{label}</div>
      {children}
    </label>
  );
}

export function InputDropdown({
  label,
  value,
  onChange,
  options,
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  options: { label: string; value: string }[];
  disabled?: boolean;
}) {
  return (
    <label className="block">
      <div className="text-sm font-medium text-sky-200 mb-1">{label}</div>

      <div className="relative">
        <select
          value={value}
          onChange={onChange}
          disabled={disabled}
          className={`${UI.select} appearance-none pr-10 bg-white/20 text-white/80 font-[Inter] tracking-wide border border-sky-400/40 rounded-xl focus:ring-2 focus:ring-sky-400 focus:border-sky-400 transition-all duration-200 disabled:bg-white/20`}
        >
          {options.map((opt) => (
            <option
              key={opt.value}
              value={opt.value}
              className="bg-slate-800 text-sky-100"
            >
              {opt.label}
            </option>
          ))}
        </select>

        {/* custom dropdown arrow */}
        <span className="absolute inset-y-0 right-3 flex items-center pointer-events-none">
          <svg
            className="h-4 w-4 text-sky-300"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M19 9l-7 7-7-7"
            />
          </svg>
        </span>
      </div>
    </label>
  );
}