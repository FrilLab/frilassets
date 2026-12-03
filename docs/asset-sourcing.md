# Asset sourcing — discovery before creation

## Purpose and policy

FrilAssets is an AI-focused digital asset library that primarily showcases **ai-generated**, **ai-assisted**, and **procedural** assets while also supporting **handmade**, **adapted**, and **imported** assets.

Existing asset discovery remains essential to avoid unnecessary duplication and verify provenance, **without prohibiting original AI or procedural asset production** when there is a legitimate creative, educational, reproducibility, or product-quality reason.

## Sourcing gate

Before generating or importing a new model, material, texture, image, sprite, or environment:

1. Define intended use, visual requirements, formats, alpha/tiling/customization requirements, and performance constraints.
2. Search existing FrilAssets packages and relevant consumer assets read-only to avoid duplicating existing assets.
3. Search relevant external CC0 sources where applicable. Prefer original publisher pages and exact asset license evidence. Record query, date, candidate URL, author/provider, license URL, and suitability/gaps. Do not treat a search result or a free download as proof of CC0.
4. Compare visual quality, geometry, UVs, pivots, composition, transparency/tiling, formats, file size, and expected adaptation work. Inspect actual files before marking them technically accepted.
5. Choose **reuse** if an existing cleared asset already meets the requirements, **adapt** if focused edits suffice, or **create** when no suitable cleared candidate fits or when original AI-assisted/procedural production is justified (for example, bespoke composition, exact alpha/tiling spec, open creation-resource transparency, or reproducibility). Record the reason. If search is unavailable, report the blocker and do not claim absence of candidates.

## Discovery sources

| Source | Typical use | License verification |
| --- | --- | --- |
| [Poly Haven](https://polyhaven.com/) | models, materials, HDRIs | [CC0 asset policy](https://polyhaven.com/license) |
| [ambientCG](https://ambientcg.com/) | PBR materials, HDRIs, models | [CC0 asset policy](https://docs.ambientcg.com/license/) |
| [Sketchfab](https://sketchfab.com/) | models | verify exact downloadable model and CC0 grant |
| [Kenney](https://kenney.nl/assets) | stylized assets | [support](https://kenney.nl/support); verify pack and archive |
| [Quaternius](https://quaternius.com/) | stylized models | [FAQ](https://quaternius.com/faq.html); CC0 and QAL are distinct, reject non-CC0 for the CC0 collection |
| [Openverse](https://openverse.org/) | images and illustrations | filter CC0, confirm on original publisher page |
| [Wikimedia Commons](https://commons.wikimedia.org/) | illustrations and images | verify exact file page and underlying rights |

The list is a search starting point, not blanket approval. Recheck current terms, file-specific exceptions, and rights in trademarks, depicted people and third-party components.

## Provenance, creation resources, and publication

Keep a sourcing record in `notes.md`, `manifest.json`, or a linked package record. Record:

- For **imported or adapted** assets: exact source URL, title, creator, license identifier and evidence URL, access date, downloaded version/file name and checksum when available, local file scope, modifications, and measured validation. Preserve original notices and license evidence. Mark origin accurately.
- For **AI-generated, AI-assisted, procedural, and handmade** assets: actual `creationMethods`, actual tool and model identifier (when known), original generation prompt (when applicable and available), generation scripts or editable source files (when available and legally publishable), editing/post-processing steps, and rights/terms review status.

Never fabricate missing prompts, model names, generation parameters, or source code. Missing creation resources do not invalidate an otherwise valid handmade or AI-generated asset. Distinguish creation resources from runtime deliverables, and review any public creation resources for secrets, unsafe behavior, private paths, third-party rights, and license compatibility.

Keep only needed, rights-cleared files; avoid mirroring entire libraries. Do not download restricted files, bypass access controls, or commit uncleared inputs. Public-domain marks and other licenses are not interchangeable with CC0; record separately and seek approval before including them. Do not automatically assign CC0 to AI-generated output without explicit rights review. Do not introduce mutable remote runtime dependencies.

Use [the sourcing template](../templates/sourcing.md). This policy does not implement automated search or download tooling.
