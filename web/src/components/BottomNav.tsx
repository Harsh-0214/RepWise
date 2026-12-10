"use client";

// The tab bar at the bottom of the screen, where a thumb can reach it on a phone.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "./AuthProvider";
import styles from "./BottomNav.module.css";

const TABS = [
  { href: "/", label: "Home" },
  { href: "/workout", label: "Workout" },
  { href: "/history", label: "History" },
  { href: "/exercises", label: "Exercises" },
  { href: "/profile", label: "Profile" },
];

export function BottomNav() {
  const { user } = useAuth();
  const pathname = usePathname();
  if (!user) return null;

  return (
    <nav className={styles.nav} aria-label="Main">
      {TABS.map((tab) => {
        // Progress is reached from History, so keep the History tab lit there too.
        const active =
          tab.href === "/"
            ? pathname === "/"
            : pathname.startsWith(tab.href) || (tab.href === "/history" && pathname === "/progress");
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`${styles.tab} ${active ? styles.active : ""}`}
            aria-current={active ? "page" : undefined}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
