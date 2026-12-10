import type { Metadata } from "next";
import { CoachView } from "./CoachView";

export const metadata: Metadata = { title: "Coach · RepWise" };

export default function CoachPage() {
  return (
    <main className="page page-wide">
      <header>
        <p className="eyebrow">Your coach</p>
        <h1>Coach</h1>
      </header>
      <CoachView />
    </main>
  );
}
