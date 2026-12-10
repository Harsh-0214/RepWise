"use client";

// Create and delete workout templates (e.g. "Push day": bench 3×5–8, press 3×8–12).
import { useEffect, useState } from "react";
import { ExercisePicker } from "@/components/ExercisePicker";
import { RequireAuth } from "@/components/RequireAuth";
import { api, send, ApiError } from "@/lib/api";
import type { Template } from "@/lib/types";
import styles from "./TemplateManager.module.css";

type DraftExercise = {
  exercise_id: number;
  name: string;
  target_sets: number;
  target_rep_min: number;
  target_rep_max: number;
};

export function TemplateManager() {
  const [templates, setTemplates] = useState<Template[] | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    api<Template[]>("/templates").then(setTemplates);
  }, []);

  async function remove(id: number) {
    if (!window.confirm("Delete this template? Past workouts stay.")) return;
    await send("DELETE", `/templates/${id}`);
    setTemplates((list) => list?.filter((t) => t.id !== id) ?? null);
  }

  return (
    <RequireAuth>
      {() => (
        <>
          {creating ? (
            <TemplateForm
              onSaved={(t) => {
                setTemplates((list) => [...(list ?? []), t]);
                setCreating(false);
              }}
              onCancel={() => setCreating(false)}
            />
          ) : (
            <button className="btn btn-primary" onClick={() => setCreating(true)}>
              + New template
            </button>
          )}
          {templates?.length === 0 && !creating && <p className="muted">No templates yet.</p>}
          {templates?.map((t) => (
            <div key={t.id} className="card">
              <div className={styles.titleRow}>
                <h2>{t.name}</h2>
                <button className="btn btn-danger" onClick={() => remove(t.id)}>
                  Delete
                </button>
              </div>
              <ul className={styles.list}>
                {t.exercises.map((e) => (
                  <li key={e.position}>
                    {e.name}{" "}
                    <span className="muted">
                      {e.target_sets} × {e.target_rep_min}–{e.target_rep_max}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </>
      )}
    </RequireAuth>
  );
}

function TemplateForm({
  onSaved,
  onCancel,
}: {
  onSaved: (t: Template) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [exercises, setExercises] = useState<DraftExercise[]>([]);
  const [error, setError] = useState<string | null>(null);

  function update(index: number, field: keyof DraftExercise, value: number) {
    setExercises((list) => list.map((e, i) => (i === index ? { ...e, [field]: value } : e)));
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    try {
      const saved = await send<Template>("POST", "/templates", {
        name,
        exercises: exercises.map(({ name: _name, ...rest }) => rest), // eslint-disable-line @typescript-eslint/no-unused-vars
      });
      onSaved(saved);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save");
    }
  }

  return (
    <form className="card form" onSubmit={save}>
      <label className="field">
        Name
        <input
          className="input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Push day"
          required
          maxLength={60}
        />
      </label>
      {exercises.map((e, i) => (
        <div key={`${e.exercise_id}-${i}`} className={styles.draft}>
          <div className={styles.titleRow}>
            <strong>{e.name}</strong>
            <button
              type="button"
              className="btn"
              onClick={() => setExercises((list) => list.filter((_, j) => j !== i))}
              aria-label={`Remove ${e.name}`}
            >
              ✕
            </button>
          </div>
          <div className={styles.targets}>
            <label className="field">
              Sets
              <input
                className="input"
                type="number"
                inputMode="numeric"
                min={1}
                max={20}
                value={e.target_sets}
                onChange={(ev) => update(i, "target_sets", Number(ev.target.value))}
              />
            </label>
            <label className="field">
              Reps from
              <input
                className="input"
                type="number"
                inputMode="numeric"
                min={1}
                max={100}
                value={e.target_rep_min}
                onChange={(ev) => update(i, "target_rep_min", Number(ev.target.value))}
              />
            </label>
            <label className="field">
              to
              <input
                className="input"
                type="number"
                inputMode="numeric"
                min={1}
                max={100}
                value={e.target_rep_max}
                onChange={(ev) => update(i, "target_rep_max", Number(ev.target.value))}
              />
            </label>
          </div>
        </div>
      ))}
      <details className={styles.add}>
        <summary className="btn">+ Add exercise</summary>
        <ExercisePicker
          onPick={(ex) =>
            setExercises((list) => [
              ...list,
              {
                exercise_id: ex.id,
                name: ex.name,
                target_sets: 3,
                target_rep_min: 8,
                target_rep_max: 12,
              },
            ])
          }
        />
      </details>
      {error && <p className="error">{error}</p>}
      <div className="row">
        <button className="btn btn-primary" disabled={!name || exercises.length === 0}>
          Save template
        </button>
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
