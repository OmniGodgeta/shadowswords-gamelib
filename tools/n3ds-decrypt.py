#!/usr/bin/env python3
"""Write decrypted copies of 3DS cartridge dumps (.3ds / .cci) for Azahar.

Azahar (the 3DS emulator in selkies-panda3ds) only runs decrypted games.
This reads each NCSD image once and writes a copy whose NCCH partitions are
decrypted and flagged NoCrypto. Originals are never modified. Keys come from a
Citra-style aes_keys.txt (slot0x2C/25/18/1BKeyX + generatorConstant); seeded
titles need seeddb.bin. Key values are never printed.

    python3 tools/n3ds-decrypt.py SRC_DIR DEST_DIR --keys aes_keys.txt [--seeddb seeddb.bin] [--only NAME]
    python3 tools/n3ds-decrypt.py SRC_DIR --in-place --keys aes_keys.txt [...]

--in-place writes <file>.rvdec.part beside each encrypted image and renames
it over the original only once it is complete (the owner asked for the
encrypted copies to go). Already-decrypted, correctly flagged images are left
alone. Many dumps here were decrypted long ago but still carry the
"encrypted" flags (and encrypted manual/update partitions); those get the
same treatment.

Already-decrypted images are copied unchanged; existing outputs are skipped
(delete one to redo it). Each output is written to <name>.part, then renamed.
"""
import argparse, hashlib, os, shutil, struct, sys
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

MU = 0x200
CHUNK = 16 * 1024 * 1024
SECONDARY_SLOT = {0x00: 0x2C, 0x01: 0x25, 0x0A: 0x18, 0x0B: 0x1B}


def load_keys(path):
    keys = {}
    for line in open(path, encoding="utf-8", errors="ignore"):
        line = line.strip()
        if "=" in line and not line.startswith(("#", ":")):
            k, v = line.split("=", 1)
            try:
                keys[k.strip()] = int(v.strip(), 16)
            except ValueError:
                pass
    return keys


def load_seeddb(path):
    seeds = {}
    if not path:
        return seeds
    data = open(path, "rb").read()
    count = struct.unpack_from("<I", data, 0)[0]
    for i in range(count):
        off = 0x10 + i * 0x20
        tid = struct.unpack_from("<Q", data, off)[0]
        seeds[tid] = data[off + 8:off + 24]
    return seeds


def rol(v, n, bits=128):
    n %= bits
    return ((v << n) | (v >> (bits - n))) & ((1 << bits) - 1)


def scramble(keyx, keyy, const):
    return rol((rol(keyx, 2) ^ keyy) + const & ((1 << 128) - 1), 87).to_bytes(16, "big")


class Range:
    def __init__(self, start, end, key, ctr):
        self.start, self.end, self.key, self.ctr = start, end, key, ctr  # ctr = counter int at `start`


EXEFS_NAMES = (b".code", b"icon", b"banner", b"logo", b".firm")


def looks_plain(f, base, h, mu):
    """True if the partition's contents are already plaintext."""
    exefs_off, exefs_len = (struct.unpack_from("<I", h, o)[0] * mu for o in (0x1A0, 0x1A4))
    if exefs_len:
        f.seek(base + exefs_off)
        return f.read(8).rstrip(b"\0") in EXEFS_NAMES
    romfs_off, romfs_len = (struct.unpack_from("<I", h, o)[0] * mu for o in (0x1B0, 0x1B4))
    if romfs_len:
        f.seek(base + romfs_off)
        return f.read(4) == b"IVFC"
    return False


def ncch_ranges(f, base, keys, seeds, name):
    """Return (ranges, header_patch) for one NCCH partition, or None if not encrypted."""
    f.seek(base)
    h = f.read(0x200)
    if h[0x100:0x104] != b"NCCH":
        raise ValueError("no NCCH magic")
    flags = bytearray(h[0x188:0x190])
    if flags[7] & 0x04:
        return [], None
    if flags[7] & 0x01:
        raise ValueError("fixed-key (system) title; not supported")
    mu = MU << flags[6]
    if looks_plain(f, base, h, mu):
        # Decrypted earlier (e.g. Decrypt9 XOR pads) but still flagged as
        # encrypted: only the flags need fixing.
        flags[3] = 0
        flags[7] = (flags[7] & ~0x21) | 0x04
        return [], (base + 0x188, bytes(flags))
    keyy = int.from_bytes(h[0:16], "big")
    pid = h[0x108:0x110]
    version = struct.unpack_from("<H", h, 0x112)[0]
    const = keys["generatorConstant"]
    primary = scramble(keys["slot0x2CKeyX"], keyy, const)
    slot = SECONDARY_SLOT.get(flags[3])
    if slot is None:
        raise ValueError(f"unknown crypto method {flags[3]:#x}")
    keyy2 = keyy
    if flags[7] & 0x20:
        tid = struct.unpack_from("<Q", h, 0x118)[0]
        seed = seeds.get(tid)
        if seed is None:
            raise ValueError(f"seeded title {tid:016X} not in seeddb")
        if hashlib.sha256(seed + h[0x118:0x120]).digest()[:4] != h[0x114:0x118]:
            raise ValueError("seed does not verify")
        keyy2 = int.from_bytes(hashlib.sha256(h[0:16] + seed).digest()[:16], "big")
    secondary = scramble(keys[f"slot0x{slot:02X}KeyX"], keyy2, const)

    def ctr(kind, sec_off):
        if version in (0, 2):
            return int.from_bytes(pid[::-1] + bytes([kind]) + b"\0" * 7, "big")
        if version == 1:
            return int.from_bytes(pid + b"\0" * 4 + struct.pack(">I", sec_off), "big")
        raise ValueError(f"NCCH version {version}")

    ranges = []
    exh_size = struct.unpack_from("<I", h, 0x180)[0]
    if exh_size:
        ranges.append(Range(base + 0x200, base + 0x200 + 0x800, primary, ctr(1, 0x200)))
    exefs_off, exefs_len = (struct.unpack_from("<I", h, o)[0] * mu for o in (0x1A0, 0x1A4))
    if exefs_len:
        s = base + exefs_off
        c0 = ctr(2, exefs_off)
        f.seek(s)
        eh = bytearray(f.read(0x200))
        dec = Cipher(algorithms.AES(primary), modes.CTR(c0.to_bytes(16, "big"))).decryptor()
        eh = dec.update(bytes(eh))
        spans = []  # (offset in exefs, length, key)
        for i in range(10):
            fname = eh[i * 16:i * 16 + 8].rstrip(b"\0")
            foff, flen = struct.unpack_from("<II", eh, i * 16 + 8)
            if fname and flen:
                key = primary if fname in (b"icon", b"banner") else secondary
                spans.append((0x200 + foff, (flen + 0xF) & ~0xF, key))
        spans.sort()
        pos = 0
        for off, ln, key in spans:
            if off > pos:
                ranges.append(Range(s + pos, s + off, primary, c0 + pos // 16))
            ranges.append(Range(s + off, s + off + ln, key, c0 + off // 16))
            pos = off + ln
        if pos < exefs_len:
            ranges.append(Range(s + pos, s + exefs_len, primary, c0 + pos // 16))
    romfs_off, romfs_len = (struct.unpack_from("<I", h, o)[0] * mu for o in (0x1B0, 0x1B4))
    if romfs_len:
        ranges.append(Range(base + romfs_off, base + romfs_off + romfs_len, secondary, ctr(3, romfs_off)))
    flags[3] = 0
    flags[7] = (flags[7] & ~0x21) | 0x04
    return ranges, (base + 0x188, bytes(flags))


def copy_raw(src, dst, n):
    while n > 0:
        b = src.read(min(CHUNK, n))
        if not b:
            raise IOError("short read")
        dst.write(b)
        n -= len(b)


def decrypt_image(path, out, keys, seeds, in_place=False):
    with open(path, "rb") as f:
        f.seek(0x100)
        if f.read(4) != b"NCSD":
            raise ValueError("not an NCSD (.3ds/.cci) image")
        f.seek(0x120)
        table = struct.unpack("<16I", f.read(64))
        ranges, patches = [], []
        for i in range(8):
            off, ln = table[i * 2] * MU, table[i * 2 + 1] * MU
            if not ln:
                continue
            r, p = ncch_ranges(f, off, keys, seeds, path)
            ranges += r
            if p:
                patches.append(p)
        size = os.fstat(f.fileno()).st_size
        part = out + (".rvdec.part" if in_place else ".part")
        os.makedirs(os.path.dirname(out), exist_ok=True)
        if not patches and in_place:
            return None
        if not patches:
            shutil.copyfile(path, part)
            os.replace(part, out)
            return "copied (already decrypted)"
        ranges.sort(key=lambda r: r.start)
        with open(part, "wb") as o:
            f.seek(0)
            pos = 0
            for r in ranges:
                if r.start < pos:
                    raise ValueError("overlapping regions")
                copy_raw(f, o, r.start - pos)
                dec = Cipher(algorithms.AES(r.key), modes.CTR(r.ctr.to_bytes(16, "big"))).decryptor()
                n = r.end - r.start
                while n > 0:
                    b = f.read(min(CHUNK, n))
                    if not b:
                        raise IOError("short read")
                    o.write(dec.update(b))
                    n -= len(b)
                pos = r.end
            copy_raw(f, o, size - pos)
            for at, data in patches:
                o.seek(at)
                o.write(data)
        os.replace(part, out)
        return f"decrypted ({len(patches)} partition(s))"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("src"); ap.add_argument("dest", nargs="?")
    ap.add_argument("--in-place", action="store_true")
    ap.add_argument("--keys", required=True); ap.add_argument("--seeddb")
    ap.add_argument("--only", help="process only files whose name contains this")
    a = ap.parse_args()
    if bool(a.dest) == a.in_place:
        sys.exit("give DEST_DIR or --in-place (not both)")
    dest_real = os.path.realpath(a.dest) if a.dest else None
    keys, seeds = load_keys(a.keys), load_seeddb(a.seeddb)
    for k in ("generatorConstant", "slot0x2CKeyX", "slot0x25KeyX", "slot0x18KeyX", "slot0x1BKeyX"):
        if k not in keys:
            sys.exit(f"missing {k} in key file")
    ok = fail = skip = 0
    for dp, dn, fn in os.walk(a.src, followlinks=True):
        dn[:] = sorted(x for x in dn if not dest_real or os.path.realpath(os.path.join(dp, x)) != dest_real)
        for name in sorted(fn):
            if not name.lower().endswith((".3ds", ".cci")) or (a.only and a.only not in name):
                continue
            src = os.path.join(dp, name)
            if a.in_place:
                src = os.path.realpath(src)
                out = src
            else:
                out = os.path.join(a.dest, os.path.relpath(src, a.src))
                if os.path.exists(out):
                    skip += 1
                    continue
            try:
                msg = decrypt_image(src, out, keys, seeds, in_place=a.in_place)
                if msg is None:
                    skip += 1
                    continue
                ok += 1
                print(f"ok   {os.path.relpath(src, a.src)}: {msg}", flush=True)
            except Exception as e:
                fail += 1
                try: os.remove(out + (".rvdec.part" if a.in_place else ".part"))
                except OSError: pass
                print(f"FAIL {os.path.relpath(src, a.src)}: {e}", flush=True)
    print(f"done: {ok} written, {skip} already there, {fail} failed", flush=True)


if __name__ == "__main__":
    main()
