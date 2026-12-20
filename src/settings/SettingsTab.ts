// 经典 PluginSettingTab（覆写 display）：声明式 getSettingDefinitions 需 1.13.0，我们下限 1.8.7 故用经典 API。
// 为不触碰任何「弃用调用」：内部重绘走私有 render()（而非再调 display()），销毁按钮用 mod-warning 类（而非 setWarning()）。
import { Notice, PluginSettingTab, Setting } from 'obsidian';
import type { App } from 'obsidian';
import type MindscapePlugin from '../main';
import { VIEW_TYPE_MINDSCAPE } from '../constants';
import { GalaxyView } from '../view/GalaxyView';
import { mergeSettings } from '../settings';
import { resolveLang, setLang, t, LANGS } from '../i18n';
import { isControlScheme } from '../interactions/controlScheme';
import { QUALITY_PREFS, type QualityPref } from '../quality/tiers';
import type { LangPref } from '../i18n';

/**
 * 设置页承载「耐久偏好」：语言、画质、视觉模式、显示孤儿/未解析、全部重置。
 * 实时微调（滑杆/风格/配色/巡航）仍在画布上的浮动面板。两者读写同一 settings。
 */
export class GalaxySettingTab extends PluginSettingTab {
	constructor(
		app: App,
		private plugin: MindscapePlugin,
	) {
		super(app, plugin);
	}

	/** 把改动推给所有已打开的星系视图 */
	private eachView(fn: (v: GalaxyView) => void): void {
		for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_MINDSCAPE)) {
			if (leaf.view instanceof GalaxyView) fn(leaf.view);
		}
	}

	/** Galaxy View data.json presence, checked once per open of the tab (async). */
	private galaxyData: boolean | null = null;

	display(): void {
		this.galaxyData = null;
		this.render();
		void this.plugin.hasGalaxyData().then((has) => {
			this.galaxyData = has;
			if (has) this.render();
		});
	}

	/** A "Related projects" row: name + description, with a link button. */
	private linkRow(container: HTMLElement, name: string, desc: string, href: string): void {
		new Setting(container)
			.setName(name)
			.setDesc(desc)
			.addExtraButton((b) => {
				b.setIcon('external-link').setTooltip(t('set.related.open'));
				b.extraSettingsEl.setAttribute('aria-label', `${t('set.related.open')}: ${name}`);
				b.onClick(() => window.open(href, '_blank'));
			})
			.then((row) => {
				row.nameEl.empty();
				row.nameEl.createEl('a', { text: name, href, cls: 'ms-related-link' });
			});
	}

	private render(): void {
		const { containerEl } = this;
		containerEl.empty();
		const s = this.plugin.settings;

		new Setting(containerEl)
			.setName(t('set.language'))
			.setDesc(t('set.language.desc'))
			.addDropdown((d) => {
				d.addOption('auto', t('set.language.auto'));
				for (const l of LANGS) d.addOption(l.code, l.name); // all 12 UI languages (endonyms)
				d.setValue(s.language).onChange(async (v) => {
					s.language = v === 'auto' || LANGS.some((l) => l.code === v) ? (v as LangPref) : 'auto';
					setLang(resolveLang(s.language));
					await this.plugin.saveSettings();
					this.eachView((view) => view.controller?.rebuildPanel());
					new Notice(t('set.langChanged'));
					this.render(); // 用新语言重绘本页
				});
			});

		new Setting(containerEl)
			.setName(t('set.quality'))
			.setDesc(t('set.quality.desc'))
			.addDropdown((d) =>
				d
					.addOption('auto', t('q.auto'))
					.addOption('low', t('q.low'))
					.addOption('balanced', t('q.balanced'))
					.addOption('high', t('q.high'))
					.addOption('ultra', t('q.ultra'))
					.addOption('mobile', t('q.mobile'))
					.setValue(s.qualityOverride)
					.onChange(async (v) => {
						s.qualityOverride = QUALITY_PREFS.includes(v as QualityPref) ? (v as QualityPref) : 'auto';
						await this.plugin.saveSettings();
						this.eachView((view) => view.controller?.syncFromSettings());
					}),
			);

		new Setting(containerEl)
			.setName(t('set.preset'))
			.setDesc(t('set.preset.desc'))
			.addDropdown((d) =>
				d
					.addOption('deep-space', t('set.preset.deepSpace'))
					.addOption('adaptive', t('set.preset.adaptive'))
					.setValue(s.preset)
					.onChange(async (v) => {
						s.preset = v === 'adaptive' ? 'adaptive' : 'deep-space';
						await this.plugin.saveSettings();
						this.eachView((view) => view.controller?.syncFromSettings());
					}),
			);

		new Setting(containerEl)
			.setName(t('set.orphans'))
			.setDesc(t('set.orphans.desc'))
			.addToggle((tg) =>
				tg.setValue(s.showOrphans).onChange(async (v) => {
					s.showOrphans = v;
					await this.plugin.saveSettings();
					this.eachView((view) => view.controller?.syncFromSettings());
				}),
			);

		new Setting(containerEl)
			.setName(t('set.unresolved'))
			.setDesc(t('set.unresolved.desc'))
			.addToggle((tg) =>
				tg.setValue(s.showUnresolved).onChange(async (v) => {
					s.showUnresolved = v;
					await this.plugin.saveSettings();
					this.eachView((view) => view.controller?.syncFromSettings());
				}),
			);

		new Setting(containerEl)
			.setName(t('set.ghostEdges'))
			.setDesc(t('set.ghostEdges.desc'))
			.addToggle((tg) =>
				tg.setValue(s.showGhostEdges).onChange(async (v) => {
					s.showGhostEdges = v;
					await this.plugin.saveSettings();
					this.eachView((view) => view.controller?.syncFromSettings());
				}),
			);

		new Setting(containerEl)
			.setName(t('set.starfield'))
			.setDesc(t('set.starfield.desc'))
			.addToggle((tg) =>
				tg.setValue(s.showStarfield).onChange(async (v) => {
					s.showStarfield = v;
					await this.plugin.saveSettings();
					this.eachView((view) => view.controller?.syncFromSettings());
				}),
			);

		new Setting(containerEl)
			.setName(t('set.adaptiveLabels'))
			.setDesc(t('set.adaptiveLabels.desc'))
			.addToggle((tg) =>
				tg.setValue(s.adaptiveLabels).onChange(async (v) => {
					s.adaptiveLabels = v;
					await this.plugin.saveSettings();
					this.eachView((view) => view.controller?.syncFromSettings());
				}),
			);

		new Setting(containerEl)
			.setName(t('set.reset'))
			.setDesc(t('set.reset.desc'))
			.addButton((b) => {
				b.setButtonText(t('set.reset.cta'));
				b.buttonEl.addClass('mod-warning'); // setWarning() 的免弃用等价：直接加销毁色类
				b.onClick(async () => {
					// mergeSettings 会重新构造全部嵌套对象（避免与 DEFAULT_SETTINGS 共享引用）；
					// 保留语言与暖启动坐标缓存，其余回默认。原地 Object.assign 让已开视图看到更新。
					const fresh = mergeSettings({ language: s.language, positionCache: s.positionCache });
					Object.assign(this.plugin.settings, fresh);
					await this.plugin.saveSettings();
					this.eachView((view) => view.controller?.syncFromSettings());
					this.render();
				});
			});

		new Setting(containerEl).setName(t('set.heading.controls')).setHeading();

		new Setting(containerEl)
			.setName(t('set.controlScheme'))
			.setDesc(t('set.controlScheme.desc'))
			.addDropdown((d) =>
				d
					.addOption('graph', t('set.controlScheme.graph'))
					.addOption('orbit', t('set.controlScheme.orbit'))
					.setValue(s.controlScheme)
					.onChange(async (v) => {
						s.controlScheme = isControlScheme(v) ? v : 'graph';
						await this.plugin.saveSettings();
						this.eachView((view) => view.controller?.syncFromSettings());
					}),
			);

		new Setting(containerEl)
			.setName(t('set.focusOrbit'))
			.setDesc(t('set.focusOrbit.desc'))
			.addToggle((tg) =>
				tg.setValue(s.focusOrbit).onChange(async (v) => {
					s.focusOrbit = v;
					await this.plugin.saveSettings();
				}),
			);

		new Setting(containerEl)
			.setName(t('set.cruise'))
			.setDesc(t('set.cruise.desc'))
			.addToggle((tg) =>
				tg.setValue(s.cruise).onChange(async (v) => {
					s.cruise = v;
					await this.plugin.saveSettings();
					this.eachView((view) => view.controller?.syncFromSettings());
				}),
			);

		if (this.galaxyData) {
			new Setting(containerEl).setName(t('set.heading.import')).setHeading();
			new Setting(containerEl)
				.setName(t('set.import'))
				.setDesc(t('set.import.desc'))
				.addButton((b) =>
					b.setButtonText(t('set.import.cta')).onClick(async () => {
						if (await this.plugin.importGalaxySettings()) this.render();
					}),
				);
		}

		new Setting(containerEl).setName(t('set.related')).setHeading();
		this.linkRow(containerEl, t('set.related.agentPulse'), t('set.related.agentPulse.desc'), 'https://github.com/yigityildiz0/obsidian-agent-pulse');
		this.linkRow(containerEl, t('set.related.orkestra'), t('set.related.orkestra.desc'), 'https://github.com/yigityildiz0/orkestra');
		this.linkRow(containerEl, t('set.related.based'), t('set.related.based.desc'), 'https://github.com/Longwind1984/galaxy-view');
	}
}
