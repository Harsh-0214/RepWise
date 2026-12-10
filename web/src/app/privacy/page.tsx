import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Privacy · Repwise" };

// Plain-language privacy page. Health data is sensitive, so say clearly what we keep and why.
export default function PrivacyPage() {
  return (
    <main className="page">
      <h1>Privacy</h1>
      <p>Repwise is a personal project. Here is exactly what it does with your data.</p>
      <h2>What we store</h2>
      <ul>
        <li>Your email, name, and a scrambled (hashed) version of your password.</li>
        <li>The workouts, sets and health numbers you log, like bodyweight and sleep.</li>
        <li>Coach reports created from your logs.</li>
      </ul>
      <h2>What we do with it</h2>
      <ul>
        <li>Show it back to you. Nobody else can see your data.</li>
        <li>
          When you ask for a coach report, a short summary of your recent training is sent to
          Anthropic&apos;s AI service to write the report. Your email and name are not sent.
        </li>
        <li>We never sell your data or show ads.</li>
      </ul>
      <h2>Your controls</h2>
      <ul>
        <li>Download all your data as a file at any time from your Profile.</li>
        <li>Delete your account from your Profile. This removes all your data for good.</li>
      </ul>
      <h2>Not medical advice</h2>
      <p>
        Repwise and its coach give general fitness information only. If you have pain, an
        injury or a health condition, talk to a doctor or physiotherapist.
      </p>
      <p>
        <Link href="/">Back to Repwise</Link>
      </p>
    </main>
  );
}
