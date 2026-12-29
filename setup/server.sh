#!/bin/bash
# Sets up one fresh Ubuntu server for the shop, or puts newer code on it. Run as root, in the folder that holds this code:
#   bash setup/server.sh hub.yourshop.com
# It keeps the shop's records and keys if they are there. If the new code does not start, the old code is put back.
set -euo pipefail
NAME="${1:-}"; NODE_V=24.15.0; D=/opt/dcpos
say() { echo "· $*"; }
stop() { echo "STOPPED: $*" >&2; exit 1; }
# a new server is often still installing its own updates: wait for that, and ask no questions
export DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=a
apt() { apt-get -q -o DPkg::Lock::Timeout=600 "$@"; }
[[ "$NAME" =~ ^[a-z0-9]([a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$ ]] || stop "give the hub's web address in small letters, like: bash setup/server.sh hub.yourshop.com"
[ "$(id -u)" = 0 ] || stop "run this as root"
HERE="$(cd "$(dirname "$0")/.." && pwd)"
[ -f "$HERE/hub/server.js" ] && [ -f "$HERE/core/shop.js" ] || stop "run it from the folder that holds the code"
[ "$HERE" != "$D/app" ] || stop "keep the code you edit in another folder (like /root/dry-cleaner-pos); $D/app is the running copy"
grep -q "HUB_URL: 'https://$NAME'" "$HERE/core/shop.js" || stop "core/shop.js must say HUB_URL: 'https://$NAME' (and your shop's name, stores and phones) first"

# the shop's folder is root's, whatever rules the server's own folders hand down
mkdir -p "$D"; chown root:root "$D"; if command -v setfacl >/dev/null; then setfacl -b -k "$D"; fi; chmod 755 "$D"
exec 9>"$D/.deploy"; flock -n 9 || stop "another set-up is still running on this server. Wait two minutes, then try again"
if [ ! -x "$D/node/bin/node" ] || [ "$("$D/node/bin/node" -v)" != "v$NODE_V" ]; then
  say "getting Node $NODE_V from nodejs.org and checking it"
  case "$(uname -m)" in x86_64) A=x64;; aarch64) A=arm64;; *) stop "this kind of server ($(uname -m)) is not one Node is made for";; esac
  T="$(mktemp -d)"; F="node-v$NODE_V-linux-$A.tar.xz"
  curl -fsSL --retry 3 --connect-timeout 20 --max-time 300 -o "$T/$F" "https://nodejs.org/dist/v$NODE_V/$F"; curl -fsSL --retry 3 --connect-timeout 20 --max-time 300 -o "$T/SHASUMS256.txt" "https://nodejs.org/dist/v$NODE_V/SHASUMS256.txt"
  (cd "$T" && grep " $F\$" SHASUMS256.txt | sha256sum -c --quiet -) || stop "the Node file does not match its checksum"
  command -v xz >/dev/null || { apt update; apt install -y xz-utils; }
  mkdir -p "$D"; rm -rf "$D/node.new"; mkdir "$D/node.new"; tar -xJf "$T/$F" -C "$D/node.new" --strip-components=1 --no-same-owner; chown -R root:root "$D/node.new"; chmod -R go-w "$D/node.new"; rm -rf "$D/node" "$T"; mv "$D/node.new" "$D/node"
fi
NODE="$D/node/bin/node"
id dcpos >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin dcpos
mkdir -p "$D/data"; chown dcpos:dcpos "$D/data"; chmod 700 "$D/data"

if [ ! -f "$D/dcpos.env" ]; then
  say "making the shop's keys (they stay in $D/dcpos.env, on this server only)"
  install -m 600 -o root -g root /dev/null "$D/dcpos.env.new"
  { echo "DCPOS_V2_ADMIN_KEY=$(openssl rand -hex 32)"; echo "DCPOS_V2_BACKUP_KEY=$(openssl rand -hex 32)"
    echo "# Turned on one at a time, later (SETUP.md, step 8): on or off"; echo "DCPOS_V2_SMS=off"; echo "DCPOS_V2_EMAIL=off"; echo "DCPOS_V2_CARDS=off"; echo "DCPOS_V2_AUTOMATION=off"; } > "$D/dcpos.env.new"
  mv "$D/dcpos.env.new" "$D/dcpos.env"
fi
chown root:root "$D/dcpos.env"; chmod 600 "$D/dcpos.env"

say "checking the code before it goes in"
rm -rf "$D/app.new"; mkdir "$D/app.new"; (cd "$HERE" && tar --exclude=.git --exclude=./data -cf - .) | tar -xf - -C "$D/app.new"
chown -R root:root "$D/app.new"; chmod -R u=rwX,go=rX "$D/app.new"
(cd "$D/app.new" && "$NODE" tools/bundle.js >/dev/null && "$NODE" tools/check.js) || { rm -rf "$D/app.new"; stop "the code did not pass its own check; nothing was changed"; }

MEM="$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)"; HEAP=$(( MEM > 1200 ? MEM * 9 / 10 : MEM - 64 ))
[ -d "$D/app" ] && { rm -rf "$D/app.old"; mv "$D/app" "$D/app.old"; }
mv "$D/app.new" "$D/app"
sed "s/@HEAP@/$HEAP/" "$D/app/setup/dcpos-hub.service" > /etc/systemd/system/dcpos-hub.service
systemctl daemon-reload; systemctl enable -q dcpos-hub; systemctl restart dcpos-hub
well() { for _ in $(seq 1 60); do curl -fsS -m 2 http://127.0.0.1:8790/v2/health/live >/dev/null 2>&1 && return 0; sleep 1; done; return 1; }
if ! well; then
  journalctl -u dcpos-hub -n 30 --no-pager | grep -v KEY || true
  if [ -d "$D/app.old" ]; then rm -rf "$D/app.bad"; mv "$D/app" "$D/app.bad"; mv "$D/app.old" "$D/app"; systemctl restart dcpos-hub; well && stop "the new code did not start; the old code is running again"; fi
  stop "the hub did not start; the lines above say why"
fi
say "the hub is running"

if ! command -v caddy >/dev/null; then say "installing Caddy, which gives the hub its https address"; apt update; apt install -y caddy; fi
if ! grep -q "dry-cleaner-pos" /etc/caddy/Caddyfile 2>/dev/null; then
  if [ -s /etc/caddy/Caddyfile ] && ! grep -q "/usr/share/caddy" /etc/caddy/Caddyfile; then stop "this server already has a web site in /etc/caddy/Caddyfile. Use a server of its own for the shop"; fi
fi
sed "s/@NAME@/$NAME/" "$D/app/setup/Caddyfile" > /etc/caddy/Caddyfile.new
if cmp -s /etc/caddy/Caddyfile.new /etc/caddy/Caddyfile && systemctl is-active -q caddy; then rm /etc/caddy/Caddyfile.new
else mv /etc/caddy/Caddyfile.new /etc/caddy/Caddyfile; systemctl enable -q caddy
  for i in 1 2 3; do   # just installed, it may still be starting: a restart in that moment can fail
    if timeout 90 systemctl restart caddy; then break; fi
    if [ $i = 3 ]; then journalctl -u caddy -n 20 --no-pager; echo "Programs that hold the web ports (80 and 443) now:"; ss -Htlnp '( sport = :80 or sport = :443 )' || true; stop "Caddy did not start (its last words are above). The hub itself is running"; fi
    say "Caddy did not start yet, trying again"; sleep 5; systemctl reset-failed caddy || true
  done
fi
echo
if curl -fsS --retry 8 --retry-delay 5 --retry-all-errors --max-time 10 "https://$NAME/v2/health/live" >/dev/null 2>&1; then echo "DONE. https://$NAME/station/ is open."
else echo "THE HUB RUNS, but https://$NAME does not answer yet. The name must point at this server's IP address (an A record), and ports 80 and 443 must be open. Then run this again."; fi
echo "To connect a tablet, make a setup code here:"
echo "  $NODE $D/app/setup/setup-code.js"
