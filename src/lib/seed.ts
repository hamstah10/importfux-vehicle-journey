import type { AppData, Task, Vehicle } from "./types";

export const SEED_CHECKS = ["Infotainment", "Navigation", "Radiofrequenzen", "Ländercodierung", "Beleuchtung", "Kombiinstrument", "Telematik", "Zulassung", "Abschlussdiagnose"];
const T0 = "2026-01-01T00:00:00.000Z";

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
    plannedHours: null, actualHours: null, cost: null,
    dependsOn: c === "Abschlussdiagnose" ? SEED_CHECKS.slice(0, 8).map((_, j) => `${veh.id}-t${j}`) : [],
  })));
  return {
    vehicles, tasks, codings: [], parts: [], costs: [], docs: [],
    history: vehicles.map((veh) => ({ id: `${veh.id}-h0`, vehicleId: veh.id, at: T0, text: "Fahrzeugakte angelegt (Startdaten)" })),
    knowledge: [],
    templates: [{ id: "tpl-standard", name: "Standard-Umrüstung Deutschland", description: "Prüfpositionen für die Umrüstung auf den deutschen Markt",
      tasks: SEED_CHECKS.map((c) => ({ title: `${c} prüfen`, category: c, priority: "mittel" as const, plannedHours: null, notes: "" })) }],
    settings: { categories: [...SEED_CHECKS, "Sonstiges"], countries: ["Deutschland", "Österreich", "Schweiz", "USA", "Kanada", "Japan", "VAE", "Großbritannien"], defaultTargetCountry: "Deutschland" },
  };
}
