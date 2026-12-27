# Sourcing record — Security & Technology Media (`security-tech-media`)

- **Collection ID**: `security-tech-media`
- **Asset IDs covered (12)**:
  - Icons (`icons/<slug>/icon.svg`): `icon/security-shield`, `icon/cloud-infrastructure`, `icon/server-rack`, `icon/software-package`, `icon/security-warning`, `icon/system-update`, `icon/terminal-console`, `icon/vulnerability-patch`
  - Vertical 9:16 graphics (`images/<slug>/image.svg` + `generate.py`): `image/tech-grid-vertical-bg`, `image/tech-network-wave-bg`, `image/security-radar-backdrop`, `image/tech-hud-frame-vertical`
- **Requirements**:
  - Eight cohesive, script-free static SVG technical icons (`64×64` viewBox, uniform `2.75px` rounded stroke + subtle duotone fills) in FrilLab brand colors (`#1186CE`, `#FFCD49`), legible at `24px` UI scale and `256px+` video scale on both dark and light surfaces.
  - Four deterministic, reproducible 9:16 (`1080×1920`) static SVG vertical backgrounds/illustrations/transparent HUD frames in FrilLab brand colors with uncluttered central typography safe zones (`x=88..992, y=360..1460`) for vertical video and technical briefings.
  - Clean commercial-use and CC0-1.0 eligibility without mixed attribution requirements or third-party trademark entanglement.
- **Search date**: `2026-12-21` (candidate API verification completed `2026-12-21 UTC`)
- **Local packages checked**: All 9 existing FrilAssets packages (`assets/architecture/museum-open-hall`, `assets/objects/editorial-magazine`, `assets/stationery/fril-signature-seal`, `assets/wedding/wedding-envelope`, `images/background-white-silk`, `images/flower-rose-white`, `images/frame-gold-classic`, `sprites/particle-rose-petal`, `textures/texture-handmade-paper`). None provide security/infrastructure SVG icons or dark 9:16 technology backgrounds/HUD frames.

## Evaluated external candidates and access notes

| Query / source | Candidate URL | Creator / provider | License evidence URL | Suitability / blockers |
| --- | --- | --- | --- | --- |
| Wikimedia Commons API (`Paomedia small-n-flat shield`) | https://commons.wikimedia.org/wiki/File:Paomedia_small-n-flat_shield-ok.svg | paomedia | http://creativecommons.org/publicdomain/zero/1.0/deed.en (CC0) | `24×24` flat multicolor filled icon; does not match `#1186CE`/`#FFCD49` duotone line system or uniform `64×64` stroke grid across all 8 subjects. |
| Wikimedia Commons API (`cloud icon svg CC0`) | https://commons.wikimedia.org/wiki/File:Paomedia_small-n-flat_cloud-up.svg | paomedia | http://creativecommons.org/publicdomain/zero/1.0/deed.en (CC0) | `24×24` flat filled cloud icon; lacks infrastructure uplink node motif and consistent stroke weight with other subjects. |
| Wikimedia Commons API (`Paomedia small-n-flat sign-warning`) | https://commons.wikimedia.org/wiki/File:Paomedia_small-n-flat_sign-warning.svg | paomedia | http://creativecommons.org/publicdomain/zero/1.0/deed.en (CC0) | Solid yellow/black filled road-sign warning graphic; clashes with FrilLab dark-slate duotone palette. |
| Wikimedia Commons API (`Paomedia small-n-flat box`) | https://commons.wikimedia.org/wiki/File:Paomedia_small-n-flat_box-full.svg | paomedia | http://creativecommons.org/publicdomain/zero/1.0/deed.en (CC0) | Brown cardboard shipping box illustration rather than a clean isometric software dependency package glyph. |
| Wikimedia Commons API (`terminal icon svg CC0`) | https://commons.wikimedia.org/wiki/File:Terminal_screen_with_greater_than_prompt_Pinhead_icon.svg | Quincy Morgan | http://creativecommons.org/publicdomain/zero/1.0/deed.en (CC0) | `512×512` solid monochrome map-pin silhouette; incompatible visual grammar with the Paomedia icons above. |
| Wikimedia Commons API (`radar svg`) | https://commons.wikimedia.org/wiki/File:Radar_icon_yellow.svg | WhoAteMyButter | http://creativecommons.org/publicdomain/zero/1.0/deed.en (CC0) | `524×524` square 1:1 badge icon; unsuitable as a `1080×1920` (9:16) dark editorial radar backdrop with safe reading zone. |
| Wikimedia Commons API (`server icon svg CC0`, `server rack svg`, `abstract technology grid background svg`) | No matching files returned (`0` results via MediaWiki file search API on `2026-12-21`) | Wikimedia Commons | N/A | No direct CC0 SVG candidates surfaced for server rack or dark 9:16 abstract technology grid backgrounds. |
| Openverse API (`q=dark abstract technology grid&license=cc0`) | No matching items returned (`result_count: 0` on `2026-12-21`) | Openverse | N/A | Zero CC0 matches for dark abstract technology grid backgrounds. |
| Openverse API (`q=abstract technology&license=cc0`) | https://www.rawpixel.com/image/3303113/free-photo-image-spiral-abstract-architecture | Rawpixel (creator unlisted) | https://creativecommons.org/publicdomain/zero/1.0/ (CC0) | `6016×4016` landscape architectural photograph (JPEG), not a `9:16` dark vector grid/wave/HUD composition with quiet center safe area. |
| Openverse API (`q=network grid&license=cc0`) | https://stocksnap.io/photo/technology-network-PN7RVGLUUD | HD Wallpapers | https://creativecommons.org/publicdomain/zero/1.0/ (CC0) | `3000×2000` landscape raster JPEG; lacks procedural SVG editability, transparent HUD compositing, and FrilLab brand palette. |
| Openverse API (`q=circuit background&license=cc0`) | https://commons.wikimedia.org/w/index.php?curid=107315870 | HumanBodyPiloter5 | http://creativecommons.org/publicdomain/zero/1.0/deed.en/ (CC0) | Formula One racetrack circuit map SVG (`2437×1806`); unrelated subject matter. |
| Kenney (`kenney.nl/assets/game-icons`, `kenney.nl/support`) | Direct HTTP check blocked (`HTTP 403`) on `2026-12-21` | Kenney | Direct verification unavailable (`HTTP 403`) | Direct automated inspection of Kenney candidate archives and license page was blocked by `HTTP 403`; not claimed as inspected or cleared. |

## Decision

- **Decision**: `create`
- **Reason**: Existing local FrilAssets packages contain no security/technology media. Verified external CC0 candidates from Wikimedia Commons and Openverse either come from mismatched icon styles (flat cartoon vs. solid map-pin silhouettes, with gaps for server rack, system update, and vulnerability patch) or are landscape raster photographs / unrelated SVGs rather than cohesive `1080×1920` dark technical vector graphics with transparent HUD compositing and deterministic Python generators. Authoring original static SVGs and stdlib Python procedural generators yields a visually unified FrilLab (`#1186CE`, `#FFCD49`) collection with zero third-party dependencies and full creation-resource transparency.
- **Selected source version / filename**: N/A (100% original authoring; no third-party files imported)
- **Checksum (if downloaded)**: N/A
- **Imported file scope**: None
- **Modifications**: N/A
- **AI assistance**: `true` (AI-assisted SVG markup authoring for the 8 icons; AI-assisted deterministic Python 3 stdlib SVG generators for the 4 vertical graphics).
- **Rights review**: `true`. The maintainer chose `CC0-1.0` on 2026-12-28. Draft status is retained until release.
- **Technical review**: `true` (static SVG safety checks, `rsvg-convert` rasterization inspection on dark/light backgrounds, clean-directory deterministic regeneration for all 4 `generate.py` scripts, `scripts/build_registry.py --check`, and `friladd@0.2.3 registry verify` passed).
