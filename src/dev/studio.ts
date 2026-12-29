/**
 * A fighter in a plain photo studio, seen from several sides in one picture. No arena is built, so a picture is cheap.
 * views= names from VIEWS with commas, in the order shown; cols= pictures in a row; pose= a name from POSES, or in its place
 * action= or move= with tick= from her own style;
 * look= degrees her head is turned to her left, neck included (the front view: 28 looks into the camera);
 * fighter= whom (tamsin); body=old one who is drawn anew as they were before (in the game for all but Tamsin), everyone else as they are; parts=1 her metal parts laid out instead of her; expression=; light=studio|dusk|night, as in the arenas; back=1 the studio wall
 * grey instead of blue; tris=1 writes the triangles into the page's stats; gfx= and single settings as on look.html.
 */
import { CanvasTexture, Mesh, PlaneGeometry, Quaternion, ShadowMaterial, SRGBColorSpace, Vector3 } from 'three';
import type { Object3D } from 'three';
import { TAMSIN } from '../characters/tamsin';
import { tamsinPose } from '../characters/tamsinMoves';
import { designOf, styleOf } from '../characters';
import { human } from '../characters/human';
import { createStyledAnimator } from '../characters/animator';
import type { MeshBuilder } from '../characters/meshBuilder';
import { assembleFighter } from '../characters/model';
import { loadMotionLibrary } from '../characters/motion';
import { key } from '../characters/poseParams';
import type { PoseSpec } from '../characters/poseParams';
import type { Expression } from '../core/contracts';
import type { FighterAction, FighterId, FighterState, MoveSlot } from '../core/types';
import { PLACE_LIGHT } from '../render/shared';
import { createStage } from '../render/stage';
import { SUN_DIR } from '../render/sun';
import { graphicsFrom } from './graphicsFromUrl';

const params = new URLSearchParams(location.search);
const who = (params.get('fighter') ?? 'tamsin') as FighterId;

/** Degrees she is turned to the picture's right, the height looked at, metres away, the lens, how far the eye is above, and aside. */
type View = readonly [turn: number, look: number, away: number, fov: number, above: number, aside?: number];
const VIEWS: Record<string, View> = {
  front: [-28, 0.9, 9, 13.2, 0.1], straight: [0, 0.9, 9, 13.2, 0.1], back: [180, 0.9, 9, 13.2, 0.1], side: [-90, 0.9, 9, 13.2, 0.1],
  far: [-60, 0.9, 6.3, 34, 0.5],
  face: [-28, 1.65, 3.4, 8, 0.02], facefront: [0, 1.65, 3.4, 8, 0.02], profile: [-90, 1.65, 3.4, 8, 0.02], other: [35, 1.65, 3.4, 8, 0.02],
  headback: [180, 1.65, 3.4, 8.5, 0.15], top: [-28, 1.68, 3.4, 8.5, 1.9], under: [-28, 1.62, 3.4, 8, -0.9],
  torso: [-28, 1.28, 4.5, 10.5, 0.05], torsoback: [160, 1.28, 4.5, 10.5, 0.05], torsoside: [80, 1.28, 4.5, 10.5, 0.05],
  hips: [-28, 0.98, 4.5, 9, 0.05], legs: [-28, 0.45, 5, 12, 0.3], boots: [-35, 0.22, 4, 9, 0.5], tails: [150, 0.7, 6, 12, 0.1],
  handL: [0, -1, 2.6, 7, 0.1], handR: [-20, -2, 2.6, 7, 0.1], weapon: [-60, -3, 4.5, 14, 0.1], weaponflat: [0, -3, 4.5, 14, 0.1],
};

/** Poses for looking at her, over her stance. `stand` is that of the picture she is made after, `stretch` the arms-out rest. */
const POSES: Record<string, PoseSpec> = {
  // A duelist's guard: weight on the bent right leg, the left one out to the side, the blade low before her, her open left hand
  // held out to whoever comes next. Her eyes are on the camera.
  stand: {
    hip: [-0.05, -0.06, 0], hipRot: [-0.02, 0.06, 0.06], spine: [-0.04, 0.04, -0.08], head: [0.05, 0.36, 0.05],
    handR: [-0.36, 0.97, 0.14], elbowR: [-1, 0.1, -0.5], thumbR: [-0.62, -0.66, 0.42], fingerR: [0, 0, 0],
    handL: [0.42, 1.17, 0.3], elbowL: [0.6, -0.9, -0.4], fingerL: [0.8, 0.12, 0.6], thumbL: [0.45, 0.5, -0.74], curlL: [0.3, 0.12, 0.05],
    footL: [0.31, 0.09, 0.1], footR: [-0.17, 0.09, -0.06], footLRot: [0.6, 0], footRRot: [-0.35, 0], twoHand: [0, 0],
  },
  lunge: {
    hip: [0.02, -0.34, 0], hipRot: [0.12, 0.35, 0], spine: [0.12, 0.12, 0], head: [-0.1, -0.35, 0],
    handR: [-0.62, 1.42, -0.2], elbowR: [-0.6, -0.5, -0.6], thumbR: [-0.92, 0.25, 0.25], fingerR: [0, 0, 0],
    handL: [0.5, 1.0, 0.42], elbowL: [1, -0.3, -0.4], fingerL: [0.5, -0.35, 0.8], curlL: [0.25, 0.05, 0.1],
    footL: [0.44, 0.09, 0.36], footR: [-0.42, 0.09, -0.34], footLRot: [0.4, 0], footRRot: [-0.6, 0.1], twoHand: [0, 0],
  },
  reach: {
    hip: [0, -0.06, 0], hipRot: [0, 0.3, 0], spine: [0, 0.1, 0], head: [0, -0.3, 0],
    handR: [-0.55, 1.72, 0.1], elbowR: [-1, -0.4, -0.2], thumbR: [-0.3, 0.9, 0.2], fingerR: [0, 0, 0],
    handL: [0.62, 1.5, 0.1], elbowL: [0.4, -1, -0.2], fingerL: [0.9, 0.2, 0.2], curlL: [0, 0, 0], twoHand: [0, 0],
    footL: [0.2, 0.3, 0.42], footR: [-0.12, 0.09, -0.1], footLRot: [0.2, 0.3], kneeL: [0.1, 0.3, 1],
  },
  stretch: {
    hip: [0, 0, 0], hipRot: [0, 0, 0], spine: [0, 0, 0], head: [0, 0, 0],
    handR: [-0.6, 1.2, 0.02], elbowR: [-0.5, -1, -0.2], thumbR: [0, 0, 1], fingerR: [0, 0, 0], curlR: [0.9, 0.9, 0.6],
    handL: [0.6, 1.2, 0.02], elbowL: [0.5, -1, -0.2], fingerL: [0, 0, 0], curlL: [0, 0, 0], twoHand: [0, 0],
    footL: [0.13, 0.09, 0], footR: [-0.13, 0.09, 0], footLRot: [0.15, 0], footRRot: [-0.15, 0],
  },
};

/** Full light on a surface comes out as its own colour, near enough, so she can be held against the picture. */
const LIGHTS: Record<string, { color: number; strength: number; sky: number; skyColor: number; groundColor: number }> = {
  studio: { color: 0xfff4e8, strength: 3.5, sky: 1.0, skyColor: 0xb4bcd8, groundColor: 0x5a5468 },
  night: { color: 0xb4ccff, strength: 2.2, sky: 1.1, skyColor: 0x8c86d8, groundColor: 0x5a3a4e },
};

const names = (params.get('views') ?? 'front,face,back').split(',').filter((n) => n in VIEWS);
const cols = Number(params.get('cols') ?? names.length);
const rows = Math.ceil(names.length / cols);
const width = Math.floor(window.innerWidth / cols);
const height = Math.floor(window.innerHeight / rows);

const view = document.querySelector<HTMLCanvasElement>('#view')!;
view.style.width = `${width}px`;
view.style.height = `${height}px`;
const sheet = document.querySelector<HTMLCanvasElement>('#sheet')!;
sheet.width = width * cols;
sheet.height = height * rows;
const paper = sheet.getContext('2d')!;

Object.assign(PLACE_LIGHT, LIGHTS[params.get('light') ?? 'studio'] ?? {});
const stage = createStage(view);
stage.setGraphics({ ...graphicsFrom(new URLSearchParams(`gfx=ultra&reflections=off&caustics=0&${params}`)), adaptive: false });
stage.setAutoScale(false);
stage.setSurroundings('dusk');

/** The wall behind her: blue-grey, lighter toward the floor. */
function wall(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2;
  canvas.height = 256;
  const g = canvas.getContext('2d')!;
  const fade = g.createLinearGradient(0, 0, 0, 256);
  for (const [at, colour] of params.get('back') === '1' ? [[0, '#77777c'], [1, '#a5a5aa']] as const
    : [[0, '#1f2130'], [0.55, '#383a4b'], [0.8, '#4a4859'], [1, '#413f50']] as const) fade.addColorStop(at, colour);
  g.fillStyle = fade;
  g.fillRect(0, 0, 2, 256);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
stage.scene.background = wall();
const floor = new Mesh(new PlaneGeometry(30, 30).rotateX(-Math.PI / 2), new ShadowMaterial({ color: 0x14121f, opacity: 0.55 }));
floor.receiveShadow = true;
stage.scene.add(floor);

const library = await loadMotionLibrary();
/** Her metal parts on a board, from a file that may not be there yet. */
const boards = import.meta.glob<{ parts(b: MeshBuilder): void }>('./studioParts.ts');
const board = params.get('parts') === '1' ? await boards['./studioParts.ts']?.() : undefined;
const old = params.get('body') === 'old';
if (!old) human.on.add(who);
const design = old && who === 'tamsin' ? TAMSIN : designOf(who);
const style = styleOf(who);
const model = assembleFighter(board ? { ...design, body: (b) => { board.parts(b); return []; }, weapon: undefined } : design, library);
/** The poses above are Tamsin's; the others stand in the guard of their own style. */
const pose = tamsinPose(POSES[params.get('pose') ?? 'stand'] ?? POSES['stand']!);
const posed = who === 'tamsin' ? { ...style, states: { ...style.states, guard: [key(0, pose)] } } : style;
const move = params.get('move') as MoveSlot | null;
const own = move ? 'attack' : params.get('action') as FighterAction | null;
// A pose is shown as her guard, which is held as long as one likes.
const action = own ?? (who === 'tamsin' ? 'guard' : 'idle');
const animator = createStyledAnimator(model, library, own ? style : posed);
stage.scene.add(model.root);

/** The sun stands to the picture's left of the camera, a third of the way round, as in the picture she is made after. */
const bearing = Math.atan2(SUN_DIR.x, SUN_DIR.z) + (40 * Math.PI) / 180;
const toCamera = new Vector3(Math.sin(bearing), 0, Math.cos(bearing));
const aside = new Vector3(toCamera.z, 0, -toCamera.x);
const target = new Vector3();

const UP = new Vector3(0, 1, 0);
const by = new Quaternion();
const above = new Quaternion();
/** Turns a bone about the vertical. */
function turned(bone: Object3D, angle: number): void {
  bone.parent!.updateWorldMatrix(true, false);
  bone.parent!.getWorldQuaternion(above);
  by.setFromAxisAngle(UP, angle).premultiply(above.clone().invert()).multiply(above);
  bone.quaternion.premultiply(by);
}

function stand(turn: number): void {
  const s: FighterState = {
    id: who, controller: 'cpu', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, facing: bearing + (turn * Math.PI) / 180,
    hp: 1000, maxHp: 1000, meter: 0, guardStamina: 100, heat: 0, overheat: 0, action, actionTick: Number(params.get('tick') ?? 40), move,
    comboHits: 0, specialCooldown: 0, dashCooldown: 0, invulnerable: 0, stepSide: 1, own: 0, seeds: 0, rooted: 0, fallen: 0, partner: null,
    tagWait: 0, doubleX: 0, doubleZ: 0, doubleFacing: 0, doubleTicks: 0, slips: 4,
  };
  for (let i = 0; i < 3; i++) animator.update(s, s, 1, 1);
  // A fighter who waits keeps the eyes on the foe, whatever the pose says; the studio turns the head after that.
  const look = (Number(params.get('look') ?? 0) * Math.PI) / 180;
  turned(model.bones.neck, look * 0.4);
  turned(model.bones.head, look * 0.6);
  const expression = params.get('expression') as Expression | null;
  if (expression || !own) model.setExpression(expression ?? 'calm');
  for (let i = 0; i < 120; i++) model.updateSprings(1 / 60);
  model.root.updateMatrixWorld(true);
}

function aim([, look, away, fov, above, side = 0]: View): void {
  if (look === -1) model.bones.handL.getWorldPosition(target);
  else if (look === -2) model.bones.handR.getWorldPosition(target);
  else if (look === -3) target.lerpVectors(model.weaponBase.getWorldPosition(target).clone(), model.weaponTip.getWorldPosition(new Vector3()), 0.6);
  // The heights are Tamsin's: a smaller or taller one is looked at in the same places.
  else target.set(0, look * (design.head.chinY / 1.514), 0);
  // The heads of the others are where their own stance puts them.
  if (who !== 'tamsin' && look > 1.6) {
    model.bones.head.getWorldPosition(target);
    target.y += design.head.height * design.head.scale * 0.55;
  }
  const { camera } = stage;
  camera.aspect = width / height;
  // Close up the narrow side of the picture holds what is looked at; a whole body needs 1.3 m across for the blade.
  const tall = 2 * away * Math.tan((fov * Math.PI) / 360);
  const wide = tall < 1.5 ? tall : 1.3;
  camera.fov = (Math.atan(Math.max(tall, wide / camera.aspect) / 2 / away) * 360) / Math.PI;
  camera.position.copy(target).addScaledVector(toCamera, away).addScaledVector(aside, side);
  camera.position.y += above;
  camera.lookAt(target);
  camera.updateProjectionMatrix();
}

let shown = 0;
let drawn = 0;
function frame(): void {
  const v = VIEWS[names[shown]!]!;
  if (drawn === 0) {
    stand(v[0]);
    aim(v);
  }
  stage.render(16);
  // A few frames, for what is loaded late and for the shadow map.
  if (++drawn > 4) {
    paper.drawImage(view, (shown % cols) * width, Math.floor(shown / cols) * height, width, height);
    drawn = 0;
    shown++;
  }
  if (shown < names.length) requestAnimationFrame(frame);
  else {
    if (params.get('tris') === '1') window.__stats = { triangles: model.triangles } as unknown as typeof window.__stats;
    window.__ready = true;
  }
}
requestAnimationFrame(frame);
