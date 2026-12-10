"use client";

import { useState } from "react";
import { ExercisePicker } from "@/components/ExercisePicker";
import { RequireAuth } from "@/components/RequireAuth";
import { send, ApiError } from "@/lib/api";
import { labelize } from "@/lib/format";
import { EQUIPMENT, MUSCLE_GROUPS } from "@/lib/types";

export function ExerciseLibrary() {
  const [reloadKey, setReloadKey] = useState(0);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function addCustom(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      await send("POST", "/exercises", {
        name: form.get("name"),
        muscle_group: form.get("muscle_group"),
        equipment: form.get("equipment"),
      });
      formElement.reset();
      setAdding(false);
      setError(null);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save");
    }
  }

  return (
    <RequireAuth>
      {() => (
        <>
          {adding ? (
            <form className="form card" onSubmit={addCustom}>
              <h2>New custom exercise</h2>
              <label className="field">
                Name
                <input className="input" name="name" required maxLength={80} />
              </label>
              <label className="field">
                Muscle group
                <select className="select" name="muscle_group" required>
                  {MUSCLE_GROUPS.map((m) => (
                    <option key={m} value={m}>
                      {labelize(m)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Equipment
                <select className="select" name="equipment" required>
                  {EQUIPMENT.map((e) => (
                    <option key={e} value={e}>
                      {labelize(e)}
                    </option>
                  ))}
                </select>
              </label>
              {error && <p className="error">{error}</p>}
              <div className="row">
                <button className="btn btn-primary">Save</button>
                <button type="button" className="btn" onClick={() => setAdding(false)}>
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <button className="btn" onClick={() => setAdding(true)}>
              + Add custom exercise
            </button>
          )}
          <ExercisePicker reloadKey={reloadKey} />
        </>
      )}
    </RequireAuth>
  );
}
