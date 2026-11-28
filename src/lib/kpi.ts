import type { AppData, Task } from "./types";

const DONE = new Set(["erledigt", "nicht_erforderlich"]);

/** Share of tasks that are done or marked not required, 0..100. No tasks = 0. */
export function progress(tasks: Task[]): number {
  if (tasks.length === 0) return 0;
  return Math.round((tasks.filter((t) => DONE.has(t.status)).length / tasks.length) * 100);
}

export function isTaskDone(t: Task) { return DONE.has(t.status); }

/** A task is blocked when any dependency is not done yet. */
export function isBlocked(t: Task, all: Task[]): boolean {
  return t.dependsOn.some((id) => { const d = all.find((x) => x.id === id); return !!d && !DONE.has(d.status); });
}

export function vehicleCosts(data: Pick<AppData, "tasks" | "parts" | "costs">, vehicleId: string) {
  const tasks = data.tasks.filter((t) => t.vehicleId === vehicleId).reduce((s, t) => s + (t.cost ?? 0), 0);
  const parts = data.parts.filter((p) => p.vehicleId === vehicleId && p.orderStatus !== "storniert")
    .reduce((s, p) => s + (p.unitCost ?? 0) * p.quantity, 0);
  const other = data.costs.filter((c) => c.vehicleId === vehicleId).reduce((s, c) => s + c.amount, 0);
  return { tasks, parts, other, total: tasks + parts + other };
}

export function dashboardKpis(data: AppData) {
  const active = data.vehicles.filter((v) => v.status !== "abgeschlossen");
  const perVehicle = data.vehicles.map((v) => progress(data.tasks.filter((t) => t.vehicleId === v.id)));
  const avg = perVehicle.length ? Math.round(perVehicle.reduce((a, b) => a + b, 0) / perVehicle.length) : 0;
  const open = data.tasks.filter((t) => !DONE.has(t.status));
  const planned = data.tasks.reduce((s, t) => s + (t.plannedHours ?? 0), 0);
  const actual = data.tasks.reduce((s, t) => s + (t.actualHours ?? 0), 0);
  const totalCost = data.vehicles.reduce((s, v) => s + vehicleCosts(data, v.id).total, 0);
  return {
    vehicles: data.vehicles.length, active: active.length, avgProgress: avg,
    openTasks: open.length, toCheck: data.tasks.filter((t) => t.status === "zu_pruefen").length,
    critical: open.filter((t) => t.priority === "kritisch" || t.priority === "hoch").length,
    blocked: open.filter((t) => isBlocked(t, data.tasks)).length,
    partsOpen: data.parts.filter((p) => p.orderStatus === "angefragt" || p.orderStatus === "bestellt").length,
    plannedHours: planned, actualHours: actual, totalCost,
    codingsFailed: data.codings.filter((c) => c.result === "fehlgeschlagen").length,
  };
}

const PRIO_RANK = { kritisch: 0, hoch: 1, mittel: 2, niedrig: 3 } as const;

/** Next actionable tasks: not done, not blocked, highest priority first, final checks last. */
export function nextSteps(vehicleTasks: Task[], all: Task[], limit = 3): Task[] {
  return vehicleTasks.filter((t) => !DONE.has(t.status) && !isBlocked(t, all))
    .sort((a, b) => Number(a.isFinalCheck) - Number(b.isFinalCheck) || PRIO_RANK[a.priority] - PRIO_RANK[b.priority])
    .slice(0, limit);
}
