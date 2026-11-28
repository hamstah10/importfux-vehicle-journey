export type TaskStatus = "zu_pruefen" | "nicht_erforderlich" | "offen" | "in_arbeit" | "wartet" | "erledigt";
export type Priority = "niedrig" | "mittel" | "hoch" | "kritisch";
export type VehicleStatus = "eingang" | "in_arbeit" | "wartet" | "abgeschlossen";
export type CodingResult = "geplant" | "erfolgreich" | "fehlgeschlagen" | "zurueckgesetzt";
export type Need = "ungeklaert" | "erforderlich" | "optional" | "nicht_erforderlich";
export type CheckResult = "offen" | "bestanden" | "nicht_bestanden";
export type Verification = "unverifiziert" | "teilweise" | "verifiziert" | "widerlegt";
export type InventoryKind = "infotainment" | "steuergeraet" | "ausstattungscode" | "markt" | "sonstiges";
export type OrderStatus = "angefragt" | "bestellt" | "geliefert" | "verbaut" | "storniert";

export interface Vehicle {
  id: string; brand: string; model: string; modelNote: string; chassis: string;
  year: number | null; vin: string; originCountry: string; targetCountry: string;
  status: VehicleStatus; mileage: number | null; notes: string; createdAt: string; updatedAt: string;
}
export interface Task {
  id: string; vehicleId: string; title: string; category: string; status: TaskStatus;
  priority: Priority; notes: string; sources: string; plannedHours: number | null;
  actualHours: number | null; cost: number | null; dependsOn: string[];
  parentId: string | null; isFinalCheck: boolean; checkResult: CheckResult;
}
export interface Coding {
  id: string; vehicleId: string; ecu: string; tool: string; originalValue: string;
  targetValue: string; backup: string; result: CodingResult; date: string; notes: string;
}
export interface Part {
  id: string; vehicleId: string; name: string; oemNumber: string; supplier: string;
  orderStatus: OrderStatus; quantity: number; unitCost: number | null; notes: string;
}
export interface CostEntry { id: string; vehicleId: string; label: string; category: string; amount: number; date: string; }
export interface DocMeta { id: string; vehicleId: string; name: string; mime: string; size: number; addedAt: string; }
export interface HistoryEntry { id: string; vehicleId: string; at: string; text: string; }
export interface KnowledgeEntry { id: string; title: string; category: string; content: string; sources: string; tags: string; updatedAt: string; }
export interface TemplateTask { title: string; category: string; priority: Priority; plannedHours: number | null; notes: string; }
export interface Template { id: string; name: string; description: string; tasks: TemplateTask[]; }
export interface Settings { categories: string[]; countries: string[]; defaultTargetCountry: string; }

export interface MatrixItem {
  id: string; vehicleId: string; system: string; current: string; target: string; need: Need;
  status: TaskStatus; source: string; evidence: string; taskIds: string[];
}
export interface InventoryItem {
  id: string; vehicleId: string; kind: InventoryKind; label: string; hardware: string; software: string; code: string; notes: string;
}
export interface BeforeAfter {
  id: string; vehicleId: string; system: string; before: string; after: string; beforeDocId: string; afterDocId: string; date: string;
}
export interface ResearchNote {
  id: string; vehicleId: string; taskId: string; title: string; url: string; date: string; verification: Verification; content: string;
}
export interface ToolEntry { id: string; name: string; manufacturer: string; purpose: string; version: string; license: string; notes: string; }

export interface AppData {
  vehicles: Vehicle[]; tasks: Task[]; codings: Coding[]; parts: Part[]; costs: CostEntry[];
  docs: DocMeta[]; history: HistoryEntry[]; knowledge: KnowledgeEntry[]; templates: Template[]; settings: Settings;
  matrix: MatrixItem[]; inventory: InventoryItem[]; beforeAfter: BeforeAfter[]; research: ResearchNote[]; tools: ToolEntry[];
}
