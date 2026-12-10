"use client";

// The left-hand navigation on laptops and desktops (1024px and wider). Phones use the
// bottom tab bar instead; CSS decides which one shows, so both can render safely.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "./AuthProvider";
import {
  ChartIcon,
  DumbbellIcon,
  HeartIcon,
  HistoryIcon,
  HomeIcon,
  LayersIcon,
  ListIcon,
  PlusIcon,
  SparkIcon,
  UserIcon,
} from "./icons";
import { Logo } from "./Logo";
import styles from "./Sidebar.module.css";

const GROUPS = [
  {
    label: "Train",
    links: [
      { href: "/", label: "Home", Icon: HomeIcon },
      { href: "/workout", label: "Workout", Icon: DumbbellIcon },
      { href: "/templates", label: "Templates", Icon: LayersIcon },
      { href: "/exercises", label: "Exercises", Icon: ListIcon },
    ],
  },
  {
    label: "Track",
    links: [
      { href: "/history", label: "History", Icon: HistoryIcon },
      { href: "/progress", label: "Progress", Icon: ChartIcon },
      { href: "/health", label: "Health", Icon: HeartIcon },
      { href: "/coach", label: "Coach", Icon: SparkIcon },
    ],
  },
];

export function Sidebar() {
  const { user } = useAuth();
  const pathname = usePathname();
  if (!user) return null;

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    // "app-sidebar" is a global hook: globals.css makes room for the sidebar when it exists.
    <aside className={`app-sidebar ${styles.sidebar}`}>
      <Link href="/" className={styles.brand} aria-label="RepWise home">
        <Logo size={30} />
      </Link>

      <Link href="/workout" className={`btn btn-primary ${styles.start}`}>
        <PlusIcon size={20} /> Start workout
      </Link>

      <nav aria-label="Main" className={styles.nav}>
        {GROUPS.map((group) => (
          <div key={group.label} className={styles.group}>
            <p className={styles.groupLabel}>{group.label}</p>
            {group.links.map(({ href, label, Icon }) => (
              <Link
                key={href}
                href={href}
                className={`${styles.link} ${isActive(href) ? styles.active : ""}`}
                aria-current={isActive(href) ? "page" : undefined}
              >
                <Icon size={20} />
                {label}
              </Link>
            ))}
          </div>
        ))}
      </nav>

      <Link
        href="/profile"
        className={`${styles.me} ${isActive("/profile") ? styles.active : ""}`}
        aria-current={isActive("/profile") ? "page" : undefined}
      >
        <span className={styles.avatar} aria-hidden>
          {user.display_name.charAt(0).toUpperCase()}
        </span>
        <span className={styles.meText}>
          <strong>{user.display_name}</strong>
          <span>Profile and settings</span>
        </span>
        <UserIcon size={18} />
      </Link>
    </aside>
  );
}
