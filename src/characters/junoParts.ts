import { B, fingerBone, sideSign } from './bones';
import type { Side } from './bones';
import { chainSkin } from './body';
import { headPoint, lock, scalp } from './head';
import type { HeadDims } from './head';
import { rigid, SLEEVE_WHITE } from './meshBuilder';
import type { MeshBuilder, Skin } from './meshBuilder';
import { addChain } from './rig';
import type { Rig } from './rig';
import { circleOutline, clump, ellipsoid, extrude, loft, rod, torus, v } from './shapes';
import type { Ring } from './shapes';
import type { ChainSpec } from './springs';

export const JUNO_COLOURS = {
  red: 0xd6402f, paint: 0xd6402e, boot: 0x2f2127, dial: 0xe6ecfa, deep: 0x8e2420, cream: SLEEVE_WHITE, brass: 0xd9a441, iron: 0x4a4e57, hair: 0x55261a,
  skin: 0xf0c6a0, glow: 0xff9a3c, dark: 0x2e2126,
  oxblood: 0x561319, soot: 0x221015,
} as const;
const C = JUNO_COLOURS;

/** Barrel boiler with two chimneys, a pressure dial and glowing vents. */
export function boiler(b: MeshBuilder): void {
  const skin: Skin = [B.spine2, B.spine3, 0.6];
  const z = -0.255;
  b.line = 1.3;
  const ring = (y: number, r: number, colour: number): Ring => ({ p: v(0, y, z), rx: r * 1.08, rz: r * 0.92, color: colour, skin });
  loft(b, [ring(0.9, 0.11, C.brass), ring(0.95, 0.143, C.brass), ring(1.09, 0.162, C.brass), ring(1.23, 0.143, C.brass), ring(1.28, 0.11, C.brass)],
    { segments: 30, capStart: true, capEnd: true, spacing: 0.03 });
  for (const [y, r] of [[0.945, 0.146], [1.215, 0.151]]) {
    loft(b, [ring(y - 0.018, r, C.iron), ring(y - 0.012, r + 0.012, C.iron), ring(y + 0.012, r + 0.012, C.iron), ring(y + 0.018, r, C.iron)], { segments: 30, spacing: 1 });
  }
  for (const s of [1, -1]) {
    const top = v(0.11 * s, 1.43, z - 0.035);
    rod(b, v(0.08 * s, 1.24, z - 0.01), top, 0.034, 0.038, C.iron, skin, 18);
    torus(b, top, v(1, 0, 0), v(0, 0, 1), 0.038, 0.01, C.brass, skin, 20);
    extrude(b, circleOutline(0.028, 14), top.clone().add(v(0, 0.004, 0)), v(1, 0, 0), v(0, 0, -1), 0.006, C.dark, skin, 0.8);
    for (const y of [1.04, 1.085, 1.13]) {
      rod(b, v(0.17 * s, y, z - 0.05), v(0.155 * s, y, z + 0.05), 0.011, 0.011, 0x7a2b1c, skin, 8, 1);
    }
    // Shoulder strap holding the barrel.
    clump(b, v(0.09 * s, 1.22, z + 0.11), v(0.15 * s, 1.33, 0), v(0.1 * s, 1.14, 0.155), 0.024, 0.009, C.boot,
      () => rigid(B.spine3), v(1, 0, 0), 8, 12);
  }
  const face = v(0, 1.085, z - 0.158);
  const u = v(-1, 0, 0);
  const up = v(0, 1, 0);
  extrude(b, circleOutline(0.064, 28), face, u, up, 0.022, C.dial, skin);
  torus(b, face.clone().add(v(0, 0, -0.012)), u, up, 0.064, 0.011, C.iron, skin, 30);
  rod(b, face.clone().add(v(0, 0, -0.016)), face.clone().add(v(-0.034, 0.033, -0.016)), 0.007, 0.002, C.paint, skin, 6);
  ellipsoid(b, face.clone().add(v(0, 0, -0.016)), 0.01, 0.01, 0.006, C.iron, skin, 8, 6);
  b.line = 1;
}

/** Forearm-length brass gauntlet, palm, one grouped finger block and a thumb. */
export function gauntlet(b: MeshBuilder, rig: Rig, side: Side, handScale: number): void {
  const s = sideSign(side);
  const fore = side === 'L' ? B.foreArmL : B.foreArmR;
  const handBone = side === 'L' ? B.handL : B.handR;
  const [thumb1, thumb2, thumb3] = [0, 1, 2].map((i) => fingerBone(side, 0, i));
  const [mid1, mid2] = [0, 1].map((i) => fingerBone(side, 2, i));
  const elbow = rig.restPos[fore];
  const wrist = rig.restPos[handBone];
  const cuff = (t: number, r: number, colour: number, glow = 0): Ring =>
    ({ p: elbow.clone().lerp(wrist, t), rx: r, rz: r, color: colour, skin: rigid(fore), glow, power: 2.3 });
  const z = v(0, 0, 1);
  b.line = 1.45;
  loft(b, [cuff(0.12, 0.056, C.iron), cuff(0.16, 0.074, C.iron), cuff(0.27, 0.074, C.iron), cuff(0.3, 0.066, C.brass),
    cuff(0.55, 0.083, C.brass), cuff(0.8, 0.1, C.brass), cuff(0.95, 0.092, C.brass), cuff(1.02, 0.064, C.iron)],
  { segments: 26, side: z, capStart: true, capEnd: true, spacing: 0.03 });
  for (const [t, r] of [[0.42, 0.077], [0.84, 0.101]]) {
    loft(b, [cuff(t - 0.02, r, C.brass, 1), cuff(t, r + 0.004, C.glow, 1), cuff(t + 0.02, r, C.brass, 1)], { segments: 26, side: z, spacing: 1 });
  }
  const at = (d: number, rx: number, rz: number, colour: number, skin: Skin, y = 0): Ring =>
    ({ p: v(wrist.x + s * d * handScale, wrist.y + y, wrist.z + 0.004), rx, rz, color: colour, skin, power: 3.4 });
  loft(b, [at(-0.012, 0.06, 0.05, C.brass, rigid(handBone)), at(0.035, 0.092, 0.072, C.brass, rigid(handBone)),
    at(0.115, 0.094, 0.066, C.brass, rigid(handBone))], { segments: 22, side: z, capStart: true, capEnd: true, spacing: 0.03 });
  loft(b, [at(0.105, 0.088, 0.056, C.iron, [handBone, mid1, 0.4]), at(0.145, 0.092, 0.058, C.brass, rigid(mid1)),
    at(0.175, 0.09, 0.052, C.brass, [mid1, mid2, 0.5]), at(0.215, 0.075, 0.038, C.brass, rigid(mid2))],
  { segments: 22, side: z, capStart: true, capEnd: true, spacing: 0.02 });
  // Red knuckle plates over the back of the fist.
  b.line = 0.8;
  for (const offset of [-0.056, 0, 0.056]) {
    const plate = (d: number, width: number, height: number): Ring => ({
      p: v(wrist.x + s * d * handScale, wrist.y + 0.064, wrist.z + offset), rx: width, rz: height, color: C.paint, skin: [handBone, mid1, 0.25], power: 4,
    });
    loft(b, [plate(0.085, 0.016, 0.008), plate(0.093, 0.025, 0.019), plate(0.14, 0.025, 0.021), plate(0.15, 0.017, 0.009)],
      { segments: 16, side: z, capStart: true, capEnd: true, spacing: 1 });
  }
  b.line = 1.2;
  const t1 = rig.restPos[thumb1];
  const t3 = rig.restPos[thumb3];
  const tip = t3.clone().add(t3.clone().sub(rig.restPos[thumb2]).multiplyScalar(0.7));
  const thumb = (p: typeof tip, r: number, skin: Skin): Ring => ({ p, rx: r, rz: r, color: C.brass, skin });
  loft(b, [thumb(t1.clone(), 0.036, [handBone, thumb1, 0.5]), thumb(rig.restPos[thumb2], 0.034, [thumb1, thumb2, 0.5]),
    thumb(t3, 0.029, [thumb2, thumb3, 0.5]), thumb(tip, 0.018, rigid(thumb3))], { segments: 14, side: z, capStart: true, capEnd: true, spacing: 0.025 });
  b.line = 1;
}

const hairline = (angle: number): number => {
  const a = Math.abs(angle);
  if (a < 0.7) return 0.78;
  if (a < 1.8) return 0.78 - (a - 0.7) * 0.32;
  return Math.max(0.1, 0.43 - (a - 1.8) * 0.3);
};

/** Hair, headband with whistle, and the puff-of-steam bun. Returns the headband ends and the bun. */
export function junoHair(b: MeshBuilder, rig: Rig, d: HeadDims): ChainSpec[] {
  const head = rigid(B.head);
  scalp(b, d, C.hair, 0.01, hairline);
  for (const [a0, a1, h1] of [[0.45, 1.05, 0.52], [0.25, 0.55, 0.63], [0.05, 0.1, 0.62], [-0.15, -0.35, 0.6], [-0.35, -0.75, 0.58], [-0.55, -1.2, 0.42]]) {
    lock(b, d, C.hair, [0.95, a0!], [h1!, a1!], 0.041, 0.024);
  }
  for (const s of [1, -1]) lock(b, d, C.hair, [0.82, s * 1.25], [0.07, s * 1.34], 0.029, 0.027);
  for (let i = 0; i <= 8; i++) {
    const a = 1.75 + (i * (Math.PI * 2 - 3.5)) / 8;
    lock(b, d, i % 2 ? 0x622e1d : C.hair, [0.6, a], [0.98, Math.PI + (a - Math.PI) * 0.3], 0.05, 0.02);
  }

  // Headband: a flat red loop around the skull.
  const band: Ring[] = Array.from({ length: 48 }, (_, i) => {
    const a = (Math.PI * 2 * i) / 48;
    return { p: headPoint(d, 0.735 - (1 - Math.cos(a)) * 0.04, a, 0.022), rx: 0.016, rz: 0.008, color: C.red, skin: head, power: 3 };
  });
  loft(b, band, { segments: 10, side: v(0, 1, 0), loop: true });
  // A few locks of the fringe have slipped out over the band.
  for (const [a0, a1, h1, wide] of [[0.52, 0.86, 0.57, 0.015], [0.18, 0.34, 0.63, 0.01], [-0.36, -0.66, 0.59, 0.014]]) {
    clump(b, headPoint(d, 0.79, a0!, 0.024), headPoint(d, 0.72, (a0! + a1!) / 2, 0.06), headPoint(d, h1!, a1!, 0.022),
      wide!, wide! * 0.5, C.hair, () => head, v(Math.cos(a1!), 0, -Math.sin(a1!)), 8, 8);
  }
  const whistle = headPoint(d, 0.71, 1.15, 0.045);
  b.line = 0.7;
  rod(b, whistle.clone().add(v(0, 0, -0.035)), whistle.clone().add(v(0, 0, 0.02)), 0.017, 0.017, C.brass, head, 14);
  rod(b, whistle.clone().add(v(0, 0, 0.02)), whistle.clone().add(v(0, -0.004, 0.05)), 0.009, 0.007, C.brass, head, 10);
  torus(b, whistle.clone().add(v(0, 0.022, -0.015)), v(0, 1, 0), v(0, 0, 1), 0.01, 0.003, C.iron, head, 12);
  b.line = 1;

  const chains: ChainSpec[] = [];
  for (const s of [1, -1]) {
    const start = headPoint(d, 0.66, Math.PI - s * 0.45, 0.028);
    const mid = v(start.x + 0.055 * s, start.y - 0.075, start.z - 0.06);
    const end = v(start.x + 0.13 * s, start.y - 0.2, start.z - 0.085);
    const bones = addChain(rig, B.head, [b.place(start), b.place(mid)]);
    const half = start.distanceTo(mid);
    clump(b, start, v(mid.x, mid.y + 0.01, mid.z - 0.02), end, 0.034, 0.008, s > 0 ? C.red : C.deep,
      (t) => chainSkin(t * half * 2, bones[0], [[bones[1], half]], 0.035), v(1, 0, 0), 8, 11);
    chains.push({ bones, end: b.place(end), stiffness: 0.07, damping: 0.9, gravity: 4, maxAngle: 1.3, keep: { side: -1, slack: 0 } });
  }
  ellipsoid(b, headPoint(d, 0.68, Math.PI, 0.035), 0.035, 0.03, 0.025, C.deep, head, 12, 8);

  // A small puff set well back, so it never crowds the face.
  const centre = v(0, d.chinY + d.height + 0.022, -0.11);
  const root = v(0, d.chinY + d.height - 0.03, -0.085);
  const [bun] = addChain(rig, B.head, [b.place(root)]);
  const skin = rigid(bun);
  const size = 0.62;
  ellipsoid(b, centre, 0.098 * size, 0.088 * size, 0.095 * size, C.hair, skin, 18, 12, 0.85);
  const puffs: readonly (readonly [number, number, number, number])[] = [
    [0.075, 0.02, 0.025, 0.054], [-0.078, 0.012, 0.018, 0.052], [0.035, 0.066, 0.012, 0.055], [-0.038, 0.062, -0.028, 0.058],
    [0.012, 0.018, -0.084, 0.056], [0.052, -0.02, -0.056, 0.047], [-0.052, -0.024, 0.056, 0.042], [0.006, 0.098, -0.012, 0.038],
  ];
  for (const [x, y, z, r] of puffs) {
    ellipsoid(b, centre.clone().add(v(x, y, z).multiplyScalar(size)), r * size, r * size * 0.92, r * size, C.hair, skin, 13, 9, 0.85);
  }
  torus(b, root.clone().add(v(0, 0.012, 0)), v(1, 0, 0), v(0, 0, 1), 0.036, 0.009, C.deep, skin, 20);
  chains.push({ bones: [bun], end: b.place(centre.clone().add(v(0, 0.04, 0))), stiffness: 0.24, damping: 0.82, gravity: 2, maxAngle: 0.35 });
  return chains;
}
