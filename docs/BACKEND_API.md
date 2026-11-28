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

## Kunden und Fahrzeugdatenanfragen

`customers` ist eine normale synchronisierte Sammlung (`/api/records/customers/{id}`), Fahrzeuge haben `customerId` ("" = kein Kunde).

### Verwaltung (Login + `X-CSRF-Token`)
| Methode | Pfad | Zweck |
|---|---|---|
| GET | `/api/requests` | Liste mit abgeleitetem Status `entwurf · versendet · teilweise · abgeschlossen · abgelaufen · widerrufen` |
| POST | `/api/requests` | Entwurf anlegen `{customerId, vehicles:[{vehicleId, fields:{feld: aus\|optional\|pflicht}}], expiryDays 1–90, inviteSubject, inviteBody, reminderSubject, reminderBody}` – nur dem Kunden zugeordnete Fahrzeuge, Texte müssen `{{link}}` enthalten. Sendet nichts. |
| GET/PUT/DELETE | `/api/requests/{id}` | Detail (inkl. Eingaben, Uploads, Versandhistorie, Protokoll) / Entwurf ändern / Entwurf löschen |
| POST | `/api/requests/{id}/link` | Neuer Link `{url, expiresAt}` – nur in dieser Antwort, ältere Links werden ungültig |
| GET | `/api/requests/{id}/preview?kind=einladung\|erinnerung` | Gerenderte E-Mail mit Platzhalter statt Link, `problem` = warum Versand nicht möglich wäre |
| POST | `/api/requests/{id}/send` `{kind}` | Versand über MAILER_DSN. `status`: `gesendet` (vom Mailserver angenommen) · `fehlgeschlagen` · `nicht_konfiguriert`. Neuer Link nur bei Erfolg. |
| POST | `/api/requests/{id}/revoke` | Widerruf, Token-Hash wird gelöscht |
| POST | `/api/requests/{id}/review` `{vehicleId, decisions:{feld: uebernommen\|verworfen}}` | Prüfentscheidung protokollieren (die Übernahme in die Akte macht das Frontend per normalem Sync) |
| POST | `/api/requests/{id}/uploads/{uploadId}/adopt` `{docId}` | Kundendatei als Fahrzeugdokument kopieren |
| GET | `/api/requests/{id}/uploads/{uploadId}/file` | Kundendatei herunterladen |

### Öffentlich (ohne Login, Header `X-Intake-Token`)
Nie Token in der URL der API. Antworten: `Cache-Control: no-store`, `X-Robots-Tag: noindex`, `Referrer-Policy: no-referrer`. Rate Limits: 120 Anfragen/Minute je IP, 20 ungültige Links/15 Min je IP, 40 Uploads/10 Min je Anfrage.

| Methode | Pfad | Zweck |
|---|---|---|
| GET | `/api/public/intake` | Nur freigegebene Fahrzeuge (Marke, Modell, Jahr) und Felder sowie eigene Eingaben/Uploads |
| POST | `/api/public/intake/vehicles/{vehicleId}/save` `{values}` | Zwischenspeichern (Format geprüft, Pflichtfelder dürfen fehlen) |
| POST | `/api/public/intake/vehicles/{vehicleId}/submit` `{values}` | Absenden (danach schreibgeschützt) |
| POST | `/api/public/intake/submit-all` `{vehicles:{id: values}}` | Alles absenden – nur wenn alle gültig sind |
| POST | `/api/public/intake/vehicles/{vehicleId}/uploads?kind=foto\|dokument` | Rohdaten, Header `X-File-Name` (URL-kodiert). Typ per Inhalt geprüft (JPG/PNG/WebP/HEIC, Dokumente zusätzlich PDF), max. `INTAKE_UPLOAD_MAX_BYTES`, 10 je Bereich |
| DELETE | `/api/public/intake/uploads/{uploadId}` | Eigene Datei entfernen (solange nicht abgesendet) |

Fehler: 404 unbekannter/ersetzter Link oder fremdes Fahrzeug, 410 abgelaufen/widerrufen, 409 bereits abgesendet, 422 Validierung, 429 Rate Limit.
