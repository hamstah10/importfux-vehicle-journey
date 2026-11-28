import type { InventoryItem, InventoryKind, Vehicle } from "./types";

/** External vehicle-data requests ("Erfassung"): field catalogue, validation, progress and adoption mapping.
 *  The backend mirrors the rules in backend/src/Intake/IntakeFields.php – keep both in sync. */
export const INTAKE_FIELD_KEYS = ["vin", "mileage", "firstRegistration", "modelYear", "engine", "originCountry", "originalMarket", "equipment", "infotainment", "licensePlate", "remarks", "photos", "documents"] as const;
export type IntakeFieldKey = (typeof INTAKE_FIELD_KEYS)[number];
export type FieldMode = "aus" | "optional" | "pflicht";
export type FieldModes = Record<IntakeFieldKey, FieldMode>;
export type FileKind = "foto" | "dokument";

export interface IntakeFieldDef { key: IntakeFieldKey; label: string; hint: string; kind: "text" | "textarea" | "vin" | "mileage" | "month" | "year" | "files"; max: number }
export const INTAKE_FIELDS: IntakeFieldDef[] = [
  { key: "vin", label: "Fahrgestellnummer (VIN)", hint: "17 Zeichen, z. B. im Fahrzeugschein oder unten an der Windschutzscheibe", kind: "vin", max: 17 },
  { key: "mileage", label: "Kilometerstand", hint: "Aktueller Stand laut Tacho", kind: "mileage", max: 9 },
  { key: "firstRegistration", label: "Erstzulassung", hint: "Monat und Jahr", kind: "month", max: 10 },
  { key: "modelYear", label: "Modelljahr", hint: "z. B. 2023", kind: "year", max: 4 },
  { key: "engine", label: "Motor", hint: "z. B. Hubraum, Leistung oder Motorbezeichnung", kind: "text", max: 200 },
  { key: "originCountry", label: "Herkunftsland", hint: "Land, aus dem das Fahrzeug importiert wird", kind: "text", max: 100 },
  { key: "originalMarket", label: "Originalmarkt", hint: "Für welchen Markt das Fahrzeug gebaut wurde, falls bekannt", kind: "text", max: 100 },
  { key: "equipment", label: "Ausstattung", hint: "Besondere Ausstattung, Pakete, Optionen", kind: "textarea", max: 4000 },
  { key: "infotainment", label: "Infotainment / Navigation", hint: "z. B. Systembezeichnung, Bildschirm, Sprache", kind: "textarea", max: 4000 },
  { key: "licensePlate", label: "Kennzeichen", hint: "Falls vorhanden", kind: "text", max: 20 },
  { key: "remarks", label: "Bemerkungen", hint: "Alles, was wir sonst wissen sollten", kind: "textarea", max: 4000 },
  { key: "photos", label: "Fotos", hint: "JPG, PNG, WebP oder HEIC", kind: "files", max: 0 },
  { key: "documents", label: "Dokumente", hint: "PDF oder Bild, z. B. Fahrzeugschein, Rechnung", kind: "files", max: 0 },
];
export const fieldDef = (k: IntakeFieldKey) => INTAKE_FIELDS.find((f) => f.key === k)!;

export const DEFAULT_FIELD_MODES: FieldModes = {
  vin: "pflicht", mileage: "pflicht", firstRegistration: "optional", modelYear: "optional", engine: "optional", originCountry: "optional",
  originalMarket: "optional", equipment: "optional", infotainment: "optional", licensePlate: "optional", remarks: "optional", photos: "optional", documents: "optional",
};

export interface IntakeSettings { expiryDays: number; inviteSubject: string; inviteBody: string; reminderSubject: string; reminderBody: string; defaultFields: FieldModes }
export const DEFAULT_INTAKE: IntakeSettings = {
  expiryDays: 14,
  inviteSubject: "Fahrzeugdaten für Ihre Umrüstung – bitte ergänzen",
  inviteBody: `Guten Tag {{name}},

für die Vorbereitung der Umrüstung benötigen wir einige Angaben zu folgenden Fahrzeugen:
{{fahrzeuge}}

Bitte tragen Sie die Daten über diesen persönlichen Link ein. Ein Konto ist nicht nötig, und Sie können zwischenspeichern und später weitermachen:
{{link}}

Der Link ist gültig bis {{ablaufdatum}}. Bitte geben Sie ihn nicht weiter.

Vielen Dank und freundliche Grüße
Ihr ImportFUX-Team`,
  reminderSubject: "Erinnerung: Fahrzeugdaten noch offen",
  reminderBody: `Guten Tag {{name}},

uns fehlen noch Angaben zu folgenden Fahrzeugen:
{{fahrzeuge}}

Hier ist Ihr neuer persönlicher Link (frühere Links sind nicht mehr gültig):
{{link}}

Der Link ist gültig bis {{ablaufdatum}}.

Vielen Dank und freundliche Grüße
Ihr ImportFUX-Team`,
  defaultFields: DEFAULT_FIELD_MODES,
};
export const TEMPLATE_PLACEHOLDERS = ["{{name}}", "{{firma}}", "{{fahrzeuge}}", "{{link}}", "{{ablaufdatum}}"];
export const MIN_EXPIRY_DAYS = 1;
export const MAX_EXPIRY_DAYS = 90;

export function normFieldModes(v: unknown): FieldModes {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const out = { ...DEFAULT_FIELD_MODES };
  for (const k of INTAKE_FIELD_KEYS) { const m = o[k]; if (m === "aus" || m === "optional" || m === "pflicht") out[k] = m; }
  return out;
}
export function normIntake(v: unknown): IntakeSettings {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const s = (k: keyof IntakeSettings) => (typeof o[k] === "string" ? (o[k] as string) : (DEFAULT_INTAKE[k] as string));
  const d = typeof o["expiryDays"] === "number" && Number.isInteger(o["expiryDays"]) ? (o["expiryDays"] as number) : DEFAULT_INTAKE.expiryDays;
  return { expiryDays: Math.min(MAX_EXPIRY_DAYS, Math.max(MIN_EXPIRY_DAYS, d)), inviteSubject: s("inviteSubject"), inviteBody: s("inviteBody"),
    reminderSubject: s("reminderSubject"), reminderBody: s("reminderBody"), defaultFields: normFieldModes(o["defaultFields"]) };
}

export function renderTemplate(tpl: string, vars: Record<string, string>): string {
  return tpl.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (m, k: string) => (k in vars ? vars[k]! : m));
}
export const vehicleLabel = (v: Pick<Vehicle, "brand" | "model" | "year">) => [v.brand, v.model, v.year ?? ""].join(" ").replace(/\s+/g, " ").trim();

/** Values the customer entered for one vehicle. All strings; mileageUnit is "km" | "mi". */
export type IntakeValues = Partial<Record<Exclude<IntakeFieldKey, "photos" | "documents"> | "mileageUnit", string>>;
export const VALUE_KEYS = ["vin", "mileage", "mileageUnit", "firstRegistration", "modelYear", "engine", "originCountry", "originalMarket", "equipment", "infotainment", "licensePlate", "remarks"] as const;

const VIN_RE = /^[A-HJ-NPR-Z0-9]{17}$/;
/**
 * Validates entered values. `final` additionally enforces required fields (on submit; saving a draft allows gaps).
 * Returns field → German error message.
 */
export function validateIntake(values: IntakeValues, modes: FieldModes, files: Record<FileKind, number>, final: boolean, now = new Date()): Record<string, string> {
  const e: Record<string, string> = {};
  const year = now.getFullYear();
  for (const k of Object.keys(values)) {
    const base = (k === "mileageUnit" ? "mileage" : k) as IntakeFieldKey;
    if (!(VALUE_KEYS as readonly string[]).includes(k) || modes[base] === "aus" || modes[base] === undefined) e[k] = "Dieses Feld ist nicht freigegeben.";
  }
  const val = (k: keyof IntakeValues) => (values[k] ?? "").trim();
  for (const f of INTAKE_FIELDS) {
    if (modes[f.key] === "aus" || f.kind === "files") continue;
    const v = val(f.key as keyof IntakeValues);
    if (!v) continue;
    if (f.kind === "vin" && !VIN_RE.test(v.toUpperCase())) e[f.key] = "Die VIN hat 17 Zeichen (Buchstaben und Ziffern, ohne I, O und Q).";
    else if (f.kind === "mileage") {
      if (!/^\d{1,7}$/.test(v)) e[f.key] = "Bitte nur ganze Zahlen ohne Punkt eingeben.";
      else if (val("mileageUnit") !== "km" && val("mileageUnit") !== "mi") e[f.key] = "Bitte km oder Meilen auswählen.";
    } else if (f.kind === "month") {
      const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(v);
      const y = m ? Number(m[1]) : 0; const mo = m ? Number(m[2]) : 0;
      if (!m || mo < 1 || mo > 12 || y < 1950 || y > year + 1) e[f.key] = "Bitte Monat und Jahr angeben.";
    } else if (f.kind === "year") {
      if (!/^\d{4}$/.test(v) || Number(v) < 1950 || Number(v) > year + 2) e[f.key] = `Bitte ein Jahr zwischen 1950 und ${year + 2} angeben.`;
    } else if (v.length > f.max) e[f.key] = `Höchstens ${f.max} Zeichen.`;
  }
  if (final) for (const f of INTAKE_FIELDS) {
    if (modes[f.key] !== "pflicht" || e[f.key]) continue;
    const filled = f.kind === "files" ? (files[f.key === "photos" ? "foto" : "dokument"] ?? 0) > 0 : val(f.key as keyof IntakeValues) !== "";
    if (!filled) e[f.key] = f.kind === "files" ? "Bitte mindestens eine Datei hochladen." : "Pflichtfeld";
  }
  return e;
}

/** Progress over all released fields (required + optional). */
export function intakeProgress(values: IntakeValues, modes: FieldModes, files: Record<FileKind, number>) {
  let total = 0; let filled = 0; let requiredMissing = 0;
  for (const f of INTAKE_FIELDS) {
    if (modes[f.key] === "aus") continue;
    total++;
    const ok = f.kind === "files" ? (files[f.key === "photos" ? "foto" : "dokument"] ?? 0) > 0 : (values[f.key as keyof IntakeValues] ?? "").trim() !== "";
    if (ok) filled++; else if (modes[f.key] === "pflicht") requiredMissing++;
  }
  return { total, filled, requiredMissing, percent: total ? Math.round((filled / total) * 100) : 0 };
}

export const mileageToKm = (value: string, unit: string): number | null => {
  if (!/^\d{1,7}$/.test(value.trim())) return null;
  const n = Number(value.trim());
  return unit === "mi" ? Math.round(n * 1.609344) : n;
};

export type AdoptTarget = { kind: "vehicle"; key: "vin" | "mileage" | "year" | "originCountry" } | { kind: "inventory"; invKind: InventoryKind; label: string } | { kind: "notes" };
export interface AdoptRow { field: IntakeFieldKey; label: string; current: string; proposed: string; target: AdoptTarget; same: boolean }
const INVENTORY_TARGET: Partial<Record<IntakeFieldKey, { invKind: InventoryKind; label: string }>> = {
  firstRegistration: { invKind: "sonstiges", label: "Erstzulassung (Kundenangabe)" },
  engine: { invKind: "sonstiges", label: "Motor (Kundenangabe)" },
  originalMarket: { invKind: "markt", label: "Originalmarkt (Kundenangabe)" },
  equipment: { invKind: "sonstiges", label: "Ausstattung (Kundenangabe)" },
  infotainment: { invKind: "infotainment", label: "Infotainment (Kundenangabe)" },
  licensePlate: { invKind: "sonstiges", label: "Kennzeichen (Kundenangabe)" },
};

/** Diff rows: what the customer proposes vs. what the vehicle file currently holds, and where adoption would write. */
export function adoptionRows(vehicle: Vehicle, inventory: InventoryItem[], values: IntakeValues): AdoptRow[] {
  const rows: AdoptRow[] = [];
  const push = (field: IntakeFieldKey, current: string, proposed: string, target: AdoptTarget) => {
    if (!proposed.trim()) return;
    rows.push({ field, label: fieldDef(field).label, current, proposed, target, same: current.trim() === proposed.trim() });
  };
  const v = (k: keyof IntakeValues) => (values[k] ?? "").trim();
  push("vin", vehicle.vin, v("vin").toUpperCase(), { kind: "vehicle", key: "vin" });
  if (v("mileage")) {
    const km = mileageToKm(v("mileage"), v("mileageUnit"));
    push("mileage", vehicle.mileage === null ? "" : String(vehicle.mileage), km === null ? "" : String(km), { kind: "vehicle", key: "mileage" });
    const last = rows[rows.length - 1];
    if (last && last.field === "mileage" && v("mileageUnit") === "mi") last.proposed = `${km} (aus ${v("mileage")} mi umgerechnet)`, last.same = String(vehicle.mileage ?? "") === String(km);
  }
  push("modelYear", vehicle.year === null ? "" : String(vehicle.year), v("modelYear"), { kind: "vehicle", key: "year" });
  push("originCountry", vehicle.originCountry, v("originCountry"), { kind: "vehicle", key: "originCountry" });
  for (const [field, t] of Object.entries(INVENTORY_TARGET) as [IntakeFieldKey, { invKind: InventoryKind; label: string }][]) {
    const cur = inventory.find((i) => i.vehicleId === vehicle.id && i.label === t.label);
    push(field, cur?.notes ?? "", v(field as keyof IntakeValues), { kind: "inventory", ...t });
  }
  push("remarks", "", v("remarks"), { kind: "notes" });
  return rows;
}
