import { API_BASE, apiBaseError } from "@/lib/mode";

/** Client for the self-hosted Symfony API (same-origin, session cookie, CSRF header). See docs/BACKEND_API.md. */
export interface Violation { path: string; message: string }
export class ApiError extends Error {
  constructor(message: string, public status: number, public violations: Violation[] = [], public code = "") { super(message); this.name = "ApiError"; }
}

let csrfToken = "";
let onUnauthorized: (() => void) | null = null;
export const setCsrfToken = (t: string) => { csrfToken = t; };
export const getCsrfToken = () => csrfToken;
export const setUnauthorizedHandler = (fn: (() => void) | null) => { onUnauthorized = fn; };

type Body = { json: unknown } | { raw: Blob; type: string } | undefined;

async function request(method: string, path: string, body?: Body, opts: { expect?: "json" | "blob" | "none"; timeoutMs?: number } = {}): Promise<unknown> {
  const baseErr = apiBaseError(API_BASE);
  if (baseErr) throw new ApiError(baseErr, 0, [], "config");
  const headers: Record<string, string> = { Accept: "application/json" };
  if (method !== "GET" && method !== "HEAD") headers["X-CSRF-Token"] = csrfToken;
  let payload: BodyInit | null = null;
  if (body && "json" in body) { headers["Content-Type"] = "application/json"; payload = JSON.stringify(body.json); }
  if (body && "raw" in body) { headers["Content-Type"] = body.type || "application/octet-stream"; payload = body.raw; }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 30000);
  let res: Response;
  try {
    res = await fetch(API_BASE + path, { method, headers, body: payload, credentials: "same-origin", signal: ctrl.signal, cache: "no-store" });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw new ApiError("Zeitüberschreitung – Server antwortet nicht.", 0, [], "timeout");
    throw new ApiError("Server nicht erreichbar. Netzwerk oder Server prüfen.", 0, [], "network");
  } finally { clearTimeout(timer); }
  if (!res.ok) {
    let msg = `HTTP ${res.status}`; let violations: Violation[] = []; let code = "";
    try {
      const j = (await res.json()) as { error?: { message?: string; violations?: Violation[]; code?: string } };
      if (j.error?.message) msg = j.error.message;
      violations = Array.isArray(j.error?.violations) ? j.error.violations : [];
      code = j.error?.code ?? "";
    } catch { /* non-JSON error body */ }
    if (res.status === 401 && path !== "/auth/login") onUnauthorized?.();
    throw new ApiError(msg, res.status, violations, res.status === 401 ? "unauthenticated" : code);
  }
  if (opts.expect === "none" || res.status === 204) return null;
  if (opts.expect === "blob") return res.blob();
  try { return await res.json(); } catch { throw new ApiError("Antwort des Servers ist kein gültiges JSON.", res.status, [], "invalid_response"); }
}

export interface SessionInfo { authenticated: boolean; username: string | null; csrfToken: string }
export interface ImportReport { dryRun: boolean; created: Record<string, number>; duplicates: Record<string, number>; duplicateIds: Record<string, string[]>; settings: "nicht_enthalten" | "beibehalten" | "uebernommen"; files: number }

const enc = encodeURIComponent;
export const api = {
  async session(): Promise<SessionInfo> {
    const s = (await request("GET", "/auth/session")) as SessionInfo;
    if (typeof s?.csrfToken !== "string") throw new ApiError("Antwort des Servers entspricht nicht dem Vertrag.", 200, [], "invalid_response");
    setCsrfToken(s.csrfToken); return s;
  },
  async login(username: string, password: string): Promise<SessionInfo> {
    const s = (await request("POST", "/auth/login", { json: { username, password } })) as SessionInfo;
    setCsrfToken(s.csrfToken); return s;
  },
  logout: () => request("POST", "/auth/logout", undefined, { expect: "none" }),
  state: () => request("GET", "/state", undefined, { timeoutMs: 60000 }) as Promise<Record<string, unknown>>,
  putRecord: (resource: string, id: string, item: unknown) => request("PUT", `/records/${enc(resource)}/${enc(id)}`, { json: item }),
  deleteRecord: (resource: string, id: string) => request("DELETE", `/records/${enc(resource)}/${enc(id)}`, undefined, { expect: "none" }),
  putSettings: (s: unknown) => request("PUT", "/settings", { json: s }),
  uploadDoc: (id: string, blob: Blob) => request("PUT", `/documents/${enc(id)}/file`, { raw: blob, type: blob.type }, { timeoutMs: 300000 }),
  downloadDoc: (id: string) => request("GET", `/documents/${enc(id)}/file`, undefined, { expect: "blob", timeoutMs: 300000 }) as Promise<Blob>,
  deleteDoc: (id: string) => request("DELETE", `/documents/${enc(id)}/file`, undefined, { expect: "none" }),
  importBackup: (payload: unknown, dryRun: boolean) => request("POST", `/import${dryRun ? "?dryRun=1" : ""}`, { json: payload }, { timeoutMs: 300000 }) as Promise<ImportReport>,
};

export const apiErrorText = (e: unknown) => {
  if (!(e instanceof ApiError)) return "Unerwarteter Fehler.";
  const v = e.violations.slice(0, 3).map((x) => `${x.path}: ${x.message}`).join(" · ");
  return v ? `${e.message} (${v})` : e.message;
};
