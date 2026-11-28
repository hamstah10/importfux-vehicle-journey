export const PROMPT_TEMPLATES = [
  { id: "frei", label: "Freie Frage", text: "" },
  { id: "marktvergleich", label: "Marktvergleich", text: "Vergleiche für dieses Fahrzeug Herkunftsmarkt und Zielmarkt. Welche Prüfbereiche sollten untersucht werden? Nenne Quellen, kennzeichne Unsicherheiten und liste fehlende Angaben auf. Keine Rechtsanforderungen ohne Quelle." },
  { id: "infotainment", label: "Infotainment", text: "Welche Recherche- und Prüfschritte sind für Infotainment, Navigation und Radiofrequenzen bei der Umrüstung auf den Zielmarkt sinnvoll? Unterscheide klar zwischen bestätigt und Vermutung." },
  { id: "codierung", label: "Codierung", text: "Welche Steuergeräte könnten für die Ländercodierung relevant sein und welche Informationen fehlen noch? Nenne keine konkreten Codierwerte oder Parameter, sondern nur Prüf- und Rechercheschritte mit Quellen." },
  { id: "diagnose", label: "Diagnose", text: "Bewerte die erfassten Fehlercodes vorsichtig: mögliche Ursachen als Hypothesen, nötige Prüfschritte, fehlende Angaben. Keine Diagnose als Tatsache darstellen." },
  { id: "hardware", label: "Hardware", text: "Welche Hardware-Unterschiede zwischen Herkunfts- und Zielmarktversion sollten geprüft werden? Teilenummern nur mit Quelle, sonst als offene Frage." },
  { id: "abschluss", label: "Abschlussprüfung", text: "Erstelle Vorschläge für eine Abschlussprüfung (Funktionsprüfung) basierend auf den erfassten Aufgaben und der Matrix. Als Entwürfe, nicht als bestätigte Anforderungen." },
] as const;
