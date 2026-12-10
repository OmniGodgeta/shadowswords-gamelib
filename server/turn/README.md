# TURN relay for RetroVerse netplay

RetroVerse netplay is peer-to-peer WebRTC. On the tailnet that is normally a
direct path, but when direct ICE cannot be established (phone on cellular,
carrier NAT, mDNS private candidates that don't cross the tailnet) the peers
stall at "Connecting as P2". A TURN server on `shadow` gives a guaranteed relay
path. It is only used when a direct pair is impossible.

## Quick install (preferred)

```bash
sudo bash tools/setup-turn.sh
```

That installs coturn and writes the config file the running unit actually
reads (`/etc/turnserver/turnserver.conf` on Arch, often `/etc/turnserver.conf`
on Debian). It binds the Tailscale IPv4 address, allows `100.64.0.0/10`
(coturn blocks that range by default), and does not deny public peer
addresses — a phone's server-reflexive candidate is public, and blocking it
makes the relay useless. Password lives only in that config file, not in git.

## Manual install

```bash
sudo pacman -S --needed coturn        # Arch
# or: sudo apt install coturn         # Debian/Ubuntu

# Arch reads /etc/turnserver/turnserver.conf. Debian often uses /etc/turnserver.conf.
sudo install -d -m 0755 /etc/turnserver
sudo install -m 0640 server/turn/turnserver.conf /etc/turnserver/turnserver.conf
TS_IP=$(tailscale ip -4)
sudo sed -i "s/LISTEN_IP/${TS_IP}/g; s/CHANGE_ME/$(openssl rand -hex 16)/" /etc/turnserver/turnserver.conf
sudo chown turnserver:turnserver /etc/turnserver/turnserver.conf
sudo grep '^user=' /etc/turnserver/turnserver.conf     # note the credential

sudo systemctl enable --now turnserver   # Arch; use coturn on Debian/Ubuntu
```

## Point RetroVerse at it

**Settings → Netplay relay** (on both devices; both must be Tailscale-online):

| Field | Value |
|---|---|
| TURN URL | `turn:retroverse.tail51f9d6.ts.net:3478` |
| TURN username | `retroverse` |
| TURN password | from `sudo grep '^user=' /etc/coturn/turnserver.conf` |

Then reconnect netplay. The Netplay sheet's **Diagnostics** `cands=` line will
show a `relay×N` entry when the TURN path is in use (in addition to `host` /
`srflx`).

## Notes

- Config binds `listening-ip` / `relay-ip` / `external-ip` to the Tailscale
  address and restricts peer IPs to `100.64.0.0/10`. Keep Funnel off (AGENTS.md §4).
- The relay adds ~1 RTT of latency versus a direct path. ICE prefers direct
  candidates automatically; TURN is fallback only.
