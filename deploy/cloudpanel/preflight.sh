#!/usr/bin/env bash
# Read-only checks. Changes nothing. Usage: ./preflight.sh [--build-frontend]
source "$(dirname "$0")/lib.sh"
refuse_root
NEED_NODE=0; [ "${1:-}" = "--build-frontend" ] && NEED_NODE=1
FAIL=0; fail() { warn "$*"; FAIL=1; }

info "Ziel: $DOMAIN · Projektroot $PROJECT_ROOT · Daten $DATA_DIR"
[ "$(id -un)" = "$SITE_USER" ] || warn "Aktueller Benutzer $(id -un) ≠ Site-User $SITE_USER (Rechte prüfen)."

# PHP
[ -n "$PHP_BIN" ] && [ -x "$PHP_BIN" ] || die "PHP nicht gefunden (PHP_BIN setzen, z. B. /usr/bin/php8.5)."
PV="$(php_cli -r 'echo PHP_VERSION;')"
version_ge "$PV" "$MIN_PHP" && ok "PHP $PV ($PHP_BIN)" || fail "PHP $PV < $MIN_PHP"
for ext in ctype iconv intl mbstring pdo_mysql xml sodium json tokenizer fileinfo; do
  php_cli -m | grep -qix "$ext" || fail "PHP-Erweiterung fehlt: $ext"
done
php_cli -m | grep -qix "zend opcache" || warn "OPcache nicht aktiv im CLI (für FPM in CloudPanel prüfen)."
ok "PHP-Erweiterungen geprüft"

# Composer
[ -n "$COMPOSER_BIN" ] || fail "Composer nicht gefunden (COMPOSER_BIN setzen)."
[ -n "$COMPOSER_BIN" ] && ok "Composer $(composer_cli --version --no-ansi 2>/dev/null | head -n1 | awk '{print $3}')"

# Node (only when building on the server)
if [ "$NEED_NODE" = "1" ]; then
  if command -v node >/dev/null; then
    NV="$(node -p 'process.versions.node')"; [ "${NV%%.*}" -ge "$MIN_NODE_MAJOR" ] && ok "Node $NV" || fail "Node $NV < $MIN_NODE_MAJOR"
    command -v npm >/dev/null || fail "npm fehlt"
  else fail "Node fehlt – oder Frontend lokal bauen und mit --frontend-dist übergeben."; fi
fi

# Project root / document root
[ -d "$PROJECT_ROOT" ] || fail "Projektroot fehlt: $PROJECT_ROOT"
[ -d "$PROJECT_ROOT/public" ] || fail "DocumentRoot fehlt: $PROJECT_ROOT/public"
[ -w "$PROJECT_ROOT" ] || fail "Projektroot nicht beschreibbar für $(id -un)"
if [ -f "$PROJECT_ROOT/public/index.php" ] && ! grep -q "App\\\\Kernel" "$PROJECT_ROOT/public/index.php"; then
  warn "public/index.php ist keine ImportFUX/Symfony-Datei (z. B. CloudPanel-Platzhalter). Deploy sichert sie vor dem Ersetzen."
fi

# Config
ENVF="$PROJECT_ROOT/.env.local"
if [ ! -f "$ENVF" ] && [ ! -f "$PROJECT_ROOT/.env.local.php" ]; then
  fail ".env.local fehlt. Vorlage: cp $REPO_ROOT/backend/.env.example $ENVF && chmod 600 $ENVF && nano $ENVF"
else
  [ -f "$ENVF" ] && { M="$(stat -c %a "$ENVF")"; [ "$M" = "600" ] || [ "$M" = "640" ] || fail ".env.local hat Rechte $M (erwartet 600)"; }
  if [ -f "$ENVF" ] && grep -Eq 'CHANGE_ME|IMPORTFUX_DB_PASSWORD' "$ENVF"; then fail ".env.local enthält noch Platzhalter"; fi
  P="$(db_params)" || die "DATABASE_URL nicht lesbar"; eval "$P"
  [ "$DB_SCHEME" = "mysql" ] || fail "DATABASE_URL muss mysql:// sein"
  [ "$DB_NAME" = "$EXPECT_DB_NAME" ] || warn "DB-Name '$DB_NAME' ≠ erwartet '$EXPECT_DB_NAME'"
  [ "$DB_USER" = "$EXPECT_DB_USER" ] || warn "DB-User '$DB_USER' ≠ erwartet '$EXPECT_DB_USER'"
  [ "$DB_HOST:$DB_PORT" = "$EXPECT_DB_HOST:$EXPECT_DB_PORT" ] || warn "DB-Host '$DB_HOST:$DB_PORT' ≠ erwartet '$EXPECT_DB_HOST:$EXPECT_DB_PORT'"
  [ "$DB_PASS_SET" = "1" ] || fail "DB-Passwort fehlt in DATABASE_URL"
  if SV="$(db_check)"; then
    ok "MySQL erreichbar ($DB_HOST:$DB_PORT): Version $SV"
    WANT="${SV%%-*}"; case "$SV" in *MariaDB*) WANT="mariadb-${SV%%-*}";; esac
    [ "$DB_SERVER_VERSION" = "$WANT" ] || warn "serverVersion in DATABASE_URL ist '$DB_SERVER_VERSION', Server meldet '$SV' → serverVersion=$WANT setzen."
  else fail "Keine Datenbankverbindung (Host/Port/User/Passwort prüfen)"; fi
fi

# Data + backups
for d in "$DATA_DIR" "$BACKUP_DIR"; do
  if [ -d "$d" ]; then [ -w "$d" ] && ok "beschreibbar: $d" || fail "nicht beschreibbar: $d"
  else info "wird angelegt: $d"; fi
done
case "$DATA_DIR" in "$PROJECT_ROOT/public"*) fail "DATA_DIR darf nicht im DocumentRoot liegen";; esac
command -v mysqldump >/dev/null && ok "mysqldump vorhanden" || fail "mysqldump fehlt (für Backups nötig)"
command -v rsync >/dev/null || fail "rsync fehlt"
FREE_MB=$(df -Pm "$PROJECT_ROOT" 2>/dev/null | awk 'NR==2{print $4}'); [ "${FREE_MB:-0}" -gt 1024 ] && ok "Freier Speicher ${FREE_MB} MB" || warn "Wenig freier Speicher: ${FREE_MB:-?} MB"

# HTTPS (informational)
if command -v curl >/dev/null; then
  if curl -fs -o /dev/null --max-time 10 "https://$DOMAIN/"; then ok "HTTPS erreichbar: https://$DOMAIN"; else warn "https://$DOMAIN nicht erreichbar oder Zertifikat ungültig (CloudPanel → SSL/TLS → Let's Encrypt)."; fi
fi

[ "$FAIL" = "0" ] && ok "Preflight bestanden" || die "Preflight fehlgeschlagen – siehe Hinweise oben."
