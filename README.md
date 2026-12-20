# Mindscape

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

## What it does

| | |
|---|---|
| **See the whole vault in 3D** | Notes are nodes, links are curved filaments, folders get colors. Works with Markdown notes and `.canvas` boards. |
| **Move like in the core graph** | Left-drag pans, scroll zooms toward the cursor, right-drag orbits. A nav cluster (zoom, reset, help) sits in the corner. An orbit-first scheme is one setting away. |
| **Twelve presets** | New: Cortex, Synapse, Paper, Ink. From Galaxy View: Galaxy, Spiral, Orbits, Deep Field, Nebula, Minimal, Fireworks, Supernova. Hover to preview, click to apply, save your own. |
| **Watch agents work** | With Agent Pulse enabled, every file an agent reads or writes lights up. One color per agent, comets along links, rings, halos, heat. |
| **Fly through it** | Click a node to fly there, search to jump, take the auto-tour (Wander), or pick two notes and fly the shortest link path between them. |
| **Local and private** | No network requests, no telemetry. Details in [Privacy and security](#privacy-and-security). |

<p align="center">
  <img src="docs/assets/presets.png" alt="Six presets side by side, each labelled: Cortex, Synapse, Paper, Ink, Minimal and Galaxy" width="100%" />
</p>

<table>
  <tr>
    <td align="center"><img src="docs/assets/cortex.png" alt="Cortex preset: two brain hemispheres, folders as lobes" width="100%" /><br/><sub>Cortex: folders become lobes</sub></td>
    <td align="center"><img src="docs/assets/paper.png" alt="Paper preset on a light Obsidian theme" width="100%" /><br/><sub>Paper: light theme, ink nodes</sub></td>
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
| Presets | 8 | 12: new Cortex, Synapse, Paper, Ink |
| Color groups | Terms and `-` negation | Plus `OR`, parentheses and `-( ... )` groups |
| Languages | 6 | 12, including Turkish |
| Agents | none | Native Agent Pulse rendering (see below) |
| Other plugins | none | Public API: `projectNode`, `nodePosition`, `on('select' / 'hover')` |
| Migration | | One-time import of Galaxy View settings |

Everything else (aggregated GPU rendering, Web Worker layout, Tag Lens, Canvas support, filters, mobile tier, tour, cinematic camera) comes from Galaxy View.

### Presets

| Preset | Look |
|---|---|
| **Cortex** (new) | Two hemispheres, folders become lobes, soft glow. Adds a *Brain shape* slider |
| **Synapse** (new) | Dark stage, thin bright links, made for agent pulses |
| **Paper** (new) | Light page, ink nodes, no bloom |
| **Ink** (new) | Monochrome, follows your Obsidian theme |
| Galaxy, Spiral, Orbits, Deep Field, Nebula, Minimal, Fireworks, Supernova | From Galaxy View. Save your own under **My presets** |

### Agent pulses

Install and enable Agent Pulse. Mindscape detects it, tells it to leave this view to Mindscape, and draws the effects itself inside the same 3D scene: halos, expanding rings, comets that follow the curved links with a trail, dashed jump arcs, constellation lines, heat glow and synapse flashes. Style (comet, synapse, ripple, constellation, heat, minimal), duration and intensity come from the Agent Pulse settings. Pulses pause while the view is hidden. With the system setting *reduce motion* only a still halo is drawn.

Mindscape works fully without Agent Pulse; you just see no pulses.

<p align="center">
  <img src="docs/assets/controls.png" alt="The navigation cluster in the corner of the view and the help card listing the controls" width="62%" />
</p>

### Also in the view

- **Focus card**: select a note to dim everything beyond its 1st or 2nd link neighbors and open a card with backlinks, outgoing links, a short excerpt and an *Open note* button.
- **Guided navigation**: *Wander* roams past notable and long-unseen notes, *Connect two* flies the shortest link path between two notes, search flies to any note.
- **Filter**: click a folder in the legend to hide it, hover for *only*, or use a name query (`file:`, `path:`, `-term`, quoted phrases).
- **Tags**: optional Tag Lens, tag colors and top-tag hubs (off by default, no cost while off).
- **Import 2D colors**: reuses the color groups of your core graph (`path:`, `file:`, `tag:`, `-`, `OR`, parentheses). Runs on first open and by button.
- **Quality tiers**: Auto, Low, Balanced, High, Ultra (plus Mobile-sim). Auto picks a tier for your graphics card, then trades resolution first and quality second to stay smooth; still scenes stop rendering.
- **Visual mode**: always-dark deep space, or *Match theme* for light Obsidian themes.
- **Languages**: English, 中文, Deutsch, Italiano, Español, Português, Türkçe, Français, 日本語, 한국어, Русский, Polski. Auto follows Obsidian.

<p align="center">
  <img src="docs/assets/turkish.png" alt="Mindscape with the Turkish interface" width="62%" />
</p>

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
| Start / stop tour | Auto-tour through the vault |

### Settings

Everyday tuning (bloom, physics, appearance, backdrop, cruise, tour, filter, tags, presets) lives in the floating panel inside the view. Lasting preferences are in **Settings, Mindscape**:

| Setting | Notes |
|---|---|
| Language | Auto or one of 12 |
| Rendering quality | Auto, Low, Balanced, High, Ultra, Mobile-sim |
| Visual mode | Deep space, or Match theme |
| Show orphan notes, unresolved links, suggested links, starfield | Toggles |
| Zoom-aware node labels | Larger hubs first, smaller notes as you zoom in |
| Control scheme | Graph style, or Orbit first |
| Orbit after clicking a note | Slow circle after the fly-in |
| Idle cruise | Off by default for new installs |
| Import Galaxy View settings | Only shown when Galaxy View settings exist |
| Reset all | Keeps language and the position cache |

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

## Privacy and security

Mindscape makes **no network requests** and sends **no telemetry**. The only thing that leaves Obsidian is a link you click yourself (the *Related projects* rows in settings open GitHub in your browser).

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

## Credits and license

Mindscape is **based on [Galaxy View](https://github.com/Longwind1984/galaxy-view) by Rick (Longwind1984), MIT**. The rendering engine, layout, Tag Lens, Canvas support and the original eight presets are his work. This fork adds the controls, presets, languages, API and agent integration listed above. Thank you, Rick.

Mindscape is maintained by [Yiğit Yıldız](https://github.com/yigityildiz0). Licensed under the [MIT License](LICENSE) (copyright Rick and Yiğit Yıldız). The original Chinese documentation of Galaxy View is kept as [README.zh.md](README.zh.md).

## Related projects

- **[Agent Pulse](https://github.com/yigityildiz0/obsidian-agent-pulse)**: watch AI coding agents read and write your vault live, with a floating monitor and graph animations.
- **[Orkestra](https://github.com/yigityildiz0/orkestra)**: a Claude Code skill that routes sub-agent work across Claude, Codex, Gemini and free models.
- **[Galaxy View](https://github.com/Longwind1984/galaxy-view)**: the project Mindscape is based on.

---

<a id="turkce"></a>

# Türkçe

**Obsidian kasanı sinematik bir 3D zihin manzarası olarak keşfet: graf tarzı kontroller ve canlı yapay zekâ ajanı nabızlarıyla.**

> [Galaxy View](https://github.com/Longwind1984/galaxy-view) eklentisine dayanır (yazar: Rick, Longwind1984; MIT). Mindscape; yeni kontroller, ön ayarlar ve ajan entegrasyonu ekleyen bir çataldır (fork).

Notların parlayan düğümlere, bağlantıların ince ışık ipliklerine dönüşür. Kamera, çekirdek Graf görünümünden bildiğin gibi davranır: sürükleyerek kaydır, tekerlekle imlece doğru yaklaş. Bir yerleşim seç (klasörlerin lob olduğu bir beyin, spiral bir gökada, sade açık bir sayfa). İsteğe bağlı [Agent Pulse](https://github.com/yigityildiz0/obsidian-agent-pulse) eklentisiyle yapay zekâ ajanlarının notları okuyup yazarken bağlantılar boyunca akan ışığı da izleyebilirsin.

## Ne yapar?

| | |
|---|---|
| **Kasanın tamamını 3D gör** | Notlar düğüm, bağlantılar kıvrımlı iplik olur; klasörler renk alır. Markdown notları ve `.canvas` tuvalleri desteklenir. |
| **Çekirdek graf gibi gez** | Sol tuşla kaydır, tekerlekle imlece doğru yaklaş, sağ tuşla döndür. Köşede yakınlaştırma, sıfırlama ve yardım düğmeleri bulunur. İstersen döndürme öncelikli düzene geçersin. |
| **On iki ön ayar** | Yeni: Cortex, Synapse, Paper, Ink. Galaxy View'dan: Galaxy, Spiral, Orbits, Deep Field, Nebula, Minimal, Fireworks, Supernova. Üzerine gelince önizler, tıklayınca uygular; kendi ayarını da kaydedebilirsin. |
| **Ajanları iş başında izle** | Agent Pulse açıkken ajanın okuduğu ya da yazdığı her dosya yanar. Ajan başına bir renk, bağlantılar boyunca kayan kuyruklu yıldızlar, halkalar, haleler, ısı parıltısı. |
| **İçinde uç** | Düğüme tıklayıp uç, aramayla atla, otomatik tura (Dolaş) çık ya da iki not seçip aralarındaki en kısa bağlantı yolunda uç. |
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
| Ön ayarlar | 8 | 12: yeni Cortex, Synapse, Paper, Ink |
| Renk grupları | Terimler ve `-` ile dışlama | Ek olarak `OR`, parantez ve `-( ... )` grupları |
| Diller | 6 | Türkçe dahil 12 |
| Ajanlar | yok | Yerel Agent Pulse çizimi |
| Diğer eklentiler | yok | Herkese açık API: `projectNode`, `nodePosition`, `on('select' / 'hover')` |
| Geçiş | | Galaxy View ayarlarını bir kez içe aktarma |

Geri kalan her şey (toplu GPU çizimi, Web Worker yerleşimi, Tag Lens, Canvas desteği, filtreler, mobil kademe, tur, sinematik kamera) Galaxy View'dan gelir.

### Ön ayarlar

| Ön ayar | Görünüm |
|---|---|
| **Cortex** (yeni) | İki yarım küre, klasörler lob olur, yumuşak parlama. *Beyin biçimi* kaydırıcısı ekler |
| **Synapse** (yeni) | Koyu sahne, ince parlak bağlantılar, ajan nabızları için tasarlandı |
| **Paper** (yeni) | Açık sayfa, mürekkep düğümler, parlama yok |
| **Ink** (yeni) | Tek renkli, Obsidian temanı izler |
| Galaxy, Spiral, Orbits, Deep Field, Nebula, Minimal, Fireworks, Supernova | Galaxy View'dan. Kendi ayarlarını **Ön ayarlarım** altında saklarsın |

### Ajan nabızları

Agent Pulse'ı kur ve etkinleştir. Mindscape onu algılar, bu görünümü kendisinin çizeceğini bildirir ve efektleri aynı 3D sahnenin içinde kendisi çizer: haleler, genişleyen halkalar, kıvrımlı bağlantıları kuyruklu izle izleyen kuyruklu yıldızlar, kesikli atlama yayları, takımyıldızı çizgileri, ısı parıltısı ve sinaps çakmaları. Stil (comet, synapse, ripple, constellation, heat, minimal), süre ve yoğunluk Agent Pulse ayarlarından gelir. Görünüm gizliyken nabızlar durur. Sistemde *hareketi azalt* seçiliyse yalnızca durağan bir hale çizilir.

Mindscape, Agent Pulse olmadan da tam çalışır; yalnızca nabız görmezsin.

### Görünümde ayrıca

- **Odak kartı**: bir nota tıklayınca birinci ya da ikinci derece komşuları dışındaki her şey kararır; geri bağlantıları, giden bağlantıları, kısa bir alıntıyı ve *Notu aç* düğmesini içeren bir kart açılır.
- **Rehberli gezinme**: *Dolaş* dikkat çeken ve uzun süredir görülmeyen notların yanından geçer, *İki notu bağla* iki not arasındaki en kısa bağlantı yolunda uçurur, arama seni istediğin nota götürür.
- **Filtre**: göstergedeki bir klasöre tıklayınca gizlenir, üzerine gelince *yalnız* seçeneği çıkar; ad sorgusu da kullanılabilir (`file:`, `path:`, `-terim`, tırnaklı ifadeler).
- **Etiketler**: isteğe bağlı Tag Lens, etiket renkleri ve en sık etiket merkezleri (varsayılan kapalı, kapalıyken maliyeti yok).
- **2D renkleri içe aktar**: çekirdek grafındaki renk gruplarını kullanır (`path:`, `file:`, `tag:`, `-`, `OR`, parantez). İlk açılışta ve düğmeyle çalışır.
- **Kalite kademeleri**: Otomatik, Düşük, Dengeli, Yüksek, En yüksek (ve Mobil benzetimi). Otomatik, ekran kartına göre bir kademe seçer; akıcılık için önce çözünürlüğü, sonra kaliteyi ayarlar. Sahne durunca çizim de durur.
- **Görsel mod**: hep koyu derin uzay ya da açık Obsidian temaları için *Temaya uy*.
- **Diller**: English, 中文, Deutsch, Italiano, Español, Português, Türkçe, Français, 日本語, 한국어, Русский, Polski. Otomatik seçenek Obsidian'ın dilini izler.

<p align="center">
  <img src="docs/assets/turkish.png" alt="Türkçe arayüzlü Mindscape" width="62%" />
</p>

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
| Turu başlat / durdur | Kasada otomatik tur başlatır ya da durdurur |

Komut adları arayüz diline göre yerelleşir.

### Ayarlar

Günlük ince ayarlar (parlama, fizik, görünüm, arka plan, gezinti, tur, filtre, etiketler, ön ayarlar) görünümün içindeki yüzen panelde durur. Kalıcı tercihler **Ayarlar, Mindscape** altındadır:

| Ayar | Not |
|---|---|
| Dil | Otomatik ya da 12 dilden biri |
| İşleme kalitesi | Otomatik, Düşük, Dengeli, Yüksek, En yüksek, Mobil benzetimi |
| Görsel mod | Derin uzay ya da Temaya uy |
| Yetim notlar, çözümsüz bağlantılar, önerilen bağlantılar, yıldız alanı | Aç/kapa düğmeleri |
| Yakınlaştırmaya duyarlı etiketler | Önce büyük merkezler, yaklaştıkça küçük notlar |
| Kontrol düzeni | Graf tarzı ya da Önce döndürme |
| Tıklanan notun çevresinde dön | Uçuş bitince yavaş bir tur |
| Boşta gezinti | Yeni kurulumlarda varsayılan kapalı |
| Galaxy View ayarlarını içe aktar | Yalnızca Galaxy View ayarları varsa görünür |
| Tüm Mindscape ayarlarını sıfırla | Dili ve konum önbelleğini korur |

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

## Gizlilik ve güvenlik

Mindscape **hiç ağ isteği yapmaz** ve **telemetri göndermez**. Obsidian'dan dışarı yalnızca senin tıkladığın bağlantı çıkar (ayarlardaki *İlgili projeler* satırları GitHub'ı tarayıcında açar).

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

## Katkı verenler ve lisans

Mindscape, **[Galaxy View](https://github.com/Longwind1984/galaxy-view) eklentisine dayanır (yazar: Rick, Longwind1984; MIT)**. Çizim motoru, yerleşim, Tag Lens, Canvas desteği ve ilk sekiz ön ayar onun emeğidir. Bu çatal; yukarıda sayılan kontrolleri, ön ayarları, dilleri, API'yi ve ajan entegrasyonunu ekler. Teşekkürler Rick.

Mindscape'i [Yiğit Yıldız](https://github.com/yigityildiz0) sürdürüyor. [MIT Lisansı](LICENSE) ile yayımlanır (telif: Rick ve Yiğit Yıldız). Galaxy View'ın özgün Çince belgeleri [README.zh.md](README.zh.md) olarak saklanıyor.

## İlgili projeler

- **[Agent Pulse](https://github.com/yigityildiz0/obsidian-agent-pulse)**: yapay zekâ kodlama ajanlarının kasanı okuyup yazmasını, yüzen bir izleyici ve graf animasyonlarıyla canlı izle.
- **[Orkestra](https://github.com/yigityildiz0/orkestra)**: alt ajan işini Claude, Codex, Gemini ve ücretsiz modeller arasında yönlendiren bir Claude Code becerisi.
- **[Galaxy View](https://github.com/Longwind1984/galaxy-view)**: Mindscape'in dayandığı proje.
