"""
Generate crisp anti-aliased PNG icons for newHomePage (Bento Spark logo — Plan A)
from exact mathematical vector SDF shapes with 4x supersampling.
Outputs: 16, 32, 48, 128 (Chrome Extension) + 180 (iOS Apple Touch) + 192, 512 (PWA).
Zero external dependencies required (uses Pillow if available, falls back to pure stdlib PNG).
"""
import math
import os
import struct
import zlib

SIZES = [16, 32, 48, 128, 180, 192, 512]
OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "icons")


def clamp(v, lo=0.0, hi=1.0):
    return lo if v < lo else (hi if v > hi else v)


def lerp(a, b, t):
    return a + (b - a) * t


def sdf_round_rect(px, py, cx, cy, hw, hh, r):
    dx = abs(px - cx) - (hw - r)
    dy = abs(py - cy) - (hh - r)
    return math.hypot(max(dx, 0.0), max(dy, 0.0)) + min(max(dx, dy), 0.0) - r


def inside_spark(px, py, cx=45.0, cy=20.0, rad=8.0):
    # 4-point star: |dx|^0.58 + |dy|^0.58 <= rad^0.58
    dx = abs(px - cx) / rad
    dy = abs(py - cy) / rad
    if dx > 1.0 or dy > 1.0:
        return False
    return (dx ** 0.56 + dy ** 0.56) <= 1.0


def sample_logo(u, v):
    """Sample RGBA in [0..1] at normalized 64x64 coordinates (u, v)."""
    # Rounded square container: (0..64, 0..64), r=16
    d_bg = sdf_round_rect(u, v, 32.0, 32.0, 32.0, 32.0, 16.0)
    if d_bg > 0.0:
        return (0.0, 0.0, 0.0, 0.0)

    # Diagonal warm orange gradient (#F68E32 -> #E5681D -> #D24E12)
    t = clamp(((u - 6.0) + (v - 4.0)) / 108.0)
    if t < 0.55:
        k = t / 0.55
        r = lerp(246, 229, k)
        g = lerp(142, 104, k)
        b = lerp(50, 29, k)
    else:
        k = (t - 0.55) / 0.45
        r = lerp(229, 210, k)
        g = lerp(104, 78, k)
        b = lerp(29, 18, k)

    # Subtle top sheen gloss
    if v < 34.0:
        gloss = (1.0 - v / 34.0) * 0.20
        r = lerp(r, 255.0, gloss)
        g = lerp(g, 255.0, gloss)
        b = lerp(b, 255.0, gloss)

    # Warm white Bento blocks
    # 1. Top-left block: x=12..34, y=12..34, r=6
    d1 = sdf_round_rect(u, v, 23.0, 23.0, 11.0, 11.0, 6.0)
    # 2. Bottom-left small block: x=12..26, y=38..52, r=4.5
    d2 = sdf_round_rect(u, v, 19.0, 45.0, 7.0, 7.0, 4.5)
    # 3. Bottom-right wide block: x=30..52, y=38..52, r=4.5
    d3 = sdf_round_rect(u, v, 41.0, 45.0, 11.0, 7.0, 4.5)
    # 4. Top-right 4-point spark
    sp = inside_spark(u, v)

    white_r, white_g, white_b = 255.0, 251.0, 245.0
    if d1 <= 0.0 or d3 <= 0.0 or sp:
        r, g, b = white_r, white_g, white_b
    elif d2 <= 0.0:
        r = lerp(r, white_r, 0.76)
        g = lerp(g, white_g, 0.76)
        b = lerp(b, white_b, 0.76)

    return (r / 255.0, g / 255.0, b / 255.0, 1.0)


def write_png(filepath, width, height, rgba_bytes):
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    raw = bytearray()
    stride = width * 4
    for y in range(height):
        raw.append(0)  # filter type 0
        raw.extend(rgba_bytes[y * stride : (y + 1) * stride])

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b"")
    with open(filepath, "wb") as f:
        f.write(png)


def render_icon(size, ss=4):
    # For large sizes (512), 2x supersampling is already razor-sharp and fast
    if size >= 256:
        ss = 2
    buf = bytearray(size * size * 4)
    inv_ss2 = 1.0 / (ss * ss)
    scale = 64.0 / size

    for y in range(size):
        for x in range(size):
            ar = ag = ab = aa = 0.0
            for sy in range(ss):
                v = (y + (sy + 0.5) / ss) * scale
                for sx in range(ss):
                    u = (x + (sx + 0.5) / ss) * scale
                    r, g, b, a = sample_logo(u, v)
                    ar += r * a
                    ag += g * a
                    ab += b * a
                    aa += a
            aa *= inv_ss2
            idx = (y * size + x) * 4
            if aa > 1e-6:
                buf[idx] = int(clamp(ar * inv_ss2 / aa) * 255.0 + 0.5)
                buf[idx + 1] = int(clamp(ag * inv_ss2 / aa) * 255.0 + 0.5)
                buf[idx + 2] = int(clamp(ab * inv_ss2 / aa) * 255.0 + 0.5)
                buf[idx + 3] = int(clamp(aa) * 255.0 + 0.5)
            else:
                buf[idx : idx + 4] = b"\x00\x00\x00\x00"
    return buf


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    for size in SIZES:
        out_path = os.path.join(OUT_DIR, f"icon-{size}.png")
        rgba = render_icon(size)
        write_png(out_path, size, size, rgba)
        print(f"Generated {out_path} ({size}x{size})")


if __name__ == "__main__":
    main()
