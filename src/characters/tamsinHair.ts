import { Vector2 } from 'three';
import { B } from './bones';
import { chainSkin } from './body';
import { headPoint, lock, scalp } from './head';
import type { HeadDims } from './head';
import { rigid } from './meshBuilder';
import type { MeshBuilder } from './meshBuilder';
import { addChain } from './rig';
import type { Rig } from './rig';
import { circleOutline, clump, extrude, loft, rod, torus, v } from './shapes';
import type { ChainSpec } from './springs';

const HAIR = 0x14343b;
const HAIR_LIGHT = 0x1d4650;
const BRASS = 0xe0b04a;
const COPPER = 0xc87941;

const hairline = (angle: number): number => {
  const a = Math.abs(angle);
  if (a < 0.7) return 0.77;
  if (a < 1.7) return 0.77 - (a - 0.7) * 0.27;
  return Math.max(0.16, 0.5 - (a - 1.7) * 0.3);
};

/** Bob, bangs, the loupe and the weighted front lock. Returns the lock's spring chain. */
export function tamsinHair(b: MeshBuilder, rig: Rig, d: HeadDims): ChainSpec {
  scalp(b, d, HAIR, 0.008, hairline);
  // Two layers of jaw-length locks around the sides and back, all swept the same way.
  for (let i = 0; i <= 12; i++) {
    const a = 1.12 + (i * (Math.PI * 2 - 2.24)) / 12;
    lock(b, d, i % 2 ? HAIR_LIGHT : HAIR, [0.86, a * 0.96 - 0.12], [i % 2 ? -0.01 : -0.07, a + 0.06], 0.043, 0.022 + (i % 3) * 0.003);
  }
  for (let i = 0; i <= 8; i++) {
    const a = 1.5 + (i * (Math.PI * 2 - 3)) / 8;
    lock(b, d, HAIR, [0.99, a + 0.45], [0.27 + (i % 2) * 0.07, a], 0.048, 0.025);
  }
  // Bangs swept toward her right.
  for (const [a0, a1, h1] of [[0.55, 1.2, 0.48], [0.35, 0.05, 0.63], [0.1, -0.35, 0.58], [-0.15, -0.7, 0.54], [-0.4, -1.05, 0.45], [-0.8, -1.3, 0.26]]) {
    lock(b, d, HAIR, [0.97, a0!], [h1!, a1!], 0.031, 0.022, rigid(B.head), 0.85);
  }
  // Thin strands between them, standing a little proud, so the fringe reads as hair and not as flat blades.
  for (const [a0, a1, h1] of [[0.45, 0.55, 0.57], [0.18, -0.05, 0.6], [-0.62, -0.98, 0.5]]) {
    lock(b, d, HAIR_LIGHT, [0.96, a0!], [h1!, a1!], 0.012, 0.027, rigid(B.head), 0.9);
  }
  lock(b, d, HAIR_LIGHT, [0.99, 2.8], [0.93, -0.6], 0.04, 0.026);

  // Brass loupe pushed up on the forehead.
  b.line = 0.7;
  const centre = headPoint(d, 0.84, -0.32, 0.034);
  const u = v(0.95, 0, 0.31);
  const up = v(0.1, 0.86, -0.5).normalize();
  const out = u.clone().cross(up).normalize();
  torus(b, centre, u, up, 0.033, 0.008, BRASS, rigid(B.head), 24);
  extrude(b, circleOutline(0.029, 20), centre, u, up, 0.008, 0xbfe4df, rigid(B.head), 0.45);
  torus(b, centre.clone().addScaledVector(out, 0.008), u, up, 0.024, 0.0035, COPPER, rigid(B.head), 16);
  for (const s of [-1, 1]) {
    clump(b, centre.clone().addScaledVector(u, 0.032 * s), headPoint(d, 0.82, -0.32 + s * 0.8, 0.04),
      headPoint(d, 0.72, -0.32 + s * 1.7, 0.02), 0.008, 0.004, 0x4a2e2a, () => rigid(B.head), v(0, 1, 0), 6, 7);
  }

  b.line = 1;
  // The long front lock and its plumb bob, on her left.
  // Fixed, not asked of the head: the spring bones keep their places whatever its shape.
  const top = v(0.0521, 1.7019, 0.085);
  const end = v(0.108, 1.383, 0.122);
  // The lock and its bob are drawn inward of the bones' own end, clear of the gear on her shoulder.
  const tip = v(0.062, 1.41, 0.156);
  const bones = addChain(rig, B.head, [top, v(0.112, 1.588, 0.104), v(0.118, 1.488, 0.108)].map((p) => b.place(p)));
  const span = (top.y - end.y) / 3;
  clump(b, top, v(0.128, 1.548, 0.152), tip, 0.027, 0.013, HAIR,
    (t) => chainSkin(t * span * 3, bones[0], [[bones[1], span], [bones[2], span * 2]], 0.04), v(1, 0, 0.2).normalize(), 10, 16);
  const last = rigid(bones[2]);
  loft(b, [[0.013, 0.007], [-0.005, 0.012], [-0.022, 0.025], [-0.035, 0.022], [-0.075, 0.003]]
    .map(([y, r]) => ({ p: v(tip.x, tip.y + y, tip.z), rx: r, rz: r, color: BRASS, skin: last })), { segments: 14, capStart: true, spacing: 1 });
  return { bones, end: b.place(end), stiffness: 0.12, damping: 0.88, gravity: 7, maxAngle: 1.1, keep: { side: 1, slack: 0.05 } };
}

/** The pendulum blade: a brass rod along +Z from the grip, ending in a crescent copper bob. */
export function tamsinWeapon(b: MeshBuilder): void {
  const skin = rigid(0);
  b.line = 1.35;
  rod(b, v(0, 0, -0.19), v(0, 0, 0.98), 0.015, 0.014, BRASS, skin, 14);
  rod(b, v(0, 0, -0.215), v(0, 0, -0.175), 0.014, 0.028, COPPER, skin, 16);
  rod(b, v(0, 0, -0.08), v(0, 0, 0.09), 0.021, 0.021, 0x3f2a2b, skin, 16);
  for (const z of [-0.085, 0.095, 0.62, 0.72]) rod(b, v(0, 0, z), v(0, 0, z + 0.022), 0.024, 0.024, COPPER, skin, 16);

  const centre = v(0, 0, 0.93);
  const along = v(0, 0, 1);
  const up = v(0, 1, 0);
  const arc = (radius: number, from: number, to: number, n: number): Vector2[] =>
    Array.from({ length: n + 1 }, (_, i) => {
      const a = from + ((to - from) * i) / n;
      return new Vector2(Math.cos(a) * radius, Math.sin(a) * radius);
    });
  const inner = Array.from({ length: 15 }, (_, i) => {
    const a = -Math.PI / 2 + (Math.PI * (i + 1)) / 16;
    return new Vector2(-0.055 + Math.cos(a) * 0.1, Math.sin(a) * 0.161);
  });
  extrude(b, [...arc(0.17, -1.9, 1.9, 36), ...inner.reverse()], centre, along, up, 0.028, COPPER, skin);
  // The honed edge is a thin glowing strip just outside the bob.
  extrude(b, [...arc(0.192, -1.82, 1.82, 36), ...arc(0.166, -1.86, 1.86, 36).reverse()], centre, along, up, 0.01, 0xfff0c4, skin, 1);
  extrude(b, circleOutline(0.032, 20), v(0, 0, 1.0), along, up, 0.04, BRASS, skin);
  b.line = 1;
}
