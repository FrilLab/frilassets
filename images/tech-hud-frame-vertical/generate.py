#!/usr/bin/env python3
"""Procedural SVG generator for FrilAssets: image/tech-hud-frame-vertical.

Generates a deterministic 1080x1920 (9:16) transparent-center technical HUD
overlay frame using FrilLab brand colors (#1186CE and #FFCD49) for compositing
over vertical video, security updates, and technical showcases.
"""

from __future__ import annotations

from pathlib import Path

WIDTH = 1080
HEIGHT = 1920
OUT_PATH = Path(__file__).resolve().parent / "image.svg"


def build_svg() -> str:
    parts: list[str] = [
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {WIDTH} {HEIGHT}" '
        f'width="{WIDTH}" height="{HEIGHT}" role="img" aria-label="Vertical Technical HUD Frame">',
        "  <title>Vertical Technical HUD Frame</title>",
        "  <defs>",
        '    <linearGradient id="top-rail" x1="0" y1="0" x2="1" y2="0">',
        '      <stop offset="0%" stop-color="#1186CE" stop-opacity="0"/>',
        '      <stop offset="25%" stop-color="#1186CE" stop-opacity="0.85"/>',
        '      <stop offset="50%" stop-color="#FFCD49" stop-opacity="0.95"/>',
        '      <stop offset="75%" stop-color="#1186CE" stop-opacity="0.85"/>',
        '      <stop offset="100%" stop-color="#1186CE" stop-opacity="0"/>',
        "    </linearGradient>",
        "  </defs>",
        # Outer thin hairline framing box
        '  <rect x="34" y="46" width="1012" height="1828" rx="22" fill="none" stroke="#1186CE" stroke-opacity="0.24" stroke-width="1.5"/>',
        # Top and bottom accent rails
        '  <rect x="180" y="45" width="720" height="3" rx="1.5" fill="url(#top-rail)"/>',
        '  <rect x="260" y="1872" width="560" height="3" rx="1.5" fill="url(#top-rail)"/>',
        # Corner precision brackets
        '  <g fill="none" stroke-linecap="round" stroke-linejoin="round">',
        '    <path d="M 34 142 V 68 Q 34 46 56 46 H 130" stroke="#1186CE" stroke-width="4"/>',
        '    <path d="M 950 46 H 1024 Q 1046 46 1046 68 V 142" stroke="#1186CE" stroke-width="4"/>',
        '    <path d="M 34 1778 V 1852 Q 34 1874 56 1874 H 130" stroke="#1186CE" stroke-width="4"/>',
        '    <path d="M 950 1874 H 1024 Q 1046 1874 1046 1852 V 1778" stroke="#1186CE" stroke-width="4"/>',
        # Inner gold accent notches at corners
        '    <path d="M 52 104 V 74 Q 52 64 62 64 H 92" stroke="#FFCD49" stroke-width="2.5"/>',
        '    <path d="M 988 64 H 1018 Q 1028 64 1028 74 V 104" stroke="#FFCD49" stroke-width="2.5"/>',
        '    <path d="M 52 1816 V 1846 Q 52 1856 62 1856 H 92" stroke="#FFCD49" stroke-width="2.5"/>',
        '    <path d="M 988 1856 H 1018 Q 1028 1856 1028 1846 V 1816" stroke="#FFCD49" stroke-width="2.5"/>',
        "  </g>",
    ]

    # Side telemetry ticks (left & right rails, safely outside center content area)
    parts.append('  <g stroke="#1186CE" stroke-opacity="0.45" stroke-width="1.6" stroke-linecap="round">')
    for y in range(420, 1520, 44):
        length = 16 if (y - 420) % 176 == 0 else 8
        parts.append(f'    <line x1="20" y1="{y}" x2="{20 + length}" y2="{y}"/>')
        parts.append(f'    <line x1="{WIDTH - 20 - length}" y1="{y}" x2="{WIDTH - 20}" y2="{y}"/>')
    parts.append("  </g>")

    # Gold mid-rail markers
    parts.append('  <g fill="#FFCD49">')
    parts.append('    <rect x="18" y="954" width="22" height="4" rx="2"/>')
    parts.append('    <rect x="1040" y="954" width="22" height="4" rx="2"/>')
    parts.append("  </g>")

    parts.append("</svg>\n")
    return "\n".join(parts)


def main() -> None:
    OUT_PATH.write_text(build_svg(), encoding="utf-8")


if __name__ == "__main__":
    main()
