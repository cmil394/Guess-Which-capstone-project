import { useEffect, useRef, useState, useCallback } from "react";
import { auth } from "../../../lib/firebase";
import { sendPasswordResetEmail } from "firebase/auth";

// import from your shared modal UI
import { Modal, BtnPrimary, BtnSecondary, InputField, UI } from "../QuickEdit/ModalUICmpnts";

export default function ResetPasswordModal({
  isOpen,
  onClose,
  initialEmail = "",
  onSent,
}: {
  isOpen: boolean;
  onClose: () => void;
  initialEmail?: string;
  onSent?: (email: string) => void;
}) {
  const [email, setEmail] = useState(initialEmail);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  const inputRef = useRef<HTMLInputElement | null>(null);

  // Keep onClose stable *from this component’s perspective* (avoids bubbling re-focus in some setups)
  const handleClose = useCallback(() => {
    // mirror previous behavior: reset transient state on close
    setErr("");
    setMsg("");
    setEmail(initialEmail);
    onClose();
  }, [initialEmail, onClose]);

  // Focus the email input after the modal opens (post-portal mount)
  useEffect(() => {
    if (!isOpen) return;
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    });
    return () => cancelAnimationFrame(id);
  }, [isOpen]);

  async function handleSendLink(e?: React.FormEvent) {
    e?.preventDefault();
    setErr("");
    setMsg("");

    const value = email.trim();
    if (!value) {
      setErr("Enter your email.");
      return;
    }

    try {
      setLoading(true);
      await sendPasswordResetEmail(auth, value);
      setMsg("A reset link has been sent to your email, you can close now.");
      onSent?.(value);
    } catch (e: any) {
      const map: Record<string, string> = {
        "auth/invalid-email": "Invalid email address.",
        "auth/user-not-found": "No user found with this email.",
        "auth/too-many-requests": "Too many attempts. Try again later.",
      };
      setErr(map[e.code] || e.message || "Failed to send reset email.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal
      open={isOpen}
      onClose={handleClose}
      title="Reset password"
      size="sm"
      loading={loading}
      footer={
        <>
          <BtnSecondary onClick={handleClose} disabled={loading}>
            Cancel
          </BtnSecondary>
          <BtnPrimary
            onClick={handleSendLink as any}
            loading={loading}
            disabled={loading || !email.trim()}
          >
            Send reset link
          </BtnPrimary>
        </>
      }
    >
      <form onSubmit={handleSendLink} className="space-y-4">
        <InputField label="Email">
          <input
            ref={inputRef}
            type="email"
            placeholder="you@school.edu"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
            disabled={loading}
            className={UI.input + " rounded-2xl py-3"} // slight height boost like your original
          />
        </InputField>

        {err && <p className="text-sm text-rose-300">{err}</p>}
        {msg && <p className="text-sm text-emerald-300">{msg}</p>}
      </form>
    </Modal>
  );
}
