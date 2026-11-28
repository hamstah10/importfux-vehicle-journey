import { describe, expect, it } from "vitest";
import { checkVin, northAmericanCheckDigit } from "@/lib/vin";
import { validateBaseUrl, serviceState } from "@/services/backend";
import { DEFAULT_INTEGRATION } from "@/lib/seed";

describe("VIN syntax", () => {
  it("accepts 17 valid characters and normalizes case/spaces", () => {
    const r = checkVin("1m8gdm9a xkp-042788");
    expect(r.valid).toBe(true);
    expect(r.vin).toBe("1M8GDM9AXKP042788");
  });
  it("rejects wrong length", () => expect(checkVin("WBA123").valid).toBe(false));
  it("rejects I, O and Q", () => {
    const r = checkVin("WBAIO000000000000");
    expect(r.valid).toBe(false);
    expect(r.errors.join()).toContain("I, O und Q");
  });
  it("computes the North American check digit (known example 1M8GDM9AXKP042788 → X)", () => {
    expect(northAmericanCheckDigit("1M8GDM9AXKP042788")).toBe("X");
    expect(checkVin("1M8GDM9AXKP042788").checkDigit.matches).toBe(true);
  });
  it("a non-matching check digit does not make a VIN invalid (not mandatory outside North America)", () => {
    const r = checkVin("WDD2220001A000000");
    expect(r.valid).toBe(true);
    expect(r.checkDigit.matches).toBe(false);
  });
});

describe("integration settings", () => {
  it("not configured without URL", () => expect(serviceState(DEFAULT_INTEGRATION, "ai")).toBe("nicht_konfiguriert"));
  it("disabled when URL set but service off", () => expect(serviceState({ ...DEFAULT_INTEGRATION, backendBaseUrl: "https://api.example.de" }, "vin")).toBe("deaktiviert"));
  it("rejects credentials in URL", () => expect(validateBaseUrl("https://user:pw@x.de")).toContain("Zugangsdaten"));
});
