# Changelog

All notable changes to Mindscape. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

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
