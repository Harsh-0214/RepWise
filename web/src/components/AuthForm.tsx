"use client";

// The sign-up and log-in forms share this component; "mode" picks which one.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { send, ApiError } from "@/lib/api";
import type { User } from "@/lib/types";
import { useAuth } from "./AuthProvider";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const { setUser } = useAuth();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const user = await send<User>("POST", `/auth/${mode}`, {
        email: form.get("email"),
        password: form.get("password"),
        ...(mode === "register" ? { display_name: form.get("display_name") } : {}),
      });
      setUser(user);
      router.push("/");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  const isRegister = mode === "register";
  return (
    <main className="page">
      <h1>{isRegister ? "Create your account" : "Welcome back"}</h1>
      <form className="form card" onSubmit={onSubmit}>
        {isRegister && (
          <label className="field">
            Name
            <input className="input" name="display_name" required maxLength={50} autoComplete="name" />
          </label>
        )}
        <label className="field">
          Email
          <input className="input" name="email" type="email" required autoComplete="email" />
        </label>
        <label className="field">
          Password
          <input
            className="input"
            name="password"
            type="password"
            required
            minLength={isRegister ? 8 : undefined}
            maxLength={128}
            autoComplete={isRegister ? "new-password" : "current-password"}
          />
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn-primary btn-block" disabled={busy}>
          {busy ? "Please wait…" : isRegister ? "Sign up" : "Log in"}
        </button>
      </form>
      <p className="muted">
        {isRegister ? (
          <>
            Already have an account? <Link href="/login">Log in</Link>
          </>
        ) : (
          <>
            New here? <Link href="/register">Create an account</Link>
          </>
        )}
      </p>
      <p className="muted">
        <Link href="/privacy">How we handle your data</Link>
      </p>
    </main>
  );
}
