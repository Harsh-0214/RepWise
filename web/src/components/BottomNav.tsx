"use client";

// The tab bar at the bottom of the screen, where a thumb can reach it on a phone.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "./AuthProvider";
import { DumbbellIcon, HistoryIcon, HomeIcon, ListIcon, UserIcon } from "./icons";
import styles from "./BottomNav.module.css";

const TABS = [
  { href: "/", label: "Home", Icon: HomeIcon, also: [] as string[] },
  { href: "/workout", label: "Workout", Icon: DumbbellIcon, also: ["/templates"] },
  { href: "/history", label: "History", Icon: HistoryIcon, also: ["/progress"] },
  { href: "/exercises", label: "Exercises", Icon: ListIcon, also: [] },
  { href: "/profile", label: "Profile", Icon: UserIcon, also: ["/privacy"] },
];

export function BottomNav() {
  const { user } = useAuth();
  const pathname = usePathname();
  if (!user) return null;

  return (
    <nav className={styles.nav} aria-label="Main">
      {TABS.map(({ href, label, Icon, also }) => {
        const active =
          href === "/"
            ? pathname === "/"
            : [href, ...also].some((p) => pathname === p || pathname.startsWith(`${p}/`));
        return (
          <Link
            key={href}
            href={href}
            className={`${styles.tab} ${active ? styles.active : ""}`}
            aria-current={active ? "page" : undefined}
          >
            <span className={styles.icon}>
              <Icon size={22} />
            </span>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
