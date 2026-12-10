import { ApiStatus } from "@/components/ApiStatus";
import styles from "./page.module.css";

export default function Home() {
  return (
    <main className={styles.main}>
      <h1 className={styles.title}>Repwise</h1>
      <p className={styles.tagline}>
        Log your lifts and health, and get a weekly coach report. Coming soon.
      </p>
      <ApiStatus />
    </main>
  );
}
