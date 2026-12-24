# External AI agents

[Use with your agent](https://derandr.github.io/sekka-pattern-studio/apps/agents/) provides copyable launcher setup, transparent PNG, batch export and exact replay workflows.

[Download the agent skill](https://derandr.github.io/sekka-pattern-studio/public_assets/agent/SKILL.md) · [Example pattern receipt](https://derandr.github.io/sekka-pattern-studio/public_assets/agent/example-receipt.json) · [Open Pattern Studio](https://derandr.github.io/sekka-pattern-studio/)

Give `SKILL.md` to an external AI agent that supports Markdown skills, or share its public URL with a web-capable agent. The skill shows how to select verified motif IDs and mixed families, use Japanese shape labels, create or refine a composition online or locally, export attributed artwork, and return an editable Remix link. It also explains the optional AI Art Director and Snowfall scene controls.

## Install in your agent

From your working project, use GitHub CLI to install the skill automatically.

```sh
gh skill install DerAndr/sekka-pattern-studio sekka-pattern-studio --agent codex --scope project
```

Alternatively, if you have Node.js and npm:

```sh
npx --yes skills add https://github.com/DerAndr/sekka-pattern-studio/tree/main/skills/sekka-pattern-studio --agent codex --copy --yes
```

For Claude Code, use `--agent claude-code`. For all projects use `--scope user`. [More agents and direct PowerShell/Bash installation](https://github.com/DerAndr/sekka-pattern-studio#install-the-agent-skill) · [Preview the exact instructions](https://github.com/DerAndr/sekka-pattern-studio/blob/main/skills/sekka-pattern-studio/SKILL.md).

Start a new session and ask the agent to use the Sekka Pattern Studio skill to make a pattern, export a tile and return a Remix link.

In Studio, open **AI Art Director → External AI agents · copy online prompts** to copy a self-contained prompt for a transparent repeat tile or a custom 4K wallpaper and A4 print. Each prompt points the agent to the public skill and includes example online export commands.

## Quick start online

An agent with browser tools can open [Pattern Studio](https://derandr.github.io/sekka-pattern-studio/apps/pattern-studio/), compose manually or with **Generate from library**, apply the chosen result, then use **Download & share** to export SVG/PNG and copy the exact Remix link. No repository checkout, local model or account is required.

Agents with web access can read the [verified collection index](https://derandr.github.io/sekka-pattern-studio/data/processed/revival_collection/local-bundle/studio-index.json), [palettes](https://derandr.github.io/sekka-pattern-studio/public_assets/palettes.json) and [preset definitions](https://derandr.github.io/sekka-pattern-studio/apps/pattern-studio/presets.mjs). Use direct preset links to start browsing or the hosted JavaScript receipt builder in [SKILL.md](./SKILL.md) to create a validated custom Remix link. Open that link for preview and file downloads. The live site is static; rendering takes place in the browser.

> Use the Sekka Pattern Studio skill online. Create a seamless indigo pattern with three fern-like snow crystals and two floral motifs. Apply the best preview, export a transparent PNG tile if the browser supports downloads, and return its exact editable Remix link.

## Quick start online without a browser

Use the hosted launcher from any working folder with Python 3.10+ and Node.js 20+. It downloads the verified shared composer and only the artwork needed for the request. PNG output uses the pinned [resvg WASM renderer](https://github.com/thx/resvg-js) from the npm registry (MPL-2.0); motif-sheet PNG labels additionally use [Atkinson Hyperlegible](https://github.com/google/fonts/tree/1b22086d13bdbbf5ec63d01a39a49246e4ac355f/ofl/atkinsonhyperlegible) (OFL). Both are fetched only when needed. No package installation or repository clone is required.

```sh
curl -fsSL https://derandr.github.io/sekka-pattern-studio/public_assets/agent/compose-online.py -o compose-online.py
python3 compose-online.py --preset winter-lace-2027 overlay.png --transparent-background
python3 compose-online.py --preset midnight-aqua-2027 wallpaper.svg --size 4k
```

PowerShell:

```powershell
Invoke-WebRequest 'https://derandr.github.io/sekka-pattern-studio/public_assets/agent/compose-online.py' -OutFile 'compose-online.py'
python compose-online.py --preset winter-lace-2027 overlay.png --transparent-background
```

On Windows, set `$env:PYTHONUTF8='1'` for helpers that print Unicode. Avoid naming helpers `select.py`, which shadows a Python standard-library module. The [skill](./SKILL.md) includes a PowerShell example that captures the exact Remix URL and replays the export with the same options.

Choose `.svg` or `.png` as the output suffix. The launcher accepts `--list-presets`, `--spec design.json`, `--receipt receipt.json`, a quoted `--remix` URL, `--mode tile|surface`, `--size`, `--sheet selected|collection`, `--no-labels` and `--transparent-background`. It writes the output and provenance sidecar and returns a Remix link for pattern exports. PNG output uses the same dimensions, transparency, recipe metadata and print density as Studio's browser exporter. Tile mode uses the natural repeat period; surface mode uses the canvas or selected size preset. When replaying a Remix link to reproduce a print PNG exactly, pass the same `--size` and transparency options again. The [skill](./SKILL.md) contains a complete custom design example and selection workflow.

## Quick start locally

```sh
git clone https://github.com/DerAndr/sekka-pattern-studio.git
cd sekka-pattern-studio
git rev-parse HEAD
node public_assets/agent/compose.mjs --list-presets
node public_assets/agent/compose.mjs --preset hero-and-sparks pattern.svg
```

Record the revision from Git for reproducibility. Use Node.js 20+ and Python 3. No package installation is needed. The command above writes a seamless tile, `pattern.svg.receipt.json` with complete provenance, and prints an editable Remix URL. Add `--mode surface` for a finite canvas. Supply `--spec design.json` to select motifs and composition, or pass an existing receipt's JSON path to replay it.

Add `--transparent-background` to export SVG artwork with alpha-transparent negative space. In Pattern Studio, enable **Transparent background** in Download & share to export a transparent SVG or PNG for either mode. The editable receipt retains the original palette.

Choose `--size 4k` for a 3840 × 2160 surface or `--size a4` for a physical-size print SVG. Use `--sheet selected` or `--sheet collection` to export a unique-motif SVG sheet with a provenance sidecar. Add `--no-labels` for an artwork-only sheet. The browser also offers wallpaper and 300 dpi print PNGs and motif sheets in PNG.

Read [SKILL.md](./SKILL.md) for the design spec format, pattern controls, public data URLs and source-attribution requirements. The composer uses the same validated recipes as the browser and verifies selected artwork SHA-256 digests. See [source notices](https://derandr.github.io/sekka-pattern-studio/NOTICE.md) for reuse conditions.

## Explore and compose

- Open the 2027 Aqua Splash-inspired [Winter Lace](https://derandr.github.io/sekka-pattern-studio/apps/pattern-studio/?preset=winter-lace-2027) and [Midnight Aqua](https://derandr.github.io/sekka-pattern-studio/apps/pattern-studio/?preset=midnight-aqua-2027) patterns in the browser or use their preset IDs with `--preset`.
- [Browse the 230 verified motifs and English/Japanese shape labels](https://derandr.github.io/sekka-pattern-studio/apps/pattern-studio/)
- [Historical Japanese snow-pattern vocabulary](https://derandr.github.io/sekka-pattern-studio/apps/history/#snow-vocabulary)
- [Sekka Planner 135M](https://huggingface.co/AndrHolz/sekka-planner-135m-onnx), an optional on-device AI composition model
- [Snowfall](https://derandr.github.io/sekka-pattern-studio/apps/snowfall/), customizable animated winter scenes and music

The skill includes examples of exact mixed-family counts, template choice, controlled variation and visual quality checks. Use the shared composer for reproducible artwork and the browser controls for live scene settings.
