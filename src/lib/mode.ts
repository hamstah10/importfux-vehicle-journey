/**
 * Data mode, fixed at build time:
 *  - "demo" (default): local browser demo, data in localStorage/IndexedDB.
 *  - "api": self-hosted Symfony backend, same-origin under VITE_API_BASE (default "/api"). No local fallback.
 */
export type DataMode = "demo" | "api";
const env = import.meta.env as Record<string, string | undefined>;
export const DATA_MODE: DataMode = env["VITE_DATA_MODE"] === "api" ? "api" : "demo";
export const isApiMode = () => DATA_MODE === "api";

/** Returns an error text when the configured API base is not a same-origin path. */
export function apiBaseError(base: string): string | null {
  if (!base.startsWith("/") || base.startsWith("//")) return "VITE_API_BASE muss ein Pfad auf derselben Domain sein (z. B. /api).";
  if (/[?#\s]/.test(base)) return "VITE_API_BASE darf keine Query, kein Fragment und keine Leerzeichen enthalten.";
  return null;
}
export const API_BASE = (env["VITE_API_BASE"] ?? "/api").replace(/\/+$/, "") || "/api";
