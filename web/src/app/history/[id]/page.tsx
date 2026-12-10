import type { Metadata } from "next";
import { Suspense } from "react";
import { WorkoutDetail } from "./WorkoutDetail";

export const metadata: Metadata = { title: "Workout · Repwise" };

// The id comes from the URL, so it's only known at request time. Reading it inside a
// Suspense boundary lets Next.js send the rest of the page shell straight away.
async function DetailForId({ params }: { params: PageProps<"/history/[id]">["params"] }) {
  const { id } = await params;
  return <WorkoutDetail id={Number(id)} />;
}

export default function WorkoutDetailPage({ params }: PageProps<"/history/[id]">) {
  return (
    <main className="page page-narrow">
      <Suspense fallback={<div className="skeleton" />}>
        <DetailForId params={params} />
      </Suspense>
    </main>
  );
}
