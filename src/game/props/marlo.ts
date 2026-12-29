/**
 * The lamp on his back, which moves; the light he rides, the beam, two beams that meet, the jet of the rush, the
 * dazzle, and how much oil is left in the glass.
 *
 * The lamp's two bones are turned here, in `update` and in `cinematic`: both run after the pose and the springs of the
 * frame and before it is drawn, and nothing else writes these bones.
 */
import {
  BufferAttribute, BufferGeometry, Color, CustomBlending, DoubleSide, Group, Mesh, Quaternion, SrcColorFactor,
  Vector3, ZeroFactor, type Bone, type Object3D, type ShaderMaterial, type Side,
} from 'three';
import { B, RIG_BONES } from '../../characters/bones';
import { MARLO_COLOURS as C } from '../../characters/marlo/colours';
import { JOINT, LAMP } from '../../characters/marlo/lamp';
import { LAMP_DOWN } from '../../characters/marlo/standing';
import { rigid } from '../../characters/meshBuilder';
import { rigOf } from '../../characters/model';
import { rod, v } from '../../characters/shapes';
import type { FighterModel } from '../../core/contracts';
import { clamp, clamp01, damp, lerp, smoothstep } from '../../core/math';
import type { MatchState, PlayerIndex, ProjectileState } from '../../core/types';
import { paintMaterial } from '../../render/arena/paint';
import { createReveal } from '../../render/arena/reveal';
import { LAYER_NOT_MIRRORED } from '../../render/shared';
import { BEAM_LENGTH, BEAM_RADIUS, OIL_FULL } from '../../sim/traits/marlo';
import type { SimFighter, SimProjectile } from '../../sim/state';
import type { Props } from '../roster/types';
import { createParts, hidePart, partShown, type Piece } from '../scenery/kit';

/* Light and shade that can be seen through: the arena's own painted material, its colour given by each corner. */

/** Never cut away by the circle of a mood. */
const reveal = createReveal(1, { value: -1 }, { value: 0 }, { value: new Color() });

/** `add` lays light over what is behind it; `multiply` darkens it by the corner's own grey. */
export function lightMaterial(mode: 'add' | 'multiply', side: Side = DoubleSide): ShaderMaterial {
  const material = paintMaterial({ reveal, vertexColors: true, additive: mode === 'add', side });
  // Nor does the arena switch its cuts off: it only knows what is its own.
  material.defines['CUT'] = 0;
  if (mode === 'multiply') {
    material.transparent = true;
    material.depthWrite = false;
    material.blending = CustomBlending;
    material.blendSrc = ZeroFactor;
    material.blendDst = SrcColorFactor;
  }
  return material;
}

/** A mesh of light that is drawn anew each frame: no allocation once it is made. */
export interface Light {
  mesh: Mesh;
  /** The most it can hold. */
  triangles: number;
  begin(): void;
  /** Shows what was drawn since `begin`. */
  end(): void;
  /** One corner; three in a row are a face. */
  corner(x: number, y: number, z: number, color: Color, strength: number): void;
}

export function createLight(triangles: number, mode: 'add' | 'multiply', order: number): Light {
  const position = new BufferAttribute(new Float32Array(triangles * 9), 3);
  const colour = new BufferAttribute(new Float32Array(triangles * 9), 3);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', position);
  geometry.setAttribute('color', colour);
  const mesh = new Mesh(geometry, lightMaterial(mode));
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  mesh.visible = false;
  if (mode === 'multiply') mesh.layers.set(LAYER_NOT_MIRRORED);
  let count = 0;
  return {
    mesh,
    triangles,
    begin() {
      count = 0;
    },
    end() {
      // A face left half done is left out.
      count -= count % 3;
      geometry.setDrawRange(0, count);
      position.needsUpdate = true;
      colour.needsUpdate = true;
      mesh.visible = count > 0;
    },
    corner(x, y, z, c, strength) {
      if (count >= triangles * 3) return;
      position.setXYZ(count, x, y, z);
      colour.setXYZ(count, c.r * strength, c.g * strength, c.b * strength);
      count++;
    },
  };
}

const spanA = new Vector3();
const spanU = new Vector3();
const spanV = new Vector3();

/**
 * A strip from `a` to `b`, `wa` and `wb` to each side along the unit `side`: brightest down its middle and nothing at
 * its edges.
 */
export function band(l: Light, a: Vector3, b: Vector3, side: Vector3, wa: number, wb: number, c: Color, ia: number, ib: number): void {
  for (let s = 1; s >= -1; s -= 2) {
    l.corner(a.x, a.y, a.z, c, ia);
    l.corner(b.x, b.y, b.z, c, ib);
    l.corner(b.x + side.x * wb * s, b.y + side.y * wb * s, b.z + side.z * wb * s, c, 0);
    l.corner(a.x, a.y, a.z, c, ia);
    l.corner(b.x + side.x * wb * s, b.y + side.y * wb * s, b.z + side.z * wb * s, c, 0);
    l.corner(a.x + side.x * wa * s, a.y + side.y * wa * s, a.z + side.z * wa * s, c, 0);
  }
}

/** A flat round of light about `at`, spanned by the unit `u` and `v`, `r` wide, from `inner` to `outer` at its rim. */
export function disc(l: Light, at: Vector3, u: Vector3, w: Vector3, r: number, c: Color, inner: number, outer = 0, sides = 14): void {
  for (let i = 0; i < sides; i++) {
    l.corner(at.x, at.y, at.z, c, inner);
    onRing(l, at, u, w, (i / sides) * Math.PI * 2, r, c, outer);
    onRing(l, at, u, w, ((i + 1) / sides) * Math.PI * 2, r, c, outer);
  }
}

/** The corner `r` out from `at` at angle `a` in the plane of the unit `u` and `w`. */
function onRing(l: Light, at: Vector3, u: Vector3, w: Vector3, a: number, r: number, c: Color, strength: number): void {
  const cos = Math.cos(a) * r;
  const sin = Math.sin(a) * r;
  l.corner(at.x + u.x * cos + w.x * sin, at.y + u.y * cos + w.y * sin, at.z + u.z * cos + w.z * sin, c, strength);
}

/** A flat ring about `at`, from `inner` at radius `from` to nothing at `to`: the soft edge of a disc. */
export function halo(l: Light, at: Vector3, u: Vector3, w: Vector3, from: number, to: number, c: Color, inner: number, sides = 24): void {
  for (let i = 0; i < sides; i++) {
    const s = (i / sides) * Math.PI * 2;
    const t = ((i + 1) / sides) * Math.PI * 2;
    onRing(l, at, u, w, s, from, c, inner);
    onRing(l, at, u, w, s, to, c, 0);
    onRing(l, at, u, w, t, to, c, 0);
    onRing(l, at, u, w, s, from, c, inner);
    onRing(l, at, u, w, t, to, c, 0);
    onRing(l, at, u, w, t, from, c, inner);
  }
}

/** The skin of a cone from `a` to `b`, `ra` and `rb` wide, round its own axis. */
export function cone(l: Light, a: Vector3, b: Vector3, ra: number, rb: number, c: Color, ia: number, ib: number, sides = 12): void {
  spanA.subVectors(b, a).normalize();
  spanU.set(1, 0, 0);
  if (Math.abs(spanA.x) > 0.9) spanU.set(0, 0, 1);
  spanU.addScaledVector(spanA, -spanU.dot(spanA)).normalize();
  spanV.crossVectors(spanA, spanU);
  for (let k = 0; k < sides; k++) {
    const s = (k / sides) * Math.PI * 2;
    const t = ((k + 1) / sides) * Math.PI * 2;
    onRing(l, a, spanU, spanV, s, ra, c, ia);
    onRing(l, b, spanU, spanV, s, rb, c, ib);
    onRing(l, b, spanU, spanV, t, rb, c, ib);
    onRing(l, a, spanU, spanV, s, ra, c, ia);
    onRing(l, b, spanU, spanV, t, rb, c, ib);
    onRing(l, a, spanU, spanV, t, ra, c, ia);
  }
}

/* The lamp itself. */

/** Which way the lamp looks as it is built: forward and a little down. */
const AHEAD = new Vector3(0, -0.19, 1).normalize();
/** From the lamp's middle to its handle, to the top of its chimney and to the front of its glass, as built. */
const GRIP = new Vector3(0, 0.263, 0.139);
const CHIMNEY = new Vector3(0, 0.262, -0.078);
const FRONT = AHEAD.clone().multiplyScalar(0.29);
/** What turns it level, and what turns it to the floor. */
const LEVEL = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -0.188);
const DOWNWARD = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 1.3);
const UP = new Vector3(0, 1, 0);
const AS_BUILT = new Quaternion();
const REACH = LAMP.clone().sub(JOINT);

/** Middle of the head this far above its bone, and how near in a side view the lamp may come to it. */
const HEAD_UP = 0.09;
const HEAD_CLEAR = 0.42;
const HAND_CLEAR = 0.32;
/** No lower than this: it is about so far round. */
const LOWEST = 0.25;

/** One long and one thick, to be stretched between two points. */
const bar = (color: number): Piece => ({
  bones: 1,
  build(b) {
    rod(b, v(0, 0, 0), v(0, 1, 0), 1, 1, color, rigid(0), 6);
  },
});

const PALE = new Color(0xffe9a8);
const WHITE = new Color(0xfffdf0);
const WARM = new Color(0xffb04a);
const RED = new Color(0xff2a14);
const GREY = new Color(0xffffff);

/** How long the light takes to gutter out, and how long the flame jumps, ticks. */
const GUTTER = 12;
const JUMP = 14;
/** The beam is there this soon and gone this soon, ticks. */
const GROW = 2;
const FADE = 4;
/** How far the knot of two beams moves for each press more. */
const CREEP = 0.3;

export interface MarloProps extends Props {
  triangles: number;
  draws: number;
  bones: number;
}

/** The lamp's iron arm is the one added bone that hangs on his chest, and the lamp hangs on it. */
export function lampBones(skinBones: readonly Bone[], chest: Object3D): [arm: Bone, lamp: Bone] {
  const arm = skinBones.find((bone, i) => i >= RIG_BONES && bone.parent === chest)!;
  return [arm, arm.children[0] as Bone];
}

export function marloProps(model: FighterModel): MarloProps {
  const { rig } = rigOf(model);
  const [arm, lamp] = lampBones(rig.skinBones, model.bones.spine3);
  const armAt = arm.position.clone();
  // As built, whatever his standing pose has done to them since: upright in the world, on a chest at rest.
  const armTurn = rig.restQuat[B.spine3].clone().invert();
  const lampTurn = new Quaternion();
  const { spine3: chest, head, handR, handL } = model.bones;

  const kit = createParts([bar(C.iron), bar(C.iron), bar(C.brass), bar(C.strap)], null);
  const [linkA, linkB, crank, knob] = kit.bones as [Bone, Bone, Bone, Bone];
  const light = createLight(1500, 'add', 2);
  const shade = createLight(200, 'multiply', 1);
  const root = new Group();
  root.add(kit.root, light.mesh, shade.mesh);
  // None of it throws a shadow or darkens the floor beneath.
  root.userData['still'] = true;
  root.traverse((o) => {
    o.castShadow = false;
  });
  root.visible = false;

  // Everything below is in his own space: x to his left, y up, z forward.
  const chestTurn = new Quaternion();
  const restTurn = new Quaternion();
  const turn = new Quaternion();
  const goal = new Quaternion();
  const spare = new Quaternion();
  const joint0 = new Vector3();
  const rest = new Vector3();
  const at = new Vector3();
  const want = new Vector3();
  const joint = new Vector3();
  const headAt = new Vector3();
  const handAt = new Vector3();
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const mid = new Vector3();
  const side = new Vector3();
  const across = new Vector3();
  const dir = new Vector3();
  const lens = new Vector3();
  const knot = new Vector3();
  /** How the lamp lags behind the body, in the world. */
  const lag = new Vector3();
  let lagging = false;

  let standing = 0;
  let hovering = 0;
  let rushing = 0;
  let casting = 0;
  let oil = 1;
  let spentAt = -1000;
  let fullAt = -1000;
  let lead = 0;
  /** The beam as last seen, so that it can die away. */
  const last = { x: 0, y: 0, z: 0, dirX: 0, dirZ: 1, reach: 0, power: 1 };
  let fade = 0;
  /** In an ultimate: whether the lamp is away on the tower. */
  let away = false;
  let clock = 0;

  const toLocal = (bone: Bone, out: Vector3): Vector3 => model.root.worldToLocal(bone.getWorldPosition(out));
  const toWorld = (p: Vector3, out: Vector3): Vector3 => model.root.localToWorld(out.copy(p));

  /** Where the lamp stands when nothing moves it: as built, on his chest. */
  function measure(): void {
    chest.updateWorldMatrix(true, false);
    chest.getWorldQuaternion(chestTurn);
    model.root.getWorldQuaternion(spare);
    chestTurn.premultiply(spare.invert());
    model.root.worldToLocal(chest.localToWorld(joint0.copy(armAt)));
    restTurn.copy(chestTurn).multiply(armTurn);
    rest.copy(REACH).applyQuaternion(restTurn).add(joint0);
  }

  /** Keeps the resting lamp out of his head as seen from the side, off his right hand and out of the floor. */
  function giveWay(out: Vector3): void {
    toLocal(head, headAt);
    headAt.y += HEAD_UP;
    const dz = out.z - headAt.z;
    const dy = out.y - headAt.y;
    const near = Math.hypot(dz, dy);
    if (near < HEAD_CLEAR) {
      // Back and down, the way it hangs.
      const bz = dz - 0.06;
      const by = dy - 0.03;
      const k = HEAD_CLEAR / (Math.hypot(bz, by) || 1);
      out.z = headAt.z + bz * k;
      out.y = headAt.y + by * k;
    }
    toLocal(handR, handAt);
    side.subVectors(out, handAt);
    const hand = side.length();
    if (hand < HAND_CLEAR && hand > 1e-3) out.addScaledVector(side, (HAND_CLEAR - hand) / hand);
    // Lying, it comes to rest beside him on his right.
    toLocal(chest, a);
    const lying = clamp01((0.85 - a.y) / 0.35);
    if (lying > 0) {
      out.x = lerp(out.x, Math.min(out.x, a.x - 0.66), lying);
      out.z = lerp(out.z, a.z, lying);
    }
    out.y = Math.max(out.y, LOWEST);
  }

  /** Turns the two bones so that the lamp's middle is at `at`, looking as `turn` says. */
  function set(): void {
    side.subVectors(rest, joint0).normalize();
    across.subVectors(at, joint0).normalize();
    spare.setFromUnitVectors(side, across).multiply(restTurn);
    joint.copy(REACH).applyQuaternion(spare).negate().add(at);
    toWorld(joint, a);
    arm.position.copy(chest.worldToLocal(a));
    arm.quaternion.copy(chestTurn).invert().multiply(spare);
    lamp.quaternion.copy(spare).invert().multiply(turn);
    arm.scale.setScalar(1);
  }

  /** Stretches a bar of the kit between two places of his own space. */
  function stretch(bone: Bone, from: Vector3, to: Vector3, thick: number): void {
    toWorld(from, a);
    toWorld(to, b);
    b.sub(a);
    const long = b.length();
    if (long < 0.02) {
      hidePart(bone);
      return;
    }
    bone.position.copy(a);
    bone.quaternion.setFromUnitVectors(UP, b.divideScalar(long));
    bone.scale.set(thick, long, thick);
  }

  /** The iron arm drawn out, from where it was hinged to where it now is. */
  function links(): void {
    if (joint.distanceToSquared(joint0) < 0.0009) {
      hidePart(linkA);
      hidePart(linkB);
      return;
    }
    mid.set(0.03, 0, 0);
    stretch(linkA, c.copy(joint0).add(mid), want.copy(joint).add(mid), 0.014);
    stretch(linkB, c.copy(joint0).sub(mid), want.copy(joint).sub(mid), 0.014);
  }

  /** A place of the lamp's own, `p` from its middle as built, in the world. */
  const onLamp = (p: Vector3, out: Vector3): Vector3 => toWorld(out.copy(p).applyQuaternion(spare.copy(turn)).add(at), out);
  /** A direction of his own space, in the world. */
  const worldWay = (x: number, y: number, z: number, out: Vector3): Vector3 =>
    out.set(x, y, z).applyQuaternion(model.root.quaternion);

  /** Light standing in the glass's front: a round, `r` wide, facing where the lamp looks. */
  function flare(r: number, colour: Color, strength: number): void {
    onLamp(FRONT, lens);
    dir.set(1, 0, 0).applyQuaternion(turn).applyQuaternion(model.root.quaternion);
    across.set(0, 1, 0).applyQuaternion(turn).applyQuaternion(model.root.quaternion);
    disc(light, lens, dir, across, r, colour, strength);
  }

  /** The little flame on the chimney: a cross of two strips and a round about its foot. */
  function flame(size: number, ticks: number): void {
    if (size <= 0.02) return;
    onLamp(CHIMNEY, a);
    c.copy(a);
    c.y += 0.02 + size * (0.13 + 0.015 * Math.sin(ticks * 0.9));
    worldWay(1, 0, 0, side);
    band(light, a, c, side, size * 0.07, 0.004, WARM, 1.6, 0.2);
    worldWay(0, 0, 1, side);
    band(light, a, c, side, size * 0.07, 0.004, WARM, 1.6, 0.2);
  }

  /** The glass darkened: a shell round it and a round before it, by as much as the oil is short. */
  function darken(bright: number): void {
    if (bright > 0.98) return;
    const grey = 0.04 + 0.96 * bright * bright;
    a.copy(at).addScaledVector(dir.copy(AHEAD).applyQuaternion(turn), -0.07);
    b.copy(at).addScaledVector(dir, 0.19);
    toWorld(a, a);
    toWorld(b, b);
    cone(shade, a, b, 0.208, 0.208, GREY, grey, grey, 16);
    onLamp(c.copy(AHEAD).multiplyScalar(0.284), lens);
    across.set(1, 0, 0).applyQuaternion(turn).applyQuaternion(model.root.quaternion);
    side.set(0, 1, 0).applyQuaternion(turn).applyQuaternion(model.root.quaternion);
    disc(shade, lens, across, side, 0.185, GREY, grey, grey, 16);
  }

  /** A strip of the beam from `from` to `to`, seen from every side: three planes through it. */
  function shaft(from: Vector3, to: Vector3, wa: number, wb: number, colour: Color, strength: number): void {
    dir.subVectors(to, from).normalize();
    side.crossVectors(dir, UP).normalize();
    across.crossVectors(side, dir);
    band(light, from, to, across, wa, wb, colour, strength, strength);
    for (let s = 1; s >= -1; s -= 2) {
      spanA.copy(side).multiplyScalar(0.5).addScaledVector(across, s * 0.866);
      band(light, from, to, spanA, wa, wb, colour, strength * 0.7, strength * 0.7);
    }
  }

  /** The whole beam: out of the glass, onto its line, and as far as it reaches, humming. */
  function beam(from: Vector3, ticks: number, power: number, thick: number): void {
    const hum = 1 + 0.07 * Math.sin(ticks * 2.1);
    const along = (d: number, out: Vector3): Vector3 => out.set(last.x + last.dirX * d, last.y, last.z + last.dirZ * d);
    const out = (from.x - last.x) * last.dirX + (from.z - last.z) * last.dirZ;
    // The glass is a little lower than the line the rules have: it comes onto it over a few metres, with no kink.
    let d0 = Math.min(last.reach, Math.max(out + 3, 3.6));
    b.copy(from);
    const STEPS = 8;
    for (let k = 0; k <= STEPS; k++) {
      const d = k === 0 ? d0 : lerp(d0, last.reach, k / STEPS);
      along(d, c);
      // Light runs along it.
      const flow = 1 + 0.25 * Math.sin(k * 1.9 - ticks * 1.3);
      const wide = k === 0 ? 0.8 : 1;
      shaft(b, c, BEAM_RADIUS * power * (k === 0 ? 0.4 : hum * wide), BEAM_RADIUS * power * hum, PALE, 0.34 * flow * power);
      shaft(b, c, 0.13 * thick * power * hum, 0.13 * thick * power * hum, WHITE, 0.85 * power * thick);
      b.copy(c);
    }
    d0 = 0;
    // Its end is a soft round.
    along(last.reach, c);
    side.set(last.dirZ, 0, -last.dirX);
    disc(light, c, side, UP, BEAM_RADIUS * power * 1.1, PALE, 0.7 * power);
  }

  /** The bright trembling knot where two beams push against each other. */
  function meeting(ticks: number): void {
    const r = 0.5 + 0.08 * Math.sin(ticks * 2.7) + 0.05 * Math.sin(ticks * 4.1);
    side.set(last.dirZ, 0, -last.dirX);
    across.set(last.dirX, 0, last.dirZ);
    disc(light, knot, side, UP, r, WHITE, 1.5, 0.2);
    disc(light, knot, across, UP, r, WHITE, 1.5, 0.2);
    disc(light, knot, side, across, r, PALE, 0.8);
    for (let k = 0; k < 9; k++) {
      const way = k * 2.4 + Math.floor(ticks / 2) * 1.7;
      const long = 0.55 + 0.35 * ((k * 0.618 + ticks * 0.13) % 1);
      c.copy(knot).addScaledVector(side, Math.cos(way) * long).addScaledVector(UP, Math.sin(way) * long)
        .addScaledVector(across, Math.sin(way * 2.3) * 0.25);
      spanA.subVectors(c, knot).cross(across).normalize();
      band(light, knot, c, spanA, 0.07, 0.008, WHITE, 1.3, 0);
    }
  }

  function begin(): void {
    light.begin();
    shade.begin();
    model.root.updateWorldMatrix(true, false);
    measure();
    at.copy(rest);
    turn.copy(restTurn);
  }

  function finishFrame(): void {
    light.end();
    shade.end();
    let any = light.mesh.visible || shade.mesh.visible;
    for (let k = 0; k < kit.bones.length; k++) if (partShown(kit.bones[k]!)) any = true;
    root.visible = any;
  }

  /** The glass and the flame as the oil has them. */
  function glass(ticks: number): void {
    const gutter = ticks - spentAt;
    let bright = oil;
    if (oil <= 0 && gutter < GUTTER) bright = (1 - gutter / GUTTER) * (0.25 + 0.2 * Math.sin(gutter * 2.6));
    darken(bright);
    const jumped = ticks - fullAt;
    const leap = jumped >= 0 && jumped < JUMP ? Math.sin((jumped / JUMP) * Math.PI) : 0;
    flame(bright > 0.02 ? 0.45 + 0.55 * bright + 1.6 * leap : 0, ticks);
    if (bright > 0.02) flare(0.19, PALE, 0.3 * bright + leap);
    else if (oil <= 0 && gutter >= GUTTER) flare(0.07, RED, 1.6);
  }

  function update(prev: MatchState, now: MatchState, i: PlayerIndex, alpha: number, dt: number): void {
    const me = now.fighters[i];
    const was = prev.fighters[i];
    const foe = now.fighters[i === 0 ? 1 : 0];
    const ticks = prev.tick + alpha * (now.tick - prev.tick);
    const live = now.phase === 'fight' || now.phase === 'ultWindow' || now.phase === 'ultOpener';
    away = false;

    const own = me.own / OIL_FULL;
    if (own <= 0 && oil > 0) spentAt = ticks;
    if (own >= 1 && oil < 1) fullAt = ticks;
    oil = clamp01(own);

    const special = me.action === 'attack' && me.move === 'special';
    const tick = special && was.action === 'attack' ? lerp(was.actionTick, me.actionTick, alpha) : me.actionTick;
    hovering = damp(hovering, live && me.action === 'hover' ? 1 : 0, 14, dt);
    rushing = damp(rushing, live && me.action === 'dash' && me.y > 0.05 ? 1 : 0, 20, dt);
    // Forward over the shoulder, there on tick 12, away from 44. Knocked out of it, it swings back at once.
    casting = special ? smoothstep(clamp01((tick - 3) / 9)) * (1 - smoothstep(clamp01((tick - 44) / 14))) : damp(casting, 0, 12, dt);

    begin();
    // It hangs on a hinge and swings after him.
    toWorld(rest, c);
    if (!lagging || lag.distanceToSquared(c) > 1) lag.copy(c);
    lagging = true;
    lag.set(damp(lag.x, c.x, 16, dt), damp(lag.y, c.y, 16, dt), damp(lag.z, c.z, 16, dt));
    b.subVectors(lag, c);
    if (b.length() > 0.09) b.setLength(0.09);
    at.copy(model.root.worldToLocal(c.add(b)));
    // Standing, his arm lets it down behind him, clear of his head.
    standing = damp(standing, me.action === 'idle' ? 1 : 0, 10, dt);
    spare.copy(AS_BUILT).slerp(LAMP_DOWN, standing).premultiply(restTurn).multiply(goal.copy(restTurn).invert());
    at.sub(joint0).applyQuaternion(spare).add(joint0);
    giveWay(at);

    if (hovering > 0.001) {
      // Down behind him, where he can ride its light.
      want.set(-0.2, 0.98 + 0.012 * Math.sin(ticks * 0.4), -0.5);
      at.lerp(want, hovering);
      turn.slerp(DOWNWARD, hovering);
    }
    if (rushing > 0.001) {
      goal.setFromAxisAngle(UP, Math.PI).multiply(LEVEL);
      turn.slerp(goal, rushing);
      at.z -= 0.08 * rushing;
    }
    if (casting > 0.001) {
      toLocal(handR, handAt);
      // Level, so that the beam goes where the rules have it.
      goal.copy(LEVEL);
      want.copy(GRIP).applyQuaternion(goal).negate().add(handAt);
      want.y = Math.max(want.y, 0.96);
      // Over the right shoulder and clear of the head.
      const w = casting;
      mid.set(-0.6, 2.05, -0.1);
      at.multiplyScalar((1 - w) ** 2).addScaledVector(mid, 2 * w * (1 - w)).addScaledVector(want, w * w);
      turn.slerp(goal, w);
    }
    set();
    links();
    hidePart(crank);
    hidePart(knob);
    glass(ticks);

    const x = lerp(was.x, me.x, alpha);
    const y = lerp(was.y, me.y, alpha);
    const z = lerp(was.z, me.z, alpha);
    let shot: ProjectileState | null = null;
    for (let k = 0; k < now.projectiles.length; k++) {
      const p = now.projectiles[k]!;
      if (p.owner === i && p.kind === 'beam') shot = p;
    }

    if (shot) {
      const age = shot.tick + alpha;
      last.x = shot.x;
      last.y = shot.y;
      last.z = shot.z;
      last.dirX = shot.dirX;
      last.dirZ = shot.dirZ;
      last.reach = shot.reach;
      // Out within two ticks. In a meeting it stands.
      last.power = shot.returning ? 1 : clamp01(age / GROW);
      fade = 1;
    } else fade = live ? Math.max(0, fade - (dt * 60) / FADE) : 0;

    if (fade > 0 && live) {
      let thick = 1;
      const clash = shot !== null && shot.returning;
      if (clash) {
        const presses = (me as SimFighter).memA - (foe as SimFighter).memA;
        lead = damp(lead, presses, 9, dt);
        const full = last.reach * 2;
        const d = clamp(last.reach + lead * CREEP, 0.8, Math.max(0.8, full - 0.8));
        knot.set(last.x + last.dirX * d, last.y, last.z + last.dirZ * d);
        last.reach = d;
        // The one who is ahead burns thicker.
        thick = clamp(1 + lead * 0.18, 0.55, 1.6);
      } else {
        lead = 0;
        // The one that has pushed the other back.
        if (shot && (shot as SimProjectile).hitBack) thick = 1.7;
      }
      onLamp(FRONT, lens);
      flare(0.42, WHITE, 1.3 * fade);
      beam(lens, ticks, fade * last.power, thick);
      if (clash) meeting(ticks);
    } else if (special && live && tick < 24) {
      // Coming: the glass gathers light and a thin pale line lies where it will go.
      const g = clamp01((tick - 6) / 10);
      if (tick >= 6) {
        flare(0.12 + 0.3 * g, WHITE, 0.6 + g);
        const sin = Math.sin(me.facing);
        const cos = Math.cos(me.facing);
        a.set(x + sin * 0.7, 0.035, z + cos * 0.7);
        const far = lerp(2, BEAM_LENGTH, clamp01((tick - 6) / 6));
        b.set(x + sin * far, 0.035, z + cos * far);
        side.set(cos, 0, -sin);
        band(light, a, b, side, 0.09, 0.09, PALE, 0.5 + g, 0.5 + g);
        band(light, a, b, side, 0.03, 0.03, WHITE, 1.2, 1.2);
      }
    }

    if (hovering > 0.05 && live && me.action === 'hover') {
      const wobble = 1 + 0.04 * Math.sin(ticks * 0.7) + 0.025 * Math.sin(ticks * 1.9);
      const wide = (0.6 + 0.12 * Math.max(0, y - 0.6)) * wobble;
      const pale = hovering / (1 + 0.28 * y);
      onLamp(FRONT, lens);
      a.set(x, 0.04, z);
      cone(light, lens, a, 0.13, wide, PALE, 0.55 * pale, 0.22 * pale, 18);
      cone(light, lens, a, 0.07, wide * 0.55, WHITE, 0.45 * pale, 0.12 * pale, 14);
      side.set(1, 0, 0);
      across.set(0, 0, 1);
      // Where he will come down.
      disc(light, a, side, across, wide, PALE, 1.5 * pale, 0.9 * pale, 24);
      halo(light, a, side, across, wide, wide * 1.3, PALE, 0.9 * pale);
    }
    if (rushing > 0.05 && live) {
      onLamp(FRONT, lens);
      worldWay(0, -0.05, -1, dir);
      c.copy(lens).addScaledVector(dir, 0.9 + 0.2 * Math.sin(ticks * 3.3));
      cone(light, lens, c, 0.14, 0.34, PALE, 1.1 * rushing, 0, 14);
      cone(light, lens, c, 0.08, 0.14, WHITE, 1.4 * rushing, 0, 10);
    }
    if (me.action === 'perfectGuard' && me.actionTick < 8) {
      onLamp(FRONT, lens);
      worldWay(0, 0, 1, dir);
      lens.addScaledVector(dir, 0.08);
      // Turned a little to one side, so that it is not a mere line from where a fight is watched.
      worldWay(0.71, 0, 0.71, side);
      const k = 1 - me.actionTick / 8;
      disc(light, lens, side, UP, 0.3 + 0.2 * (1 - k), WHITE, 1.8 * k, 0.7 * k, 24);
    }
    finishFrame();
  }

  /** The level beam of the last blow of the ultimate, from the lamp he holds high. */
  function sweep(strength: number, ticks: number): void {
    onLamp(FRONT, lens);
    worldWay(0, -0.02, 1, dir);
    b.copy(lens).addScaledVector(dir, 16);
    shaft(lens, b, 0.3, 1.1 + 0.03 * Math.sin(ticks), PALE, 0.55 * strength);
    shaft(lens, b, 0.16, 0.45, WHITE, 0.9 * strength);
  }

  function cinematic(name: string, t: number, dt: number): void {
    clock += dt * 60;
    hovering = rushing = casting = fade = 0;
    lagging = false;
    if (name === 'release' && t >= 0.13) away = true;
    if (name === 'aftermath' || (name === 'finish' && t >= 0.26)) away = false;
    begin();
    hidePart(crank);
    hidePart(knob);
    if (away) {
      // It is up on the tower, and drawn there by the scenery.
      arm.scale.setScalar(1e-4);
      hidePart(linkA);
      hidePart(linkB);
      finishFrame();
      return;
    }
    giveWay(at);
    let burn = 1;
    if (name === 'charge') {
      // Swung round to the front, where he can wind it.
      const k = smoothstep(clamp01(t / 0.14));
      mid.set(-0.72, 1.6, 0);
      want.set(0.08, 0.98, 0.6);
      at.multiplyScalar((1 - k) ** 2).addScaledVector(mid, 2 * k * (1 - k)).addScaledVector(want, k * k);
      turn.slerp(LEVEL, k);
    } else if (name === 'strike' && t === 0) {
      // Over his shoulder, to dazzle.
      at.set(-0.42, 1.78, 0.16);
      turn.copy(LEVEL);
    } else if (name === 'finish') {
      toLocal(handR, handAt);
      turn.copy(LEVEL);
      at.copy(GRIP).applyQuaternion(turn).negate().add(handAt);
    } else if (name === 'aftermath' && t >= 0.3) {
      toLocal(handR, handAt);
      toLocal(handL, a);
      handAt.add(a).multiplyScalar(0.5);
      toLocal(head, headAt);
      turn.setFromAxisAngle(UP, Math.atan2(handAt.x - headAt.x, handAt.z - headAt.z)).multiply(LEVEL);
      want.copy(CHIMNEY).applyQuaternion(turn).negate().add(handAt);
      at.lerp(want, smoothstep(clamp01((t - 0.3) / 0.12)));
      burn = 1 - clamp01((t - 0.66) / 0.02);
    }
    set();
    links();
    if (name === 'charge' && t > 0.16) {
      // The crank: from the lamp's side to his hand, which goes round.
      toLocal(handR, handAt);
      want.set(-0.2, 0, 0).add(at);
      stretch(crank, want, handAt, 0.018);
      mid.copy(handAt);
      mid.x -= 0.09;
      stretch(knob, handAt, mid, 0.028);
      // The light in the glass grows with each turn.
      const grown = (t - 0.16) / 0.84;
      flare(0.16 + 0.26 * grown, WHITE, 0.25 + 1.3 * grown);
      flare(0.4 + 0.3 * grown, PALE, 0.5 * grown);
    }
    if (name === 'strike' && t === 0) {
      flare(0.6, WHITE, 1.4);
      flare(0.35, WHITE, 2);
    }
    if (name === 'finish') {
      flare(0.32, PALE, 0.9);
      if (t > 0.7) sweep(clamp01((t - 0.7) / 0.04) * (1 - clamp01((t - 0.86) / 0.14)), clock);
      // The warm light on his face as it comes.
      else {
        toLocal(head, headAt);
        headAt.z += 0.17;
        headAt.y -= 0.02;
        toWorld(headAt, c);
        worldWay(1, 0, 0, side);
        disc(light, c, side, UP, 0.3, WARM, 0.22);
      }
    } else if (burn > 0) flare(0.19, PALE, 0.3 * burn);
    flame(burn * (name === 'aftermath' ? 1.3 : 1), clock);
    finishFrame();
  }

  function reset(): void {
    arm.position.copy(armAt);
    arm.quaternion.copy(armTurn);
    arm.scale.setScalar(1);
    lamp.quaternion.copy(lampTurn);
    for (let k = 0; k < kit.bones.length; k++) hidePart(kit.bones[k]!);
    light.begin();
    light.end();
    shade.begin();
    shade.end();
    root.visible = false;
    lagging = away = false;
    hovering = rushing = casting = fade = lead = standing = 0;
    oil = 1;
    spentAt = fullAt = -1000;
  }

  return {
    objects: [root],
    triangles: kit.triangles + light.triangles + shade.triangles,
    draws: kit.draws + 2,
    bones: kit.bones.length,
    update,
    cinematic,
    reset,
    dispose() {
      kit.dispose();
      for (const l of [light, shade]) {
        l.mesh.geometry.dispose();
        (l.mesh.material as ShaderMaterial).dispose();
      }
      root.removeFromParent();
    },
  };
}
