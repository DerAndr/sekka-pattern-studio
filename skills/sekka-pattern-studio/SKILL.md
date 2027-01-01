---
name: sekka-pattern-studio
description: Use Sekka Pattern Studio online via a browser or browserless export command, or run the local composer. Create deterministic repeats from verified historical snow crystals, select motif families and bilingual shape labels, export attributed SVG/PNG artwork, return editable Remix links, and guide users through the optional AI Art Director or Snowfall scene.
---

# Sekka Pattern Studio

## Public resources

- [Use with your agent](https://derandr.github.io/sekka-pattern-studio/apps/agents/) for copyable setup and export workflows.

- [Open Studio](https://derandr.github.io/sekka-pattern-studio/)
- [Verified motif collection index](https://derandr.github.io/sekka-pattern-studio/data/processed/revival_collection/local-bundle/studio-index.json)
- [Motif families and Japanese shape vocabulary](https://derandr.github.io/sekka-pattern-studio/apps/pattern-studio/motif-morphology.mjs)
- [Historical Japanese pattern names and translations](https://derandr.github.io/sekka-pattern-studio/apps/history/#snow-vocabulary)
- [Snowfall](https://derandr.github.io/sekka-pattern-studio/apps/snowfall/)
- [Crystal Spotlight](https://derandr.github.io/sekka-pattern-studio/apps/snowfall/spotlight/) for line-style comparisons and a timed crystal gallery.
- [Crystal Explorer](https://derandr.github.io/sekka-pattern-studio/apps/crystal-explorer/) for scan comparisons, source pages and Crystal DNA.
- [Palettes](https://derandr.github.io/sekka-pattern-studio/public_assets/palettes.json)
- [Example v1.2 receipt](https://derandr.github.io/sekka-pattern-studio/public_assets/agent/example-receipt.json)
- [Online export command](https://derandr.github.io/sekka-pattern-studio/public_assets/agent/compose-online.py)
- [Receipt JSON schema](https://derandr.github.io/sekka-pattern-studio/packages/contracts/schemas/pattern-receipt.schema.json) and [common schema](https://derandr.github.io/sekka-pattern-studio/packages/contracts/schemas/common.schema.json)
- [Source notices and reuse conditions](https://derandr.github.io/sekka-pattern-studio/NOTICE.md)
- [Public repository](https://github.com/DerAndr/sekka-pattern-studio)

Studio is a static site. Retrieve the JSON index to discover approved motif identities, artwork paths and SHA-256 digests. Use only its listed `qa_pass` motifs. Resolve asset paths relative to the collection index URL and preserve the source attribution.

### Choose the artwork edition

- `historical` preserves the restored printed contour. `clean` smooths the traced contour. Both are available for the full collection.
- `geometry` is a source-fitted straight-edge redraw where listed. `symmetric` is an optional geometric interpretation that repeats measured lines or curves according to the crystal's supported rotational symmetry. Use it for crisp, evenly repeated shapes. The `rotation_order` in the variant gives the number of copies per full turn, so order 3 repeats every 120°. Openings, joins and distinct repeated details are checked against the print before an edition is added.
- In Studio, use **Motifs → Symmetric versions** to browse the available editions and select them directly. The **Line style** controls allow comparison on selections that support the requested edition. In Spotlight, **Line style → Symmetric vector** changes the crystal and the repeat preview. **Open pattern in Studio** keeps that exact artwork.
- Open [Symmetry Study](https://derandr.github.io/sekka-pattern-studio/apps/pattern-studio/?preset=symmetry-study) for an editable repeat using four reviewed symmetric editions, or export it with `python3 compose-online.py --preset symmetry-study repeat.svg --mode tile`. Discover the full reviewed selection using the index or the Studio filter.
- Open [Crystal Cabinet](https://derandr.github.io/sekka-pattern-studio/apps/pattern-studio/?preset=crystal-cabinet) for a repeat mixing forked, floral and angular redraws on warm paper.
- For online or local exports, read `motif.variants.symmetric` before using `{"id":"sekka.page-128.row-1.column-1","style":"symmetric"}` in a design spec. A receipt records the selected variant's `svg.sha256` under `artifact_sha256` and includes its source credit. Each edition keeps the historical motif ID. If an explicitly requested edition is unavailable, show the user the available editions before choosing another.

### Explore a print or design a new crystal

For a historical drawing, open [a crystal in Explorer](https://derandr.github.io/sekka-pattern-studio/apps/crystal-explorer/?motif=sekka.page-001.row-1.column-1). Replace `motif` with a full ID from the collection index. Move the comparison divider to inspect the scan and the redraw. Use **Open in Pattern Studio** for a repeat. The [atlas](https://derandr.github.io/sekka-pattern-studio/apps/crystal-explorer/atlas.json) maps the 230 IDs to source crops and page details. Use the collection index for verified artwork and credits.

For an original design, open [Crystal DNA](https://derandr.github.io/sekka-pattern-studio/apps/crystal-explorer/?parts=hex-eye-berry#dna). Choose **Center**, **Branches** and **Tips** in turn, then select a source for each. **Copy link** saves the three choices in that order. **Download SVG** exports the individual crystal. Return the link and credit all three sources. Describe the result as a modern composition. Never substitute a donor ID for the combination or pass a DNA code to the historical motif CLI.

To repeat a DNA crystal, choose **Open in Studio**. The 16 sources give 4,096 combinations. For example, [open the same three parts in Studio](https://derandr.github.io/sekka-pattern-studio/apps/pattern-studio/?dna=hex-eye-berry). Reuse the exact `parts` value as `dna` without other design parameters. Check that the preview says **Modern composition** and the source credits match your three choices. Edit the layout, scale and colors, then download the tile or surface as SVG or PNG. The link preserves the crystal. It won't restore later pattern edits, so return the exported file as well.

To keep a custom crystal in Explorer, choose **Save crystal** and check **My crystals**. You can reopen a saved crystal in the picker or go straight to Studio. The browser stores the three part choices locally. Clearing site data removes the collection. If storage is unavailable, use **Copy link** before leaving the page. A separate agent browser has its own collection, so always return the crystal link to the user.

## Choose a workflow

Use the live Studio when browser tools are available. For an agent with shell and web access, use the online export command below to make actual SVG or PNG files without opening a browser or cloning the repository. For a web-only agent, use the hosted JSON resources and Remix links. Use the local CLI checkout when fully offline, batch production or a pinned repository build is needed. No account, API key or AI model download is needed for ordinary composition.

## Export online without a browser or repository clone

The public [compose-online.py](https://derandr.github.io/sekka-pattern-studio/public_assets/agent/compose-online.py) launcher requires Python 3.10+ and Node.js 20+. Download this single script in your working folder and run it. It fetches the published checksums, only the required composer modules and exact selected artwork, validates each digest, and renders locally. PNG requests additionally download the pinned open-source [resvg WASM renderer](https://github.com/thx/resvg-js) (about 1 MB compressed). No npm installation, Git checkout, browser, local AI model, or server-side rendering is required.

```sh
curl -fsSL https://derandr.github.io/sekka-pattern-studio/public_assets/agent/compose-online.py -o compose-online.py
python3 compose-online.py --list-presets
python3 compose-online.py --preset winter-lace-2027 overlay.png --transparent-background
```

On Windows PowerShell use `curl.exe` or `Invoke-WebRequest` and `python` instead of `python3` if appropriate:

```powershell
Invoke-WebRequest 'https://derandr.github.io/sekka-pattern-studio/public_assets/agent/compose-online.py' -OutFile 'compose-online.py'
python compose-online.py --preset midnight-aqua-2027 wallpaper.svg --size 4k
```

When writing helper scripts, avoid names that shadow Python standard-library modules, such as `select.py`. Use a descriptive name such as `inspect_candidates.py`. On Windows PowerShell, set `$env:PYTHONUTF8='1'` before running helpers that print Japanese labels or other Unicode text.

For one-command replay, optionally write an export manifest alongside the artwork and receipt. The manifest contains the validated receipt and export settings. After downloading the launcher, run these PowerShell commands:

```powershell
$env:PYTHONUTF8='1'
python compose-online.py --preset winter-lace-2027 overlay.png --mode tile --transparent-background --export-manifest
python compose-online.py --replay-export overlay.png.export.json replay.png
```

Use the same file format for replay. A manifest also records surface size presets such as `a4`, including their print density. Motif sheets do not support export manifests. A Remix URL alone requires the original export settings to be supplied again.

For a PNG at the requested canvas dimensions, use `--mode surface`. The launcher crops oversized repeats to the visible area. Use `--mode tile` for one seamless repeat, which can be larger than the canvas. Add `--transparent-background` for an overlay. Check the output dimensions and embedded recipe before handing off the file.

### Batch export

Use `--batch batch.json` to export 1–8 variants from one receipt. Save the complete example below as UTF-8 `batch.json` beside the launcher, then run `python compose-online.py --batch batch.json`. Replace the receipt with a verified receipt when using your own design.

```json
{
  "schema_version": 1,
  "receipt": {
    "schema_version": "1.0.0",
    "composer_version": "1.2.0",
    "collection_release": "0.1.0-local.d1a4665f",
    "motifs": [
      {
        "motif_id": "sekka.page-110.row-2.column-1",
        "artifact_sha256": "c3f2f9b10c967be9b115b604dd1c3b76b1d8e080d57aabf21bb21ec2eff68f9d"
      },
      {
        "motif_id": "sekka.page-114.row-1.column-2",
        "artifact_sha256": "85b008c2e949bb7d03221d7b1e6ab61bbf4f9bab853740d1fda9d652b5cb8d02"
      },
      {
        "motif_id": "sekka.page-120.row-1.column-2",
        "artifact_sha256": "189603d0ce50a745e4abddb6741a882b06d4c3b6a489f4a3967ad8571851f251"
      },
      {
        "motif_id": "sekka.page-218.row-2.column-1",
        "artifact_sha256": "8104b6c984efe2e6898ca6bf0411254420dfe464fee10fece1e88f8e8e1691b0"
      }
    ],
    "canvas": {
      "width": 1200,
      "height": 900
    },
    "pattern": {
      "layout": "halfdrop",
      "scale": 1.1,
      "density": 1.35,
      "spacing": 10,
      "orientation_deg": 0,
      "placement_jitter": 0.18,
      "rotation_jitter_deg": 9,
      "distribution": "balanced",
      "scale_jitter": 0.12,
      "template": "hero_sparks",
      "template_intensity": 0.65
    },
    "colors": {
      "background": "#20343D",
      "figures": [
        "#F7E5BC",
        "#C2D8D6",
        "#D6A75F"
      ]
    },
    "seed": 1712,
    "attribution": {
      "project": "Sekka Pattern Studio",
      "original_work": "雪華図説 (Sekka Zusetsu), Doi Toshitsura, Tenpō 3 (1832), Shirai collection, NDL call no. 特1-2982 / 続雪華図説 (Zoku Sekka Zusetsu), Doi Toshitsura, work dated Tenpō 11 (1840.2) in catalogue, printed witness of unverified impression, Kotani collection, NCID BB04193417, catalogue ID 0025361163",
      "original_author": "Doi Toshitsura",
      "source_institution": "National Diet Library / Shinshu University Library",
      "source_url": "https://ndlsearch.ndl.go.jp/books/R100000002-I000007299837",
      "required_credit": "Processed motif assets by Andrey Holz | 土井利位『雪華図説』, 天保3 (1832), 国立国会図書館 National Diet Library, JAPAN; original record + frame; indicate crop/processing. Frame 7, left (https://ndlsearch.ndl.go.jp/books/R100000002-I000007299837) | 土井利位『雪華図説』, 天保3 (1832), 国立国会図書館 National Diet Library, JAPAN; original record + frame; indicate crop/processing. Frame 9, left (https://ndlsearch.ndl.go.jp/books/R100000002-I000007299837) | 土井利位『雪華図説』, 天保3 (1832), 国立国会図書館 National Diet Library, JAPAN; original record + frame; indicate crop/processing. Frame 12, left (https://ndlsearch.ndl.go.jp/books/R100000002-I000007299837) | 『続雪華図説』信州大学附属図書館　所蔵; record/frame; indicate crop/processing and report use via form on collection page if reused publicly. Frame 11, left Local repeated-element symmetry restoration. Local cleanup based on both historical impressions. Further source-reviewed local restoration. (https://d-archive.shinshu-u.ac.jp/metadata/0025361163)"
    }
  },
  "outputs": [
    {
      "path": "wallpaper.svg",
      "mode": "surface",
      "size": "4k",
      "transparent_background": false
    },
    {
      "path": "tiles/tile.svg",
      "mode": "tile",
      "size": null,
      "transparent_background": true
    },
    {
      "path": "tiles/tile.png",
      "mode": "tile",
      "size": null,
      "transparent_background": true
    },
    {
      "path": "print.png",
      "mode": "surface",
      "size": "a4",
      "transparent_background": false
    }
  ]
}
```

Paths use forward slashes and are relative to the batch file's directory. Subdirectories are created as needed. Each output gets a `.receipt.json` and `.export.json` sidecar. Existing destinations, collisions, paths outside the batch directory, unknown fields and additional export flags are rejected. All entries and the receipt are validated before exports begin. If a render or write fails, the command continues with remaining outputs, reports completed and failed outputs and any partial files in its JSON result, and exits nonzero. Remove existing files or choose new paths before retrying.

For a custom design, retrieve the public index, morphology map and palettes listed above, select verified IDs, and save a design specification (see the example below). Run the same command with the desired output extension. The first command generates an actual transparent PNG repeat tile. The second generates a 4K SVG surface. You can also replay an exact receipt or Remix URL.

```sh
python3 compose-online.py --spec design.json pattern.png --mode tile --transparent-background
python3 compose-online.py --spec design.json wallpaper.svg --size 4k
python3 compose-online.py --receipt receipt.json print.png --size a4
python3 compose-online.py --remix 'https://derandr.github.io/sekka-pattern-studio/#recipe=YOUR_VALID_ENCODED_RECEIPT' repeat.svg
python3 compose-online.py --preset winter-lace-2027 motifs.png --sheet selected --no-labels --transparent-background
```

Use a real Remix URL, never the placeholder. The command writes the requested SVG or PNG and its `.receipt.json` sidecar, prints JSON with the verified receipt and `remix_url`, output path, size and `artwork_verified: true`. Motif sheets use `.sheet.json` and contain the selected or complete verified artwork references. PNGs preserve source attribution, recipe metadata, alpha if requested and 300 dpi for print sizes. Render with the browser if exact browser-specific raster appearance is needed. Use the actual file and the exact `remix_url` in your response. Inspect PNGs, or preview SVG files with a compatible renderer/browser, before describing their appearance.

`--mode tile` is the default. A tile expands to the natural seamless repeat period of the selected layout and motifs, independently of the recipe's canvas width/height. Use `--mode surface` for the recipe's finite canvas or `--size 4k`, `--size a4`, and other size presets to set the surface dimensions. A Remix receipt stores the design and canvas dimensions. For an exact PNG replay, reapply the original export settings, including `--transparent-background` and `--size a4` if the original was a 300 dpi A4 print. The print density and transparency are separate from the editable recipe. For exact SVG replay, preserve the same export mode and settings.

## Custom design specification (online or local)

Save a specification such as this as `design.json`, then use `python3 compose-online.py --spec design.json pattern.png --mode tile` (or `python` on Windows). The pinned local CLI accepts the same file format. Choose actual motifs from the verified index and use their IDs.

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

The `--spec` command accepts 1–32 unique motif IDs with optional line style (default `historical`), a palette ID or explicit `colors` (`background` plus 1–8 hex `figures`), and optional `seed`, `canvas` and `pattern` overrides. It builds a complete current v1.2 recipe with real artwork digests and exact source attribution. Defaults are the ordinary grid, half-drop, balanced mix, and a 1200×900 canvas. The first motif in the ordered list is the hero for `hero_sparks`. Layouts: `square`, `halfdrop`, `diagonal`, `hex`. Templates: `grid`, `hero_sparks`, `flurry`, `ice_garden`, `kaleidoscope`. Mixing: `legacy`, `interleaved`, `balanced`. Numeric bounds follow the linked receipt schema. Earlier v1.0 and v1.1 receipts can also be replayed if their recorded collection release and artwork digests are compatible.

For shell-based visual selection, read `assets.thumb` (historical) or `variants.clean.thumb` (clean) from each candidate index entry, resolve its path relative to the index URL and check its byte count and SHA-256. Use the available image viewer or arrange the downloaded candidates in a contact sheet. Use an actual PNG preview to compare templates, sizes and density: the same scale value can produce different apparent motif sizes in Grid, Hero and Sparks, and Flurry.

## Compose online

1. Open [Pattern Studio](https://derandr.github.io/sekka-pattern-studio/apps/pattern-studio/) and wait for the verified collection to load. Start from a preset, browse motifs and compose manually, or use **AI Art Director → Create from library → Generate from library**. For an existing design use **Refine current**. The built-in library workflow works immediately; enable a local AI model only when the user requests it or approves the download.
2. Select the requested motifs and line style, template, repeat layout, palette, scale, spacing and controlled randomness. Inspect the preview and ensure the result follows the brief. If using the Art Director, apply the chosen result before exporting.
3. Open **Download & share** (the **Export** tab on a phone). Download the seamless repeat tile or full pattern surface as SVG or PNG. Select **Output size** for wallpapers or print, or **Snow crystal motif sheet** for unique artwork. Enable **Transparent background** when requested. Save **Recipe JSON** and use **Share or remix → Copy current remix link** to return the exact editable design.
4. If the browser tool exposes downloaded files, return them with the Remix link. If it cannot retrieve the file but shell access is available, pass the exact Remix URL to the online launcher. With web navigation alone, return the tested editable link and identify any file still needing download. Never claim that an export was retrieved or visually checked unless it was.

For immediate access, link directly to an approved preset or motif. For example, [Winter Lace](https://derandr.github.io/sekka-pattern-studio/apps/pattern-studio/?preset=winter-lace-2027), [Midnight Aqua](https://derandr.github.io/sekka-pattern-studio/apps/pattern-studio/?preset=midnight-aqua-2027), or [one historical crystal](https://derandr.github.io/sekka-pattern-studio/apps/pattern-studio/?motif=sekka.page-110.row-2.column-1). A preset or motif URL is a starting point. Use a Remix link for the exact customized receipt.

### Build a custom online Remix link

The public index, palettes, morphology map, recipe schemas and source notices are directly accessible by HTTPS. Studio has no server-side generation endpoint. Its hosted JavaScript performs composition in the browser. Agents with an authorized browser JavaScript environment can import the same published modules and construct a validated custom receipt without a repository checkout. This example mixes two verified motifs:

```js
const base = new URL('https://derandr.github.io/sekka-pattern-studio/');
const app = new URL('apps/pattern-studio/', base);
const indexUrl = new URL('data/processed/revival_collection/local-bundle/studio-index.json', base);
const getJson = async url => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load ${url}`);
  return response.json();
};
const collection = await import(new URL('collection.mjs', app).href);
const creative = await import(new URL('creative.mjs', app).href);
const index = collection.validateIndex(await getJson(indexUrl), indexUrl);
const byId = new Map(index.motifs.map(motif => [motif.id, motif]));
const { palettes } = await getJson(new URL('public_assets/palettes.json', base));
const selected = [
  collection.artworkForStyle(byId.get('sekka.page-110.row-2.column-1'), 'historical'),
  collection.artworkForStyle(byId.get('sekka.page-218.row-2.column-1'), 'clean'),
];
const motifs = selected.map(motif => ({ motif_id: motif.id, artifact_sha256: motif.assets.svg.sha256 }));
const receipt = creative.createReceipt(motifs, palettes.edo_classic_indigo, collection.collectionAttribution(selected));
receipt.collection_release = index.version;
receipt.seed = 1712;
Object.assign(receipt.pattern, { layout: 'hex', template: 'flurry', scale: 1.2, placement_jitter: 0.3 });
const verified = collection.checkCollectionReceipt(receipt, byId, index.version, null, index.compatibleReleases);
const remix = new URL(app);
remix.hash = `recipe=${creative.encodeRemix(verified)}`;
console.log(remix.href);
```

Adapt the selection and design fields to the brief. `checkCollectionReceipt` validates the recipe against the live manifest. Open the resulting link in a new tab, or paste it into **Share or remix → Preview remix** in an existing Studio session, to verify the selected artwork bytes and preview the composition. Apply the preview, inspect the artwork and export in the browser. If you have HTTP access but cannot run the hosted modules, you can still return direct preset/motif links or encode an already validated receipt using UTF-8 JSON and unpadded base64url in `#recipe=`. Keep the link within the Studio's 24,000-character import limit. Avoid fabricating motif IDs, attribution or a customized link that has not been validated.

## Compose locally with a pinned checkout

Use the shared browser composer and collection validation from a pinned public repository checkout when fully offline or pinned local generation is appropriate. Obtain the checkout in a suitable working folder only if needed, record its full commit SHA and perform the requested composition directly. Node.js 20+ and Python 3 (standard library only) are needed for the CLI. No npm dependency is required. Use the custom design spec or receipt format shown above.

```sh
git clone https://github.com/DerAndr/sekka-pattern-studio.git
cd sekka-pattern-studio
git rev-parse HEAD
node public_assets/agent/compose.mjs --list-presets
```

Record the full commit SHA shown by Git and use that pinned revision for repeatable generation. The checkout includes the collection, the pattern composer and all required modules. Set `PYTHON` to the Python 3 executable if it is unavailable as `python3` (Unix) or `python` (Windows).

Save a design spec as `design.json` and run:

```sh
node public_assets/agent/compose.mjs --spec design.json pattern.svg --mode tile
```

Alternatively apply an existing preset, or replay a complete validated receipt:

```sh
node public_assets/agent/compose.mjs --preset hero-and-sparks pattern.svg --mode tile
node public_assets/agent/compose.mjs public_assets/agent/example-receipt.json surface.svg --mode surface
```

The command returns JSON containing a validated `receipt`, `remix_url`, export mode, dimensions, and placement count. It verifies every selected SVG's exact bytes and SHA-256 digest before parsing or rendering it. When an SVG output path is supplied, the neighboring `*.svg.receipt.json` file preserves the complete recipe and attribution. Without an output path it validates and composes in memory, then returns the recipe and shareable link. This is useful for sending an editable design without writing artwork files.

## Interpret a design brief

- Read the verified collection and its morphology map. The eight families are branching, floral, star, geometric, rings, ornamental, outline, and spokes; they can overlap. Japanese labels, romanizations and English descriptions are supplied for browsing. Historical names such as Sekka moyō (雪華模様) refer to pattern traditions; the page/row/column ID remains the exact identity of each drawing.
- For mixed families, allocate distinct motif IDs to each requested group. Prefer easily distinguishable representatives, enforce counts and explicit exclusions, and inspect the actual thumbnails. Do not equate every ring-shaped drawing with historical yukiwa.
- Select an appropriate template: Classic repeat for orderly textiles, Hero and Sparks for a primary motif plus small accents, Flurry for free scattering, Ice Garden for botanical clusters, and Kaleidoscope Pairing for paired geometric forms. The first motif in Hero and Sparks is the large motif.
- Use balanced or interleaved mixing to break repeating bands. Keep placement, rotation and size variation low for formal patterns and increase them gradually for organic ones. Respect the user's explicit color and scale choices, avoid unintended tiny motifs, and warn when requested thin ink has low contrast. Preview a surface and a repeat tile, then offer a few meaningfully different compositions.
- Discover curated presets in Studio's Presets panel, the hosted [preset definitions](https://derandr.github.io/sekka-pattern-studio/apps/pattern-studio/presets.mjs), or the CLI's `--list-presets`, including `winter-lace-2027` and `midnight-aqua-2027`. A named preset is a starting point for the user's design spec, which can select its own motifs, colors, layout, template, spacing and seed.

## Browser art direction

The Studio has an AI Art Director with English examples. `Generate from library` works immediately without a model; it assembles candidate patterns using verified motifs. The optional [Sekka Planner 135M](https://huggingface.co/AndrHolz/sekka-planner-135m-onnx) creates a composition plan locally after the user deliberately selects **Enable AI · 179 MB**. The first download and inference have visible progress and elapsed time. The button then reads **Generate with AI**. The smaller and larger SmolLM2 models in Model settings rank existing candidates; Sekka Planner is the specialist composition model. Use **Create from library** for new designs and **Refine current** to modify the current receipt. Results include selectable motif thumbnails and previews; Apply commits the chosen design. External agents can compose directly through the online or local CLI without any model download. Keep the user's prompt, chosen source artwork and explicit constraints intact.

For color refinements, use explicit roles such as “Change the background color to pink” or “The background should be pink. Motifs should be green.” A color-only refinement preserves the other recipe fields and offers the exact edit. Named or hexadecimal motif and background colors are handled directly, and explicit color requests take priority over the local planner's palette suggestions. When existing ink has low contrast on a newly requested ground, the preview shows a warning so the user can decide whether to recolor it.

## Snowfall

Open [Snowfall](https://derandr.github.io/sekka-pattern-studio/apps/snowfall/) for an ambient scene using the same verified crystals. Settings include eight scene presets (including Kyoto snow, Hokkaido dawn, Alpine night, Nordic winter morning and Vienna at dusk), custom background/glow colors, animated background, snow density, snowfall speed, wind, artwork style, local clock, optional rotating crystal spotlight, and four CC0 soundtracks or Shuffle all. Music starts only after Play music. The settings are remembered in the browser; the clock and background motion can be switched off. Hide controls and Full screen provide an immersive view. Stir snow scatters flakes; phone shake is opt-in and depends on sensors and browser permission. The [soundtrack credit list](https://derandr.github.io/sekka-pattern-studio/public_assets/audio/NOTICE.md) records the music sources.

In [Crystal Spotlight](https://derandr.github.io/sekka-pattern-studio/apps/snowfall/spotlight/), **About** and **Repeat** show or hide their own panels. **Hide panels** leaves the crystal and snow in view, with the timer still accessible. Use **Repeat → Open in Studio** for the editable repeat. **Crystal timer** offers Off, 20 seconds, 40 seconds, 1 minute or 2 minutes. With **Symmetric vector** selected, the timer and Previous/Next visit the full set of reviewed symmetric editions. Spotlight remembers panel and timer choices and pauses automatic changes while the tab is hidden or system reduced motion is enabled.

## Share the pattern

Give the user the browser's **Copy current remix link**, the generated online link, or the CLI's `remix_url`. Studio validates the receipt, renders a preview and lets the user apply it and export the same design. The browser's Download & share panel offers SVG and PNG for both repeat tiles and full surfaces. PNGs preserve the recipe and source credits in their metadata and use the selected canvas size for surface exports. A Remix URL embeds UTF-8 JSON encoded as unpadded base64url in the `#recipe=` fragment. Use the browser, the CLI or hosted `encodeRemix` from `apps/pattern-studio/creative.mjs` to build it and keep the exact verified receipt alongside the export. For continuous CLI repeat downloads use `--mode tile`; for a finite canvas use `--mode surface`.

For overlays and design software, enable **Transparent background** in Download & share before downloading an SVG or PNG. This applies to both tile and surface downloads and preserves all motif colors, sizes and placements. The SVG CLI supports the same export option:

```sh
node public_assets/agent/compose.mjs --preset midnight-aqua-2027 overlay.svg --mode tile --transparent-background
```

Use the same flag with `--spec` or a saved receipt. Transparency is an export setting. The receipt and Remix link retain the editable background color, and transparent PNG metadata records the export setting. For a transparent PNG, use `compose-online.py` with a `.png` output filename and `--transparent-background`, or enable the option before exporting in the browser.

For wallpapers or print, choose **Output size** in Full pattern surface. Desktop sizes include Full HD, QHD, 4K, ultrawide and 16:10; mobile/social sizes include portrait and square. Print presets include A5, A4 portrait/landscape, A3, US Letter and 4 × 6 in. PNG print exports contain 300 dpi density metadata; print SVGs have physical dimensions. The repeat tile keeps its original period. CLI examples:

```sh
node public_assets/agent/compose.mjs --preset winter-lace-2027 wallpaper.svg --size 4k
node public_assets/agent/compose.mjs --preset midnight-aqua-2027 print.svg --size a4 --transparent-background
node public_assets/agent/compose.mjs --preset winter-lace-2027 motifs.svg --sheet selected --no-labels --transparent-background
node public_assets/agent/compose.mjs --preset winter-lace-2027 library.svg --sheet collection
```

**Snow crystal motif sheet** exports one copy of each unique motif in the current selection or the full verified collection, with optional motif IDs, current ink color and background. Sheet SVG/PNG downloads carry the exact artwork references and source credits in metadata; CLI sheets also write a `.sheet.json` sidecar. Whole-collection sheets use the clean line style when the current pattern is clean and historical ink otherwise. The selected sheet preserves each exact artwork digest. For PNG sheet export use `compose-online.py` or the browser.

## Guardrails

- Preserve the original motif identity, its verified artwork SHA-256 and exact `collection_release`.
- Build source attribution from the selected motif records through `collectionAttribution` in `apps/pattern-studio/collection.mjs`, including the clean-variant attribution where selected. Do not manufacture IDs, digests, source URLs, credits or permissions.
- Use the shared composer (`packages/pattern-composer/index.js`) and its existing bounds. If generation rejects a receipt or the arrangement is too complex, reduce motif count or density/scale within supported limits and validate again before offering it.
- Keep the receipt and generated SVG attribution metadata intact. Follow the [institution-specific source-use conditions](https://derandr.github.io/sekka-pattern-studio/NOTICE.md) for reuse.
- Respect the user's artistic brief: provide a small, meaningful set of alternatives with editable links, seed replay, and privacy-preserving local generation. Do not submit forms or publish outputs on the user's behalf without explicit instructions.
