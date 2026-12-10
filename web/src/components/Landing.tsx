// The landing page for signed-out visitors: what RepWise is, what it looks like and how to
// start. Everything here is true of the app today; no made-up user counts or reviews.
import Image from "next/image";
import Link from "next/link";
import { ApiStatus } from "./ApiStatus";
import {
  ArrowIcon,
  ChartIcon,
  CloudOffIcon,
  DumbbellIcon,
  GithubIcon,
  HeartIcon,
  ShieldIcon,
  SparkIcon,
  TimerIcon,
} from "./icons";
import { Barbell, Plate } from "./Illustrations";
import { Logo } from "./Logo";
import styles from "./Landing.module.css";

const LIFTS = [
  "Back squat",
  "Bench press",
  "Deadlift",
  "Overhead press",
  "Barbell row",
  "Pull-up",
  "Hip thrust",
  "Lunge",
];

export function Landing() {
  return (
    <div className={styles.landing}>
      <header className={styles.nav}>
        <Link href="/" aria-label="RepWise home" className={styles.navBrand}>
          <Logo size={32} />
        </Link>
        <nav className={styles.navLinks} aria-label="Sections">
          <a href="#features">Features</a>
          <a href="#how">How it works</a>
          <Link href="/privacy">Privacy</Link>
        </nav>
        <div className={styles.navActions}>
          <Link href="/login" className={styles.navLogin}>
            Log in
          </Link>
          <Link href="/register" className="btn btn-primary">
            Sign up
          </Link>
        </div>
      </header>

      <main>
        {/* ---------- Hero ---------- */}
        <section className={styles.hero}>
          <div className={styles.heroGlow} aria-hidden />
          <Plate className={styles.heroPlate} />
          <div className={styles.heroCopy}>
            <p className={styles.badge}>
              <span className={styles.badgeDot} /> Free · Installs on your phone · Works offline
            </p>
            <h1 className={styles.heroTitle}>
              Lift.
              <br />
              Log.
              <br />
              <span>Progress.</span>
            </h1>
            <p className={styles.heroText}>
              The gym log that keeps up with you. Log a set in one tap, rest on a timer, and watch
              every record and trend add up, with a weekly coach that does the math.
            </p>
            <div className={styles.heroActions}>
              <Link href="/register" className={`btn btn-primary btn-lg ${styles.heroCta}`}>
                Start logging free <ArrowIcon size={20} />
              </Link>
              <Link href="/login" className="btn btn-lg btn-ghost">
                I have an account
              </Link>
            </div>
            <ApiStatus />
          </div>

          <div className={styles.phones}>
            <figure className={`${styles.phone} ${styles.phoneBack}`}>
              <Image
                src="/landing/workout.jpg"
                alt="The workout screen: sets of a push day being logged, with the rest timer running"
                width={390}
                height={664}
                priority
              />
            </figure>
            <figure className={`${styles.phone} ${styles.phoneFront}`}>
              <Image
                src="/landing/home.jpg"
                alt="The home screen: the next workout, a streak and recent records"
                width={390}
                height={664}
                priority
              />
            </figure>
            <p className={`${styles.float} ${styles.floatPr}`} aria-hidden>
              <span>PR</span> Back squat 100 kg × 6
            </p>
            <p className={`${styles.float} ${styles.floatTimer}`} aria-hidden>
              <TimerIcon size={18} /> Rest 1:30
            </p>
          </div>
        </section>

        {/* ---------- Ticker ---------- */}
        <div className={styles.ticker} aria-hidden>
          <div className={styles.tickerTrack}>
            {[...LIFTS, ...LIFTS].map((lift, i) => (
              <span key={i}>
                {lift}
                <i>✱</i>
              </span>
            ))}
          </div>
        </div>

        {/* ---------- Features ---------- */}
        <section id="features" className={styles.section}>
          <p className="eyebrow">What&apos;s inside</p>
          <h2 className={styles.sectionTitle}>
            Built for the floor,
            <br />
            not the spreadsheet.
          </h2>

          <div className={styles.bento}>
            <article className={`${styles.feature} ${styles.featureWide}`}>
              <div className={styles.featureText}>
                <DumbbellIcon />
                <h3>One tap per set</h3>
                <p>
                  Weight and reps carry over from your last set, so most sets are a single tap. Big
                  buttons for sweaty hands.
                </p>
              </div>
              <div className={styles.mockSets} aria-hidden>
                <div className={styles.mockSetHead}>
                  <span>Set</span>
                  <span>kg</span>
                  <span>Reps</span>
                  <span />
                </div>
                {[
                  [1, 80, 8],
                  [2, 80, 8],
                  [3, 80, 7],
                ].map(([n, kg, reps]) => (
                  <div key={n} className={styles.mockSet}>
                    <span>{n}</span>
                    <span>{kg}</span>
                    <span>{reps}</span>
                    <span className={styles.tick}>✓</span>
                  </div>
                ))}
                <div className={styles.mockLog}>+ Log set 4 · 80 kg × 7</div>
              </div>
            </article>

            <article className={styles.feature}>
              <div className={styles.featureText}>
                <TimerIcon />
                <h3>Rest timer</h3>
                <p>Starts on its own after each set, and buzzes when it&apos;s time to go again.</p>
              </div>
              <div className={styles.mockTimer} aria-hidden>
                <svg viewBox="0 0 120 120">
                  <circle cx="60" cy="60" r="50" className={styles.ringTrack} />
                  <circle cx="60" cy="60" r="50" className={styles.ringFill} />
                </svg>
                <strong>1:24</strong>
              </div>
            </article>

            <article className={styles.feature}>
              <div className={styles.featureText}>
                <ChartIcon />
                <h3>Every record, tracked</h3>
                <p>Estimated 1RM, heaviest set, most reps and best volume for every lift.</p>
              </div>
              <svg className={styles.mockSpark} viewBox="0 0 240 90" aria-hidden>
                <polyline
                  points="0,80 30,72 60,74 90,60 120,56 150,44 180,40 210,26 236,14"
                  className={styles.sparkLine}
                />
                <circle cx="236" cy="14" r="6" className={styles.sparkDot} />
              </svg>
            </article>

            <article className={`${styles.feature} ${styles.featureCoach}`}>
              <div className={styles.featureText}>
                <SparkIcon />
                <h3>A coach that does the math</h3>
                <p>
                  Tested rules pick your next weights: add load when you hit the top of your rep
                  range, deload when you stall. Then a weekly report sums it up.
                </p>
              </div>
              <div className={styles.mockCoach} aria-hidden>
                <p>
                  <strong>Bench press</strong> hit 3×10 at 80 kg.
                </p>
                <p className={styles.mockCoachNext}>Next time: 82.5 kg × 6–10</p>
              </div>
            </article>

            <article className={styles.feature}>
              <div className={styles.featureText}>
                <HeartIcon />
                <h3>Health, same place</h3>
                <p>
                  Bodyweight, sleep and water, with 7-day averages so one bad night is just noise.
                </p>
              </div>
              <div className={styles.mockBars} aria-hidden>
                {[62, 80, 55, 90, 74, 86, 70].map((h, i) => (
                  <span key={i} style={{ height: `${h}%` }} />
                ))}
              </div>
            </article>

            <article className={`${styles.feature} ${styles.featureEnd}`}>
              <div className={styles.featureText}>
                <CloudOffIcon />
                <h3>No signal? No problem</h3>
                <p>
                  Basement gym with no bars of signal? Sets save on your phone and sync on their own
                  later.
                </p>
              </div>
              <p className={styles.mockOffline} aria-hidden>
                <span /> Offline · 3 sets saved on this phone
              </p>
            </article>
          </div>
        </section>

        {/* ---------- How it works ---------- */}
        <section id="how" className={`${styles.section} ${styles.how}`}>
          <p className="eyebrow">How it works</p>
          <h2 className={styles.sectionTitle}>Three steps. Then just lift.</h2>
          <ol className={styles.steps}>
            <li>
              <span className={styles.stepNum}>01</span>
              <h3>Build your split</h3>
              <p>Save Push, Pull, Legs, or whatever you run, from 130+ exercises or your own.</p>
            </li>
            <li>
              <span className={styles.stepNum}>02</span>
              <h3>Log as you lift</h3>
              <p>Start from a template, tap through your sets, and let the rest timer pace you.</p>
            </li>
            <li>
              <span className={styles.stepNum}>03</span>
              <h3>Watch it add up</h3>
              <p>
                Charts, records and a weekly report show what&apos;s working and what to change.
              </p>
            </li>
          </ol>
        </section>

        {/* ---------- Privacy ---------- */}
        <section className={`${styles.section} ${styles.privacy}`}>
          <ShieldIcon size={40} />
          <div>
            <h2>Your training data is yours.</h2>
            <p>
              No ads, and we never sell your data. Download everything as a file, or delete your
              account and all of it, from your profile at any time.
            </p>
          </div>
          <Link href="/privacy" className="btn">
            Read the privacy page
          </Link>
        </section>

        {/* ---------- Final call ---------- */}
        <section className={styles.final}>
          <Barbell className={styles.finalBar} />
          <h2>
            The bar is loaded.
            <br />
            <span>Your move.</span>
          </h2>
          <Link href="/register" className={`btn btn-lg ${styles.finalCta}`}>
            Create a free account <ArrowIcon size={20} />
          </Link>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={styles.footerBrand}>
          <Logo size={28} />
          <p>A gym and health tracker. Built with Next.js, FastAPI and PostgreSQL.</p>
        </div>
        <nav className={styles.footerLinks} aria-label="Footer">
          <Link href="/register">Sign up</Link>
          <Link href="/login">Log in</Link>
          <Link href="/privacy">Privacy</Link>
          <a href="https://github.com/Harsh-0214/RepWise" rel="noreferrer">
            <GithubIcon size={16} /> Source
          </a>
        </nav>
      </footer>
    </div>
  );
}
