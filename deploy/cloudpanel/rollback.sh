#!/usr/bin/env bash
# Restores code (and optionally the database) from a backup folder made by backup.sh / deploy.sh.
# A fresh backup of the current state is always taken first.
#   ./rollback.sh <backup-ordner>                     # zeigt nur, was passieren würde
#   ./rollback.sh <backup-ordner> --apply             # Code zurücksetzen
#   ./rollback.sh <backup-ordner> --apply --with-db   # zusätzlich Datenbank + Dokumente (Bestätigung durch Eingabe des DB-Namens)
source "$(dirname "$0")/lib.sh"
refuse_root
SRC="${1:-}"; shift || true; APPLY=0; WITHDB=0
while [ $# -gt 0 ]; do case "$1" in --apply) APPLY=1;; --with-db) WITHDB=1;; *) die "Unbekannte Option: $1";; esac; shift; done
[ -n "$SRC" ] && [ -d "$SRC" ] || die "Backup-Ordner angeben (siehe ls $BACKUP_DIR)."
( cd "$SRC" && sha256sum -c --quiet SHA256SUMS ) || die "Prüfsummen stimmen nicht – Backup beschädigt."
[ -f "$SRC/code.tar.gz" ] || die "code.tar.gz fehlt in $SRC"
info "Rollback aus $SRC: Code$([ "$WITHDB" = 1 ] && echo ' + Datenbank + Dokumente')"
[ "$APPLY" = "1" ] || { ok "Probelauf – nichts geändert. Mit --apply ausführen."; exit 0; }

P="$(db_params)"; eval "$P"
if [ "$WITHDB" = "1" ]; then
  read -r -p "Datenbank '$DB_NAME' wird mit dem Stand aus dem Backup überschrieben. Zum Bestätigen DB-Namen eingeben: " A
  [ "$A" = "$DB_NAME" ] || die "Abgebrochen."
fi
"$SCRIPT_DIR/backup.sh" --label pre-rollback

TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
tar -C "$TMP" -xzf "$SRC/code.tar.gz"
for d in bin config migrations resources src; do [ -d "$TMP/$d" ] && rsync -a --delete "$TMP/$d/" "$PROJECT_ROOT/$d/"; done
rsync -a --exclude=/.env.local --exclude=/var --exclude=/vendor --exclude=/bin --exclude=/config --exclude=/migrations --exclude=/resources --exclude=/src "$TMP/" "$PROJECT_ROOT/"
( cd "$PROJECT_ROOT" && APP_ENV=prod composer_cli install --no-dev --no-interaction --no-progress --optimize-autoloader --classmap-authoritative )
ok "Code zurückgesetzt"

if [ "$WITHDB" = "1" ]; then
  CNF="$(mysql_defaults_file)"; trap 'rm -f "$CNF"; rm -rf "$TMP"' EXIT
  gzip -dc "$SRC/db.sql.gz" | mysql --defaults-extra-file="$CNF" "$DB_NAME"
  ok "Datenbank wiederhergestellt"
  if [ -f "$SRC/documents.tar.gz" ]; then
    mv "$DATA_DIR" "$DATA_DIR.before-rollback-$(date +%s)" 2>/dev/null || true
    tar -C "$(dirname "$DATA_DIR")" -xzf "$SRC/documents.tar.gz"; ok "Dokumente wiederhergestellt (vorheriger Stand umbenannt, nicht gelöscht)"
  fi
fi
console cache:clear --env=prod
"$SCRIPT_DIR/smoke.sh" || true
ok "Rollback abgeschlossen. Hinweis: Wurde nur der Code zurückgesetzt, muss das alte Schema zur Datenbank passen."
