# External AI agents

[Download the agent skill](https://derandr.github.io/sekka-pattern-studio/public_assets/agent/SKILL.md) · [Example pattern receipt](https://derandr.github.io/sekka-pattern-studio/public_assets/agent/example-receipt.json) · [Open Pattern Studio](https://derandr.github.io/sekka-pattern-studio/)

Give `SKILL.md` to an external AI agent that supports Markdown skills. The skill shows how to select verified motif IDs, apply a preset or design an editable recipe, generate SVG output locally, and return a Remix link for the same design in the browser.

## Quick start

```sh
git clone https://github.com/DerAndr/sekka-pattern-studio.git
cd sekka-pattern-studio
git rev-parse HEAD
node public_assets/agent/compose.mjs --list-presets
node public_assets/agent/compose.mjs --preset hero-and-sparks pattern.svg
```

Record the revision from Git for reproducibility. Use Node.js 20+ and Python 3. No package installation is needed. The command above writes a seamless tile, `pattern.svg.receipt.json` with complete provenance, and prints an editable Remix URL. Add `--mode surface` for a finite canvas. Supply `--spec design.json` to select motifs and composition, or pass an existing receipt's JSON path to replay it.

Read [SKILL.md](./SKILL.md) for the design spec format, pattern controls, public data URLs and source-attribution requirements. The composer uses the same validated recipes as the browser and verifies selected artwork SHA-256 digests. See [source notices](https://derandr.github.io/sekka-pattern-studio/NOTICE.md) for reuse conditions.
