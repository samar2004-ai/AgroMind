/* JURY-OVERVIEW
File: C:\Users\samar\OneDrive\Desktop\AgroMind\Front\src\hooks\useNotifications.js
Role: Voir docs/JURY_CODE_WALKTHROUGH.md pour le detail des fonctions et du flux metier.
*/

import { useState, useRef, useCallback } from "react";

// JURY-FUNC: Orchestre la logique metier pour: use notifications.
export function useNotifications() {
  const [permission, setPermission] = useState(
    typeof Notification !== "undefined" ? Notification.permission : "default"
  );
  const [toasts, setToasts] = useState([]);
  const toastIdRef = useRef(1);
  const lastNotifRef = useRef(0);
  const lastByMessageRef = useRef(new Map());

  const requestPermission = useCallback(() => {
    if (!("Notification" in window)) return;
    Notification.requestPermission().then((p) => setPermission(p));
  }, []);

  const notify = useCallback(
    (alert) => {
      const now = Date.now();
      const msg = alert?.msg || "Alerte";
      const type = alert?.type || "info";
      const messageKey = `${type}|${msg}`;
      const lastSame = lastByMessageRef.current.get(messageKey) || 0;

      // Message-level dedup: ignore repeats of same alert in short timeframe.
      if (now - lastSame < 90000) {
        return;
      }

      // Global anti-spam: max one browser notification every 20 seconds.
      if (now - lastNotifRef.current > 20000) {
        lastNotifRef.current = now;

        if (permission === "granted") {
          new Notification(`AgroMind - ${type === "danger" ? "Alerte Critique" : "Attention"}`, {
            body: msg,
            icon: "/favicon.ico",
          });
        }
      }

      lastByMessageRef.current.set(messageKey, now);

      const id = toastIdRef.current++;
      setToasts((previous) => [...previous, { id, type, msg }].slice(-3));
      setTimeout(() => setToasts((previous) => previous.filter((toast) => toast.id !== id)), 4500);
    },
    [permission]
  );

  return { permission, toasts, requestPermission, notify };
}


