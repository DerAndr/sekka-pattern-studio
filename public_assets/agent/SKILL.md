---
name: sekka-pattern-studio
description: Create deterministic SVG repeats using verified historical snow crystals, select motif families and bilingual shape labels, compose and export attributed artwork, give users editable Remix links, and guide users through the optional AI Art Director or Snowfall scene.
---

# Sekka Pattern Studio

## Public resources

- [Open Studio](https://derandr.github.io/sekka-pattern-studio/)
- [Verified motif collection index](https://derandr.github.io/sekka-pattern-studio/data/processed/revival_collection/local-bundle/studio-index.json)
- [Motif families and Japanese shape vocabulary](https://derandr.github.io/sekka-pattern-studio/apps/pattern-studio/motif-morphology.mjs)
- [Historical Japanese pattern names and translations](https://derandr.github.io/sekka-pattern-studio/apps/history/#snow-vocabulary)
- [Snowfall](https://derandr.github.io/sekka-pattern-studio/apps/snowfall/)
- [Palettes](https://derandr.github.io/sekka-pattern-studio/public_assets/palettes.json)
- [Example v1.2 receipt](https://derandr.github.io/sekka-pattern-studio/public_assets/agent/example-receipt.json)
- [Receipt JSON schema](https://derandr.github.io/sekka-pattern-studio/packages/contracts/schemas/pattern-receipt.schema.json) and [common schema](https://derandr.github.io/sekka-pattern-studio/packages/contracts/schemas/common.schema.json)
- [Source notices and reuse conditions](https://derandr.github.io/sekka-pattern-studio/NOTICE.md)
- [Public repository](https://github.com/DerAndr/sekka-pattern-studio)

Studio is a static site. Retrieve the JSON index to discover approved motif identities, artwork paths and SHA-256 digests. The two line styles are `historical` (restored ink) and `clean` (smooth vector derivative); both share a motif ID but have distinct artwork digests. Resolve asset paths relative to the collection index URL. Use only its listed `qa_pass` motifs. Choose source IDs and palettes from these resources and preserve the collection's provenance.

## Generate a pattern

Use the shared browser composer and collection validation from a pinned public repository checkout. When the user invokes this installed skill, obtain the checkout in a suitable local working folder if none is already available, record its full commit SHA and perform the requested composition directly. Node.js 20+ and Python 3 (standard library only) are needed to create actual SVG files. No API key, browser UI automation or npm dependency is required.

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

## Interpret a design brief

- Read the verified collection and its morphology map. The eight families are branching, floral, star, geometric, rings, ornamental, outline, and spokes; they can overlap. Japanese labels, romanizations and English descriptions are supplied for browsing. Historical names such as Sekka moyō (雪華模様) refer to pattern traditions; the page/row/column ID remains the exact identity of each drawing.
- For mixed families, allocate distinct motif IDs to each requested group. Prefer easily distinguishable representatives, enforce counts and explicit exclusions, and inspect the actual thumbnails. Do not equate every ring-shaped drawing with historical yukiwa.
- Select an appropriate template: Classic repeat for orderly textiles, Hero and Sparks for a primary motif plus small accents, Flurry for free scattering, Ice Garden for botanical clusters, and Kaleidoscope Pairing for paired geometric forms. The first motif in Hero and Sparks is the large motif.
- Use balanced or interleaved mixing to break repeating bands. Keep placement, rotation and size variation low for formal patterns and increase them gradually for organic ones. Respect the user's explicit color and scale choices, avoid unintended tiny motifs, and warn when requested thin ink has low contrast. Preview a surface and a repeat tile, then offer a few meaningfully different compositions.
- Discover curated presets using `--list-presets`, including `winter-lace-2027` and `midnight-aqua-2027`. A named preset is a starting point for the user's design spec, which can select its own motifs, colors, layout, template, spacing and seed.

## Browser art direction

The Studio has an AI Art Director with English examples. `Generate from library` works immediately without a model; it assembles candidate patterns using verified motifs. The optional [Sekka Planner 135M](https://huggingface.co/AndrHolz/sekka-planner-135m-onnx) creates a composition plan locally after the user deliberately selects **Enable AI · 179 MB**. The first download and inference have visible progress and elapsed time. The button then reads **Generate with AI**. The smaller and larger SmolLM2 models in Model settings rank existing candidates; Sekka Planner is the specialist composition model. Use **Create from library** for new designs and **Refine current** to modify the current receipt. Results include selectable motif thumbnails and previews; Apply commits the chosen design. External agents can compose directly through the CLI above without any model download. Keep the user's prompt, chosen source artwork and explicit constraints intact.

For color refinements, use explicit roles such as “Change the background color to pink” or “The background should be pink. Motifs should be green.” A color-only refinement preserves the other recipe fields and offers the exact edit. Named or hexadecimal motif and background colors are handled directly, and explicit color requests take priority over the local planner's palette suggestions. When existing ink has low contrast on a newly requested ground, the preview shows a warning so the user can decide whether to recolor it.

## Snowfall

Open [Snowfall](https://derandr.github.io/sekka-pattern-studio/apps/snowfall/) for an ambient scene using the same verified crystals. Settings include eight scene presets (including Kyoto snow, Hokkaido dawn, Alpine night, Nordic winter morning and Vienna at dusk), custom background/glow colors, animated background, snow density, snowfall speed, wind, artwork style, local clock, optional rotating crystal spotlight, and four CC0 soundtracks or Shuffle all. Music starts only after Play music. The settings are remembered in the browser; the clock and background motion can be switched off. Hide controls and Full screen provide an immersive view. Stir snow scatters flakes; phone shake is opt-in and depends on sensors and browser permission. The [soundtrack credit list](https://derandr.github.io/sekka-pattern-studio/public_assets/audio/NOTICE.md) records the music sources.

## Share the pattern

Give the user the returned `remix_url`. Studio validates the receipt, renders a preview and lets the user apply it and export the same design. The browser's Download & share panel offers SVG and PNG for both repeat tiles and full surfaces. PNGs preserve the recipe and source credits in their metadata and use the selected canvas size for surface exports. A Remix URL embeds UTF-8 JSON encoded as unpadded base64url in the `#recipe=` fragment. Use the CLI or `encodeRemix` from `apps/pattern-studio/creative.mjs` to build it and keep the exact verified receipt alongside the export. For continuous repeat downloads use `--mode tile`; for a finite canvas use `--mode surface`.

For overlays and design software, enable **Transparent background** in Download & share before downloading an SVG or PNG. This applies to both tile and surface downloads and preserves all motif colors, sizes and placements. The SVG CLI supports the same export option:

```sh
node public_assets/agent/compose.mjs --preset midnight-aqua-2027 overlay.svg --mode tile --transparent-background
```

Use the same flag with `--spec` or a saved receipt. Transparency is an export setting. The receipt and Remix link retain the editable background color, and transparent PNG metadata records the export setting. For a transparent PNG, open the exact Remix link in the browser and enable the option before exporting.

For wallpapers or print, choose **Output size** in Full pattern surface. Desktop sizes include Full HD, QHD, 4K, ultrawide and 16:10; mobile/social sizes include portrait and square. Print presets include A5, A4 portrait/landscape, A3, US Letter and 4 × 6 in. PNG print exports contain 300 dpi density metadata; print SVGs have physical dimensions. The repeat tile keeps its original period. CLI examples:

```sh
node public_assets/agent/compose.mjs --preset winter-lace-2027 wallpaper.svg --size 4k
node public_assets/agent/compose.mjs --preset midnight-aqua-2027 print.svg --size a4 --transparent-background
node public_assets/agent/compose.mjs --preset winter-lace-2027 motifs.svg --sheet selected --no-labels --transparent-background
node public_assets/agent/compose.mjs --preset winter-lace-2027 library.svg --sheet collection
```

**Snow crystal motif sheet** exports one copy of each unique motif in the current selection or the full verified collection, with optional motif IDs, current ink color and background. Sheet SVG/PNG downloads carry the exact artwork references and source credits in metadata; CLI SVG sheets also write a `.sheet.json` sidecar. Whole-collection sheets use the clean line style when the current pattern is clean and historical ink otherwise. The selected sheet preserves each exact artwork digest. For PNG sheet export use the browser.

## Guardrails

- Preserve the original motif identity, its verified artwork SHA-256 and exact `collection_release`.
- Build source attribution from the selected motif records through `collectionAttribution` in `apps/pattern-studio/collection.mjs`, including the clean-variant attribution where selected. Do not manufacture IDs, digests, source URLs, credits or permissions.
- Use the shared composer (`packages/pattern-composer/index.js`) and its existing bounds. If generation rejects a receipt or the arrangement is too complex, reduce motif count or density/scale within supported limits and validate again before offering it.
- Keep the receipt and generated SVG attribution metadata intact. Follow the [institution-specific source-use conditions](https://derandr.github.io/sekka-pattern-studio/NOTICE.md) for reuse.
- Respect the user's artistic brief: provide a small, meaningful set of alternatives with editable links, seed replay, and privacy-preserving local generation. Do not submit forms or publish outputs on the user's behalf without explicit instructions.
