import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  deleteUser,
  EmailAuthProvider,
  reauthenticateWithCredential,
  GoogleAuthProvider,
  signInWithPopup,
  signInAnonymously,
  linkWithCredential,
  linkWithPopup,
  updateProfile,
} from "firebase/auth";
import { auth } from "../lib/firebase";
import api from "../lib/http";

type Role = "Teacher" | "Student";

const isEmu = import.meta.env.VITE_USE_EMULATORS === "1";

export default function AuthPanel() {
  const [mode, setMode] = useState<"login" | "register">("register");
  const [name, setName] = useState("");
  const [role, setRole] = useState<Role>("Student");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [justLoggedIn, setJustLoggedIn] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();
  
  const sp = new URLSearchParams(location.search);
  const next = sp.get("next");
  const from = (location.state as any)?.from as
    | { pathname: string; search?: string; hash?: string }
    | undefined;

  const fromUrl = from
    ? `${from.pathname}${from.search ?? ""}${from.hash ?? ""}`
    : null;

  const returnTarget = next || fromUrl || null;

  function returnToPrevious() {
    if (returnTarget) {
      navigate(returnTarget, { replace: true });
    } else if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate("/", { replace: true });
    }
  }

  const setError = (e: unknown) => {
    const m =
      (e as any)?.code
        ? `${(e as any).code}: ${(e as any).message ?? ""}`
        : (e as any)?.message || String(e);
    setMsg(m);
  };

  // Call backend to create/initialize a user record + set claims
  async function bootstrapUser(overrides?: Partial<{ name: string; role: Role }>) {
    try {
      const payload = {
        name:
          (overrides?.name ?? name ?? "").trim() ||
          auth.currentUser?.displayName ||
          "",
        role: (overrides?.role ?? role) as Role,
      };
      await api.post("api/users", payload);
      await auth.currentUser?.getIdToken(true);
    } catch (e) {
      setError(e);
    }
  }

  async function register() {
    setMsg(""); setBusy(true);
    try {
      // basic validation
      if (!email || !pw) throw new Error("Email and password are required.");
      if (!name.trim()) throw new Error("Please enter your name.");
      if (!role) throw new Error("Please choose a role.");

      if (auth.currentUser?.isAnonymous) {
        // upgrade guest -> email/pw without losing data
        const cred = EmailAuthProvider.credential(email, pw);
        await linkWithCredential(auth.currentUser, cred);
      } else {
        await createUserWithEmailAndPassword(auth, email, pw);
      }

      // set displayName in Firebase Auth profile
      if (auth.currentUser && name.trim()) {
        await updateProfile(auth.currentUser, { displayName: name.trim() });
      }

      // tell backend to create user row + set claims
      await bootstrapUser();
      // Communicating with backend
      await api.post("/api/user/login"); 

      setMsg("Registered and signed in.");
      setJustLoggedIn(true);
    } catch (e) { setError(e); }
    finally { setBusy(false); }
  }

  async function login() {
    setMsg(""); setBusy(true);
    try {
      await signInWithEmailAndPassword(auth, email, pw);
      // Communicating with backend
      await api.post("/api/user/login");
      setMsg("Signed in.");
      setJustLoggedIn(true);
    } catch (e) { setError(e); }
    finally { setBusy(false); }
  }

  async function resetPw() {
    setMsg(""); setBusy(true);
    try {
      if (!email) throw new Error("Enter your email first.");
      await sendPasswordResetEmail(auth, email);
      setMsg(isEmu ? "Password reset 'sent' (check emulator UI/logs)." : "Password reset email sent.");
    } catch (e) { setError(e); }
    finally { setBusy(false); }
  }

  async function loginWithGoogle() {
    setMsg(""); setBusy(true);
    try {
      const provider = new GoogleAuthProvider();
      if (auth.currentUser?.isAnonymous) {
        // upgrade guest → Google
        await linkWithPopup(auth.currentUser, provider);
      } else {
        await signInWithPopup(auth, provider);
      }

      // If this is the first time, call bootstrap.
      // Name will fall back to Google displayName if the local "name" input is empty.
      await bootstrapUser();
      // Communicating with backend
      await api.post("/api/user/login"); 
      setJustLoggedIn(true);

      setMsg(auth.currentUser?.isAnonymous ? "Upgraded anonymous account → Google." : "Signed in with Google.");
    } catch (e) { setError(e); }
    finally { setBusy(false); }
  }

  async function loginAsGuest() {
    setMsg(""); setBusy(true);
    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
        setMsg("Signed in as guest (anonymous).");
      } else if (auth.currentUser.isAnonymous) {
        setMsg("Already signed in as guest.");
      } else {
        setMsg("Already signed in with a permanent account.");
      }
    } catch (e) { setError(e); }
    finally { setBusy(false); }
  }

  async function logout() {
    setMsg(""); setBusy(true);
    try {
      await signOut(auth);
      await api.post("/api/user/logout");
      setMsg("Signed out.");
    } catch (e) { setError(e); }
    finally { setBusy(false); }
  }

  async function hardDelete() {
    setMsg(""); setBusy(true);
    try {
      if (!auth.currentUser) throw new Error("No current user to delete.");
      if (auth.currentUser.isAnonymous) {
        await deleteUser(auth.currentUser);
      } else {
        if (!auth.currentUser.email) throw new Error("Email required to re-authenticate.");
        const cred = EmailAuthProvider.credential(auth.currentUser.email, pw);
        await reauthenticateWithCredential(auth.currentUser, cred);
        await deleteUser(auth.currentUser);
      }
      setMsg("Account deleted.");
    } catch (e) { setError(e); }
    finally { setBusy(false); }
  }

  return (
    <div className="card p-3 shadow-sm" style={{ maxWidth: 520 }}>
      <h5 className="mb-3">{mode === "register" ? "Register" : "Login"} (Email/Password)</h5>

      {/* Name + Role (show name when registering; role always shown so it applies to Google-first signups) */}
      {mode === "register" && (
        <div className="mb-2">
          <input
            className="form-control"
            placeholder="full name"
            type="text"
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={busy}
          />
        </div>
      )}

      <div className="mb-2">
        <label className="form-label d-block mb-1">Role {mode !== "register" && <small className="text-muted">(used if a new account is created)</small>}</label>
        <div className="d-flex gap-3">
          <div className="form-check">
            <input
              className="form-check-input"
              type="radio"
              id="role-student"
              name="role"
              value="Student"
              checked={role === "Student"}
              onChange={(e) => setRole(e.target.value as Role)}
              disabled={busy}
            />
            <label className="form-check-label" htmlFor="role-student">Student</label>
          </div>
          <div className="form-check">
            <input
              className="form-check-input"
              type="radio"
              id="role-teacher"
              name="role"
              value="Teacher"
              checked={role === "Teacher"}
              onChange={(e) => setRole(e.target.value as Role)}
              disabled={busy}
            />
            <label className="form-check-label" htmlFor="role-teacher">Teacher</label>
          </div>
        </div>
      </div>

      <div className="mb-2">
        <input
          className="form-control"
          placeholder="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={busy}
        />
      </div>

      <div className="mb-3">
        <input
          className="form-control"
          placeholder="password"
          type="password"
          autoComplete={mode === "register" ? "new-password" : "current-password"}
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          disabled={busy}
        />
      </div>

      <div className="d-flex gap-2 flex-wrap mb-3">
        {mode === "register" ? (
          <button className="btn btn-primary" onClick={register} disabled={busy}>
            Register
          </button>
        ) : (
          <button className="btn btn-primary" onClick={login} disabled={busy}>
            Login
          </button>
        )}

        <button
          className="btn btn-outline-secondary"
          onClick={() => setMode(mode === "register" ? "login" : "register")}
          disabled={busy}
        >
          Switch to {mode === "register" ? "Login" : "Register"}
        </button>

        <button className="btn btn-outline-warning" onClick={resetPw} disabled={busy}>
          Reset password
        </button>

        <button className="btn btn-outline-dark" onClick={logout} disabled={busy}>
          Sign out
        </button>

        <button className="btn btn-danger ms-auto" onClick={hardDelete} disabled={busy}>
          Delete account
        </button>
      </div>

      <div className="d-flex flex-column gap-2">
        <button
          className="btn btn-outline-danger"
          onClick={loginWithGoogle}
          disabled={busy || isEmu}
          title={isEmu ? "Disabled in emulator mode" : ""}
        >
          Continue with Google
        </button>

        <button className="btn btn-outline-secondary" onClick={loginAsGuest} disabled={busy}>
          Continue as Guest (Anonymous)
        </button>
      </div>

      <div className="d-flex flex-column gap-2 mt-2">
        {/* Return button */}
        <button
          className="btn btn-outline-secondary"
          onClick={returnToPrevious}
          disabled={busy}
          title={
            returnTarget
              ? `Go back to ${returnTarget}`
              : "Go back to the previous page"
          }
        >
          {justLoggedIn ? "Return to previous page" : "Back"}
        </button>
      </div>

      {msg && <div className="alert alert-info mt-3 mb-0">{msg}</div>}
    </div>
    
    
    
  );
}