#!/usr/bin/env bash
# Read-only HTTP smoke tests against the live site. Usage: ./smoke.sh [BASE_URL]
source "$(dirname "$0")/lib.sh"
trap - ERR; set +e   # every check reports itself; a failed request must not abort the run
BASE="${1:-${SMOKE_BASE:-https://$DOMAIN}}"; FAIL=0
code() { curl -s -o /dev/null -w '%{http_code}' --max-time 15 "$@"; }
check() { local want="$1" got="$2" what="$3"; if [[ "$got" =~ ^($want)$ ]]; then ok "$what → $got"; else warn "$what → $got (erwartet $want)"; FAIL=1; fi; }

H="$(curl -fsS --max-time 15 "$BASE/api/health" || true)"
[[ "$H" == *'"status":"ok"'* ]] && ok "GET /api/health → $H" || { warn "GET /api/health → '${H:-keine Antwort}'"; FAIL=1; }
check 401 "$(code "$BASE/api/state")" "GET /api/state ohne Anmeldung"
check 403 "$(code -X PUT -H 'Content-Type: application/json' -d '{}' "$BASE/api/settings")" "PUT /api/settings ohne CSRF"
check 404 "$(code "$BASE/api/gibt-es-nicht")" "GET /api/gibt-es-nicht (Symfony, nicht SPA)"
check 200 "$(code "$BASE/")" "GET / (SPA)"
check 200 "$(code "$BASE/fahrzeuge")" "GET /fahrzeuge (SPA-Fallback)"
check 404 "$(code -H 'X-Intake-Token: ungueltig-ungueltig-ungueltig-ungueltig-1234' "$BASE/api/public/intake")" "GET /api/public/intake mit ungültigem Link"
check 403 "$(code -X POST -H 'Content-Type: application/json' -d '{}' "$BASE/api/public/intake/submit-all")" "POST Kunden-API ohne Zugangsschlüssel"
check 401 "$(code "$BASE/api/requests")" "GET /api/requests ohne Anmeldung"
check 200 "$(code "$BASE/erfassung/smoke-test")" "GET /erfassung/… (SPA)"
hdr=$(curl -skI "$BASE/erfassung/smoke-test" | tr -d '\r' | tr 'A-Z' 'a-z')
if grep -q '^x-robots-tag: .*noindex' <<<"$hdr" && grep -q '^referrer-policy: no-referrer' <<<"$hdr"; then ok "/erfassung: noindex + no-referrer"; else warn "/erfassung: X-Robots-Tag/Referrer-Policy fehlen (Vhost-Snippet übernehmen)"; FAIL=1; fi
BODY="$(curl -s --max-time 15 "$BASE/fahrzeuge")"; [[ "$BODY" == *'<html'* && "$BODY" != *'Symfony'* ]] && ok "SPA liefert index.html" || { warn "SPA-Fallback liefert kein index.html"; FAIL=1; }
# Backend files live outside public/. Allowed answers: 403/404 or the SPA index.html – never the file itself.
for f in .env .env.local composer.json composer.lock src/Kernel.php var/log/prod.log config/packages/security.yaml index.php.bak; do
  C="$(code "$BASE/$f")"; BODY="$(curl -s --max-time 15 "$BASE/$f" | head -c 4000)"
  if [[ "$C" =~ ^(403|404)$ ]] || [[ "$C" = 200 && "$BODY" == *'<html'* && "$BODY" != *'DATABASE_URL'* && "$BODY" != *'"require"'* ]]; then ok "GET /$f → $C (nicht ausgeliefert)"
  else warn "GET /$f → $C – Datei möglicherweise öffentlich!"; FAIL=1; fi
done
SRC="$(curl -s --max-time 15 "$BASE/api/health" | head -c 200)"; [[ "$SRC" != *'<?php'* ]] || { warn "PHP-Quelltext wird ausgeliefert – Nginx-/api-Block prüfen!"; FAIL=1; }
SID="$(curl -s -D - -o /dev/null --max-time 15 "$BASE/api/auth/session" | tr -d '\r' | grep -i '^set-cookie: IMPORTFUX_SID' || true)"
if [ -n "$SID" ]; then
  for a in httponly samesite=strict; do [[ "${SID,,}" == *"$a"* ]] && ok "Session-Cookie: $a" || { warn "Session-Cookie ohne $a"; FAIL=1; }; done
  [[ "$BASE" != https://* ]] || { [[ "${SID,,}" == *secure* ]] && ok "Session-Cookie: secure" || { warn "Session-Cookie ohne Secure (HTTPS-Erkennung prüfen)"; FAIL=1; }; }
else warn "Kein Session-Cookie von /api/auth/session"; FAIL=1; fi
if [[ "$BASE" == https://* ]]; then
  HOST="${BASE#https://}"; HOST="${HOST%%/*}"
  check '301|302|307|308' "$(code "http://$HOST/")" "HTTP → HTTPS-Weiterleitung"
fi
[ "$FAIL" = "0" ] && ok "Smoke-Tests bestanden" || die "Smoke-Tests mit Fehlern"
