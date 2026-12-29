/**
 * The fighters on the real stage and arena, standing still for pictures. Chosen by the URL:
 * fighter=<id>, two of them with a comma, both or none, cam=fight|close|face|hands|back|low, turn= degrees on the spot, orbit= degrees the camera
 * goes round (0 has the sun a little to one side of it), sun=front|left|right|behind|above, mood=, gfx= and single
 * settings as on arena.html, action= or move= with tick=, expression=, glow=, afterimage= age, flash= strength,
 * human=<id> that fighter in the grown body, arena=0, stats=1, spin=1, atlas=<id> that fighter's drawn faces over the page, with the milliseconds one takes, on average over all nine, in __stats.
 */
import { DirectionalLight, Vector3 } from 'three';
import { buildFighter, createAnimator, designOf } from '../characters';
import { drawFaceAtlas } from '../characters/faceTexture';
import { human } from '../characters/human';
import { IBO } from '../characters/ibo';
import { KETTLE as JUNO } from '../characters/kettle';
import { MARLO } from '../characters/marlo';
import { NELL } from '../characters/nell';
import { ODALYS } from '../characters/odalys';
import { QUILL } from '../characters/quill';
import { SABLE } from '../characters/sable';
import { TAVI } from '../characters/tavi';
import { createStyledAnimator } from '../characters/animator';
import { JUNO_STYLE } from '../characters/junoStyle';
import { assembleFighter, type FighterDesign } from '../characters/model';
import { loadMotionLibrary } from '../characters/motion';
import type { FighterStyle } from '../characters/style';
import type { Animator, ArenaMood, ArenaView, Expression, FighterModel } from '../core/contracts';
import type { FighterAction, FighterId, FighterState, MatchState, MoveSlot } from '../core/types';
import { createArena } from '../render/arena';
import { MOODS } from '../render/arena/moods';
import { loadSurfaces } from '../render/arena/surfaces';
import { createCameraRig } from '../render/cameraRig';
import { FLASH } from '../render/shared';
import { createStage } from '../render/stage';
import { SUN_DIR } from '../render/sun';
import { FIGHTERS } from '../sim/fighters';
import { graphicsFrom } from './graphicsFromUrl';

const params = new URLSearchParams(location.search);
const number = (name: string, fallback: number): number => {
  const value = Number(params.get(name) ?? fallback);
  return Number.isFinite(value) ? value : fallback;
};
const moodParam = params.get('mood');
const mood: ArenaMood = MOODS.find((m) => m === moodParam) ?? 'dusk';
const cam = params.get('cam') ?? 'fight';
const who = params.get('fighter') ?? 'both';
const ids = who === 'none' ? [] : who === 'both' ? ['tamsin', 'juno'] : who.split(',');
const showStats = params.get('stats') === '1';

for (const id of params.get('human')?.split(',') ?? []) human.on.add(id as FighterId);

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const stage = createStage(canvas);
let arena: ArenaView | null = null;
if (params.get('arena') !== '0') arena = createArena(stage, await loadSurfaces());
window.addEventListener('resize', () => stage.resize());
// Pictures of the same thing must have the same size.
stage.setGraphics({ ...graphicsFrom(params, { glow: 'glow-quality' }), adaptive: params.get('adaptive') === '1' });

/** Where the camera stands, as a direction from the middle: by default the sun is up and to one side of it. */
const bearing = Math.atan2(SUN_DIR.x, SUN_DIR.z) + ((number('orbit', 0) + 35) * Math.PI) / 180;
const toCamera = new Vector3(Math.sin(bearing), 0, Math.cos(bearing));
const across = new Vector3(toCamera.z, 0, -toCamera.x);

/** Moves the sun relative to the camera: the stage places it every frame, so its last step is replaced. */
function placeSun(): void {
  const from = params.get('sun');
  if (!from) return;
  const dir = from === 'behind' ? toCamera.clone().negate() : from === 'left' ? across.clone().negate()
    : from === 'right' ? across.clone() : toCamera.clone();
  dir.setY(from === 'above' ? 4 : 0.65).normalize();
  stage.scene.traverse((o) => {
    if (!(o instanceof DirectionalLight)) return;
    o.position.addScaledVector = function (this: Vector3): Vector3 {
      return this.copy(o.target.position).set(o.target.position.x + dir.x * 30, o.target.position.y + dir.y * 30, o.target.position.z + dir.z * 30);
    };
  });
}

/** Bodies in folders of their own, also those of fighters who are not on the list yet. */
const folders = import.meta.glob<Record<string, FighterDesign | FighterStyle>>('../characters/*/index.ts');

async function build(id: string): Promise<{ model: FighterModel; animator: Animator }> {
  if (id in FIGHTERS) {
    const model = buildFighter(id as FighterId, library);
    return { model, animator: createAnimator(model, library) };
  }
  // Without rules yet: posed by Juno's moves, and by her style until there is one.
  const parts = Object.values(await folders[`../characters/${id}/index.ts`]!());
  const design = parts.find((p): p is FighterDesign => 'proportions' in p)!;
  const model = assembleFighter({ ...design, id: 'juno' }, library);
  return { model, animator: createStyledAnimator(model, library, parts.find((p): p is FighterStyle => 'stance' in p) ?? JUNO_STYLE) };
}

function state(name: string, x: number, z: number, facing: number): FighterState {
  const move = params.get('move') as MoveSlot | null;
  const action = move ? 'attack' : (params.get('action') as FighterAction | null) ?? 'idle';
  const tick = number('tick', 20);
  const id = name in FIGHTERS ? name as FighterId : 'juno';
  return {
    id, controller: 'cpu', x, y: action === 'jump' || action === 'fall' ? 0.45 : 0, z, vx: 0, vy: 0, vz: 0, facing,
    hp: 1000, maxHp: 1000, meter: 0, guardStamina: 100, heat: 0, overheat: 0, action, actionTick: tick, move,
    comboHits: 0, specialCooldown: 0, dashCooldown: 0, invulnerable: 0, stepSide: 1, own: 0, seeds: 0, rooted: 0, fallen: 0, partner: null, tagWait: 0, doubleX: 0, doubleZ: 0, doubleFacing: 0, doubleTicks: 0, slips: 2,
  };
}

const library = await loadMotionLibrary();
const turn = (number('turn', 0) * Math.PI) / 180;
const half = ids.length === 2 ? 1.25 : 0;
const actors = await Promise.all(ids.map(async (id, i) => {
  const along = ids.length === 2 ? (i === 0 ? -half : half) : 0;
  const at = across.clone().multiplyScalar(along);
  // Two face each other; one faces the camera.
  const facing = (ids.length === 2 ? Math.atan2(across.x, across.z) + i * Math.PI : bearing) + turn;
  const { model, animator } = await build(id);
  stage.scene.add(model.root, model.afterimages);
  const s = state(id, at.x, at.z, facing);
  animator.update(s, s, 1, 1);
  model.setGlow(number('glow', 0));
  const expression = params.get('expression') as Expression | null;
  if (expression) model.setExpression(expression);
  for (let k = 0; k < 90; k++) model.updateSprings(1 / 60);
  const contact = stage.contacts[i]!;
  contact.set(at.x, 0, at.z, 0.45);
  stage.casters[i]!.set(at.x, 0.95, at.z, 2);
  return { model, animator, s };
}));

/** Draws every fighter's faces a few times, shows one sheet of them and keeps the quickest round's time. */
function faces(shown: string): void {
  const all = [designOf('tamsin'), JUNO, IBO, QUILL, MARLO, NELL, SABLE, ODALYS, TAVI];
  const small = document.createElement('canvas').getContext('2d')!;
  let best = Infinity;
  let call = Infinity;
  for (let round = 0; round < 4; round++) {
    const start = performance.now();
    let called = 0;
    for (const design of all) {
      const before = performance.now();
      const atlas = drawFaceAtlas(design.face);
      called += performance.now() - before;
      // A canvas draws late: reading a dot of it makes it finish.
      small.drawImage(atlas.image as HTMLCanvasElement, 0, 0, 1, 1);
      small.getImageData(0, 0, 1, 1);
      if (round === 3 && design.id === shown) {
        const sheet = document.body.appendChild(atlas.image as HTMLCanvasElement);
        sheet.style.cssText = 'position:fixed;top:0;left:0;height:100%;background:#d9a075';
      }
      atlas.dispose();
    }
    best = Math.min(best, performance.now() - start);
    call = Math.min(call, called);
  }
  window.__stats = { atlasMs: Math.round((best / all.length) * 10) / 10, callMs: Math.round((call / all.length) * 10) / 10 } as unknown as typeof window.__stats;
}
const sheet = params.get('atlas');
if (sheet) faces(sheet);

const flash = number('flash', 0);
if (flash > 0) {
  FLASH.uFlashPlace.value.set(0, 1.2, 0);
  FLASH.uFlashColor.value.setRGB(1, 0.42, 0.1).multiplyScalar(flash);
}

const rig = createCameraRig(stage.camera);
const match: MatchState = {
  config: { fighters: ['tamsin', 'juno'], controllers: ['cpu', 'cpu'], roundsToWin: 2, roundSeconds: 90, seed: 1 },
  tick: 0, phase: 'fight', phaseTick: 0, round: 1, wins: [0, 0], timer: 5400,
  fighters: [state('tamsin', -across.x * 1.25, -across.z * 1.25, 0), state('juno', across.x * 1.25, across.z * 1.25, 0)],
  projectiles: [], ult: null, hitStop: 0, winner: null, rng: 1,
};

const target = new Vector3();
const eye = new Vector3();
function place(spin: number): void {
  const subject = actors[0];
  const fight = cam === 'fight';
  const angle = bearing + spin;
  if (subject && cam === 'face') subject.model.bones.head.getWorldPosition(target).setY(target.y + 0.11);
  else if (subject && cam === 'hands') subject.model.bones.handR.getWorldPosition(target);
  else target.set(0, cam === 'low' ? 0.9 : ids.length === 2 ? 0.85 : 0.95, 0);
  const distance = cam === 'face' ? 1.25 : cam === 'hands' ? 0.9 : cam === 'close' ? (ids.length === 2 ? 4.4 : 3.3) : cam === 'back' ? 3.6 : cam === 'low' ? 3.2 : 6.3;
  const height = cam === 'low' ? -0.6 : cam === 'face' ? 0.02 : cam === 'hands' ? 0.25 : fight ? 0.9 : 0.35;
  const back = cam === 'back' ? Math.PI : 0;
  eye.set(Math.sin(angle + back) * distance, height, Math.cos(angle + back) * distance).add(target);
  const fov = cam === 'face' ? 28 : cam === 'hands' ? 32 : fight ? 34 : 36;
  rig.setShot({ position: eye, target, fov, roll: 0 });
  rig.follow(match, match, 1, 1 / 60, 0);
}

function photograph(): void {
  if (!arena) return;
  arena.photograph();
  arena.setMood(mood, mood === 'dusk' ? 0 : 1);
  stage.setSurroundings(mood);
}
stage.onGraphics((s) => {
  if (s === 'back') photograph();
});
// The arena is photographed without the fighters.
for (const a of actors) a.model.root.visible = false;
photograph();
for (const a of actors) a.model.root.visible = true;
placeSun();

const statsText = showStats ? document.body.appendChild(document.createElement('div')) : null;
if (statsText) statsText.id = 'stats';

const age = params.has('afterimage') ? number('afterimage', 0) : -1;
const ghostAside = new Vector3();
let drawn = 0;
let last = performance.now();
const start = last;
let nextStats = 0;

function frame(now: number): void {
  const frameMs = now - last;
  last = now;
  const time = (now - start) / 1000;
  const dt = Math.min(0.05, frameMs / 1000);
  arena?.update(dt, 4);
  const spin = params.get('spin') === '1';
  if (spin) for (const a of actors) a.model.updateSprings(dt);
  place(spin ? time * 0.5 : 0);
  // The afterimage is left one step aside, from the pose drawn there on the frame before.
  if (age >= 0 && drawn === 2) {
    for (const a of actors) {
      a.model.leaveAfterimage(1);
      a.model.root.position.sub(ghostAside);
      a.model.updateSprings(age);
    }
  }
  if (age >= 0 && drawn === 1) {
    ghostAside.copy(across).multiplyScalar(ids.length === 2 ? 0 : -0.8).addScaledVector(toCamera, ids.length === 2 ? -0.9 : -0.3);
    for (const a of actors) a.model.root.position.add(ghostAside);
  }
  stage.render(frameMs);
  drawn++;
  if (statsText && time >= nextStats) {
    nextStats = time + 0.25;
    window.__stats = stage.stats;
    const s = stage.stats;
    statsText.textContent = `fps ${s.fps.toFixed(1)}\nchip ${s.gpuMs.toFixed(2)} ms\ndraws ${s.drawCalls}\ntris ${s.triangles}`
      + actors.map((a) => `\n${a.model.id} ${a.model.triangles}`).join('');
  }
  window.__ready = drawn > 8 && (!showStats || time > 3);
  requestAnimationFrame(frame);
}

requestAnimationFrame((now) => {
  last = now;
  frame(now);
});
