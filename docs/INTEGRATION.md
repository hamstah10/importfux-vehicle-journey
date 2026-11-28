# ImportFUX – Backend-Integration (Symfony-Proxy)

Das Frontend spricht **ausschließlich** mit einem eigenen Backend-Proxy. KI- und VIN-Provider-Schlüssel liegen nur im Backend.

## Grundsätze
- Basis-URL in *Einstellungen → Integrationen* (gespeichert lokal, enthält keine Zugangsdaten).
- Authentifizierung über Backend-Session (Cookie). Requests nutzen `credentials: "include"`. Das Backend muss CORS mit `Access-Control-Allow-Credentials: true` und exakter Origin erlauben.
- Requests werden nur durch bewusste Nutzeraktionen ausgelöst (Senden, Decoder abfragen, Verbindung testen).
- Antworten werden mit Zod validiert (`src/services/contracts.ts`). Abweichende Antworten werden als Fehler angezeigt.
- Das Frontend übernimmt nichts automatisch: KI-Entwürfe und Decoder-Felder müssen einzeln bestätigt werden.

## GET /api/health
Antwort `200`:
```json
{ "status": "ok", "version": "1.0.0", "services": { "ai": true, "vin": true } }
```

## POST /api/ai/chat
Request:
```json
{
  "locale": "de-DE",
  "template": "codierung",
  "messages": [{ "role": "user", "content": "…" }],
  "context": { "vehicle": { "brand": "BMW", "vin": "" }, "tasks": [], "diagnostics": {}, "sources": [], "knowledge": [] }
}
```
Nur die vom Nutzer ausgewählten Kontextbereiche werden mitgesendet. Leere Felder bedeuten „unbekannt“.

Antwort `200`:
```json
{
  "message": { "content": "Antworttext (Markdown erlaubt)" },
  "sources": [{ "title": "Quelle", "url": "https://…" }],
  "uncertainty": "niedrig | mittel | hoch | unbekannt",
  "missingInfo": ["FIN fehlt", "SW-Stand MGU unbekannt"],
  "drafts": [
    { "type": "task", "data": { "title": "…", "category": "…", "priority": "mittel", "notes": "…", "sources": "…" } },
    { "type": "matrix", "data": { "system": "…", "current": "…", "target": "…", "need": "ungeklaert", "source": "…" } },
    { "type": "knowledge", "data": { "title": "…", "category": "…", "content": "…", "sources": "…", "tags": "…" } }
  ]
}
```
Erwartung an das Backend/Systemprompt: keine erfundenen Codierwerte, Unsicherheit und fehlende Angaben explizit benennen, Quellen angeben.

## POST /api/vin/decode
Request: `{ "vin": "17 Zeichen" }`

Antwort `200`:
```json
{ "vin": "…", "provider": "Name des Providers", "decodedAt": "2026-01-01T10:00:00Z",
  "fields": { "brand": "…", "model": "…", "year": 2023, "chassis": "…", "market": "…", "engine": "…" } }
```
Unbekannte Felder weglassen oder `null`. Bekannte Feldschlüssel werden auf Fahrzeugfelder abgebildet (`brand`, `model`, `year`, `chassis`, `market` → Herkunftsmarkt); weitere Felder können als Bestandsposition übernommen werden.

## Fehler
HTTP-Statuscodes werden im Frontend verständlich angezeigt (401/403 Anmeldung, 404 Endpunkt, 5xx Backend). Zeitlimits: Health 10 s, VIN 20 s, KI 90 s.

## Server-Modus (selbst gehostet)
Mit `VITE_DATA_MODE=api` gehen alle Anfragen an die same-origin Basis `VITE_API_BASE` (Standard `/api`) mit Session-Cookie und `X-CSRF-Token`; die Backend-URL in den Einstellungen entfällt. Das mitgelieferte Symfony-Backend (`backend/`) implementiert diese Verträge. Siehe `docs/BACKEND_API.md` und `docs/DEPLOYMENT.md`.
