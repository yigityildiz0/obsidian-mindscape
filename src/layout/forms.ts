import type { ClusterPlan } from './clusters';
import { blossom, compass, core, curtains, nerve, timeline, wave } from './forms/classic';
import { bridges, circuit, crystal, isles, mandala, vortex } from './forms/more';
import { balance, Kit, type FormInput, type Sculpture } from './forms/kit';

export { Strokes, TWIG_POINTS } from './forms/kit';
export type { FormInput, Sculpture } from './forms/kit';

/**
 * Forms: looks that arrange the notes as one composition instead of letting forces decide.
 * They grow from the cluster plan, so the structure of the vault stays readable whatever it is about.
 */
const BUILDERS = {
	reactor: core,
	nerve,
	stream: timeline,
	wave,
	compass,
	ribbon: curtains,
	bloom: blossom,
	circuit,
	isles,
	vortex,
	bridges,
	mandala,
	crystal,
} as const;

/** How many full-strength lines may cross one part of the picture before it is turned down. */
const LIGHT: Partial<Record<keyof typeof BUILDERS, number>> = { nerve: 1.5, stream: 1.7, bloom: 2, bridges: 1.6, mandala: 1.5, vortex: 1, wave: 1.7, ribbon: 1.25 };

export type FormId = 'none' | keyof typeof BUILDERS;
export const FORMS: readonly FormId[] = ['none', ...(Object.keys(BUILDERS) as (keyof typeof BUILDERS)[])];

/** The middle note stands at the origin: that is where the view pins it and what it turns around. */
function recentre({ centre, targets, out }: Kit): void {
	const c = [targets[centre * 3]!, targets[centre * 3 + 1]!, targets[centre * 3 + 2]!];
	if (c.every((v) => v === 0)) return;
	for (const list of [targets, out.twigs, ...out.stems, ...out.accents, out.fibres.pos, out.decor.pos, out.dots.pos]) for (let i = 0; i < list.length; i++) list[i]! -= c[i % 3]!;
}

/**
 * Places for every note (written into `plan.targets` and `plan.anchors`) and the strokes around them.
 * Pure and deterministic: the same vault with the same memory always gives the same picture.
 */
export function buildForm(input: FormInput & { form: FormId }, plan: ClusterPlan): Sculpture {
	const kit = new Kit(input, plan);
	if (input.form === 'none' || kit.order.length === 0) kit.nest(kit.R * 0.3);
	else {
		BUILDERS[input.form](kit);
		balance([kit.out.fibres, kit.out.decor], kit.R, LIGHT[input.form] ?? 2.6);
	}
	// every stem runs from the middle note to the main note, whatever curve it takes
	kit.out.stems.forEach((stem, k) => {
		stem.set(kit.at(kit.centre), 0);
		stem.set(kit.at(kit.hub(k)), stem.length - 3);
	});
	recentre(kit);
	plan.targets = kit.targets;
	plan.hubs.forEach((h, k) => plan.anchors.set(kit.at(h), k * 3));
	return kit.out;
}
