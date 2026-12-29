import { CapsuleGeometry, CircleGeometry, Mesh, Object3D, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import type { ArenaMood, FxKind, StageStats } from '../core/contracts';
import type { FighterId, FighterState, MatchState } from '../core/types';
import { createArena } from '../render/arena';
import { MOODS } from '../render/arena/moods';
import { PLACES } from '../render/arena/places';
import { loadSurfaces } from '../render/arena/surfaces';
import { createCameraRig } from '../render/cameraRig';
import { createFx } from '../render/fx';
import { FLASH, LAYER_NOT_MIRRORED, MIRROR, SURROUNDINGS } from '../render/shared';
import { createStage } from '../render/stage';
import { toonMaterial } from '../render/toon';
import { graphicsFrom } from './graphicsFromUrl';

declare global {
  interface Window {
    __ready?: boolean;
    __stats?: StageStats;
    __programs?: number;
  }
}

const params = new URLSearchParams(location.search);
const moodParam = params.get('mood');
const mood: ArenaMood = MOODS.find((m) => m === moodParam) ?? 'dusk';
const blend = Number(params.get('blend') ?? (mood === 'dusk' ? 0 : 1));
const cam = params.get('cam') ?? 'fight';
const showFx = params.get('fx') === '1';
const showStats = params.get('stats') === '1';
const roll = Number(params.get('roll') ?? 0);

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const stage = createStage(canvas);
const arena = createArena(stage, await loadSurfaces());
/** `place=harbour`: the court under the mood. */
const place = PLACES.find((p) => p.id === params.get('place'));
if (place) arena.setPlace(place.id);
arena.setMood(mood, Number.isFinite(blend) ? blend : 0);
const fx = createFx(stage.scene);
const rig = createCameraRig(stage.camera);
window.addEventListener('resize', () => stage.resize());
stage.setGraphics(graphicsFrom(params));

/** Towards the sunset, and across it. */
const sunward = new Vector3(-6, 0, 5).normalize();
const across = new Vector3(-sunward.z, 0, sunward.x);

function fighter(id: FighterId, along: number): FighterState {
  return {
    id, controller: 'cpu', x: sunward.x * along, y: 0, z: sunward.z * along, vx: 0, vy: 0, vz: 0, facing: 0,
    hp: 1000, maxHp: 1000, meter: 0, guardStamina: 100, heat: 0, overheat: 0, action: 'idle', actionTick: 0,
    move: null, comboHits: 0, specialCooldown: 0, dashCooldown: 0, invulnerable: 0, stepSide: 1, own: 0, seeds: 0, rooted: 0, fallen: 0, partner: null, tagWait: 0, doubleX: 0, doubleZ: 0, doubleFacing: 0, doubleTicks: 0, slips: 2,
  };
}

const match: MatchState = {
  config: { fighters: ['tamsin', 'juno'], controllers: ['cpu', 'cpu'], roundsToWin: 2, roundSeconds: 90, seed: 1 },
  tick: 0, phase: 'fight', phaseTick: 0, round: 1, wins: [0, 0], timer: 5400,
  fighters: [fighter('tamsin', -2.5), fighter('juno', 2.5)],
  projectiles: [], ult: null, hitStop: 0, winner: null, rng: 1,
};

/** Things that are not part of the arena, and so not of its photograph either. */
const props: Object3D[] = [];
function add(prop: Object3D): void {
  props.push(prop);
  stage.scene.add(prop);
}

/** Before the page's first frame, and again when the graphics come back. */
function photograph(): void {
  for (const prop of props) prop.visible = false;
  arena.update(0, 0);
  arena.photograph();
  for (const prop of props) prop.visible = true;
}
stage.onGraphics((state) => {
  if (state === 'back') photograph();
});

/** Shows the mirrored picture on the floor at half strength. */
if (params.get('mirror') === '1') {
  const sheet = new Mesh(new CircleGeometry(17, 64).rotateX(-Math.PI / 2).translate(0, 0.005, 0), new ShaderMaterial({
    uniforms: { ...MIRROR },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform mat4 uMirrorMatrix;
      varying vec4 vPlace;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vPlace = uMirrorMatrix * world;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMirror;
      uniform float uMirrorOn;
      varying vec4 vPlace;
      void main() {
        gl_FragColor = vec4(texture2D(uMirror, vPlace.xy / vPlace.w).rgb, 0.5 * uMirrorOn);
      }`,
  }));
  sheet.layers.set(LAYER_NOT_MIRRORED);
  add(sheet);
}

/** A polished ball that shows the surroundings. */
if (params.get('look') === 'ball') {
  const ball = new Mesh(new SphereGeometry(0.7, 48, 32), new ShaderMaterial({
    uniforms: { ...SURROUNDINGS },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec3 vOut;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vOut = mat3(modelMatrix) * normal;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      uniform samplerCube uSurroundings;
      varying vec3 vWorld;
      varying vec3 vOut;
      void main() {
        gl_FragColor = textureCube(uSurroundings, reflect(normalize(vWorld - cameraPosition), normalize(vOut)));
      }`,
  }));
  ball.position.set(0, 1.1, 0);
  add(ball);
}

for (const [i, color] of [0x1f8a8c, 0xd6402f].entries()) {
  const state = match.fighters[i]!;
  const capsule = new Mesh(new CapsuleGeometry(0.35, 1, 4, 16), toonMaterial({ color }));
  // `down=1`: the second one lies on the floor, as a fallen fighter does.
  const down = i === 1 && params.get('down') === '1';
  const height = down ? 0.35 : 0.85;
  capsule.position.set(state.x, height, state.z);
  if (down) capsule.rotation.z = Math.PI / 2;
  capsule.castShadow = true;
  add(capsule);
  stage.contacts[i]!.set(state.x, 0, state.z, 0.9);
  stage.casters[i]!.set(state.x, height, state.z, 1.1);
}

/** `flash=0..4`: the light of a blow between the two. */
const flash = Number(params.get('flash') ?? 0);
if (flash > 0) {
  FLASH.uFlashPlace.value.set(0, 1.2, 0);
  FLASH.uFlashColor.value.setRGB(1, 0.42, 0.1).multiplyScalar(flash);
}

const fixedShot = (position: Vector3, target: Vector3, fov: number): void => {
  rig.setShot({ position, target, fov, roll });
};
/** `eye=x,y,z&at=x,y,z&fov=` looks from anywhere. */
const point = (name: string): Vector3 | null => {
  const values = params.get(name)?.split(',').map(Number);
  return values?.length === 3 ? new Vector3().fromArray(values) : null;
};
const eye = point('eye');
if (eye) fixedShot(eye, point('at') ?? new Vector3(), Number(params.get('fov') ?? 50));
else if (showFx) fixedShot(sunward.clone().multiplyScalar(-14).setY(5), new Vector3(0, 1.2, 0), 52);
else if (cam === 'wide') fixedShot(sunward.clone().multiplyScalar(-23).setY(11), new Vector3(0, 0, 0), 55);
else if (cam === 'sky') fixedShot(sunward.clone().multiplyScalar(-9).setY(2), sunward.clone().multiplyScalar(9).setY(9), 68);
/** A long look past a capsule's edge at a lantern post, for judging edges. */
else if (cam === 'edge') fixedShot(sunward.clone().multiplyScalar(-9).setY(2.2), sunward.clone().multiplyScalar(2.5).setY(1.9), 16);
else if (roll !== 0) fixedShot(sunward.clone().multiplyScalar(-10).addScaledVector(across, 3).setY(2.5), new Vector3(0, 1.2, 0), 50);

const KINDS: FxKind[] = ['spark', 'impactLight', 'impactHeavy', 'guard', 'perfect', 'dust', 'steam', 'ring', 'gears', 'ember', 'slash'];
const slots = [...KINDS, 'trail'].map((name, i) => {
  // Two staggered rows so neighbours do not overlap.
  const at = across.clone().multiplyScalar((i - KINDS.length / 2) * 1.5).addScaledVector(sunward, i % 2 === 0 ? -1.5 : 1.5);
  at.y = name === 'dust' || name === 'ring' ? 0.05 : i % 2 === 0 ? 1 : 2.4;
  let label: HTMLDivElement | null = null;
  if (showFx) {
    label = document.body.appendChild(document.createElement('div'));
    label.className = 'label';
    label.textContent = name;
  }
  return { at, label };
});

const blade = new Object3D();
const tip = new Object3D();
const base = new Object3D();
tip.position.set(0, 1, 0);
base.position.set(0, 0.35, 0);
blade.add(tip, base);
blade.position.copy(slots[KINDS.length]!.at);
add(blade);
photograph();

const statsText = showStats ? document.body.appendChild(document.createElement('div')) : null;
if (statsText) statsText.id = 'stats';

const projected = new Vector3();
const dir = across.clone().setY(0.3);
let last = performance.now();
let start = last;
let nextBurst = 0;
let nextStats = 0;
/** `ripples=1`: rings near the fighters, one every half second. */
const rippling = params.get('ripples') === '1';
let ripples = 0;
/** `cycle=1`: after the first frames goes through every mood and the circle between them, to show that nothing is compiled. */
const CYCLE: readonly (readonly [ArenaMood, number])[] = [...MOODS.slice(1).flatMap((m) => [[m, 0.5], [m, 1]] as const), ['dusk', 0]];
const cycling = params.get('cycle') === '1';
let step = 0;
let loaded = 0;

function frame(now: number): void {
  const frameMs = now - last;
  last = now;
  const dt = Math.min(0.05, frameMs / 1000);
  const time = (now - start) / 1000;
  if (rippling && time >= ripples * 0.5) {
    const state = match.fighters[ripples % 2]!;
    arena.ripple(state.x + Math.sin(ripples * 2.4) * 0.7, state.z + Math.cos(ripples * 2.4) * 0.7, 1);
    ripples++;
  }
  if (cycling && time >= 1 + step * 0.4) {
    const [next, amount] = CYCLE[step++ % CYCLE.length]!;
    arena.setMood(next, amount);
  }
  arena.update(dt, time);
  if (cam === 'fight' && !eye && !showFx && roll === 0) rig.follow(match, match, 1, dt, 0);
  if (showFx) {
    if (time >= nextBurst) {
      nextBurst = time + 1.5;
      KINDS.forEach((kind, i) => fx.burst(kind, slots[i]!.at, { dir }));
    }
    const swing = (time % 0.9) / 0.9;
    blade.rotation.set(0, Math.atan2(sunward.x, sunward.z), 2.4 - Math.min(1, swing * 2.5) * 4.8);
    fx.trail(0, tip, base, swing < 0.4, 0x9ff4ee);
    for (const slot of slots) {
      if (!slot.label) continue;
      projected.copy(slot.at).setY(slot.at.y - 0.3).project(stage.camera);
      slot.label.style.left = `${((projected.x + 1) / 2) * canvas.clientWidth}px`;
      slot.label.style.top = `${((1 - projected.y) / 2) * canvas.clientHeight}px`;
    }
  }
  fx.update(dt);
  stage.render(frameMs);
  // Programs built so far: it must stop growing after the first frame of each mood.
  window.__programs = stage.renderer.info.programs?.length ?? 0;
  loaded ||= window.__programs;
  if (statsText && time >= nextStats) {
    nextStats = time + 0.25;
    window.__stats = stage.stats;
    const s = stage.stats;
    statsText.textContent = `fps ${s.fps.toFixed(1)}\nframe ${s.frameMs.toFixed(1)} ms\n1% low ${s.onePercentLowFps.toFixed(1)}\n`
      + `chip ${s.gpuMs.toFixed(2)} ms\nprograms ${window.__programs} (first frame ${loaded})\nscale ${s.renderScale}\ndraws ${s.drawCalls}\ntris ${s.triangles}`;
  }
  // With statistics, a picture waits until the chip's median has settled.
  window.__ready = !showStats || time > Number(params.get('settle') ?? 3);
  requestAnimationFrame(frame);
}

requestAnimationFrame((now) => {
  start = last = now;
  frame(now);
});
