import { initializeApp, getApps, getApp, type FirebaseApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, connectAuthEmulator } from "firebase/auth";
import { getFirestore, connectFirestoreEmulator } from "firebase/firestore";
import { getStorage, connectStorageEmulator } from "firebase/storage";
import { getAnalytics, isSupported, type Analytics } from "firebase/analytics";

function requireEnv(name: keyof ImportMetaEnv, label = String(name)) {
  const v = (import.meta.env as any)[name];
  if (!v) {
    console.error(`[firebase] Missing ${label}. Put it in frontend/.env.local and restart Vite.`);
  }
  return v;
}

const firebaseConfig = {
  apiKey: requireEnv("VITE_FIREBASE_API_KEY", "VITE_FIREBASE_API_KEY"),
  authDomain: requireEnv("VITE_FIREBASE_AUTH_DOMAIN", "VITE_FIREBASE_AUTH_DOMAIN"),
  projectId: requireEnv("VITE_FIREBASE_PROJECT_ID", "VITE_FIREBASE_PROJECT_ID"),
  storageBucket: requireEnv("VITE_FIREBASE_STORAGE_BUCKET", "VITE_FIREBASE_STORAGE_BUCKET"),
  messagingSenderId: requireEnv("VITE_FIREBASE_MESSAGING_SENDER_ID", "VITE_FIREBASE_MESSAGING_SENDER_ID"),
  appId: requireEnv("VITE_FIREBASE_APP_ID", "VITE_FIREBASE_APP_ID"),
  measurementId: requireEnv("VITE_FIREBASE_MEASUREMENT_ID", "VITE_FIREBASE_MEASUREMENT_ID"),
};

// Singleton App
export const app: FirebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);

// Core Services
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);

// Google provider
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

// Emulators
if (import.meta.env.DEV && requireEnv("VITE_USE_EMULATORS", "VITE_USE_EMULATORS") === "1") {
  try {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
    connectStorageEmulator(storage, "127.0.0.1", 9199);
    // console.info("[firebase] Emulators connected");
  } catch (e) {
    console.warn("[firebase] Emulator connection failed:", e);
  }
}

// Analytics for Production
export let analytics: Analytics | undefined;
if (import.meta.env.PROD && typeof window !== "undefined" && firebaseConfig.measurementId) {
  isSupported().then((ok) => {
    if (ok) analytics = getAnalytics(app);
  });
}
