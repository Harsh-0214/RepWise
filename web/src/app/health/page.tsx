import type { Metadata } from "next";
import { HealthLog } from "./HealthLog";

export const metadata: Metadata = { title: "Health · RepWise" };

export default function HealthPage() {
  return (
    <main className="page page-wide">
      <header>
        <p className="eyebrow">Daily log</p>
        <h1>Health</h1>
      </header>
      <HealthLog />
    </main>
  );
}
