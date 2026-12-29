/** What plays behind the menus. */
import { Vector3, type PerspectiveCamera } from 'three';
import type { Graphics, ScreenId } from '../core/contracts';
import { wrapAngle } from '../core/math';
import type { FighterId } from '../core/types';
import { createCameraRig } from '../render/cameraRig';
import type { PlaceId } from '../core/contracts';
import { MOST, pretend, resetActors, type Cast } from './cast';
import type { QuillProps } from './props/quill';
import { PAIR } from './roster';
import { newShot } from './shots';

/** `beside` is the pair close up, right of the settings panel, or what the chosen row is best seen on. */
type Scene = 'duo' | 'beside' | 'solo' | 'winner';

const ORBIT_SPEED = 0.08;
const ORBIT_RADIUS = 7;
/** Sideways shifts that put a fighter right of the screen's middle, clear of the plates. */
const BESIDE_GATE = -1.15;
const BESIDE_RESULTS = -0.93;
/** The settings panel's width: 480 of the 1280 the interface is designed at, or 720 high on a wider window. */
const panelShare = (aspect: number): number => Math.min(480 / 1280, 480 / (720 * aspect));
/** How far the two beside the settings stand from the middle. */
export const APART = 0.7;
/** The window the places below are framed for. A narrower one sees more, so that nothing is cut off at the sides. */
const FRAMED = 16 / 9;
/** How fast the camera goes to another place: all but there within half a second. */
const GLIDE = 9;

/** Where the camera stands and looks while the settings are open, and how the two are turned. */
interface Place {
  eye: readonly [number, number, number];
  at: readonly [number, number, number];
  fov: number;
  turn: readonly [number, number];
}
/** Half turned to each other, the sun on their faces and their shadows falling behind. */
const TURNED = [0.5, -0.5] as const;
const PAIR_VIEW: Place = { eye: [0, 1.3, 4.6], at: [0, 0.85, 0], fov: 38, turn: TURNED };
/** Low, over the puddle they stand in. */
const PUDDLE: Place = { eye: [0, 1.15, 3.7], at: [0, 0.25, 0.3], fov: 40, turn: TURNED };
/** What the rows below look at that only the clock tower has: its puddles and its lamps. In another arena they show the pair. */
const TOWERS: ReadonlySet<keyof Graphics> = new Set(['reflections', 'caustics', 'glow']);
/** Rows whose work is hard to make out on the pair as a whole. */
export const PLACES: Partial<Record<keyof Graphics, Place>> = {
  reflections: PUDDLE,
  // Down on the stone of a puddle behind them, where the threads of light are brightest.
  caustics: { eye: [-1, 2.8, -1.6], at: [-2.8, 0, -4.6], fov: 40, turn: TURNED },
  // From above, the shadows from the feet to where the heads fall.
  shadows: { eye: [3.6, 2.8, 1], at: [1.6, 0, -0.8], fov: 40, turn: TURNED },
  // Waist to feet, half side on, turned from the sun: it darkens only the light from all around.
  occlusion: { eye: [2.2, 0.8, -1.6], at: [0.7, 0.55, 0], fov: 36, turn: [0.5, 1.7] },
  // The sun behind her hair.
  scattering: { eye: [1.96, 1.45, -0.34], at: [0.7, 1.32, 0], fov: 30, turn: [0.5, 1.5] },
  materials: { eye: [0.4, 1.75, 2.1], at: [0.7, 0.75, 0], fov: 34, turn: TURNED },
  // A lamp by the wall, away from the sun, with the city's windows behind it.
  glow: { eye: [11.2, 2.4, -8.2], at: [14, 2.9, -10.2], fov: 42, turn: TURNED },
  // From below, hair and shoulders against the sky.
  smoothing: { eye: [1, 0.75, 1.8], at: [0.7, 1.45, 0], fov: 28, turn: TURNED },
};
/** Seconds the highlight has to rest on somebody before they are built. */
export const REST = 0.15;

/** `arena`: which one stands behind the menus. It is the last fight's. */
export function createBackdrop(cast: Cast, camera: PerspectiveCamera, arena: () => PlaceId = () => 'tower') {
  const shot = newShot();
  let rig = createCameraRig(camera);
  let scene: Scene | null = null;
  let shown: FighterId | null = null;
  let tick = 0;
  let angle = 0.6;
  /** Beside the settings: where the camera and the two are on their way to their place. */
  const eye = new Vector3();
  const at = new Vector3();
  const goal = new Vector3();
  const aim = new Vector3();
  const side = new Vector3();
  let fov = PAIR_VIEW.fov;
  let turnA = 0;
  let turnB = 0;
  /** Where the highlight is and for how long, and whom the menus showed alone last: they stay up until the next is ready. */
  let aimed: FighterId | null = null;
  let rest = 0;
  let solo: FighterId = PAIR[0];
  /** What has been asked of the cast and may still be on its way. */
  let asked = '';

  /** Has these built, and keeps of the others whoever fits: the person's own first, then the latest. */
  function need(ids: readonly FighterId[], own: FighterId): void {
    if (ids.every((id) => cast.has(id))) {
      asked = '';
      return;
    }
    const key = ids.join();
    if (key === asked) return;
    asked = key;
    const others = cast.present.map((a) => a.id).reverse();
    cast.want([...new Set([...ids, own, solo, ...others])].slice(0, MOST)).catch((error: unknown) => console.error(error));
  }

  /** Who the menus show alone: the highlighted one once they are there, whoever was before until then. */
  function choose(highlighted: FighterId, own: FighterId, dt: number): FighterId {
    if (highlighted !== aimed) {
      aimed = highlighted;
      rest = 0;
    } else rest += dt;
    if (cast.has(highlighted)) {
      solo = highlighted;
      asked = '';
    } else if (rest >= REST) need([highlighted], own);
    if (!cast.has(solo) && cast.present.length > 0) solo = cast.present[0]!.id;
    return solo;
  }

  function set(next: Scene, who: FighterId): void {
    if (next === scene && who === shown) return;
    scene = next;
    shown = who;
    tick = 0;
    // A fresh rig takes back the shadow focus from the fight's.
    rig = createCameraRig(camera);
    resetActors(cast);
  }

  /** Quill is known by their kites: up while they are shown alone, on their strings beside them. */
  function hoverKites(): void {
    if (shown !== 'quill' || !cast.has('quill')) return;
    (cast.get('quill').props as QuillProps | null)?.hover(tick);
  }

  /** Every frame, since a fighter may have only just been built. */
  function cull(): void {
    const pair = scene === 'duo' || scene === 'beside';
    for (let k = 0; k < cast.present.length; k++) {
      const { id, model } = cast.present[k]!;
      model.root.visible = pair ? PAIR.includes(id) : id === shown;
    }
  }

  function show(who: FighterId, win: boolean, x: number, yaw: number, dt: number): void {
    if (!cast.has(who)) return;
    const actor = cast.get(who);
    pretend(actor, win ? 'win' : 'idle', tick, x, 0, 0, yaw, dt);
    actor.model.updateSprings(dt);
  }

  /** Goes toward the place for this row, or all the way when `share` is 1. */
  function glide(place: Place, share: number, dt: number): void {
    turnA += wrapAngle(place.turn[0] - turnA) * share;
    turnB += wrapAngle(place.turn[1] - turnB) * share;
    show(PAIR[0], false, -APART, turnA, dt);
    show(PAIR[1], false, APART, turnB, dt);

    goal.set(place.eye[0], place.eye[1], place.eye[2]);
    aim.set(place.at[0], place.at[1], place.at[2]);
    const wider = Math.max(1, FRAMED / camera.aspect);
    const half = Math.atan(Math.tan((place.fov * Math.PI) / 360) * wider);
    // The camera stands left of its subject by as much as the panel covers, so that it sits in the middle of the rest.
    const aside = panelShare(camera.aspect) * goal.distanceTo(aim) * Math.tan(half) * camera.aspect;
    side.set(goal.z - aim.z, 0, aim.x - goal.x).setLength(aside);
    eye.lerp(goal.sub(side), share);
    at.lerp(aim.sub(side), share);
    fov += ((half * 360) / Math.PI - fov) * share;
    shot.position.copy(eye);
    shot.target.copy(at);
    shot.fov = fov;
  }

  return {
    /**
     * `row`: what the settings screen explains, null for nothing in particular. `own`: whom the person has picked to fight as,
     * kept while they look through the others.
     */
    frame(
      screen: ScreenId, dt: number, highlighted: FighterId, winner: FighterId, gated: boolean, row: keyof Graphics | null = null,
      own: FighterId = highlighted,
    ): void {
      // While something loads, nothing changes behind it: whoever is being built for a fight is left to it.
      if (screen === 'loading') {
        // No kite hangs on into a fight.
        if (scene === 'solo' && shown === 'quill' && cast.has('quill')) cast.get('quill').props?.reset();
        return;
      }
      // A team fight holds four. The results keep them for a rematch; every other screen gives one back.
      if (screen !== 'results' && cast.present.length > MOST) {
        const keep = [highlighted, own, ...PAIR, ...cast.present.map((a) => a.id)].filter((id) => cast.has(id));
        cast.want([...new Set(keep)].slice(0, MOST)).catch((error: unknown) => console.error(error));
      }
      const fresh = scene !== 'beside';
      if (screen === 'results') {
        need([winner], own);
        set('winner', winner);
      } else if (screen === 'select' || screen === 'practice' || screen === 'moves') {
        // The move list keeps the select screen's picture behind it.
        set('solo', choose(highlighted, own, dt));
      } else {
        need(PAIR, own);
        set(screen === 'settings' ? 'beside' : 'duo', PAIR[0]);
      }
      cull();
      tick += dt * 60;

      let x = 0;
      if (scene === 'duo') {
        angle += dt * ORBIT_SPEED;
        show(PAIR[0], false, -1.6, Math.PI / 2, dt);
        show(PAIR[1], false, 1.6, -Math.PI / 2, dt);
        shot.position.set(Math.sin(angle) * ORBIT_RADIUS, 2.1, Math.cos(angle) * ORBIT_RADIUS);
        shot.target.set(0, 1.15, 0);
        shot.fov = 45;
      } else if (scene === 'beside') {
        const there = row && (arena() === 'tower' || !TOWERS.has(row)) ? PLACES[row] : undefined;
        glide(there ?? PAIR_VIEW, fresh ? 1 : 1 - Math.exp(-GLIDE * dt), dt);
      } else if (scene === 'winner') {
        x = BESIDE_RESULTS;
        show(winner, true, 0, 0.15, dt);
        shot.position.set(x, 1.2, 4.2);
        shot.target.set(x, 1, 0);
        shot.fov = 40;
      } else {
        const practice = screen === 'practice';
        x = practice && gated ? BESIDE_GATE : 0;
        show(solo, false, 0, 0, dt);
        hoverKites();
        shot.position.set(x, 1.25, practice ? 4.9 : 4.3);
        shot.target.set(x, practice ? 1.05 : 0.95, 0);
        shot.fov = 40;
      }
      rig.setShot(shot);
    },
    /** The fight has used the models; set them up afresh next time. */
    invalidate(): void {
      scene = null;
      asked = '';
    },
  };
}
