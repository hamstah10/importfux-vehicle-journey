import { describe, expect, it } from "vitest";
import { adoptionRows, DEFAULT_FIELD_MODES, intakeProgress, mileageToKm, normIntake, renderTemplate, validateIntake, type FieldModes } from "@/lib/intake";
import { normalize } from "@/lib/migrate";
import type { Vehicle } from "@/lib/types";

const now = new Date("2026-11-28T12:00:00Z");
const none = { foto: 0, dokument: 0 };
const modes: FieldModes = { ...DEFAULT_FIELD_MODES, engine: "aus" };

describe("intake validation", () => {
  it("rejects fields that are not released", () => {
    expect(validateIntake({ engine: "V8" }, modes, none, false, now)["engine"]).toBeDefined();
  });
  it("accepts a 17-char VIN without I/O/Q and rejects others", () => {
    expect(validateIntake({ vin: "WBA12345678901234" }, modes, none, false, now)["vin"]).toBeUndefined();
    expect(validateIntake({ vin: "WBAO2345678901234" }, modes, none, false, now)["vin"]).toBeDefined();
    expect(validateIntake({ vin: "WBA123" }, modes, none, false, now)["vin"]).toBeDefined();
  });
  it("needs a unit for mileage", () => {
    expect(validateIntake({ mileage: "1000" }, modes, none, false, now)["mileage"]).toBeDefined();
    expect(validateIntake({ mileage: "1000", mileageUnit: "mi" }, modes, none, false, now)["mileage"]).toBeUndefined();
  });
  it("drafts may leave required fields empty, submit may not", () => {
    expect(validateIntake({}, modes, none, false, now)).toEqual({});
    const e = validateIntake({}, { ...modes, photos: "pflicht" }, none, true, now);
    expect(e["vin"]).toBe("Pflichtfeld");
    expect(e["photos"]).toBeDefined();
    expect(validateIntake({ vin: "WBA12345678901234", mileage: "5", mileageUnit: "km" }, { ...modes, photos: "pflicht" }, { foto: 1, dokument: 0 }, true, now)).toEqual({});
  });
});

describe("intake helpers", () => {
  it("converts miles to km", () => { expect(mileageToKm("10000", "mi")).toBe(16093); expect(mileageToKm("500", "km")).toBe(500); });
  it("progress counts released fields only", () => {
    const p = intakeProgress({ vin: "X" }, { ...DEFAULT_FIELD_MODES, ...Object.fromEntries(Object.keys(DEFAULT_FIELD_MODES).map((k) => [k, "aus"])), vin: "pflicht", mileage: "optional" } as FieldModes, none);
    expect(p).toMatchObject({ total: 2, filled: 1, percent: 50, requiredMissing: 0 });
  });
  it("renders placeholders and keeps unknown ones", () => { expect(renderTemplate("Hallo {{name}} {{x}}", { name: "Max" })).toBe("Hallo Max {{x}}"); });
  it("clamps expiry days", () => { expect(normIntake({ expiryDays: 500 }).expiryDays).toBe(90); expect(normIntake({}).expiryDays).toBe(14); });
  it("adoption shows current vs proposed and converts miles", () => {
    const v = { id: "v1", vin: "", mileage: 100, year: 2023, originCountry: "" } as Vehicle;
    const rows = adoptionRows(v, [], { vin: "wba12345678901234", mileage: "100", mileageUnit: "mi", modelYear: "2023" });
    expect(rows.find((r) => r.field === "vin")?.proposed).toBe("WBA12345678901234");
    expect(rows.find((r) => r.field === "mileage")?.same).toBe(false);
    expect(rows.find((r) => r.field === "modelYear")?.same).toBe(true);
  });
});

describe("migration v5", () => {
  it("adds customers, vehicle.customerId and intake defaults without dropping data", () => {
    const d = normalize({ vehicles: [{ id: "a", brand: "X" }], settings: { categories: [] } });
    expect(d.vehicles[0]?.customerId).toBe("");
    expect(d.customers).toEqual([]);
    expect(d.settings.intake.expiryDays).toBe(14);
  });
});
