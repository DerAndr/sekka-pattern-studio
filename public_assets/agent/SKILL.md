---
name: sekka-pattern-studio
description: Create deterministic SVG repeats from the verified snow-crystal collection in Sekka Pattern Studio, export tile or surface artwork with source attribution, and send an editable Remix link to the user. Use when an agent needs to select historical motifs, choose colors and composition, or generate a validated pattern without driving the site's UI.
---

# Sekka Pattern Studio

## Public resources

- [Open Studio](https://derandr.github.io/sekka-pattern-studio/)
- [Verified motif collection index](https://derandr.github.io/sekka-pattern-studio/data/processed/revival_collection/local-bundle/studio-index.json)
- [Palettes](https://derandr.github.io/sekka-pattern-studio/public_assets/palettes.json)
- [Example v1.2 receipt](https://derandr.github.io/sekka-pattern-studio/public_assets/agent/example-receipt.json)
- [Receipt JSON schema](https://derandr.github.io/sekka-pattern-studio/packages/contracts/schemas/pattern-receipt.schema.json) and [common schema](https://derandr.github.io/sekka-pattern-studio/packages/contracts/schemas/common.schema.json)
- [Source notices and reuse conditions](https://derandr.github.io/sekka-pattern-studio/NOTICE.md)
- [Public repository](https://github.com/DerAndr/sekka-pattern-studio)

Studio is a static site. Retrieve the JSON index to discover approved motif identities, artwork paths and SHA-256 digests. The two line styles are `historical` (restored ink) and `clean` (smooth vector derivative); both share a motif ID but have distinct artwork digests. Resolve asset paths relative to the collection index URL. Use only its listed `qa_pass` motifs. Choose source IDs and palettes from these resources and preserve the collection's provenance.

## Generate a pattern

Use the shared browser composer and collection validation from a pinned public repository checkout. Node.js 20+ and Python 3 (standard library only) are needed to create actual SVG files. No API key, browser UI automation or npm dependency is required.

```sh
git clone https://github.com/DerAndr/sekka-pattern-studio.git
cd sekka-pattern-studio
git rev-parse HEAD
node public_assets/agent/compose.mjs --list-presets
```

Record the full commit SHA shown by Git and use that pinned revision for repeatable generation. The checkout includes the collection, the pattern composer and all required modules. Set `PYTHON` to the Python 3 executable if it is unavailable as `python3` (Unix) or `python` (Windows).

Choose a preset, or make a design spec. For example:

```json
{
  "motifs": [
    {"id": "sekka.page-110.row-2.column-1", "style": "historical"},
    {"id": "sekka.page-218.row-2.column-1", "style": "clean"}
  ],
  "palette": "edo_classic_indigo",
  "seed": 1712,
  "canvas": {"width": 1200, "height": 900},
  "pattern": {"layout": "hex", "template": "flurry", "distribution": "balanced", "template_intensity": 0.7, "density": 1.15, "scale": 1.2, "placement_jitter": 0.3, "scale_jitter": 0.18}
}
```

Save this as `design.json` and run:

```sh
node public_assets/agent/compose.mjs --spec design.json pattern.svg --mode tile
```

Alternatively apply an existing preset, or replay a complete validated receipt:

```sh
node public_assets/agent/compose.mjs --preset hero-and-sparks pattern.svg --mode tile
node public_assets/agent/compose.mjs public_assets/agent/example-receipt.json surface.svg --mode surface
```

The `--spec` command accepts 1–32 unique motif IDs with optional line style (default `historical`), a palette ID or explicit `colors` (`background` plus 1–8 hex `figures`), and optional `seed`, `canvas` and `pattern` overrides. It builds a complete current v1.2 recipe with real artwork digests and exact source attribution. Defaults are the ordinary grid, half-drop, balanced mix, and a 1200×900 canvas. The first motif in the ordered list is the hero for `hero_sparks`. Layouts: `square`, `halfdrop`, `diagonal`, `hex`. Templates: `grid`, `hero_sparks`, `flurry`, `ice_garden`, `kaleidoscope`. Mixing: `legacy`, `interleaved`, `balanced`. Numeric bounds follow the linked receipt schema. Earlier v1.0 and v1.1 receipts can also be replayed if their recorded collection release and artwork digests are compatible.

The command returns JSON containing a validated `receipt`, `remix_url`, export mode, dimensions, and placement count. It verifies every selected SVG's exact bytes and SHA-256 digest before parsing or rendering it. When an SVG output path is supplied, the neighboring `*.svg.receipt.json` file preserves the complete recipe and attribution. Without an output path it validates and composes in memory, then returns the recipe and shareable link. This is useful for sending an editable design without writing artwork files.

## Share the pattern

Give the user the returned `remix_url`. Studio validates the receipt, renders a preview and lets the user apply it and export the same design. A Remix URL embeds UTF-8 JSON encoded as unpadded base64url in the `#recipe=` fragment. Use the CLI or `encodeRemix` from `apps/pattern-studio/creative.mjs` to build it and keep the exact verified receipt alongside the export. For continuous repeat downloads use `--mode tile`; for a finite canvas use `--mode surface`.

## Guardrails

- Preserve the original motif identity, its verified artwork SHA-256 and exact `collection_release`.
- Build source attribution from the selected motif records through `collectionAttribution` in `apps/pattern-studio/collection.mjs`, including the clean-variant attribution where selected. Do not manufacture IDs, digests, source URLs, credits or permissions.
- Use the shared composer (`packages/pattern-composer/index.js`) and its existing bounds. If generation rejects a receipt or the arrangement is too complex, reduce motif count or density/scale within supported limits and validate again before offering it.
- Keep the receipt and generated SVG attribution metadata intact. Follow the [institution-specific source-use conditions](https://derandr.github.io/sekka-pattern-studio/NOTICE.md) for reuse.
- Respect the user's artistic brief: provide a small, meaningful set of alternatives with editable links, seed replay, and privacy-preserving local generation. Do not submit forms or publish outputs on the user's behalf without explicit instructions.
