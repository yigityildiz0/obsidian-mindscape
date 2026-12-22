# Changelog

All notable changes to Mindscape. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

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
