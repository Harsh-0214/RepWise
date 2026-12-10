"use client";

// Wrap a page in <RequireAuth> to send signed-out visitors to the login page.
// This is only for a nice experience: the real protection is the API, which answers 401
// to any request without a valid session.
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "./AuthProvider";
import type { User } from "@/lib/types";

export function RequireAuth({ children }: { children: (user: User) => React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  if (!user) return <Skeletons />;
  return <>{children(user)}</>;
}

/** Placeholder blocks shown while data loads. */
export function Skeletons({ count = 3 }: { count?: number }) {
  return (
    <div className="stack" aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="skeleton" />
      ))}
    </div>
  );
}
