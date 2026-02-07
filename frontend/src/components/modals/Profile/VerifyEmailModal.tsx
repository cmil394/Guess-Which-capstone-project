// src/components/VerifyEmailModal.tsx
import { useEffect, useState } from "react";
import { auth } from "../../../lib/firebase";
import { sendEmailVerification } from "firebase/auth";

/**
 * Reusable Verify Email modal (matches the simple reset-password modal vibe).
 * No routing or API calls inside — parent decides what to do when verified.
 *
 * Props:
 * - isOpen: show/hide modal
 * - onClose: called by Close/Cancel or backdrop click
 * - onVerified?: optional callback when the current user's email is verified
 * - message?: optional custom message body
 */
export default function VerifyEmailModal({
  isOpen,
  onClose,
  onVerified,
  message,
  onCancel,
  backdropClosable = false,
}: {
  isOpen: boolean;
  onClose: () => void;
  onVerified?: () => Promise<void> | void;
  message?: string;
  onCancel?: () => void;
  /** If true, clicking the backdrop will close; default false so users must press Cancel/Sign out */
  backdropClosable?: boolean;
}) {
  const user = auth.currentUser;
  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  // Clear messages when opened/closed
  useEffect(() => {
    if (!isOpen) {
      setErr("");
      setMsg("");
      setChecking(false);
      setResending(false);
    }
  }, [isOpen]);

  async function handleIHaveVerified(e?: React.FormEvent) {
    e?.preventDefault();
    if (!auth.currentUser) return;
    setErr("");
    setMsg("");
    setChecking(true);
    try {
      await auth.currentUser.reload();
      if (auth.currentUser.emailVerified) {
        setMsg("Email verified ✅");
        await auth.currentUser.getIdToken(true);
        if (onVerified) await onVerified();
        onClose();
      } else {
        setErr("Not verified yet. Please click the link in your email.");
      }
    } catch (e: any) {
      setErr(e?.message || "Failed to check verification status.");
    } finally {
      setChecking(false);
    }
  }

  async function handleResend() {
    if (!auth.currentUser) return;
    setErr("");
    setMsg("");
    setResending(true);
    try {
      await sendEmailVerification(auth.currentUser);
      setMsg("Verification email sent.");
    } catch (e: any) {
      setErr(e?.message || "Failed to resend email.");
    } finally {
      setResending(false);
    }
  }

  function handleCancel() {
    setErr("");
    setMsg("");
    if (onCancel) onCancel();
    else onClose();
  }

  if (!isOpen) return null;

  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60 rounded-2xl" onClick={() => { if (backdropClosable) handleCancel(); }} />

      {/* Panel */}
      <div className="relative w-full max-w-lg rounded-3xl border border-white/15 bg-slate-900/70 backdrop-blur-xl shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <h2 className="text-lg font-semibold text-white/90">Verify your email</h2>
          <button
            type="button"
            aria-label="Cancel / Sign out"
            onClick={handleCancel}
            className="rounded-xl px-3 py-2 text-white/80 hover:text-white bg-white/10 hover:bg-white/15"
          >
            Cancel / Sign out
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleIHaveVerified} className="px-5 py-5 space-y-4">
          <p className="text-white/90">
            {message ?? (
              <>
                We sent a verification link to <b>{user?.email ?? "your email"}</b>. Please click the link in your inbox, then press the button below. Please check your spam.
              </>
            )}
          </p>

          {msg && <p className="text-sm text-emerald-300">{msg}</p>}
          {err && <p className="text-sm text-rose-300">{err}</p>}

          <div className="mt-3 flex items-center justify-end gap-3">

            <button
              type="button"
              onClick={handleResend}
              disabled={resending}
              className="h-10 rounded-2xl px-4 bg-white/20 text-white hover:bg-white/30 transition disabled:opacity-70"
            >
              {resending ? "Sending…" : "Resend email"}
            </button>
            <button
              type="submit"
              disabled={checking}
              className="h-10 rounded-2xl px-5 bg-sky-300 text-slate-900 font-semibold shadow hover:opacity-95 active:opacity-90 transition disabled:opacity-70"
            >
              {checking ? "Checking…" : "I have verified"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
