#!/usr/bin/env bash
# Install and start a TURN relay for RetroVerse netplay.
# Run as root on `shadow`:  sudo bash tools/setup-turn.sh
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ $EUID -ne 0 ]]; then
  echo "Run as root (sudo bash tools/setup-turn.sh)" >&2; exit 1
fi

if command -v pacman >/dev/null; then pacman -S --needed --noconfirm coturn
elif command -v apt-get >/dev/null; then apt-get update && apt-get install -y coturn
else echo "Install coturn manually, then copy server/turn/turnserver.conf" >&2; exit 1; fi

TS_IP="$(tailscale ip -4 2>/dev/null || true)"
if [[ -z "${TS_IP}" ]]; then
  echo "Could not read Tailscale IPv4 (is tailscaled up?)" >&2; exit 1
fi

# The unit name and the config path are not the same across distros.
# Arch's turnserver.service reads /etc/turnserver/turnserver.conf.
# Debian's coturn.service often reads /etc/turnserver.conf.
# `systemctl list-unit-files coturn` exits 0 on Arch because coturn.service
# is a symlink, so that check used to install a file the daemon never reads.
UNIT=""
if systemctl cat turnserver.service &>/dev/null; then UNIT=turnserver
elif systemctl cat coturn.service &>/dev/null; then UNIT=coturn
else echo "coturn is installed but no turnserver/coturn unit was found" >&2; exit 1
fi
CONF="$(systemctl cat "${UNIT}.service" | sed -n 's/.*-c[[:space:]]\+\([^[:space:]]\+\).*/\1/p' | head -1)"
if [[ -z "${CONF}" ]]; then
  if [[ -d /etc/turnserver ]]; then CONF=/etc/turnserver/turnserver.conf
  else CONF=/etc/turnserver.conf
  fi
fi
install -d -m 0755 "$(dirname "$CONF")"

if [[ ! -f "$CONF" ]]; then
  install -m 0640 server/turn/turnserver.conf "$CONF"
  sed -i "s/LISTEN_IP/${TS_IP}/g; s/CHANGE_ME/$(openssl rand -hex 16)/" "$CONF"
else
  # Keep the password. Refresh the bind, and add any keys this template
  # gained. Drop external-ip if a previous install wrote it.
  sed -i -E "/^external-ip=/d" "$CONF"
  if grep -q '^listening-ip=' "$CONF"; then sed -i -E "s/^listening-ip=.*/listening-ip=${TS_IP}/" "$CONF"
  else echo "listening-ip=${TS_IP}" >> "$CONF"; fi
  if grep -q '^relay-ip=' "$CONF"; then sed -i -E "s/^relay-ip=.*/relay-ip=${TS_IP}/" "$CONF"
  else echo "relay-ip=${TS_IP}" >> "$CONF"; fi
  if ! grep -q '^allowed-peer-ip=100.64.0.0-100.127.255.255' "$CONF"; then
    echo "allowed-peer-ip=100.64.0.0-100.127.255.255" >> "$CONF"
  fi
  # These two lines denied every public srflx candidate.
  sed -i -E "/^denied-peer-ip=0\\.0\\.0\\.0-100\\.63\\.255\\.255/d; /^denied-peer-ip=100\\.128\\.0\\.0-255\\.255\\.255\\.255/d" "$CONF"
  # Arch ships a commented example. A re-run used to leave it that way, so
  # coturn had no account and the script exited when it printed credentials.
  add_line() {
    local pattern="$1" line="$2"
    if grep -qE "$pattern" "$CONF"; then return; fi
    printf '%s\n' "$line" >> "$CONF"
  }
  add_line '^listening-port=' 'listening-port=3478'
  add_line '^fingerprint$' 'fingerprint'
  add_line '^lt-cred-mech$' 'lt-cred-mech'
  add_line '^realm=' 'realm=retroverse'
  add_line '^no-cli$' 'no-cli'
  add_line '^no-tls$' 'no-tls'
  add_line '^no-dtls$' 'no-dtls'
  add_line '^no-multicast-peers$' 'no-multicast-peers'
  add_line '^simple-log$' 'simple-log'
  if ! grep -q '^user=' "$CONF"; then
    printf 'user=retroverse:%s\n' "$(openssl rand -hex 16)" >> "$CONF"
  fi
fi
if id turnserver &>/dev/null; then chown turnserver:turnserver "$CONF" || true; fi
chmod 0640 "$CONF"
# arcade-server runs as the login user and reads this file for /np/ice.
# 0640 alone is only readable by the turnserver account.
if [[ -n "${SUDO_USER:-}" ]] && command -v setfacl >/dev/null; then
  setfacl -m "u:${SUDO_USER}:r" "$CONF" || chmod 0644 "$CONF"
else
  chmod 0644 "$CONF"
fi

# /etc/turnserver is 0700 (turnserver only), so the ACL above never lets
# arcade-server (running as the desktop user) reach the file. Hand it the
# login in a user-owned file instead: ~/.local/share/ssw-arcade/turn.json.
if [[ -n "${SUDO_USER:-}" ]]; then
  UHOME="$(getent passwd "${SUDO_USER}" | cut -d: -f6)"
  LINE="$(grep -m1 '^user=' "$CONF" | cut -d= -f2-)"
  if [[ -n "${UHOME}" && -n "${LINE}" ]]; then
    OUT="${UHOME}/.local/share/ssw-arcade/turn.json"
    install -d -o "${SUDO_USER}" -m 0700 "$(dirname "$OUT")"
    printf '{"user":"%s","pass":"%s","ip":"%s"}\n' "${LINE%%:*}" "${LINE#*:}" "${TS_IP}" > "$OUT"
    chown "${SUDO_USER}:" "$OUT"; chmod 0600 "$OUT"
    echo "Wrote relay login for arcade-server: $OUT"
  fi
fi

systemctl enable --now "${UNIT}"
systemctl restart "${UNIT}"
systemctl status "${UNIT}" --no-pager | head -n 8
echo
echo "Config: $CONF"
grep -q '^user=' "$CONF" && echo "TURN login: present (not printed)" || echo "user= (missing)" >&2
echo
DNS="$(tailscale status --json 2>/dev/null | sed -n 's/.*"DNSName": "\([^"]*\)".*/\1/p' | head -1 | sed 's/\.$//')"
echo "RetroVerse hands this relay to every player automatically (turn:${DNS:-$TS_IP}:3478)."
echo "Restart the site: systemctl --user restart arcade-server.service"
