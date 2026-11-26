#!/usr/bin/env bash
# One-line installer:
#   curl -fsSL https://raw.githubusercontent.com/ohmygodvt95/my-password/main/deploy/install.sh | sudo bash
# Extra arguments are passed to `mp setup`, e.g. ... | sudo bash -s -- --domain vault.example.com --email me@example.com
set -euo pipefail
MP_HOME=${MP_HOME:-/opt/my-password}
MP_REPO=${MP_REPO:-ohmygodvt95/my-password}
REF=${MP_REF:-main}

[ "$(id -u)" -eq 0 ] || { echo "Hãy chạy với quyền root (sudo)." >&2; exit 1; }
if ! command -v docker >/dev/null; then
  echo "==> Chưa có Docker. Cài bằng script chính thức của Docker (get.docker.com)…"
  curl -fsSL https://get.docker.com | sh
fi
mkdir -p "$MP_HOME"
for f in compose.yaml mp; do
  curl -fsSL "https://raw.githubusercontent.com/$MP_REPO/$REF/deploy/$f" -o "$MP_HOME/$f.tmp"
  mv "$MP_HOME/$f.tmp" "$MP_HOME/$f" # atomic: a running mp keeps reading its old copy
done
chmod +x "$MP_HOME/mp"
ln -sf "$MP_HOME/mp" /usr/local/bin/mp
echo "==> Đã cài lệnh 'mp' (thư mục $MP_HOME)."
export MP_HOME
"$MP_HOME/mp" setup "$@"
