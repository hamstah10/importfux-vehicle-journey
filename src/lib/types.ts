import type { IntakeSettings } from "./intake";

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
  /** Assigned customer ("" = none). */
  customerId: string;
}
export interface Customer { id: string; name: string; company: string; email: string; phone: string; notes: string; createdAt: string; updatedAt: string; }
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
export interface Settings { categories: string[]; countries: string[]; defaultTargetCountry: string; marketRegions: string[]; integration: IntegrationSettings; intake: IntakeSettings; }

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
export type Phase = "bestand" | "vergleich" | "recherche" | "plan" | "durchfuehrung" | "funktionspruefung" | "abschluss";
export type DiagPhase = "vorher" | "nachher";
export type DtcStatus = "aktiv" | "passiv" | "geloescht" | "unbekannt";
export type CheckItemResult = "offen" | "ok" | "nicht_ok" | "nicht_anwendbar";
export interface Workspace {
  vehicleId: string; phase: Phase; checks: Record<string, boolean>; planConfirmed: boolean; planConfirmedAt: string; notes: Record<string, string>;
}
export interface ResearchApproach { topic: string; searchTerms: string; notes: string; }
export interface ResearchTemplate { id: string; name: string; vehicleId: string; description: string; approaches: ResearchApproach[]; }
export interface MarketEntry { id: string; region: string; area: string; content: string; source: string; validUntil: string; verification: Verification; }
export interface DiagSession { id: string; vehicleId: string; phase: DiagPhase; date: string; tool: string; fileName: string; docId: string; excerpt: string; notes: string; }
export interface Dtc { id: string; vehicleId: string; sessionId: string; phase: DiagPhase; code: string; description: string; ecu: string; status: DtcStatus; }
export interface CheckItem { id: string; vehicleId: string; area: string; item: string; result: CheckItemResult; note: string; }
export type DraftType = "task" | "matrix" | "knowledge";
export interface AiDraft { id: string; type: DraftType; data: Record<string, string>; status: "offen" | "uebernommen" | "verworfen"; }
export interface AiSource { title: string; url: string; }
export interface ChatMessage {
  id: string; role: "user" | "assistant" | "error"; content: string; at: string; contextKeys: string[]; template: string;
  sources: AiSource[]; uncertainty: string; missingInfo: string[]; drafts: AiDraft[];
}
export interface ChatThread { id: string; vehicleId: string; messages: ChatMessage[]; }
export interface VinDecodeRecord { id: string; vehicleId: string; vin: string; provider: string; decodedAt: string; fields: Record<string, string>; appliedFields: string[]; appliedAt: string; }
export interface IntegrationSettings { backendBaseUrl: string; aiEnabled: boolean; vinEnabled: boolean; lastTestAt: string; lastTestOk: boolean | null; lastTestMessage: string; }
export interface ToolEntry { id: string; name: string; manufacturer: string; purpose: string; version: string; license: string; notes: string; }

export interface AppData {
  vehicles: Vehicle[]; tasks: Task[]; codings: Coding[]; parts: Part[]; costs: CostEntry[];
  docs: DocMeta[]; history: HistoryEntry[]; knowledge: KnowledgeEntry[]; templates: Template[]; settings: Settings;
  matrix: MatrixItem[]; inventory: InventoryItem[]; beforeAfter: BeforeAfter[]; research: ResearchNote[]; tools: ToolEntry[];
  workspaces: Workspace[]; researchTemplates: ResearchTemplate[]; markets: MarketEntry[]; diagSessions: DiagSession[]; dtcs: Dtc[]; checklist: CheckItem[];
  chats: ChatThread[]; vinDecodes: VinDecodeRecord[]; customers: Customer[];
}
