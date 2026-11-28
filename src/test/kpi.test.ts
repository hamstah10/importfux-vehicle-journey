import { describe, expect, it } from "vitest";
import { nextSteps, isBlocked, progress, vehicleCosts } from "@/lib/kpi";
import { seedData } from "@/lib/seed";
import type { Task } from "@/lib/types";

const t = (id: string, status: Task["status"], extra: Partial<Task> = {}): Task => ({ id, vehicleId: "v", title: id, category: "", status, priority: "mittel", notes: "", sources: "", plannedHours: null, actualHours: null, cost: null, dependsOn: [], parentId: null, isFinalCheck: false, checkResult: "offen", ...extra });

describe("kpi", () => {
  it("counts erledigt and nicht erforderlich as done", () => {
    expect(progress([t("a", "erledigt"), t("b", "nicht_erforderlich"), t("c", "offen"), t("d", "zu_pruefen")])).toBe(50);
  });
  it("no tasks means 0 %", () => expect(progress([])).toBe(0));
  it("blocks a task while a dependency is open", () => {
    const all = [t("a", "offen"), t("b", "offen", { dependsOn: ["a"] })];
    expect(isBlocked(all[1]!, all)).toBe(true);
  });
  it("excludes cancelled parts from costs", () => {
    const c = vehicleCosts({ tasks: [t("a", "offen", { cost: 100 })], costs: [],
      parts: [{ id: "p", vehicleId: "v", name: "", oemNumber: "", supplier: "", orderStatus: "storniert", quantity: 2, unitCost: 50, notes: "" },
              { id: "q", vehicleId: "v", name: "", oemNumber: "", supplier: "", orderStatus: "bestellt", quantity: 2, unitCost: 25, notes: "" }] }, "v");
    expect(c.total).toBe(150);
  });
  it("next steps skip blocked and done tasks, highest priority first", () => {
    const all = [t("a", "offen", { priority: "niedrig" }), t("b", "offen", { priority: "kritisch" }), t("c", "offen", { dependsOn: ["a"], priority: "kritisch" }), t("d", "erledigt")];
    expect(nextSteps(all, all).map((x) => x.id)).toEqual(["b", "a"]);
  });
  it("seed has exactly four vehicles with empty VIN and origin, target Deutschland, 9 checks each", () => {
    const d = seedData();
    expect(d.vehicles).toHaveLength(4);
    expect(d.vehicles.every((v) => v.vin === "" && v.originCountry === "" && v.targetCountry === "Deutschland")).toBe(true);
    expect(d.tasks).toHaveLength(36);
  });
});
