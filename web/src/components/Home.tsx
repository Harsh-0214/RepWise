"use client";

// The home page: a short pitch for visitors, a dashboard for signed-in users.
import Link from "next/link";
import { useAuth } from "./AuthProvider";
import { ApiStatus } from "./ApiStatus";

export function Home() {
  const { user, loading } = useAuth();

  if (loading) return <p className="muted">Loading…</p>;

  if (!user) {
    return (
      <>
        <h1>Repwise</h1>
        <p className="muted">
          Log your lifts and health, see your progress, and get a weekly coach report.
        </p>
        <Link href="/register" className="btn btn-primary btn-block">
          Get started
        </Link>
        <Link href="/login" className="btn btn-block">
          Log in
        </Link>
        <ApiStatus />
      </>
    );
  }

  return (
    <>
      <h1>Hi, {user.display_name}</h1>
      <Link href="/workout" className="btn btn-primary btn-block">
        Go to workout
      </Link>
      <Link href="/templates" className="btn btn-block">
        Workout templates
      </Link>
      <div className="card">
        <h2>Exercise library</h2>
        <p className="muted">Browse built-in lifts or add your own.</p>
        <Link href="/exercises" className="btn">
          Open exercises
        </Link>
      </div>
    </>
  );
}
