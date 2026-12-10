"use client";

// Settings, data export, log out and account deletion.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { RequireAuth } from "@/components/RequireAuth";
import { api, send, ApiError } from "@/lib/api";
import { clearOutbox } from "@/lib/outbox";
import type { User } from "@/lib/types";

export function ProfileSettings() {
  const { setUser } = useAuth();
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      const user = await send<User>("PATCH", "/me", {
        display_name: form.get("display_name"),
        units: form.get("units"),
        goal: form.get("goal"),
        timezone: form.get("timezone"),
      });
      setUser(user);
      setMessage("Saved");
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save");
    }
  }

  async function exportData() {
    const data = await api<unknown>("/me/export");
    // Turn the JSON into a file and click a temporary link to download it.
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "repwise-export.json";
    link.click();
    URL.revokeObjectURL(link.href);
  }

  async function logOut() {
    await send("POST", "/auth/logout");
    await clearOutbox().catch(() => {}); // don't leave unsynced sets for the next person
    setUser(null);
    router.replace("/login");
  }

  async function deleteAccount() {
    const password = window.prompt(
      "This permanently deletes your account and all your data. Enter your password to confirm.",
    );
    if (!password) return;
    try {
      await send("DELETE", "/me", { password });
      await clearOutbox().catch(() => {});
      setUser(null);
      router.replace("/register");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not delete");
    }
  }

  return (
    <RequireAuth>
      {(user) => (
        <>
          <form className="form card" onSubmit={save}>
            <p className="muted">{user.email}</p>
            <label className="field">
              Name
              <input
                className="input"
                name="display_name"
                defaultValue={user.display_name}
                required
                maxLength={50}
              />
            </label>
            <label className="field">
              Weight units
              <select className="select" name="units" defaultValue={user.units}>
                <option value="kg">Kilograms (kg)</option>
                <option value="lb">Pounds (lb)</option>
              </select>
            </label>
            <label className="field">
              Main goal
              <select className="select" name="goal" defaultValue={user.goal}>
                <option value="strength">Get stronger</option>
                <option value="muscle">Build muscle</option>
                <option value="fat_loss">Lose fat</option>
                <option value="general">General fitness</option>
              </select>
            </label>
            <label className="field">
              Time zone
              <input
                className="input"
                name="timezone"
                // Suggest the phone's own time zone if the user hasn't set one yet.
                defaultValue={
                  user.timezone === "UTC"
                    ? Intl.DateTimeFormat().resolvedOptions().timeZone
                    : user.timezone
                }
              />
            </label>
            {error && <p className="error">{error}</p>}
            {message && <p className="muted">{message}</p>}
            <button className="btn btn-primary">Save</button>
          </form>

          <div className="card form">
            <h2>Your data</h2>
            <p className="muted">
              Download everything Repwise stores about you, or delete it all.{" "}
              <Link href="/privacy">Privacy</Link>
            </p>
            <button className="btn" onClick={exportData}>
              Export my data
            </button>
            <button className="btn" onClick={logOut}>
              Log out
            </button>
            <button className="btn btn-danger" onClick={deleteAccount}>
              Delete my account
            </button>
          </div>
        </>
      )}
    </RequireAuth>
  );
}
