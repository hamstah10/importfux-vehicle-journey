#!/usr/bin/env bash
# Creates the single personal admin (password asked hidden, min. 12 chars, no default password).
# Usage: ./admin.sh [--username NAME] [--replace]
source "$(dirname "$0")/lib.sh"
refuse_root
php_cli "$CONSOLE" app:admin:create "$@"
