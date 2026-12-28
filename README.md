<a id="english"></a>

**English** · [Türkçe](#turkce)

# Mindscape

<p align="center">
  <img src="assets/logo.svg" width="112" height="112" alt="Mindscape logo">
</p>

**Explore your Obsidian vault as a cinematic 3D mindscape, with graph-style controls and live AI agent pulses.**

> Based on [Galaxy View](https://github.com/Longwind1984/galaxy-view) by Rick (Longwind1984), MIT. Mindscape is a fork with new controls, presets and agent integration. See [what changed](#what-changed-from-galaxy-view).

Your notes become glowing nodes, your links become filaments, and the camera behaves the way you know from the core Graph view: drag to pan, scroll to zoom toward the cursor. Pick a layout (a brain with folders as lobes, a spiral galaxy, a clean light page). With the optional [Agent Pulse](https://github.com/yigityildiz0/obsidian-agent-pulse) plugin you can also watch AI agents read and write notes as light travelling along your links.

```mermaid
flowchart LR
    V["Your vault<br/>notes, links, canvases"] --> M["Mindscape<br/>force layout + 3D render"]
    A["AI agents<br/>Claude Code, Codex, Gemini"] --> P["Agent Pulse<br/>optional plugin"]
    P -- "agent-pulse:event" --> M
    M --> S["Interactive 3D view<br/>inside Obsidian"]
```

[![Install](https://img.shields.io/badge/Install-BRAT%20or%20manual-7c3aed)](#install)
[![For AI agents](https://img.shields.io/badge/For%20AI%20agents-copy--paste%20prompt-0ea5e9)](#for-ai-agents)
[![Features](https://img.shields.io/badge/Features-what%20it%20does-46d4dc)](#features)
[![Türkçe](https://img.shields.io/badge/T%C3%BCrk%C3%A7e-oku-e11d48)](#turkce)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![Obsidian 1.8.7+](https://img.shields.io/badge/Obsidian-1.8.7%2B-7c3aed?logo=obsidian&logoColor=white)

<p align="center">
  <img src="docs/assets/hero.png" alt="Mindscape in Obsidian: a 3D graph of a vault with live agent pulses, the caption strip and the Pulse monitor" width="100%" />
</p>

<p align="center">
  <img src="docs/assets/demo.gif" alt="Short demo: agent pulses travelling along links in the Mindscape view" width="76%" /><br/>
  <sub><a href="docs/assets/demo.mp4">Full-quality video (MP4)</a></sub>
</p>

<p align="center">
  <img src="docs/assets/view.png" alt="Mindscape with a selected note: labels point at the looks, the folder filter, the light running along the links, the note card and the navigation buttons" width="100%" /><br/>
  <sub>Select a note and its neighborhood lights up. All note names in the pictures are invented.</sub>
</p>

> **New in 1.7.0:** an own **opening animation, camera sequence and signal effect for every look**, nine new looks (**Circuit, Islands, Vortex, Bridges, Mandala, Crystal, Helix, Tree of life, Jellyfish**), five rebuilt ones, an optional opening sound, real previews on hover, quick settings at the top of the panel, and topics that find their place on their own while your vault grows. [All changes](CHANGELOG.md)

## What it does

| | |
|---|---|
| **See the whole vault in 3D** | Notes are nodes, links are curved filaments, folders get colors. Works with Markdown notes and `.canvas` boards. |
| **Move like in the core graph** | Left-drag pans, scroll zooms toward the cursor, right-drag orbits. A nav cluster (zoom, reset, help) sits in the corner. An orbit-first scheme is one setting away. |
| **Four global themes** | *Soft dark* (bluish-slate glass), *OLED pure black* (`#000000`), *Light* (white), and *Tinted light* — with 5 tint swatches and a custom color picker for *Soft dark* and *Tinted light*. Applies across panel, cards, labels and every look. |
| **Twenty-one looks** | From a calm *Minimal* to compositions such as *Core*, *Nerve* and *Bridges*, colored by your topics. Hover to see it, click to open it; save, export and import your own. |
| **Watch agents work** | With Agent Pulse enabled, every file an agent reads or writes lights up. One color per agent, comets along links, rings, halos, heat. |
| **Fly through it** | Click a node to fly there, search to jump, take the auto-tour (Wander), pick two notes for the shortest path, or let one of 14 camera movements run (`0.1×–4.0×`). |
| **Cache visibility & cleanup** | See the exact position cache size (`B`/`KB`/`MB`/`GB`) and note count in both the panel (*Advanced*) and settings, with two-click clear. |
| **Local and private** | No network requests, no telemetry. Details in [Privacy and security](#privacy-and-security). |

<p align="center">
  <img src="docs/assets/presets.png" alt="All twenty-one looks side by side, each labelled, from Minimal and Core to Helix, Tree of life and Jellyfish" width="100%" />
</p>

<table>
  <tr>
    <td align="center"><img src="docs/assets/cortex.png" alt="Cortex preset: two brain hemispheres, folders as lobes" width="100%" /><br/><sub>Cortex: folders become lobes</sub></td>
    <td align="center"><img src="docs/assets/minimal.png" alt="Minimal preset: no bloom, no stars" width="100%" /><br/><sub>Minimal: calm, no bloom</sub></td>
  </tr>
</table>

## Install

Mindscape is not in the Obsidian Community plugin directory yet. The listing is pending approval from the original author of Galaxy View, so install it with BRAT or by hand. Both take about two minutes. It needs Obsidian 1.8.7 or newer and works on desktop and mobile.

<details>
<summary><b>Option 1: BRAT (recommended, updates itself)</b></summary>

1. In Obsidian open **Settings, Community plugins** and turn off **Restricted mode** if it is on.
2. Click **Browse**, search for **BRAT** (Obsidian42 BRAT), install and enable it.
3. Open the Command palette and run **BRAT: Add a beta plugin for testing**.
4. Paste this repository address and confirm:
   ```
   yigityildiz0/obsidian-mindscape
   ```
5. Back in **Settings, Community plugins**, switch **Mindscape** on.
6. Click the brain icon in the left ribbon, or run **Open Mindscape** from the Command palette.

BRAT also works on iOS and Android, so this is the easiest route on mobile.
</details>

<details>
<summary><b>Option 2: Manual install on Windows</b></summary>

1. Open the [latest release](https://github.com/yigityildiz0/obsidian-mindscape/releases/latest) and download `main.js`, `manifest.json` and `styles.css`.
2. Open your vault folder in File Explorer. Turn on **View, Show, Hidden items** so `.obsidian` is visible.
3. Create the folder `.obsidian\plugins\mindscape` (the name must be exactly `mindscape`).
4. Put the three files in it.
5. In Obsidian open **Settings, Community plugins**, turn off Restricted mode, click the reload icon and switch **Mindscape** on.
</details>

<details>
<summary><b>Option 3: Manual install on macOS</b></summary>

1. Download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/yigityildiz0/obsidian-mindscape/releases/latest).
2. In Finder open your vault folder and press `Cmd` + `Shift` + `.` to show hidden folders.
3. Create `.obsidian/plugins/mindscape` (exactly this name) and put the three files in it.
4. In Obsidian: **Settings, Community plugins**, turn off Restricted mode, click the reload icon, switch **Mindscape** on.
</details>

<details>
<summary><b>Option 4: Manual install on Linux</b></summary>

```bash
cd /path/to/your/vault
mkdir -p .obsidian/plugins/mindscape
cd .obsidian/plugins/mindscape
for f in main.js manifest.json styles.css; do
  curl -fsSLO "https://github.com/yigityildiz0/obsidian-mindscape/releases/latest/download/$f"
done
```

Then in Obsidian: **Settings, Community plugins**, turn off Restricted mode, click the reload icon, switch **Mindscape** on.
</details>

<details>
<summary><b>Option 5: Phone or tablet (iOS, Android)</b></summary>

Use BRAT (Option 1); it runs on mobile and needs no file access. If your vault syncs through Obsidian Sync, a plugin installed on your computer can reach the phone too when community plugin syncing is enabled in the Sync settings. On mobile Mindscape switches to a lighter tier automatically and shows the 1,500 most-linked notes.
</details>

<details>
<summary><b>Coming from Galaxy View?</b></summary>

Both plugins can stay installed; Mindscape uses its own id and folder. On first start it offers to copy your Galaxy View settings (a button in the notice, or later under **Settings, Mindscape, Galaxy View**). Your old settings file is never modified.
</details>

### For AI agents

Let your coding agent do the install. Paste this into Claude Code, Codex CLI, Gemini CLI, Antigravity or any agent that can run shell commands and edit files. Replace the vault path first.

````text
Install the Obsidian plugin "Mindscape" into my vault at: <ABSOLUTE PATH TO MY VAULT>

1. Download main.js, manifest.json and styles.css from
   https://github.com/yigityildiz0/obsidian-mindscape/releases/latest
   (for example: gh release download --repo yigityildiz0/obsidian-mindscape
   --pattern main.js --pattern manifest.json --pattern styles.css --dir <target>).
2. Put the three files in <vault>/.obsidian/plugins/mindscape/ (create the folder;
   the name must be exactly "mindscape"). Check that manifest.json has "id": "mindscape".
3. Open <vault>/.obsidian/community-plugins.json. If it does not exist, create it as
   ["mindscape"]. If it exists, add "mindscape" to the array and keep every other entry.
4. Do not touch any other file in the vault.
5. Tell me to reload Obsidian (Settings, Community plugins, reload icon) and, if
   Restricted mode is on, to turn it off. Then I open it with the brain icon in the ribbon.
````

Optionally ask the agent to install [Agent Pulse](https://github.com/yigityildiz0/obsidian-agent-pulse) the same way (folder `agent-pulse`) so agent activity shows up as pulses. Agent Pulse is desktop only.

To check that a release file was built from this repository, run `gh attestation verify main.js --repo yigityildiz0/obsidian-mindscape`.

## Features

### What changed from Galaxy View

| Area | Galaxy View | Mindscape |
|---|---|---|
| Camera | Left-drag orbits | Graph-style controls by default: left-drag pans, right-drag or Alt/Shift + left-drag orbits. The orbit-first scheme stays as a setting |
| Zoom | Scroll zoom | Zoom toward the cursor; nav cluster with zoom in, zoom out, reset view and a help card |
| Looks | 8 | 21, each with its own places, opening, camera sequence and tempo. Save, export and import your own |
| Color groups | Terms and `-` negation | Plus `OR`, parentheses and `-( ... )` groups |
| Languages | 6 | 12, including Turkish |
| Agents | none | Native Agent Pulse rendering (see below) |
| Other plugins | none | Public API: `projectNode`, `nodePosition`, `on('select' / 'hover')` |
| Migration | | One-time import of Galaxy View settings |

Everything else (aggregated GPU rendering, Web Worker layout, Tag Lens, Canvas support, filters, mobile tier, tour, cinematic camera) comes from Galaxy View.

### Themes

Pick one global theme in the side panel or under **Settings, Mindscape, Display**. It styles the side panel, node card, labels, navigation buttons, help popover, subtle scrollbars and every style preset consistently.

| Theme | Look | Tint selector |
|---|---|---|
| **Soft dark** (default) | Deep bluish-slate translucent glass over a soft dark canvas | 5 swatches + custom color picker |
| **OLED pure black** | True `#000000` canvas and ultra-dark panel for OLED displays | — |
| **Light** | Crisp white panel and page with dark ink text | — |
| **Tinted light** | Soft airy pastel tint across canvas and panel | 5 swatches + custom color picker |

On *Light* and *Tinted light*, glow and deep-space star/nebula layers pause automatically for crisp contrast (a short note appears inside those panel sections). Switching style presets keeps your chosen theme instead of overriding it.

### Auto-orbit rotation modes

Turn on motion with the play button at the top of the panel. When you stop moving the camera, the view starts to move on its own.

| Movement | Behavior |
|---|---|
| **Cinematic** (default) | A camera sequence made for the look that is open: along the time line, through the rings, over the islands |
| **Turn in place** | The picture turns around its own axis like a wheel |
| **Spiral, Drone flight, Crane, Dolly shot, Figure eight** | Classic camera moves that suit every look |
| **Pendulum, Breathing** | Small, calm movements |
| **Horizontal → / ←, Vertical ↕, Diagonal ⤢, Multi-axis** | Plain orbits, safe at the poles |

Adjust the speed from `0.1×` to `4.0×`; it is remembered per look. **Opening sound** adds a soft sound to the opening of each look (off by default). The **orbit center** is the graph center, the selected note or a specific note. Reduced motion pauses all of it.

### Presets

Hover over a look to see it, click to open it; every look has its own opening, camera sequence and signal effect.

| Look | Picture |
|---|---|
| **Minimal** | The default: main notes around the center, their side notes around them, no glow |
| **Core** | Broken rings turning around a bright core, one arc per topic |
| **Nerve** | Light runs from the center note and frays into threads |
| **Timeline** | Topics split off one horizontal body of light and split again |
| **Wave** | A sheet of dots under a slow swell |
| **Compass** | A cloud of points inside a dial that shows the share of each topic |
| **Circuit** (new) | Topics as chips on a board, joined by conducting paths |
| **Islands** (new) | Every topic an island in a dark sea |
| **Vortex** (new) | Notes on spiral arms, drawn towards the center |
| **Bridges** (new) | Notes on one line in order of time, links as arches above it |
| **Mandala** (new) | Notes on a rim, links woven through the middle |
| **Crystal** (new) | Every topic a crystal growing out of the core |
| **Helix** (new) | DNA: topics along the axis, notes are the pairs |
| **Tree of life** (new) | One fibre per topic, from the root through the trunk into its bough |
| **Jellyfish** (new) | Topics are its glowing arms |
| **Cortex** (rebuilt) | A folded brain, topics are regions of its surface |
| **Web** (rebuilt) | A spider's web with your notes as dew |
| **Planets** (was Galaxy) | Every topic a planet on its orbit, some with rings |
| **Supernova** (rebuilt) | The moment after the blast, every topic a plume |
| **Northern lights** (was Curtains) | One long curtain of light, topics follow each other along it |
| **Blossom** | Petals open around the center note |

**Topics** are found in any vault from its folders, tags or links. Each keeps its color and its place while the vault grows; a new topic takes a free place and a new color, and a renamed folder keeps both.

**Background** switches off everything behind the notes in any look. A look remembers what you changed in it; *Defaults of this look* and *Defaults of all looks* bring the original back. **+ Save this look** keeps the current settings under a name of your own; saved looks can be renamed, deleted, exported to a file and imported again.

### Agent pulses

Install and enable Agent Pulse. Mindscape detects it, tells it to leave this view to Mindscape, and draws the effects itself inside the same 3D scene: halos, expanding rings, comets that follow the curved links with a trail, dashed jump arcs, constellation lines, heat glow and synapse flashes. Each look has an effect of its own that follows its threads; you can also pick one effect for all looks. Style, duration and intensity come from the Agent Pulse settings. Pulses pause while the view is hidden. With the system setting *reduce motion* only a still halo is drawn.

Mindscape works fully without Agent Pulse; you just see no pulses.

<p align="center">
  <img src="docs/assets/controls.png" alt="The navigation cluster in the corner of the view and the help card listing the controls" width="62%" />
</p>

### Also in the view

- **Light along links**: small lights run from the linking note to the linked one while a note is selected. Off at Low quality and with reduced motion.
- **Focus card**: select a note to dim everything beyond its 1st or 2nd link neighbors and open a card with backlinks, outgoing links, a short excerpt and an *Open note* button.
- **Guided navigation**: *Wander* roams past notable and long-unseen notes, *Connect two* flies the shortest link path between two notes, search flies to any note.
- **Filter**: click a folder in the legend to hide it, hover for *only*, or use a name query (`file:`, `path:`, `-term`, quoted phrases).
- **Tags**: optional Tag Lens, tag colors and top-tag hubs (off by default, no cost while off).
- **Import 2D colors**: reuses the color groups of your core graph (`path:`, `file:`, `tag:`, `-`, `OR`, parentheses). Runs on first open and by button.
- **Quality tiers**: Auto, Low, Balanced, High, Ultra (plus Mobile-sim). Auto picks a tier for your graphics card, then trades resolution first and quality second to stay smooth; still scenes stop rendering.
- **Four global themes**: *Soft dark*, *OLED pure black*, *Light*, and *Tinted light*, with optional tint swatches and custom color picker.
- **Languages**: English, 中文, Deutsch, Italiano, Español, Português, Türkçe, Français, 日本語, 한국어, Русский, Polski. Auto follows Obsidian.

## Technical reference

### Controls

Keys act only while the canvas has focus, so they never fight Obsidian shortcuts. Choose the scheme in **Settings, Mindscape, Control scheme**.

| Action | Graph style (default) | Orbit first |
|---|---|---|
| Pan | Left-drag | Right-drag, or Shift / Ctrl / Cmd + left-drag |
| Orbit | Right-drag, or Alt / Shift + left-drag | Left-drag |
| Zoom | Scroll (toward the cursor), middle-drag | same |
| Touch | One finger pans; two fingers pinch-zoom and rotate | One finger orbits; two fingers pinch-zoom and pan |

Both schemes share these:

| Action | Input |
|---|---|
| Select a note and fly to it | Click a node |
| Open the note | Double-click the selected node |
| Pan / zoom with keys | Arrow keys / `+` `-` |
| Free flight | `W` `A` `S` `D`, `Q` `E` for vertical, hold `Shift` for 3x speed |
| Fly to selection / overview | `F` / `R` |
| Clear selection | `Esc` |
| Reset a slider | Double-click it |

Modifier keys are read live, so you can press `Shift` or `Alt` in the middle of a drag to switch between pan and orbit. On macOS, Ctrl + click counts as right-click.

### Commands

| Command | What it does |
|---|---|
| Open Mindscape | Opens the view (the brain icon in the ribbon does the same) |
| Search notes and fly there | Opens search; Enter flies to the note |
| Show the active note in Mindscape | Opens the view if needed and flies to the note you are editing |
| Start / stop tour | Auto-tour through the vault |
| Replay opening · Motion on or off · Next look · Brighter · Darker | Quick controls; give them hotkeys in Obsidian |

### Settings

Everyday tuning (bloom, physics, appearance, backdrop, cruise, tour, filter, tags, presets) lives in the floating panel inside the view. Lasting preferences are in **Settings, Mindscape**:

| Group | Setting | What it does |
|---|---|---|
| General | Language | Auto (follows Obsidian) or one of 12 |
| | Open notes in | New tab, split view or new window |
| | Follow the active note | The camera flies to the note you open elsewhere. Off by default |
| Display | Theme | *Soft dark*, *OLED pure black*, *Light*, or *Tinted light* |
| | Tint color | Shown for *Soft dark* and *Tinted light*; custom hue for panel and backdrop |
| | Starfield background | Toggle |
| | Note names | Off, main notes, or by zoom |
| | Label size | 80 to 160 % |
| Quality and motion | Idle cruise | Drift around the graph after a few seconds without input (off by default) |
| | Rotation axis | *Horizontal →*, *Horizontal ←*, *Vertical ↕*, *Diagonal ⤢*, *Multi-axis (auto)* |
| | Cruise speed | `0.1×` to `4.0×` multiplier |
| | Return delay | Seconds to wait after a click or drag before the view returns to its center and turns again (1 to 60, or never) |
| | Center halo | A thin turning ring around the pinned center note |
| | Orbit after clicking a note | Slowly circle a note after flying to it |
| | Motion | System, Reduced or Full. Reduced stops drifting, twinkling and idle cruise |
| | Light along links | The flow effect on the selected note |
| Quality & performance | Rendering quality | Auto, Low, Balanced, High, Ultra, Mobile-sim |
| Graph contents | Orphan notes, unresolved links, tags, suggested links | Toggles |
| Controls | Control scheme | *Graph style* (default) or *Orbit first* |
| Import and reset | Layout position cache | Shows size (`B`/`KB`/`MB`/`GB`) and note count; two-click *Clear cache* |
| | Import Galaxy View settings | Only shown when they exist |
| | Reset all | Asks for a second click. Keeps your saved presets and the language |
| Related projects | Agent Pulse, Orkestra, Galaxy View | Quick links to companion repositories |

A changed option shows a small arrow that puts just that option back to its default.

<p align="center">
  <img src="docs/assets/settings.png" alt="The Mindscape settings page: grouped options, each with a short description and a reset arrow on changed ones" width="62%" />
</p>

### Narrow panes and phones

When there is no room for everything, Mindscape shows one thing at a time: the panel folds, the note card becomes a sheet at the bottom and the buttons move up.

<p align="center">
  <img src="docs/assets/narrow.png" alt="Three narrow panes: the plain view, a selected note with its card at the bottom, and the open panel" width="82%" />
</p>

### Performance

Median of three runs of the release build in Chrome with an RTX 5070, High quality, 1600 x 900, invented vaults.

| | 336 notes, 1.1.1 | 336 notes, 1.2.0 | 5,000 notes, 1.1.1 | 5,000 notes, 1.2.0 |
|---|---|---|---|---|
| Opening the view | 163 ms | 103 ms | 175 ms | 165 ms |
| Layout settles (in a worker) | 0.58 s | 0.11 s | 14.1 s | 4.8 s |
| Layout work caused by 5 edits | 2.1 s | 0 | 14.2 s | 0 |
| Script time per frame, note selected | 0.80 ms | 0.93 ms | 0.84 ms | 1.04 ms |
| JavaScript memory | 12.4 MB | 12.0 MB | 35.6 MB | 35.8 MB |

The extra 0.1 to 0.2 ms per frame is the light along the links.

**1.3.0 hot-path microbenchmarks (Node / V8, not browser render):**

| Workload | Before (1.2.0) | After (1.3.0) | Change |
|---|---|---|---|
| 346 per-note color groups × 344 notes × 100 recolors | 107.8 ms | 5.8 ms | **18.7× faster** |
| `folderCoveredByGroups` (50 calls × 346 groups) | — | 0.60 ms total | cached query parser |
| Barnes-Hut charge force warm tick (344 notes) | 0.47 ms/tick | 0.33 ms/tick | **~30% faster** |

Per-frame rendering, link picking (squared distance) and auto-orbit updates also reuse scratch objects and vectors instead of allocating temporary objects.

### Public API

Other plugins can read node positions and follow selection. The API is versioned (`version: 1`) and always reads the first open Mindscape view.

```ts
import type { Plugin } from 'obsidian';

interface MindscapeApi {
  version: 1;
  /** Screen position (px, relative to the view canvas), or null. */
  projectNode(path: string): { x: number; y: number; behind: boolean } | null;
  /** World position of a note's node, or null. */
  nodePosition(path: string): { x: number; y: number; z: number } | null;
  /** Listen to selection or hover (a vault path, or null); returns an unsubscribe function. */
  on(type: 'select' | 'hover', cb: (path: string | null) => void): () => void;
}

export function hookMindscape(plugin: Plugin): void {
  const ms = (plugin.app as any).plugins?.plugins?.['mindscape']?.api as MindscapeApi | undefined;
  if (!ms || ms.version !== 1) return; // not installed or not enabled

  const off = ms.on('select', (path) => {
    if (path) console.log('selected', path, ms.projectNode(path));
  });
  plugin.register(off);
}
```

`projectNode` and `nodePosition` return `null` when no Mindscape view is open or the note is not in the graph. A throwing listener never breaks the others.

### Agent Pulse contract

Agent Pulse re-broadcasts each accepted event as the workspace event `agent-pulse:event` and exposes `app.plugins.plugins['agent-pulse'].api` with `style()` and `claimNative(viewType)`. Mindscape claims the view type `mindscape-view`, validates every payload (it comes from another plugin) and clamps style values. The event format is described in the Agent Pulse repository (`PROTOCOL.md`).

### Build from source

```bash
git clone https://github.com/yigityildiz0/obsidian-mindscape.git
cd obsidian-mindscape
npm ci
npm run build   # type-check and bundle to dist/
npm test        # vitest
```

The release build lands in `dist/` (`main.js`, `manifest.json`, `styles.css`). Developer-only benchmark commands are stripped from it.

## Troubleshooting

| Problem | What to do |
|---|---|
| The view is empty | An empty vault says so. If a filter hides everything, clear it in the panel |
| "The 3D view could not start" | The graphics driver refused WebGL. Turn on **Settings, Appearance, Hardware acceleration**, restart Obsidian, then press **Try again** |
| It is slow or the fan runs | Set **Rendering quality** to Low or Balanced, and **Motion** to Reduced |
| A note is missing | Check **Show orphan notes** and the folder filter. Phones show the 1,500 most-linked notes |
| The view went black after sleep | It recovers by itself within a few seconds; if not, click the message in the view |
| The colors differ from the core graph | Use **Import 2D colors** in the panel |

Still stuck? [Open an issue](https://github.com/yigityildiz0/obsidian-mindscape/issues) with your Obsidian version, system and graphics card.

## Privacy and security

Mindscape is free, needs **no account**, shows **no ads**, makes **no network requests** and sends **no telemetry**. The only thing that leaves Obsidian is a link you click yourself (the *Related projects* rows in settings open GitHub in your browser).

| | What | When |
|---|---|---|
| Reads | Note paths, names, link graph, tags (from Obsidian's own index) | While building the view |
| Reads | The first 120 characters of a note | When you select that note, for the focus card |
| Reads | `.canvas` files (file cards only) | To draw canvas links |
| Reads | `.obsidian/graph.json` (color groups) | First open without saved colors, and on *Import 2D colors* |
| Reads | `.obsidian/plugins/constellation/ghost-edges.json` | Only if that file exists, for suggested links |
| Reads | `.obsidian/plugins/galaxy-view/data.json` | Existence check on first start; contents only when you click *Import* |
| Writes | `.obsidian/plugins/mindscape/data.json` | Your settings and a cache of node coordinates keyed by note path |

Mindscape never edits, creates or deletes your notes. Note contents are not stored anywhere except the short excerpt held in memory while a card is open. Agent Pulse events carry paths and lane labels, never file contents.

## Updating

Tell your AI assistant **“update”**: the plugin's `main.js` starts with a link to [UPDATE.md](UPDATE.md), which gives it the repository, your version and the safe steps.

## Credits and license

Mindscape is **based on [Galaxy View](https://github.com/Longwind1984/galaxy-view) by Rick (Longwind1984), MIT**. The rendering engine, layout, Tag Lens, Canvas support and the original eight presets are his work. This fork adds the controls, presets, languages, API and agent integration listed above. Thank you, Rick.

Mindscape is maintained by [Yiğit Yıldız](https://github.com/yigityildiz0). Licensed under the [MIT License](LICENSE) (copyright Rick and Yiğit Yıldız). The original Chinese documentation of Galaxy View is kept as [README.zh.md](README.zh.md).

## Related projects

- **[Agent Pulse](https://github.com/yigityildiz0/obsidian-agent-pulse)**: watch AI coding agents read and write your vault live, with a floating monitor and graph animations.
- **[Orkestra](https://github.com/yigityildiz0/orkestra)**: a Claude Code skill that routes sub-agent work across Claude, Codex, Gemini and free models.
- **[Galaxy View](https://github.com/Longwind1984/galaxy-view)**: the project Mindscape is based on.
- **[AvenoxBeyin](https://github.com/avenoxai/avenoxbeyin)** by Avenox (MIT): shared local memory for AI agents on top of an Obsidian vault. An independent project; its author is not affiliated with Mindscape and has not endorsed it. Mindscape contains no code from it.

---

<a id="turkce"></a>

[English](#english) · **Türkçe**

# Türkçe

**Obsidian kasanı sinematik bir 3D zihin manzarası olarak keşfet: graf tarzı kontroller ve canlı yapay zekâ ajanı nabızlarıyla.**

> [Galaxy View](https://github.com/Longwind1984/galaxy-view) eklentisine dayanır (yazar: Rick, Longwind1984; MIT). Mindscape; yeni kontroller, ön ayarlar ve ajan entegrasyonu ekleyen bir çataldır (fork).

Notların parlayan düğümlere, bağlantıların ince ışık ipliklerine dönüşür. Kamera, çekirdek Graf görünümünden bildiğin gibi davranır: sürükleyerek kaydır, tekerlekle imlece doğru yaklaş. Bir yerleşim seç (klasörlerin lob olduğu bir beyin, spiral bir gökada, sade açık bir sayfa). İsteğe bağlı [Agent Pulse](https://github.com/yigityildiz0/obsidian-agent-pulse) eklentisiyle yapay zekâ ajanlarının notları okuyup yazarken bağlantılar boyunca akan ışığı da izleyebilirsin.

<p align="center">
  <img src="docs/assets/turkish.png" alt="Türkçe arayüzde seçili bir not: on iki görünüm, klasör filtresi, bağlantılarda akan ışık, not kartı ve gezinme düğmeleri işaretli" width="100%" /><br/>
  <sub>Bir not seçince çevresi aydınlanır. Görsellerdeki bütün notlar uydurmadır.</sub>
</p>

> **1.5.0 ile gelenler:** Graf artık merkez nottan çıkan ana notlar ve çevrelerindeki yan notlarla dağınık bir 3B bulut olarak kurulur. Yeni **Hologram** görünümü, baştan çizilen **Sade**, **merkeze dönüş süresi**, konu göstergesi, dört yeni ajan nabzı ve hareketsizken duran çizim eklendi. [Bütün değişiklikler](CHANGELOG.md)

## Ne yapar?

| | |
|---|---|
| **Kasanın tamamını 3D gör** | Notlar düğüm, bağlantılar kıvrımlı iplik olur; klasörler renk alır. Markdown notları ve `.canvas` tuvalleri desteklenir. |
| **Çekirdek graf gibi gez** | Sol tuşla kaydır, tekerlekle imlece doğru yaklaş, sağ tuşla döndür. Köşede yakınlaştırma, sıfırlama ve yardım düğmeleri bulunur. İstersen döndürme öncelikli düzene geçersin. |
| **Dört genel tema** | *Hafif koyu* (mavimsi arduvaz cam), *OLED saf siyah* (`#000000`), *Aydınlık* (beyaz) ve *Renkli aydınlık* — *Hafif koyu* ve *Renkli aydınlık* için 5 hazır ton ve özel renk seçici. Panele, kartlara, etiketlere ve bütün görünümlere uygulanır. |
| **Yirmi bir görünüm** | Sakin *Sade*'den *Çekirdek*, *Sinir* ve *Köprüler* gibi kompozisyonlara; renkleri konularından gelir. Üzerine gelince gösterir, tıklayınca açar; kendi görünümünü de kaydedebilirsin. |
| **Ajanları iş başında izle** | Agent Pulse açıkken ajanın okuduğu ya da yazdığı her dosya yanar. Ajan başına bir renk, bağlantılar boyunca kayan kuyruklu yıldızlar, halkalar, haleler, ısı parıltısı. |
| **İçinde uç** | Düğüme tıklayıp uç, aramayla atla, otomatik tura (Dolaş) çık, iki not seçip en kısa yolda uç ya da 14 kamera hareketinden birini (`0.1×–4.0×`) aç. |
| **Önbellek takibi ve temizlik** | Konum önbelleğinin boyutunu (`B`/`KB`/`MB`/`GB`) ve not sayısını hem panelde (*Gelişmiş*) hem ayarlarda gör, iki tıkla temizle. |
| **Yerel ve gizli** | Ağ isteği yok, telemetri yok. Ayrıntı: [Gizlilik ve güvenlik](#gizlilik-ve-güvenlik). |

## Kurulum

Mindscape henüz Obsidian topluluk eklentileri dizininde değil; listeleme, Galaxy View'ın asıl yazarının onayını bekliyor. Bu yüzden BRAT ile ya da elle kurarsın. İkisi de yaklaşık iki dakika sürer. Obsidian 1.8.7 veya üstü gerekir; masaüstünde ve mobilde çalışır.

<details>
<summary><b>Seçenek 1: BRAT (önerilen, kendini günceller)</b></summary>

1. Obsidian'da **Ayarlar, Topluluk eklentileri** bölümünü aç; **Kısıtlı mod** açıksa kapat.
2. **Gözat**'a tıkla, **BRAT** (Obsidian42 BRAT) eklentisini ara, kur ve etkinleştir.
3. Komut paletini aç ve **BRAT: Add a beta plugin for testing** komutunu çalıştır.
4. Şu depo adresini yapıştırıp onayla:
   ```
   yigityildiz0/obsidian-mindscape
   ```
5. **Ayarlar, Topluluk eklentileri** sayfasına dön ve **Mindscape**'i aç.
6. Sol şeritteki beyin simgesine tıkla ya da komut paletinden **Mindscape'i aç** komutunu çalıştır.

BRAT, iOS ve Android'de de çalışır; mobilde en kolay yol budur.
</details>

<details>
<summary><b>Seçenek 2: Windows'ta elle kurulum</b></summary>

1. [Son sürümü](https://github.com/yigityildiz0/obsidian-mindscape/releases/latest) aç ve `main.js`, `manifest.json`, `styles.css` dosyalarını indir.
2. Dosya Gezgini'nde kasa klasörünü aç. `.obsidian` görünsün diye **Görünüm, Göster, Gizli öğeler** seçeneğini işaretle.
3. `.obsidian\plugins\mindscape` klasörünü oluştur (ad tam olarak `mindscape` olmalı).
4. Üç dosyayı bu klasöre koy.
5. Obsidian'da **Ayarlar, Topluluk eklentileri** bölümünde Kısıtlı modu kapat, yenile simgesine tıkla ve **Mindscape**'i aç.
</details>

<details>
<summary><b>Seçenek 3: macOS'ta elle kurulum</b></summary>

1. [Son sürümden](https://github.com/yigityildiz0/obsidian-mindscape/releases/latest) `main.js`, `manifest.json`, `styles.css` dosyalarını indir.
2. Finder'da kasa klasörünü aç ve gizli klasörleri göstermek için `Cmd` + `Shift` + `.` tuşlarına bas.
3. `.obsidian/plugins/mindscape` klasörünü oluştur (ad tam olarak böyle olmalı) ve üç dosyayı içine koy.
4. Obsidian'da **Ayarlar, Topluluk eklentileri** bölümünde Kısıtlı modu kapat, yenile simgesine tıkla, **Mindscape**'i aç.
</details>

<details>
<summary><b>Seçenek 4: Linux'ta elle kurulum</b></summary>

```bash
cd /kasa/yolu
mkdir -p .obsidian/plugins/mindscape
cd .obsidian/plugins/mindscape
for f in main.js manifest.json styles.css; do
  curl -fsSLO "https://github.com/yigityildiz0/obsidian-mindscape/releases/latest/download/$f"
done
```

Ardından Obsidian'da **Ayarlar, Topluluk eklentileri** bölümünde Kısıtlı modu kapat, yenile simgesine tıkla, **Mindscape**'i aç.
</details>

<details>
<summary><b>Seçenek 5: Telefon ya da tablet (iOS, Android)</b></summary>

BRAT'i (Seçenek 1) kullan; mobilde çalışır, dosya erişimi gerektirmez. Kasan Obsidian Sync ile eşitleniyorsa, Sync ayarlarında topluluk eklentilerinin eşitlenmesi açıkken bilgisayara kurduğun eklenti telefona da gelir. Mobilde Mindscape kendiliğinden daha hafif bir kademeye geçer ve en çok bağlantısı olan 1.500 notu gösterir.
</details>

<details>
<summary><b>Galaxy View'dan mı geliyorsun?</b></summary>

İki eklenti birlikte kurulu kalabilir; Mindscape kendi kimliğini ve klasörünü kullanır. İlk açılışta Galaxy View ayarlarını kopyalamayı önerir (bildirimdeki düğme ya da sonradan **Ayarlar, Mindscape, Galaxy View** bölümü). Eski ayar dosyasına hiç dokunulmaz.
</details>

### Yapay zekâ ajanları için

Kurulumu kodlama ajanına yaptır. Aşağıdaki metni Claude Code, Codex CLI, Gemini CLI, Antigravity ya da kabuk komutu çalıştırıp dosya düzenleyebilen herhangi bir ajana yapıştır. Önce kasa yolunu değiştir.

````text
"Mindscape" Obsidian eklentisini şu kasaya kur: <KASANIN TAM YOLU>

1. main.js, manifest.json ve styles.css dosyalarını şu adresten indir:
   https://github.com/yigityildiz0/obsidian-mindscape/releases/latest
   (örnek: gh release download --repo yigityildiz0/obsidian-mindscape
   --pattern main.js --pattern manifest.json --pattern styles.css --dir <hedef>).
2. Üç dosyayı <kasa>/.obsidian/plugins/mindscape/ klasörüne koy (klasörü oluştur;
   ad tam olarak "mindscape" olmalı). manifest.json içinde "id": "mindscape" olduğunu doğrula.
3. <kasa>/.obsidian/community-plugins.json dosyasını aç. Yoksa ["mindscape"] olarak oluştur.
   Varsa diziye "mindscape" ekle, diğer kayıtları olduğu gibi bırak.
4. Kasadaki başka hiçbir dosyaya dokunma.
5. Bana Obsidian'ı yenilemem gerektiğini söyle (Ayarlar, Topluluk eklentileri, yenile simgesi);
   Kısıtlı mod açıksa kapatmamı da hatırlat. Sonra şeritteki beyin simgesiyle açarım.
````

İstersen ajandan [Agent Pulse](https://github.com/yigityildiz0/obsidian-agent-pulse) eklentisini de aynı şekilde kurmasını iste (klasör `agent-pulse`); ajan etkinliği nabız olarak görünür. Agent Pulse yalnızca masaüstünde çalışır.

Bir sürüm dosyasının bu depodan derlendiğini doğrulamak için: `gh attestation verify main.js --repo yigityildiz0/obsidian-mindscape`.

## Özellikler

### Galaxy View'dan farkı

| Alan | Galaxy View | Mindscape |
|---|---|---|
| Kamera | Sol tuşla döndürme | Varsayılan graf tarzı kontrol: sol tuşla kaydırma, sağ tuşla ya da Alt/Shift + sol tuşla döndürme. Döndürme öncelikli düzen ayar olarak duruyor |
| Yakınlaştırma | Tekerlek | İmlece doğru yakınlaşma; yakınlaştır, uzaklaştır, görünümü sıfırla ve yardım düğmeleri |
| Görünümler | 8 | 21; her birinin kendi yerleşimi, açılışı, kamera sekansı ve temposu var. Kendininkini kaydet, dışa ve içe aktar |
| Renk grupları | Terimler ve `-` ile dışlama | Ek olarak `OR`, parantez ve `-( ... )` grupları |
| Diller | 6 | Türkçe dahil 12 |
| Ajanlar | yok | Yerel Agent Pulse çizimi |
| Diğer eklentiler | yok | Herkese açık API: `projectNode`, `nodePosition`, `on('select' / 'hover')` |
| Geçiş | | Galaxy View ayarlarını bir kez içe aktarma |

Geri kalan her şey (toplu GPU çizimi, Web Worker yerleşimi, Tag Lens, Canvas desteği, filtreler, mobil kademe, tur, sinematik kamera) Galaxy View'dan gelir.

### Temalar

Yan panelden ya da **Ayarlar, Mindscape, Görünüm** altından genel temayı seç. Sol panel, not kartı, etiketler, gezinme düğmeleri, yardım kartı, ince kaydırma çubukları ve 12 ön ayarın tamamı birlikte uyum sağlar.

| Tema | Görünüm | Renk tonu seçici |
|---|---|---|
| **Hafif koyu** (varsayılan) | Yumuşak koyu tuval üzerinde mavimsi siyah yarı saydam panel | 5 hazır ton + özel renk seçici |
| **OLED saf siyah** | OLED ekranlar için gerçek `#000000` tuval ve çok koyu panel | — |
| **Aydınlık** | Net beyaz panel ve sayfa, koyu metin | — |
| **Renkli aydınlık** | Hafif renkli, ferah açık tuval ve panel | 5 hazır ton + özel renk seçici |

*Aydınlık* ve *Renkli aydınlık* temalarda net görünüm için parlama ve derin uzay katmanları otomatik kapatılır (ilgili panel bölümlerinde kısa bilgi notu gösterilir). Ön ayar değiştirmek seçtiğin temayı ezmez.

### Otomatik dönüş eksenleri

Hareketi panelin başındaki oynat düğmesiyle açarsın. Kameraya dokunmayı bırakınca görünüm kendi kendine hareket eder.

| Hareket | Davranış |
|---|---|
| **Sinematik** (varsayılan) | Açık görünüme özel kamera sekansı: zaman çizgisi boyunca, halkaların içinden, adaların üstünden |
| **Yerinde dönme** | Görüntü kendi ekseninde çark gibi döner |
| **Sarmal, Drone uçuşu, Vinç çekimi, Kaydırma çekimi, Sekiz çizme** | Her görünüme uyan klasik kamera hareketleri |
| **Sarkaç, Nefes** | Küçük, sakin hareketler |
| **Yatay → / ←, Dikey ↕, Çapraz ⤢, Çok eksenli** | Kutuplarda takılmayan düz dönüşler |

Hızı `0.1×` ile `4.0×` arasında ayarlarsın; her görünüm için ayrı hatırlanır. **Açılış sesi** her görünümün açılışına yumuşak bir ses ekler (varsayılan kapalı). **Dönüş merkezi** grafın merkezi, seçili not ya da belirli bir nottur. Azaltılmış harekette hepsi durur.

### Ön ayarlar

Üzerine gelince görünümün kendisini görürsün, tıklayınca açılır. Her görünümün kendi açılışı, kamera sekansı ve nabız efekti vardır.

| Görünüm | Resim |
|---|---|
| **Sade** | Varsayılan: ana notlar merkezin çevresinde, yan notlar onların çevresinde, parlama yok |
| **Çekirdek** | Parlak bir çekirdeğin etrafında dönen kırık halkalar, konu başına bir yay |
| **Sinir** | Işık merkez nottan çıkar, liflere ayrılır |
| **Zaman çizgisi** | Konular yatay bir ışık gövdesinden ayrılıp yeniden dallanır |
| **Dalga** | Yavaşça kabaran bir nokta örtüsü |
| **Pusula** | Konuların payını gösteren kadranın içinde nokta bulutu |
| **Devre** (yeni) | Konular, iletken yollarla bağlanan yongalar |
| **Adalar** (yeni) | Her konu karanlık denizde bir ada |
| **Girdap** (yeni) | Notlar merkeze çekilen sarmal kollarda |
| **Köprüler** (yeni) | Notlar zaman sırasıyla bir çizgide, bağlantılar üstünde kemer |
| **Mandala** (yeni) | Notlar çemberde, bağlantılar ortadan dokunur |
| **Kristal** (yeni) | Her konu çekirdekten büyüyen bir kristal |
| **Sarmal** (yeni) | DNA: konular eksen boyunca, notlar basamaklar |
| **Hayat ağacı** (yeni) | Kökten gövdeye, oradan kendi dalına konu başına bir lif |
| **Denizanası** (yeni) | Konular onun ışıyan kolları |
| **Korteks** (baştan yapıldı) | Kıvrımlı bir beyin, konular yüzeyinin bölgeleri |
| **Ağ** (baştan yapıldı) | Notların çiy damlası olduğu örümcek ağı |
| **Gezegenler** (eski Galaksi) | Her konu yörüngesinde bir gezegen, bazıları halkalı |
| **Süpernova** (baştan yapıldı) | Patlamadan hemen sonraki an, her konu bir püskürme |
| **Kutup ışıkları** (eski Işık perdesi) | Uzun bir ışık perdesi, konular boyunca art arda |
| **Açılım** | Merkez notun çevresinde açılan taçyapraklar |

**Konular** her kasada klasörlerden, etiketlerden ya da bağlantılardan bulunur. Kasa büyürken her konu rengini ve yerini korur; yeni konu boş bir yer ve yeni bir renk alır, adı değişen klasör ikisini de korur.

**Arka plan** düğmesi her görünümde notların ardındaki her şeyi kapatır. Görünümler yaptığın değişiklikleri hatırlar; *Bu görünümün varsayılanı* ve *Tüm görünümlerin varsayılanı* ilk hâline döndürür. Kendi görünümünü adlandırıp kaydedebilir, dosyaya aktarabilir ve içe alabilirsin.

### Ajan nabızları

Agent Pulse'ı kur ve etkinleştir. Mindscape onu algılar, bu görünümü kendisinin çizeceğini bildirir ve efektleri aynı 3D sahnenin içinde kendisi çizer: haleler, genişleyen halkalar, kıvrımlı bağlantıları kuyruklu izle izleyen kuyruklu yıldızlar, kesikli atlama yayları, takımyıldızı çizgileri, ısı parıltısı ve sinaps çakmaları. Her görünümün, ipliklerini izleyen kendi efekti vardır; istersen hepsi için tek efekt seçersin. Stil, süre ve yoğunluk Agent Pulse ayarlarından gelir. Görünüm gizliyken nabızlar durur. Sistemde *hareketi azalt* seçiliyse yalnızca durağan bir hale çizilir.

Mindscape, Agent Pulse olmadan da tam çalışır; yalnızca nabız görmezsin.

### Görünümde ayrıca

- **Bağlarda akan ışık**: not seçiliyken bağ veren nottan bağ alan nota doğru küçük ışıklar akar. Düşük kalitede ve azaltılmış harekette kapalıdır.
- **Odak kartı**: bir nota tıklayınca birinci ya da ikinci derece komşuları dışındaki her şey kararır; geri bağlantıları, giden bağlantıları, kısa bir alıntıyı ve *Notu aç* düğmesini içeren bir kart açılır.
- **Rehberli gezinme**: *Dolaş* dikkat çeken ve uzun süredir görülmeyen notların yanından geçer, *İki notu bağla* iki not arasındaki en kısa bağlantı yolunda uçurur, arama seni istediğin nota götürür.
- **Filtre**: göstergedeki bir klasöre tıklayınca gizlenir, üzerine gelince *yalnız* seçeneği çıkar; ad sorgusu da kullanılabilir (`file:`, `path:`, `-terim`, tırnaklı ifadeler).
- **Etiketler**: isteğe bağlı Tag Lens, etiket renkleri ve en sık etiket merkezleri (varsayılan kapalı, kapalıyken maliyeti yok).
- **2D renkleri içe aktar**: çekirdek grafındaki renk gruplarını kullanır (`path:`, `file:`, `tag:`, `-`, `OR`, parantez). İlk açılışta ve düğmeyle çalışır.
- **Kalite kademeleri**: Otomatik, Düşük, Dengeli, Yüksek, En yüksek (ve Mobil benzetimi). Otomatik, ekran kartına göre bir kademe seçer; akıcılık için önce çözünürlüğü, sonra kaliteyi ayarlar. Sahne durunca çizim de durur.
- **Dört genel tema**: *Hafif koyu*, *OLED saf siyah*, *Aydınlık* ve *Renkli aydınlık*; isteğe bağlı renk tonu ve özel renk seçiciyle.
- **Diller**: English, 中文, Deutsch, Italiano, Español, Português, Türkçe, Français, 日本語, 한국어, Русский, Polski. Otomatik seçenek Obsidian'ın dilini izler.

## Teknik başvuru

### Kontroller

Tuşlar yalnızca tuval odaktayken çalışır; Obsidian kısayollarıyla çakışmaz. Düzeni **Ayarlar, Mindscape, Kontrol düzeni** bölümünden seç.

| Eylem | Graf tarzı (varsayılan) | Önce döndürme |
|---|---|---|
| Kaydırma | Sol tuşla sürükle | Sağ tuşla sürükle ya da Shift / Ctrl / Cmd + sol tuşla sürükle |
| Döndürme | Sağ tuşla sürükle ya da Alt / Shift + sol tuşla sürükle | Sol tuşla sürükle |
| Yakınlaştırma | Tekerlek (imlece doğru), orta tuşla sürükle | aynı |
| Dokunmatik | Tek parmak kaydırır; iki parmak çimdikle yakınlaştırır ve döndürür | Tek parmak döndürür; iki parmak çimdikle yakınlaştırır ve kaydırır |

İki düzende ortak olanlar:

| Eylem | Giriş |
|---|---|
| Notu seç ve oraya uç | Düğüme tıkla |
| Notu aç | Seçili düğüme çift tıkla |
| Tuşla kaydırma / yakınlaştırma | Ok tuşları / `+` `-` |
| Serbest uçuş | `W` `A` `S` `D`, dikey hareket için `Q` `E`, `Shift` basılıyken 3 kat hız |
| Seçime uç / genel bakış | `F` / `R` |
| Seçimi temizle | `Esc` |
| Kaydırıcıyı sıfırla | Üzerine çift tıkla |

Değiştirici tuşlar anlık okunur; sürüklerken ortada `Shift` ya da `Alt`'a basıp kaydırma ile döndürme arasında geçebilirsin. macOS'ta Ctrl + tık sağ tık sayılır.

### Komutlar

| Komut | Ne yapar? |
|---|---|
| Mindscape'i aç | Görünümü açar (sol şeritteki beyin simgesi de aynı işi görür) |
| Not ara ve oraya uç | Aramayı açar; Enter seni notun yanına uçurur |
| Etkin notu Mindscape'te göster | Gerekirse görünümü açar, düzenlediğin nota uçar |
| Turu başlat / durdur | Kasada otomatik tur başlatır ya da durdurur |
| Açılışı tekrarla · Hareketi aç veya kapat · Sonraki görünüm · Parlaklığı artır · Parlaklığı azalt | Hızlı denetimler; Obsidian'da kısayol tuşu verebilirsin |

Komut adları arayüz diline göre yerelleşir.

### Ayarlar

Günlük ince ayarlar (parlama, fizik, görünüm, arka plan, gezinti, tur, filtre, etiketler, ön ayarlar) görünümün içindeki yüzen panelde durur. Kalıcı tercihler **Ayarlar, Mindscape** altındadır:

| Grup | Ayar | Ne yapar? |
|---|---|---|
| Genel | Dil | Otomatik (Obsidian'ı izler) ya da 12 dilden biri |
| | Notların açılacağı yer | Yeni sekme, bölünmüş görünüm ya da yeni pencere |
| | Etkin notu izle | Başka yerde açtığın nota kamera uçar. Varsayılan kapalı |
| Görünüm | Tema | *Hafif koyu*, *OLED saf siyah*, *Aydınlık* ya da *Renkli aydınlık* |
| | Renk tonu | *Hafif koyu* ve *Renkli aydınlık* seçiliyken görünür; panel ve arka plan tonu |
| | Yıldız alanı arka planı, yakınlaştırmaya duyarlı etiketler | Aç/kapa düğmeleri |
| | Etiket boyutu | %80 ile %160 arası |
| Kalite ve hareket | Boşta gezinti | Birkaç saniye işlem yapılmazsa kamera grafın etrafında süzülür (varsayılan kapalı) |
| | Dönüş ekseni | *Yatay →*, *Yatay ←*, *Dikey ↕*, *Çapraz ⤢*, *Çok eksenli (otomatik)* |
| | Dönüş hızı | `0.1×` ile `4.0×` arası hız çarpanı |
| | Tıklanan notun çevresinde dön | Bir nota uçtuktan sonra kamera onun çevresinde yavaşça döner |
| | Hareket | Sistem, Azaltılmış ya da Tam. Azaltılmış; süzülmeyi, yıldız kırpışmasını ve boşta gezinmeyi durdurur |
| | Bağlarda akan ışık | Seçili nottaki akış efekti |
| Kalite ve performans | İşleme kalitesi | Otomatik, Düşük, Dengeli, Yüksek, En yüksek, Mobil benzetimi |
| Grafın içeriği | Yetim notlar, çözümsüz bağlantılar, etiketler, önerilen bağlantılar | Aç/kapa düğmeleri |
| Kontroller | Kontrol düzeni | *Graf tarzı* (varsayılan) ya da *Önce döndürme* |
| İçe aktarma ve sıfırlama | Konum önbelleği | Boyutu (`B`/`KB`/`MB`/`GB`) ve not sayısını gösterir; iki tıkla *Önbelleği temizle* |
| | Galaxy View ayarlarını içe aktar | Yalnızca o ayarlar varsa görünür |
| | Tümünü sıfırla | İkinci bir tıklama ister. Kayıtlı ön ayarların ve dilin kalır |
| İlgili projeler | Agent Pulse, Orkestra, Galaxy View | İlgili GitHub depolarına hızlı bağlantılar |

Değiştirdiğin seçeneğin yanında küçük bir ok belirir; yalnız o seçeneği varsayılana döndürür.

<p align="center">
  <img src="docs/assets/settings-tr.png" alt="Mindscape ayar sayfası: gruplanmış seçenekler, kısa açıklamalar, değişen seçenekte geri dönüş oku" width="62%" />
</p>

### Dar bölme ve telefon

Her şeye yer kalmayınca Mindscape aynı anda tek şey gösterir: panel katlanır, not kartı alta iner, düğmeler yukarı çıkar.

<p align="center">
  <img src="docs/assets/narrow.png" alt="Yan yana üç dar bölme: yalın görünüm, kartı altta duran seçili not ve açık panel" width="82%" />
</p>

### Başarım

Sürüm derlemesinin üç ölçümünün ortancası: Chrome, RTX 5070, Yüksek kalite, 1600 x 900, uydurma kasalar.

| | 336 not, 1.1.1 | 336 not, 1.2.0 | 5.000 not, 1.1.1 | 5.000 not, 1.2.0 |
|---|---|---|---|---|
| Görünümün açılması | 163 ms | 103 ms | 175 ms | 165 ms |
| Yerleşimin oturması (ayrı iş parçacığında) | 0,58 sn | 0,11 sn | 14,1 sn | 4,8 sn |
| 5 düzenlemenin yol açtığı yerleşim işi | 2,1 sn | 0 | 14,2 sn | 0 |
| Not seçiliyken kare başına betik süresi | 0,80 ms | 0,93 ms | 0,84 ms | 1,04 ms |
| JavaScript belleği | 12,4 MB | 12,0 MB | 35,6 MB | 35,8 MB |

Kare başına 0,1-0,2 ms'lik fark, bağlarda akan ışıktan gelir.

**1.3.0 sıcak yol mikro ölçümleri (Node / V8, tarayıcı çizimi değildir):**

| İş yükü | Önce (1.2.0) | Sonra (1.3.0) | Fark |
|---|---|---|---|
| 346 not başı renk grubu × 344 not × 100 yeniden boyama | 107,8 ms | 5,8 ms | **18,7× daha hızlı** |
| `folderCoveredByGroups` (50 çağrı × 346 grup) | — | toplam 0,60 ms | önbellekli sorgu ayrıştırma |
| Barnes-Hut itme kuvveti adımı (344 not) | 0,47 ms/adım | 0,33 ms/adım | **~%30 daha hızlı** |

Kare başına çizim, düğüm seçme (kare mesafe hesabı) ve otomatik dönüş güncellemeleri de geçici nesne oluşturmak yerine ayrılmış tampon ve vektörleri yeniden kullanır.

### Herkese açık API

Diğer eklentiler düğüm konumlarını okuyabilir ve seçimi izleyebilir. API sürümlüdür (`version: 1`) ve her zaman ilk açık Mindscape görünümünü okur. TypeScript örneği için yukarıdaki İngilizce bölümde [Public API](#public-api) başlığına bak; arayüz tanımı aynıdır:

| Üye | Ne verir? |
|---|---|
| `projectNode(path)` | Notun ekran konumu (`x`, `y`, `behind`) ya da `null` |
| `nodePosition(path)` | Notun dünya konumu (`x`, `y`, `z`) ya da `null` |
| `on('select' / 'hover', cb)` | Seçim ya da üzerine gelme olayını dinler; dinlemeyi bırakan bir işlev döndürür |

Açık bir Mindscape görünümü yoksa ya da not grafta değilse `projectNode` ve `nodePosition` `null` döndürür. Hata veren bir dinleyici diğerlerini bozmaz.

### Agent Pulse sözleşmesi

Agent Pulse, kabul ettiği her olayı `agent-pulse:event` çalışma alanı olayı olarak yeniden yayınlar ve `app.plugins.plugins['agent-pulse'].api` üzerinden `style()` ile `claimNative(viewType)` sunar. Mindscape `mindscape-view` görünüm türünü üstlenir, her yükü doğrular (başka bir eklentiden gelir) ve stil değerlerini sınırlar. Olay biçimi Agent Pulse deposundaki `PROTOCOL.md` dosyasında anlatılır.

### Kaynaktan derleme

```bash
git clone https://github.com/yigityildiz0/obsidian-mindscape.git
cd obsidian-mindscape
npm ci
npm run build   # tür denetimi ve dist/ içine paketleme
npm test        # vitest
```

Sürüm derlemesi `dist/` içine çıkar (`main.js`, `manifest.json`, `styles.css`). Yalnızca geliştiriciye özel ölçüm komutları sürüm derlemesinden çıkarılır.

## Sorun giderme

| Sorun | Çözüm |
|---|---|
| Görünüm boş | Boş kasada bunu söyleyen bir yazı çıkar. Her şeyi bir filtre gizliyorsa panelden temizle |
| "3B görünüm başlatılamadı" | Ekran kartı sürücüsü WebGL'i açmadı. **Ayarlar, Görünüm** altında donanım hızlandırmayı aç, Obsidian'ı yeniden başlat, sonra **Yeniden dene** düğmesine bas |
| Yavaş ya da fan çalışıyor | **İşleme kalitesi**ni Düşük ya da Dengeli, **Hareket**i Azaltılmış yap |
| Bir not görünmüyor | **Yetim notları göster** ayarına ve klasör filtresine bak. Telefonda en çok bağlantısı olan 1.500 not gösterilir |
| Uykudan sonra görünüm karardı | Birkaç saniyede kendiliğinden düzelir; düzelmezse görünümdeki iletiye tıkla |
| Renkler çekirdek graftan farklı | Panelde **2D renkleri içe aktar**'ı kullan |

Çözülmediyse Obsidian sürümünü, sistemini ve ekran kartını yazıp [sorun bildir](https://github.com/yigityildiz0/obsidian-mindscape/issues).

## Gizlilik ve güvenlik

Mindscape ücretsizdir, **hesap istemez**, **reklam göstermez**, **hiç ağ isteği yapmaz** ve **telemetri göndermez**. Obsidian'dan dışarı yalnızca senin tıkladığın bağlantı çıkar (ayarlardaki *İlgili projeler* satırları GitHub'ı tarayıcında açar).

| | Ne | Ne zaman |
|---|---|---|
| Okur | Not yolları, adları, bağlantı grafı, etiketler (Obsidian'ın kendi dizininden) | Görünüm kurulurken |
| Okur | Bir notun ilk 120 karakteri | O notu seçtiğinde, odak kartı için |
| Okur | `.canvas` dosyaları (yalnızca dosya kartları) | Tuval bağlantılarını çizmek için |
| Okur | `.obsidian/graph.json` (renk grupları) | Kayıtlı renk yokken ilk açılışta ve *2D renkleri içe aktar* ile |
| Okur | `.obsidian/plugins/constellation/ghost-edges.json` | Yalnızca dosya varsa, önerilen bağlantılar için |
| Okur | `.obsidian/plugins/galaxy-view/data.json` | İlk başlangıçta yalnızca var mı diye bakar; içeriği ancak *İçe aktar*'a tıklayınca okur |
| Yazar | `.obsidian/plugins/mindscape/data.json` | Ayarların ve düğüm koordinatlarının not yoluna göre önbelleği |

Mindscape notlarını hiçbir zaman düzenlemez, oluşturmaz ya da silmez. Not içeriği, kart açıkken bellekte tutulan kısa alıntı dışında hiçbir yere kaydedilmez. Agent Pulse olayları yol ve şerit etiketi taşır, dosya içeriği taşımaz.

## Güncelleme

Yapay zekâ asistanına **“güncelle”** demek yeterli: eklentinin `main.js` dosyasının başında adresi duran [UPDATE.md](UPDATE.md) ona depoyu, kurulu sürümü ve güvenli adımları söyler.

## Katkı verenler ve lisans

Mindscape, **[Galaxy View](https://github.com/Longwind1984/galaxy-view) eklentisine dayanır (yazar: Rick, Longwind1984; MIT)**. Çizim motoru, yerleşim, Tag Lens, Canvas desteği ve ilk sekiz ön ayar onun emeğidir. Bu çatal; yukarıda sayılan kontrolleri, ön ayarları, dilleri, API'yi ve ajan entegrasyonunu ekler. Teşekkürler Rick.

Mindscape'i [Yiğit Yıldız](https://github.com/yigityildiz0) sürdürüyor. [MIT Lisansı](LICENSE) ile yayımlanır (telif: Rick ve Yiğit Yıldız). Galaxy View'ın özgün Çince belgeleri [README.zh.md](README.zh.md) olarak saklanıyor.

## İlgili projeler

- **[Agent Pulse](https://github.com/yigityildiz0/obsidian-agent-pulse)**: yapay zekâ kodlama ajanlarının kasanı okuyup yazmasını, yüzen bir izleyici ve graf animasyonlarıyla canlı izle.
- **[Orkestra](https://github.com/yigityildiz0/orkestra)**: alt ajan işini Claude, Codex, Gemini ve ücretsiz modeller arasında yönlendiren bir Claude Code becerisi.
- **[Galaxy View](https://github.com/Longwind1984/galaxy-view)**: Mindscape'in dayandığı proje.
- **[AvenoxBeyin](https://github.com/avenoxai/avenoxbeyin)** (Avenox, MIT): yapay zekâ ajanlarına Obsidian kasası üstünde ortak yerel hafıza. Bağımsız bir projedir; sahibinin Mindscape ile bağlantısı ya da onayı yoktur. Mindscape'te o projeden kod bulunmaz.
