#!/usr/bin/env python3
"""Procedural SVG generator for FrilAssets: image/security-radar-backdrop.

Generates a deterministic 1080x1920 (9:16) security telemetry radar backdrop in
FrilLab brand colors (#1186CE and #FFCD49) for vulnerability briefings, security
alerts, and technical explainer media.
"""

from __future__ import annotations

import math
from pathlib import Path

WIDTH = 1080
HEIGHT = 1920
CX = 540
CY = 760
OUT_PATH = Path(__file__).resolve().parent / "image.svg"


def build_svg() -> str:
    parts: list[str] = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {WIDTH} {HEIGHT}" '
        f'width="{WIDTH}" height="{HEIGHT}" role="img" aria-label="Security Radar Backdrop">',
        "  <title>Security Radar Backdrop</title>",
        "  <defs>",
        '    <radialGradient id="radar-bg" cx="0.5" cy="0.396" r="0.68">',
        '      <stop offset="0%" stop-color="#0F2340"/>',
        '      <stop offset="48%" stop-color="#081326"/>',
        '      <stop offset="100%" stop-color="#040914"/>',
        "    </radialGradient>",
        '    <linearGradient id="sweep-grad" x1="0.5" y1="0.5" x2="1" y2="0">',
        '      <stop offset="0%" stop-color="#1186CE" stop-opacity="0.32"/>',
        '      <stop offset="70%" stop-color="#1186CE" stop-opacity="0.08"/>',
        '      <stop offset="100%" stop-color="#1186CE" stop-opacity="0"/>',
        "    </linearGradient>",
        '    <radialGradient id="center-core" cx="0.5" cy="0.5" r="0.5">',
        '      <stop offset="0%" stop-color="#1186CE" stop-opacity="0.36"/>',
        '      <stop offset="100%" stop-color="#1186CE" stop-opacity="0"/>',
        "    </radialGradient>",
        "  </defs>",
        f'  <rect width="{WIDTH}" height="{HEIGHT}" fill="url(#radar-bg)"/>',
        f'  <circle cx="{CX}" cy="{CY}" r="260" fill="url(#center-core)"/>',
    ]

    # Sweep sector (from -58 deg to -12 deg)
    r_sweep = 460
    a1 = math.radians(-58)
    a2 = math.radians(-12)
    x1, y1 = CX + r_sweep * math.cos(a1), CY + r_sweep * math.sin(a1)
    x2, y2 = CX + r_sweep * math.cos(a2), CY + r_sweep * math.sin(a2)
    parts.append(
        f'  <path d="M {CX} {CY} L {x1:.1f} {y1:.1f} A {r_sweep} {r_sweep} 0 0 1 {x2:.1f} {y2:.1f} Z" '
        'fill="url(#sweep-grad)"/>'
    )
    parts.append(
        f'  <line x1="{CX}" y1="{CY}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="#1186CE" '
        'stroke-opacity="0.65" stroke-width="2.2"/>'
    )

    # Concentric radar rings
    rings = [
        (110, 1.5, 0.36, ""),
        (220, 1.6, 0.30, ' stroke-dasharray="10 10"'),
        (335, 1.8, 0.28, ""),
        (460, 2.0, 0.36, ' stroke-dasharray="18 10"'),
        (590, 1.2, 0.16, ""),
    ]
    parts.append('  <g fill="none" stroke="#1186CE">')
    for r, sw, op, dash in rings:
        parts.append(f'    <circle cx="{CX}" cy="{CY}" r="{r}" stroke-width="{sw}" stroke-opacity="{op}"{dash}/>')
    parts.append("  </g>")

    # Crosshairs and degree ticks
    parts.append('  <g stroke="#1186CE" stroke-opacity="0.22" stroke-width="1.2">')
    parts.append(f'    <line x1="{CX - 500}" y1="{CY}" x2="{CX + 500}" y2="{CY}"/>')
    parts.append(f'    <line x1="{CX}" y1="{CY - 500}" x2="{CX}" y2="{CY + 500}"/>')
    for deg in range(0, 360, 15):
        rad = math.radians(deg)
        inner = 446 if deg % 45 == 0 else 454
        outer = 472 if deg % 45 == 0 else 466
        tx1, ty1 = CX + inner * math.cos(rad), CY + inner * math.sin(rad)
        tx2, ty2 = CX + outer * math.cos(rad), CY + outer * math.sin(rad)
        parts.append(f'    <line x1="{tx1:.1f}" y1="{ty1:.1f}" x2="{tx2:.1f}" y2="{ty2:.1f}"/>')
    parts.append("  </g>")

    # Calibrated alert blips in FrilLab Gold (#FFCD49)
    blips = [
        (CX + 188, CY - 142, 7.5),
        (CX - 255, CY - 190, 5.5),
        (CX + 295, CY + 135, 6.0),
        (CX - 150, CY + 240, 5.0),
    ]
    parts.append("  <g>")
    for bx, by, r in blips:
        parts.append(f'    <circle cx="{bx}" cy="{by}" r="{r * 3.4:.1f}" fill="#FFCD49" fill-opacity="0.10"/>')
        parts.append(f'    <circle cx="{bx}" cy="{by}" r="{r * 2.0:.1f}" fill="none" stroke="#FFCD49" stroke-opacity="0.55" stroke-width="1.5"/>')
        parts.append(f'    <circle cx="{bx}" cy="{by}" r="{r}" fill="#FFCD49"/>')
    parts.append("  </g>")

    # Lower subtle telemetry strip for subtitle/source contrast
    parts.append(
        f'  <rect x="0" y="1380" width="{WIDTH}" height="540" fill="#040914" fill-opacity="0.58"/>'
    )
    parts.append(
        '  <line x1="88" y1="1380" x2="992" y2="1380" stroke="#1186CE" stroke-opacity="0.28" stroke-width="1.5"/>'
    )
    parts.append("</svg>\n")
    return "\n".join(parts)


def main() -> None:
    OUT_PATH.write_text(build_svg(), encoding="utf-8")


if __name__ == "__main__":
    main()
