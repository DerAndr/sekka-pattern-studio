# Sekka Pattern Studio

Compose seamless snow-crystal patterns using historical ink or smooth vector
artwork, then export a repeat tile or full surface as SVG or PNG with an optional transparent background. Choose a wallpaper or 300 dpi print size, download a sheet of unique motifs, or save a reproducible pattern recipe.

[Open Pattern Studio](https://derandr.github.io/sekka-pattern-studio/) · [Snowfall](https://derandr.github.io/sekka-pattern-studio/apps/snowfall/) · [History and tribute](https://derandr.github.io/sekka-pattern-studio/apps/history/) · [Restoration case study](https://derandr.github.io/sekka-pattern-studio/apps/case-study/) · [Use with your agent](https://derandr.github.io/sekka-pattern-studio/apps/agents/)

The browser composes patterns from 230 verified historical motifs using static artwork and JavaScript. An optional [Sekka Planner 135M model](https://huggingface.co/AndrHolz/sekka-planner-135m-onnx) runs inference on the user's device after a deliberate download. Snowfall offers an animated desktop or mobile background with color presets, adjustable snowfall speed, music and an optional clock.

Try the two 2027 Aqua Splash-inspired presets and customize them in Pattern Studio. [Winter Lace](https://derandr.github.io/sekka-pattern-studio/apps/pattern-studio/?preset=winter-lace-2027) · [Midnight Aqua](https://derandr.github.io/sekka-pattern-studio/apps/pattern-studio/?preset=midnight-aqua-2027).

The [collection index](data/processed/revival_collection/local-bundle/studio-index.json) records individual motif credits and checksums. See [source notices](NOTICE.md) for institution-specific reuse terms.

## Install the agent skill

The [Use with your agent guide](https://derandr.github.io/sekka-pattern-studio/apps/agents/) includes launcher setup, transparent PNG, batch print and exact replay workflows.

Give your own agent the ability to compose patterns from the verified collection, export SVG/PNG artwork and return editable Remix links. A web-capable agent can use [the live Studio](https://derandr.github.io/sekka-pattern-studio/apps/pattern-studio/) and [online skill instructions](https://derandr.github.io/sekka-pattern-studio/public_assets/agent/SKILL.md) directly. You can also [read the skill](skills/sekka-pattern-studio/SKILL.md) before installation.

### Codex

Run this in the project where you use Codex. Use a current [GitHub CLI](https://cli.github.com/) with the skill command.

```sh
gh skill install DerAndr/sekka-pattern-studio sekka-pattern-studio --agent codex --scope project
```

### Claude Code

```sh
gh skill install DerAndr/sekka-pattern-studio sekka-pattern-studio --agent claude-code --scope project
```

### Other coding agents

Choose the command for your agent.

```sh
gh skill install DerAndr/sekka-pattern-studio sekka-pattern-studio --agent cursor --scope project
gh skill install DerAndr/sekka-pattern-studio sekka-pattern-studio --agent gemini-cli --scope project
gh skill install DerAndr/sekka-pattern-studio sekka-pattern-studio --agent github-copilot --scope project
```

To make the skill available in every project, use `--scope user` in place of `--scope project`. Preview the instructions in the terminal if desired.

```sh
gh skill preview DerAndr/sekka-pattern-studio sekka-pattern-studio
```

### Install with npm / npx

If you use Node.js and npm, the open-source Skills CLI also supports a single-command installation. This example targets Codex in the current project. Replace `codex` with `claude-code` or another supported agent to target a different client.

```sh
npx --yes skills add https://github.com/DerAndr/sekka-pattern-studio/tree/main/skills/sekka-pattern-studio --agent codex --copy --yes
```

### Direct install for Codex without GitHub CLI

Copy the block for your shell from your project directory. It installs the same skill into the project-scoped Agent Skills directory.

**macOS / Linux / Git Bash**

```sh
mkdir -p .agents/skills/sekka-pattern-studio &&
curl -fsSL https://raw.githubusercontent.com/DerAndr/sekka-pattern-studio/main/skills/sekka-pattern-studio/SKILL.md -o .agents/skills/sekka-pattern-studio/SKILL.md
```

**Windows PowerShell**

```powershell
$skillDir = Join-Path (Get-Location) '.agents/skills/sekka-pattern-studio'
New-Item -ItemType Directory -Force -Path $skillDir | Out-Null
Invoke-WebRequest 'https://raw.githubusercontent.com/DerAndr/sekka-pattern-studio/main/skills/sekka-pattern-studio/SKILL.md' -OutFile (Join-Path $skillDir 'SKILL.md')
```

### Ask your agent to make a pattern

Open a new agent session in the project and paste a brief like this.

> Use the sekka-pattern-studio skill. Make a seamless navy and ivory pattern with three fern-like snow crystals and two circular medallions. Export the SVG tile and return an editable Remix link.

The skill guides the agent through several workflows. With browser tools, it can open the live Studio, compose and preview patterns, export SVG/PNG, and return an exact Remix link. Agents with web access can run the [online export command](public_assets/agent/README.md#quick-start-online-without-a-browser) for verified SVG or PNG files using Python 3 and Node.js 20+. It downloads only the composer and requested artwork. For offline or batch SVG generation, the agent can use a pinned repository checkout. No API key or local model download is required for ordinary external-agent composition.

[Read the installed skill](skills/sekka-pattern-studio/SKILL.md) · [Download as Markdown](public_assets/agent/SKILL.md) · [Agent guide and CLI examples](public_assets/agent/README.md).

Pattern toolkit and processed motif assets by Andrey Holz.
