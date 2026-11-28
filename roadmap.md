# Roadmap

- [x] ImportFUX Prototyp bauen (Dashboard, Fahrzeuge, Detail-Tabs, Wissen, Vorlagen, Einstellungen, Backup)
- [x] Nutzerfrage: sinnvolle nächste Schritte vorschlagen

## Phase 2
- [x] Migration v2 + Sicherstellung 4 Startfahrzeuge
- [x] Umrüstungsmatrix, Bestandsaufnahme, Unteraufgaben/Abschlussprüfung
- [x] Werkzeuge, Recherche-Notizen, Vorher/Nachher, Abschlussbericht
- [x] Globale Aufgaben (Filter+Kanban), Dashboard nächste Schritte

## Phase 3
- [x] Datenmodell v3 + Migration
- [x] Geführter Arbeitsbereich je Fahrzeug (7 Phasen)
- [x] Recherchevorlagen + Recherchecenter (Suchlinks, Übernahme)
- [x] Marktvergleichsmatrix
- [x] Diagnose-Import, DTCs, Vorher/Nachher, Funktionsprüfung, Arbeitskarte

## Phase 4
- [x] Datenmodell v4 (Chat, VIN-Decodes, Integrationseinstellungen)
- [x] Backend-Adapter + Verträge (docs/INTEGRATION.md)
- [x] VIN-Prüfung + Decoder-Vorschau + selektive Übernahme
- [x] KI-Assistent global/pro Fahrzeug mit Kontextauswahl, Vorlagen, Entwürfen
- [x] Einstellungen Integration + Testverbindung

## Phase 5/6 – Selbst-Hosting
- [x] Symfony-8-Backend in backend/ (Entities, Migration, REST, Validierung)
- [x] Login mit Session-Cookie + CSRF, Admin-CLI, idempotenter Seed
- [x] Private Dokumentablage, KI/VIN-Provider serverseitig
- [x] Frontend Server-Modus (same-origin /api), Demo klar gekennzeichnet, Import mit Duplikatprüfung
- [x] Nginx, .env.example, Deployment-Anleitung, Tests

## CloudPanel-Deployment
- [x] Skripte preflight/deploy/backup/admin/smoke/rollback für import.fux.business
- [x] Nginx-Vhost-Snippet ohne FPM-Angaben, SPA und /api getrennt
- [x] Integrationsfehler behoben (Passwort mit %, /api-Quelltext, unnötiger Settings-PUT, Speicherstatus)
- [ ] Ausführung auf dem echten VPS (wartet auf Nutzer)

## Kundenverwaltung & Fahrzeugdatenanfragen
- [x] Server: Kunden, Anfragen, Token-Links (nur Hash), öffentliche Erfassungs-API, Uploads, Versand über MAILER_DSN, Audit, Migration, Tests (Token-Isolation)
- [x] Datenmodell Frontend: Kunden, Fahrzeug-Kundenzuordnung, E-Mail-Vorlage (Version 5)
- [x] Oberflächen: Seite Kunden, Seite Anfragen (Erstellen, Vorschau, Versand, Link, Prüfung/Übernahme), öffentliche Seite /erfassung/{token}
- [x] Nginx-Snippet /erfassung/ (kein Access-Log, noindex, no-referrer), Deployment-Doku MAILER_DSN, Frontend-Tests
