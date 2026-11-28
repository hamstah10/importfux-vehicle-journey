import type { z } from "zod";
import type { IntegrationSettings } from "@/lib/types";
import { isApiMode, API_BASE } from "@/lib/mode";
import { getCsrfToken } from "./api";
import { aiChatResponse, healthResponse, vinDecodeResponse, type AiChatRequest } from "./contracts";

export type BackendErrorKind = "not_configured" | "disabled" | "invalid_url" | "network" | "timeout" | "http" | "invalid_response";

export class BackendError extends Error {
  constructor(public kind: BackendErrorKind, message: string, public status?: number) { super(message); this.name = "BackendError"; }
}

export function validateBaseUrl(url: string): string | null {
  const u = url.trim();
  if (!u) return "Keine Backend-URL eingetragen.";
  try {
    const parsed = new URL(u);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return "Nur http:// oder https:// erlaubt.";
    if (parsed.username || parsed.password) return "Zugangsdaten gehören nicht in die URL.";
    return null;
  } catch { return "Ungültige URL."; }
}

export type IntegrationState = "nicht_konfiguriert" | "deaktiviert" | "konfiguriert";
export function serviceState(s: IntegrationSettings, service: "ai" | "vin"): IntegrationState {
  if (!isApiMode() && validateBaseUrl(s.backendBaseUrl)) return "nicht_konfiguriert";
  return (service === "ai" ? s.aiEnabled : s.vinEnabled) ? "konfiguriert" : "deaktiviert";
}

/**
 * Calls the own backend proxy. Authentication is handled by the backend session (cookie, credentials: "include");
 * no API keys are stored or sent from the frontend. Only ever called from an explicit user action.
 */
async function call<T extends z.ZodTypeAny>(s: IntegrationSettings, path: string, init: RequestInit, schema: T, timeoutMs = 30000): Promise<z.infer<T>> {
  // Server mode: same-origin API with session cookie + CSRF header. Demo mode: configured external base URL.
  const api = isApiMode();
  const err = api ? null : validateBaseUrl(s.backendBaseUrl);
  if (err) throw new BackendError(s.backendBaseUrl ? "invalid_url" : "not_configured", err);
  const url = api ? API_BASE + path.replace(/^\/api/, "") : s.backendBaseUrl.trim().replace(/\/+$/, "") + path;
  const csrf: Record<string, string> = api && init.method !== "GET" ? { "X-CSRF-Token": getCsrfToken() } : {};
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(url, { ...init, credentials: api ? "same-origin" : "include", signal: ctrl.signal, headers: { ...csrf, Accept: "application/json", ...(init.body ? { "Content-Type": "application/json" } : {}) } });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw new BackendError("timeout", `Zeitüberschreitung nach ${timeoutMs / 1000} s.`);
    throw new BackendError("network", "Backend nicht erreichbar (Netzwerk, CORS oder Zertifikat prüfen).");
  } finally { clearTimeout(timer); }
  if (!res.ok) {
    const hint = res.status === 401 || res.status === 403 ? " – Anmeldung am Backend erforderlich." : res.status === 503 ? " – Provider auf dem Server nicht konfiguriert." : res.status === 404 ? " – Endpunkt nicht vorhanden." : res.status >= 500 ? " – Fehler im Backend." : "";
    throw new BackendError("http", `HTTP ${res.status}${hint}`, res.status);
  }
  let json: unknown;
  try { json = await res.json(); } catch { throw new BackendError("invalid_response", "Antwort ist kein gültiges JSON."); }
  const parsed = schema.safeParse(json);
  if (!parsed.success) throw new BackendError("invalid_response", "Antwort entspricht nicht dem vereinbarten Vertrag.");
  return parsed.data;
}

export const backend = {
  health: (s: IntegrationSettings) => call(s, "/api/health", { method: "GET" }, healthResponse, 10000),
  aiChat: (s: IntegrationSettings, req: AiChatRequest) => {
    if (serviceState(s, "ai") === "deaktiviert") throw new BackendError("disabled", "KI-Integration ist in den Einstellungen deaktiviert.");
    return call(s, "/api/ai/chat", { method: "POST", body: JSON.stringify(req) }, aiChatResponse, 90000);
  },
  vinDecode: (s: IntegrationSettings, vin: string) => {
    if (serviceState(s, "vin") === "deaktiviert") throw new BackendError("disabled", "VIN-Decoder ist in den Einstellungen deaktiviert.");
    return call(s, "/api/vin/decode", { method: "POST", body: JSON.stringify({ vin }) }, vinDecodeResponse, 20000);
  },
};

export const errorMessage = (e: unknown) => (e instanceof BackendError ? e.message : "Unerwarteter Fehler bei der Anfrage.");
