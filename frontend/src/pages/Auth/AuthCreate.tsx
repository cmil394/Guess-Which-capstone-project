// pages/Auth/AuthCreate.tsx
import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { sendSignInLinkToEmail } from "firebase/auth";
import { auth } from "../../lib/firebase";
import AvatarPickerModal, { AVATAR_PATHS } from "../../components/modals/Profile/AvatarPickerModal";
import api from "../../lib/http";

export default function AuthCreate() {
  const navigate = useNavigate();


  // 영어 욕 필터(소문자 비교)
  const BAD_WORDS = [
    "fuck","shit","bitch","asshole","bastard","dick","cunt","slut",
    "whore","jerkoff","douche","prick","bollocks","bugger","arse",
  ];
  const containsBadWordLower = (s: string) =>
    BAD_WORDS.some(w => s.toLowerCase().includes(w));

  const goBack = () => {
    if (window.history.length > 1) navigate(-1);
    else navigate("/");
  };

  // 폼 상태
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [formErr, setFormErr] = useState("");

  // 아바타
  const initialAvatarUrl = useMemo(() => {
    const stored = localStorage.getItem("avatarUrl");
    if (stored && AVATAR_PATHS.includes(stored)) return stored;
    return AVATAR_PATHS[0];
  }, []);
  const [isAvatarModalOpen, setIsAvatarModalOpen] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string>(initialAvatarUrl);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormErr("");

    if (!displayName.trim()) return setFormErr("Please enter a display name.");
    if (!email.trim()) return setFormErr("Please enter an email address.");

    try {
      setLoading(true);
      const actionCodeSettings = {
        url: `${window.location.origin}/auth/finish`,
        handleCodeInApp: true,
      };

      await sendSignInLinkToEmail(auth, email, actionCodeSettings);

      // 다음 단계에서 쓰려고 로컬에 보관
      localStorage.setItem("emailForSignIn", email);
      localStorage.setItem("displayName", displayName);
      localStorage.setItem("avatarUrl", avatarUrl);

      navigate("/auth/emailsent", { replace: true }); // 없으면 생략해도 됨
      alert("We sent you a sign-up link. Please check your email.");
    } catch (e: any) {
      setFormErr(e?.message ?? "Failed to send link.");
    } finally {
      setLoading(false);
    }
  }

  const primaryBtn =
    "h-12 w-48 border-0 rounded-2xl bg-sky-300 text-slate-900 font-semibold shadow hover:opacity-80 active:opacity-90 transition flex items-center justify-center gap-2";
  const secondaryBtn =
    "h-10 px-4 rounded-2xl bg-white/70 text-slate-900 font-semibold border border-white/30 hover:bg-white/30 transition";

  return (
    <main className="pt-4 flex flex-col items-center text-center">
      <form onSubmit={handleSubmit} className="w-full max-w-5xl">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
          {/* Avatar column */}
          <div className="flex flex-col items-center">
            <p className="text-lg font-semibold text-sky-200 mb-4">Choose your avatar!</p>
            <div className="w-32 h-32 rounded-full border-4 border-sky-400/50 bg-slate-800/60 shadow-inner flex items-center justify-center mb-4">
              <button
                type="button"
                className="btn-reset bg-transparent"
                onClick={() => setIsAvatarModalOpen(true)}
              >
                {/* eslint-disable-next-line jsx-a11y/alt-text */}
                <img src={avatarUrl} className="w-full h-full object-cover rounded-full" />
              </button>
            </div>
            <button type="button" className={secondaryBtn} onClick={() => setIsAvatarModalOpen(true)}>
              Choose Avatar
            </button>

            <div className="pt-8">
              <button type="submit" className={primaryBtn} disabled={loading}>
                {loading ? "Sending..." : "Send Sign-up Link"}
              </button>
            </div>
          </div>

          {/* Form column */}
          <div className="space-y-5">
            <div>
              <label className="block text-sm text-sky-200 mb-1">Display Name</label>
              <input
                className="w-full rounded-xl bg-slate-900/50 border border-slate-600 px-4 py-2 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-400/60"
                type="text"
                placeholder="Enter your name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="block text-sm text-sky-200 mb-1">Email Address</label>
              <input
                className="w-full rounded-xl bg-slate-900/50 border border-slate-600 px-4 py-2 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-400/60"
                type="email"
                placeholder="Enter your email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            {formErr && <p className="text-sm text-rose-300 pt-2">{formErr}</p>}
          </div>
        </div>
      </form>

      <AvatarPickerModal
        open={isAvatarModalOpen}
        selectedUrl={avatarUrl}
        onConfirm={(url) => {
          setAvatarUrl(url);
          localStorage.setItem("avatarUrl", url);
          setIsAvatarModalOpen(false);
        }}
        onClose={() => setIsAvatarModalOpen(false)}
      />
    </main>
  );
}
