// src/Signin.tsx
import { Link, useNavigate } from "react-router-dom";
import { useState } from "react";
import { useAuth } from "../../auth/AuthProvider";
import { auth, googleProvider } from "../../lib/firebase";
import {
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInAnonymously,
  updateProfile,
} from "firebase/auth";
import api from "../../lib/http";
import ResetPasswordModal from "../../components/modals/Profile/ResetPassword";

const google = <svg xmlns="http://www.w3.org/2000/svg" x="0px" y="0px" width="20" height="100" viewBox="0 0 48 48">
<path fill="#FFC107" d="M43.611,20.083H42V20H24v8h11.303c-1.649,4.657-6.08,8-11.303,8c-6.627,0-12-5.373-12-12c0-6.627,5.373-12,12-12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C12.955,4,4,12.955,4,24c0,11.045,8.955,20,20,20c11.045,0,20-8.955,20-20C44,22.659,43.862,21.35,43.611,20.083z"></path><path fill="#FF3D00" d="M6.306,14.691l6.571,4.819C14.655,15.108,18.961,12,24,12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C16.318,4,9.656,8.337,6.306,14.691z"></path><path fill="#4CAF50" d="M24,44c5.166,0,9.86-1.977,13.409-5.192l-6.19-5.238C29.211,35.091,26.715,36,24,36c-5.202,0-9.619-3.317-11.283-7.946l-6.522,5.025C9.505,39.556,16.227,44,24,44z"></path><path fill="#1976D2" d="M43.611,20.083H42V20H24v8h11.303c-0.792,2.237-2.231,4.166-4.087,5.571c0.001-0.001,0.002-0.001,0.003-0.002l6.19,5.238C36.971,39.205,44,34,44,24C44,22.659,43.862,21.35,43.611,20.083z"></path>
</svg>

import { inputUI } from "../../components/advanced/AdvancedUI";

// Helper for guest name generation
function randomGuestName() {
  const colours = [
    "Red",
    "Blue",
    "Green",
    "Yellow",
    "Purple",
    "Orange",
    "Pink",
    "Gray",
    "White",
    "Black",
  ];
  const animals = [
    "Fox",
    "Bear",
    "Wolf",
    "Cat",
    "Dog",
    "Lion",
    "Tiger",
    "Eagle",
    "Shark",
    "Otter",
  ];
  const colour = colours[Math.floor(Math.random() * colours.length)];
  const animal = animals[Math.floor(Math.random() * animals.length)];
  const number = Math.floor(100 + Math.random() * 900);
  return `${colour}${animal}${number}`;
}

async function logToken(user: any) {
  try {
    const token = await user.getIdToken();
    console.log("Firebase ID token:", token);
    
    // Decode and display the payload to see claims
    const payload = JSON.parse(atob(token.split('.')[1]));
    console.log("Token payload (decoded):", payload);
    console.log("Role claim:", payload.role || "NO ROLE SET");
    console.log("User ID:", payload.user_id);
    console.log("Email:", payload.email || "N/A");
  } catch (e) {
    console.error("Failed to get/decode ID token:", e);
  }
}

// Add after the logToken function
async function refreshToken(user: any) {
  try {
    const token = await user.getIdToken(true);
    console.log("Refreshed token with claims:", token);
    return token;
  } catch (e) {
    console.error("Failed to refresh token:", e);
  }
}

export default function AuthSignIn() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  const [openReset, setOpenReset] = useState(false);

  const goBack = () => {
    if (window.history.length > 1) navigate(-1);
    else navigate("/");
  };
  const { setAuthBusy, setServerSessionReady } = useAuth();
  // ✅ 로그인 직후 photoURL이 없으면 로컬 저장 아바타로 채워주는 헬퍼
  async function ensureUserPhotoURLFromLocal() {
    const u = auth.currentUser;
    if (!u || u.photoURL) return;

    const saved = localStorage.getItem("avatarSpriteIdx");
    if (!saved) return;

    const idx = Math.max(0, Math.min(14, Number(saved)));
    const paths = [
      "/Images/Avatar/icon_1_1.png",
      "/Images/Avatar/icon_1_2.png",
      "/Images/Avatar/icon_1_3.png",
      "/Images/Avatar/icon_1_4.png",
      "/Images/Avatar/icon_1_5.png",
      "/Images/Avatar/icon_2_1.png",
      "/Images/Avatar/icon_2_2.png",
      "/Images/Avatar/icon_2_3.png",
      "/Images/Avatar/icon_2_4.png",
      "/Images/Avatar/icon_2_5.png",
      "/Images/Avatar/icon_3_1.png",
      "/Images/Avatar/icon_3_2.png",
      "/Images/Avatar/icon_3_3.png",
      "/Images/Avatar/icon_3_4.png",
      "/Images/Avatar/icon_3_5.png",
    ];
    const url = paths[idx];
    await updateProfile(u, { photoURL: url });
    await u.reload();
    await u.getIdToken(true);
  }


  async function handleSubmit(e?: React.FormEvent) {
    e?.preventDefault();
    setErr("");
    if (!email.trim() || !pw) return setErr("Enter email and password.");

    try {
      setLoading(true);
      setAuthBusy(true);
      const { user } = await signInWithEmailAndPassword(auth, email, pw);
      await logToken(user);

      // Force-refresh token so interceptor sends a valid, fresh ID token
      await auth.currentUser?.getIdToken(true);
      await ensureUserPhotoURLFromLocal();

      // Call backend to log in user
      await api.post("/api/user/login");
      setServerSessionReady(true);

      navigate("/");
    } catch (e: any) {
      const map: Record<string, string> = {
        "auth/invalid-email": "Invalid email.",
        "auth/user-disabled": "This account is disabled.",
        "auth/user-not-found": "No user found with this email.",
        "auth/wrong-password": "Incorrect password.",
        "auth/too-many-requests": "Too many attempts. Try again later.",
      };
      setErr(map[e.code] || e.message || "Sign in failed.");
    } finally {
      setLoading(false);
      setAuthBusy(false);
    }
  }

  // ✅ Google 로그인 (팝업 → 안 되면 리다이렉트 대체)
  async function handleGoogle() {
    setErr("");
    try {
      setLoading(true);
      setAuthBusy(true);

      let cred;
      try {
        cred = await signInWithPopup(auth, googleProvider);
      } catch (popupError) {
        await signInWithRedirect(auth, googleProvider);
        const result = await getRedirectResult(auth);
        if (!result) return;
        cred = result;
      }

      const user = cred.user;
      await ensureUserPhotoURLFromLocal();

      await api.post(`/api/user/signup/${user.uid}`, {
        name: user.displayName ?? "GoogleUser",
      });

      await refreshToken(user);
      await logToken(user);

      await refreshToken(user);
      await logToken(user);

      // Ensure token is refreshed before calling login
      await auth.currentUser?.getIdToken(true);

      await api.post("/api/user/login");
      setServerSessionReady(true);

      navigate("/");
    } catch (e: any) {
      if (e.code === "auth/account-exists-with-different-credential") {
        setErr("This email already exists with a different sign-in method.");
      } else {
        setErr(e.message || "Google sign-in failed.");
      }
    } finally {
      setLoading(false);
      setAuthBusy(false);
    }
  }

  async function handleGuest() {
    setErr("");
    try {
      setLoading(true);
      setAuthBusy(true);

      const cred = await signInAnonymously(auth);
      const user = cred.user;
      const guestName = randomGuestName();

      if (!user.displayName) {
        await updateProfile(user, { displayName: guestName });
      }

      // Send UID in the URL for signup
      await api.post(`/api/user/signup/${user.uid}`, {
        name: user.displayName,
      });

      await refreshToken(user);
      await logToken(user);

      // Ensure token is refreshed before calling login
      await auth.currentUser?.getIdToken(true);

      await api.post("/api/user/login");
      setServerSessionReady(true);

      navigate("/");
    } catch (e: any) {
      const map: Record<string, string> = {
        "auth/operation-not-allowed":
          "Anonymous sign-in is disabled. Enable it in Firebase console.",
      };
      setErr(map[e.code] || e.message || "Guest sign-in failed.");
    } finally {
      setLoading(false);
      setAuthBusy(false);
    }
  }

  //---- UI ----
  const [showPw, setShowPw] = useState(false);
  const primaryBtn = "h-12 w-full border-0 rounded-2xl bg-sky-300 text-slate-900 font-semibold shadow hover:opacity-80 active:opacity-90 transition flex items-center justify-center gap-2"
  const secondaryBtn = "h-12 rounded-2xl bg-white/70 text-slate-900 font-semibold border border-white/30 hover:bg-white/30 transition"


  return (
    <>
    <form
      className="space-y-4"
      onSubmit={handleSubmit}
    >
      {/* Email */}
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-white/90">Email</span>
        <input
          type="email"
          placeholder="you@school.edu"
          className={inputUI}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          required
        />
      </label>

      {/* Password */}
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-white/90">Password</span>
        <div className="relative">
          <input
            type={showPw ? "text" : "password"}
            placeholder="••••••••"
            className={inputUI}
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            autoComplete="current-password"
            required
          />
          <button
            type="button"
            aria-label={showPw ? "Hide password" : "Show password"}
            onClick={() => setShowPw((v) => !v)}
            className="btn-reset text-sm absolute inset-y-0 right-2 my-2 rounded-2xl px-3 text-white/80 hover:text-white bg-white/30 hover:bg-white/10 transition "
          >
            {showPw ? "Hide" : "Show"}
          </button>
        </div>
        {err && (
              <p style={{ color: "salmon", marginTop: 8 }} aria-live="polite">
                {err}
              </p>
            )}
        <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              className="text-md text-slate-400 hover:text-slate-300 bg-transparent border-0"
              onClick={() => setOpenReset(true)}
            >
              Reset password
            </button>
        </div>
      </label>

        <button
        type="submit"
        className={primaryBtn}
        disabled={loading}
      >
        {loading ? "Signing in..." : "Sign in"}
      </button>



      {/* Or divider */}
      <div className="relative my-2 text-center">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-white/15" />
        </div>
        <span className="relative mx-auto inline-block bg-transparent px-2 text-xs text-white/70">
          or
        </span>
      </div>

          {/* Primary actions */}
      <div className="mt-2 grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          className={secondaryBtn + "transition flex items-center justify-center gap-2"}
          onClick={handleGoogle}
          disabled={loading}
        >
          {google}
          Continue with Google
          
        </button>
        <button
          type="button"
          className={secondaryBtn}
          onClick={handleGuest}
          disabled={loading}
        >
          Continue as guest
        </button>
      </div>

    </form>
    {/* Reset Password Modal */}
      <ResetPasswordModal
        isOpen={openReset}
        onClose={() => setOpenReset(false)}
        initialEmail={email}
        onSent={() => {
          // optional: toast or keep modal open to show success
          // setOpenReset(false); // uncomment if you want to auto-close after sending
        }}
      />
    </>
  );
}
