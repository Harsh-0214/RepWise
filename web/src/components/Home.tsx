"use client";

// The home page: the landing page for visitors, the dashboard for signed-in users.
import { useAuth } from "./AuthProvider";
import { Dashboard } from "./Dashboard";
import { Landing } from "./Landing";
import { Skeletons } from "./RequireAuth";

export function Home() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <main className="page">
        <Skeletons />
      </main>
    );
  }
  return user ? <Dashboard user={user} /> : <Landing />;
}
