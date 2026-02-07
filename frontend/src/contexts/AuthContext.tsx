import { createContext, useContext, useEffect, useState } from "react";
import { auth } from "../lib/firebase";
import { onAuthStateChanged, type User } from "firebase/auth";

type AuthState = { user: User | null; loading: boolean; getToken: () => Promise<string | null>;};
type AuthCtx = { user: User | null; loading: boolean, getToken: () => Promise<string | null>; };
const AuthCtx = createContext<AuthState>({
  user: null,
  loading: true,
  getToken: async () => null
});
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);


  const getToken = async () => {
    if (!user) return null;
      return await user.getIdToken(true); 
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  return <AuthCtx.Provider value={{ user, loading, getToken }}>{children}</AuthCtx.Provider>;
}
