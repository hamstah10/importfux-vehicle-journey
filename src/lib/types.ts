export type TaskStatus = "zu_pruefen" | "nicht_erforderlich" | "offen" | "in_arbeit" | "wartet" | "erledigt";
export type Priority = "niedrig" | "mittel" | "hoch" | "kritisch";
export type VehicleStatus = "eingang" | "in_arbeit" | "wartet" | "abgeschlossen";
export type CodingResult = "geplant" | "erfolgreich" | "fehlgeschlagen" | "zurueckgesetzt";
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

export interface AppData {
  vehicles: Vehicle[]; tasks: Task[]; codings: Coding[]; parts: Part[]; costs: CostEntry[];
  docs: DocMeta[]; history: HistoryEntry[]; knowledge: KnowledgeEntry[]; templates: Template[]; settings: Settings;
}
