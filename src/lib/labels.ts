import type { CheckItemResult, DtcStatus, DiagPhase, Phase, CheckResult, InventoryKind, Need, Verification, CodingResult, OrderStatus, Priority, TaskStatus, VehicleStatus } from "./types";

export const taskStatusLabel: Record<TaskStatus, string> = {
  zu_pruefen: "Zu prüfen", nicht_erforderlich: "Nicht erforderlich", offen: "Offen",
  in_arbeit: "In Arbeit", wartet: "Wartet", erledigt: "Erledigt",
};
export const priorityLabel: Record<Priority, string> = { niedrig: "Niedrig", mittel: "Mittel", hoch: "Hoch", kritisch: "Kritisch" };
export const vehicleStatusLabel: Record<VehicleStatus, string> = { eingang: "Eingang", in_arbeit: "In Arbeit", wartet: "Wartet", abgeschlossen: "Abgeschlossen" };
export const codingResultLabel: Record<CodingResult, string> = { geplant: "Geplant", erfolgreich: "Erfolgreich", fehlgeschlagen: "Fehlgeschlagen", zurueckgesetzt: "Zurückgesetzt" };
export const orderStatusLabel: Record<OrderStatus, string> = { angefragt: "Angefragt", bestellt: "Bestellt", geliefert: "Geliefert", verbaut: "Verbaut", storniert: "Storniert" };

export const needLabel: Record<Need, string> = { ungeklaert: "Ungeklärt", erforderlich: "Erforderlich", optional: "Optional", nicht_erforderlich: "Nicht erforderlich" };
export const checkResultLabel: Record<CheckResult, string> = { offen: "Offen", bestanden: "Bestanden", nicht_bestanden: "Nicht bestanden" };
export const verificationLabel: Record<Verification, string> = { unverifiziert: "Unverifiziert", teilweise: "Teilweise verifiziert", verifiziert: "Verifiziert", widerlegt: "Widerlegt" };
export const inventoryKindLabel: Record<InventoryKind, string> = { infotainment: "Infotainment", steuergeraet: "Steuergerät", ausstattungscode: "Ausstattungscode", markt: "Markt / Länderversion", sonstiges: "Sonstiges" };

export const phaseLabel: Record<Phase, string> = { bestand: "Bestandsaufnahme", vergleich: "Vergleich Ist/Soll", recherche: "Recherche", plan: "Arbeitsplan", durchfuehrung: "Durchführung", funktionspruefung: "Funktionsprüfung", abschluss: "Abschluss" };
export const PHASES = Object.keys(phaseLabel) as Phase[];
export const dtcStatusLabel: Record<DtcStatus, string> = { aktiv: "Aktiv", passiv: "Passiv / sporadisch", geloescht: "Gelöscht", unbekannt: "Unbekannt" };
export const diagPhaseLabel: Record<DiagPhase, string> = { vorher: "Vorher", nachher: "Nachher" };
export const checkItemLabel: Record<CheckItemResult, string> = { offen: "Offen", ok: "OK", nicht_ok: "Nicht OK", nicht_anwendbar: "Nicht anwendbar" };

export const toOptions = <K extends string>(r: Record<K, string>) =>
  (Object.keys(r) as K[]).map((value) => ({ value, label: r[value] }));

export const eur = (n: number) => new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(n);
export const num = (n: number, d = 1) => new Intl.NumberFormat("de-DE", { maximumFractionDigits: d }).format(n);
export const date = (iso: string) => (iso ? new Intl.DateTimeFormat("de-DE", { dateStyle: "medium" }).format(new Date(iso)) : "–");
export const dateTime = (iso: string) => new Intl.DateTimeFormat("de-DE", { dateStyle: "short", timeStyle: "short" }).format(new Date(iso));
