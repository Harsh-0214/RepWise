"use client";

// Registers public/sw.js, which lets the app open offline. Only in production builds, so
// local development always shows fresh code.
import { useEffect } from "react";

export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch((error) => console.error(error));
    }
  }, []);
  return null;
}
