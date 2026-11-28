import type { Dtc } from "./types";

/** Suggests OBD-style codes (P/C/B/U + 4 hex) found in a text. Suggestions only – user reviews before saving. */
export function extractDtcCandidates(text: string): string[] {
  const found = text.toUpperCase().match(/\b[PCBU][0-9A-F]{4}\b/g) ?? [];
  return [...new Set(found)];
}

/** Compares before/after DTCs of one vehicle by code. */
export function compareDtcs(dtcs: Dtc[]) {
  const norm = (c: string) => c.trim().toUpperCase();
  const before = new Set(dtcs.filter((d) => d.phase === "vorher").map((d) => norm(d.code)));
  const after = new Set(dtcs.filter((d) => d.phase === "nachher").map((d) => norm(d.code)));
  return {
    resolved: [...before].filter((c) => !after.has(c)),
    remaining: [...before].filter((c) => after.has(c)),
    added: [...after].filter((c) => !before.has(c)),
  };
}

export function searchLinks(term: string) {
  const q = encodeURIComponent(term);
  return [
    { label: "Google", url: `https://www.google.com/search?q=${q}` },
    { label: "Bing", url: `https://www.bing.com/search?q=${q}` },
    { label: "DuckDuckGo", url: `https://duckduckgo.com/?q=${q}` },
    { label: "YouTube", url: `https://www.youtube.com/results?search_query=${q}` },
  ];
}
