# Changelog

All notable changes to Mindscape. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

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
