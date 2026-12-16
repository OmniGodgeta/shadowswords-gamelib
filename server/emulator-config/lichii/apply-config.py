#!/usr/bin/env python3
"""Build the stream container's Lichii config from the owner's desktop one.

    python3 -I apply-config.py OWNER_QT_CONFIG OUT_QT_CONFIG

Keeps every emulator setting the owner tuned, then:
  * points nand/sdmc/load/... at /home/ubuntu/.local/share/lichii (the
    container's HOME; nand and keys are bind-mounted from the owner's),
  * lists the container's game folders (Switch, decompressed NSZ, Switch 2)
    and the update/DLC folder (mounted at its host path so its links resolve),
  * sets 16:9 (the desktop is 21:9),
  * clears recent files and skips the boot-time profile prompt,
  * maps players 1-4 to the four streamed Selkies pads (SDL ports 0-3),
    Pro Controller layout, all connected.
Writes nothing else; the owner's file is only read.
"""
import re, sys

HOME = "/home/ubuntu"
DATA = f"{HOME}/.local/share/lichii"
GAMEDIRS = ["/home/ubuntu/Games/switch", "/home/ubuntu/Games/switch-nsp", "/home/ubuntu/Games/switch2"]
CONTENT = "/home/shadowswords/Work/tools/lichii/library/content"
GUID = "030000005e0400008e02000014010000"  # Selkies pad; Lichii stores SDL GUIDs with the CRC bytes (2-3) zeroed

# Raw SDL joystick numbers of the Selkies pad (Xbox 360 layout: A0 B1 X2 Y3
# LB4 RB5 Back6 Start7 Guide8 LS9 RS10; axes LX0 LY1 LT2 RX3 RY4 RT5).
# (The desktop DualSense profile looks like gamepad order only because a
# DualSense's raw order is the same.) Switch A is the east button, so
# A<-B(1), B<-A(0), X<-Y(3), Y<-X(2).
BUTTONS = {"a": 1, "b": 0, "x": 3, "y": 2, "l": 4, "r": 5, "minus": 6, "plus": 7,
           "home": 8, "lstick": 9, "rstick": 10}


def player_lines(n):
    sdl = f"engine:sdl,port:{n},guid:{GUID}"
    out = {f"player_{n}_type": "0", f"player_{n}_connected": "true"}
    for name, b in BUTTONS.items():
        out[f"player_{n}_button_{name}"] = f'"{sdl},button:{b}"'
    out[f"player_{n}_button_zl"] = f'"{sdl},axis:2,threshold:0.500000,invert:+"'
    out[f"player_{n}_button_zr"] = f'"{sdl},axis:5,threshold:0.500000,invert:+"'
    for d in ("up", "down", "left", "right"):
        out[f"player_{n}_button_d{d}"] = f'"{sdl},hat:0,direction:{d}"'
    for stick, (x, y) in (("lstick", (0, 1)), ("rstick", (3, 4))):
        out[f"player_{n}_{stick}"] = (f'"{sdl},axis_x:{x},axis_y:{y},invert_x:+,invert_y:+,'
                                      f'offset_x:0.000000,offset_y:0.000000,deadzone:0.150000"')
    return out


def main(src, dst):
    lines = open(src, encoding="utf-8").read().splitlines()
    set_ = {
        "nand_directory": f"{DATA}/nand", "sdmc_directory": f"{DATA}/sdmc",
        "load_directory": f"{DATA}/load", "dump_directory": f"{DATA}/dump",
        "tas_directory": f"{DATA}/tas", "Paths\\recentFiles": "",
        "Paths\\romsPath": GAMEDIRS[2],
        "Screenshots\\screenshot_path": f"{DATA}/screenshots",
        # The desktop asks for a profile on every boot; on a stream that
        # dialog blocks remote players. Use the desktop's default profile.
        "select_user_on_boot": "false",
        # The desktop is ultrawide (21:9); the stream is 16:9.
        "aspect_ratio": "0",
    }
    for n in range(4):
        set_.update(player_lines(n))
    out, done = [], set()
    drop = re.compile(r"^Paths\\(gamedirs|external_content_dirs)\\")
    for line in lines:
        k = line.split("=", 1)[0]
        if drop.match(k):
            continue
        base = k[:-len("\\default")] if k.endswith("\\default") else k
        if base in set_:
            out.append(f"{base}\\default=false" if k.endswith("\\default") else f"{k}={set_[k]}")
            done.add(base)
            continue
        out.append(line)
    # keys the owner's file lacks go in the right section
    missing = [k for k in set_ if k not in done]
    sect = lambda k: "[UI]" if k.startswith(("Paths\\", "Screenshots\\")) else \
        "[Data%20Storage]" if k.endswith("_directory") else "[Controls]"
    for k in missing:
        i = out.index(sect(k)) + 1
        out[i:i] = [f"{k}\\default=false", f"{k}={set_[k]}"]
    ui = out.index("[UI]") + 1
    extra = [f"Paths\\gamedirs\\size={len(GAMEDIRS)}"]
    for i, d in enumerate(GAMEDIRS, 1):
        extra += [f"Paths\\gamedirs\\{i}\\path={d}", f"Paths\\gamedirs\\{i}\\deep_scan=true",
                  f"Paths\\gamedirs\\{i}\\expanded=true"]
    extra += ["Paths\\external_content_dirs\\size=1", f"Paths\\external_content_dirs\\1\\path={CONTENT}"]
    out[ui:ui] = extra
    text = "\n".join(out) + "\n"
    assert "/home/shadowswords/.local" not in text and "/home/shadowswords/Work/tools/lichii/library/games" not in text
    open(dst, "w", encoding="utf-8").write(text)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    main(*sys.argv[1:])
