import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const TOPMOST_Z = 2147483647; // max 32-bit z-index

export default function ModalShell({
  open,
  onClose,
  title,
  children,
  width = 720,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  width?: number;
}) {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const lastFocusedRef = useRef<HTMLElement | null>(null);

  const [portalEl] = useState(() => {
    const el = document.createElement("div");
    el.setAttribute("data-modal-root", "");
    return el;
  });

  useEffect(() => {
    document.body.appendChild(portalEl);
    return () => portalEl.remove();
  }, [portalEl]);

  useEffect(() => {
    if (!open) return;
    lastFocusedRef.current = (document.activeElement as HTMLElement) ?? null;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    requestAnimationFrame(() => {
      const first = dialogRef.current?.querySelector<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      first?.focus();
    });

    return () => {
      document.body.style.overflow = prev;
      lastFocusedRef.current?.focus?.();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab") {
        const f = dialogRef.current?.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (!f?.length) return;
        const first = f[0], last = f[f.length - 1];
        const active = document.activeElement as HTMLElement | null;
        if (e.shiftKey && active === first) {
          e.preventDefault(); last.focus();
        } else if (!e.shiftKey && active === last) {
          e.preventDefault(); first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const modal = (
    <div
      ref={overlayRef}
      aria-hidden={!open}
      onMouseDown={(e) => {
        if (e.target === overlayRef.current) onClose();
      }}
      className="fixed inset-0 grid place-items-center backdrop-blur-sm animate-in fade-in duration-200"
      style={{ zIndex: TOPMOST_Z }} // ensure top-most
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        ref={dialogRef}
        style={{ maxWidth: width }}
        className="modal-container-tw w-[90vw] backdrop-blur-xl"
      >
        <div className="flex items-center justify-between border-b border-white/10 px-2 pt-2">
          <h3 className="sm:text-xl lg:text-2xl 2xl:text-3xl font-semibold tracking-tight text-slate-50 drop-shadow">
            {title ?? "Modal"}
          </h3>
          <button
            onClick={onClose}
            aria-label="Close"
            className="btn-reset inline-flex h-9 w-9 items-center justify-center rounded bg-rose-600 px-2 text-white shadow hover:bg-rose-700 active:scale-95 border border-black"
          >
            ✕
          </button>
        </div>
        <div className="px-5 sm:py-2 lg:py-4">{children}</div>
      </div>
    </div>
  );

  return createPortal(modal, portalEl);
}
