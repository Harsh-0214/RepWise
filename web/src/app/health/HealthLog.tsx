"use client";

// Daily health log: bodyweight, sleep, water and measurements, plus trends.
import { useCallback, useEffect, useState } from "react";
import { BarChart } from "@/components/charts/BarChart";
import { LineChart } from "@/components/charts/LineChart";
import { RequireAuth } from "@/components/RequireAuth";
import { api, send, ApiError } from "@/lib/api";
import { litres, localISODate, shortDate, signed } from "@/lib/format";
import { fromKg, toKg } from "@/lib/units";
import type { MetricsDay, MetricsSummary, User } from "@/lib/types";
import styles from "./health.module.css";

const MEASUREMENTS = [
  ["waist_cm", "Waist"],
  ["chest_cm", "Chest"],
  ["hips_cm", "Hips"],
  ["arm_cm", "Arm"],
  ["thigh_cm", "Thigh"],
] as const;

type FormValues = Record<
  "weight" | "sleep_hours" | "water_ml" | (typeof MEASUREMENTS)[number][0],
  string
>;

const EMPTY: FormValues = {
  weight: "",
  sleep_hours: "",
  water_ml: "",
  waist_cm: "",
  chest_cm: "",
  hips_cm: "",
  arm_cm: "",
  thigh_cm: "",
};

export function HealthLog() {
  return <RequireAuth>{(user) => <Health user={user} />}</RequireAuth>;
}

function Health({ user }: { user: User }) {
  const [day, setDay] = useState(() => localISODate(new Date()));
  const [values, setValues] = useState<FormValues>(EMPTY);
  const [days, setDays] = useState<MetricsDay[] | null>(null);
  const [summary, setSummary] = useState<MetricsSummary | null>(null);
  const [status, setStatus] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const reload = useCallback(() => {
    api<MetricsDay[]>("/metrics").then(setDays);
    api<MetricsSummary>("/metrics/summary").then(setSummary);
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  // Fill the form with whatever is already saved for the chosen day.
  useEffect(() => {
    api<MetricsDay>(`/metrics/${day}`)
      .then((saved) =>
        setValues({
          weight: saved.weight_kg === null ? "" : String(fromKg(saved.weight_kg, user.units)),
          sleep_hours: saved.sleep_hours?.toString() ?? "",
          water_ml: saved.water_ml?.toString() ?? "",
          waist_cm: saved.waist_cm?.toString() ?? "",
          chest_cm: saved.chest_cm?.toString() ?? "",
          hips_cm: saved.hips_cm?.toString() ?? "",
          arm_cm: saved.arm_cm?.toString() ?? "",
          thigh_cm: saved.thigh_cm?.toString() ?? "",
        }),
      )
      .catch(() => setValues(EMPTY));
  }, [day, user.units]);

  function set(field: keyof FormValues, value: string) {
    setValues((v) => ({ ...v, [field]: value.replace(",", ".") }));
    setStatus(null);
  }

  function bump(field: "sleep_hours" | "water_ml", by: number, max: number) {
    const next = Math.min(max, Math.max(0, (Number(values[field]) || 0) + by));
    set(field, String(next));
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const num = (v: string) => (v.trim() === "" ? null : Number(v));
    const weight = num(values.weight);
    try {
      await send("PUT", `/metrics/${day}`, {
        weight_kg: weight === null ? null : toKg(weight, user.units),
        sleep_hours: num(values.sleep_hours),
        water_ml: num(values.water_ml),
        ...Object.fromEntries(MEASUREMENTS.map(([field]) => [field, num(values[field])])),
      });
      setStatus({ kind: "ok", text: "Saved" });
      reload();
    } catch (err) {
      setStatus({ kind: "error", text: err instanceof ApiError ? err.message : "Could not save" });
    }
  }

  async function remove(date: string) {
    if (!window.confirm(`Delete everything logged on ${shortDate(date)}?`)) return;
    await send("DELETE", `/metrics/${date}`);
    if (date === day) setValues(EMPTY);
    reload();
  }

  const weighed = (days ?? []).filter((d) => d.weight_kg !== null);
  const lastTwoWeeks = Array.from({ length: 14 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (13 - i));
    return localISODate(d);
  });
  const byDate = new Map((days ?? []).map((d) => [d.date, d]));

  return (
    <>
      <div className={`span-all ${styles.stats}`}>
        <div className={styles.stat}>
          <span>Weight</span>
          <strong className="num">
            {summary?.weight_7d_avg != null ? fromKg(summary.weight_7d_avg, user.units) : "–"}
            <small> {user.units}</small>
          </strong>
          {summary?.weight_7d_change != null && (
            <em className={styles.trend}>
              {signed(fromKg(summary.weight_7d_change, user.units))} vs last week
            </em>
          )}
        </div>
        <div className={styles.stat}>
          <span>Sleep</span>
          <strong className="num">
            {summary?.sleep_7d_avg ?? "–"}
            <small> h</small>
          </strong>
        </div>
        <div className={styles.stat}>
          <span>Water</span>
          <strong className="num">
            {summary?.water_7d_avg != null ? litres(Math.round(summary.water_7d_avg)) : "–"}
          </strong>
        </div>
      </div>

      <p className={`span-all ${styles.caption}`}>7-day averages</p>

      <form className="card form" onSubmit={save}>
        <div className={styles.formHeader}>
          <h2>Log a day</h2>
          <input
            className={`input ${styles.date}`}
            type="date"
            value={day}
            max={localISODate(new Date())}
            onChange={(e) => e.target.value && setDay(e.target.value)}
            aria-label="Day"
          />
        </div>
        <label className="field">
          Bodyweight ({user.units})
          <input
            className="input num"
            inputMode="decimal"
            value={values.weight}
            onChange={(e) => set("weight", e.target.value)}
            placeholder={user.units === "kg" ? "e.g. 78.4" : "e.g. 172.8"}
          />
        </label>
        <div className={styles.pair}>
          <div className="field">
            Sleep (hours)
            <div className={styles.quick}>
              <button type="button" className="btn" onClick={() => bump("sleep_hours", -0.5, 24)}>
                −
              </button>
              <input
                className="input num"
                inputMode="decimal"
                value={values.sleep_hours}
                onChange={(e) => set("sleep_hours", e.target.value)}
                aria-label="Sleep in hours"
                placeholder="0"
              />
              <button type="button" className="btn" onClick={() => bump("sleep_hours", 0.5, 24)}>
                +
              </button>
            </div>
          </div>
          <div className="field">
            Water (ml)
            <div className={styles.quick}>
              <input
                className="input num"
                inputMode="numeric"
                value={values.water_ml}
                onChange={(e) => set("water_ml", e.target.value.replace(/\D/g, ""))}
                aria-label="Water in millilitres"
                placeholder="0"
              />
              <button type="button" className="btn" onClick={() => bump("water_ml", 250, 20000)}>
                +250
              </button>
            </div>
          </div>
        </div>
        <details className={styles.measurements}>
          <summary>Body measurements (cm)</summary>
          <div className={styles.grid}>
            {MEASUREMENTS.map(([field, label]) => (
              <label key={field} className="field">
                {label}
                <input
                  className="input num"
                  inputMode="decimal"
                  value={values[field]}
                  onChange={(e) => set(field, e.target.value)}
                />
              </label>
            ))}
          </div>
        </details>
        {status && (
          <p className={status.kind === "error" ? "error" : styles.saved} role="status">
            {status.text}
          </p>
        )}
        <button className="btn btn-primary btn-lg btn-block">Save {shortDate(day)}</button>
      </form>

      {weighed.length > 0 && (
        <section className="card">
          <h2>Bodyweight</h2>
          <LineChart
            title="Bodyweight, last 30 days"
            unit={user.units}
            points={weighed.map((d) => ({
              label: shortDate(d.date),
              value: fromKg(d.weight_kg!, user.units),
            }))}
            secondary={weighed.map((d) =>
              d.weight_kg_7d_avg != null ? fromKg(d.weight_kg_7d_avg, user.units) : null,
            )}
          />
          <p className={styles.legend}>
            <span className={styles.solid} /> Daily <span className={styles.dashed} /> 7-day
            average
          </p>
        </section>
      )}

      {days && days.some((d) => d.sleep_hours !== null) && (
        <section className="card">
          <h2>Sleep, last 2 weeks</h2>
          <BarChart
            title="Hours of sleep per night, last 14 days"
            unit="h"
            bars={lastTwoWeeks.map((date) => ({
              label: shortDate(date),
              value: byDate.get(date)?.sleep_hours ?? 0,
            }))}
          />
        </section>
      )}

      {days && days.length > 0 && (
        <section className="stack">
          <h3>Recent days</h3>
          <ul className={styles.list}>
            {[...days]
              .reverse()
              .slice(0, 10)
              .map((d) => (
                <li key={d.date} className="card">
                  <button className={styles.dayButton} onClick={() => setDay(d.date)}>
                    <strong>{shortDate(d.date)}</strong>
                    <span className="muted">
                      {[
                        d.weight_kg !== null && `${fromKg(d.weight_kg, user.units)} ${user.units}`,
                        d.sleep_hours !== null && `${d.sleep_hours} h sleep`,
                        d.water_ml !== null && litres(d.water_ml),
                      ]
                        .filter(Boolean)
                        .join(" · ") || "Measurements"}
                    </span>
                  </button>
                  <button
                    className={styles.delete}
                    onClick={() => remove(d.date)}
                    aria-label={`Delete ${shortDate(d.date)}`}
                  >
                    ✕
                  </button>
                </li>
              ))}
          </ul>
        </section>
      )}
    </>
  );
}
