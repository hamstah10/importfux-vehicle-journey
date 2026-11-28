import type { CodingResult, OrderStatus, Priority, TaskStatus, VehicleStatus } from "./types";

export const taskStatusLabel: Record<TaskStatus, string> = {
  zu_pruefen: "Zu prüfen", nicht_erforderlich: "Nicht erforderlich", offen: "Offen",
  in_arbeit: "In Arbeit", wartet: "Wartet", erledigt: "Erledigt",
};
export const priorityLabel: Record<Priority, string> = { niedrig: "Niedrig", mittel: "Mittel", hoch: "Hoch", kritisch: "Kritisch" };
export const vehicleStatusLabel: Record<VehicleStatus, string> = { eingang: "Eingang", in_arbeit: "In Arbeit", wartet: "Wartet", abgeschlossen: "Abgeschlossen" };
export const codingResultLabel: Record<CodingResult, string> = { geplant: "Geplant", erfolgreich: "Erfolgreich", fehlgeschlagen: "Fehlgeschlagen", zurueckgesetzt: "Zurückgesetzt" };
export const orderStatusLabel: Record<OrderStatus, string> = { angefragt: "Angefragt", bestellt: "Bestellt", geliefert: "Geliefert", verbaut: "Verbaut", storniert: "Storniert" };

export const toOptions = <K extends string>(r: Record<K, string>) =>
  (Object.keys(r) as K[]).map((value) => ({ value, label: r[value] }));

export const eur = (n: number) => new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(n);
export const num = (n: number, d = 1) => new Intl.NumberFormat("de-DE", { maximumFractionDigits: d }).format(n);
export const date = (iso: string) => (iso ? new Intl.DateTimeFormat("de-DE", { dateStyle: "medium" }).format(new Date(iso)) : "–");
export const dateTime = (iso: string) => new Intl.DateTimeFormat("de-DE", { dateStyle: "short", timeStyle: "short" }).format(new Date(iso));
