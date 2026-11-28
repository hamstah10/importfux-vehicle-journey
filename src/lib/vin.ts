// Syntax checks for 17-character VINs (ISO 3779). The check digit (position 9) is mandatory
// only for North America; for other markets it is shown as information, never as an error.
const ALLOWED = /^[A-HJ-NPR-Z0-9]{17}$/;
const TRANSLIT: Record<string, number> = { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9, S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9 };
const WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];

export const normalizeVin = (v: string) => v.toUpperCase().replace(/[\s-]/g, "");

export function northAmericanCheckDigit(vin: string): string | null {
  if (!ALLOWED.test(vin)) return null;
  const sum = [...vin].reduce((s, ch, i) => s + (/\d/.test(ch) ? Number(ch) : TRANSLIT[ch] ?? 0) * (WEIGHTS[i] ?? 0), 0);
  const r = sum % 11;
  return r === 10 ? "X" : String(r);
}

export interface VinCheck {
  vin: string; valid: boolean; errors: string[];
  wmi: string; vds: string; vis: string;
  checkDigit: { expected: string | null; actual: string; matches: boolean | null };
}

export function checkVin(input: string): VinCheck {
  const vin = normalizeVin(input);
  const errors: string[] = [];
  if (vin.length !== 17) errors.push(`Länge ${vin.length} statt 17 Zeichen`);
  const bad = [...new Set([...vin].filter((c) => !/[A-HJ-NPR-Z0-9]/.test(c)))];
  if (bad.length) errors.push(`Unzulässige Zeichen: ${bad.join(", ")}${bad.some((c) => "IOQ".includes(c)) ? " (I, O und Q sind in FIN nicht erlaubt)" : ""}`);
  const valid = errors.length === 0;
  const expected = valid ? northAmericanCheckDigit(vin) : null;
  const actual = vin[8] ?? "";
  return { vin, valid, errors, wmi: vin.slice(0, 3), vds: vin.slice(3, 9), vis: vin.slice(9),
    checkDigit: { expected, actual, matches: expected === null ? null : expected === actual } };
}
