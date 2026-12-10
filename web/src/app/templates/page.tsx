import type { Metadata } from "next";
import { TemplateManager } from "./TemplateManager";

export const metadata: Metadata = { title: "Templates · Repwise" };

export default function TemplatesPage() {
  return (
    <main className="page">
      <h1>Templates</h1>
      <TemplateManager />
    </main>
  );
}
