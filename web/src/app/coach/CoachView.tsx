"use client";

// The coach screen: targets for the next workout and a weekly report.
// The API's rule engine does all the math; the AI (when switched on) only writes it up.
import Link from "next/link";
import { useEffect, useState } from "react";
import { RequireAuth } from "@/components/RequireAuth";
import { api, send, ApiError } from "@/lib/api";
import { formatTarget, parseDaysPerWeek, reasonLabel } from "@/lib/coach";
import { dateTime } from "@/lib/format";
import type { NextWorkout, SavedCoachReport, Template, User } from "@/lib/types";
import styles from "./coach.module.css";

const DAYS_KEY = "repwise:coach-days-per-week";

export function CoachView() {
  return <RequireAuth>{(user) => <Coach user={user} />}</RequireAuth>;
}

function Coach({ user }: { user: User }) {
  return (
    <>
      <NextWorkoutCard user={user} />
      <WeeklyReport user={user} />
    </>
  );
}

function NextWorkoutCard({ user }: { user: User }) {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [templateId, setTemplateId] = useState("");
  const [next, setNext] = useState<NextWorkout | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Template[]>("/templates").then(setTemplates);
  }, []);

  useEffect(() => {
    send<NextWorkout>("POST", "/coach/next-workout", {
      template_id: templateId ? Number(templateId) : null,
    })
      .then((result) => {
        setNext(result);
        setError("");
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : "Something went wrong"));
  }, [templateId]);

  return (
    <section className="card">
      <h2>Next workout</h2>
      <label className="field">
        <span>Targets for</span>
        <select
          className="select"
          value={templateId}
          onChange={(e) => setTemplateId(e.target.value)}
        >
          <option value="">The lifts from my last workout</option>
          {templates.map((t) => (
            <option key={t.id} value={t.id}>
              Template: {t.name}
            </option>
          ))}
        </select>
      </label>
      {error && <p className="error">{error}</p>}
      {!next ? (
        <div className="skeleton" />
      ) : next.exercises.length === 0 ? (
        <p className="muted">
          Finish a workout (or pick a template) and the coach will set a target for every lift.
        </p>
      ) : (
        <ol className={styles.targets}>
          {next.exercises.map((ex) => (
            <li key={ex.exercise_id} className={styles.target}>
              <div className={styles.targetTop}>
                <strong>{ex.exercise}</strong>
                <span className={`chip ${ex.reason === "deload" ? styles.warn : ""}`}>
                  {reasonLabel(ex.reason)}
                </span>
              </div>
              <span className={`num ${styles.load}`}>
                {formatTarget(ex.weight_kg, ex.reps, ex.sets, user.units)}
              </span>
              <span className="muted">{ex.explanation}</span>
            </li>
          ))}
        </ol>
      )}
      <Link href="/workout" className="btn btn-primary btn-block">
        Start a workout
      </Link>
    </section>
  );
}

function WeeklyReport({ user }: { user: User }) {
  // RequireAuth only renders this in the browser, so localStorage is available here.
  const [days, setDays] = useState(() => parseDaysPerWeek(localStorage.getItem(DAYS_KEY)));
  const [reports, setReports] = useState<SavedCoachReport[] | null>(null);
  const [current, setCurrent] = useState<SavedCoachReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api<SavedCoachReport[]>("/coach/reports").then((list) => {
      setReports(list);
      setCurrent(list[0] ?? null);
    });
  }, []);

  function changeDays(value: number) {
    setDays(value);
    localStorage.setItem(DAYS_KEY, String(value));
  }

  async function generate() {
    setBusy(true);
    setError("");
    try {
      const report = await send<SavedCoachReport>("POST", "/coach/weekly-report", {
        days_per_week: days,
      });
      setCurrent(report);
      setReports((list) => [report, ...(list ?? []).filter((r) => r.id !== report.id)]);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  const older = (reports ?? []).filter((r) => r.id !== current?.id);

  return (
    <>
      <section className="card">
        <h2>Weekly report</h2>
        <p className="muted">
          Looks at your last 4 weeks: consistency, stalled lifts, weekly sets per muscle and new
          records.
        </p>
        <div className={styles.days}>
          <span>I plan to train</span>
          <div className={styles.dayPicker} role="radiogroup" aria-label="Days per week">
            {[1, 2, 3, 4, 5, 6, 7].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={days === n}
                className={days === n ? styles.dayOn : styles.day}
                onClick={() => changeDays(n)}
              >
                {n}
              </button>
            ))}
          </div>
          <span>days a week</span>
        </div>
        <button className="btn btn-primary btn-lg btn-block" onClick={generate} disabled={busy}>
          {busy ? "Thinking…" : "Get my report"}
        </button>
        {error && <p className="error">{error}</p>}
      </section>

      {reports === null ? (
        <div className="skeleton" />
      ) : (
        current && <ReportCard saved={current} user={user} />
      )}

      {older.length > 0 && (
        <section>
          <h3 className={styles.sectionTitle}>Earlier reports</h3>
          <div className="stack">
            {older.map((r) => (
              <details key={r.id} className={`card ${styles.older}`}>
                <summary>
                  {dateTime(r.created_at)} · {r.source === "ai" ? "AI" : "Rule-based"}
                </summary>
                <ReportBody saved={r} user={user} />
              </details>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

function ReportCard({ saved, user }: { saved: SavedCoachReport; user: User }) {
  return (
    <article className={`card ${styles.report}`} aria-live="polite">
      <div className={styles.cardHeader}>
        <h2>This week</h2>
        <span className="chip">{saved.source === "ai" ? "AI write-up" : "Rule-based"}</span>
      </div>
      <ReportBody saved={saved} user={user} />
      {saved.cached && (
        <p className={styles.fine}>Nothing has changed since this report, so it was reused.</p>
      )}
    </article>
  );
}

function ReportBody({ saved, user }: { saved: SavedCoachReport; user: User }) {
  const { report } = saved;
  return (
    <div className={styles.body}>
      <p className={styles.summary}>{report.summary}</p>
      {report.wins.length > 0 && (
        <div>
          <h3 className={styles.listTitle}>Wins</h3>
          <ul className={styles.wins}>
            {report.wins.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}
      {report.concerns.length > 0 && (
        <div>
          <h3 className={styles.listTitle}>Watch out</h3>
          <ul className={styles.concerns}>
            {report.concerns.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
      )}
      {report.next_week_plan.length > 0 && (
        <div>
          <h3 className={styles.listTitle}>Next week</h3>
          <ul className={styles.plan}>
            {report.next_week_plan.map((item) => (
              <li key={item.exercise_id}>
                <strong>{item.exercise}</strong>
                <span className="num">
                  {formatTarget(item.weight_kg, item.reps, item.sets, user.units)}
                </span>
                {item.note && <span className="muted">{item.note}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className={styles.fine}>{report.disclaimer}</p>
    </div>
  );
}
