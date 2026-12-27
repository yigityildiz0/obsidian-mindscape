// One description of the page, two ways to draw it: Obsidian 1.13+ reads getSettingDefinitions() (and finds the
// options in its settings search); older versions (our minimum is 1.8.7) call display(), which draws the same rows.
import { Notice, PluginSettingTab, Setting } from 'obsidian';
import type { App, ExtraButtonComponent, SettingDefinitionGroup, SettingDefinitionItem, SettingDefinitionRender } from 'obsidian';
import type MindscapePlugin from '../main';
import { VIEW_TYPE_MINDSCAPE } from '../constants';
import { GalaxyView } from '../view/GalaxyView';
import type { GalaxySettings } from '../settings';
import { CRUISE_MODES, CRUISE_PIVOTS, DEFAULT_SETTINGS, LABEL_MODES, LABEL_SCALE, RESUME_DELAY, THEME_MODES, formatBytes, resetSettings } from '../settings';
import { resolveLang, setLang, t, LANGS } from '../i18n';
import type { LangPref } from '../i18n';

type KeysOf<T> = { [K in keyof GalaxySettings]: GalaxySettings[K] extends T ? K : never }[keyof GalaxySettings];
type ChoiceKey = 'language' | 'openIn' | 'preset' | 'qualityOverride' | 'motion' | 'controlScheme' | 'themeMode' | 'cruiseMode' | 'cruisePivot' | 'labelMode';

/** The reset button asks for a second click within this time. */
const CONFIRM_MS = 4000;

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

	getSettingDefinitions(): SettingDefinitionItem[] {
		this.checkGalaxyData();
		return this.page();
	}

	/** Obsidian before 1.13 only. */
	display(): void {
		this.checkGalaxyData();
		this.draw();
	}

	private draw(): void {
		this.containerEl.empty();
		const drawRow = (row: SettingDefinitionRender) => row.render(new Setting(this.containerEl), undefined as never);
		for (const item of this.page()) {
			if (!('items' in item)) {
				drawRow(item as SettingDefinitionRender);
				continue;
			}
			if (item.heading) new Setting(this.containerEl).setName(item.heading).setHeading();
			for (const row of item.items ?? []) drawRow(row as SettingDefinitionRender);
		}
	}

	hide(): void {
		this.galaxyData = null; // look again the next time the page opens
		super.hide();
	}

	private checkGalaxyData(): void {
		if (this.galaxyData !== null) return;
		this.galaxyData = false;
		void this.plugin.hasGalaxyData().then((has) => {
			if (!has) return;
			this.galaxyData = true;
			this.redraw();
		});
	}

	/** After a change to the rows themselves (language, reset, import row). */
	private redraw(): void {
		const tab = this as { update?: () => void };
		if (tab.update) tab.update();
		else this.draw();
	}

	private row(name: string, desc: string, build: (row: Setting) => void): SettingDefinitionRender {
		return { name, desc, render: (row) => {
			row.settingEl.addClass('ms-setting');
			build(row.setName(name).setDesc(desc));
		} };
	}

	/** A "Related projects" row: name + description, with a link button. */
	private linkRow(name: string, desc: string, href: string): SettingDefinitionRender {
		return this.row(name, desc, (row) => {
			row.addExtraButton((b) => {
				b.setIcon('external-link').setTooltip(t('set.related.open'));
				b.extraSettingsEl.setAttribute('aria-label', `${t('set.related.open')}: ${name}`);
				b.onClick(() => window.open(href, '_blank'));
			});
			row.nameEl.empty();
			row.nameEl.createEl('a', { text: name, href, cls: 'ms-related-link' });
		});
	}

	/** Save, then push the change to every open view. */
	private async commit(): Promise<void> {
		await this.plugin.saveSettings();
		this.eachView((v) => v.controller?.syncFromSettings());
	}

	/** Small "restore default" button of one row; hidden while the row already has its default. */
	private addReset(row: Setting, isDefault: () => boolean, restore: () => void): () => void {
		let button: ExtraButtonComponent | null = null;
		const refresh = () => button?.extraSettingsEl.toggleClass('is-default', isDefault());
		row.addExtraButton((b) => {
			button = b;
			b.setIcon('rotate-ccw').setTooltip(t('set.restoreDefault')).onClick(restore);
			b.extraSettingsEl.addClass('ms-setting-reset');
		});
		refresh();
		return refresh;
	}

	private toggle(key: KeysOf<boolean>, name: string, desc: string): SettingDefinitionRender {
		return this.row(name, desc, (row) => {
			const s = this.plugin.settings;
			let refresh = () => {};
			row.addToggle((tg) => {
				tg.setValue(s[key]).onChange((v) => {
					s[key] = v;
					refresh();
					void this.commit();
				});
				refresh = this.addReset(row, () => s[key] === DEFAULT_SETTINGS[key], () => {
					tg.setValue(DEFAULT_SETTINGS[key]);
				});
			});
		});
	}

	private choice<K extends ChoiceKey>(
		key: K,
		name: string,
		desc: string,
		options: readonly (readonly [GalaxySettings[K], string])[],
		after: () => Promise<void> = () => this.commit(),
	): SettingDefinitionRender {
		return this.row(name, desc, (row) => {
			const s = this.plugin.settings;
			let refresh = () => {};
			row.addDropdown((d) => {
				for (const [value, label] of options) d.addOption(value, label);
				const apply = (v: string) => {
					const picked = options.find(([value]) => value === v);
					if (!picked) return;
					s[key] = picked[0];
					refresh();
					void after();
				};
				d.setValue(s[key]).onChange(apply);
				refresh = this.addReset(row, () => s[key] === DEFAULT_SETTINGS[key], () => {
					d.setValue(DEFAULT_SETTINGS[key]);
					apply(DEFAULT_SETTINGS[key]);
				});
			});
		});
	}

	private labelSize(): SettingDefinitionRender {
		return this.row(t('set.labelScale'), t('set.labelScale.desc'), (row) => {
			const s = this.plugin.settings;
			let refresh = () => {};
			row.addSlider((sl) => {
				sl.setLimits(LABEL_SCALE.min, LABEL_SCALE.max, LABEL_SCALE.step)
					.setValue(s.labelScale)
					.onChange((v) => {
						s.labelScale = v;
						refresh();
						void this.commit();
					});
				refresh = this.addReset(row, () => s.labelScale === DEFAULT_SETTINGS.labelScale, () => {
					sl.setValue(DEFAULT_SETTINGS.labelScale);
				});
			});
		});
	}

	private resetRow(): SettingDefinitionRender {
		return this.row(t('set.reset'), t('set.reset.desc'), (row) => {
			row.addButton((b) => {
				let armedUntil = 0;
				b.setButtonText(t('set.reset.cta'));
				b.buttonEl.addClass('mod-warning'); // setWarning() 的免弃用等价：直接加销毁色类
				b.onClick(() => {
					if (Date.now() > armedUntil) {
						armedUntil = Date.now() + CONFIRM_MS;
						b.setButtonText(t('set.reset.confirm'));
						window.setTimeout(() => {
							b.setButtonText(t('set.reset.cta'));
						}, CONFIRM_MS);
						return;
					}
					// 原地 Object.assign 让已开视图看到更新
					Object.assign(this.plugin.settings, resetSettings(this.plugin.settings));
					void this.plugin.saveSettings();
					this.eachView((view) => {
						view.controller?.reloadSettings();
					});
					this.redraw();
				});
			});
		});
	}

	private importRow(): SettingDefinitionRender {
		return this.row(t('set.import'), t('set.import.desc'), (row) => {
			row.addButton((b) =>
				b.setButtonText(t('set.import.cta')).onClick(() => {
					void this.plugin.importGalaxySettings().then((done) => {
						if (done) this.redraw();
					});
				}),
			);
		});
	}

	private tintRow(): SettingDefinitionRender {
		return this.row(t('theme.tint'), t('theme.tint.desc'), (row) => {
			const s = this.plugin.settings;
			let refresh = () => {};
			row.addColorPicker((cp) => {
				cp.setValue(s.themeTint).onChange((v) => {
					s.themeTint = v.toLowerCase();
					refresh();
					void this.commit();
				});
				refresh = this.addReset(row, () => s.themeTint === DEFAULT_SETTINGS.themeTint, () => {
					cp.setValue(DEFAULT_SETTINGS.themeTint);
					s.themeTint = DEFAULT_SETTINGS.themeTint;
					refresh();
					void this.commit();
				});
			});
		});
	}

	private pivotNodeRow(): SettingDefinitionRender {
		return this.row(t('cruise.pivotNode'), t('cruise.pivotNode.desc'), (row) => {
			const s = this.plugin.settings;
			let refresh = () => {};
			row.addText((tx) => {
				tx.setPlaceholder(t('cruise.pivotNode.placeholder'))
					.setValue(s.cruisePivotNode)
					.onChange((v) => {
						s.cruisePivotNode = v.trim();
						refresh();
						void this.commit();
					});
				refresh = this.addReset(row, () => s.cruisePivotNode === DEFAULT_SETTINGS.cruisePivotNode, () => {
					tx.setValue(DEFAULT_SETTINGS.cruisePivotNode);
					s.cruisePivotNode = DEFAULT_SETTINGS.cruisePivotNode;
					refresh();
					void this.commit();
				});
			});
		});
	}

	/** Quiet time before the view glides back to its centre and turns again. */
	private resumeRow(): SettingDefinitionRender {
		return this.row(t('centre.resume'), t('centre.resume.desc'), (row) => {
			const s = this.plugin.settings;
			const text = (v: number) => (v >= RESUME_DELAY.never ? t('centre.resume.never') : t('centre.resume.value', { n: v }));
			const val = row.controlEl.createSpan({ cls: 'ms-setting-val', text: text(s.resumeDelayS) });
			let refresh = () => {};
			row.addSlider((sl) => {
				sl.setLimits(RESUME_DELAY.min, RESUME_DELAY.never, RESUME_DELAY.step)
					.setValue(s.resumeDelayS)
					.onChange((v) => {
						s.resumeDelayS = v;
						val.setText(text(v));
						refresh();
						void this.commit();
					});
				refresh = this.addReset(row, () => s.resumeDelayS === DEFAULT_SETTINGS.resumeDelayS, () => {
					sl.setValue(DEFAULT_SETTINGS.resumeDelayS);
					val.setText(text(DEFAULT_SETTINGS.resumeDelayS));
				});
			});
		});
	}

	private cruiseSpeedRow(): SettingDefinitionRender {
		return this.row(t('slider.cruise.speed'), t('set.cruiseSpeed.desc'), (row) => {
			const s = this.plugin.settings;
			const val = row.controlEl.createSpan({ cls: 'ms-setting-val', text: `${s.cruiseSpeed.toFixed(1)}×` });
			let refresh = () => {};
			row.addSlider((sl) => {
				sl.setLimits(0.1, 4, 0.1)
					.setValue(s.cruiseSpeed)
					.onChange((v) => {
						s.cruiseSpeed = Number(v.toFixed(1));
						val.setText(`${s.cruiseSpeed.toFixed(1)}×`);
						refresh();
						void this.commit();
					});
				refresh = this.addReset(row, () => s.cruiseSpeed === DEFAULT_SETTINGS.cruiseSpeed, () => {
					sl.setValue(DEFAULT_SETTINGS.cruiseSpeed);
					val.setText(`${DEFAULT_SETTINGS.cruiseSpeed.toFixed(1)}×`);
				});
			});
		});
	}

	private cacheRow(): SettingDefinitionRender {
		const cache = this.plugin.settings.positionCache;
		const entries = Object.keys(cache).length;
		const bytes = entries === 0 ? 0 : new TextEncoder().encode(JSON.stringify(cache)).length;
		return this.row(t('cache.title'), t('cache.size', { size: formatBytes(bytes), n: entries }), (row) => {
			row.addButton((b) => {
				let armedUntil = 0;
				b.setButtonText(t('cache.clear'));
				b.onClick(() => {
					if (Date.now() > armedUntil) {
						armedUntil = Date.now() + CONFIRM_MS;
						b.setButtonText(t('cache.clearConfirm'));
						window.setTimeout(() => {
							if (Date.now() >= armedUntil) b.setButtonText(t('cache.clear'));
						}, CONFIRM_MS);
						return;
					}
					this.plugin.settings.positionCache = {};
					void this.plugin.saveSettings();
					this.eachView((v) => v.controller?.clearPositionCache());
					this.redraw();
				});
			});
		});
	}

	private page(): (SettingDefinitionRender | SettingDefinitionGroup)[] {
		const group = (heading: string, items: SettingDefinitionRender[]): SettingDefinitionGroup => ({ type: 'group', heading, items });
		const themeLabels: Record<(typeof THEME_MODES)[number], Parameters<typeof t>[0]> = {
			'soft-dark': 'theme.mode.softDark',
			oled: 'theme.mode.oled',
			light: 'theme.mode.light',
			'tinted-light': 'theme.mode.tintedLight',
		};
		return [
			// general options stay at the top without a heading (Obsidian plugin guidelines)
			this.choice<'language'>(
				'language',
				t('set.language'),
				t('set.language.desc'),
				[['auto', t('set.language.auto')], ...LANGS.map((l): [LangPref, string] => [l.code, l.name])],
				async () => {
					setLang(resolveLang(this.plugin.settings.language));
					await this.plugin.saveSettings();
					this.eachView((view) => view.controller?.refreshLanguage());
					new Notice(t('set.langChanged'));
					this.redraw(); // 用新语言重绘本页
				},
			),
			this.choice<'openIn'>('openIn', t('set.openIn'), t('set.openIn.desc'), [
				['tab', t('set.openIn.tab')],
				['split', t('set.openIn.split')],
				['window', t('set.openIn.window')],
			]),
			this.toggle('followActive', t('set.follow'), t('set.follow.desc')),
			group(t('set.heading.display'), [
				this.choice<'themeMode'>(
					'themeMode',
					t('theme.title'),
					t('theme.desc'),
					THEME_MODES.map((m) => [m, t(themeLabels[m])] as const),
					async () => {
						await this.commit();
						this.redraw();
					},
				),
				...(this.plugin.settings.themeMode === 'soft-dark' || this.plugin.settings.themeMode === 'tinted-light'
					? [this.tintRow()]
					: []),
				this.toggle('showStarfield', t('set.starfield'), t('set.starfield.desc')),
				this.choice('labelMode', t('panel.sec.labels'), t('set.adaptiveLabels.desc'), LABEL_MODES.map((m) => [m, t(`labels.${m}`)] as const)),
				this.labelSize(),
			]),
			group(t('set.heading.motion'), [
				this.toggle('cruise', t('set.cruise'), t('set.cruise.desc')),
				this.choice<'cruiseMode'>(
					'cruiseMode',
					t('cruise.mode'),
					t('cruise.mode.desc'),
					CRUISE_MODES.map((m) => [m, t(`cruise.mode.${m}`)] as const),
				),
				this.choice<'cruisePivot'>(
					'cruisePivot',
					t('cruise.pivot'),
					t('cruise.pivot.desc'),
					CRUISE_PIVOTS.map((m) => [m, t(`cruise.pivot.${m}`)] as const),
					async () => {
						await this.commit();
						this.redraw();
					},
				),
				...(this.plugin.settings.cruisePivot === 'node' ? [this.pivotNodeRow()] : []),
				this.resumeRow(),
				this.cruiseSpeedRow(),
				this.toggle('pinHalo', t('centre.halo'), t('cruise.pivotNode')),
				this.toggle('focusOrbit', t('set.focusOrbit'), t('set.focusOrbit.desc')),
				this.choice<'motion'>('motion', t('set.motion'), t('set.motion.desc'), [
					['auto', t('set.motion.auto')],
					['reduced', t('set.motion.reduced')],
					['full', t('set.motion.full')],
				]),
				this.toggle('linkFlow', t('set.flow'), t('set.flow.desc')),
			]),
			group(t('set.heading.quality'), [
				this.choice<'qualityOverride'>('qualityOverride', t('set.quality'), t('set.quality.desc'), [
					['auto', t('q.auto')],
					['low', t('q.low')],
					['balanced', t('q.balanced')],
					['high', t('q.high')],
					['ultra', t('q.ultra')],
					['mobile', t('q.mobile')],
				]),
			]),
			group(t('set.heading.graph'), [
				this.toggle('showOrphans', t('set.orphans'), t('set.orphans.desc')),
				this.toggle('showUnresolved', t('set.unresolved'), t('set.unresolved.desc')),
				this.toggle('showTags', t('set.tags'), t('set.tags.desc')),
				this.toggle('showGhostEdges', t('set.ghostEdges'), t('set.ghostEdges.desc')),
			]),
			group(t('set.heading.controls'), [
				this.choice<'controlScheme'>('controlScheme', t('set.controlScheme'), t('set.controlScheme.desc'), [
					['graph', t('set.controlScheme.graph')],
					['orbit', t('set.controlScheme.orbit')],
				]),
			]),
			group(t('set.heading.data'), [
				this.cacheRow(),
				...(this.galaxyData ? [this.importRow()] : []),
				this.resetRow(),
			]),
			group(t('set.related'), [
				this.linkRow(t('set.related.agentPulse'), t('set.related.agentPulse.desc'), 'https://github.com/yigityildiz0/obsidian-agent-pulse'),
				this.linkRow(t('set.related.orkestra'), t('set.related.orkestra.desc'), 'https://github.com/yigityildiz0/orkestra'),
				this.linkRow(t('set.related.based'), t('set.related.based.desc'), 'https://github.com/Longwind1984/galaxy-view'),
			]),
		];
	}
}
