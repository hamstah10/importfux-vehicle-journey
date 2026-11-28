import { describe, expect, it } from "vitest";
import { normalize } from "@/lib/migrate";
import { seedData } from "@/lib/seed";

describe("migration", () => {
  it("keeps user edits on existing seed vehicles and adds only missing seed vehicles", () => {
    const old = seedData();
    const edited = { ...old, vehicles: old.vehicles.filter((v) => v.id !== "v-audi-q8").map((v) => (v.id === "v-bmw-760" ? { ...v, vin: "USER-VIN" } : v)),
      tasks: old.tasks.filter((t) => t.vehicleId !== "v-audi-q8") } as Record<string, unknown>;
    delete edited["matrix"]; delete edited["tools"];
    const d = normalize(edited, { ensureSeed: true });
    expect(d.vehicles).toHaveLength(4);
    expect(d.vehicles.find((v) => v.id === "v-bmw-760")?.vin).toBe("USER-VIN");
    expect(d.matrix.filter((m) => m.vehicleId === "v-bmw-760")).toHaveLength(9);
    expect(d.tools.map((t) => t.name)).toEqual(["ODIS", "Xentry", "DTS Monaco", "E-Sys", "ISTA", "VCDS", "ScanDoc"]);
  });
  it("does not duplicate vehicles already present", () => {
    expect(normalize(seedData(), { ensureSeed: true }).vehicles).toHaveLength(4);
  });
  it("fills new task fields with neutral defaults for old data", () => {
    const d = normalize({ tasks: [{ id: "x", vehicleId: "v", title: "Alt", status: "offen" }] });
    expect(d.tasks[0]).toMatchObject({ parentId: null, isFinalCheck: false, checkResult: "offen", dependsOn: [] });
  });
  it("survives garbage input", () => expect(normalize("kaputt").vehicles).toEqual([]));
});
