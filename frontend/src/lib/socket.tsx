import { io, type Socket } from "socket.io-client";
import { onIdTokenChanged } from "firebase/auth";
import { auth } from "../lib/firebase";

const URL = import.meta.env.VITE_API_URL ?? "http://localhost:5000";

export const socket: Socket = io(URL, {
  autoConnect: false,
  transports: ["websocket", "polling"],
  path: "/ws",
  rememberUpgrade: true,

  // reconnection hygiene
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 800,
  reconnectionDelayMax: 7000,

  // initial connect timeout (ms)
  timeout: 8000,

  // avoid closing on fast reloads
  closeOnBeforeunload: false,
});

// auth payload
export async function refreshSocketAuth() {
  const user = auth.currentUser;
  const idToken = user ? await user.getIdToken(false) : undefined;
  socket.auth = idToken ? { idToken } : {};
}

let rehandshakeLock = false;
async function rehandshake() {
  if (rehandshakeLock) return;
  rehandshakeLock = true;
  try {
    await refreshSocketAuth();
    socket.disconnect();
    socket.connect();
  } finally {
    setTimeout(() => (rehandshakeLock = false), 1000);
  }
}

export async function connectSocket() {
  await refreshSocketAuth();
  socket.connect();
}

onIdTokenChanged(auth, async () => {
  if (socket.connected) await rehandshake();
  else await refreshSocketAuth();
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && !socket.connected) {
    connectSocket().catch(() => void 0);
  }
});
