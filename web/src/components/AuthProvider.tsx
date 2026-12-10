"use client";

// Keeps track of who is signed in, for every page. On first load it asks the API "who am I?"
// (GET /me). The answer comes from the httpOnly cookie, which JavaScript itself can't read.
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import type { User } from "@/lib/types";

type AuthState = {
  user: User | null;
  loading: boolean;
  setUser: (user: User | null) => void;
};

const AuthContext = createContext<AuthState | null>(null);

// The last signed-in user, kept on this device so the app still opens in a gym with no
// signal. It's only a hint for the screen: the API still checks the cookie on every request.
const CACHE_KEY = "repwise:user";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUserState] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api<User>("/me")
      .then((me) => {
        localStorage.setItem(CACHE_KEY, JSON.stringify(me));
        setUserState(me);
      })
      .catch((error) => {
        if (error instanceof ApiError && error.status === 0) {
          // Offline: carry on as the last user seen on this device, if any.
          const cached = localStorage.getItem(CACHE_KEY);
          setUserState(cached ? (JSON.parse(cached) as User) : null);
          return;
        }
        if (!(error instanceof ApiError && error.status === 401)) console.error(error);
        localStorage.removeItem(CACHE_KEY);
        setUserState(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const setUser = useCallback((next: User | null) => {
    if (next) {
      localStorage.setItem(CACHE_KEY, JSON.stringify(next));
    } else {
      // Signed out: forget everything this app kept on the device (all keys start "repwise:").
      Object.keys(localStorage)
        .filter((key) => key.startsWith("repwise:"))
        .forEach((key) => localStorage.removeItem(key));
    }
    setUserState(next);
  }, []);

  return <AuthContext value={{ user, loading, setUser }}>{children}</AuthContext>;
}

export function useAuth(): AuthState {
  const state = useContext(AuthContext);
  if (!state) throw new Error("useAuth must be used inside <AuthProvider>");
  return state;
}
