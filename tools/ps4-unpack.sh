#!/bin/bash
# Unpack PS4 .pkg files for shadPS4 (Big Screen / ES-DE, see tools/rv-ps4).
#   tools/ps4-unpack.sh GAME.pkg "Title" [UPDATE.pkg]
# Game -> "Playstation 4/Installed/<ID>", update -> "<ID>-UPDATE", and
# ~/Games/roms/ps4/<Title>.ps4 holds the ID. Needs ~/.local/bin/rv-pkgtool
# (LibOrbisPkg PkgTool 0.2.231). Homebrew-signed packages use a zero passcode.
set -euo pipefail
INSTALLED="/run/media/shadowswords/Programs and OS/Emulators/Playstation 4/Installed"
PASS=00000000000000000000000000000000

unpack() { # pkg dest
  local pkg="$1" dest="$2"
  if [ -f "$dest/eboot.bin" ] || [ -f "$dest/sce_sys/param.sfo" ]; then echo "already unpacked: $dest"; return; fi
  rv-pkgtool pkg_extract --passcode "$PASS" "$pkg" "$dest" >/dev/null
  if [ -d "$dest/uroot" ]; then (shopt -s dotglob; mv "$dest/uroot/"* "$dest/"); rmdir "$dest/uroot"; fi
  mkdir -p "$dest/sce_sys/trophy"
  # Header entries that are not inside the file system image.
  rv-pkgtool pkg_listentries "$pkg" | awk 'NR>1{print $(NF), $(NF-1)}' | while read -r name idx; do
    case "$name" in
      PARAM_SFO) out=param.sfo ;; ICON0_PNG) out=icon0.png ;; PIC1_PNG) out=pic1.png ;;
      SHAREPARAM_JSON) out=shareparam.json ;; CHANGEINFO__CHANGEINFO_XML) out=changeinfo/changeinfo.xml ;;
      TROPHY__TROPHY00_TRP) out=trophy/trophy00.trp ;; *) continue ;;
    esac
    mkdir -p "$(dirname "$dest/sce_sys/$out")"
    rv-pkgtool pkg_extractentry --passcode "$PASS" "$pkg" "$idx" "$dest/sce_sys/$out" >/dev/null || true
  done
}

pkg="$1"; title="$2"; upd="${3:-}"
tmp="$INSTALLED/.unpacking-$$"
unpack "$pkg" "$tmp"
id=$(strings "$tmp/sce_sys/param.sfo" | grep -oE '^CUSA[0-9]{5}$' | head -1)
[ -n "$id" ] || { echo "no title ID in param.sfo" >&2; exit 1; }
if [ -e "$INSTALLED/$id" ]; then rm -rf "$tmp"; echo "$id exists, kept"; else mv "$tmp" "$INSTALLED/$id"; fi
[ -n "$upd" ] && unpack "$upd" "$INSTALLED/$id-UPDATE"
echo "$id" > "$HOME/Games/roms/ps4/$title.ps4"
echo "done: $title ($id)"
