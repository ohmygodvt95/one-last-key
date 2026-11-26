#!/usr/bin/env bash
# End-to-end test of the mp tool against real containers.
# Needs locally built images tagged ${MP_IMAGE_PREFIX}-{api,web,keycloak}:local and free ports 80/443.
# KEEP=1 leaves the stack running (e.g. for the browser test in e2e/prod.spec.ts).
set -euo pipefail
REPO=$(cd "$(dirname "$0")/../.." && pwd)
export MP_HOME=${MP_HOME:-$(mktemp -d)}
export MP_OFFLINE=1 MP_SKIP_PULL=1 MP_YES=1
export MP_IMAGE_PREFIX=${MP_IMAGE_PREFIX:-ghcr.io/ohmygodvt95/my-password}
cp "$REPO/deploy/compose.yaml" "$REPO/deploy/mp" "$MP_HOME/"
MP="$MP_HOME/mp"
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

cfg=$(curl -sk https://localhost/api/v1/config)
echo "$cfg" | grep -q '"oidcIssuer":"https://localhost/auth/realms/my-password"' || fail "config via https: $cfg"
curl -sk -o /dev/null -w '%{http_code}' https://localhost/auth/realms/my-password/.well-known/openid-configuration | grep -q 200 || fail "keycloak via /auth"
curl -sk -D - -o /dev/null https://localhost/ | grep -qi "content-security-policy: default-src 'self'" || fail "CSP header"
[ "$(curl -sk -o /dev/null -w '%{http_code}' https://localhost/auth/admin/)" = 404 ] || fail "admin console must be blocked"
ok "https serves web, api, keycloak; CSP set; admin blocked"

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

for s in api web keycloak; do docker tag "$MP_IMAGE_PREFIX-$s:local" "$MP_IMAGE_PREFIX-$s:local2"; done
"$MP" update --version local2 > "$MP_HOME/update.log" 2>&1 || { cat "$MP_HOME/update.log"; fail "update"; }
[ "$("$MP" version)" = local2 ] || fail "version after update"
ls "$MP_HOME"/backups/*.sql.gz > /dev/null || fail "update made a backup"
"$MP" rollback > /dev/null 2>&1 || fail "rollback"
[ "$("$MP" version)" = mp-previous ] || fail "version after rollback"
curl -sk https://localhost/api/v1/config | grep -q oidcIssuer || fail "service after rollback"
ok "update (with backup) and rollback"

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

echo "all mp tests passed"
