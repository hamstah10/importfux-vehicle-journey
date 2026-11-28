import type { AppData, MatrixItem, Task, ToolEntry, Vehicle } from "./types";

export const SEED_CHECKS = ["Infotainment", "Navigation", "Radiofrequenzen", "Ländercodierung", "Beleuchtung", "Kombiinstrument", "Telematik", "Zulassung", "Abschlussdiagnose"];
const T0 = "2026-01-01T00:00:00.000Z";

export const SEED_TOOLS: ToolEntry[] = ["ODIS", "Xentry", "DTS Monaco", "E-Sys", "ISTA", "VCDS", "ScanDoc"].map((name) => ({
  id: `tool-${name.toLowerCase().replace(/\s+/g, "-")}`, name, manufacturer: "", purpose: "", version: "", license: "",
  notes: "Beispiel-Eintrag – Kompatibilität und Einsatzbereich nicht verifiziert.",
}));

export function seedMatrix(vehicleId: string, systems: string[] = SEED_CHECKS, taskIdFor?: (i: number) => string): MatrixItem[] {
  return systems.map((system, i) => ({ id: `${vehicleId}-m${i}`, vehicleId, system, current: "", target: "", need: "ungeklaert",
    status: "zu_pruefen", source: "", evidence: "", taskIds: taskIdFor ? [taskIdFor(i)] : [] }));
}

export const SEED_VEHICLE_IDS = ["v-bmw-760", "v-mb-s560", "v-mb-a35", "v-audi-q8"];

function v(id: string, brand: string, model: string, year: number, chassis: string, modelNote: string): Vehicle {
  return { id, brand, model, year, chassis, modelNote, vin: "", originCountry: "", targetCountry: "Deutschland",
    status: "eingang", mileage: null, notes: "", createdAt: T0, updatedAt: T0 };
}

export function seedData(): AppData {
  const vehicles = [
    v("v-bmw-760", "BMW", "760 XI", 2023, "G70", "Vermutlich 760i xDrive (G70) – unbestätigt"),
    v("v-mb-s560", "Mercedes-Benz", "S-Klasse 560 AMG", 2018, "W222", "Vermutlich W222 – unbestätigt"),
    v("v-mb-a35", "Mercedes-Benz", "A-Klasse 35 AMG", 2025, "", "W177 oder V177 – ungeklärt"),
    v("v-audi-q8", "Audi", "Q8 Prestige", 2019, "4M", "Plattform 4M"),
  ];
  const tasks: Task[] = vehicles.flatMap((veh) => SEED_CHECKS.map((c, i) => ({
    id: `${veh.id}-t${i}`, vehicleId: veh.id, title: `${c} prüfen`, category: c, status: "zu_pruefen" as const,
    priority: c === "Zulassung" ? ("hoch" as const) : ("mittel" as const), notes: "", sources: "",
    plannedHours: null, actualHours: null, cost: null, parentId: null,
    isFinalCheck: c === "Abschlussdiagnose", checkResult: "offen" as const,
    dependsOn: c === "Abschlussdiagnose" ? SEED_CHECKS.slice(0, 8).map((_, j) => `${veh.id}-t${j}`) : [],
  })));
  return {
    vehicles, tasks, codings: [], parts: [], costs: [], docs: [],
    history: vehicles.map((veh) => ({ id: `${veh.id}-h0`, vehicleId: veh.id, at: T0, text: "Fahrzeugakte angelegt (Startdaten)" })),
    knowledge: [],
    matrix: vehicles.flatMap((veh) => seedMatrix(veh.id, SEED_CHECKS, (i) => `${veh.id}-t${i}`)),
    inventory: [], beforeAfter: [], research: [], tools: SEED_TOOLS,
    templates: [{ id: "tpl-standard", name: "Standard-Umrüstung Deutschland", description: "Prüfpositionen für die Umrüstung auf den deutschen Markt",
      tasks: SEED_CHECKS.map((c) => ({ title: `${c} prüfen`, category: c, priority: "mittel" as const, plannedHours: null, notes: "" })) }],
    settings: { categories: [...SEED_CHECKS, "Sonstiges"], countries: ["Deutschland", "Österreich", "Schweiz", "USA", "Kanada", "Japan", "VAE", "Großbritannien"], defaultTargetCountry: "Deutschland" },
  };
}
