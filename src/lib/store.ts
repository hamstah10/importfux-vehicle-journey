import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { Customer, ChatMessage, VinDecodeRecord, CheckItem, DiagSession, Dtc, MarketEntry, ResearchTemplate, Workspace, AppData, BeforeAfter, Coding, CostEntry, DocMeta, InventoryItem, KnowledgeEntry, MatrixItem, Part, ResearchNote, Settings, Task, Template, ToolEntry, Vehicle } from "./types";
import { normalize } from "./migrate";
import { seedData } from "./seed";
import { isApiMode } from "./mode";

// In server mode nothing is written to localStorage – the server is the only persistence.
const noStorage = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined };

export const emptyWorkspace = (vehicleId: string): Workspace => ({ vehicleId, phase: "bestand", checks: {}, planConfirmed: false, planConfirmedAt: "", notes: {} });
export const uid = () => crypto.randomUUID();
const now = () => new Date().toISOString();

export type ListKey = "tasks" | "codings" | "parts" | "costs" | "docs" | "matrix" | "inventory" | "beforeAfter" | "research" | "diagSessions" | "dtcs" | "checklist";
type ItemOf = { tasks: Task; codings: Coding; parts: Part; costs: CostEntry; docs: DocMeta; matrix: MatrixItem; inventory: InventoryItem; beforeAfter: BeforeAfter; research: ResearchNote; diagSessions: DiagSession; dtcs: Dtc; checklist: CheckItem };
const listLabel: Record<ListKey, string> = { tasks: "Aufgabe", codings: "Codierung", parts: "Ersatzteil", costs: "Kosten", docs: "Dokument", matrix: "Matrix-Position", inventory: "Bestandsposition", beforeAfter: "Vorher/Nachher", research: "Recherche-Notiz", diagSessions: "Diagnoseprotokoll", dtcs: "Fehlercode", checklist: "Prüfpunkt" };

interface Actions {
  hydrated: boolean;
  saveVehicle: (v: Vehicle) => void;
  deleteVehicle: (id: string) => void;
  upsert: <K extends ListKey>(key: K, item: ItemOf[K], historyLabel?: string) => void;
  remove: (key: ListKey, id: string) => void;
  log: (vehicleId: string, text: string) => void;
  saveKnowledge: (k: KnowledgeEntry) => void;
  deleteKnowledge: (id: string) => void;
  saveTemplate: (t: Template) => void;
  deleteTemplate: (id: string) => void;
  applyTemplate: (templateId: string, vehicleId: string) => number;
  updateSettings: (s: Settings) => void;
  saveTool: (t: ToolEntry) => void;
  saveMarket: (m: MarketEntry) => void;
  deleteMarket: (id: string) => void;
  saveResearchTemplate: (t: ResearchTemplate) => void;
  deleteResearchTemplate: (id: string) => void;
  updateWorkspace: (vehicleId: string, patch: Partial<Workspace>) => void;
  appendChat: (threadId: string, vehicleId: string, msg: ChatMessage) => void;
  updateChatMessage: (threadId: string, msgId: string, patch: Partial<ChatMessage>) => void;
  clearChat: (threadId: string) => void;
  addVinDecode: (r: VinDecodeRecord) => void;
  deleteTool: (id: string) => void;
  saveCustomer: (c: Customer) => void;
  /** Deletes the customer and unassigns its vehicles (vehicles themselves stay). */
  deleteCustomer: (id: string) => void;
  assignVehicles: (customerId: string, vehicleIds: string[]) => void;
  replaceAll: (d: AppData) => void;
  resetDemo: () => void;
}

export const useApp = create<AppData & Actions>()(persist((set, get) => ({
  ...seedData(),
  hydrated: false,
  log: (vehicleId, text) => set((s) => ({ history: [{ id: uid(), vehicleId, at: now(), text }, ...s.history] })),
  saveVehicle: (v) => {
    const exists = get().vehicles.some((x) => x.id === v.id);
    const nv = { ...v, updatedAt: now() };
    set((s) => ({ vehicles: exists ? s.vehicles.map((x) => (x.id === v.id ? nv : x)) : [nv, ...s.vehicles] }));
    get().log(v.id, exists ? "Fahrzeugdaten bearbeitet" : "Fahrzeugakte angelegt");
  },
  deleteVehicle: (id) => set((s) => ({
    vehicles: s.vehicles.filter((v) => v.id !== id), tasks: s.tasks.filter((x) => x.vehicleId !== id),
    codings: s.codings.filter((x) => x.vehicleId !== id), parts: s.parts.filter((x) => x.vehicleId !== id),
    costs: s.costs.filter((x) => x.vehicleId !== id), docs: s.docs.filter((x) => x.vehicleId !== id),
    history: s.history.filter((x) => x.vehicleId !== id), matrix: s.matrix.filter((x) => x.vehicleId !== id),
    inventory: s.inventory.filter((x) => x.vehicleId !== id), workspaces: s.workspaces.filter((x) => x.vehicleId !== id), chats: s.chats.filter((x) => x.vehicleId !== id || x.id === "global"), vinDecodes: s.vinDecodes.filter((x) => x.vehicleId !== id),
    diagSessions: s.diagSessions.filter((x) => x.vehicleId !== id), dtcs: s.dtcs.filter((x) => x.vehicleId !== id), checklist: s.checklist.filter((x) => x.vehicleId !== id),
    researchTemplates: s.researchTemplates.map((x) => (x.vehicleId === id ? { ...x, vehicleId: "" } : x)), beforeAfter: s.beforeAfter.filter((x) => x.vehicleId !== id),
    research: s.research.map((x) => (x.vehicleId === id ? { ...x, vehicleId: "", taskId: "" } : x)),
  })),
  upsert: (key, item, historyLabel) => {
    const list = get()[key] as ItemOf[typeof key][];
    const exists = list.some((x) => x.id === item.id);
    set({ [key]: exists ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item] } as Partial<AppData>);
    if (item.vehicleId) get().log(item.vehicleId, `${listLabel[key]} ${exists ? "bearbeitet" : "hinzugefügt"}: ${historyLabel ?? ""}`.trim());
  },
  remove: (key, id) => {
    const list = get()[key] as { id: string; vehicleId: string }[];
    const item = list.find((x) => x.id === id);
    set({ [key]: list.filter((x) => x.id !== id) } as Partial<AppData>);
    if (key === "tasks") set((s) => ({
      tasks: s.tasks.map((t) => ({ ...t, dependsOn: t.dependsOn.filter((d) => d !== id), parentId: t.parentId === id ? null : t.parentId })),
      matrix: s.matrix.map((m) => ({ ...m, taskIds: m.taskIds.filter((x) => x !== id) })),
      research: s.research.map((r) => (r.taskId === id ? { ...r, taskId: "" } : r)),
    }));
    if (item?.vehicleId) get().log(item.vehicleId, `${listLabel[key]} gelöscht`);
  },
  saveKnowledge: (k) => set((s) => ({ knowledge: s.knowledge.some((x) => x.id === k.id) ? s.knowledge.map((x) => (x.id === k.id ? { ...k, updatedAt: now() } : x)) : [{ ...k, updatedAt: now() }, ...s.knowledge] })),
  deleteKnowledge: (id) => set((s) => ({ knowledge: s.knowledge.filter((x) => x.id !== id) })),
  saveTemplate: (t) => set((s) => ({ templates: s.templates.some((x) => x.id === t.id) ? s.templates.map((x) => (x.id === t.id ? t : x)) : [...s.templates, t] })),
  deleteTemplate: (id) => set((s) => ({ templates: s.templates.filter((x) => x.id !== id) })),
  applyTemplate: (templateId, vehicleId) => {
    const tpl = get().templates.find((t) => t.id === templateId);
    if (!tpl) return 0;
    const newTasks: Task[] = tpl.tasks.map((t) => ({ id: uid(), vehicleId, title: t.title, category: t.category, status: "zu_pruefen", priority: t.priority,
      notes: t.notes, sources: "", plannedHours: t.plannedHours, actualHours: null, cost: null, dependsOn: [], parentId: null, isFinalCheck: false, checkResult: "offen" }));
    set((s) => ({ tasks: [...s.tasks, ...newTasks] }));
    get().log(vehicleId, `Vorlage „${tpl.name}" übernommen (${newTasks.length} Aufgaben)`);
    return newTasks.length;
  },
  updateSettings: (settings) => set({ settings }),
  saveTool: (t) => set((s) => ({ tools: s.tools.some((x) => x.id === t.id) ? s.tools.map((x) => (x.id === t.id ? t : x)) : [...s.tools, t] })),
  saveMarket: (m) => set((s) => ({ markets: s.markets.some((x) => x.id === m.id) ? s.markets.map((x) => (x.id === m.id ? m : x)) : [...s.markets, m] })),
  deleteMarket: (id) => set((s) => ({ markets: s.markets.filter((x) => x.id !== id) })),
  saveResearchTemplate: (t) => set((s) => ({ researchTemplates: s.researchTemplates.some((x) => x.id === t.id) ? s.researchTemplates.map((x) => (x.id === t.id ? t : x)) : [...s.researchTemplates, t] })),
  deleteResearchTemplate: (id) => set((s) => ({ researchTemplates: s.researchTemplates.filter((x) => x.id !== id) })),
  updateWorkspace: (vehicleId, patch) => set((s) => {
    const cur = s.workspaces.find((w) => w.vehicleId === vehicleId) ?? emptyWorkspace(vehicleId);
    const next = { ...cur, ...patch, vehicleId };
    return { workspaces: s.workspaces.some((w) => w.vehicleId === vehicleId) ? s.workspaces.map((w) => (w.vehicleId === vehicleId ? next : w)) : [...s.workspaces, next] };
  }),
  appendChat: (threadId, vehicleId, msg) => set((s) => ({ chats: s.chats.some((c) => c.id === threadId)
    ? s.chats.map((c) => (c.id === threadId ? { ...c, messages: [...c.messages, msg] } : c)) : [...s.chats, { id: threadId, vehicleId, messages: [msg] }] })),
  updateChatMessage: (threadId, msgId, patch) => set((s) => ({ chats: s.chats.map((c) => (c.id === threadId ? { ...c, messages: c.messages.map((m) => (m.id === msgId ? { ...m, ...patch } : m)) } : c)) })),
  clearChat: (threadId) => set((s) => ({ chats: s.chats.filter((c) => c.id !== threadId) })),
  addVinDecode: (r) => set((s) => ({ vinDecodes: s.vinDecodes.some((x) => x.id === r.id) ? s.vinDecodes.map((x) => (x.id === r.id ? r : x)) : [r, ...s.vinDecodes] })),
  saveCustomer: (c) => set((s) => {
    const nc = { ...c, updatedAt: now(), createdAt: c.createdAt || now() };
    return { customers: s.customers.some((x) => x.id === c.id) ? s.customers.map((x) => (x.id === c.id ? nc : x)) : [...s.customers, nc] };
  }),
  deleteCustomer: (id) => set((s) => ({ customers: s.customers.filter((x) => x.id !== id), vehicles: s.vehicles.map((v) => (v.customerId === id ? { ...v, customerId: "", updatedAt: now() } : v)) })),
  assignVehicles: (customerId, vehicleIds) => {
    const before = get().vehicles;
    set((s) => ({ vehicles: s.vehicles.map((v) => {
      const want = vehicleIds.includes(v.id);
      if (want && v.customerId !== customerId) return { ...v, customerId, updatedAt: now() };
      if (!want && v.customerId === customerId) return { ...v, customerId: "", updatedAt: now() };
      return v;
    }) }));
    const name = get().customers.find((c) => c.id === customerId)?.name ?? "";
    for (const v of before) {
      const want = vehicleIds.includes(v.id);
      if (want && v.customerId !== customerId) get().log(v.id, `Kunde zugeordnet: ${name}`);
      if (!want && v.customerId === customerId) get().log(v.id, `Kundenzuordnung entfernt: ${name}`);
    }
  },
  deleteTool: (id) => set((s) => ({ tools: s.tools.filter((x) => x.id !== id) })),
  replaceAll: (d) => set({ ...normalize(d) }),
  resetDemo: () => set({ ...seedData() }),
}), {
  name: "importfux-data-v1",
  storage: createJSONStorage(() => (isApiMode() ? noStorage : localStorage)),
  skipHydration: true,
  version: 5,
  migrate: (persisted, version) => normalize(persisted, { ensureSeed: version < 2 }) as AppData & Actions,
  merge: (persisted, current) => (persisted && typeof persisted === "object" && Array.isArray((persisted as Partial<AppData>).vehicles) ? { ...current, ...normalize(persisted) } : current),
  partialize: (s): AppData => pick(s),
  onRehydrateStorage: () => () => useApp.setState({ hydrated: true }),
}));

export function snapshot(): AppData { return pick(useApp.getState()); }

function pick(s: AppData): AppData {
  return { vehicles: s.vehicles, tasks: s.tasks, codings: s.codings, parts: s.parts, costs: s.costs, docs: s.docs, history: s.history, knowledge: s.knowledge, templates: s.templates, settings: s.settings,
    matrix: s.matrix, inventory: s.inventory, beforeAfter: s.beforeAfter, research: s.research, tools: s.tools,
    workspaces: s.workspaces, researchTemplates: s.researchTemplates, markets: s.markets, diagSessions: s.diagSessions, dtcs: s.dtcs, checklist: s.checklist, chats: s.chats, vinDecodes: s.vinDecodes, customers: s.customers };
}
