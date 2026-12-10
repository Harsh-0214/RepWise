import type { Metadata } from "next";
import { ProfileSettings } from "./ProfileSettings";

export const metadata: Metadata = { title: "Profile · Repwise" };

export default function ProfilePage() {
  return (
    <main className="page">
      <h1>Profile</h1>
      <ProfileSettings />
    </main>
  );
}
