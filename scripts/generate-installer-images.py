#!/usr/bin/env python3
"""Generate the AXD NSIS installer bitmaps (header 150x57, sidebar 164x314).

The bitmaps are embedded as base64 in scripts/axd-icons.ts (binary files
cannot be snapshot-pushed) and written at bundle-prep time by
writeAxdInstallerImages(). Run this script to regenerate the BMPs in
src-tauri/windows/ and print the base64 blocks to paste into axd-icons.ts.

Text is auto-fitted: the font size is reduced until the measured text
width fits the available space with a safe margin, so glyphs never clip
at the bitmap edge (the previous header clipped "AXD Browser" to
"AXD Browse"). Requires Pillow and the Noto Sans / DejaVu Sans fonts.
"""

import base64
import io
import os
import sys

from PIL import Image, ImageDraw, ImageFont

SS = 4  # supersampling factor for smooth edges
BOLD_CANDIDATES = [
    "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
]
REGULAR_CANDIDATES = [
    "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
]

WHITE = (255, 255, 255)
LIGHT = (190, 220, 255)
CHIP_BLUE = (0, 102, 230)


def font_path(candidates):
    for path in candidates:
        if os.path.exists(path):
            return path
    raise SystemExit(f"none of the fonts exist: {candidates}")


def fit_font(draw, text, candidates, max_width, start_size):
    """Largest font (<= start_size) whose measured width fits max_width."""
    path = font_path(candidates)
    size = start_size
    while size > 6:
        font = ImageFont.truetype(path, size * SS)
        bbox = draw.textbbox((0, 0), text, font=font)
        if bbox[2] - bbox[0] <= max_width * SS:
            return font, (bbox[2] - bbox[0]) / SS
        size -= 1
    raise SystemExit(f"text {text!r} does not fit {max_width}px")


def gradient(width, height, top, bottom):
    img = Image.new("RGB", (width * SS, height * SS))
    draw = ImageDraw.Draw(img)
    for y in range(height * SS):
        t = y / max(1, height * SS - 1)
        color = tuple(round(top[i] + (bottom[i] - top[i]) * t) for i in range(3))
        draw.line([(0, y), (width * SS, y)], fill=color)
    return img


def chip(draw, x, y, size, fill, text_color, radius_ratio=0.24):
    """Rounded-square AXD chip; returns nothing."""
    draw.rounded_rectangle(
        [x * SS, y * SS, (x + size) * SS - 1, (y + size) * SS - 1],
        radius=size * radius_ratio * SS,
        fill=fill,
    )
    font, width = fit_font(draw, "AXD", BOLD_CANDIDATES, size - 8, round(size * 0.42))
    bbox = draw.textbbox((0, 0), "AXD", font=font)
    text_h = (bbox[3] - bbox[1]) / SS
    draw.text(
        ((x + (size - width) / 2) * SS - bbox[0], (y + (size - text_h) / 2) * SS - bbox[1]),
        "AXD",
        font=font,
        fill=text_color,
    )


def header():
    """150x57 MUI header: white chip + AXD Browser / Asad X Digital."""
    width, height = 150, 57
    img = gradient(width, height, (0, 72, 182), (0, 127, 252))
    draw = ImageDraw.Draw(img)
    chip(draw, 8, 10, 37, WHITE, CHIP_BLUE)
    text_x = 53
    max_text = width - text_x - 7  # >= 7px right margin
    title_font, title_w = fit_font(draw, "AXD Browser", BOLD_CANDIDATES, max_text, 17)
    sub_font, sub_w = fit_font(draw, "Asad X Digital", REGULAR_CANDIDATES, max_text, 12)
    print(f"header: title width {title_w:.1f}px, subtitle width {sub_w:.1f}px, "
          f"right margin {width - text_x - max(title_w, sub_w):.1f}px")
    draw.text((text_x * SS, 11 * SS), "AXD Browser", font=title_font, fill=WHITE)
    draw.text((text_x * SS, 34 * SS), "Asad X Digital", font=sub_font, fill=LIGHT)
    return img.resize((width, height), Image.LANCZOS)


def sidebar():
    """164x314 welcome/finish sidebar, all text centered with margins."""
    width, height = 164, 314
    img = gradient(width, height, (5, 32, 84), (0, 91, 219))
    draw = ImageDraw.Draw(img)
    chip_size = 84
    chip(draw, (width - chip_size) / 2, 52, chip_size, (0, 122, 255), WHITE)
    max_text = width - 24  # >= 12px margin each side
    lines = [
        ("AXD Browser", BOLD_CANDIDATES, 21, 158, WHITE),
        ("by Asad X Digital", REGULAR_CANDIDATES, 13, 190, LIGHT),
        ("Your Digital World.", REGULAR_CANDIDATES, 13, 232, LIGHT),
        ("Your Control.", REGULAR_CANDIDATES, 13, 252, LIGHT),
    ]
    for text, candidates, size, y, color in lines:
        font, text_w = fit_font(draw, text, candidates, max_text, size)
        print(f"sidebar: {text!r} width {text_w:.1f}px, "
              f"side margins {(width - text_w) / 2:.1f}px")
        draw.text(((width - text_w) / 2 * SS, y * SS), text, font=font, fill=color)
    return img.resize((width, height), Image.LANCZOS)


def main():
    out_dir = os.path.join(os.path.dirname(__file__), "..", "src-tauri", "windows")
    for name, img in [("header.bmp", header()), ("sidebar.bmp", sidebar())]:
        path = os.path.normpath(os.path.join(out_dir, name))
        img.save(path, format="BMP")
        buf = io.BytesIO()
        img.save(buf, format="BMP")
        encoded = base64.b64encode(buf.getvalue()).decode()
        print(f"{name}: {img.width}x{img.height}, {len(buf.getvalue())} bytes -> {path}")
        if "--base64" in sys.argv:
            chunks = [encoded[i:i + 100] for i in range(0, len(encoded), 100)]
            print("  " + " +\n  ".join(f'"{chunk}"' for chunk in chunks) + ";")


if __name__ == "__main__":
    main()
