import { createContext, useContext, useEffect, useState } from "react";
import { onIdTokenChanged, type User } from "firebase/auth";
import { auth } from "../lib/firebase";

type AuthCtx = {
  user: User | null;
  loading: boolean;
  getToken: () => Promise<string | null>;

  authBusy: boolean;
  setAuthBusy: (v: boolean) => void;

  serverSessionReady: boolean;
  setServerSessionReady: (v: boolean) => void;

  avatarUrl: string | null;
  safeName: string | null;
};


const Ctx = createContext<AuthCtx>({
  user: null,
  loading: true,
  getToken: async () => null,

  authBusy: false,
  setAuthBusy: () => {},
  serverSessionReady: false,
  setServerSessionReady: () => {},
  avatarUrl: null,
  safeName: null,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const [authBusy, setAuthBusy] = useState(false);
  const [serverSessionReady, setServerSessionReady] = useState(false);

  const getLocalAvatar = () => {
    const saved = localStorage.getItem("avatarSpriteIdx");
    const idx = Number(saved);
    if (!Number.isFinite(idx)) return null;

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
    const clamped = Math.max(0, Math.min(paths.length - 1, idx));
    return paths[clamped] ?? null;
  };

  const avatarUrl = user?.photoURL ?? getLocalAvatar();
  const safeName = user?.displayName ?? user?.email ?? null;

  const getToken = async () => {
    if (!user) return null;
    return await user.getIdToken(true);
  };

  useEffect(() => {
    return onIdTokenChanged(auth, (u) => {
      setUser(u);
      setServerSessionReady(false);
      setLoading(false);
    });
  }, []);

  return (
    <Ctx.Provider value={{ user, loading, getToken, authBusy, setAuthBusy, serverSessionReady, setServerSessionReady, avatarUrl, safeName,}}>
      {children}
    </Ctx.Provider>
  );
}

export const useAuth = () => useContext(Ctx);