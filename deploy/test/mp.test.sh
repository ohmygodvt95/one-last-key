#!/usr/bin/env bash
# End-to-end test of the mp tool against real containers.
# Needs locally built images tagged ${MP_IMAGE_PREFIX}-{api,web,keycloak}:local and free ports 80/443.
# The stack answers on https://localhost (web, API) and https://sso.localhost (Keycloak).
# KEEP=1 leaves the stack running (e.g. for the browser test in e2e/prod.spec.ts).
set -euo pipefail
REPO=$(cd "$(dirname "$0")/../.." && pwd)
export MP_HOME=${MP_HOME:-$(mktemp -d)}
export MP_OFFLINE=1 MP_SKIP_PULL=1 MP_YES=1
export MP_IMAGE_PREFIX=${MP_IMAGE_PREFIX:-ghcr.io/ohmygodvt95/one-last-key}
cp "$REPO/deploy/compose.yaml" "$REPO/deploy/mp" "$MP_HOME/"
MP="$MP_HOME/mp"
# Fake crontab (the test machine has none): stores the table in a file.
STUB=$(mktemp -d)
cat > "$STUB/crontab" <<'CRON'
#!/bin/sh
f="$CRON_FILE"
if [ "$1" = "-l" ]; then [ -s "$f" ] && cat "$f" && exit 0; echo "no crontab for root" >&2; exit 1; fi
if [ "$1" = "-" ]; then cat > "$f"; exit 0; fi
exit 2
CRON
chmod +x "$STUB/crontab"
export CRON_FILE="$STUB/table"
dc() { docker compose -p my-password -f "$MP_HOME/compose.yaml" --env-file "$MP_HOME/.env" "$@"; }
wait_mysql() { for _ in $(seq 1 60); do dc exec -T mysql sh -c 'mysqladmin ping -h127.0.0.1 -uroot -p"$MYSQL_ROOT_PASSWORD" --silent' >/dev/null 2>&1 && return 0; sleep 2; done; return 1; }
running_api_image() { docker inspect -f '{{.Image}}' "$(dc ps -q api)"; }
fail() { echo "FAIL: $*" >&2; exit 1; }
ok() { echo "ok - $*"; }
q() { docker compose -p my-password -f "$MP_HOME/compose.yaml" --env-file "$MP_HOME/.env" exec -T mysql sh -c "MYSQL_PWD=\"\$MYSQL_ROOT_PASSWORD\" mysql -uroot -N -e \"$1\""; }
cleanup() {
  [ -n "${KEEP:-}" ] && { echo "stack kept in $MP_HOME"; return; }
  docker compose -p my-password -f "$MP_HOME/compose.yaml" --env-file "$MP_HOME/.env" down -v >/dev/null 2>&1 || true
  rm -rf "$MP_HOME"
}
trap cleanup EXIT

"$MP" setup --domain localhost --email owner@example.com --version local > "$MP_HOME/setup.log" 2>&1 || { cat "$MP_HOME/setup.log"; fail "setup"; }
ok "setup brings the stack up"
[ "$(stat -c %a "$MP_HOME/.env")" = 600 ] || fail ".env must be private"
grep -q '^MYSQL_PASSWORD=[0-9a-f]\{48\}$' "$MP_HOME/.env" || fail "secret generated"
ok ".env is private and has generated secrets"

before=$(grep -E '^(MYSQL|KEYCLOAK)_' "$MP_HOME/.env" | sort)
"$MP" setup > /dev/null 2>&1 || fail "second setup"
[ "$before" = "$(grep -E '^(MYSQL|KEYCLOAK)_' "$MP_HOME/.env" | sort)" ] || fail "secrets changed on re-run"
ok "re-running setup keeps secrets"

grep -q '^SSO_DOMAIN=sso.localhost$' "$MP_HOME/.env" || fail "SSO_DOMAIN defaults to sso.<domain>"
grep -q 'sso.localhost' "$MP_HOME/setup.log" || fail "setup names the sign-in hostname"
# Keycloak answers on its own hostname (sso.localhost → this machine).
SSO=https://sso.localhost
kc() { curl -sk --resolve sso.localhost:443:127.0.0.1 "$@"; }
code() { kc -o /dev/null -w '%{http_code}' "$1"; }
cfg=$(curl -sk https://localhost/api/v1/config)
echo "$cfg" | grep -q '"oidcIssuer":"https://sso.localhost/realms/onelastkey"' || fail "config via https: $cfg"
kc "$SSO/realms/onelastkey/.well-known/openid-configuration" | grep -q '"issuer":"https://sso.localhost/realms/onelastkey"' || fail "keycloak issuer on the SSO host"
csp=$(curl -sk -D - -o /dev/null https://localhost/ | grep -i '^content-security-policy:')
echo "$csp" | grep -q "default-src 'self'" || fail "CSP header"
echo "$csp" | grep -q "connect-src 'self' https://sso.localhost " || fail "CSP connect-src allows the SSO origin: $csp"
echo "$csp" | grep -q "frame-src 'self' https://sso.localhost;" || fail "CSP frame-src allows the SSO origin: $csp"
curl -sk https://localhost/auth/realms/onelastkey/.well-known/openid-configuration | grep -q '"issuer"' && fail "the web host must not proxy Keycloak"
for p in / /admin/ /admin/master/console/ /realms/master/.well-known/openid-configuration /realms/other/ /health/ready /metrics; do
  [ "$(code "$SSO$p")" = 404 ] || fail "SSO host must answer 404 for $p"
done
[ "$(kc -H 'X-Forwarded-For: 127.0.0.1' -o /dev/null -w '%{http_code}' "$SSO/admin/")" = 404 ] || fail "a forwarded header must not unlock the admin console"
[ "$(code "$SSO/realms/onelastkey/.well-known/openid-configuration")" = 200 ] || fail "app realm must stay reachable"
login=$(kc -D - -o /dev/null "$SSO/realms/onelastkey/protocol/openid-connect/auth?client_id=vault-web&response_type=code&scope=openid&redirect_uri=https%3A%2F%2Flocalhost%2Fcallback&code_challenge=abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvw&code_challenge_method=S256")
echo "$login" | grep -i '^content-security-policy:' | grep -q "frame-ancestors 'self' https://localhost;" || fail "login page may be framed by the web origin only: $login"
echo "$login" | grep -qi '^x-frame-options:' && fail "X-Frame-Options would block the silent sign-in iframe"
echo "$login" | grep -qi '^strict-transport-security:' || fail "HSTS on the SSO host"
theme=$(kc "$SSO/realms/onelastkey/protocol/openid-connect/auth?client_id=vault-web&response_type=code&scope=openid&redirect_uri=https%3A%2F%2Flocalhost%2Fcallback&code_challenge=abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvw&code_challenge_method=S256" | grep -o '/resources/[^"]*/login/onelastkey/css/theme.css' | head -n1)
[ -n "$theme" ] || fail "login page uses the onelastkey theme"
kc -D - -o /dev/null "$SSO$theme" | grep -qi '^cache-control: no-cache' || fail "theme files must revalidate"
ok "web+api on the domain, keycloak on the SSO host; CSP set; admin blocked"

out=$("$MP" add-user user@example.com)
pass=$(echo "$out" | sed -n 's/.*Mật khẩu đăng nhập tạm thời: \([0-9a-f]*\).*/\1/p')
[ -n "$pass" ] || fail "add-user printed no password: $out"
grep -q '^ALLOWED_EMAILS=owner@example.com,user@example.com$' "$MP_HOME/.env" || fail "add-user extends ALLOWED_EMAILS"
echo "$pass" > "$MP_HOME/user-password"
ok "add-user creates a login and allows the email"

q "INSERT INTO vault.users (id, oidc_subject, email, key_revision, vault_revision, created_at, updated_at) VALUES ('marker','marker','m@x',0,0,NOW(),NOW());"
"$MP" backup > /dev/null
q "DELETE FROM vault.users WHERE id='marker';"
[ -z "$(q "SELECT id FROM vault.users WHERE id='marker';")" ] || fail "marker deleted"
"$MP" restore "$(ls -t "$MP_HOME"/backups/*.sql.gz | sed -n 2p)" --yes > /dev/null 2>&1 || "$MP" restore "$(ls -t "$MP_HOME"/backups/*.sql.gz | tail -1)" --yes > /dev/null
[ "$(q "SELECT id FROM vault.users WHERE id='marker';")" = marker ] || fail "restore brings the marker back"
q "DELETE FROM vault.users WHERE id='marker';"
ok "backup and restore"

# Backups are private and a failed backup is an error (and blocks updates).
[ "$(stat -c %a "$MP_HOME/backups")" = 700 ] || fail "backups dir must be 700"
[ "$(stat -c %a "$(ls -t "$MP_HOME"/backups/*.sql.gz | head -1)")" = 600 ] || fail "backup files must be 600"
dc stop mysql >/dev/null 2>&1
if "$MP" backup > /dev/null 2>&1; then fail "backup must fail while mysql is down"; fi
if "$MP" update --version local > /dev/null 2>&1; then fail "update must stop when the backup fails"; fi
dc start mysql >/dev/null 2>&1; wait_mysql || fail "mysql back"
ok "failed backups are errors and stop updates; backups are private"

# Two backups in the same second (restore takes one first) must not share a file.
FROZEN=$(mktemp -d)
printf '#!/bin/sh\ncase "$1" in +%%Y*) echo 20260101-120000 ;; *) exec /bin/date "$@" ;; esac\n' > "$FROZEN/date"
chmod +x "$FROZEN/date"
b1=$(PATH="$FROZEN:$PATH" "$MP" backup | sed -n 's/.*Đã sao lưu: //p')
b2=$(PATH="$FROZEN:$PATH" "$MP" backup | sed -n 's/.*Đã sao lưu: //p')
[ -n "$b1" ] && [ -f "$b1" ] && [ -f "$b2" ] && [ "$b1" != "$b2" ] || fail "same-second backups must get different files: $b1 $b2"
rm -f "$b1" "$b2"; rm -rf "$FROZEN"

# Restore is exact and refuses a corrupt file before stopping anything.
"$MP" backup > /dev/null
q "CREATE TABLE vault.after_backup (x int);"
"$MP" restore "$(ls -t "$MP_HOME"/backups/*.sql.gz | head -1)" --yes > /dev/null 2>&1 || fail "restore"
[ -z "$(q "SHOW TABLES IN vault LIKE 'after_backup';")" ] || fail "restore must drop tables created after the backup"
echo "not gzip" > "$MP_HOME/backups/broken.sql.gz"
if "$MP" restore "$MP_HOME/backups/broken.sql.gz" --yes > /dev/null 2>&1; then fail "corrupt restore must fail"; fi
[ "$(docker inspect -f '{{.State.Running}}' "$(dc ps -q api)")" = true ] || fail "corrupt restore must not stop services"
rm -f "$MP_HOME/backups/broken.sql.gz"
ok "restore is exact; corrupt files are refused up front"

# auto-update on an empty crontab, idempotent, and off.
PATH="$STUB:$PATH" "$MP" auto-update on > /dev/null || fail "auto-update on (empty crontab)"
PATH="$STUB:$PATH" "$MP" auto-update on > /dev/null || fail "auto-update on twice"
[ "$(grep -c 'mp update' "$CRON_FILE")" = 1 ] || fail "exactly one cron line"
PATH="$STUB:$PATH" "$MP" auto-update off > /dev/null || fail "auto-update off"
[ "$(grep -c 'mp update' "$CRON_FILE" || true)" = 0 ] || fail "cron line removed"
ok "auto-update on/off works on an empty crontab"

# An unknown version leaves everything as it was.
before_version=$("$MP" version)
if MP_SKIP_PULL='' MP_IMAGE_PREFIX=127.0.0.1:5999/nope "$MP" update --version v9.9.9 > /dev/null 2>&1; then fail "update to a missing version must fail"; fi
[ "$("$MP" version)" = "$before_version" ] || fail "MP_VERSION must not change when the pull fails"
grep -q '^MP_IMAGE_PREFIX=127.0.0.1' "$MP_HOME/.env" && fail "prefix must not leak into .env"
ok "a failed pull changes nothing"

printf 'FROM %s\nLABEL build=two\n' "$MP_IMAGE_PREFIX-api:local" | docker build -q -t "$MP_IMAGE_PREFIX-api:local2" - > /dev/null
for s in web keycloak; do docker tag "$MP_IMAGE_PREFIX-$s:local" "$MP_IMAGE_PREFIX-$s:local2"; done
"$MP" update --version local2 > "$MP_HOME/update.log" 2>&1 || { cat "$MP_HOME/update.log"; fail "update"; }
[ "$("$MP" version)" = local2 ] || fail "version after update"
ls "$MP_HOME"/backups/*.sql.gz > /dev/null || fail "update made a backup"
"$MP" rollback > /dev/null 2>&1 || fail "rollback"
[ "$("$MP" version)" = mp-previous ] || fail "version after rollback"
curl -sk https://localhost/api/v1/config | grep -q oidcIssuer || fail "service after rollback"
ok "update (with backup) and rollback"

# After a rollback a plain update follows the requested channel again.
"$MP" update > "$MP_HOME/update2.log" 2>&1 || { cat "$MP_HOME/update2.log"; fail "plain update after rollback"; }
[ "$("$MP" version)" = local2 ] || fail "plain update after rollback should return to the channel (got $("$MP" version))"
ok "plain update after rollback"

# Updating twice (second time nothing new) keeps the real previous version as the rollback target;
# rollback also restores the previous compose.yaml.
printf 'FROM %s\nLABEL build=three\n' "$MP_IMAGE_PREFIX-api:local" | docker build -q -t "$MP_IMAGE_PREFIX-api:local3" - > /dev/null
for s in web keycloak; do docker tag "$MP_IMAGE_PREFIX-$s:local" "$MP_IMAGE_PREFIX-$s:local3"; done
old_api=$(running_api_image)
old_compose=$(sha256sum < "$MP_HOME/compose.yaml")
src=$(mktemp -d); cp "$REPO/deploy/compose.yaml" "$REPO/deploy/mp" "$src/"; echo "# release three" >> "$src/compose.yaml"
MP_LOCAL_SRC=$src "$MP" update --version local3 > /dev/null 2>&1 || fail "update to local3"
grep -q 'release three' "$MP_HOME/compose.yaml" || fail "update installs the new compose.yaml"
MP_LOCAL_SRC=$src "$MP" update > /dev/null 2>&1 || fail "second update (nothing new)"
"$MP" rollback > /dev/null 2>&1 || fail "rollback after two updates"
[ "$(running_api_image)" = "$old_api" ] || fail "rollback must return to the version before local3"
[ "$(sha256sum < "$MP_HOME/compose.yaml")" = "$old_compose" ] || fail "rollback restores compose.yaml"
ok "rollback target survives a no-op update; compose.yaml rolls back too"

# A broken new version rolls back by itself.
docker build -q -t "$MP_IMAGE_PREFIX-api:broken" - > /dev/null <<'DOCKERFILE'
FROM alpine:3.22
CMD ["sh", "-c", "exit 1"]
DOCKERFILE
for s in web keycloak; do docker tag "$MP_IMAGE_PREFIX-$s:local" "$MP_IMAGE_PREFIX-$s:broken"; done
if MP_HEALTH_TIMEOUT=60 "$MP" update --version broken > "$MP_HOME/broken.log" 2>&1; then fail "broken update should fail"; fi
grep -q "quay lại" "$MP_HOME/broken.log" || fail "broken update rolls back"
curl -sk https://localhost/api/v1/config | grep -q oidcIssuer || fail "service after automatic rollback"
ok "a failing update rolls back automatically"

"$MP" setup --open > "$MP_HOME/open.log" 2>&1 || { cat "$MP_HOME/open.log"; fail "setup --open"; }
grep -q '^OPEN_SIGNUP=true$' "$MP_HOME/.env" || fail "--open records OPEN_SIGNUP=true"
grep -q '^ALLOWED_EMAILS=$' "$MP_HOME/.env" || fail "--open clears the allowlist"
grep -q "Chưa giới hạn email" "$MP_HOME/open.log" && fail "--open is deliberate: no allowlist warning"
"$MP" setup > "$MP_HOME/open2.log" 2>&1 || fail "re-run in open mode"
grep -q "Chưa giới hạn email" "$MP_HOME/open2.log" && fail "re-running setup keeps open mode quietly"
"$MP" add-user open@example.com > /dev/null || fail "add-user in open mode"
grep -q '^ALLOWED_EMAILS=$' "$MP_HOME/.env" || fail "add-user must not close an open server"
curl -sk https://localhost/api/v1/config | grep -q '"googleLogin":false' || fail "config reports googleLogin"
"$MP" setup --email owner@example.com > /dev/null 2>&1 || fail "setup --email"
grep -q '^SSO_DOMAIN=sso.localhost$' "$MP_HOME/.env" || fail "re-running setup keeps SSO_DOMAIN"
grep -q '^OPEN_SIGNUP=false$' "$MP_HOME/.env" || fail "--email turns open mode off"
grep -q '^ALLOWED_EMAILS=owner@example.com$' "$MP_HOME/.env" || fail "--email sets the allowlist"
ok "setup --open opens sign-up deliberately; --email closes it"

echo "all mp tests passed"
