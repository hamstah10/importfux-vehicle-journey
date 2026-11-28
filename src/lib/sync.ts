import { create } from "zustand";
import { api, apiErrorText, ApiError } from "@/services/api";
import { snapshot, useApp } from "./store";
import type { AppData } from "./types";

/**
 * Server mode: the zustand store stays the working state; every change is diffed against the last
 * server-confirmed state and sent as PUT/DELETE. Failures stop the queue and are shown permanently
 * (no silent fallback, nothing written locally). "Erneut senden" retries the remaining diff.
 */
type Coll = Exclude<keyof AppData, "settings">;
export const COLLECTIONS: { key: Coll; idField: string }[] = ([
  "vehicles", "tasks", "codings", "parts", "costs", "docs", "history", "knowledge", "templates", "matrix", "inventory", "beforeAfter",
  "research", "tools", "researchTemplates", "markets", "diagSessions", "dtcs", "checklist", "chats", "vinDecodes", "customers",
] as Coll[]).map((key) => ({ key, idField: "id" })).concat([{ key: "workspaces", idField: "vehicleId" }]);

interface SyncState { pending: number; error: string | null; needsLogin: boolean; lastSyncedAt: string }
export const useSync = create<SyncState>(() => ({ pending: 0, error: null, needsLogin: false, lastSyncedAt: "" }));

type Op = { kind: "put" | "del"; key: Coll | "settings"; id: string; body?: unknown; json?: string };
let confirmed: Record<string, Map<string, string>> = {};
let confirmedSettings = "";
let running = false; let again = false; let timer: ReturnType<typeof setTimeout> | null = null; let unsub: (() => void) | null = null;

const idOf = (item: Record<string, unknown>, f: string) => String(item[f]);
/** Key-order independent JSON, so server and locally normalised objects compare equal (no needless PUTs). */
export function canon(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canon).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon((v as Record<string, unknown>)[k])}`).join(",")}}`;
  return JSON.stringify(v ?? null);
}

/** Records the server state as confirmed. Pass the RAW server state so local normalisation differences get pushed. */
export function startSync(server: Record<string, unknown>) {
  confirmed = {};
  for (const { key, idField } of COLLECTIONS) {
    const m = new Map<string, string>();
    for (const it of (Array.isArray(server[key]) ? server[key] : []) as Record<string, unknown>[]) m.set(idOf(it, idField), canon(it));
    confirmed[key] = m;
  }
  confirmedSettings = server["settings"] ? canon(server["settings"]) : "";
  unsub?.();
  unsub = useApp.subscribe(() => schedule());
  useSync.setState({ error: null, needsLogin: false, pending: 0 });
  schedule();
}
export function stopSync() { unsub?.(); unsub = null; if (timer) clearTimeout(timer); }

export function diff(cur: AppData): Op[] {
  const puts: Op[] = []; const dels: Op[] = [];
  for (const { key, idField } of COLLECTIONS) {
    const conf = confirmed[key] ?? new Map<string, string>();
    const seen = new Set<string>();
    for (const it of cur[key] as unknown as Record<string, unknown>[]) {
      const id = idOf(it, idField); seen.add(id);
      const json = canon(it);
      if (conf.get(id) !== json) puts.push({ kind: "put", key, id, body: it, json });
    }
    for (const id of conf.keys()) if (!seen.has(id)) dels.push({ kind: "del", key, id });
  }
  const sj = canon(cur.settings);
  if (sj !== confirmedSettings) puts.unshift({ kind: "put", key: "settings", id: "settings", body: cur.settings, json: sj });
  // vehicles first on create, last on delete
  puts.sort((a, b) => Number(b.key === "vehicles") - Number(a.key === "vehicles"));
  dels.sort((a, b) => Number(a.key === "vehicles") - Number(b.key === "vehicles"));
  return [...puts, ...dels];
}

function schedule() {
  if (timer) clearTimeout(timer);
  // after a failure only an explicit retry sends again; keep showing how many changes are unsaved
  // count unsaved changes immediately, so the status and the leave-page warning cover the debounce window too
  const pending = diff(snapshot()).length;
  if (pending !== useSync.getState().pending) useSync.setState({ pending });
  if (useSync.getState().error) return;
  timer = setTimeout(() => void flush(), 250);
}

export function retry() { useSync.setState({ error: null }); void flush(); }

export async function flush(): Promise<void> {
  if (running) { again = true; return; }
  if (useSync.getState().needsLogin || useSync.getState().error) return;
  running = true;
  try {
    let ops = diff(snapshot());
    useSync.setState({ pending: ops.length });
    while (ops.length) {
      const op = ops.shift()!;
      try {
        if (op.key === "settings") { await api.putSettings(op.body); confirmedSettings = op.json!; }
        else if (op.kind === "put") { await api.putRecord(op.key, op.id, op.body); confirmed[op.key]!.set(op.id, op.json!); }
        else { await api.deleteRecord(op.key, op.id); confirmed[op.key]!.delete(op.id); }
      } catch (e) {
        const label = op.kind === "del" ? "Löschen" : "Speichern";
        useSync.setState({ error: `${label} fehlgeschlagen (${op.key}/${op.id}): ${apiErrorText(e)}`, needsLogin: e instanceof ApiError && e.status === 401, pending: ops.length + 1 });
        return;
      }
      useSync.setState({ pending: ops.length });
      if (!ops.length && again) { again = false; ops = diff(snapshot()); }
    }
    useSync.setState({ error: null, pending: 0, lastSyncedAt: new Date().toISOString() });
  } finally {
    running = false;
    if (again) { again = false; schedule(); }
  }
}
