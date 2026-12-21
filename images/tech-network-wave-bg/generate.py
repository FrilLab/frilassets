#!/usr/bin/env python3
"""Procedural SVG generator for FrilAssets: image/tech-network-wave-bg.

Generates a deterministic 1080x1920 (9:16) dark abstract harmonic data-wave and
node-mesh background in FrilLab brand colors (#1186CE and #FFCD49), preserving a
quiet central area for headlines and technical summaries.
"""

from __future__ import annotations

import math
from pathlib import Path

WIDTH = 1080
HEIGHT = 1920
OUT_PATH = Path(__file__).resolve().parent / "image.svg"


def wave_path(y_base: float, amp1: float, amp2: float, phase: float) -> str:
    pts: list[str] = []
    steps = 36
    for i in range(steps + 1):
        x = (WIDTH / steps) * i
        t = (i / steps) * math.tau
        y = y_base + amp1 * math.sin(t + phase) + amp2 * math.cos(2.0 * t - phase * 0.6)
        cmd = "M" if i == 0 else "L"
        pts.append(f"{cmd} {x:.1f} {y:.1f}")
    return " ".join(pts)


def build_svg() -> str:
    parts: list[str] = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {WIDTH} {HEIGHT}" '
        f'width="{WIDTH}" height="{HEIGHT}" role="img" aria-label="Vertical Network Wave Background">',
        "  <title>Vertical Network Wave Background</title>",
        "  <defs>",
        '    <linearGradient id="wave-bg" x1="0" y1="0" x2="1" y2="1">',
        '      <stop offset="0%" stop-color="#050C1A"/>',
        '      <stop offset="50%" stop-color="#0B1830"/>',
        '      <stop offset="100%" stop-color="#060D1B"/>',
        "    </linearGradient>",
        '    <radialGradient id="top-aura" cx="0.22" cy="0.16" r="0.55">',
        '      <stop offset="0%" stop-color="#1186CE" stop-opacity="0.32"/>',
        '      <stop offset="60%" stop-color="#1186CE" stop-opacity="0.06"/>',
        '      <stop offset="100%" stop-color="#1186CE" stop-opacity="0"/>',
        "    </radialGradient>",
        '    <radialGradient id="bottom-aura" cx="0.80" cy="0.84" r="0.48">',
        '      <stop offset="0%" stop-color="#FFCD49" stop-opacity="0.18"/>',
        '      <stop offset="60%" stop-color="#1186CE" stop-opacity="0.08"/>',
        '      <stop offset="100%" stop-color="#1186CE" stop-opacity="0"/>',
        "    </radialGradient>",
        '    <linearGradient id="strand-blue" x1="0" y1="0" x2="1" y2="0">',
        '      <stop offset="0%" stop-color="#1186CE" stop-opacity="0.05"/>',
        '      <stop offset="50%" stop-color="#1186CE" stop-opacity="0.55"/>',
        '      <stop offset="100%" stop-color="#1186CE" stop-opacity="0.05"/>',
        "    </linearGradient>",
        '    <linearGradient id="strand-gold" x1="0" y1="0" x2="1" y2="0">',
        '      <stop offset="0%" stop-color="#FFCD49" stop-opacity="0.04"/>',
        '      <stop offset="50%" stop-color="#FFCD49" stop-opacity="0.52"/>',
        '      <stop offset="100%" stop-color="#FFCD49" stop-opacity="0.04"/>',
        "    </linearGradient>",
        "  </defs>",
        f'  <rect width="{WIDTH}" height="{HEIGHT}" fill="url(#wave-bg)"/>',
        f'  <rect width="{WIDTH}" height="{HEIGHT}" fill="url(#top-aura)"/>',
        f'  <rect width="{WIDTH}" height="{HEIGHT}" fill="url(#bottom-aura)"/>',
    ]

    # Upper harmonic wave ribbon
    parts.append('  <g fill="none">')
    for idx in range(7):
        y0 = 165 + idx * 24
        d = wave_path(y0, 34 - idx * 2.5, 14, idx * 0.34)
        stroke = "url(#strand-gold)" if idx == 4 else "url(#strand-blue)"
        width = "2.2" if idx in (2, 4) else "1.3"
        parts.append(f'    <path d="{d}" stroke="{stroke}" stroke-width="{width}"/>')

    # Lower harmonic wave ribbon
    for idx in range(7):
        y0 = 1585 + idx * 26
        d = wave_path(y0, 38 - idx * 2.5, 16, 1.4 + idx * 0.36)
        stroke = "url(#strand-gold)" if idx == 2 else "url(#strand-blue)"
        width = "2.2" if idx in (2, 5) else "1.3"
        parts.append(f'    <path d="{d}" stroke="{stroke}" stroke-width="{width}"/>')
    parts.append("  </g>")

    # Constellation network nodes along top & bottom margins
    mesh_nodes = [
        (140, 210, "#1186CE"),
        (310, 145, "#FFCD49"),
        (520, 220, "#1186CE"),
        (760, 155, "#1186CE"),
        (945, 250, "#FFCD49"),
        (165, 1675, "#FFCD49"),
        (370, 1765, "#1186CE"),
        (600, 1660, "#1186CE"),
        (825, 1745, "#FFCD49"),
        (955, 1620, "#1186CE"),
    ]
    edges = [(0, 1), (1, 2), (2, 3), (3, 4), (0, 2), (5, 6), (6, 7), (7, 8), (8, 9), (6, 8)]
    parts.append('  <g stroke="#1186CE" stroke-opacity="0.26" stroke-width="1.4">')
    for a, b in edges:
        x1, y1, _ = mesh_nodes[a]
        x2, y2, _ = mesh_nodes[b]
        parts.append(f'    <line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}"/>')
    parts.append("  </g>")

    parts.append("  <g>")
    for cx, cy, color in mesh_nodes:
        parts.append(f'    <circle cx="{cx}" cy="{cy}" r="11" fill="{color}" fill-opacity="0.14"/>')
        parts.append(f'    <circle cx="{cx}" cy="{cy}" r="4.2" fill="{color}"/>')
    parts.append("  </g>")

    # Quiet central panel outline (ultra-subtle framing without competing with text)
    parts.append(
        '  <rect x="64" y="390" width="952" height="1140" rx="28" fill="#060E1E" fill-opacity="0.34" '
        'stroke="#1186CE" stroke-opacity="0.14" stroke-width="1.5"/>'
    )
    parts.append("</svg>\n")
    return "\n".join(parts)


def main() -> None:
    OUT_PATH.write_text(build_svg(), encoding="utf-8")


if __name__ == "__main__":
    main()
