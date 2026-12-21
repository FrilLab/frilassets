#!/usr/bin/env python3
"""Procedural SVG generator for FrilAssets: image/tech-grid-vertical-bg.

Generates a deterministic 1080x1920 (9:16) dark abstract technology grid
background using FrilLab brand colors (#1186CE and #FFCD49) with a calm central
reading zone suitable for vertical video, presentations, and security briefings.
"""

from __future__ import annotations

from pathlib import Path

WIDTH = 1080
HEIGHT = 1920
OUT_PATH = Path(__file__).resolve().parent / "image.svg"


def build_svg() -> str:
    parts: list[str] = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {WIDTH} {HEIGHT}" '
        f'width="{WIDTH}" height="{HEIGHT}" role="img" aria-label="Vertical Technology Grid Background">',
        "  <title>Vertical Technology Grid Background</title>",
        "  <defs>",
        '    <linearGradient id="bg-base" x1="0" y1="0" x2="0" y2="1">',
        '      <stop offset="0%" stop-color="#050B17"/>',
        '      <stop offset="50%" stop-color="#091326"/>',
        '      <stop offset="100%" stop-color="#050B17"/>',
        "    </linearGradient>",
        '    <radialGradient id="glow-blue-top" cx="0.82" cy="0.14" r="0.52">',
        '      <stop offset="0%" stop-color="#1186CE" stop-opacity="0.34"/>',
        '      <stop offset="55%" stop-color="#1186CE" stop-opacity="0.08"/>',
        '      <stop offset="100%" stop-color="#1186CE" stop-opacity="0"/>',
        "    </radialGradient>",
        '    <radialGradient id="glow-gold-bottom" cx="0.18" cy="0.86" r="0.46">',
        '      <stop offset="0%" stop-color="#FFCD49" stop-opacity="0.18"/>',
        '      <stop offset="55%" stop-color="#FFCD49" stop-opacity="0.04"/>',
        '      <stop offset="100%" stop-color="#FFCD49" stop-opacity="0"/>',
        "    </radialGradient>",
        '    <linearGradient id="quiet-center-vignette" x1="0" y1="0" x2="0" y2="1">',
        '      <stop offset="0%" stop-color="#060D1C" stop-opacity="0"/>',
        '      <stop offset="22%" stop-color="#071022" stop-opacity="0.62"/>',
        '      <stop offset="78%" stop-color="#071022" stop-opacity="0.62"/>',
        '      <stop offset="100%" stop-color="#060D1C" stop-opacity="0"/>',
        "    </linearGradient>",
        '    <pattern id="minor-grid" width="60" height="60" patternUnits="userSpaceOnUse">',
        '      <path d="M 60 0 L 0 0 0 60" fill="none" stroke="#1186CE" stroke-width="1" stroke-opacity="0.18"/>',
        "    </pattern>",
        '    <pattern id="major-grid" width="240" height="240" patternUnits="userSpaceOnUse">',
        '      <path d="M 240 0 L 0 0 0 240" fill="none" stroke="#1186CE" stroke-width="1.5" stroke-opacity="0.28"/>',
        '      <circle cx="0" cy="0" r="2.4" fill="#1186CE" fill-opacity="0.48"/>',
        "    </pattern>",
        "  </defs>",
        f'  <rect width="{WIDTH}" height="{HEIGHT}" fill="url(#bg-base)"/>',
        f'  <rect width="{WIDTH}" height="{HEIGHT}" fill="url(#minor-grid)"/>',
        f'  <rect width="{WIDTH}" height="{HEIGHT}" fill="url(#major-grid)"/>',
        f'  <rect width="{WIDTH}" height="{HEIGHT}" fill="url(#glow-blue-top)"/>',
        f'  <rect width="{WIDTH}" height="{HEIGHT}" fill="url(#glow-gold-bottom)"/>',
    ]

    # Top and bottom architectural circuit traces framing the quiet center
    parts.append('  <g fill="none" stroke-linecap="round" stroke-linejoin="round">')
    top_traces = [
        ("M 0 180 H 190 L 245 235 H 470", "#1186CE", "0.52", "2.2"),
        ("M 1080 120 H 830 L 770 180 H 610", "#1186CE", "0.45", "2"),
        ("M 1080 280 H 920 L 860 340 H 780", "#FFCD49", "0.48", "2"),
        ("M 0 320 H 110 L 160 270 H 235", "#FFCD49", "0.35", "1.8"),
    ]
    bottom_traces = [
        ("M 0 1630 H 180 L 240 1570 H 380", "#FFCD49", "0.46", "2"),
        ("M 1080 1740 H 840 L 780 1680 H 590", "#1186CE", "0.52", "2.2"),
        ("M 1080 1560 H 940 L 895 1605 H 820", "#1186CE", "0.38", "1.8"),
        ("M 0 1790 H 260 L 315 1735 H 440", "#1186CE", "0.4", "2"),
    ]
    for d, color, opacity, sw in top_traces + bottom_traces:
        parts.append(f'    <path d="{d}" stroke="{color}" stroke-opacity="{opacity}" stroke-width="{sw}"/>')
    parts.append("  </g>")

    # Precision circuit terminal nodes
    nodes = [
        (470, 235, 5, "#1186CE"),
        (610, 180, 4.5, "#1186CE"),
        (780, 340, 5, "#FFCD49"),
        (235, 270, 4, "#FFCD49"),
        (380, 1570, 5, "#FFCD49"),
        (590, 1680, 5, "#1186CE"),
        (820, 1605, 4, "#1186CE"),
        (440, 1735, 4.5, "#1186CE"),
    ]
    parts.append("  <g>")
    for cx, cy, r, color in nodes:
        parts.append(f'    <circle cx="{cx}" cy="{cy}" r="{r + 5}" fill="{color}" fill-opacity="0.16"/>')
        parts.append(f'    <circle cx="{cx}" cy="{cy}" r="{r}" fill="{color}"/>')
    parts.append("  </g>")

    # Subtle perspective horizon bars at top & bottom edges
    parts.append('  <g stroke="#1186CE" stroke-opacity="0.16" stroke-width="1">')
    for i in range(6):
        y_top = 48 + i * 26
        y_bot = HEIGHT - 48 - i * 26
        parts.append(f'    <line x1="60" y1="{y_top}" x2="{WIDTH - 60}" y2="{y_top}"/>')
        parts.append(f'    <line x1="60" y1="{y_bot}" x2="{WIDTH - 60}" y2="{y_bot}"/>')
    parts.append("  </g>")

    # Quiet central reading band for strong typography contrast
    parts.append(f'  <rect x="0" y="340" width="{WIDTH}" height="1240" fill="url(#quiet-center-vignette)"/>')
    parts.append("</svg>\n")
    return "\n".join(parts)


def main() -> None:
    OUT_PATH.write_text(build_svg(), encoding="utf-8")


if __name__ == "__main__":
    main()
