import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import api from "../../lib/http";
import { useAuth } from "../../auth/AuthProvider";

const EXCLUDE_PREFIXES = ["/lobby", "/game"];

export default function PresencePing() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const sentOnlineRef = useRef(false);

  const isExcluded = EXCLUDE_PREFIXES.some((p) => pathname.startsWith(p));

  useEffect(() => {
    if (!user) return;

    // Only ping 'online' on allowed routes
    if (!isExcluded) {
      void api.post("/api/user/online").catch(() => {});
      sentOnlineRef.current = true;
    } else {
      sentOnlineRef.current = false;
    }
  }, [user, pathname, isExcluded]);

  useEffect(() => {
    if (!user) return;

    const sendOffline = () => {
      try {
        if (navigator.sendBeacon) {
          const blob = new Blob([], { type: "application/json" });
          navigator.sendBeacon("/api/user/offline", blob);
        } else {
          void api.post("/api/user/offline");
        }
      } catch {}
    };

    // Send offline if the tab/window closes
    window.addEventListener("beforeunload", sendOffline);
    return () => {
      window.removeEventListener("beforeunload", sendOffline);
      // Also send on component unmount (e.g., logout, full app unmount)
      if (sentOnlineRef.current) void api.post("/api/user/offline").catch(() => {});
    };
  }, [user]);

  return null;
}