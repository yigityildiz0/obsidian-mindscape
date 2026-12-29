<a id="english"></a>

**English** · [Türkçe](#turkce)

# Mindscape

<p align="center">
  <img src="assets/kapak-en.png" alt="Mindscape cover: Explore your Obsidian vault in 3D." width="100%">
</p>

**Explore your Obsidian vault as a cinematic 3D mindscape, with graph-style controls and live AI agent pulses.**

> Based on [Galaxy View](https://github.com/Longwind1984/galaxy-view) by Rick (Longwind1984), MIT. Mindscape is a fork with new controls, presets and agent integration. See [what changed](#what-changed-from-galaxy-view).

Your notes become glowing nodes, your links become filaments, and the camera behaves the way you know from the core Graph view: drag to pan, scroll to zoom toward the cursor. Pick one of twenty-one looks: a nerve cell, a timeline, a compass, a tree, a folded brain or a calm, clean graph. With the optional [Agent Pulse](https://github.com/yigityildiz0/obsidian-agent-pulse) plugin you can also watch AI agents read and write notes as light travelling along your links.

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
  <img src="docs/assets/demo.gif" alt="Moving picture: six looks open one after another, the camera travels through each of them and colored signals run along the links" width="100%" /><br/>
  <sub>Six of the twenty-one looks with their own opening, camera and signal. <a href="docs/assets/demo.mp4">Full-quality video (MP4)</a></sub>
</p>

**Start in three steps**

1. Install the [BRAT](https://github.com/TfTHacker/obsidian42-brat) plugin in Obsidian and run its command **Add a beta plugin for testing** with `yigityildiz0/obsidian-mindscape`. [Other ways](#install)
2. Switch **Mindscape** on in **Settings, Community plugins**.
3. Click the brain icon in the left ribbon, then a look in the panel.

<p align="center">
  <img src="docs/assets/hero.png" alt="Mindscape in Obsidian: the panel with quick settings and looks on the left, the graph with live agent pulses, the Pulse monitor on the right" width="100%" />
</p>

<p align="center">
  <img src="docs/assets/view.png" alt="Mindscape with a selected note: its links are lit, light runs along them, a card next to the note shows its details and a button to open it" width="100%" /><br/>
  <sub>Select a note and its neighborhood lights up. All note names in the pictures are invented.</sub>
</p>

> **New in 1.7:** an own **opening animation, camera sequence and signal effect for every look**, nine new looks (**Circuit, Islands, Vortex, Bridges, Mandala, Crystal, Helix, Tree of life, Jellyfish**), five rebuilt ones, an optional opening sound, real previews on hover, quick settings at the top of the panel, and topics that find their place on their own while your vault grows. [All changes](CHANGELOG.md)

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

### Looks

Hover over a look to see it, click to open it. Every look has its own opening, camera sequence, tempo and signal. *Signal* is the [Agent Pulse](https://github.com/yigityildiz0/obsidian-agent-pulse#effects) effect it gets when that plugin is installed.

<table>
  <tr>
    <td width="33%" valign="top"><img src="docs/assets/looks/minimal.webp" alt="Minimal look: Main notes around the center, their side notes around them, no glow." width="100%"><br><b>Minimal</b><br><sub>Main notes around the center, their side notes around them, no glow.<br><b>Good for:</b> Everyday use, small vaults, reading note names<br><b>Camera:</b> <i>Quiet walk</i>, a calm round with a few slow approaches<br><b>Signal:</b> Comet</sub></td>
    <td width="33%" valign="top"><img src="docs/assets/looks/reactor.webp" alt="Core look: Broken rings around a bright core, one arc per topic." width="100%"><br><b>Core</b><br><sub>Broken rings around a bright core, one arc per topic.<br><b>Good for:</b> Comparing topic sizes at a glance<br><b>Camera:</b> <i>Through the rings</i>, the rings turn, the camera dips to their edge and slides through<br><b>Signal:</b> Charge</sub></td>
    <td width="33%" valign="top"><img src="docs/assets/looks/nerve.webp" alt="Nerve look: Light runs from the center note and frays into threads." width="100%"><br><b>Nerve</b><br><sub>Light runs from the center note and frays into threads.<br><b>Good for:</b> Seeing which notes hang on which main note<br><b>Camera:</b> <i>Along a nerve</i>, in close, a held look, out on another side<br><b>Signal:</b> Relay</sub></td>
  </tr>
  <tr>
    <td width="33%" valign="top"><img src="docs/assets/looks/stream.webp" alt="Timeline look: Topics split off one body of light and split again, oldest on one side, newest on the other." width="100%"><br><b>Timeline</b><br><sub>Topics split off one body of light and split again, oldest on one side, newest on the other.<br><b>Good for:</b> Seeing when topics started<br><b>Camera:</b> <i>From old to new</i>, travels along the body, then stands back<br><b>Signal:</b> Current</sub></td>
    <td width="33%" valign="top"><img src="docs/assets/looks/wave.webp" alt="Wave look: A sheet of dots under a slow swell." width="100%"><br><b>Wave</b><br><sub>A sheet of dots under a slow swell.<br><b>Good for:</b> A calm background, large vaults<br><b>Camera:</b> <i>Over the water</i>, low above it, then high, then round<br><b>Signal:</b> Drop</sub></td>
    <td width="33%" valign="top"><img src="docs/assets/looks/compass.webp" alt="Compass look: A cloud of points inside a dial that shows the share of each topic." width="100%"><br><b>Compass</b><br><sub>A cloud of points inside a dial that shows the share of each topic.<br><b>Good for:</b> The balance between topics<br><b>Camera:</b> <i>Four bearings</i>, a quarter turn, a pause, the next bearing<br><b>Signal:</b> Bearing</sub></td>
  </tr>
  <tr>
    <td width="33%" valign="top"><img src="docs/assets/looks/ribbon.webp" alt="Northern lights look: One long curtain of light, topics follow each other along it." width="100%"><br><b>Northern lights</b><br><sub>One long curtain of light, topics follow each other along it.<br><b>Good for:</b> A quiet, wide picture<br><b>Camera:</b> <i>Under the lights</i>, a slow walk along the curtain, looking up<br><b>Signal:</b> Hem of light</sub></td>
    <td width="33%" valign="top"><img src="docs/assets/looks/petals.webp" alt="Blossom look: Petals opening around the center note, one per topic." width="100%"><br><b>Blossom</b><br><sub>Petals opening around the center note, one per topic.<br><b>Good for:</b> A handful of clear topics<br><b>Camera:</b> <i>Down to the petals</i>, from straight above in a spiral<br><b>Signal:</b> Pollen</sub></td>
    <td width="33%" valign="top"><img src="docs/assets/looks/circuit.webp" alt="Circuit look: Topics as chips on a board, joined by conducting paths." width="100%"><br><b>Circuit</b><br><sub>Topics as chips on a board, joined by conducting paths.<br><b>Good for:</b> Finding a topic quickly, technical vaults<br><b>Camera:</b> <i>Board inspection</i>, chip by chip, tilted<br><b>Signal:</b> Data packets</sub></td>
  </tr>
  <tr>
    <td width="33%" valign="top"><img src="docs/assets/looks/isles.webp" alt="Islands look: Every topic an island in a dark sea." width="100%"><br><b>Islands</b><br><sub>Every topic an island in a dark sea.<br><b>Good for:</b> Topics with few links between them<br><b>Camera:</b> <i>Around the archipelago</i>, coast, lagoon, high above<br><b>Signal:</b> Beacon</sub></td>
    <td width="33%" valign="top"><img src="docs/assets/looks/vortex.webp" alt="Vortex look: Notes on spiral arms, drawn towards the center." width="100%"><br><b>Vortex</b><br><sub>Notes on spiral arms, drawn towards the center.<br><b>Good for:</b> Large vaults, an energetic picture<br><b>Camera:</b> <i>Into the throat</i>, over the rim, down, and out again<br><b>Signal:</b> Pull</sub></td>
    <td width="33%" valign="top"><img src="docs/assets/looks/bridges.webp" alt="Bridges look: Notes on one line in order of time, links as arches above it." width="100%"><br><b>Bridges</b><br><sub>Notes on one line in order of time, links as arches above it.<br><b>Good for:</b> Links between old and new notes<br><b>Camera:</b> <i>Under the arches</i>, a slow dolly along the shore<br><b>Signal:</b> Bridge</sub></td>
  </tr>
  <tr>
    <td width="33%" valign="top"><img src="docs/assets/looks/mandala.webp" alt="Mandala look: Notes on a rim, links woven through the middle." width="100%"><br><b>Mandala</b><br><sub>Notes on a rim, links woven through the middle.<br><b>Good for:</b> Links that cross topics<br><b>Camera:</b> <i>Sinking wheel</i>, the picture turns while the view sinks into its middle<br><b>Signal:</b> Weave</sub></td>
    <td width="33%" valign="top"><img src="docs/assets/looks/crystal.webp" alt="Crystal look: Every topic a crystal growing out of the core." width="100%"><br><b>Crystal</b><br><sub>Every topic a crystal growing out of the core.<br><b>Good for:</b> Compact topics, screenshots<br><b>Camera:</b> <i>Light on facets</i>, small turns, one crystal at a time<br><b>Signal:</b> Refraction</sub></td>
    <td width="33%" valign="top"><img src="docs/assets/looks/web.webp" alt="Web look: A spider's web with your notes as dew." width="100%"><br><b>Web</b><br><sub>A spider's web with your notes as dew.<br><b>Good for:</b> Many side notes per topic<br><b>Camera:</b> <i>On a thread</i>, close along the dew, a slow swing, back out<br><b>Signal:</b> Weave</sub></td>
  </tr>
  <tr>
    <td width="33%" valign="top"><img src="docs/assets/looks/galaxy.webp" alt="Planets look: Every topic a planet on its orbit, some with rings." width="100%"><br><b>Planets</b><br><sub>Every topic a planet on its orbit, some with rings.<br><b>Good for:</b> Clearly separate topics<br><b>Camera:</b> <i>Past the planets</i>, low over the orbits, then from high above<br><b>Signal:</b> Pull</sub></td>
    <td width="33%" valign="top"><img src="docs/assets/looks/supernova.webp" alt="Supernova look: The moment after the burst, every topic a jet." width="100%"><br><b>Supernova</b><br><sub>The moment after the burst, every topic a jet.<br><b>Good for:</b> A dramatic first look<br><b>Camera:</b> <i>With the blast</i>, thrown back, then through the debris to the core<br><b>Signal:</b> Charge</sub></td>
    <td width="33%" valign="top"><img src="docs/assets/looks/cortex.webp" alt="Cortex look: A folded brain, topics are regions of its surface." width="100%"><br><b>Cortex</b><br><sub>A folded brain, topics are regions of its surface.<br><b>Good for:</b> The vault as a "second brain"<br><b>Camera:</b> <i>Around the brain</i>, into the gap between the halves, over the folds<br><b>Signal:</b> Relay</sub></td>
  </tr>
  <tr>
    <td width="33%" valign="top"><img src="docs/assets/looks/helix.webp" alt="Helix look: DNA: topics along the axis, notes are the pairs." width="100%"><br><b>Helix</b><br><sub>DNA: topics along the axis, notes are the pairs.<br><b>Good for:</b> Topics in a row, wide panes<br><b>Camera:</b> <i>Along the ladder</i>, follows the axis while it turns<br><b>Signal:</b> Data packets</sub></td>
    <td width="33%" valign="top"><img src="docs/assets/looks/tree.webp" alt="Tree of life look: One fibre per topic, from the root through the trunk into its bough." width="100%"><br><b>Tree of life</b><br><sub>One fibre per topic, from the root through the trunk into its bough.<br><b>Good for:</b> Showing how everything grows from one note<br><b>Camera:</b> <i>Up the trunk</i>, around the crown, then back<br><b>Signal:</b> Current</sub></td>
    <td width="33%" valign="top"><img src="docs/assets/looks/jelly.webp" alt="Jellyfish look: Topics are its glowing arms." width="100%"><br><b>Jellyfish</b><br><sub>Topics are its glowing arms.<br><b>Good for:</b> A calm picture with long topics<br><b>Camera:</b> <i>Drifting</i>, from below into the bell, down along the arms<br><b>Signal:</b> Hem of light</sub></td>
  </tr>
</table>

### An empty vault, and one that grows

- **Empty vault:** the view says that there is nothing to show yet and how to begin. The first note appears by itself.
- **First notes:** a handful of notes is enough; a look needs no folders, tags or settings.
- **New topics:** topics are found in any vault from its folders, tags or links. Each keeps its color and its place while the vault grows; a new topic takes a free place and a new color, and a renamed folder keeps both.

**Background** switches off everything behind the notes in any look. A look remembers what you changed in it; *Defaults of this look* and *Defaults of all looks* bring the original back. **+ Save this look** keeps the current settings under a name of your own; saved looks can be renamed, deleted, exported to a file and imported again.

### Together with Agent Pulse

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
| Quality and motion | Idle cruise | The camera moves on its own after a few seconds without input (on by default) |
| | Rotation axis | *Cinematic* (default) or one of 13 others, see [Auto-orbit rotation modes](#auto-orbit-rotation-modes) |
| | Cruise speed | `0.1×` to `4.0×` (default `1×`), remembered per look |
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
| A look is too bright or too dark | Move **Brightness** at the top of the panel, or run the commands *Brighter* and *Darker* |
| Topics look alike | Raise **Colour separation** at the top of the panel |
| The camera moves and you do not want it to | Pause button at the top of the panel, or the command *Motion on or off* |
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

## Uninstalling

1. **Settings, Community plugins**, find **Mindscape**, press the bin icon. This removes the folder `.obsidian/plugins/mindscape` with your settings and the position cache.
2. If you installed it with BRAT, also remove it from the list in the BRAT settings, otherwise BRAT installs it again.

Your notes are not affected: Mindscape never writes to them.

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

<p align="center">
  <img src="assets/kapak-tr.png" alt="Mindscape kapağı: Obsidian notların arasında üç boyutta gez." width="100%">
</p>

# Türkçe

**Obsidian kasanı sinematik bir 3D zihin manzarası olarak keşfet: graf tarzı kontroller ve canlı yapay zekâ ajanı nabızlarıyla.**

> [Galaxy View](https://github.com/Longwind1984/galaxy-view) eklentisine dayanır (yazar: Rick, Longwind1984; MIT). Mindscape; yeni kontroller, ön ayarlar ve ajan entegrasyonu ekleyen bir çataldır (fork).

Notların parlayan düğümlere, bağlantıların ince ışık ipliklerine dönüşür. Kamera, çekirdek Graf görünümünden bildiğin gibi davranır: sürükleyerek kaydır, tekerlekle imlece doğru yaklaş. Yirmi bir görünümden birini seç: sinir hücresi, zaman çizgisi, pusula, ağaç, kıvrımlı bir beyin ya da sakin, sade bir graf. İsteğe bağlı [Agent Pulse](https://github.com/yigityildiz0/obsidian-agent-pulse) eklentisiyle yapay zekâ ajanlarının notları okuyup yazarken bağlantılar boyunca akan ışığı da izleyebilirsin.

<p align="center">
  <img src="docs/assets/demo.gif" alt="Hareketli görüntü: altı görünüm art arda açılıyor, kamera her birinin içinden geçiyor, renkli nabızlar bağlantılarda akıyor" width="100%" /><br/>
  <sub>Yirmi bir görünümden altısı; her biri kendi açılışı, kamerası ve nabzıyla. <a href="docs/assets/demo.mp4">Tam kalite video (MP4)</a></sub>
</p>

**Üç adımda başla**

1. Obsidian'da [BRAT](https://github.com/TfTHacker/obsidian42-brat) eklentisini kur, **Add a beta plugin for testing** komutunu çalıştırıp `yigityildiz0/obsidian-mindscape` yaz. [Öteki yollar](#kurulum)
2. **Ayarlar, Topluluk eklentileri** altında **Mindscape**'i aç.
3. Sol şeritteki beyin simgesine, sonra panelde bir görünüme tıkla.

<p align="center">
  <img src="docs/assets/turkish.png" alt="Türkçe arayüz: solda hızlı ayarlar ve yirmi bir görünüm, ortada seçili not ve aydınlanan bağlantıları, yanında not kartı" width="100%" /><br/>
  <sub>Bir not seçince çevresi aydınlanır. Görsellerdeki bütün notlar uydurmadır.</sub>
</p>

> **1.7 ile gelenler:** her görünüme özel **açılış, kamera sekansı ve nabız efekti**, dokuz yeni görünüm (**Devre, Adalar, Girdap, Köprüler, Mandala, Kristal, Sarmal, Hayat ağacı, Denizanası**), baştan yapılan beş görünüm, isteğe bağlı açılış sesi, üzerine gelince gerçek önizleme, panelin başında hızlı ayarlar ve kasa büyürken yerini kendisi bulan konular. [Bütün değişiklikler](CHANGELOG.md)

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

Yan panelden ya da **Ayarlar, Mindscape, Görünüm** altından genel temayı seç. Sol panel, not kartı, etiketler, gezinme düğmeleri, yardım kartı, ince kaydırma çubukları ve bütün görünümler birlikte uyum sağlar.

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

### Görünümler

Üzerine gelince görünümün kendisini görürsün, tıklayınca açılır. Her görünümün kendi açılışı, kamera sekansı, temposu ve nabzı vardır. *Nabız*, [Agent Pulse](https://github.com/yigityildiz0/obsidian-agent-pulse#efektler) kuruluysa o görünümün aldığı efekttir.

<table>
  <tr>
    <td width="33%" valign="top"><img src="docs/assets/looks/minimal.webp" alt="Sade görünümü: Ana notlar merkezin, yan notlar ana notların çevresinde; parlama yok." width="100%"><br><b>Sade</b><br><sub>Ana notlar merkezin, yan notlar ana notların çevresinde; parlama yok.<br><b>Ne zaman:</b> Günlük kullanım, küçük kasa, not adlarını okumak<br><b>Kamera:</b> <i>Sakin yürüyüş</i>, yavaş yaklaşmalarla sakin bir tur<br><b>Nabız:</b> Kuyruklu yıldız</sub></td>
    <td width="33%" valign="top"><img src="docs/assets/looks/reactor.webp" alt="Çekirdek görünümü: Parlak çekirdeğin çevresinde kırık halkalar, konu başına bir yay." width="100%"><br><b>Çekirdek</b><br><sub>Parlak çekirdeğin çevresinde kırık halkalar, konu başına bir yay.<br><b>Ne zaman:</b> Konu büyüklüklerini bir bakışta karşılaştırmak<br><b>Kamera:</b> <i>Halkaların içinden</i>, halkalar döner, kamera kenara inip aralarından süzülür<br><b>Nabız:</b> Halka şarjı</sub></td>
    <td width="33%" valign="top"><img src="docs/assets/looks/nerve.webp" alt="Sinir görünümü: Işık merkez nottan çıkar, liflere ayrılır." width="100%"><br><b>Sinir</b><br><sub>Işık merkez nottan çıkar, liflere ayrılır.<br><b>Ne zaman:</b> Hangi notun hangi ana nota bağlı olduğunu görmek<br><b>Kamera:</b> <i>Sinir boyunca</i>, içeri yaklaşır, durup bakar, başka yandan çıkar<br><b>Nabız:</b> Sinaps sıçraması</sub></td>
  </tr>
  <tr>
    <td width="33%" valign="top"><img src="docs/assets/looks/stream.webp" alt="Zaman çizgisi görünümü: Konular bir ışık gövdesinden ayrılıp yeniden dallanır; eskiler bir yanda, yeniler öbür yanda." width="100%"><br><b>Zaman çizgisi</b><br><sub>Konular bir ışık gövdesinden ayrılıp yeniden dallanır; eskiler bir yanda, yeniler öbür yanda.<br><b>Ne zaman:</b> Konuların ne zaman başladığını görmek<br><b>Kamera:</b> <i>Eskiden yeniye</i>, gövde boyunca ilerler, sonra geri çekilir<br><b>Nabız:</b> Akıntı</sub></td>
    <td width="33%" valign="top"><img src="docs/assets/looks/wave.webp" alt="Dalga görünümü: Yavaşça kabaran bir nokta örtüsü." width="100%"><br><b>Dalga</b><br><sub>Yavaşça kabaran bir nokta örtüsü.<br><b>Ne zaman:</b> Sakin arka plan, büyük kasa<br><b>Kamera:</b> <i>Su üstünde</i>, önce alçaktan, sonra yüksekten, sonra çevresinden<br><b>Nabız:</b> Damla</sub></td>
    <td width="33%" valign="top"><img src="docs/assets/looks/compass.webp" alt="Pusula görünümü: Her konunun payını gösteren kadranın içinde nokta bulutu." width="100%"><br><b>Pusula</b><br><sub>Her konunun payını gösteren kadranın içinde nokta bulutu.<br><b>Ne zaman:</b> Konular arasındaki denge<br><b>Kamera:</b> <i>Dört yön</i>, çeyrek döner, durur, sonraki yöne geçer<br><b>Nabız:</b> Kerteriz</sub></td>
  </tr>
  <tr>
    <td width="33%" valign="top"><img src="docs/assets/looks/ribbon.webp" alt="Kutup ışıkları görünümü: Uzun bir ışık perdesi, konular boyunca art arda." width="100%"><br><b>Kutup ışıkları</b><br><sub>Uzun bir ışık perdesi, konular boyunca art arda.<br><b>Ne zaman:</b> Sakin, geniş bir görüntü<br><b>Kamera:</b> <i>Işıkların altında</i>, perde boyunca yukarı bakarak yavaş yürüyüş<br><b>Nabız:</b> Işık eteği</sub></td>
    <td width="33%" valign="top"><img src="docs/assets/looks/petals.webp" alt="Açılım görünümü: Merkez notun çevresinde açılan taçyapraklar, konu başına bir tane." width="100%"><br><b>Açılım</b><br><sub>Merkez notun çevresinde açılan taçyapraklar, konu başına bir tane.<br><b>Ne zaman:</b> Az sayıda belirgin konu<br><b>Kamera:</b> <i>Yapraklara iniş</i>, tam tepeden sarmal çizerek iner<br><b>Nabız:</b> Polen</sub></td>
    <td width="33%" valign="top"><img src="docs/assets/looks/circuit.webp" alt="Devre görünümü: Konular, iletken yollarla bağlanan yongalar." width="100%"><br><b>Devre</b><br><sub>Konular, iletken yollarla bağlanan yongalar.<br><b>Ne zaman:</b> Bir konuyu hızla bulmak, teknik kasalar<br><b>Kamera:</b> <i>Kart denetimi</i>, eğik açıyla yonga yonga gezer<br><b>Nabız:</b> Veri paketleri</sub></td>
  </tr>
  <tr>
    <td width="33%" valign="top"><img src="docs/assets/looks/isles.webp" alt="Adalar görünümü: Her konu karanlık denizde bir ada." width="100%"><br><b>Adalar</b><br><sub>Her konu karanlık denizde bir ada.<br><b>Ne zaman:</b> Aralarında az bağlantı olan konular<br><b>Kamera:</b> <i>Takımada turu</i>, kıyı, lagün, yüksekten bakış<br><b>Nabız:</b> Fener</sub></td>
    <td width="33%" valign="top"><img src="docs/assets/looks/vortex.webp" alt="Girdap görünümü: Merkeze çekilen sarmal kollarda notlar." width="100%"><br><b>Girdap</b><br><sub>Merkeze çekilen sarmal kollarda notlar.<br><b>Ne zaman:</b> Büyük kasa, hareketli görüntü<br><b>Kamera:</b> <i>Girdabın içine</i>, kenardan aşar, dibe iner, geri çıkar<br><b>Nabız:</b> Çekim</sub></td>
    <td width="33%" valign="top"><img src="docs/assets/looks/bridges.webp" alt="Köprüler görünümü: Notlar zaman sırasıyla bir çizgide, bağlantılar üstünde kemer." width="100%"><br><b>Köprüler</b><br><sub>Notlar zaman sırasıyla bir çizgide, bağlantılar üstünde kemer.<br><b>Ne zaman:</b> Eski ve yeni notlar arasındaki bağlar<br><b>Kamera:</b> <i>Kemerlerin altında</i>, kıyı boyunca yavaş kaydırma<br><b>Nabız:</b> Kemer</sub></td>
  </tr>
  <tr>
    <td width="33%" valign="top"><img src="docs/assets/looks/mandala.webp" alt="Mandala görünümü: Notlar çemberde, bağlantılar ortadan dokunur." width="100%"><br><b>Mandala</b><br><sub>Notlar çemberde, bağlantılar ortadan dokunur.<br><b>Ne zaman:</b> Konuları aşan bağlantılar<br><b>Kamera:</b> <i>Batan çark</i>, görüntü dönerken bakış ortasına iner<br><b>Nabız:</b> Dokuma</sub></td>
    <td width="33%" valign="top"><img src="docs/assets/looks/crystal.webp" alt="Kristal görünümü: Her konu çekirdekten büyüyen bir kristal." width="100%"><br><b>Kristal</b><br><sub>Her konu çekirdekten büyüyen bir kristal.<br><b>Ne zaman:</b> Derli toplu konular, ekran görüntüsü<br><b>Kamera:</b> <i>Yüzeylerde ışık</i>, küçük dönüşlerle kristal kristal<br><b>Nabız:</b> Kırılma</sub></td>
    <td width="33%" valign="top"><img src="docs/assets/looks/web.webp" alt="Ağ görünümü: Notların çiy damlası olduğu örümcek ağı." width="100%"><br><b>Ağ</b><br><sub>Notların çiy damlası olduğu örümcek ağı.<br><b>Ne zaman:</b> Konu başına çok yan not<br><b>Kamera:</b> <i>İpliğe asılı</i>, damlaların yakınından geçer, yavaşça sallanır, geri çekilir<br><b>Nabız:</b> Dokuma</sub></td>
  </tr>
  <tr>
    <td width="33%" valign="top"><img src="docs/assets/looks/galaxy.webp" alt="Gezegenler görünümü: Her konu yörüngesinde bir gezegen, bazıları halkalı." width="100%"><br><b>Gezegenler</b><br><sub>Her konu yörüngesinde bir gezegen, bazıları halkalı.<br><b>Ne zaman:</b> Birbirinden ayrı konular<br><b>Kamera:</b> <i>Gezegenlerin yanından</i>, yörüngelerin üstünden alçak, sonra yüksekten<br><b>Nabız:</b> Çekim</sub></td>
    <td width="33%" valign="top"><img src="docs/assets/looks/supernova.webp" alt="Süpernova görünümü: Patlamadan hemen sonraki an, her konu bir püskürme." width="100%"><br><b>Süpernova</b><br><sub>Patlamadan hemen sonraki an, her konu bir püskürme.<br><b>Ne zaman:</b> Çarpıcı bir ilk bakış<br><b>Kamera:</b> <i>Patlamayla birlikte</i>, geri savrulur, sonra kalıntıların içinden çekirdeğe<br><b>Nabız:</b> Halka şarjı</sub></td>
    <td width="33%" valign="top"><img src="docs/assets/looks/cortex.webp" alt="Korteks görünümü: Kıvrımlı bir beyin, konular yüzeyinin bölgeleri." width="100%"><br><b>Korteks</b><br><sub>Kıvrımlı bir beyin, konular yüzeyinin bölgeleri.<br><b>Ne zaman:</b> Kasayı "ikinci beyin" olarak görmek<br><b>Kamera:</b> <i>Beynin çevresinde</i>, iki yarının arasına, kıvrımların üstüne<br><b>Nabız:</b> Sinaps sıçraması</sub></td>
  </tr>
  <tr>
    <td width="33%" valign="top"><img src="docs/assets/looks/helix.webp" alt="Sarmal görünümü: DNA: konular eksen boyunca, notlar basamaklar." width="100%"><br><b>Sarmal</b><br><sub>DNA: konular eksen boyunca, notlar basamaklar.<br><b>Ne zaman:</b> Sıralı konular, geniş bölmeler<br><b>Kamera:</b> <i>Merdiven boyunca</i>, dönerken ekseni izler<br><b>Nabız:</b> Veri paketleri</sub></td>
    <td width="33%" valign="top"><img src="docs/assets/looks/tree.webp" alt="Hayat ağacı görünümü: Kökten gövdeye, oradan kendi dalına konu başına bir lif." width="100%"><br><b>Hayat ağacı</b><br><sub>Kökten gövdeye, oradan kendi dalına konu başına bir lif.<br><b>Ne zaman:</b> Her şeyin tek nottan büyüdüğünü göstermek<br><b>Kamera:</b> <i>Gövdeden yukarı</i>, tacın çevresinden dolanır, geri çekilir<br><b>Nabız:</b> Akıntı</sub></td>
    <td width="33%" valign="top"><img src="docs/assets/looks/jelly.webp" alt="Denizanası görünümü: Konular onun ışıyan kolları." width="100%"><br><b>Denizanası</b><br><sub>Konular onun ışıyan kolları.<br><b>Ne zaman:</b> Uzun konularla sakin bir görüntü<br><b>Kamera:</b> <i>Birlikte süzülme</i>, alttan çana, sonra kollar boyunca aşağı<br><b>Nabız:</b> Işık eteği</sub></td>
  </tr>
</table>

### Boş kasa ve büyüyen kasa

- **Boş kasa:** görünüm henüz gösterilecek bir şey olmadığını ve nasıl başlayacağını yazar. İlk not kendiliğinden belirir.
- **İlk notlar:** birkaç not yeter; görünümler klasör, etiket ya da ayar istemez.
- **Yeni konular:** konular her kasada klasörlerden, etiketlerden ya da bağlantılardan bulunur. Kasa büyürken her konu rengini ve yerini korur; yeni konu boş bir yer ve yeni bir renk alır, adı değişen klasör ikisini de korur.

**Arka plan** düğmesi her görünümde notların ardındaki her şeyi kapatır. Görünümler yaptığın değişiklikleri hatırlar; *Bu görünümün varsayılanı* ve *Tüm görünümlerin varsayılanı* ilk hâline döndürür. Kendi görünümünü adlandırıp kaydedebilir, dosyaya aktarabilir ve içe alabilirsin.

### Agent Pulse ile birlikte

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
| Kalite ve hareket | Boşta gezinti | Birkaç saniye işlem yapılmazsa kamera kendi kendine hareket eder (varsayılan açık) |
| | Dönüş ekseni | *Sinematik* (varsayılan) ya da 13 başka hareket, bkz. [Otomatik dönüş eksenleri](#otomatik-dönüş-eksenleri) |
| | Dönüş hızı | `0.1×` ile `4.0×` arası (varsayılan `1×`), görünüm başına hatırlanır |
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
| Görünüm çok parlak ya da çok karanlık | Panelin başındaki **Parlaklık**ı kaydır ya da *Parlaklığı artır / azalt* komutlarını kullan |
| Konular birbirine benziyor | Panelin başındaki **Renk ayrımı**nı artır |
| Kameranın hareket etmesini istemiyorsun | Panelin başındaki duraklat düğmesi ya da *Hareketi aç veya kapat* komutu |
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

## Kaldırma

1. **Ayarlar, Topluluk eklentileri** altında **Mindscape**'i bul, çöp kutusu simgesine bas. `.obsidian/plugins/mindscape` klasörü ayarların ve konum önbelleğiyle birlikte silinir.
2. BRAT ile kurduysan BRAT ayarlarındaki listeden de çıkar; yoksa BRAT yeniden kurar.

Notların etkilenmez: Mindscape onlara hiç yazmaz.

## Katkı verenler ve lisans

Mindscape, **[Galaxy View](https://github.com/Longwind1984/galaxy-view) eklentisine dayanır (yazar: Rick, Longwind1984; MIT)**. Çizim motoru, yerleşim, Tag Lens, Canvas desteği ve ilk sekiz ön ayar onun emeğidir. Bu çatal; yukarıda sayılan kontrolleri, ön ayarları, dilleri, API'yi ve ajan entegrasyonunu ekler. Teşekkürler Rick.

Mindscape'i [Yiğit Yıldız](https://github.com/yigityildiz0) sürdürüyor. [MIT Lisansı](LICENSE) ile yayımlanır (telif: Rick ve Yiğit Yıldız). Galaxy View'ın özgün Çince belgeleri [README.zh.md](README.zh.md) olarak saklanıyor.

## İlgili projeler

- **[Agent Pulse](https://github.com/yigityildiz0/obsidian-agent-pulse)**: yapay zekâ kodlama ajanlarının kasanı okuyup yazmasını, yüzen bir izleyici ve graf animasyonlarıyla canlı izle.
- **[Orkestra](https://github.com/yigityildiz0/orkestra)**: alt ajan işini Claude, Codex, Gemini ve ücretsiz modeller arasında yönlendiren bir Claude Code becerisi.
- **[Galaxy View](https://github.com/Longwind1984/galaxy-view)**: Mindscape'in dayandığı proje.
- **[AvenoxBeyin](https://github.com/avenoxai/avenoxbeyin)** (Avenox, MIT): yapay zekâ ajanlarına Obsidian kasası üstünde ortak yerel hafıza. Bağımsız bir projedir; sahibinin Mindscape ile bağlantısı ya da onayı yoktur. Mindscape'te o projeden kod bulunmaz.
