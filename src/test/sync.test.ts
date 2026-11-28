import { describe, expect, it } from "vitest";
import { diff, startSync, stopSync } from "@/lib/sync";
import { seedData } from "@/lib/seed";
import { apiBaseError } from "@/lib/mode";

describe("server sync diff", () => {
  it("sends nothing when local state equals the server state", () => {
    const d = seedData();
    startSync(d as unknown as Record<string, unknown>); stopSync();
    expect(diff(d)).toEqual([]);
  });
  it("puts changed records and new vehicles before their tasks", () => {
    const d = seedData();
    startSync(d as unknown as Record<string, unknown>); stopSync();
    const v = { ...d.vehicles[0]!, id: "v-neu" };
    const t = { ...d.tasks[0]!, id: "t-neu", vehicleId: "v-neu" };
    const ops = diff({ ...d, tasks: [...d.tasks, t], vehicles: [...d.vehicles, v] });
    expect(ops.map((o) => `${o.kind}:${o.key}:${o.id}`)).toEqual(["put:vehicles:v-neu", "put:tasks:t-neu"]);
  });
  it("deletes child records before the vehicle", () => {
    const d = seedData();
    startSync(d as unknown as Record<string, unknown>); stopSync();
    const id = d.vehicles[0]!.id;
    const ops = diff({ ...d, vehicles: d.vehicles.slice(1), tasks: d.tasks.filter((x) => x.vehicleId !== id) });
    expect(ops.at(-1)).toMatchObject({ kind: "del", key: "vehicles", id });
    expect(ops.filter((o) => o.key === "tasks")).toHaveLength(9);
  });
  it("pushes settings when the server has none yet", () => {
    const d = seedData();
    startSync({ ...d, settings: null } as unknown as Record<string, unknown>); stopSync();
    expect(diff(d)[0]).toMatchObject({ kind: "put", key: "settings" });
  });
});

describe("API base", () => {
  it("accepts same-origin paths only", () => {
    expect(apiBaseError("/api")).toBeNull();
    expect(apiBaseError("https://other.example/api")).not.toBeNull();
    expect(apiBaseError("//other.example/api")).not.toBeNull();
  });
});

describe("canonical compare", () => {
  it("does not resend settings that only differ in key order", () => {
    const d = seedData();
    const s = d.settings;
    const reordered = { intake: s.intake, integration: s.integration, marketRegions: s.marketRegions, defaultTargetCountry: s.defaultTargetCountry, countries: s.countries, categories: s.categories };
    startSync({ ...d, settings: reordered } as unknown as Record<string, unknown>); stopSync();
    expect(diff(d)).toEqual([]);
  });
});
