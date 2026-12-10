import type { Metadata } from "next";
import { ProfileSettings } from "./ProfileSettings";

export const metadata: Metadata = { title: "Profile · Repwise" };

export default function ProfilePage() {
  return (
    <main className="page page-narrow">
      <header>
        <p className="eyebrow">Account</p>
        <h1>Profile</h1>
      </header>
      <ProfileSettings />
    </main>
  );
}
