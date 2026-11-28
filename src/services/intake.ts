import { API_BASE } from "@/lib/mode";
import { api, ApiError, getCsrfToken, type Violation } from "@/services/api";
import type { FieldModes, FileKind, IntakeValues } from "@/lib/intake";

/** Vehicle-data requests: admin client (session + CSRF) and public client (token header, no cookies). Contract: docs/BACKEND_API.md. */
export type RequestStatus = "entwurf" | "versendet" | "teilweise" | "abgeschlossen" | "abgelaufen" | "widerrufen";
export interface RequestSummary { id: string; customerId: string; customerName: string; status: RequestStatus; vehicleIds: string[]; submittedCount: number; createdAt: string; expiresAt: string; hasLink: boolean; lastMailAt: string; lastMailStatus: string }
export interface UploadInfo { id: string; kind: FileKind; name: string; mime: string; size: number; uploadedAt: string; adoptedDocId: string }
export interface RequestVehicle { vehicleId: string; label: string; fields: FieldModes; values: IntakeValues; state: "offen" | "entwurf" | "abgesendet"; savedAt: string; submittedAt: string; review: Record<string, { decision: "uebernommen" | "verworfen"; at: string }>; uploads: UploadInfo[] }
export interface MailInfo { id: string; kind: "einladung" | "erinnerung"; recipient: string; subject: string; status: "gesendet" | "fehlgeschlagen" | "nicht_konfiguriert"; error: string; at: string }
export interface AuditInfo { id: string; at: string; actor: string; action: string; detail: Record<string, unknown> }
export interface RequestDetail extends RequestSummary { expiryDays: number; inviteSubject: string; inviteBody: string; reminderSubject: string; reminderBody: string; tokenIssuedAt: string; revokedAt: string; completedAt: string; vehicles: RequestVehicle[]; mails: MailInfo[]; audit: AuditInfo[]; mailConfigured: boolean }
export interface RequestInput { customerId: string; vehicles: { vehicleId: string; fields: FieldModes }[]; expiryDays: number; inviteSubject: string; inviteBody: string; reminderSubject: string; reminderBody: string }

async function adminCall<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (method !== "GET") headers["X-CSRF-Token"] = getCsrfToken();
  if (body !== undefined) headers["Content-Type"] = "application/json";
  let res: Response;
  try { res = await fetch(API_BASE + path, { method, headers, body: body === undefined ? null : JSON.stringify(body), credentials: "same-origin", cache: "no-store" }); }
  catch { throw new ApiError("Server nicht erreichbar.", 0, [], "network"); }
  return parse<T>(res, method);
}

async function parse<T>(res: Response, method: string): Promise<T> {
  if (!res.ok) {
    let msg = `HTTP ${res.status}`; let v: Violation[] = [];
    try { const j = (await res.json()) as { error?: { message?: string; violations?: Violation[] } }; if (j.error?.message) msg = j.error.message; v = j.error?.violations ?? []; } catch { /* not json */ }
    throw new ApiError(msg, res.status, v);
  }
  if (res.status === 204 || method === "DELETE" && res.headers.get("content-length") === "0") return null as T;
  return (await res.json()) as T;
}

export const requestsApi = {
  ensureSession: () => api.session(),
  list: () => adminCall<RequestSummary[]>("GET", "/requests"),
  get: (id: string) => adminCall<RequestDetail>("GET", `/requests/${encodeURIComponent(id)}`),
  create: (d: RequestInput) => adminCall<RequestDetail>("POST", "/requests", d),
  update: (id: string, d: RequestInput) => adminCall<RequestDetail>("PUT", `/requests/${encodeURIComponent(id)}`, d),
  remove: (id: string) => adminCall<null>("DELETE", `/requests/${encodeURIComponent(id)}`),
  link: (id: string) => adminCall<{ url: string; expiresAt: string }>("POST", `/requests/${encodeURIComponent(id)}/link`),
  preview: (id: string, kind: "einladung" | "erinnerung") => adminCall<{ to: string; subject: string; body: string; problem: string }>("GET", `/requests/${encodeURIComponent(id)}/preview?kind=${kind}`),
  send: (id: string, kind: "einladung" | "erinnerung") => adminCall<{ status: MailInfo["status"]; message: string; url: string | null; request: RequestDetail }>("POST", `/requests/${encodeURIComponent(id)}/send`, { kind }),
  revoke: (id: string) => adminCall<RequestDetail>("POST", `/requests/${encodeURIComponent(id)}/revoke`),
  review: (id: string, vehicleId: string, decisions: Record<string, "uebernommen" | "verworfen">) => adminCall<RequestDetail>("POST", `/requests/${encodeURIComponent(id)}/review`, { vehicleId, decisions }),
  adoptUpload: (id: string, uploadId: string, docId: string) => adminCall<{ docId: string; name: string; mime: string; size: number }>("POST", `/requests/${encodeURIComponent(id)}/uploads/${uploadId}/adopt`, { docId }),
  async downloadUpload(id: string, uploadId: string): Promise<Blob> {
    const res = await fetch(`${API_BASE}/requests/${encodeURIComponent(id)}/uploads/${uploadId}/file`, { credentials: "same-origin", cache: "no-store" });
    if (!res.ok) throw new ApiError(`Download fehlgeschlagen (HTTP ${res.status})`, res.status);
    return res.blob();
  },
};

// ---------- public ----------
export interface PublicVehicle { vehicleId: string; label: string; fields: Partial<FieldModes>; values: IntakeValues; state: RequestVehicle["state"]; savedAt: string; submittedAt: string; uploads: { id: string; kind: FileKind; name: string; size: number }[] }
export interface PublicView { customerName: string; status: RequestStatus; readOnly: boolean; expiresAt: string; maxUploadBytes: number; maxFilesPerKind: number; vehicles: PublicVehicle[] }

export function publicIntake(token: string) {
  const call = async <T,>(method: string, path: string, body?: unknown, raw?: { blob: Blob; name: string }): Promise<T> => {
    const headers: Record<string, string> = { Accept: "application/json", "X-Intake-Token": token };
    let payload: BodyInit | null = null;
    if (raw) { headers["Content-Type"] = raw.blob.type || "application/octet-stream"; headers["X-File-Name"] = encodeURIComponent(raw.name); payload = raw.blob; }
    else if (body !== undefined) { headers["Content-Type"] = "application/json"; payload = JSON.stringify(body); }
    let res: Response;
    try { res = await fetch(`${API_BASE}/public/intake${path}`, { method, headers, body: payload, credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer" }); }
    catch { throw new ApiError("Keine Verbindung. Bitte Internetverbindung prüfen und erneut versuchen.", 0, [], "network"); }
    return parse<T>(res, method);
  };
  const v = (id: string) => encodeURIComponent(id);
  return {
    view: () => call<PublicView>("GET", ""),
    save: (vehicleId: string, values: IntakeValues) => call<PublicView>("POST", `/vehicles/${v(vehicleId)}/save`, { values }),
    submit: (vehicleId: string, values: IntakeValues) => call<PublicView>("POST", `/vehicles/${v(vehicleId)}/submit`, { values }),
    submitAll: (vehicles: Record<string, IntakeValues>) => call<PublicView>("POST", "/submit-all", { vehicles }),
    upload: (vehicleId: string, kind: FileKind, file: File) => call<PublicView>("POST", `/vehicles/${v(vehicleId)}/uploads?kind=${kind}`, undefined, { blob: file, name: file.name }),
    deleteUpload: (uploadId: string) => call<PublicView>("DELETE", `/uploads/${encodeURIComponent(uploadId)}`),
  };
}

export const STATUS_LABEL: Record<RequestStatus, string> = { entwurf: "Entwurf", versendet: "Versendet", teilweise: "Teilweise", abgeschlossen: "Abgeschlossen", abgelaufen: "Abgelaufen", widerrufen: "Widerrufen" };
export const MAIL_STATUS_LABEL: Record<MailInfo["status"], string> = { gesendet: "An Mailserver übergeben", fehlgeschlagen: "Fehlgeschlagen", nicht_konfiguriert: "Nicht versendet – E-Mail nicht eingerichtet" };
