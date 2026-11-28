import type { AppData } from "./types";

export const CONTEXT_KEYS = [
  { key: "vehicle", label: "Fahrzeugdaten" }, { key: "tasks", label: "Aufgaben" }, { key: "matrix", label: "Umrüstungsmatrix" },
  { key: "diagnostics", label: "Diagnose" }, { key: "sources", label: "Quellen" }, { key: "knowledge", label: "Wissensdatenbank" },
] as const;
export type ContextKey = (typeof CONTEXT_KEYS)[number]["key"];
const VEHICLE_KEYS: ContextKey[] = ["vehicle", "tasks", "matrix", "diagnostics", "sources"];

/** Builds only the explicitly selected context. Unknown values stay empty strings (= unbekannt). */
export function buildContext(data: AppData, vehicleId: string, keys: ContextKey[]): Record<string, unknown> {
  const ctx: Record<string, unknown> = {};
  const v = data.vehicles.find((x) => x.id === vehicleId);
  const sel = new Set(keys.filter((k) => v || !VEHICLE_KEYS.includes(k)));
  if (v && sel.has("vehicle")) {
    ctx["vehicle"] = { brand: v.brand, model: v.model, year: v.year, chassis: v.chassis, modelNote: v.modelNote, vin: v.vin, originCountry: v.originCountry, targetCountry: v.targetCountry, mileageKm: v.mileage,
      inventory: data.inventory.filter((i) => i.vehicleId === v.id).map(({ kind, label, hardware, software, code }) => ({ kind, label, hardware, software, code })) };
  }
  if (v && sel.has("tasks")) ctx["tasks"] = data.tasks.filter((t) => t.vehicleId === v.id).map(({ title, category, status, priority, notes }) => ({ title, category, status, priority, notes }));
  if (v && sel.has("matrix")) ctx["matrix"] = data.matrix.filter((m) => m.vehicleId === v.id).map(({ system, current, target, need, status, source }) => ({ system, current, target, need, status, source }));
  if (v && sel.has("diagnostics")) ctx["diagnostics"] = {
    dtcs: data.dtcs.filter((d) => d.vehicleId === v.id).map(({ code, phase, ecu, status, description }) => ({ code, phase, ecu, status, description })),
    codings: data.codings.filter((c) => c.vehicleId === v.id).map(({ ecu, tool, result }) => ({ ecu, tool, result })),
  };
  if (v && sel.has("sources")) ctx["sources"] = data.research.filter((r) => r.vehicleId === v.id).map(({ title, url, verification, content }) => ({ title, url, verification, content }));
  if (sel.has("knowledge")) ctx["knowledge"] = data.knowledge.map(({ title, category, content, sources }) => ({ title, category, content, sources }));
  return ctx;
}
