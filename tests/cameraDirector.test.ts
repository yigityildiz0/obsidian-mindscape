import { describe, expect, it, vi } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';

vi.mock('three/examples/jsm/controls/OrbitControls.js', async () => {
	const { Vector3: MockVector3 } = await import('three');
	return {
		OrbitControls: class {
			target = new MockVector3();
			enableDamping = false;
			dampingFactor = 0;
			mouseButtons = { LEFT: 0 };
			touches = {};
			minDistance = 0;
			maxDistance = Infinity;
			listenToKeyEvents(): void {}
			update(): void {}
			dispose(): void {}
		},
	};
});

import { CameraDirector } from '../src/interactions/CameraDirector';

function makeDom(): HTMLElement {
	return {
		tabIndex: -1,
		addEventListener: vi.fn(),
		removeEventListener: vi.fn(),
		focus: vi.fn(),
		addClass: vi.fn(),
		removeClass: vi.fn(),
		ownerDocument: { defaultView: { matchMedia: () => ({ matches: false }) } },
	} as unknown as HTMLElement;
}

function makeDirector(): { camera: PerspectiveCamera; director: CameraDirector } {
	const camera = new PerspectiveCamera(50, 1, 0.1, 10_000);
	camera.position.set(10, 0, 0);
	const director = new CameraDirector(camera, makeDom(), {
		onFlyToSelected: vi.fn(),
		onResetView: vi.fn(),
	});
	director.cruiseEnabled = false;
	return { camera, director };
}

describe('CameraDirector framing', () => {
	const project = (camera: PerspectiveCamera, p: Vector3): Vector3 => {
		camera.lookAt(0, 0, 0);
		camera.updateMatrixWorld();
		return p.clone().project(camera);
	};
	const sideways = new Vector3(0, 0, 20); // the rim of the graph, across the view

	it.each([
		[1.8, 1],
		[0.5, 1], // portrait pane
		[0.95, 0.62], // the panel covers a third of the pane
	])('keeps the whole graph inside the free width (aspect %s, share %s)', (aspect, share) => {
		const { camera, director } = makeDirector();
		camera.aspect = aspect;
		camera.updateProjectionMatrix();
		director.visibleShare = share;
		director.setInitialFraming(new Vector3(0, 0, 0), 20);
		expect(Math.abs(project(camera, sideways).x)).toBeLessThanOrEqual(share);
		expect(Math.abs(project(camera, new Vector3(0, 20, 0)).y)).toBeLessThanOrEqual(1);
	});
});

describe('CameraDirector cross-window clock handling', () => {
	it('reset tween ignores absolute rAF clock offsets and clamps negative frame progress', () => {
		const { camera, director } = makeDirector();
		const start = camera.position.clone();
		const done = vi.fn();
		director.resetView(new Vector3(0, 0, 0), 20, done);

		// 新窗口 timestamp 可比创建 tween 的窗口小很多；负帧间隔不得让相机反向外插。
		director.update(-1_000_000_000, -0.25);
		expect(camera.position.toArray()).toEqual(start.toArray());
		expect(done).not.toHaveBeenCalled();

		// 即使绝对 timestamp 在两个时钟域间大幅跳变，动画仍只按有效帧间隔前进。
		for (let i = 0; i < 12; i++) {
			director.update(i % 2 === 0 ? -1_000_000_000 + i : 1_000_000_000 + i, 0.1);
		}
		expect(done).toHaveBeenCalledTimes(1);
		expect(camera.position.toArray().every(Number.isFinite)).toBe(true);
		expect(camera.position.length()).toBeLessThan(100);
	});

	it('path tween clamps negative progress and completes across timestamp origins', () => {
		const { camera, director } = makeDirector();
		const done = vi.fn();
		director.flyPath([new Vector3(0, 0, 0), new Vector3(100, 0, 0)], 1000, {
			lookMode: 'fixed',
			target: new Vector3(50, 0, 0),
			onDone: done,
		});

		director.update(-500_000, -1);
		expect(camera.position.toArray()).toEqual([0, 0, 0]);
		expect(done).not.toHaveBeenCalled();

		for (let i = 0; i < 10; i++) {
			director.update(i % 2 === 0 ? -500_000 + i : 500_000 + i, 0.1);
		}
		expect(done).toHaveBeenCalledTimes(1);
		expect(camera.position.toArray()).toEqual([100, 0, 0]);
	});

	it('uses uncapped animation time while keeping manual motion on the capped delta', () => {
		const { camera, director } = makeDirector();
		const done = vi.fn();
		director.resetView(new Vector3(0, 0, 0), 20, done);

		// 1.2s tween 必须按 1.2s 实际帧时间完成；第三参仍可把 WASD/物理移动限制到 100ms。
		director.update(1_200, 1.2, 0.1);
		expect(done).toHaveBeenCalledTimes(1);
		expect(camera.position.toArray().every(Number.isFinite)).toBe(true);
	});
});

describe('reduced motion', () => {
	const drift = (setup: (d: CameraDirector) => void) => {
		const { camera, director } = makeDirector();
		setup(director);
		const start = camera.position.clone();
		for (let i = 0; i < 400; i++) director.update(i * 50, 0.05, 0.05);
		return { moved: camera.position.distanceTo(start) > 1e-6, animating: director.animating };
	};

	it('stops the idle cruise and lets the frame loop sleep', () => {
		expect(drift((d) => (d.cruiseEnabled = true))).toEqual({ moved: true, animating: true });
		expect(
			drift((d) => {
				d.cruiseEnabled = true;
				d.reducedMotion = true;
			}),
		).toEqual({ moved: false, animating: false });
	});

	it('still runs the tour the user started', () => {
		expect(
			drift((d) => {
				d.tourActive = true;
				d.reducedMotion = true;
			}).moved,
		).toBe(true);
	});
});

describe('return to the centre after a quiet time', () => {
	const run = (d: CameraDirector, seconds: number) => {
		for (let i = 0; i < seconds * 20; i++) d.update(i * 50, 0.05, 0.05);
	};

	it('waits the chosen seconds, glides back once, then turns', () => {
		const { director } = makeDirector();
		director.cruiseEnabled = true;
		director.resumeDelayMs = 10_000;
		const home = vi.fn(() => {
			director.resetView(new Vector3(), 20, () => director.beginFocusOrbit(null));
			return true;
		});
		director.onResume = home;
		director.flyTo(new Vector3(30, 0, 0), 2); // the user clicked a note
		run(director, 9);
		expect(home).not.toHaveBeenCalled();
		expect(director.isCruising).toBe(false);
		run(director, 4);
		expect(home).toHaveBeenCalledTimes(1);
		expect(director.target.length()).toBeLessThan(1e-6);
		run(director, 5);
		expect(home).toHaveBeenCalledTimes(1);
		expect(director.isCruising).toBe(true);
	});

	it('a click pauses the rotation; "never" leaves the view alone', () => {
		const { camera, director } = makeDirector();
		director.cruiseEnabled = true;
		director.beginFocusOrbit(null);
		run(director, 1);
		expect(director.isCruising).toBe(true);
		director.pause();
		director.resumeDelayMs = Infinity;
		const at = camera.position.clone();
		run(director, 120);
		expect(camera.position.distanceTo(at)).toBe(0);
		expect(director.animating).toBe(false);
		expect(director.waitMs).toBe(Infinity);
	});

	it('time spent asleep counts, and a click while asleep starts over', () => {
		const { director } = makeDirector();
		director.cruiseEnabled = true;
		director.resumeDelayMs = 6000;
		director.noteSleep(1000);
		director.noteWake(8000);
		expect(director.waitMs).toBe(0);
		director.pause();
		director.noteSleep(9000);
		director.pause();
		director.noteWake(20_000);
		expect(director.waitMs).toBe(6000);
	});

	it.each(['auto', 'vertical', 'horizontal', 'diagonal'] as const)('%s starts from where the camera is, without a jump', (mode) => {
		const { camera, director } = makeDirector();
		camera.position.set(60, 35, 70);
		director.cruiseEnabled = true;
		director.cruiseMode = mode;
		director.beginFocusOrbit(null);
		const at = camera.position.clone();
		director.update(0, 0.016, 0.016);
		expect(director.isCruising).toBe(true);
		expect(camera.position.distanceTo(at)).toBeLessThan(0.5);
	});
});

describe('cruise rotation modes', () => {
	for (const mode of ['horizontal', 'horizontal-rev', 'vertical', 'diagonal', 'auto'] as const) {
		it(`${mode} orbits smoothly without NaN or gimbal pole flips`, () => {
			const { camera, director } = makeDirector();
			camera.position.set(100, 30, 40);
			director.cruiseEnabled = true;
			director.cruiseMode = mode;
			director.cruiseSpeed = 2;
			const start = camera.position.clone();
			for (let i = 0; i < 600; i++) {
				director.update(i * 50, 0.05, 0.05);
				expect(camera.position.toArray().every(Number.isFinite)).toBe(true);
				const dir = camera.position.clone().normalize();
				expect(Math.abs(dir.y)).toBeLessThan(0.995);
			}
			expect(camera.position.distanceTo(start)).toBeGreaterThan(10);
		});
	}

	it('horizontal-rev rotates opposite to horizontal', () => {
		const run = (mode: 'horizontal' | 'horizontal-rev') => {
			const { camera, director } = makeDirector();
			camera.position.set(0, 10, 100);
			director.cruiseEnabled = true;
			director.cruiseMode = mode;
			director.cruiseSpeed = 2;
			for (let i = 0; i < 200; i++) director.update(i * 50, 0.05, 0.05);
			return camera.position.x;
		};
		expect(Math.sign(run('horizontal-rev'))).toBe(-Math.sign(run('horizontal')));
	});

	it('smoothly orbits around a resolved pivot node across auto and horizontal modes', () => {
		const pivot = new Vector3(120, -40, 80);
		for (const mode of ['horizontal', 'auto'] as const) {
			const { camera, director } = makeDirector();
			camera.position.set(100, 30, 40);
			director.cruiseEnabled = true;
			director.cruiseMode = mode;
			director.cruiseSpeed = 2;
			director.resolvePivot = (out) => {
				out.copy(pivot);
				return true;
			};
			for (let i = 0; i < 300; i++) {
				director.update(i * 50, 0.05, 0.05);
				expect(camera.position.toArray().every(Number.isFinite)).toBe(true);
			}
			expect(director.target.distanceTo(pivot)).toBeLessThan(0.5);
		}
	});
});
