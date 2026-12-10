import { ApiStatus } from "@/components/ApiStatus";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 p-6">
      <h1 className="text-4xl font-bold tracking-tight">Repwise</h1>
      <p className="text-lg text-gray-600 dark:text-gray-400">
        Log your lifts and health, and get a weekly coach report. Coming soon.
      </p>
      <ApiStatus />
    </main>
  );
}
