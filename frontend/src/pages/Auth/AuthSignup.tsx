// pages/Auth/AuthSignup.tsx
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  getAuth,
  isSignInWithEmailLink,
  signInWithEmailLink,
  updateProfile,
  EmailAuthProvider,
  linkWithCredential,
} from "firebase/auth";
import { useAuth } from "../../auth/AuthProvider"; 
import api from "../../lib/http"; 

export default function AuthSignup() {
  const auth = getAuth();
  const navigate = useNavigate();
  const { setAuthBusy, setServerSessionReady } = useAuth();

  useEffect(() => {
    (async () => {
      if (!isSignInWithEmailLink(auth, window.location.href)) return;

      setAuthBusy(true);
      try {
        const savedEmail =
          localStorage.getItem("emailForSignIn") ?? prompt("Enter your email:");
        if (!savedEmail) return;

        // 1) Finish sign-in while preserving UID if currently anonymous
        let user;
        if (auth.currentUser && auth.currentUser.isAnonymous) {
          const emailCred = EmailAuthProvider.credentialWithLink(
            savedEmail,
            window.location.href
          );
          const res = await linkWithCredential(auth.currentUser, emailCred);
          user = res.user;
        } else {
          const res = await signInWithEmailLink(auth, savedEmail, window.location.href);
          user = res.user;
        }

        // 2) Apply optional name / avatar from localStorage
        const name = localStorage.getItem("displayName") || "";
        const avatar = localStorage.getItem("avatarUrl") || "";
        if (name || avatar) {
          await updateProfile(user, {
            displayName: name || undefined,
            photoURL: avatar || undefined,
          });
        }

        // 3) Fresh ID token before talking to backend
        await user.getIdToken(true);

        // 4) Upsert on backend 
        try {
          await api.post(`/api/user/signup/${user.uid}`, {
            name: user.displayName ?? "",
            email: user.email ?? savedEmail,
            avatarUrl: user.photoURL ?? "",
          });
        } catch (e: any) {
          const status = e?.response?.status;
          if (!status || status !== 409) throw e; // ignore "already exists"
        }

        // 5) Start server session
        await api.post("/api/user/login");
        setServerSessionReady(true);

        // 6) Cleanup & next step
        localStorage.removeItem("emailForSignIn");
        localStorage.removeItem("displayName");
        localStorage.removeItem("avatarUrl");

        //  Password setup next:
        navigate("/auth/password", { replace: true });
        // To go home: navigate("/", { replace: true });
      } catch (err) {
        console.error("[AuthSignup] failed:", err);
        
      } finally {
        setAuthBusy(false);
      }
    })();
  }, [auth, navigate, setAuthBusy, setServerSessionReady]);

  return <div className="p-10 text-center text-sky-200">Completing signup...</div>;
}
