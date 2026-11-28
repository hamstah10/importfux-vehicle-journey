#!/usr/bin/env bash
# Install or update ImportFUX in the CloudPanel site. Idempotent. Without --apply only checks and shows the plan.
#
#   ./deploy.sh                       # Preflight + Plan (ändert nichts)
#   ./deploy.sh --apply               # Backup → Backend kopieren → composer → Migrationen → Frontend → Rechte → Smoke-Tests
#   Optionen: --build-frontend        Frontend auf dem Server bauen (Node ≥ 20 nötig)
#             --frontend-dist DIR     fertigen Build (Inhalt von dist/client) verwenden
#             --seed                  vier Start-Fahrzeugakten idempotent anlegen
#             --no-backup             kein Backup vorher (nur mit Bestätigung)
#             --skip-smoke            keine HTTP-Smoke-Tests am Ende
#             -y                      Rückfragen mit "ja" beantworten
source "$(dirname "$0")/lib.sh"
refuse_root

APPLY=0; BUILD=0; DIST=""; SEED=0; BACKUP=1; SMOKE=1
while [ $# -gt 0 ]; do case "$1" in
  --apply) APPLY=1;; --build-frontend) BUILD=1;; --frontend-dist) DIST="$2"; shift;; --seed) SEED=1;;
  --no-backup) BACKUP=0;; --skip-smoke) SMOKE=0;; -y) ASSUME_YES=1;; -h|--help) sed -n '2,13p' "$0"; exit 0;;
  *) die "Unbekannte Option: $1";; esac; shift; done

SRC_BACKEND="$REPO_ROOT/backend"
[ -f "$SRC_BACKEND/composer.json" ] && [ -f "$SRC_BACKEND/composer.lock" ] || die "Quell-Backend fehlt: $SRC_BACKEND"
case "$(realpath -m "$PROJECT_ROOT")" in "$(realpath -m "$REPO_ROOT")"*) die "PROJECT_ROOT darf nicht im Quell-Repository liegen.";; esac

PF=(); [ "$BUILD" = "1" ] && PF+=(--build-frontend)
"$SCRIPT_DIR/preflight.sh" "${PF[@]}"

# Owned backend paths: replaced completely (after backup). Everything else in PROJECT_ROOT is left alone.
OWNED_DIRS=(bin config migrations resources src)
TOP_FILES=(composer.json composer.lock symfony.lock .env .env.example)

if [ "$BUILD" = "1" ]; then DIST="$REPO_ROOT/dist/client"; fi
[ -n "$DIST" ] || DIST="$REPO_ROOT/dist/client"

echo; info "Plan:"
info "  Backend:  $SRC_BACKEND → $PROJECT_ROOT  (ersetzt: ${OWNED_DIRS[*]} + ${TOP_FILES[*]} + public/index.php)"
info "  Bleibt:   .env.local, var/, vendor/ (composer install), $DATA_DIR, übrige Dateien"
info "  Frontend: $DIST → $PROJECT_ROOT/public  (ohne index.php zu überschreiben; alte Assets bleiben erhalten)"
info "  Backup vorher: $([ "$BACKUP" = 1 ] && echo ja || echo NEIN) · Seed: $([ "$SEED" = 1 ] && echo ja || echo nein)"
if [ "$APPLY" = "0" ]; then
  echo; info "Änderungen am Backend (Probelauf):"
  for d in "${OWNED_DIRS[@]}"; do rsync -ani --delete "$SRC_BACKEND/$d/" "$PROJECT_ROOT/$d/" | sed 's/^/    /' | head -n 40; done
  ok "Probelauf beendet – nichts geändert. Zum Ausführen: $0 --apply"
  exit 0
fi

# 1. Frontend build / validation (before touching the server)
if [ "$BUILD" = "1" ]; then
  info "Baue Frontend (npm ci && npm run build:selfhost)"
  ( cd "$REPO_ROOT" && npm ci --no-audit --no-fund && npm run build:selfhost )
fi
[ -f "$DIST/index.html" ] && [ -d "$DIST/assets" ] || die "Kein Frontend-Build in $DIST (index.html/assets fehlen). --build-frontend oder --frontend-dist nutzen."
[ ! -e "$DIST/index.php" ] || die "Frontend-Build enthält index.php – Abbruch, damit die Symfony-Datei nicht überschrieben wird."
grep -q 'VITE_DATA_MODE\|/api' "$DIST"/assets/*.js || warn "Build enthält keinen Hinweis auf /api – wurde mit build:selfhost gebaut?"

# 2. Backup
if [ "$BACKUP" = "1" ]; then "$SCRIPT_DIR/backup.sh" --label pre-deploy
else confirm "Ohne Backup fortfahren?" || die "Abgebrochen."; fi

# 3. Foreign public/index.php (e.g. CloudPanel placeholder) is kept in the backup folder, not deleted
if [ -f "$PROJECT_ROOT/public/index.php" ] && ! grep -q 'App\\Kernel' "$PROJECT_ROOT/public/index.php"; then
  mkdir -p "$BACKUP_DIR/replaced-files"; mv "$PROJECT_ROOT/public/index.php" "$BACKUP_DIR/replaced-files/index.php.$(date +%s)"
  warn "Fremde public/index.php nach $BACKUP_DIR/replaced-files verschoben."
fi

# 4. Backend files
info "Kopiere Backend"
for d in "${OWNED_DIRS[@]}"; do rsync -a --delete --chmod=D750,F640 "$SRC_BACKEND/$d/" "$PROJECT_ROOT/$d/"; done
for f in "${TOP_FILES[@]}"; do install -m 640 "$SRC_BACKEND/$f" "$PROJECT_ROOT/$f"; done
mkdir -p "$PROJECT_ROOT/public"
install -m 644 "$SRC_BACKEND/public/index.php" "$PROJECT_ROOT/public/index.php"
chmod 750 "$PROJECT_ROOT/bin/console"
ok "Backend kopiert"

# 5. Dependencies
info "composer install (prod)"
( cd "$PROJECT_ROOT" && APP_ENV=prod composer_cli install --no-dev --no-interaction --no-progress --optimize-autoloader --classmap-authoritative )

# 6. Directories + permissions (PHP-FPM runs as the CloudPanel site user)
mkdir -p "$PROJECT_ROOT/var" "$DATA_DIR"
chmod 750 "$PROJECT_ROOT/var" "$DATA_DIR" "$PROJECT_ROOT/vendor"
[ -f "$PROJECT_ROOT/.env.local" ] && chmod 600 "$PROJECT_ROOT/.env.local"
grep -q '^DOCUMENT_STORAGE_DIR=' "$PROJECT_ROOT/.env.local" 2>/dev/null || warn "DOCUMENT_STORAGE_DIR nicht in .env.local gesetzt – Standard ist var/documents im Projektroot."

# 7. Cache + database
console cache:clear --env=prod
console cache:warmup --env=prod
console doctrine:migrations:migrate --allow-no-migration --all-or-nothing
console doctrine:schema:validate --skip-sync >/dev/null 2>&1 && ok "Doctrine-Mapping gültig"
console doctrine:schema:validate >/dev/null 2>&1 && ok "Datenbankschema synchron" || warn "Datenbankschema weicht vom Mapping ab (doctrine:schema:validate prüfen)."
[ "$SEED" = "1" ] && console app:seed:initial

# 8. Frontend into public/ (assets first, index.html last and atomically; never index.php)
info "Kopiere Frontend nach public/"
rsync -a --chmod=D755,F644 --exclude=/index.php --exclude=/index.html --exclude=/_headers --exclude=/_redirects "$DIST/" "$PROJECT_ROOT/public/"
install -m 644 "$DIST/index.html" "$PROJECT_ROOT/public/.index.html.new"
mv -f "$PROJECT_ROOT/public/.index.html.new" "$PROJECT_ROOT/public/index.html"
grep -q 'App\\Kernel' "$PROJECT_ROOT/public/index.php" || die "public/index.php fehlt oder wurde verändert!"
ok "Frontend installiert"

# 9. Admin present?
USERS="$(console dbal:run-sql 'SELECT COUNT(*) AS n FROM app_user' 2>/dev/null | grep -Eo '[0-9]+' | tail -n1 || echo '?')"
[ "$USERS" = "0" ] && warn "Noch kein Admin. Jetzt anlegen: $SCRIPT_DIR/admin.sh --username <name>"

# 10. Smoke tests
[ "$SMOKE" = "1" ] && "$SCRIPT_DIR/smoke.sh"
ok "Deployment abgeschlossen."
