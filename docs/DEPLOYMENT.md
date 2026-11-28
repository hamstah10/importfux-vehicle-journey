# ImportFUX – Selbst-Hosting auf dem eigenen VPS

Ziel: Frontend (statische SPA) und Symfony-API auf **einer** Domain, z. B. `https://importfux.example.de`.
Nginx liefert die SPA aus und leitet nur `/api/*` an PHP-FPM weiter. Keine Lovable Cloud, kein Supabase, keine öffentlichen Freigaben.

> Alle Platzhalter (`importfux.example.de`, `IMPORTFUX_DB_*`, Pfade, Benutzer) durch Ihre Werte ersetzen.
> Zugangsdaten gehören nur in `backend/.env.local` auf dem Server – nie ins Repository.

## 1. Voraussetzungen

- Linux-VPS mit Nginx, **PHP ≥ 8.4.1** (FPM + CLI) mit `ctype iconv intl mbstring pdo_mysql xml zip sodium opcache`
- Composer 2, Node.js ≥ 20 (oder Bun) zum Bauen des Frontends (Bauen kann auch lokal erfolgen)
- MySQL 8 (oder MariaDB ≥ 10.6 – dann `serverVersion=mariadb-10.x.y` in `DATABASE_URL`)
- Datenbank + Benutzer mit Rechten nur auf diese Datenbank (bereits angelegt)
- TLS-Zertifikat (z. B. certbot / Let's Encrypt)

## 2. Verzeichnisstruktur

```text
/var/www/importfux/
  releases/2026-11-28_1200/   <- je Deployment ein Release
    frontend/                 <- Inhalt von dist/client
    backend/                  <- Inhalt von backend/ (ohne var/, vendor/ wird per composer install erzeugt)
  current -> releases/2026-11-28_1200
  shared/backend.env.local    <- echte Konfiguration (chmod 640)
/var/lib/importfux/documents  <- private Dokumente (außerhalb Web-Root)
/var/lib/importfux/sessions   <- optional: Sessions außerhalb des Releases
/var/backups/importfux/       <- Backups
```

## 3. Erstinstallation

```bash
# als Deploy-Benutzer
R=/var/www/importfux/releases/$(date +%Y-%m-%d_%H%M)
mkdir -p "$R" /var/www/importfux/shared
git clone --depth 1 <IHR-REPO> /tmp/importfux-src

# Frontend bauen (Server-Modus, same-origin /api)
cd /tmp/importfux-src
npm ci                      # oder: bun install --frozen-lockfile
npm run build:selfhost      # = IMPORTFUX_SELFHOST=1 VITE_DATA_MODE=api vite build
cp -r dist/client "$R/frontend"

# Backend
cp -r backend "$R/backend"
cd "$R/backend"
cp .env.example /var/www/importfux/shared/backend.env.local   # einmalig, dann ausfüllen
ln -sf /var/www/importfux/shared/backend.env.local .env.local
composer install --no-dev --optimize-autoloader --classmap-authoritative
composer dump-env prod      # erzeugt .env.local.php (schneller, optional)
php bin/console cache:clear --env=prod

# Datenbank
php bin/console doctrine:migrations:migrate --no-interaction
php bin/console doctrine:schema:validate

# Persönlichen Admin anlegen (Passwort wird verdeckt abgefragt, min. 12 Zeichen, kein Standardpasswort)
php bin/console app:admin:create --username=<ihr-name>

# Optional: die vier Start-Fahrzeugakten (idempotent, überschreibt nichts, keine erfundenen Daten)
php bin/console app:seed:initial --dry-run
php bin/console app:seed:initial

ln -sfn "$R" /var/www/importfux/current
```

`APP_SECRET` erzeugen: `php -r 'echo bin2hex(random_bytes(32)), PHP_EOL;'`

## 4. Rechte

```bash
sudo mkdir -p /var/lib/importfux/documents
sudo chown -R www-data:www-data /var/lib/importfux
sudo chmod 750 /var/lib/importfux /var/lib/importfux/documents
# Code gehört dem Deploy-Benutzer, PHP darf nur var/ schreiben
sudo chown -R deploy:www-data "$R"
sudo find "$R" -type d -exec chmod 750 {} \; && sudo find "$R" -type f -exec chmod 640 {} \;
sudo chmod 750 "$R/backend/bin/console"
sudo mkdir -p "$R/backend/var" && sudo chown -R www-data:www-data "$R/backend/var" && sudo chmod 770 "$R/backend/var"
sudo chown deploy:www-data /var/www/importfux/shared/backend.env.local && sudo chmod 640 /var/www/importfux/shared/backend.env.local
```

Console-Befehle danach als `www-data` ausführen (`sudo -u www-data php bin/console …`), damit Cache-Dateien die richtigen Rechte haben.

## 5. Nginx + HTTPS

```bash
sudo cp deploy/nginx/importfux-headers.conf /etc/nginx/snippets/
sudo cp deploy/nginx/importfux.conf /etc/nginx/sites-available/importfux.conf   # Domain + PHP-Socket anpassen
sudo ln -s /etc/nginx/sites-available/importfux.conf /etc/nginx/sites-enabled/
sudo mkdir -p /var/www/letsencrypt
sudo certbot certonly --webroot -w /var/www/letsencrypt -d importfux.example.de
sudo nginx -t && sudo systemctl reload nginx
```

PHP-FPM: `upload_max_filesize`/`post_max_size` ≥ 60M, `memory_limit` ≥ 256M (Backup-Import mit eingebetteten Dokumenten), `opcache.enable=1`.
Session-Cookie: `HttpOnly`, `SameSite=Strict`, `Secure` automatisch bei HTTPS. Ohne HTTPS nicht produktiv betreiben.

## 6. Smoke-Tests nach jedem Deployment

```bash
D=https://importfux.example.de
curl -fsS $D/api/health                                   # {"status":"ok",...}
curl -s -o /dev/null -w '%{http_code}\n' $D/api/state      # 401 (ohne Anmeldung)
curl -s -o /dev/null -w '%{http_code}\n' -X PUT $D/api/settings -H 'Content-Type: application/json' -d '{}'   # 403 (CSRF)
curl -s -o /dev/null -w '%{http_code}\n' $D/fahrzeuge      # 200 (SPA-Fallback)
curl -s -o /dev/null -w '%{http_code}\n' $D/.env.local     # 404/403
curl -sI $D/ | grep -i -E 'strict-transport|content-security'
sudo -u www-data php /var/www/importfux/current/backend/bin/console doctrine:migrations:status
```

Im Browser: anmelden → Dashboard zeigt „Server: gespeichert“ → Kategorie in Einstellungen hinzufügen → Seite neu laden → Kategorie vorhanden → Dokument hochladen und herunterladen → abmelden.

## 7. Lokale Browserdaten einmalig übernehmen

1. In der bisherigen lokalen Demo: *Einstellungen → Backup exportieren* (JSON inkl. Dokumente).
2. Auf dem Server angemeldet: *Einstellungen → Backup importieren*.
3. Die Datei wird vollständig geprüft (Dry-Run). Die Vorschau zeigt neue Datensätze und Duplikate (gleiche ID → werden übersprungen, nie überschrieben). Erst nach Klick auf „… importieren“ wird geschrieben; bei einem Fehler wird nichts übernommen.

## 8. Backups

```bash
# /etc/cron.d/importfux-backup  (täglich 02:30)
30 2 * * * root /usr/local/bin/importfux-backup.sh
```

```bash
#!/bin/sh
# /usr/local/bin/importfux-backup.sh  – Zugangsdaten in /root/.my.cnf (chmod 600), nicht im Skript
set -eu
T=$(date +%F_%H%M); B=/var/backups/importfux; mkdir -p "$B"
mysqldump --single-transaction --routines --no-tablespaces IMPORTFUX_DB_NAME | gzip > "$B/db_$T.sql.gz"
tar -czf "$B/documents_$T.tar.gz" -C /var/lib/importfux documents
cp /var/www/importfux/shared/backend.env.local "$B/env_$T.local" && chmod 600 "$B/env_$T.local"
find "$B" -type f -mtime +30 -delete
```

Backups regelmäßig auf ein zweites System kopieren und eine Wiederherstellung testen:
`gunzip -c db_….sql.gz | mysql IMPORTFUX_DB_NAME` und `tar -xzf documents_….tar.gz -C /var/lib/importfux`.
Zusätzlich kann jederzeit in der App ein JSON-Backup exportiert werden.

## 9. Updates und Rollback

Update: neues Release wie in Abschnitt 3 bauen (ohne Admin/Seed), **vorher Backup**, dann
`doctrine:migrations:migrate`, Smoke-Tests, Symlink `current` umstellen, `systemctl reload php8.4-fpm`.

Rollback:
```bash
ln -sfn /var/www/importfux/releases/<VORHERIGES_RELEASE> /var/www/importfux/current
sudo systemctl reload php8.4-fpm nginx
# Nur falls das neue Release Migrationen ausgeführt hat und das alte Release sie nicht verträgt:
sudo -u www-data php bin/console doctrine:migrations:migrate prev --no-interaction   # im NEUEN Release ausführen, vor dem Umschalten
# Bei Datenproblemen: DB-Dump aus Abschnitt 8 wiederherstellen.
```
Alte Releases (z. B. die letzten 3) aufbewahren.

## 10. KI- und VIN-Provider (optional)

In `backend.env.local` setzen, danach `cache:clear`:
- `AI_PROVIDER=openai_compatible`, `AI_API_BASE_URL`, `AI_API_KEY`, `AI_MODEL` (beliebiger OpenAI-kompatibler Anbieter)
- `VIN_PROVIDER=nhtsa_vpic` (öffentliche US-Datenbank, ohne Schlüssel, für Nicht-US-Fahrzeuge oft lückenhaft) oder `http_json` mit `VIN_API_BASE_URL`/`VIN_API_KEY`

Ohne Konfiguration antworten `/api/ai/chat` und `/api/vin/decode` mit 503 „nicht konfiguriert“ – es gibt keine simulierten Antworten.
In der App zusätzlich unter *Einstellungen → Integrationen* den jeweiligen Dienst aktivieren.

## 11. Was in der Entwicklungsumgebung getestet wurde – und was nicht

Getestet (Sandbox, PHP 8.4.27, MySQL 8.4.11, Composer, Nginx 1.30):
- `composer update`, alle PHPUnit-Tests (Login/CSRF/Cookies, CRUD, Validierung, Dokumente, Import, Seed)
- Migration gegen MySQL 8.4 + `doctrine:schema:validate` (synchron), `app:admin:create`, `app:seed:initial` (zweimal = idempotent)
- Frontend-Build `build:selfhost`, Browser-Ablauf gegen PHP-Server + MySQL: Anmeldung, Speichern, Neuladen, Backup-Import mit Vorschau, Fehleranzeige bei Serverausfall
- `nginx -t` Syntaxprüfung der Site-Konfiguration

Nicht ausführbar / nicht getestet:
- Echter VPS, echte Domain, TLS/certbot, PHP-FPM-Socket, Dateirechte als `www-data`, Firewall
- MariaDB (nur MySQL 8.4 getestet), Ihre konkrete MySQL-Version
- Echte KI- und VIN-Provider-Aufrufe (keine Zugangsdaten; NHTSA nicht live abgefragt)
- Backup-/Restore-Skript und Rollback-Ablauf auf dem Server
- Session-Ablauf nach 8 h in Echtzeit, Login-Drosselung über 15 Minuten
