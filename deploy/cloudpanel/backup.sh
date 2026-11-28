#!/usr/bin/env bash
# Non-destructive backup: database dump, private documents, code (without vendor/var) and .env.local.
# Usage: ./backup.sh [--label text] [--keep N]   (--keep deletes only older ImportFUX backup folders, never by default)
source "$(dirname "$0")/lib.sh"
refuse_root
LABEL="manual"; KEEP=""
while [ $# -gt 0 ]; do case "$1" in --label) LABEL="$2"; shift 2;; --keep) KEEP="$2"; shift 2;; *) die "Unbekannte Option: $1";; esac; done
[[ "$LABEL" =~ ^[A-Za-z0-9_-]+$ ]] || die "Label nur A-Z a-z 0-9 _ -"

TS="$(date +%Y%m%d-%H%M%S)"; DEST="$BACKUP_DIR/$TS-$LABEL"
mkdir -p "$DEST"; chmod 700 "$BACKUP_DIR" "$DEST"
CNF="$(mysql_defaults_file)"; trap 'rm -f "$CNF"' EXIT
P="$(db_params)"; eval "$P"

info "Datenbank $DB_NAME → $DEST/db.sql.gz"
mysqldump --defaults-extra-file="$CNF" --single-transaction --quick --routines --triggers --no-tablespaces --default-character-set=utf8mb4 "$DB_NAME" | gzip -9 > "$DEST/db.sql.gz"
gzip -t "$DEST/db.sql.gz" && [ "$(gzip -dc "$DEST/db.sql.gz" | tail -n1 | grep -c 'Dump completed')" = "1" ] || die "Datenbank-Dump unvollständig"
ok "Datenbank gesichert ($(du -h "$DEST/db.sql.gz" | cut -f1))"

if [ -d "$DATA_DIR" ]; then tar -C "$(dirname "$DATA_DIR")" -czf "$DEST/documents.tar.gz" "$(basename "$DATA_DIR")"; ok "Dokumente gesichert"; else info "Keine Dokumentablage vorhanden ($DATA_DIR)"; fi
if [ -f "$PROJECT_ROOT/composer.json" ]; then
  tar -C "$PROJECT_ROOT" --exclude=./vendor --exclude=./var -czf "$DEST/code.tar.gz" .; ok "Code gesichert (ohne vendor/var)"
fi
[ -f "$PROJECT_ROOT/.env.local" ] && install -m 600 "$PROJECT_ROOT/.env.local" "$DEST/env.local"
( cd "$DEST" && sha256sum ./*.gz > SHA256SUMS ) && chmod 600 "$DEST"/*
ln -sfn "$DEST" "$BACKUP_DIR/latest"
ok "Backup fertig: $DEST"

if [ -n "$KEEP" ]; then
  [[ "$KEEP" =~ ^[0-9]+$ ]] && [ "$KEEP" -ge 3 ] || die "--keep muss ≥ 3 sein"
  mapfile -t OLD < <(find "$BACKUP_DIR" -mindepth 1 -maxdepth 1 -type d -regex '.*/[0-9]\{8\}-[0-9]\{6\}-[A-Za-z0-9_-]*' | sort | head -n -"$KEEP")
  for d in "${OLD[@]}"; do info "Entferne altes Backup $d"; rm -rf -- "$d"; done
fi
