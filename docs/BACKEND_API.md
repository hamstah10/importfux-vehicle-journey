# ImportFUX REST-API (Symfony-Backend)

Basis: same-origin `VITE_API_BASE` (Standard `/api`). JSON überall außer Dokument-Upload/Download.
Authentifizierung: Session-Cookie `IMPORTFUX_SID` (HttpOnly, SameSite=Strict, Secure bei HTTPS).
CSRF: Jede Anfrage außer GET/HEAD braucht Header `X-CSRF-Token` (aus `GET /auth/session` bzw. Login-Antwort); fremder `Origin` → 403.
Fehlerformat: `{"error":{"message":"…","violations":[{"path":"/feld","message":"…"}]}}` – 401 nicht angemeldet, 403 CSRF/Origin, 404, 413 zu groß, 422 Validierung, 429 zu viele Anmeldeversuche, 502 Provider-Fehler, 503 Provider nicht konfiguriert.

| Methode | Pfad | Zweck |
|---|---|---|
| GET | `/health` | öffentlich: `{status, version, services:{ai, vin}}` |
| GET | `/auth/session` | öffentlich: `{authenticated, username, csrfToken}` |
| POST | `/auth/login` | `{username, password}` → `{authenticated, username, csrfToken}` (Session-ID wird erneuert) |
| POST | `/auth/logout` | 204 |
| GET | `/state` | komplettes `AppData` (alle Sammlungen + `settings` oder `null`) |
| PUT | `/settings` | komplettes Settings-Objekt |
| GET | `/records/{sammlung}` | Liste |
| GET/PUT/DELETE | `/records/{sammlung}/{id}` | Einzelsatz; PUT = vollständiger Datensatz (Upsert, 201 neu / 200 ersetzt) |
| PUT | `/documents/{id}/file` | Rohdaten-Upload (Content-Type = MIME), max. `DOCUMENT_MAX_BYTES` |
| GET | `/documents/{id}/file` | autorisierter Download (attachment, no-store) |
| DELETE | `/documents/{id}/file` | Datei löschen (auch beim Löschen von `/records/docs/{id}`) |
| POST | `/import[?dryRun=1]` | Backup `{app:"ImportFUX", data, files}`; komplette Validierung, Duplikate (gleiche ID) übersprungen |
| POST | `/ai/chat` | Vertrag siehe `docs/INTEGRATION.md` |
| POST | `/vin/decode` | Vertrag siehe `docs/INTEGRATION.md` |

Sammlungen: `vehicles tasks codings parts costs docs history knowledge templates matrix inventory beforeAfter research tools workspaces researchTemplates markets diagSessions dtcs checklist chats vinDecodes`
(`workspaces` nutzt `vehicleId` als ID). Feldregeln: `backend/src/Resource/ResourceRegistry.php` (generiert aus `backend/tools/gen_entities.py`, entspricht `src/lib/types.ts`).
Unbekannte Felder und fehlende Felder werden mit 422 abgelehnt.

Frontend-Synchronisation (`src/lib/sync.ts`): Jede Änderung wird gegen den zuletzt vom Server bestätigten Stand verglichen und als PUT/DELETE gesendet.
Bei einem Fehler stoppt die Warteschlange, ein roter Hinweis bleibt sichtbar, nichts wird lokal ersatzweise gespeichert; „Erneut senden“ wiederholt die offenen Änderungen.
