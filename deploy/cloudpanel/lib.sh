# shellcheck shell=bash
# Shared helpers for the ImportFUX CloudPanel scripts. Every value can be overridden via environment.
set -Eeuo pipefail
umask 027

: "${DOMAIN:=import.fux.business}"
: "${SITE_USER:=importfux}"
: "${PROJECT_ROOT:=/home/importfux/htdocs/import.fux.business}"
: "${DATA_DIR:=/home/importfux/importfux-data}"          # private documents (outside htdocs)
: "${BACKUP_DIR:=/home/importfux/backups/importfux}"
: "${PHP_BIN:=$(command -v php8.5 || command -v php || true)}"
: "${COMPOSER_BIN:=$(command -v composer || true)}"
: "${EXPECT_DB_NAME:=importfux}"
: "${EXPECT_DB_USER:=importfux}"
: "${EXPECT_DB_HOST:=127.0.0.1}"
: "${EXPECT_DB_PORT:=3306}"
: "${MIN_PHP:=8.4.1}"
: "${MIN_NODE_MAJOR:=20}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
CONSOLE="$PROJECT_ROOT/bin/console"

if [ -t 1 ]; then R=$'\e[31m'; G=$'\e[32m'; Y=$'\e[33m'; N=$'\e[0m'; else R=; G=; Y=; N=; fi
info() { printf '%s\n' "• $*"; }
ok()   { printf '%s\n' "${G}✓${N} $*"; }
warn() { printf '%s\n' "${Y}!${N} $*" >&2; }
die()  { printf '%s\n' "${R}✗ $*${N}" >&2; exit 1; }

trap 'die "Abbruch in Zeile $LINENO (Befehl: $BASH_COMMAND)"' ERR

refuse_root() {
  if [ "$(id -u)" -eq 0 ] && [ "${ALLOW_ROOT:-0}" != "1" ]; then
    die "Nicht als root ausführen. Als Site-User '$SITE_USER' anmelden (CloudPanel: su - $SITE_USER)."
  fi
}

php_cli() { "$PHP_BIN" "$@"; }
# Runs composer with the chosen PHP (CloudPanel: several PHP versions installed) when composer is a PHP file/phar.
composer_cli() {
  if head -c 200 "$COMPOSER_BIN" | grep -aq -e 'php' -e '__HALT_COMPILER'; then "$PHP_BIN" "$COMPOSER_BIN" "$@"; else "$COMPOSER_BIN" "$@"; fi
}
console() { php_cli "$CONSOLE" --no-interaction "$@"; }

# DATABASE_URL helpers (password never printed; see dburl.php)
db_params() { php_cli "$SCRIPT_DIR/dburl.php" "$PROJECT_ROOT" params; }
db_check()  { php_cli "$SCRIPT_DIR/dburl.php" "$PROJECT_ROOT" check; }
# Temporary MySQL option file (0600) so the password never appears in argv / process list. Caller removes it.
mysql_defaults_file() { local f; f="$(mktemp)"; chmod 600 "$f"; php_cli "$SCRIPT_DIR/dburl.php" "$PROJECT_ROOT" mycnf > "$f"; printf '%s' "$f"; }

version_ge() { [ "$(printf '%s\n%s\n' "$2" "$1" | sort -V | head -n1)" = "$2" ]; }

confirm() {
  [ "${ASSUME_YES:-0}" = "1" ] && return 0
  local a; read -r -p "$1 [ja/NEIN] " a; [ "$a" = "ja" ]
}
