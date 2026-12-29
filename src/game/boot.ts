/** Loads the game behind the loading screen and draws everything once, so no fight frame has to compile. */
import { Object3D, Vector3 } from 'three';
import { loadMotionLibrary, type MotionLibrary } from '../characters/motion';
import type { ArenaMood, ArenaView, Fx, FxKind, GameUi, PlaceId, Settings, Stage } from '../core/contracts';
import { createArena } from '../render/arena';
import { loadSurfaces, type Surfaces } from '../render/arena/surfaces';
import { createCameraRig } from '../render/cameraRig';
import { createFx } from '../render/fx';
import { createPrograms } from '../render/programs';
import { FLASH } from '../render/shared';
import { createStage } from '../render/stage';
import { breathe } from './breathe';
import { createCast, pretend, thingsOf, type Cast } from './cast';
import type { FighterId } from '../core/types';
import { PAIR, ROSTER } from './roster';
import { newShot } from './shots';

export interface World {
  stage: Stage;
  arena: ArenaView;
  fx: Fx;
  cast: Cast;
  /**
   * After the graphics came back: compiles and uploads what loading did, a mood a frame, and takes the photographs again.
   * The running fight is left as it was, but for effects still in the air. False when it was cut short because the
   * graphics went again or another call began: the drawing is then theirs who bring them back, or that call's.
   */
  restore(): Promise<boolean>;
  /** The same for another number of samples a pixel, which the photographs do not have. */
  resample(): Promise<boolean>;
  /**
   * What loading left for later: all that the menus do not show. Built and drawn a piece a frame behind them, and to be
   * done before a fight. False when it was cut short, as in `restore`. Null when nothing was left.
   */
  complete(): Promise<boolean> | null;
  /**
   * Puts another place where the court stands, and does all that must follow: its programs built ahead, its moods
   * warmed, its photographs taken. The one way to change it, behind the loading screen. False when cut short, as in
   * `restore`.
   */
  setPlace(id: PlaceId): Promise<boolean>;
  /** Draws whoever is there now once, behind the loading screen, for a fight that may not stutter when one comes on. */
  warmUp(): void;
  /** Whether all of these are there and have been drawn. */
  isDrawn(ids: readonly FighterId[]): boolean;
}

/** A file from `npm run setup` could not be read. */
export class MissingFile extends Error {}

const KINDS: readonly FxKind[] = [
  'spark', 'impactLight', 'impactHeavy', 'guard', 'perfect', 'dust', 'steam', 'ring', 'gears', 'ember', 'slash',
  'splash', 'chips', 'blast', 'slip',
];
/** One of the painted moods stands for all: they share their programs. The last is the one a fight begins in. */
const MOODS: readonly (readonly [ArenaMood, number])[] = [
  ['midnight', 0.5], ['midnight', 1], ['boiler', 0.5], ['boiler', 1], ['orchard', 0.5], ['orchard', 1], ['dusk', 0],
];
/** Programs the driver has in hand at once: behind a notice or the loading screen, and behind the menus, where each may hold up a frame. */
const MANY = 6;
const FEW = 1;
const many = (): number => MANY;

export async function loadWorld(canvas: HTMLCanvasElement, ui: GameUi, settings: Settings): Promise<World> {
  const step = async (progress: number, label: string): Promise<void> => {
    ui.setLoading(progress, label);
    await breathe();
  };

  await step(0.05, 'Reading the motion library');
  let library: MotionLibrary;
  let surfaces: Surfaces;
  try {
    library = await loadMotionLibrary();
    await step(0.15, 'Laying the stone');
    surfaces = await loadSurfaces();
  } catch (error) {
    throw new MissingFile('A game file did not load', { cause: error });
  }
  await step(0.25, 'Raising the clock tower');
  const stage = createStage(canvas);
  // Whoever starts the game listens only once it is loaded.
  let cameBack = false;
  stage.onGraphics((state) => {
    if (state === 'back') cameBack = true;
  });
  // Before anything is drawn.
  stage.setGraphics(settings.graphics);
  const built = createArena(stage, surfaces);
  // The arena cannot say which mood is on, and drawing the others must give it back.
  let mood: ArenaMood = 'dusk';
  let blend = 0;
  const arena: ArenaView = {
    ...built,
    get place() {
      return built.place;
    },
    setPlace: (id) => world.setPlace(id),
    setMood(next, by) {
      mood = next;
      blend = by;
      built.setMood(next, by);
    },
  };
  const before = stage.scene.children.length;
  const fx = createFx(stage.scene);
  const effects = stage.scene.children.slice(before);
  fx.setAmount(settings.graphics.particles);
  const programs = createPrograms(stage.renderer, stage.camera, stage.scene);
  /** Somebody who already waits for a fight has nothing else to see. */
  const most = (): number => (ui.screen === 'loading' ? MANY : FEW);
  // So that the driver is at work while the fighters are built.
  const ready = programs.ahead ? [programs.build([stage.scene], false, many, breathe)] : [];
  const cast = createCast(library, stage.scene);
  cast.onBuilt(({ model, props }) => {
    const shown = props?.objects.filter((o) => o.visible) ?? [];
    if (programs.ahead) ready.push(programs.build([model.root, model.afterimages, ...shown], false, many, breathe));
  });
  for (let i = 0; i < PAIR.length; i++) {
    await step(0.55 + (i / PAIR.length) * 0.2, ROSTER[PAIR[i]!].loading);
    await cast.want(PAIR.slice(0, i + 1));
  }

  /** Whatever comes and goes with the fight, of everybody who is there now. */
  const inPicture = (): Object3D[] => [
    ...effects, ...cast.present.flatMap(thingsOf),
  ];
  /** Photographs the arena alone, in every mood or only as it is. */
  const photograph = (all = true): void => {
    const hidden = inPicture();
    const was = { mood, blend };
    const shown = hidden.map((o) => o.visible);
    const reach = stage.contacts.map((c) => c.w);
    const around = stage.casters.map((c) => c.w);
    const flash = FLASH.uFlashColor.value.clone();
    for (const o of hidden) o.visible = false;
    for (const c of stage.contacts) c.w = 0;
    for (const c of stage.casters) c.w = 0;
    FLASH.uFlashColor.value.setScalar(0);
    // At the clock's zero, so that the metal mirrors the same arena however late they are taken. Only midnight has parts
    // that are moved from here, and only while it is on.
    if (all) {
      arena.setMood('midnight', 1);
      arena.update(0, 0);
      arena.photograph();
      arena.setMood(was.mood, was.blend);
    } else stage.captureSurroundings(mood);
    hidden.forEach((o, i) => o.visible = shown[i]!);
    stage.contacts.forEach((c, i) => c.w = reach[i]!);
    stage.casters.forEach((c, i) => c.w = around[i]!);
    FLASH.uFlashColor.value.copy(flash);
  };
  /** Draws everybody who is there in this mood, and leaves the picture as it was. */
  const redraw = ([next, by]: (typeof MOODS)[number]): void => {
    const all = inPicture();
    const shown = all.map((o) => o.visible);
    const was = { mood, blend };
    const { camera } = stage;
    const view = { position: camera.position.clone(), quaternion: camera.quaternion.clone(), fov: camera.fov };
    // The fight's own, which its shadows follow.
    const focus: unknown = camera.userData['focus'];
    const flash = FLASH.uFlashColor.value.clone();
    for (const o of all) o.visible = true;
    warm(world, next, by);
    arena.setMood(was.mood, was.blend);
    all.forEach((o, i) => o.visible = shown[i]!);
    camera.position.copy(view.position);
    camera.quaternion.copy(view.quaternion);
    camera.fov = view.fov;
    camera.updateProjectionMatrix();
    camera.userData['focus'] = focus;
    FLASH.uFlashColor.value.copy(flash);
    for (const { model } of cast.present) drawn.add(model);
  };
  let calls = 0;
  /** Whether everything there is has been drawn and photographed. */
  let whole = false;
  /**
   * Draws all moods with a frame of the page before each, so that it never stands still for long. Every piece finds the
   * picture as it is by then and leaves it so. The photographs come last, when the moods have brought all they need.
   */
  const redrawAll = async (photographs: boolean, most = many): Promise<boolean> => {
    const call = ++calls;
    const gl = stage.renderer.getContext();
    if (photographs && programs.ahead) {
      await breathe();
      if (call !== calls || gl.isContextLost()) return false;
      await programs.build([stage.scene], true, most, breathe, () => call === calls);
    }
    for (let i = 0; i < MOODS.length + (photographs ? 1 : 0); i++) {
      await breathe();
      if (call !== calls || gl.isContextLost()) return false;
      if (i < MOODS.length) redraw(MOODS[i]!);
      else photograph();
    }
    whole = true;
    return true;
  };
  /** The models that have been in a drawn picture: their shapes and pictures are with the graphics card. */
  const drawn = new WeakSet<object>();
  const world: World = {
    stage, arena, fx, cast,
    restore: () => redrawAll(true),
    setPlace(id) {
      if (id === built.place) return Promise.resolve(true);
      built.setPlace(id);
      // Until its own are taken, the photographs are the old arena's.
      whole = false;
      return redrawAll(true);
    },
    // Asked for before the rest was done, it does that too.
    resample: () => redrawAll(!whole),
    complete: () => (whole ? null : redrawAll(true, most)),
    warmUp() {
      settle(cast);
      // The arena has been drawn in all of them, and whoever has been built since needs nothing else in another.
      redraw(MOODS[MOODS.length - 1]!);
    },
    isDrawn: (ids) => ids.every((id) => cast.has(id) && drawn.has(cast.get(id).model)),
  };

  await step(0.75, 'Catching the light');
  await Promise.all(ready);
  // The settings take hold with a drawn frame, and the photographs are to be taken with them.
  const all = inPicture();
  const shown = all.map((o) => o.visible);
  for (const o of all) o.visible = false;
  stage.render(0);
  all.forEach((o, i) => o.visible = shown[i]!);
  for (const { model } of cast.present) model.root.visible = true;
  photograph(!programs.ahead);

  cast.present.forEach((actor, i) => pretend(actor, 'idle', 1, i ? 1 : -1, 0, 0, 0, 0));
  if (programs.ahead) {
    // As the menus show it. All else is drawn by `complete`.
    await step(0.9, 'Winding the clocks');
    stage.render(0);
  } else {
    settle(cast);
    for (const o of effects) o.visible = true;
    for (let i = 0; i < MOODS.length; i++) {
      await step(0.8 + (i / MOODS.length) * 0.19, 'Winding the clocks');
      warm(world, MOODS[i]![0], MOODS[i]![1]);
    }
    whole = true;
  }
  for (const { model } of cast.present) drawn.add(model);
  // Whoever is built from now on was not there to be drawn: what is theirs alone is compiled before they come in.
  cast.onBuilt((actor, wanted) => {
    if (programs.ahead) return programs.build(thingsOf(actor), true, most, breathe, wanted);
    for (const thing of thingsOf(actor)) stage.renderer.compile(thing, stage.camera, stage.scene);
  });
  await step(1, 'Ready');
  // What was photographed and compiled before that is gone, and once more if they go and come back during this.
  while (cameBack) {
    cameBack = false;
    await world.restore();
  }
  return world;
}

/** Half a second for hair and coats to come to rest. Not for what is on the screen, where they would jump. */
function settle({ present }: Cast): void {
  for (let k = 0; k < 30; k++) for (const { model } of present) model.updateSprings(1 / 60);
}

/** Draws one mood with everybody there, their props and the effects alive and nothing culled, then puts it all away. */
function warm({ stage, arena, fx, cast }: World, mood: ArenaMood, blend: number): void {
  const actors = cast.present;
  // Props show only while in use, and parts of a scenery only at their moment: all of it is drawn here.
  const extras: Object3D[] = actors.flatMap((actor) => actor.props?.objects ?? []);
  for (const { scenery } of actors) scenery?.root.traverse((o) => extras.push(o));
  const shown = extras.map((o) => o.visible);
  for (const o of extras) o.visible = true;
  for (const { model } of actors) model.leaveAfterimage(0.35);
  arena.setMood(mood, blend);
  arena.ripple(0, 0, 1);
  arena.update(0, 0);

  const shot = newShot();
  shot.position.set(0, 3, 8);
  shot.target.set(0, 1, 0);
  createCameraRig(stage.camera).setShot(shot);

  const at = new Vector3(0, 1.5, 0);
  for (const kind of KINDS) fx.burst(kind, at);
  // Trails of their own, so that no fighter has to move for one.
  const tip = new Object3D();
  const base = new Object3D();
  tip.position.set(0, 2, 0);
  base.position.set(0, 1, 0);
  for (const step of [0.03, 0.04]) {
    fx.trail(0, tip, base, true, 0xffffff);
    fx.trail(1, tip, base, true, 0xffffff);
    fx.update(step);
    tip.position.x = base.position.x = 0.3;
  }
  const culled: Object3D[] = [];
  stage.scene.traverse((o) => {
    if (!o.frustumCulled) return;
    o.frustumCulled = false;
    culled.push(o);
  });
  stage.render(0);
  for (const o of culled) o.frustumCulled = true;
  extras.forEach((o, i) => o.visible = shown[i]!);

  fx.clear();
  for (const { model } of actors) model.leaveAfterimage(0);
  // Long enough for the ring to be gone.
  arena.update(2, 0);
}
