// hooks/useStudentProfile.ts  USED IN STUDENT PROFILE
import { useEffect, useMemo, useState } from "react";
import { getAuth, onAuthStateChanged,  } from "firebase/auth";
import type { User } from "firebase/auth";
import { AVATAR_PATHS } from "../modals/Profile/AvatarPickerModal";
import { useAuth } from "../../auth/AuthProvider";


function readLocalAvatar(): string | null {
  try {
    const saved = localStorage.getItem("avatarSpriteIdx");
    const n = saved ? Number(saved) : NaN;
    if (!Number.isFinite(n)) return null;
    const i = Math.max(0, Math.min(AVATAR_PATHS.length - 1, n));
    return AVATAR_PATHS[i] ?? null;
  } catch {
    return null;
  }
}

/** Watches localStorage/visibility/focus and returns the current local avatar URL (or null). */
function useLocalAvatar(storageKey = "avatarSpriteIdx") {
  const [localAvatar, setLocalAvatar] = useState<string | null>(() => readLocalAvatar());

  useEffect(() => {
    const refresh = () => setLocalAvatar(readLocalAvatar());

    const onVis = () => {
      if (document.visibilityState === "visible") refresh();
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === storageKey) refresh();
    };

    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("storage", onStorage);

    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("storage", onStorage);
    };
  }, [storageKey]);

  return localAvatar;
}

/** Subscribes to Firebase Auth user and returns name/photoURL derived from the user object. */
function useFirebaseProfile() {
  const [name, setName] = useState<string>("");
  const [photoURL, setPhotoURL] = useState<string | null>(null);

  useEffect(() => {
    const auth = getAuth();
    const unsub = onAuthStateChanged(auth, (user: User | null) => {
      const display = user?.displayName?.trim();
      const fallbackFromEmail = user?.email ? user.email.split("@")[0] : undefined;
      setName(display || fallbackFromEmail || "Student");
      setPhotoURL(user?.photoURL ?? null);
    });
    return () => unsub();
  }, []);

  return { name, photoURL };
}

/** Combines context, Firebase, and local avatar into a single profile model. */
export function useStudentProfile() {
  const { avatarUrl: ctxAvatar, safeName: ctxName } = useAuth();
  const { name: fbName, photoURL: fbPhotoURL } = useFirebaseProfile();
  const localAvatar = useLocalAvatar();

  const effectiveName = fbName || ctxName || "Student";
  const effectiveAvatar = useMemo<string | null>(
    () => fbPhotoURL || localAvatar || ctxAvatar || null,
    [fbPhotoURL, localAvatar, ctxAvatar]
  );
  const initial = (effectiveName?.[0] || "S").toUpperCase();

  return { name: effectiveName, avatarUrl: effectiveAvatar, initial };
}
