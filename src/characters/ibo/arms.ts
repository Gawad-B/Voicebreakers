import { Vector2 } from 'three';
import type { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { armRings, chainSkin } from '../body';
import { B, FINGERS, SIDES, fingerBone, sideSign } from '../bones';
import type { Side } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import type { Rig } from '../rig';
import { clump, ellipsoid, extrude, loft, mixSkin, v } from '../shapes';
import type { Ring } from '../shapes';
import { IBO_COLOURS as C } from './colours';

/** A place on the bare or wooden forearm: `t` 1 is the elbow and 2 the wrist, `turn` 0 the front and 90° the top. */
function forearm(rig: Rig, side: Side) {
  const [upper, fore, hand] = side === 'L' ? [B.upperArmL, B.foreArmL, B.handL] : [B.upperArmR, B.foreArmR, B.handR];
  const elbow = rig.restPos[fore]!;
  const wrist = rig.restPos[hand]!;
  return {
    at(t: number, turn: number, radius: number): Vector3 {
      const p = elbow.clone().lerp(wrist, t - 1);
      p.y += Math.sin(turn) * radius;
      p.z += Math.cos(turn) * radius;
      return p;
    },
    skin: (t: number): Skin => chainSkin(t, upper, [[fore, 1], [hand, 2]], 0.2),
  };
}

/** Radius of the wooden forearm along it. */
const girth = (t: number): number => (t < 1.5 ? lerp(0.084, 0.108, smoothstep(clamp01((t - 1) / 0.5))) : lerp(0.108, 0.07, smoothstep(clamp01((t - 1.5) / 0.45))));

export function leaf(b: MeshBuilder, at: Vector3, along: Vector3, across: Vector3, length: number, color: number, skin: Skin): void {
  const shape = [[0, 0], [0.3, 0.26], [0.65, 0.24], [1, 0], [0.62, -0.22], [0.28, -0.22]].map(([x, y]) => new Vector2(x! * length, y! * length));
  const u = along.clone().normalize();
  const w = across.clone().addScaledVector(u, -across.dot(u)).normalize();
  extrude(b, shape, at, u, w, 0.005, color, skin);
  const mid = at.clone().addScaledVector(u, length * 0.82).addScaledVector(u.clone().cross(w), 0.004);
  loft(b, [{ p: at.clone(), rx: 0.004, rz: 0.004, color: C.tuft, skin }, { p: mid, rx: 0.001, rz: 0.001, color: C.tuft, skin }], { segments: 5, spacing: 1 });
}

function sleeve(b: MeshBuilder, rig: Rig, side: Side): void {
  const z = v(0, 0, 1);
  // The heavy shoulders are the edge of him.
  b.line = 1.35;
  loft(b, armRings(rig, side, [[-0.2, 0.08, C.cream], [0, 0.132, C.cream], [0.25, 0.12, C.cream], [0.5, 0.108, C.cream, 0.02, 2], [0.66, 0.104, C.cream, 0.05, 4.5],
    [0.78, 0.098, C.cream]]), { segments: 18, side: z, capStart: true });
  // Rolled twice above the elbow.
  loft(b, armRings(rig, side, [[0.7, 0.1, C.creamDeep], [0.73, 0.122, C.cream], [0.79, 0.108, C.creamDeep], [0.82, 0.121, C.cream], [0.88, 0.11, C.cream],
    [0.9, 0.086, C.creamDeep]]), { segments: 18, side: z, capStart: true, capEnd: true, stitched: true });
  const [shoulder, upper] = side === 'L' ? [B.shoulderL, B.upperArmL] : [B.shoulderR, B.upperArmR];
  ellipsoid(b, v(0.305 * sideSign(side), 1.525, -0.048), 0.125, 0.115, 0.13, C.cream, [shoulder, upper, 0.35], 16, 10);
  b.line = 1;
}

/** Skin that hardens into bark in ridges, then plates along the muscle, moss in the gaps, leaves at the wrist. */
function wood(b: MeshBuilder, rig: Rig, side: Side): void {
  const s = sideSign(side);
  const arm = forearm(rig, side);
  const z = v(0, 0, 1);
  b.line = 0.8;
  loft(b, armRings(rig, side, [[0.85, 0.082, C.skin], [1, 0.079, C.skin], [1.14, 0.088, C.skin], [1.3, 0.09, C.skin]]), { segments: 14, side: z, spacing: 0.06 });
  b.line = 1.3;
  loft(b, armRings(rig, side, [[1.22, 0.09, C.barkDeep], [1.4, girth(1.4) - 0.008, C.barkDeep], [1.55, girth(1.55) - 0.008, C.barkDeep],
    [1.75, girth(1.75) - 0.01, C.barkDeep], [2.02, 0.062, C.barkDeep]]), { segments: 16, side: z, capEnd: true, spacing: 0.06 });
  b.line = 0.6;
  // Ridges that climb from the bark into the skin.
  for (let i = 0; i < 9; i++) {
    const turn = (i * Math.PI * 2) / 9 + 0.3;
    const from = 1.36 + (i % 2) * 0.05;
    const tip = 1.05 + ((i * 5) % 3) * 0.055;
    clump(b, arm.at(from, turn, girth(from) - 0.006), arm.at((from + tip) / 2, turn + 0.08, girth((from + tip) / 2) - 0.002), arm.at(tip, turn + 0.14, girth(tip) - 0.004),
      0.022, 0.011, i % 2 ? C.bark : C.barkLight, () => arm.skin((from + tip) / 2), v(0, Math.cos(turn), -Math.sin(turn)), 6, 4);
  }
  // Two rows of long plates, twisting a little as muscle does.
  for (const [start, end, count, shift] of [[1.22, 1.76, 8, 0], [1.56, 1.99, 8, 0.4]] as const) {
    for (let i = 0; i < count; i++) {
      const turn = (i * Math.PI * 2) / count + shift;
      const a = start + ((i * 3) % 4) * 0.025;
      const z2 = end - ((i * 5) % 3) * 0.02;
      const m = (a + z2) / 2;
      const rings: Ring[] = [a, lerp(a, z2, 0.2), m, lerp(a, z2, 0.82), z2].map((t, k) => ({
        p: arm.at(t, turn + (t - m) * 0.5, girth(t) - 0.002),
        rx: [0.006, 0.027, 0.029, 0.021, 0.005][k]!, rz: [0.003, 0.008, 0.01, 0.008, 0.003][k]!,
        color: (i + count) % 3 ? C.bark : C.barkLight, skin: arm.skin(t), power: 3.2,
      }));
      loft(b, rings, { segments: 7, side: v(0, Math.cos(turn), -Math.sin(turn)), capStart: true, capEnd: true, spacing: 1 });
    }
  }
  // Roots that wind from the elbow down over the plates and end at the knuckles.
  for (let i = 0; i < 4; i++) {
    const start = (i * Math.PI) / 2 + 0.2;
    const rings: Ring[] = Array.from({ length: 11 }, (_, k) => {
      const t = 1.18 + (k * 0.85) / 10;
      const turn = start + k * 0.24 * s;
      const r = lerp(0.014, 0.008, k / 10) * (k === 0 ? 0.3 : 1);
      return { p: arm.at(t, turn, girth(t) + 0.005), rx: r, rz: r, color: i % 2 ? C.barkLight : C.bark, skin: arm.skin(t) };
    });
    loft(b, rings, { segments: 6, side: z, capStart: true, capEnd: true, spacing: 1 });
  }
  for (const [t, turn, r] of [[1.33, 0.75, 0.022], [1.64, 2.2, 0.028], [1.6, -0.4, 0.02], [1.45, 4.2, 0.024]] as const) {
    const p = arm.at(t, turn * s + (s < 0 ? Math.PI : 0), girth(t) + 0.002);
    ellipsoid(b, p, r * 1.2, r * 0.75, r * 0.75, C.tuft, arm.skin(t), 9, 6);
    ellipsoid(b, p.clone().add(v(r * 0.9, 0.004, 0.002)), r * 0.6, r * 0.5, r * 0.5, C.leaf, arm.skin(t), 7, 5);
  }
  for (let i = 0; i < 7; i++) {
    const turn = (i * Math.PI * 2) / 7 + 0.5;
    const t = 1.86 + (i % 3) * 0.025;
    const root = arm.at(t, turn, girth(t) + 0.01);
    const out = arm.at(t, turn, girth(t) + 0.07).sub(root);
    leaf(b, root, out.add(v(-0.045 * s * (i % 2 ? 1 : 0.4), 0, 0)), v(s, 0, 0.3 * Math.cos(turn)), 0.075 + (i % 2) * 0.012, i % 2 ? C.leafLight : C.leaf, arm.skin(t));
  }
  if (side === 'L') blossom(b, arm.at(1.83, 1.05, girth(1.83) + 0.028), arm.at(1.83, 1.05, 1).sub(arm.at(1.83, 1.05, 0)), arm.skin(1.83));
}

function blossom(b: MeshBuilder, at: Vector3, out: Vector3, skin: Skin): void {
  const n = out.clone().normalize();
  const u = v(1, 0, 0);
  const w = n.clone().cross(u).normalize();
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    const way = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a));
    const tip = at.clone().addScaledVector(way, 0.043).addScaledVector(n, 0.016);
    clump(b, at.clone(), at.clone().addScaledVector(way, 0.028).addScaledVector(n, 0.002), tip, 0.022, 0.005, C.petal, () => skin,
      n.clone().cross(way).normalize(), 6, 5);
  }
  ellipsoid(b, at.clone().addScaledVector(n, 0.01), 0.011, 0.011, 0.011, C.pollen, skin, 8, 6);
}

/** Palm and fingers of root: knotted at every joint, on the same bones as any hand, so they close into a fist. */
function rootHand(b: MeshBuilder, rig: Rig, side: Side, scale: number): void {
  const bone = side === 'L' ? B.handL : B.handR;
  const s = sideSign(side);
  const wrist = rig.restPos[bone]!;
  const palm = (d: number, rx: number, rz: number, color: number): Ring =>
    ({ p: v(wrist.x + s * d * scale, wrist.y, wrist.z + 0.003), rx: rx * scale, rz: rz * scale, color, skin: rigid(bone), power: 2.6 });
  b.line = 1.25;
  loft(b, [palm(-0.02, 0.042, 0.035, C.barkDeep), palm(0.03, 0.053, 0.032, C.bark), palm(0.08, 0.056, 0.028, C.bark), palm(0.115, 0.048, 0.018, C.bark)],
    { segments: 16, side: v(0, 0, 1), capStart: true, capEnd: true, spacing: 0.03 });
  for (const off of [-0.03, -0.004, 0.024]) {
    clump(b, v(wrist.x - s * 0.02, wrist.y + 0.045, wrist.z + off * 0.6), v(wrist.x + s * 0.06, wrist.y + 0.055, wrist.z + off),
      v(wrist.x + s * 0.155, wrist.y + 0.025, wrist.z + off * 1.3), 0.015, 0.012, off === -0.004 ? C.barkLight : C.barkDeep, () => rigid(bone), v(0, 0, 1), 7, 8);
  }
  b.line = 0.75;
  for (let f = 0; f < FINGERS.length; f++) {
    const bones = [0, 1, 2].map((i) => fingerBone(side, f, i));
    const joints = bones.map((i) => rig.restPos[i]!);
    const tip = joints[2]!.clone().add(joints[2]!.clone().sub(joints[1]!).multiplyScalar(f === 0 ? 0.3 : 0.9));
    const r = (f === 0 ? 0.0165 : f === 4 ? 0.0105 : 0.0125) * scale;
    const ring = (p: Vector3, radius: number, skin: Skin, color: number): Ring => ({ p, rx: radius, rz: radius * 0.94, color, skin });
    const half = (i: number): Vector3 => joints[i]!.clone().lerp(i === 2 ? tip : joints[i + 1]!, 0.5);
    loft(b, [
      ring(joints[0]!.clone(), r * 1.2, [bone, bones[0]!, 0.6], C.bark),
      ring(half(0), r * 0.94, rigid(bones[0]!), C.bark),
      ring(joints[1]!.clone(), r * 1.18, [bones[0]!, bones[1]!, 0.5], C.barkDeep),
      ring(half(1), r * 0.83, rigid(bones[1]!), C.barkLight),
      ring(joints[2]!.clone(), r, [bones[1]!, bones[2]!, 0.5], C.barkDeep),
      ring(half(2), r * 0.66, rigid(bones[2]!), C.bark),
      ring(tip.clone(), r * 0.3, rigid(bones[2]!), C.barkLight),
    ], { segments: 8, side: v(0, 0, 1), capEnd: true, spacing: 1 });
    // A knot with a stub of root on the middle joint.
    if (f > 0) ellipsoid(b, joints[1]!.clone().add(v(0, r * 0.75, 0)), r * 0.7, r * 0.55, r * 0.7, C.barkLight, mixSkin(rigid(bones[0]!), rigid(bones[1]!), 0.5), 7, 5);
  }
  b.line = 1;
}

export function arms(b: MeshBuilder, rig: Rig, handScale: number): void {
  for (const side of SIDES) {
    sleeve(b, rig, side);
    wood(b, rig, side);
    rootHand(b, rig, side, handScale);
  }
}
