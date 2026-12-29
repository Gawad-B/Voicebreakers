/** Review page for the fighters: labelled contact sheets and live playback, chosen by the URL. */
import {
  BoxGeometry, Color, DirectionalLight, HemisphereLight, Mesh, MeshBasicMaterial, NoToneMapping, OrthographicCamera,
  PerspectiveCamera, Scene, SRGBColorSpace, Vector3, WebGLRenderer,
} from 'three';
import { buildFighter, createAnimator } from '../characters';
import { loadMotionLibrary } from '../characters/motion';
import type { Animator, CinematicPose, Expression, FighterModel } from '../core/contracts';
import type { FighterAction, FighterId, FighterState, GameEvent, InputFrame, MatchState, MoveSlot } from '../core/types';
import { LAYER_NOT_MIRRORED } from '../render/shared';
import { setOutlineResolution } from '../render/toon';
import { CHASE_TICKS, DT, SPLAT_TICKS } from '../sim/constants';
import { FIGHTERS } from '../sim/fighters';
import { createMatch, stepMatch } from '../sim/match';
import { newRecipeRun, stepRecipe } from '../sim/recipe';
import type { RecipeRun } from '../sim/recipe';
import type { SimFighter } from '../sim/state';

const WIDTH = window.innerWidth || 1600;
const HEIGHT = window.innerHeight || 1000;
/** How far the camera of the fight stands from the fighters, metres. */
const FIGHT_DISTANCE = 6.5;
/** From the fight camera the player's own fighter is seen from behind, this far turned. */
const PLAYER_VIEW = 134;
/** Where the wall of a combo that needs one stands, and how far from it the opponent starts. */
const ARENA_WALL = 17;
const WALL_GAP = 2;
const AIR_MOVES: readonly MoveSlot[] = ['air1', 'air2', 'air3', 'air4', 'slam'];
const ACTIONS: readonly FighterAction[] = ['intro', 'idle', 'run', 'dash', 'jump', 'fall', 'land', 'guard', 'guardHit', 'stagger',
  'perfectGuard', 'hit', 'launched', 'splat', 'down', 'getup', 'slip', 'ultPose', 'ultCast', 'ultVictim', 'win', 'lose'];
/** The tick at which each action reads best on a still sheet. */
const STILL: Partial<Record<FighterAction, number>> = {
  intro: 60, idle: 20, dash: 7, jump: 10, fall: 15, land: 4, guard: 10, guardHit: 4, stagger: 10, perfectGuard: 10,
  hit: 7, launched: 14, splat: 8, slip: 3, down: 20, getup: 12, ultPose: 40, ultCast: 50, ultVictim: 10, win: 80, lose: 90,
};
const CINEMATIC: readonly (readonly [CinematicPose, number])[] = [
  ['sign', 1], ['charge', 1], ['release', 0.5], ['strike', 0.2], ['strike', 0.55], ['finish', 0.35], ['finish', 1],
  ['victim', 0.1], ['victimAir', 0.8], ['aftermath', 0.5],
];
const EXPRESSIONS: readonly Expression[] = ['calm', 'fierce', 'shout', 'hurt', 'smile', 'closed'];

interface Cell {
  label: string;
  /** Degrees the fighter is turned from facing the camera, positive toward screen right. */
  turn: number;
  /** Metres of height shown, and the height at the middle of the cell. */
  span: number;
  centre: number;
  /** `centre` is then measured from the head bone, wherever this fighter carries it. */
  onHead?: boolean;
  pose(): void;
}

const params = new URLSearchParams(location.search);
const named = (name: string): FighterId | null => {
  const value = params.get(name);
  return value !== null && value in FIGHTERS ? value as FighterId : null;
};
const id = named('fighter') ?? 'tamsin';
const foeId = named('foe') ?? (id === 'juno' ? 'tamsin' : 'juno');

/** Velocity given to the states that follow, as a blow would set it. */
const push = { x: 0, z: 0 };

/** Where a blow comes from, as the push it gives a fighter facing +Z. */
const FROM = { front: [0, -1], back: [0, 1], left: [-1, 0], right: [1, 0] } as const;
type From = keyof typeof FROM;
const FORCE = { light: 1.3, heavy: 4 } as const;
type Force = keyof typeof FORCE;

function setPush(force: Force, from: From): void {
  push.x = FROM[from][0] * FORCE[force];
  push.z = FROM[from][1] * FORCE[force];
}

function state(action: FighterAction, move: MoveSlot | null, tick: number, facing: number): FighterState {
  const up = action === 'jump' || action === 'fall' || (move !== null && AIR_MOVES.includes(move));
  return {
    id, controller: 'cpu', x: 0, y: up ? 0.45 : 0, z: 0, vx: push.x, vy: 0, vz: push.z, facing,
    hp: 1000, maxHp: 1000, meter: 0, guardStamina: 100, heat: 0, overheat: 0, slips: 2, action, actionTick: tick, move,
    comboHits: 0, specialCooldown: 0, dashCooldown: 0, invulnerable: 0, stepSide: 1, own: 0, seeds: 0, rooted: 0, fallen: 0, partner: null, tagWait: 0, doubleX: 0, doubleZ: 0, doubleFacing: 0, doubleTicks: 0,
  };
}

const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(WIDTH, HEIGHT);
renderer.outputColorSpace = SRGBColorSpace;
renderer.toneMapping = NoToneMapping;
renderer.setClearColor(new Color(0x7d7d80));
renderer.setScissorTest(true);
document.body.appendChild(renderer.domElement);

const scene = new Scene();
const sun = new DirectionalLight(0xffd2a1, 2.6);
sun.position.set(-6, 10, 5);
scene.add(sun, new HemisphereLight(0x8c86d8, 0x5a3a4e, 1.1));
const ground = new Mesh(new BoxGeometry(40, 0.012, 0.01), new MeshBasicMaterial({ color: 0x3c3c42 }));
ground.position.set(0, -0.006, 0);
scene.add(ground);

const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 40);
const eye = new PerspectiveCamera(30, 1, 0.1, 80);
// The fighters' lines lie there, because the floor does not mirror them.
camera.layers.enable(LAYER_NOT_MIRRORED);
eye.layers.enable(LAYER_NOT_MIRRORED);

const library = await loadMotionLibrary();
const model = buildFighter(id, library);
const animator = createAnimator(model, library);
scene.add(model.root);

function show(action: FighterAction, move: MoveSlot | null, tick: number, facing: number): void {
  animator.setCinematicPose(null, 0);
  const s = state(action, move, tick, facing);
  // A long step finishes the blend at once.
  animator.update(s, s, 1, 1);
}

let hits = 0;

/** Shows a hit at `tick`. `second` picks the mirrored reaction, whatever was shown before. */
function struck(force: Force, from: From, tick: number, second: boolean): void {
  setPush(force, from);
  for (;;) {
    show('idle', null, 0, 0);
    show('hit', null, tick, 0);
    if (hits++ % 2 === Number(second)) break;
  }
  setPush('light', 'front');
}

/** Turned so the fall of the body is seen: from the side for front and back blows. */
const viewOf = (from: From): number => Number(params.get('turn') ?? (from === 'front' || from === 'back' ? 75 : 15));
const hitCell = (force: Force, from: From, tick: number, second: boolean): Cell =>
  full(`${force} from ${from} @${tick}${second ? ' (second)' : ''}`, viewOf(from), () => struck(force, from, tick, second), 2.5, 1.0);

const forceParam = (): Force => (params.get('hit') === 'heavy' ? 'heavy' : 'light');
const fromParam = (): From => {
  const from = params.get('from');
  return from === 'back' || from === 'left' || from === 'right' ? from : 'front';
};
const secondParam = (): boolean => params.get('second') === '1';

/** Both strengths from all four sides at one tick. */
function hits4(): [Cell[], number] {
  const tick = Number(params.get('tick') ?? 0);
  const froms = Object.keys(FROM) as From[];
  return [(['light', 'heavy'] as const).flatMap((force) => froms.map((from) => hitCell(force, from, tick, secondParam()))), 4];
}

/** One hit over time. */
function strip(): [Cell[], number] {
  return [[0, 3, 6, 10, 15, 19, 22, 26].map((tick) => hitCell(forceParam(), fromParam(), tick, secondParam())), 4];
}

/** Blocking a hit, and the broken guard. */
function blocks(): [Cell[], number] {
  const at = (action: FighterAction, tick: number): Cell =>
    full(`${action} @${tick}`, Number(params.get('turn') ?? 40), () => { show('idle', null, 0, 0); show(action, null, tick, 0); }, 2.5, 1.0);
  return [[...[0, 4, 9, 14].map((t) => at('guardHit', t)), ...[0, 5, 17, 30, 43, 56].map((t) => at('stagger', t))], 5];
}

function cinematic(name: CinematicPose, t: number): void {
  const s = state('idle', null, 0, 0);
  animator.setCinematicPose(name, t);
  animator.update(s, s, 1, 1);
  model.root.position.set(0, name === 'victimAir' ? 0.3 : 0, 0);
}

function frame(x: number, y: number, w: number, h: number, span: number, centre: number): void {
  const half = (span * w) / h / 2;
  camera.left = -half;
  camera.right = half;
  camera.top = span / 2;
  camera.bottom = -span / 2;
  camera.position.set(0, centre, 10);
  camera.lookAt(new Vector3(0, centre, 0));
  camera.updateProjectionMatrix();
  renderer.setViewport(x, HEIGHT - y - h, w, h);
  renderer.setScissor(x, HEIGHT - y - h, w, h);
  setOutlineResolution(w * renderer.getPixelRatio(), h * renderer.getPixelRatio());
}

function label(text: string, x: number, y: number): void {
  const el = document.createElement('div');
  el.className = 'label';
  el.textContent = text;
  el.style.left = `${x + 3}px`;
  el.style.top = `${y + 3}px`;
  document.body.appendChild(el);
}

const headAt = new Vector3();

function drawSheet(cells: readonly Cell[], columns: number): void {
  const w = Math.floor(WIDTH / columns);
  const h = Math.floor(HEIGHT / Math.ceil(cells.length / columns));
  cells.forEach((cell, i) => {
    const x = (i % columns) * w;
    const y = Math.floor(i / columns) * h;
    cell.pose();
    model.root.rotation.y = (cell.turn * Math.PI) / 180;
    for (let k = 0; k < 45; k++) model.updateSprings(1 / 60);
    const base = cell.onHead ? model.bones.head.getWorldPosition(headAt).y : 0;
    frame(x, y, w, h, cell.span, base + cell.centre);
    renderer.render(scene, camera);
    label(cell.label, x, y);
  });
}

const full = (name: string, turn: number, pose: () => void, span = 2.3, centre = 0.98): Cell => ({ label: name, turn, span, centre, pose });

const face = (name: string, turn: number, pose: () => void): Cell => ({ label: name, turn, span: 0.62, centre: 0.09, onHead: true, pose });

function turnaround(): [Cell[], number] {
  const stand = (): void => show('idle', null, 0, 0);
  return [[
    full('front', 0, stand, 2.1, 0.92), full('three-quarter', 40, stand, 2.1, 0.92), full('side', 90, stand, 2.1, 0.92),
    full('back', 180, stand, 2.1, 0.92), face('face', 10, stand),
  ], 5];
}

function expressions(): [Cell[], number] {
  return [EXPRESSIONS.map((e) => face(e, 0, () => {
    show('idle', null, 0, 0);
    model.setExpression(e);
  })), 3];
}

function actions(): [Cell[], number] {
  const cells: Cell[] = [];
  for (const action of ACTIONS) {
    const ticks = action === 'run' ? [0, 9, 18, 27] : [STILL[action] ?? 0];
    ticks.forEach((tick, i) => {
      cells.push(full(ticks.length > 1 ? `${action} ${i + 1}` : action, 55, () => show(action, null, tick, 0), 2.6, 1.05));
    });
  }
  return [cells, 8];
}

/** `slots=a,b`: those moves through six phases, four rows at most. Without: every move at contact, or with `at=wind` at its gather. */
function moves(): [Cell[], number] {
  const defs = FIGHTERS[id].moves;
  // `aside` puts the fighter left of the middle, to leave room for the reach.
  const posed = (label: string, slot: MoveSlot, tick: number, turn: number, aside = 0): Cell => full(label, turn, () => {
    show('idle', null, 0, 0);
    show('attack', slot, tick, 0);
    model.root.position.x = -aside;
  }, 2.9, 1.15);
  const asked = params.get('slots')?.split(',').filter((s): s is MoveSlot => s in defs).slice(0, 4);
  if (!asked) {
    const gather = params.get('at') === 'wind';
    const turn = Number(params.get('turn') ?? PLAYER_VIEW);
    return [(Object.keys(defs) as MoveSlot[]).map((slot) => {
      const tick = gather ? Math.round(defs[slot]!.startup * 0.65) : defs[slot]!.startup;
      return posed(`${slot} @${tick}`, slot, tick, turn);
    }), 6];
  }
  const turn = Number(params.get('turn') ?? 55);
  return [asked.flatMap((slot) => {
    const def = defs[slot]!;
    const phases: readonly (readonly [string, number])[] = [
      ['wind-up', Math.round(def.startup * 0.55)], ['creep', def.startup - Math.max(1, Math.floor(def.startup / 4))], ['strike', def.startup],
      ['active end', def.startup + def.active], ['follow', Math.round(def.startup + def.active + def.recovery * 0.45)],
      ['settle', Math.round(def.startup + def.active + def.recovery * 0.75)],
    ];
    return phases.map(([phase, tick]) => posed(`${slot} ${phase} @${tick}`, slot, tick, turn, 0.3));
  }), 6];
}

/** One fighter on the page with what it needs to be posed tick by tick. */
interface Actor { model: FighterModel; animator: Animator; prev: FighterState }

function actor(who: FighterId, other?: FighterModel): Actor {
  const body = other ?? buildFighter(who, library);
  if (!other) scene.add(body.root);
  return { model: body, animator: createAnimator(body, library), prev: state('intro', null, 0, 0) };
}

/** Feeds one tick to the animator, as the fight loop does. */
function tickActor(a: Actor, now: FighterState): void {
  a.animator.update(a.prev, now, 1, DT);
  a.model.updateSprings(DT);
  a.prev = { ...now };
}

function lens(x: number, y: number, w: number, h: number, span: number, at: Vector3, from: Vector3): void {
  eye.fov = (2 * Math.atan(span / 2 / from.length()) * 180) / Math.PI;
  eye.aspect = w / h;
  eye.position.copy(at).add(from);
  eye.lookAt(at);
  eye.updateProjectionMatrix();
  renderer.setViewport(x, HEIGHT - y - h, w, h);
  renderer.setScissor(x, HEIGHT - y - h, w, h);
  setOutlineResolution(w * renderer.getPixelRatio(), h * renderer.getPixelRatio());
}

const aim = new Vector3();
/** Level with the chest, a little above, out to the side so that +Z runs to the right. */
const fromSide = new Vector3(-FIGHT_DISTANCE, FIGHT_DISTANCE * 0.1, 0);

interface Bout { s: MatchState; run: RecipeRun; inputs: [InputFrame, InputFrame]; landed: boolean }

const idleInput = (): InputFrame => ({ moveX: 0, moveZ: 0, jump: false, attack: false, heavy: false, special: false, dash: false, guard: false, slip: false, ult: false, tag: false });

/** A real match set up for one taught combo, the start places of the combo probe. */
function newBout(): Bout {
  const def = FIGHTERS[id];
  const recipe = def.combos[Math.min(def.combos.length - 1, Math.max(0, Number(params.get('combo') ?? 0)))]!;
  const s = createMatch({ fighters: [id, foeId], controllers: ['human', 'human'], roundsToWin: 2, roundSeconds: 90, seed: 1 });
  const inputs: [InputFrame, InputFrame] = [idleInput(), idleInput()];
  for (let k = 0; k < 90; k++) stepMatch(s, inputs, null);
  const [me, foe] = s.fighters;
  const gap = Number(params.get('gap') ?? 0.95);
  me.x = foe.x = 0;
  foe.z = recipe.wall ? ARENA_WALL - WALL_GAP : gap / 2;
  me.z = foe.z - gap;
  me.facing = 0;
  foe.facing = Math.PI;
  if (recipe.hot) Object.assign(me, { overheat: 600, heat: 100 });
  return { s, run: newRecipeRun(recipe), inputs, landed: false };
}

function stepBout(bout: Bout): readonly GameEvent[] {
  const { s, run, inputs } = bout;
  // Once it is done or dropped it presses nothing, and the last move plays out.
  stepRecipe(run, s, 0, inputs[0]);
  // Guard held from the first hit on: any free tick would raise it. Without slips, or the press would spend one.
  if (bout.landed) {
    inputs[1].guard = true;
    (s.fighters[1] as SimFighter).slips = 0;
  }
  const events = stepMatch(s, inputs, null);
  bout.landed ||= events.some((e) => e.type === 'hit');
  return events;
}

const doing = (f: FighterState): string => `${f.move ?? f.action}@${f.actionTick}`;

function wallLine(z: number): void {
  const wall = new Mesh(new BoxGeometry(0.05, 4.5, 0.05), new MeshBasicMaterial({ color: 0x8a2a2a }));
  wall.position.set(0, 2.25, z);
  scene.add(wall);
}

function floorLine(z: number): void {
  const line = new Mesh(new BoxGeometry(0.01, 0.012, 40), new MeshBasicMaterial({ color: 0x3c3c42 }));
  line.position.set(0, -0.006, z);
  scene.add(line);
}

/** Swaps the floor line for one that runs along the fight, and draws the wall a combo may need. */
function sideOn(bout: Bout): void {
  ground.visible = false;
  floorLine(bout.s.fighters[1].z);
  if (bout.run.recipe.wall) wallLine(ARENA_WALL);
}

/** Draws both fighters from the side into this viewport. */
function watch(bout: Bout, x: number, y: number, w: number, h: number): void {
  const [a, b] = bout.s.fighters;
  const low = Math.min(a.y, b.y);
  const high = Math.max(a.y, b.y) + 2.25;
  const span = Math.max(2.6, high - low + 0.3, ((Math.abs(b.z - a.z) + 1.7) * h) / w);
  aim.set(0, low + span / 2 - 0.2, (a.z + b.z) / 2);
  lens(x, y, w, h, span, aim, fromSide);
  renderer.render(scene, eye);
}

/** A taught combo in time order: `from` and `step` in ticks, `count` cells in `cols` columns. */
function comboSheet(): void {
  const bout = newBout();
  sideOn(bout);
  const actors = [actor(id, model), actor(foeId)] as const;
  const from = Number(params.get('from') ?? 0);
  const step = Number(params.get('step') ?? 4);
  const columns = Number(params.get('cols') ?? 6);
  const count = Number(params.get('count') ?? 24);
  const w = Math.floor(WIDTH / columns);
  const h = Math.floor(HEIGHT / Math.ceil(count / columns));
  let shown = 0;
  let note = '';
  for (let tick = 0; shown < count; tick++) {
    const events = stepBout(bout);
    for (const e of events) if (e.type === 'hit') note += ` HIT ${e.move}`;
    actors.forEach((a, i) => tickActor(a, bout.s.fighters[i]!));
    // The first cell tells only of the ticks a step would have covered.
    if (tick <= from - step) note = '';
    if (tick < from || (tick - from) % step !== 0) continue;
    const x = (shown % columns) * w;
    const y = Math.floor(shown / columns) * h;
    watch(bout, x, y, w, h);
    const [a, b] = bout.s.fighters;
    label(`${bout.run.recipe.name} t${tick} ${doing(a)} | ${doing(b)}${note}`, x, y);
    note = '';
    shown++;
  }
}

function playCombo(): void {
  let bout = newBout();
  sideOn(bout);
  const actors = [actor(id, model), actor(foeId)] as const;
  let tick = 0;
  let last = performance.now();
  let pending = 0;
  const step = (time: number): void => {
    pending += Math.min(0.1, (time - last) / 1000) * 60 * Number(params.get('speed') ?? 1);
    last = time;
    while (pending >= 1) {
      pending -= 1;
      if (++tick > 420) {
        tick = 0;
        bout = newBout();
      }
      stepBout(bout);
      actors.forEach((a, i) => tickActor(a, bout.s.fighters[i]!));
    }
    watch(bout, 0, 0, WIDTH, HEIGHT);
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** A stand-in life of one state: what the fighter's state is at each tick, and which ticks to show. */
interface Life { name: string; at(t: number): Partial<SimFighter>; ticks: readonly number[] }

/** A body thrown up by a blow from in front, `back` from behind: rising, then falling. */
function thrown(t: number, back = false): Partial<SimFighter> {
  const vy = 8 - 24 * t * DT;
  return { action: 'launched', actionTick: t, y: Math.max(0, 0.4 + 8 * t * DT - 12 * (t * DT) ** 2), vy, vz: back ? 2 : -2 };
}

/** Blows in the air at ticks 0, 20 and 40, each holding the body up again. */
function juggled(t: number): Partial<SimFighter> {
  const since = t % 20;
  return { action: 'launched', actionTick: since, y: 1.2 + 3.5 * since * DT - 12 * (since * DT) ** 2, vy: 3.5 - 24 * since * DT,
    vz: -1.5, hp: 1000 - 20 * Math.floor(t / 20) };
}

/** Falling hard, meeting the floor at tick 8 and coming up again. */
function hammered(t: number): Partial<SimFighter> {
  if (t < 8) return { action: 'launched', actionTick: t, y: Math.max(0, 1.2 - t * 0.17), vy: -10, vz: -1, bouncing: true };
  const s = (t - 8) * DT;
  return { action: 'launched', actionTick: t, y: Math.max(0, 7 * s - 12 * s * s), vy: 7 - 24 * s, vz: -1, bounced: true };
}

function scenes(sheet: string): Life[] {
  if (sheet === 'air') {
    return [
      { name: 'launched', at: (t) => thrown(t), ticks: [0, 2, 8, 14, 20, 26, 32, 38] },
      { name: 'juggled', at: juggled, ticks: [2, 8, 16, 22, 28, 36, 42, 50] },
      { name: 'from behind', at: (t) => thrown(t, true), ticks: [0, 2, 8, 14, 20, 26, 32, 38] },
      { name: 'hammered', at: hammered, ticks: [4, 7, 9, 12, 16, 20, 26, 34] },
    ];
  }
  if (sheet === 'splat') {
    const life = (y: number) => (t: number): Partial<SimFighter> => t <= SPLAT_TICKS
      ? { action: 'splat', actionTick: t, y }
      : { action: 'launched', actionTick: t - SPLAT_TICKS, y: Math.max(0, y - 12 * ((t - SPLAT_TICKS) * DT) ** 2), vy: -24 * (t - SPLAT_TICKS) * DT };
    return [
      { name: 'splat high', at: life(1.1), ticks: [0, 3, 8, 14, 20, 27, 34, 42] },
      { name: 'splat low', at: life(0), ticks: [0, 3, 8, 14, 20, 27, 34, 42] },
    ];
  }
  if (sheet === 'slip') {
    return [{ name: 'slip', at: (t) => (t <= 12 ? { action: 'slip', actionTick: t } : { action: 'idle', actionTick: t - 12 }), ticks: [0, 2, 4, 6, 8, 10, 12, 16] }];
  }
  return [{
    name: 'chase', ticks: [0, 2, 4, 7, 10, 12, 15, 20],
    at: (t) => ({ action: 'jump', actionTick: t, y: Math.min(2, t * 0.17), vy: 6, vz: 6, chaseLeft: Math.max(0, CHASE_TICKS - 1 - t) }),
  }];
}

/** Each scene as a row from the side and a row from three-quarter. */
function states(sheet: string): void {
  const list = scenes(sheet);
  const views = params.has('turn') ? [Number(params.get('turn'))] : [90, 40];
  const a = actor(id, model);
  const w = Math.floor(WIDTH / 8);
  const h = Math.floor(HEIGHT / Math.max(4, list.length * views.length));
  if (sheet === 'splat') {
    const wall = new Mesh(new BoxGeometry(1.7, 4, 0.03), new MeshBasicMaterial({ color: 0x55555c }));
    wall.position.set(0, 2, -0.47);
    model.root.add(wall);
  }
  list.forEach((sc, row) => views.forEach((turn, v) => {
    // A round's start clears what the last scene left in the animator.
    a.prev = state('intro', null, 0, 0);
    tickActor(a, state('intro', null, 0, 0));
    for (let i = 0; i < 20; i++) tickActor(a, state('idle', null, i, 0));
    let col = 0;
    for (let t = 0; col < sc.ticks.length; t++) {
      tickActor(a, { ...state('idle', null, 0, 0), ...sc.at(t) });
      if (t !== sc.ticks[col]) continue;
      const x = col * w;
      const y = (row * views.length + v) * h;
      const held = model.root.rotation.y;
      model.root.rotation.y = (turn * Math.PI) / 180;
      frame(x, y, w, h, 2.7, model.root.position.y + 0.95);
      renderer.render(scene, camera);
      model.root.rotation.y = held;
      label(`${sc.name} @${t}`, x, y);
      col++;
    }
  }));
}

function cinematics(): [Cell[], number] {
  return [CINEMATIC.map(([name, t]) => full(`${name} ${t}`, name === 'sign' ? 0 : 40, () => cinematic(name, t), 2.6, 1.05)), 5];
}

function play(name: string): void {
  const move = name in FIGHTERS[id].moves ? (name as MoveSlot) : null;
  const action: FighterAction = move ? 'attack' : ACTIONS.find((a) => a === name) ?? 'idle';
  const def = move ? FIGHTERS[id].moves[move] : undefined;
  const length = def ? def.startup + def.active + def.recovery + 20 : action === 'run' || action === 'idle' ? Infinity : 130;
  let tick = 0;
  let last = performance.now();
  let pending = 0;
  label(`${id}: ${name}`, 0, 0);
  if (action === 'hit' || action === 'guardHit') setPush(forceParam(), fromParam());
  const prev = state(action, move, 0, 0);
  const now = state(action, move, 0, 0);
  const step = (time: number): void => {
    const dt = Math.min(0.1, (time - last) / 1000);
    last = time;
    pending += dt * 60;
    while (pending >= 1) {
      pending -= 1;
      prev.actionTick = tick;
      tick = tick + 1 >= length ? 0 : tick + 1;
      // Between repeats a move rests in idle, as it would in a fight.
      const resting = def !== undefined && tick >= length - 20;
      prev.action = now.action;
      prev.move = now.move;
      now.action = resting ? 'idle' : action;
      now.move = resting ? null : move;
      now.actionTick = tick;
    }
    animator.update(prev, now, pending, dt);
    model.root.rotation.y = (55 * Math.PI) / 180;
    model.updateSprings(dt);
    frame(0, 0, WIDTH, HEIGHT, 2.8, 1.1);
    renderer.render(scene, camera);
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

declare global {
  interface Window { __ready?: boolean }
}

setPush('light', 'front');
const playing = params.get('play');
const sheet = params.get('sheet') ?? '';
if (playing === 'combo') {
  playCombo();
} else if (playing) {
  play(playing);
} else if (params.has('hit') && params.has('tick')) {
  drawSheet([hitCell(forceParam(), fromParam(), Number(params.get('tick')), secondParam())], 1);
} else if (sheet === 'combo') {
  comboSheet();
} else if (sheet === 'air' || sheet === 'splat' || sheet === 'slip' || sheet === 'chase') {
  states(sheet);
} else {
  const sheets: Record<string, () => [Cell[], number]> = {
    turnaround, expressions, actions, moves, cinematic: cinematics, hits: hits4, hitstrip: strip, block: blocks,
  };
  const [cells, columns] = (sheets[sheet] ?? turnaround)();
  drawSheet(cells, columns);
}
window.__ready = true;
