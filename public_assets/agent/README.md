# External AI agents

[Download the agent skill](https://derandr.github.io/sekka-pattern-studio/public_assets/agent/SKILL.md) · [Example pattern receipt](https://derandr.github.io/sekka-pattern-studio/public_assets/agent/example-receipt.json) · [Open Pattern Studio](https://derandr.github.io/sekka-pattern-studio/)

Give `SKILL.md` to an external AI agent that supports Markdown skills. The skill shows how to select verified motif IDs and mixed families, use Japanese shape labels, create or refine a composition, generate attributed SVG output locally, and return a Remix link for the same design in the browser. It also explains the optional AI Art Director and the Snowfall scene controls.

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

## Quick start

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
