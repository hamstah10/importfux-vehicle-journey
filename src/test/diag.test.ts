import { describe, expect, it } from "vitest";
import { compareDtcs, extractDtcCandidates, searchLinks } from "@/lib/diag";
import { normalize } from "@/lib/migrate";
import type { Dtc } from "@/lib/types";

const d = (code: string, phase: Dtc["phase"]): Dtc => ({ id: code + phase, vehicleId: "v", sessionId: "", phase, code, description: "", ecu: "", status: "aktiv" });

describe("diagnostics", () => {
  it("extracts unique OBD-style codes only", () => {
    expect(extractDtcCandidates("Fehler p0420 und U0100, nochmal P0420, X1234")).toEqual(["P0420", "U0100"]);
  });
  it("compares before and after", () => {
    expect(compareDtcs([d("P0001", "vorher"), d("U0100", "vorher"), d("U0100", "nachher"), d("B1000", "nachher")]))
      .toEqual({ resolved: ["P0001"], remaining: ["U0100"], added: ["B1000"] });
  });
  it("builds encoded search links", () => expect(searchLinks("G70 MGU")[0]?.url).toBe("https://www.google.com/search?q=G70%20MGU"));
  it("migration v3 adds regions and research templates without data loss", () => {
    const n = normalize({ vehicles: [{ id: "x", brand: "B" }], settings: { categories: ["A"], countries: ["DE"], defaultTargetCountry: "DE" } });
    expect(n.settings.marketRegions).toEqual(["USA", "Kanada", "Japan", "Korea", "GCC", "UK", "ECE"]);
    expect(n.researchTemplates).toHaveLength(4);
    expect(n.settings.categories).toEqual(["A"]);
    expect(n.vehicles).toHaveLength(1);
  });
});
