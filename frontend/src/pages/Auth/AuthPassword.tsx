// pages/Auth/AuthPassword.tsx
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { getAuth, updatePassword } from "firebase/auth";

export default function AuthPassword() {
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const auth = getAuth();

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (pw.length < 6) return setError("Use at least 6 characters.");
    if (pw !== pw2) return setError("Passwords do not match.");
    if (!auth.currentUser) return setError("Session expired. Please sign in again.");

    try {
      setLoading(true);
      await updatePassword(auth.currentUser, pw);
      alert("Password set. You can now sign in with email + password.");
      navigate("/", { replace: true });
    } catch (err: any) {
      setError(err?.message || "Failed to update password.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex flex-col items-center justify-center min-h-screen bg-gradient-to-b from-sky-50 to-white text-slate-800">
      <form
        onSubmit={handleSave}
        className="bg-white rounded-2xl shadow-xl p-8 w-full max-w-sm space-y-5"
      >
        <h1 className="text-2xl font-semibold text-center text-sky-600 mb-4">
          Set a password
        </h1>

        <input
          type="password"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          placeholder="New password"
          className="w-full px-4 py-2 rounded-xl border border-sky-300 bg-sky-50 text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-400"
        />

        <input
          type="password"
          value={pw2}
          onChange={(e) => setPw2(e.target.value)}
          placeholder="Confirm password"
          className="w-full px-4 py-2 rounded-xl border border-sky-300 bg-sky-50 text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-400"
        />

        {error && <p className="text-sm text-rose-500 text-center">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-2 rounded-xl bg-sky-400 text-white font-semibold shadow hover:bg-sky-500 transition disabled:opacity-60"
        >
          {loading ? "Saving..." : "Save Password"}
        </button>
      </form>
    </main>
  );
}
