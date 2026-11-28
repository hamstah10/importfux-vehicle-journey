# ImportFUX auf dem CloudPanel-VPS – import.fux.business

| | |
|---|---|
| Domain | `https://import.fux.business` |
| Site-User (CloudPanel) | `importfux` |
| Projektroot (Symfony) | `/home/importfux/htdocs/import.fux.business` |
| DocumentRoot | `/home/importfux/htdocs/import.fux.business/public` |
| PHP | 8.5 (CloudPanel-Site-Einstellung; CLI `php8.5`) |
| Datenbank | MySQL `importfux`, User `importfux`, `127.0.0.1:3306` (Preflight prüft das) |
| Private Dokumente | `/home/importfux/importfux-data/documents` (außerhalb htdocs) |
| Backups | `/home/importfux/backups/importfux` |
| Quell-Repo auf dem Server | `/home/importfux/importfux-src` (Git-Checkout, nicht im htdocs) |

Das DB-Passwort steht **nur** in `/home/importfux/htdocs/import.fux.business/.env.local` (chmod 600). Es gehört nicht ins Repository, nicht in Skripte und nicht in die Shell-History.

## Aufbau

```text
/home/importfux/htdocs/import.fux.business/     <- Symfony-Projekt (aus backend/ im Repo kopiert)
  .env            (Platzhalter, aus Repo)    .env.local   (echte Werte, nur Server)
  bin/ config/ migrations/ resources/ src/   vendor/ (composer)   var/ (Cache, Logs, Sessions)
  public/
    index.php     <- Symfony-Frontcontroller, beantwortet nur /api/*
    index.html    <- Vite-SPA (aus dist/client)
    assets/       <- gehashte JS/CSS-Dateien
```

Nginx (CloudPanel-Vhost): `/api/*` → `index.php` (Symfony), `/assets/*` → Dateien, alles andere → `index.html`.
`deploy.sh` kopiert den Build so nach `public/`, dass `index.php` nie überschrieben wird.

## Skripte (`deploy/cloudpanel/`)

| Skript | Wirkung | Standardverhalten |
|---|---|---|
| `preflight.sh` | prüft PHP-Version/-Erweiterungen, Composer, optional Node, `.env.local`, DB-Verbindung + `serverVersion`, Verzeichnisse, mysqldump, HTTPS | nur lesend |
| `deploy.sh` | Installation **und** Update | ohne `--apply` nur Preflight + Plan + Probelauf |
| `backup.sh` | DB-Dump, Dokumente, Code, `.env.local` mit Prüfsummen | löscht nichts (`--keep N` ab 3 optional) |
| `admin.sh` | persönlichen Admin anlegen / mit `--replace` Passwort zurücksetzen | fragt Passwort verdeckt ab |
| `smoke.sh` | HTTP-Prüfungen gegen die Live-Seite | nur lesend |
| `rollback.sh` | Code (optional DB + Dokumente) aus einem Backup | ohne `--apply` Probelauf, DB nur nach Eingabe des DB-Namens, sichert vorher den aktuellen Stand |

Alle Skripte laufen als Site-User `importfux` (nicht als root) und verwenden standardmäßig die Werte oben. Abweichungen per Umgebungsvariable, z. B. `PHP_BIN=/usr/bin/php8.5`.

## 1. Einmalige Vorbereitung (CloudPanel-Oberfläche)

1. **Site**: `import.fux.business` existiert als PHP-Site mit Site-User `importfux`. PHP-Version **8.5** einstellen. Die übrigen PHP-Einstellungen von CloudPanel bleiben, nur bei Bedarf erhöhen: `memory_limit` ≥ 256M, `upload_max_filesize` und `post_max_size` ≥ 60M, `max_execution_time` ≥ 120.
2. **Root-Verzeichnis**: `import.fux.business/public` (wie bereits eingerichtet).
3. **Datenbank**: `importfux` mit User `importfux` ist angelegt. Das Passwort steht nur in CloudPanel und später in `.env.local`.
4. **SSL/TLS**: Let's-Encrypt-Zertifikat für `import.fux.business` ausstellen und die HTTP→HTTPS-Weiterleitung aktivieren.
5. **Vhost**: In CloudPanel unter *Vhost* den Inhalt von `deploy/cloudpanel/nginx-vhost-snippet.conf` einfügen. Die Anleitung steht in der Datei. Kurz gesagt: Nur den bestehenden Block `location / {…}` ersetzen und die neuen Blöcke **vor** den PHP-Block setzen. Den PHP-Block mit `fastcgi_pass` (von CloudPanel verwaltet) **nicht** ändern. Danach speichern; CloudPanel testet die Konfiguration und lädt Nginx neu.
6. **SSH als Site-User** (CloudPanel → Site → SSH/FTP → SSH-User, oder `su - importfux`).

## 2. Erstinstallation

```bash
# als importfux
git clone <IHR-REPO> /home/importfux/importfux-src
cd /home/importfux/importfux-src

# Konfiguration anlegen (nur einmal) – Passwort nur hier eintragen
cp backend/.env.example /home/importfux/htdocs/import.fux.business/.env.local
chmod 600 /home/importfux/htdocs/import.fux.business/.env.local
nano /home/importfux/htdocs/import.fux.business/.env.local
#   APP_SECRET:   php8.5 -r 'echo bin2hex(random_bytes(32)), PHP_EOL;'
#   DATABASE_URL: Passwort URL-kodiert eintragen (@ → %40, : → %3A, / → %2F, # → %23, % → %25)
#   serverVersion: der Wert, den preflight.sh meldet (z. B. 8.0.36 oder mariadb-10.11.6)

# Prüfen (ändert nichts) – zeigt DB-Version, Erweiterungen, fehlende Werte
deploy/cloudpanel/preflight.sh --build-frontend

# Plan + Probelauf (ändert nichts)
deploy/cloudpanel/deploy.sh --build-frontend

# Ausführen: Backup → Backend → composer → Migrationen → Frontend → Rechte → Smoke-Tests
deploy/cloudpanel/deploy.sh --build-frontend --apply
#   optional --seed : die vier Start-Fahrzeugakten (idempotent, ohne erfundene Daten)

# Persönlichen Admin anlegen (kein Standardpasswort, min. 12 Zeichen)
deploy/cloudpanel/admin.sh --username <ihr-name>
```

Ist auf dem Server kein Node ≥ 20 installiert, das Frontend lokal bauen (`npm ci && npm run build:selfhost`), `dist/client` hochladen (z. B. nach `/home/importfux/importfux-dist`) und `--frontend-dist /home/importfux/importfux-dist` statt `--build-frontend` verwenden.

Liegt in `public/` noch die Platzhalter-`index.php` von CloudPanel, verschiebt `deploy.sh` sie nach `…/backups/importfux/replaced-files/`. Sie wird nicht gelöscht.

## 3. Updates

```bash
cd /home/importfux/importfux-src && git pull
deploy/cloudpanel/deploy.sh --build-frontend            # Plan ansehen
deploy/cloudpanel/deploy.sh --build-frontend --apply    # inkl. automatischem Backup vorher
```

Ein Update ersetzt nur `bin/ config/ migrations/ resources/ src/`, `composer.json/.lock`, `symfony.lock`, `.env`, `.env.example`, `public/index.php`, `public/index.html` und neue Assets.
Unverändert bleiben `.env.local`, `var/`, die Dokumentablage, Backups und alte Assets (geöffnete Browser-Tabs funktionieren weiter).

## 4. Rechte

CloudPanel führt PHP-FPM als Site-User `importfux` aus. Deshalb gehören alle Dateien `importfux`, und es ist kein `chown` und kein `www-data` nötig. `deploy.sh` setzt:
- `.env.local` 600, `var/`, `vendor/` und die Dokumentablage 750, Backend-Code 750/640, `bin/console` 750
- `public/` 755/644 (Nginx muss es lesen können)
- Projektroot und übergeordnete Verzeichnisse bleiben, wie CloudPanel sie angelegt hat.

## 5. HTTPS und Cookies

- Zertifikat und Weiterleitung kommen von CloudPanel (Abschnitt 1.4).
- Das Session-Cookie `IMPORTFUX_SID` ist `HttpOnly` und `SameSite=Strict` und wird bei HTTPS automatisch `Secure` (CloudPanel übergibt `HTTPS=on` an PHP-FPM; `smoke.sh` prüft das).
- HSTS erst nach erfolgreichem Zertifikat aktivieren (optionale Zeilen im Snippet).

## 6. Backups

```bash
deploy/cloudpanel/backup.sh                         # manuell
crontab -e   # als importfux, täglich 02:30, 14 Stände behalten:
30 2 * * * /home/importfux/importfux-src/deploy/cloudpanel/backup.sh --label daily --keep 14 >> /home/importfux/backups/backup.log 2>&1
```

Das Passwort gelangt nur über eine temporäre Datei mit Rechten 600 an `mysqldump` und erscheint nicht in der Prozessliste. Backups regelmäßig auf ein zweites System kopieren (z. B. CloudPanel-Remote-Backup oder `rsync` auf einen anderen Rechner).
Zusätzlich kann in der App jederzeit ein JSON-Backup exportiert werden.

## 7. Smoke-Tests

```bash
deploy/cloudpanel/smoke.sh                 # https://import.fux.business
```

Geprüft wird:
- `/api/health` antwortet mit JSON (nicht mit PHP-Quelltext).
- `/api/state` liefert ohne Anmeldung 401.
- Schreiben ohne CSRF-Token liefert 403.
- Unbekannte `/api`-Pfade liefern 404 von Symfony.
- SPA-Routen liefern `index.html`.
- `.env`, `composer.json`, `var/log` usw. werden nicht ausgeliefert.
- Das Cookie hat die richtigen Flags.
- HTTP leitet auf HTTPS weiter.

Im Browser danach:
1. Anmelden; oben steht „Server: gespeichert“.
2. Eine Kategorie hinzufügen und die Seite neu laden: Die Kategorie ist noch da.
3. Ein Dokument hoch- und wieder herunterladen.
4. Abmelden.

## 8. Lokale Demo-Daten übernehmen

In der lokalen Demo unter *Einstellungen → Backup exportieren* sichern. Dann auf `import.fux.business` angemeldet *Backup importieren* wählen.
Es folgt eine Vorschau mit neuen Datensätzen und Duplikaten. Vorhandene IDs werden übersprungen, nie überschrieben, und geschrieben wird erst nach Bestätigung.

## 9. Rollback

```bash
ls /home/importfux/backups/importfux/
deploy/cloudpanel/rollback.sh /home/importfux/backups/importfux/<STAND>-pre-deploy              # Probelauf
deploy/cloudpanel/rollback.sh /home/importfux/backups/importfux/<STAND>-pre-deploy --apply      # Code + Frontend
deploy/cloudpanel/rollback.sh /home/importfux/backups/importfux/<STAND>-pre-deploy --apply --with-db   # + Datenbank + Dokumente
```

`rollback.sh` prüft die Prüfsummen und sichert den aktuellen Stand vorher. Die Dokumentablage wird nur umbenannt, nicht gelöscht.
Hat ein Update Migrationen ausgeführt, gehört zum Code-Rollback in der Regel auch `--with-db`.

## 10. KI und VIN (optional)

In `.env.local` eintragen und anschließend `php8.5 bin/console cache:clear` ausführen:
- KI: `AI_PROVIDER=openai_compatible`, `AI_API_BASE_URL`, `AI_API_KEY`, `AI_MODEL`
- VIN: `VIN_PROVIDER=nhtsa_vpic` (US-Datenbank, für Nicht-US-Fahrzeuge oft lückenhaft) oder `http_json`

Ohne diese Werte antworten die Dienste mit „nicht konfiguriert“; simulierte Antworten gibt es nicht. In der App zusätzlich unter *Einstellungen → Integrationen* aktivieren.

## 10a. Kunden-Datenanfragen und E-Mail

Kunden öffnen `https://import.fux.business/erfassung/<schlüssel>` ohne Konto. Damit das sicher funktioniert:

1. **Vhost-Snippet aktualisieren**: Der Block `location ^~ /erfassung/` (aus `nginx-vhost-snippet.conf`) schaltet das Access-Log für diese Adressen ab, denn der Schlüssel steht in der URL. Außerdem setzt er `noindex` und `no-referrer`. `smoke.sh` prüft das.
2. **E-Mail-Versand (optional)** in `.env.local` eintragen:
   ```
   MAILER_DSN=smtp://BENUTZER:PASSWORT@smtp.ihr-anbieter.de:587
   MAILER_FROM="ImportFUX <anfragen@import.fux.business>"
   ```
   Danach `php8.5 bin/console cache:clear` ausführen. Sonderzeichen im Passwort müssen URL-kodiert werden.
   - Für die Absenderdomain müssen beim Mailanbieter SPF und DKIM eingerichtet sein, sonst landen Mails im Spam.
   - Ohne diese Werte versendet die App nichts. Die Versandhistorie zeigt dann ehrlich „Nicht versendet – E-Mail nicht eingerichtet“, und Sie können den Link kopieren und selbst weitergeben.
3. **PHP-Erweiterung `fileinfo`** wird für die Typprüfung von Uploads benötigt (`preflight.sh` prüft sie).
4. **Upload-Grenze**: Standard sind 15 MB je Datei (`INTAKE_UPLOAD_MAX_BYTES`). Die Nginx-Grenze `client_max_body_size 60m` reicht dafür.

So funktioniert ein Link:
- In der Datenbank steht nur der SHA-256-Hash des Schlüssels.
- „Neuer Link“ und jede Erinnerung erzeugen einen neuen Schlüssel; der vorherige wird ungültig.
- Ein Link ist standardmäßig 14 Tage gültig (einstellbar von 1 bis 90 Tagen). Die Frist zählt ab Versand bzw. Erzeugung des Links.
- Ein widerrufener Link funktioniert sofort nicht mehr. Nach dem vollständigen Absenden bleibt die Seite lesbar, aber schreibgeschützt.

Kundeneingaben landen getrennt von der Fahrzeugakte. In *Datenanfragen → Anfrage* sehen Sie den Vergleich und übernehmen Feld für Feld selbst.

## 11. Fehlersuche

| Symptom | Ursache / Lösung |
|---|---|
| `/api/health` zeigt PHP-Quelltext | Im `/api/`-Block steht `try_files` statt `rewrite ^ /index.php last;` → Snippet übernehmen |
| `/` zeigt Symfony-404 statt App | Block `location = /` aus dem Snippet fehlt (CloudPanel nutzt `index index.php …`) |
| API-Fehler kommen als HTML-Seite statt JSON | CloudPanels PHP-Block hat `fastcgi_intercept_errors on` **und** eine `error_page` → `error_page` für `/api/` entfernen |
| `You have requested a non-existent parameter` | ältere Konfiguration mit `resolve:` – mit aktuellem Stand behoben (URL-kodierte Passwörter erlaubt) |
| 403 „CSRF-Token“ | Seite neu laden; auch auf Proxy/CDN achten, der Cookies entfernt |
| Kundenlink zeigt „ungültig“ | Ein neuerer Link oder eine Erinnerung hat ihn ersetzt, oder die Anfrage wurde widerrufen → neuen Link erzeugen |
| Logs | `var/log/prod.log`, CloudPanel → Logs (Nginx/PHP-FPM) |

## 12. Was getestet wurde – und was nicht

In der Entwicklungsumgebung **nachgebildet und getestet** (PHP 8.5.12 CLI + FPM, MySQL 8.4.11, Nginx 1.30 mit einem Vhost im CloudPanel-Stil und dem Snippet):
- `preflight.sh`, `deploy.sh` (Probelauf, Erstinstallation mit CloudPanel-Platzhalter-`index.php`, Update ein zweites Mal), `admin.sh`, `backup.sh`, `rollback.sh --apply --with-db`, `smoke.sh`
- ein DB-Passwort mit Sonderzeichen (`@ : / "`)
- Browser: Anmeldung, Speichern auf dem Server, Neuladen
- alle Backend- und Frontend-Tests

**Nicht ausführbar:**
- der echte VPS, das echte CloudPanel-Vhost-Template und der echte FPM-Port
- Let's Encrypt, HTTPS-Cookie `Secure` unter echter Domain, HTTP→HTTPS-Weiterleitung
- Ihre MySQL-Version und Ihr DB-Passwort
- Cron, Remote-Backups, echte KI-/VIN-Anbieter
