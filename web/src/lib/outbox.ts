// The outbox: sets logged on this phone that the server hasn't confirmed yet, kept in
// IndexedDB (the browser's built-in database) so they survive a reload or a dead battery.
// The logic for what to do with them lives in sync.ts; this file only stores them.
import type { PendingSet } from "./sync.ts";

const DB_NAME = "repwise";
const STORE = "outbox";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE, { keyPath: "client_id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Run one read or write against the store and wait for it to finish. */
async function run<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = action(db.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

export function addPending(set: PendingSet): Promise<IDBValidKey> {
  return run("readwrite", (store) => store.put(set));
}

export function removePending(clientId: string): Promise<undefined> {
  return run("readwrite", (store) => store.delete(clientId));
}

export async function pendingFor(workoutId: number): Promise<PendingSet[]> {
  const all = await run<PendingSet[]>("readonly", (store) => store.getAll());
  return all.filter((s) => s.workout_id === workoutId);
}

/** Forget everything queued on this device (used when signing out). */
export function clearOutbox(): Promise<undefined> {
  return run("readwrite", (store) => store.clear());
}
