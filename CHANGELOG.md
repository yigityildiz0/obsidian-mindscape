# Changelog

All notable changes to Mindscape. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [1.7.3] - 2026-12-30

### Fixed
- The threads of a look no longer disappear after the vault changes. A view that opened pale stays drawn, and a new note no longer hides the branches until the next change.
- A note now sits in the branch of its own topic whenever that topic has a main note, so branches keep one colour and fewer notes float around the middle.
- With your own colour groups, a note no group covers yet takes the colour most of its linked notes have, instead of an unrelated new colour.
- A branch's threads are now one colour: a note marked in another colour keeps it on its dot, not on the thread leading to it.
- The loose ends of the **Nerve** look are short and stay among the notes, so they no longer read as links that lead nowhere.
- **Web** and **Circuit** keep their place better when a note is added.

### Added
- A **Looks** heading above the look cards, in all twelve languages.

## [1.7.2] - 2026-12-28

### Fixed
- **Helix**, **Tree of life** and **Jellyfish** showed their English names in the panel in other languages. Every built-in look is now named in your language, and a test keeps it that way.
- A main note linked to the selected note had its name written twice; it is now written once.
- Longer look names, such as *Northern lights*, wrap onto a second line instead of being cut off.

### Documentation
- New README in English and Turkish with a picture, a use and the camera movement of every look, and `llms.txt` for AI assistants.

## [1.7.1] - 2026-12-28

First published version of 1.7; 1.7.0 exists only as a tag.

### Added
- **Nine new looks**: **Circuit** (topics as chips on a board), **Islands**, **Vortex**, **Bridges** (your notes on a time line, links as arches), **Mandala**, **Crystal**, **Helix** (DNA), **Tree of life** and **Jellyfish**. Twenty-one in all, side by side in the panel; *More looks* is gone.
- **Cortex, Web, Supernova and Curtains are rebuilt from the ground up**, and *Galaxy* became **Planets**. Curtains is now called **Northern lights**.
- **Every look has its own opening**: notes grow along the threads of *Nerve*, rain down and become *Wave*, *Blossom* opens from a bud. The camera flies in with them. **Replay opening** is a button next to the motion menu and a command.
- **Real previews**: hovering over a look now shows the look itself, with its places, threads and camera, not only its light. Moving away brings everything back exactly.
- **Cinematic motion**: a camera sequence made for each look, now the default for new installs. More movements to choose from: turn in place, spiral, drone flight, crane, dolly shot, figure eight, pendulum, breathing.
- **Opening sound** (off by default): a soft sound made for each look, synthesised on your device, with its own volume. No files, no download.
- **A tempo for each look**: every look moves at the speed that suits it, and a speed you set is remembered for that look only.
- **Quick settings** at the top of the panel: brightness, color separation, motion, replay, background. Commands for motion, next look, brighter and darker, so you can give them hotkeys.
- **Color separation** and a **color-blind** option that pull similar topic colors apart.
- **Signals made for each look** (with Agent Pulse 1.4): they travel along the threads of the look instead of straight through the picture.

### Changed
- Links of a hovered or selected note, and the lights on them, follow the threads of the look instead of crossing the picture in straight lines.
- Up to 260 main notes (was 48), so a vault with hundreds of topics still gets its own picture. An empty vault shows a small waiting system instead of a black view. A folder that wraps most of the vault is opened up, so its subfolders become the topics; new topics keep getting their own colour until 180 are in use, and crowded pictures turn their light down instead of burning out.
- The places of a composition are worked out from the vault each time instead of being stored: a smaller settings file and no layout to wait for when the view opens. A chosen look is saved at once.
- The old single cruise speed no longer applies; every look starts at 1×.
- **Made to grow**: topics are found in any vault from folders, tags or links, without a list of names. They keep their color and place; a new topic takes a free place and a new color, and a renamed folder keeps both. Compositions work from the first note on.
- *Nerve*, *Timeline*, *Supernova* and *Curtains* are less bright. While an agent works, notes, links and threads step back so that the signal leads the eye.
- No hover boxes in the panel.

### Fixed
- A slider whose default is at one end no longer shows a filled half track.

## [1.6.0] - 2026-12-27

### Added
- **Seven new looks** in which every note has its place in one composition and threads of light grow out of the center: **Core** (broken rings), **Nerve**, **Timeline** (topics splitting off a horizontal body of light), **Wave** (a sheet of dots), **Compass** (a point cloud inside a dial), **Curtains** and **Blossom**. Colors come from your topics. Sliders for *Threads* and *Movement*.
- **Web**: the woven net that *Minimal* was before 1.5.
- **Background switch** at the top of the panel: hides stars, nebula, dust and the scenery of a look, in every look.
- **Your own looks**: save the current settings and name them right away, rename, delete, export to a file, import. Nothing is overwritten on import.
- **Looks remember your changes**. *Defaults of this look* and *Defaults of all looks* bring the original back.
- Looks with a front (Core, Timeline, Curtains) swing gently from side to side instead of turning their edge to you.

### Changed
- New installs start with *Minimal*.
- When the view returns to its center, an open note card, the selection and a chosen topic stay as they are.

### Removed
- *Hologram*, *Synapse*, *Deep Field*, *Paper*, *Ink*, *Spiral*, *Orbits*, *Nebula* and *Fireworks*: too close to other looks. Your settings stay as they are if one of them was active; *Spiral* and *Orbits* continue under *Galaxy*, *Nebula* and *Fireworks* under *Supernova*.

### Fixed
- The view no longer flies back to its center while the mouse button is still held in a long drag.
- *Never return* no longer stops the circling around a clicked note.
- Changing the center note in the settings tab updates an open view at once.
- In vaults with too few links for a composition the notes fall back to the free layout, with a short notice.

## [1.5.0] - 2026-12-27

### Added
- **Hub layout**: the graph now grows out of its center note. Main notes spread around it in every direction at uneven distances, and their side notes gather around them, so the shape is a loose 3D cloud instead of a flat disc or a perfect ball.
- **Return delay**: after you click, drag or zoom, choose how many seconds the view waits (1-60, or never) before it goes back to the center note and starts turning again.
- **Center halo**: a thin turning ring marks the note pinned to the center.
- **Hologram** look, plus three note shapes (core, orb, dot), a *link calm* slider that quiets links between clusters, and depth fading.
- **Note name modes**: off, main notes only, or by zoom.
- **Topic legend**: color groups that carry a `label` show up in the panel; click one to focus that topic.
- **Four new Agent Pulse effects** drawn inside the 3D scene: target lock, energy beam, sparks and orbit. Reads open outwards, writes close inwards.

### Changed
- The *Minimal* look is redrawn and the side panel is regrouped: look, center and rotation, notes and links, note names, layout, then the rest.
- A pinned note now sits exactly in the middle, and turning starts without a jump.

### Performance
- Drawing stops completely while the view waits, turning is capped at 60 frames per second (30 when the window is not focused, adjustable), and nothing is drawn when nothing changes.

## [1.4.1] - 2026-12-24

### Added
- **Fullscreen button** in the bottom-right navigation cluster: expands just the 3D Mindscape view to fill the screen (`Esc` or clicking again exits).

### Fixed
- Collapsing the left panel now immediately resets the horizontal camera view offset, so the graph and any centered pivot note sit dead-center in the full viewport instead of staying shifted right.
- The pinned center-note input row now hides properly whenever *Graph center* or *Selected note* is selected.

## [1.4.0] - 2026-12-24

### Added
- **Orbit center selector** for auto-orbit (including *Multi-axis*): choose between **Graph center** (all notes centroid), **Selected note** (follows your active selection), or **Specific note** (pin any note path or name, e.g. `Me.md`, with a one-click **Use selected** button in the panel). Falls back cleanly to graph center when no note is selected or the pinned note is hidden.

### Performance
- Pivot resolution reuses scratch vectors and caches the graph centroid with zero per-frame allocations.

## [1.3.0] - 2026-12-23

### Added
- **Four global themes** that apply across the side panel, node card, labels, navigation cluster, help card and every style preset: *Soft dark* (bluish-slate glass), *OLED pure black* (true `#000000` canvas and ultra-dark panel), *Light* (crisp white panel and page) and *Tinted light* (soft airy tint).
- **Tint color selector**: five curated swatches plus a custom color picker for *Soft dark* and *Tinted light* themes.
- **Five auto-orbit rotation modes**: *Horizontal →*, *Horizontal ←*, *Vertical ↕*, *Diagonal ⤢* and *Multi-axis (auto)*, with an expanded speed range (`0.1×–4.0×`) and zero pole flips or extra GPU cost.
- **Position cache size and cleanup**: live readout (B / KB / MB / GB and note count) plus two-click *Clear cache* inside both the panel's *Advanced* section and the settings page.

### Changed
- Redesigned the side panel with unified surface tokens, custom subtle scrollbars, clear light-theme notes inside Glow and Deep-space sections, and consistent styling across all 12 presets.
- Reorganized the settings page into clearer groups: *Display*, *Quality and motion* (now with idle cruise, rotation axis and speed), *Quality & performance*, *Graph contents*, *Controls*, and *Import and reset*.

### Performance
- Per-note color group matching uses an exact-path map fast path with cached parsed queries while preserving strict top-to-bottom precedence (measured **18.7× faster** on 346 per-note color groups across 344 notes: `107.8 ms → 5.8 ms` for 100 recolors).
- Pre-sized octree buffers in the 3D Barnes-Hut charge force cut warm layout tick time on a 344-note vault by **30%** (`0.47 ms → 0.33 ms/tick`).
- Eliminated per-node and per-frame temporary allocations in `recolor`, `buildSelLayer`, `setHoverLinks`, `pickNearest` (squared distance) and `CameraDirector` cruise updates.

## [1.2.0] - 2026-12-22

### Added
- Light along links: small lights run along the links of the selected note, from the linking note to the linked one. Off at Low quality and with reduced motion; can be switched off.
- Settings page in groups. Every option has a short description and, once changed, an arrow back to its default. On Obsidian 1.13 and newer the options also appear in the settings search.
- New options: *Open notes in* (tab, split, window), *Follow the active note*, *Label size*, *Motion* (System, Reduced, Full), *Light along links*.
- Command *Show the active note in Mindscape*.
- Messages for an empty vault and for a filter that hides everything; an error screen with *Try again* when the 3D view cannot start.
- `UPDATE.md`: the repository, this version and the safe update steps, for you and for an AI assistant you ask to update the plugin. The header of `main.js` links to it, and releases also carry `mindscape.zip` with the three plugin files and `UPDATE.md`.
- README: troubleshooting, measured performance, new annotated pictures.

### Changed
- The repulsion part of the layout runs on flat arrays instead of nested objects. The result matches the previous one to rounding; 5,000 notes settle in 4.8 s instead of 14.1 s, 336 notes in 0.11 s instead of 0.58 s.
- In a narrow pane or on a phone one overlay shows at a time: the panel folds, the note card docks at the bottom, the buttons move to the top.
- Resetting all settings asks for a second click and keeps your saved presets.

### Fixed
- Editing a note restarted the whole layout, dropped the selection and moved the camera target, even when no link had changed.
- The first opening of a vault showed only the middle of the graph; once the layout has settled, the camera now frames all of it.
- Renamed notes jumped to a new place; new notes appeared far from the notes they link to.
- Deleting or filtering another note could move the selection to a different note.
- Commands run right after start acted on a view that was not ready.
- Part of the graph was hidden behind the open panel; the camera now centers the graph in the free space beside it, and narrow panes show its full width.
- Scroll bars could appear around the 3D view and stay there after the pane was resized.
- The note card could sit under the panel, under the help card or partly outside a narrow pane.
- The date on the note card was in English in every language except Chinese.
- Long section titles, badges and preset names were cut off in several languages.
- The 1st / 2nd switch on the note card was unreadable on light themes.
- A broken entry in the position cache could spoil the whole layout.
- If the layout worker cannot start, the layout now runs on the main thread instead of never settling.
- Idle cruise kept moving with reduced motion.
- Settings changed through Obsidian Sync were ignored until a restart.

## [1.1.1] - 2026-12-22

### Fixed
- Presets no longer repaint notes when per-note colors were imported: the imported colors stay, the rest of the preset still applies.

## [1.1.0] - 2026-12-20

### Added
- Quality tiers **Low, Balanced, High, Ultra** (plus Mobile). **Auto** (default) picks a start tier from the graphics card and adapts live: it lowers render resolution (100 → 85 → 70 %) before dropping a tier and climbs back only after a calm period. The panel shows the tier actually running.
- Ultra: multisampled post chain (MSAA up to 8×, kept within a memory budget), supersampling up to 2× pixel ratio, denser starfield, finer link curves.
- Softer node sprites (anti-aliased edge, soft halo, premultiplied alpha), hub cores lift into the bloom, wider and softer bloom falloff with the same total energy.
- Links of the hovered note light up slightly.
- Render on demand: a still, settled scene stops drawing entirely; background twinkle/drift alone runs at 30 fps on Low/Balanced.

### Fixed
- A lost WebGL context (GPU reset, sleep/wake, display change) is recovered automatically: three.js restores it, or the view is rebuilt once after 2 s. A second loss within 30 s shows the click-to-rebuild mask.

### Changed
- The eight original presets have translated names in every language (for example Turkish: Galaksi, Sarmal, Yörüngeler, Derin uzay, Bulutsu, Sade, Havai fişek, Süpernova).
- Low renders straight to the canvas (no post chain, bloom, nebula or cluster clouds); Balanced uses half-resolution bloom and a pixel ratio of at most 1.5.
- Labels: 12 px minimum, never overlap (lower-priority labels fade out), fewer labels on Low, gentle fade in/out; calmer panel spacing and type sizes, better contrast for preset subtitles and muted text on light themes; eased help card; reduced-motion skips the opening reveal.
- A saved *Low* quality from 1.0 maps to *Balanced* (the closest match); *High*, *Mobile-sim* and *Auto* are unchanged.

### Fixed
- French, Japanese, Korean, Russian and Polish language choices now survive a restart.

## [1.0.0]

First release of Mindscape, a fork of [Galaxy View](https://github.com/Longwind1984/galaxy-view) 0.7.0 by Rick (MIT).

### Added
- Graph-style camera controls (new default): left-drag pans, right-drag or Alt/Shift + left-drag orbits, one-finger pan and two-finger pinch-zoom/rotate on touch. The upstream orbit-first scheme remains available under **Settings, Mindscape, Control scheme**.
- Zoom toward the cursor, arrow-key pan and `+` / `-` zoom keys.
- Navigation cluster in the corner of the view (zoom in, zoom out, reset view, help card) with a first-run hint.
- Four new presets: Cortex (two hemispheres, folders as lobes, with a *Brain shape* slider), Synapse, Paper (light page) and Ink (follows the Obsidian theme).
- Color group queries accept `OR`, parentheses and `-( ... )` groups, in addition to the existing terms.
- Interface in 12 languages: English, Chinese, German, Italian, Spanish, Portuguese plus new Turkish, French, Japanese, Korean, Russian and Polish.
- Native Agent Pulse rendering: halos, rings, comets with trails, jump arcs, constellation lines, heat glow and synapse flashes drawn inside the 3D scene.
- Public API (`version: 1`) with `projectNode`, `nodePosition` and `on('select' | 'hover')` for other plugins.
- One-time offer to import Galaxy View settings, plus an *Import Galaxy View settings* button in the settings tab. The Galaxy View file is never modified.
- Related-projects section in settings (Agent Pulse, Orkestra, Galaxy View).
- Documentation: new English and Turkish README; the upstream Chinese README is kept as `README.zh.md` with a pointer to the new one.

### Changed
- Plugin id is now `mindscape` (settings folder `.obsidian/plugins/mindscape/`); it can be installed next to Galaxy View.

### Credits
- Based on Galaxy View by Rick (Longwind1984), MIT.
