import type { AppData, Task } from "./types";
import { seedData, SEED_VEHICLE_IDS } from "./seed";
import { normIntake } from "./intake";

type Obj = Record<string, unknown>;
const arr = (v: unknown): Obj[] => (Array.isArray(v) ? v.filter((x): x is Obj => !!x && typeof x === "object") : []);
const str = (v: unknown, d = "") => (typeof v === "string" ? v : d);
const numOrNull = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const strArr = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const withId = (o: Obj) => typeof o["id"] === "string" && o["id"] !== "";

/**
 * Brings any stored or imported data (old versions, partial backups) into the current shape.
 * Never removes user records; only fills missing fields with neutral defaults.
 * With ensureSeed, initial vehicles missing by ID are added (with their tasks/matrix) once.
 */
function normIntegration(v: unknown): AppData["settings"]["integration"] {
  const o = (v && typeof v === "object" ? v : {}) as Obj;
  return { backendBaseUrl: str(o["backendBaseUrl"]), aiEnabled: o["aiEnabled"] === true, vinEnabled: o["vinEnabled"] === true,
    lastTestAt: str(o["lastTestAt"]), lastTestOk: typeof o["lastTestOk"] === "boolean" ? o["lastTestOk"] : null, lastTestMessage: str(o["lastTestMessage"]) };
}

export function normalize(raw: unknown, opts: { ensureSeed?: boolean } = {}): AppData {
  const r: Obj = raw && typeof raw === "object" ? (raw as Obj) : {};
  const seed = seedData();
  const tasks = arr(r["tasks"]).filter(withId).map((t): Task => ({
    ...(t as unknown as Task),
    title: str(t["title"], "Ohne Titel"), category: str(t["category"]), notes: str(t["notes"]), sources: str(t["sources"]),
    status: (str(t["status"], "offen") as Task["status"]), priority: (str(t["priority"], "mittel") as Task["priority"]),
    plannedHours: numOrNull(t["plannedHours"]), actualHours: numOrNull(t["actualHours"]), cost: numOrNull(t["cost"]),
    dependsOn: strArr(t["dependsOn"]), parentId: typeof t["parentId"] === "string" ? t["parentId"] : null,
    isFinalCheck: t["isFinalCheck"] === true, checkResult: (str(t["checkResult"], "offen") as Task["checkResult"]),
  }));
  const s = (r["settings"] && typeof r["settings"] === "object" ? r["settings"] : {}) as Obj;
  const data: AppData = {
    vehicles: arr(r["vehicles"]).filter(withId).map((v) => ({ ...(v as unknown as AppData["vehicles"][number]), customerId: str(v["customerId"]) })),
    customers: arr(r["customers"]).filter(withId).map((c) => ({ id: str(c["id"]), name: str(c["name"]), company: str(c["company"]), email: str(c["email"]), phone: str(c["phone"]), notes: str(c["notes"]), createdAt: str(c["createdAt"]), updatedAt: str(c["updatedAt"]) })),
    tasks,
    codings: arr(r["codings"]).filter(withId) as unknown as AppData["codings"],
    parts: arr(r["parts"]).filter(withId) as unknown as AppData["parts"],
    costs: arr(r["costs"]).filter(withId) as unknown as AppData["costs"],
    docs: arr(r["docs"]).filter(withId) as unknown as AppData["docs"],
    history: arr(r["history"]).filter(withId) as unknown as AppData["history"],
    knowledge: arr(r["knowledge"]).filter(withId) as unknown as AppData["knowledge"],
    templates: (Array.isArray(r["templates"]) ? arr(r["templates"]).filter(withId) : seed.templates) as unknown as AppData["templates"],
    settings: {
      categories: Array.isArray(s["categories"]) ? strArr(s["categories"]) : seed.settings.categories,
      countries: Array.isArray(s["countries"]) ? strArr(s["countries"]) : seed.settings.countries,
      defaultTargetCountry: str(s["defaultTargetCountry"], seed.settings.defaultTargetCountry),
      integration: normIntegration(s["integration"]),
      intake: normIntake(s["intake"]),
      marketRegions: Array.isArray(s["marketRegions"]) ? strArr(s["marketRegions"]) : seed.settings.marketRegions,
    },
    matrix: arr(r["matrix"]).filter(withId).map((m) => ({ ...(m as unknown as AppData["matrix"][number]), taskIds: strArr(m["taskIds"]) })),
    inventory: arr(r["inventory"]).filter(withId) as unknown as AppData["inventory"],
    beforeAfter: arr(r["beforeAfter"]).filter(withId) as unknown as AppData["beforeAfter"],
    research: arr(r["research"]).filter(withId) as unknown as AppData["research"],
    workspaces: arr(r["workspaces"]).filter((w) => typeof w["vehicleId"] === "string").map((w) => ({
      vehicleId: str(w["vehicleId"]), phase: (str(w["phase"], "bestand") as AppData["workspaces"][number]["phase"]),
      checks: (w["checks"] && typeof w["checks"] === "object" ? w["checks"] : {}) as Record<string, boolean>,
      notes: (w["notes"] && typeof w["notes"] === "object" ? w["notes"] : {}) as Record<string, string>,
      planConfirmed: w["planConfirmed"] === true, planConfirmedAt: str(w["planConfirmedAt"]),
    })),
    researchTemplates: (Array.isArray(r["researchTemplates"]) ? arr(r["researchTemplates"]).filter(withId).map((t) => ({ ...t, approaches: arr(t["approaches"]) })) : seed.researchTemplates) as unknown as AppData["researchTemplates"],
    markets: arr(r["markets"]).filter(withId) as unknown as AppData["markets"],
    diagSessions: arr(r["diagSessions"]).filter(withId) as unknown as AppData["diagSessions"],
    dtcs: arr(r["dtcs"]).filter(withId) as unknown as AppData["dtcs"],
    chats: arr(r["chats"]).filter(withId).map((c) => ({ id: str(c["id"]), vehicleId: str(c["vehicleId"]), messages: arr(c["messages"]).filter(withId).map((m) => ({
      ...(m as unknown as AppData["chats"][number]["messages"][number]), content: str(m["content"]), sources: arr(m["sources"]) as unknown as AppData["chats"][number]["messages"][number]["sources"],
      missingInfo: strArr(m["missingInfo"]), contextKeys: strArr(m["contextKeys"]), drafts: arr(m["drafts"]) as unknown as AppData["chats"][number]["messages"][number]["drafts"],
      uncertainty: str(m["uncertainty"]), template: str(m["template"]),
    })) })),
    vinDecodes: arr(r["vinDecodes"]).filter(withId) as unknown as AppData["vinDecodes"],
    checklist: arr(r["checklist"]).filter(withId) as unknown as AppData["checklist"],
    tools: (Array.isArray(r["tools"]) ? arr(r["tools"]).filter(withId) : seed.tools) as unknown as AppData["tools"],
  };
  if (opts.ensureSeed) {
    for (const id of SEED_VEHICLE_IDS) {
      if (data.vehicles.some((v) => v.id === id)) {
        if (!data.matrix.some((m) => m.vehicleId === id)) data.matrix.push(...seed.matrix.filter((m) => m.vehicleId === id && true).map((m) => ({ ...m, taskIds: m.taskIds.filter((t) => data.tasks.some((x) => x.id === t)) })));
        continue;
      }
      const sv = seed.vehicles.find((v) => v.id === id);
      if (!sv) continue;
      data.vehicles.push(sv);
      data.tasks.push(...seed.tasks.filter((t) => t.vehicleId === id && !data.tasks.some((x) => x.id === t.id)));
      data.matrix.push(...seed.matrix.filter((m) => m.vehicleId === id));
      data.history.push(...seed.history.filter((h) => h.vehicleId === id));
    }
  }
  return data;
}
