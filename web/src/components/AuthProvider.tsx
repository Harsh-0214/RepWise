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

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUserState] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api<User>("/me")
      .then(setUserState)
      .catch((error) => {
        if (!(error instanceof ApiError && error.status === 401)) console.error(error);
        setUserState(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const setUser = useCallback((next: User | null) => setUserState(next), []);

  return <AuthContext value={{ user, loading, setUser }}>{children}</AuthContext>;
}

export function useAuth(): AuthState {
  const state = useContext(AuthContext);
  if (!state) throw new Error("useAuth must be used inside <AuthProvider>");
  return state;
}
