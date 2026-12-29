/** The effects on the real stage and arena, frozen at an age, all on one sheet, or over and over. See the query below. */
import { CapsuleGeometry, Mesh, Object3D, Vector3 } from 'three';
import type { ArenaMood, FxKind, Graphics, GraphicsPreset, StageStats } from '../core/contracts';
import type { FighterId, FighterState, MatchState } from '../core/types';
import { PRESETS } from '../core/settings';
import { createArena } from '../render/arena';
import { MOODS } from '../render/arena/moods';
import { loadSurfaces } from '../render/arena/surfaces';
import { createCameraRig } from '../render/cameraRig';
import { createFx } from '../render/fx';
import { createStage } from '../render/stage';
import { toonMaterial } from '../render/toon';

declare global {
  interface Window {
    __ready?: boolean;
    __stats?: StageStats;
    __programs?: number;
  }
}

/** `worst`: the heaviest honest moment at once. `none`: the same picture without effects, to measure against. */
type Show = FxKind | 'all' | 'worst' | 'none';

const KINDS: readonly FxKind[] = [
  'impactLight', 'impactHeavy', 'spark', 'slash', 'guard', 'perfect', 'slip', 'gears',
  'chips', 'splash', 'blast', 'ring', 'dust', 'steam', 'ember',
];
const WORST: readonly FxKind[] = ['impactHeavy', 'chips', 'splash', 'ember'];
const STEP = 1 / 60;

const params = new URLSearchParams(location.search);
const pick = <T extends string>(name: string, values: readonly T[], fallback: T): T =>
  values.find((value) => value === params.get(name)) ?? fallback;
const number = (name: string, fallback: number): number => {
  const value = Number(params.get(name) ?? fallback);
  return Number.isFinite(value) ? value : fallback;
};
const list = <T>(name: string, read: (word: string) => T, fallback: readonly T[]): readonly T[] =>
  params.get(name)?.split(',').map(read) ?? fallback;

const show = pick<Show>('kind', [...KINDS, 'all', 'worst', 'none'], params.get('trail') === '1' ? 'none' : 'all');
const shown: readonly FxKind[] = show === 'all' ? KINDS : show === 'worst' ? WORST : show === 'none' ? [] : [show];
const age = number('age', 0.05);
const scale = number('scale', 1);
const colorParam = params.get('color');
const color = colorParam === null ? undefined : Number.parseInt(colorParam, 16);
const mood: ArenaMood = pick('mood', MOODS, 'dusk');
const cam = pick('cam', ['fight', 'close'], show === 'worst' || params.get('sheet') === '1' ? 'close' : 'fight');
const sheet = params.get('sheet') === '1';
const swinging = params.get('trail') === '1' || show === 'worst';
const playing = params.get('play') === '1';
const showStats = params.get('stats') === '1';
const bare = params.get('arena') === '0';

/** A preset, with any single setting of it given on top. */
function chosenGraphics(): Graphics {
  const preset: GraphicsPreset = pick('gfx', ['low', 'medium', 'high', 'ultra'], 'high');
  const g: Graphics = { ...PRESETS[preset] };
  g.resolution = number('resolution', g.resolution);
  g.adaptive = pick('adaptive', ['0', '1'], '0') === '1';
  g.reflections = pick('reflections', ['off', 'low', 'medium', 'high'], g.reflections);
  g.shadows = pick('shadows', ['low', 'medium', 'high'], g.shadows);
  g.glow = pick('glow', ['off', 'low', 'high'], g.glow);
  g.smoothing = pick('smoothing', ['off', 'filter', 'x2', 'x4'], g.smoothing);
  g.materials = pick('materials', ['plain', 'detailed'], g.materials);
  g.particles = pick('particles', ['few', 'many'], g.particles);
  return g;
}

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const stage = createStage(canvas);
const arena = bare ? null : createArena(stage, await loadSurfaces());
arena?.setMood(mood, mood === 'dusk' ? 0 : 1);
const fx = createFx(stage.scene);
const rig = createCameraRig(stage.camera);
const graphics = chosenGraphics();
window.addEventListener('resize', () => stage.resize());
stage.setGraphics(graphics);
stage.setAutoScale(false);
fx.setAmount(graphics.particles);

/** The middle of a puddle near the court's middle, or the middle of the court. */
function puddle(): Vector3 {
  for (let r = 0; r < 9; r += 0.5) {
    for (let k = 0; k < 24; k++) {
      const x = Math.cos((k / 24) * Math.PI * 2) * r;
      const z = Math.sin((k / 24) * Math.PI * 2) * r;
      const wet = arena ? Math.min(arena.wetness(x, z), arena.wetness(x + 0.3, z), arena.wetness(x, z + 0.3), arena.wetness(x - 0.3, z - 0.3)) : 0;
      if (wet > 0.9) return new Vector3(x, 0, z);
    }
  }
  return new Vector3();
}

const inWater = params.get('puddle') === '1' || show === 'splash' || show === 'worst';
const middle = inWater ? puddle() : new Vector3();
/** Towards the sunset, and across it: the two stand side by side as seen from the close camera. */
const sunward = new Vector3(-6, 0, 5).normalize();
const axis = new Vector3(-sunward.z, 0, sunward.x);

const stood = [middle.clone().addScaledVector(axis, -0.75), middle.clone().addScaledVector(axis, 0.75)] as const;
for (const [i, tint] of [0x1f8a8c, 0xd6402f].entries()) {
  const capsule = new Mesh(new CapsuleGeometry(0.3, 1.05, 4, 16), toonMaterial({ color: tint }));
  capsule.position.copy(stood[i]!).setY(0.82);
  capsule.castShadow = true;
  stage.scene.add(capsule);
  stage.contacts[i]!.set(stood[i]!.x, 0, stood[i]!.z, 0.8);
  stage.casters[i]!.set(stood[i]!.x, 0.9, stood[i]!.z, 1.1);
}

function fighter(id: FighterId, at: Vector3): FighterState {
  return {
    id, controller: 'cpu', x: at.x, y: 0, z: at.z, vx: 0, vy: 0, vz: 0, facing: 0,
    hp: 1000, maxHp: 1000, meter: 0, guardStamina: 100, heat: 0, overheat: 0, action: 'idle', actionTick: 0,
    move: null, comboHits: 0, specialCooldown: 0, dashCooldown: 0, invulnerable: 0, stepSide: 1, own: 0, seeds: 0, rooted: 0, fallen: 0, partner: null, tagWait: 0, doubleX: 0, doubleZ: 0, doubleFacing: 0, doubleTicks: 0, slips: 2,
  };
}
const match: MatchState = {
  config: { fighters: ['tamsin', 'juno'], controllers: ['cpu', 'cpu'], roundsToWin: 2, roundSeconds: 90, seed: 1 },
  tick: 0, phase: 'fight', phaseTick: 0, round: 1, wins: [0, 0], timer: 5400,
  fighters: [fighter('tamsin', stood[0]), fighter('juno', stood[1])],
  projectiles: [], ult: null, hitStop: 0, winner: null, rng: 1,
};

/** Where a blow lands on the one standing on the right, at chest height. */
const chest = stood[1].clone().addScaledVector(axis, -0.32).addScaledVector(sunward, -0.15).setY(1.2);
const feet = stood[1].clone().addScaledVector(axis, -0.1).setY(0.05);
const forward = axis.clone().setY(0.2).normalize();
const rebound = axis.clone().multiplyScalar(-0.5).setY(1).normalize();

function burst(kind: FxKind): void {
  let at = chest;
  let dir = forward;
  if (kind === 'dust' || kind === 'ring') at = feet;
  else if (kind === 'chips') [at, dir] = [feet, rebound];
  else if (kind === 'splash') at = middle;
  else if (kind === 'blast') at = middle.clone().setY(1);
  else if (kind === 'slip') at = stood[1].clone().addScaledVector(sunward, -0.4).setY(1);
  fx.burst(kind, at, { dir, color, scale });
  if (kind === 'splash') arena?.ripple(at.x, at.z, 1);
}

/** Two arms that swing a blade and a fist through an arc in a quarter of a second. */
const arms = [0x9ff4ee, 0xff7a45].map((tint, i) => {
  const arm = new Object3D();
  const tip = new Object3D();
  const base = new Object3D();
  tip.position.set(0, i ? 0.75 : 1.15, 0);
  base.position.set(0, i ? 0.4 : 0.35, 0);
  arm.add(tip, base);
  arm.position.copy(stood[i]!).addScaledVector(sunward, -0.35).setY(1.2);
  stage.scene.add(arm);
  return { arm, tip, base, tint, turn: i ? -1 : 1 };
});
const towards = Math.atan2(sunward.x, sunward.z);
function swing(time: number): void {
  if (!swinging) return;
  arms.forEach(({ arm, tip, base, tint, turn }, i) => {
    const t = Math.min(1, time / 0.22);
    arm.rotation.set(0, towards, turn * (1.4 - (1 - (1 - t) ** 2) * 3.6), 'YXZ');
    arm.updateMatrixWorld(true);
    fx.trail(i as 0 | 1, tip, base, time < 0.22, color ?? tint);
  });
}

const eye = chest.clone().addScaledVector(axis, -0.25).addScaledVector(sunward, -number('distance', 4.2)).setY(number('height', 1.7));
if (cam === 'close') rig.setShot({ position: eye, target: chest.clone().addScaledVector(axis, -0.25).setY(1), fov: 45, roll: 0 });
else for (let i = 0; i < 120; i++) rig.follow(match, match, 1, STEP, 0);

arena?.update(0, 0);
arena?.photograph();

let time = 0;
/** One tick of the effects and the arena. */
function tick(dt: number): void {
  time += dt;
  swing(time);
  fx.update(dt);
  arena?.update(dt, time);
}

/** Bursts and runs to this age, in steps of a sixtieth. */
function reach(kinds: readonly FxKind[], seconds: number): void {
  fx.clear();
  time = 0;
  swing(0);
  for (const kind of kinds) burst(kind);
  const steps = Math.max(1, Math.round(seconds / STEP));
  for (let i = 0; i < steps; i++) tick(STEP);
}

/** Every chosen kind in a row of its own at every age, drawn into one picture. `kinds=` and `ages=` choose. */
function drawSheet(): void {
  const kinds = list('kinds', (word) => word as FxKind, shown);
  const ages = list('ages', Number, [0.03, 0.1, 0.2, 0.45]);
  const out = document.body.appendChild(document.createElement('canvas'));
  out.width = window.innerWidth;
  out.height = window.innerHeight;
  const ctx = out.getContext('2d')!;
  const columns = number('columns', 1) * ages.length;
  const rows = Math.ceil((kinds.length * ages.length) / columns);
  const w = out.width / columns;
  const h = out.height / rows;
  // The middle of the frame, in the cell's own shape.
  const crop = number('crop', 0.8);
  ctx.font = '13px monospace';
  kinds.forEach((kind, k) => {
    ages.forEach((each, a) => {
      reach([kind], each);
      stage.render(0);
      const cell = k * ages.length + a;
      const x = (cell % columns) * w;
      const y = Math.floor(cell / columns) * h;
      const sh = canvas.height * crop;
      const sw = Math.min(canvas.width, (sh * w) / h);
      ctx.drawImage(canvas, (canvas.width - sw) / 2, (canvas.height - sh) / 2, sw, sh, x, y, w - 2, h - 2);
      ctx.fillStyle = '#000';
      ctx.fillRect(x, y, ctx.measureText(`${kind} ${each}`).width + 8, 17);
      ctx.fillStyle = '#fff';
      ctx.fillText(`${kind} ${each}`, x + 4, y + 13);
    });
  });
}

const statsText = showStats ? document.body.appendChild(document.createElement('div')) : null;
if (statsText) statsText.id = 'stats';
let last = performance.now();
let elapsed = 0;
let nextStats = 0;
let frames = 0;

function frame(now: number): void {
  const frameMs = now - last;
  last = now;
  elapsed += frameMs / 1000;
  if (playing) {
    const dt = Math.min(0.05, frameMs / 1000);
    if (time > number('every', 1.2)) reach(shown, 0);
    tick(dt);
  }
  stage.render(frameMs);
  window.__programs = stage.renderer.info.programs?.length ?? 0;
  if (statsText && elapsed >= nextStats) {
    nextStats = elapsed + 0.25;
    window.__stats = stage.stats;
    const s = stage.stats;
    statsText.textContent = `fps ${s.fps.toFixed(1)}\nchip ${s.gpuMs.toFixed(2)} ms\nprograms ${window.__programs}\ndraws ${s.drawCalls}\ntris ${s.triangles}`;
  }
  // With statistics, a picture waits until the chip's median has settled.
  window.__ready = showStats ? elapsed > number('settle', 4) : ++frames > 2;
  requestAnimationFrame(frame);
}

requestAnimationFrame((now) => {
  last = now;
  stage.render(0);
  if (sheet) {
    drawSheet();
    window.__ready = true;
    return;
  }
  reach(shown, age);
  requestAnimationFrame(frame);
});
