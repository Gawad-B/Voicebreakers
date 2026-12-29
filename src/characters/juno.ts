import { B, SIDES, sideSign } from './bones';
import { armRings, legRings, torsoRings, torsoSkin } from './body';
import type { Section } from './body';
import { buildHead, buildNeck } from './head';
import type { HeadDims } from './head';
import { boiler, gauntlet, junoHair, JUNO_COLOURS as C } from './junoParts';
import { rigid } from './meshBuilder';
import type { MeshBuilder } from './meshBuilder';
import type { FighterDesign } from './model';
import type { Proportions, Rig } from './rig';
import { circleOutline, ellipsoid, extrude, loft, rod, shell, torus, v } from './shapes';
import type { Ring } from './shapes';
import type { ChainSpec } from './springs';
import type { FaceSpec } from './faceTexture';
import { uneven } from './faceTexture';
import type { Uneven } from './faceTexture';

const PROPORTIONS: Proportions = {
  hips: [0, 0.78, 0], spine1: [0, 0.87, 0], spine2: [0, 0.97, 0], spine3: [0, 1.08, 0], neck: [0, 1.25, -0.01], head: [0, 1.355, -0.005],
  shoulder: [0.04, 1.17, 0], upperArm: [0.215, 1.19, 0], foreArm: [0.455, 1.19, 0], hand: [0.67, 1.19, 0],
  thigh: [0.12, 0.78, 0], shin: [0.135, 0.43, 0.008], foot: [0.15, 0.09, -0.01], toe: [0.153, 0.035, 0.12],
  handScale: 1.1,
};
const HEAD: HeadDims = { height: 0.295, chinY: 1.285, round: 1.05, scale: 1.08 };

const HIPS: readonly Section[] = [[0.71, 0.11, 0.085, 0], [0.76, 0.178, 0.125, 0], [0.83, 0.17, 0.118, 0], [0.9, 0.145, 0.106, 0], [0.99, 0.162, 0.118, 0.004], [1.015, 0.164, 0.119, 0.005]];
const CHEST: readonly Section[] = [[0.97, 0.155, 0.112, 0.004], [1.07, 0.2, 0.13, 0.01], [1.15, 0.215, 0.122, 0.004], [1.21, 0.2, 0.1, 0], [1.25, 0.135, 0.075, 0], [1.285, 0.062, 0.058, -0.008]];

function jacket(b: MeshBuilder, rig: Rig): void {
  // Quilted: alternate ridges and seams, with one red stripe.
  const rows: readonly (readonly [number, number, number, number, number])[] = [
    [1.0, 0.185, 0.14, 0.008, C.cream], [1.035, 0.215, 0.158, 0.01, C.cream], [1.065, 0.212, 0.15, 0.01, C.cream],
    [1.078, 0.232, 0.162, 0.01, C.red], [1.118, 0.238, 0.162, 0.008, C.red], [1.13, 0.228, 0.148, 0.006, C.cream],
    [1.165, 0.245, 0.156, 0.004, C.cream], [1.21, 0.228, 0.128, 0, C.cream], [1.255, 0.16, 0.1, 0, C.cream],
  ];
  const rings: Ring[] = rows.map(([y, rx, rz, z, colour]) => ({ p: v(0, y, z), rx, rz, color: colour, skin: torsoSkin(rig, y), power: 2.5, fold: 0 }));
  shell(b, rings, { segments: 34, a0: -Math.PI / 2 + 0.5, a1: Math.PI * 1.5 - 0.5, thickness: 0.024, lining: C.deep, hem: C.deep, stitched: true, spacing: 0.02 });
  shell(b, [[1.218, 0.115, 0.095], [1.265, 0.108, 0.098], [1.295, 0.092, 0.088]].map(([y, rx, rz]) => ({ p: v(0, y, -0.012), rx, rz, color: C.cream, skin: torsoSkin(rig, y) })),
    { segments: 24, a0: -Math.PI / 2 + 0.8, a1: Math.PI * 1.5 - 0.8, thickness: 0.022, lining: C.cream, hem: C.deep, stitched: true });
}

function legs(b: MeshBuilder, rig: Rig): void {
  for (const side of SIDES) {
    const s = sideSign(side);
    const x = v(s, 0, 0);
    // Red to above the knee, then oxblood into near black at the cuffs, so that the body above stands out from the legs.
    loft(b, legRings(rig, side, [[-0.05, 0.085, C.red], [0.2, 0.109, C.red], [0.45, 0.103, C.red], [0.65, 0.089, C.red], [0.88, 0.076, C.oxblood],
      [0.95, 0.081, C.oxblood, 0.035, 1], [1.02, 0.078, C.oxblood], [1.11, 0.083, C.oxblood, 0.02, 5.6, -0.008], [1.2, 0.079, C.oxblood, 0, 0, -0.008],
      [1.3, 0.072, C.soot, 0.045, 4], [1.38, 0.074, C.soot]]), { segments: 20, side: x, capStart: true, stitched: true });
    loft(b, legRings(rig, side, [[1.3, 0.078, C.soot], [1.34, 0.092, C.soot, 0.02, 0], [1.45, 0.089, C.soot, 0.02, 2], [1.49, 0.07, C.soot]]),
      { segments: 20, side: x, capStart: true, capEnd: true, stitched: true });
    b.line = 0.75;
    loft(b, legRings(rig, side, [[1.45, 0.054, C.skin], [1.66, 0.05, C.skin]]), { segments: 16, side: x });
    b.line = 1;
    loft(b, legRings(rig, side, [[1.6, 0.078, C.iron], [1.66, 0.084, C.iron], [1.67, 0.073, C.boot], [1.8, 0.07, C.boot], [1.98, 0.072, C.boot]]),
      { segments: 22, side: x, capStart: true, stitched: true });

    const foot = side === 'L' ? B.footL : B.footR;
    const toe = side === 'L' ? B.toeL : B.toeR;
    const cx = rig.restPos[foot].x;
    const ring = (z: number, y: number, rx: number, rz: number, colour: number, bone: number, power = 2.7): Ring =>
      ({ p: v(cx, y, z), rx, rz, color: colour, skin: rigid(bone), power });
    b.line = 1.4;
    loft(b, [ring(-0.1, 0.085, 0.045, 0.048, C.boot, foot), ring(-0.055, 0.1, 0.074, 0.068, C.boot, foot),
      ring(0.035, 0.092, 0.08, 0.06, C.boot, foot), ring(0.095, 0.078, 0.08, 0.046, C.boot, foot)], { segments: 22, capStart: true, stitched: true });
    loft(b, [ring(0.09, 0.08, 0.087, 0.05, C.iron, foot), ring(0.15, 0.076, 0.082, 0.047, C.iron, toe),
      ring(0.2, 0.064, 0.042, 0.028, C.iron, toe)], { segments: 22, capStart: true, capEnd: true });
    loft(b, [ring(-0.108, 0.022, 0.05, 0.022, C.iron, foot, 5), ring(-0.06, 0.022, 0.085, 0.022, C.iron, foot, 5),
      ring(0.11, 0.022, 0.092, 0.022, C.iron, foot, 5), ring(0.19, 0.023, 0.07, 0.021, C.iron, toe, 5)],
    { segments: 22, capStart: true, capEnd: true });
    b.line = 1;
  }
}

/** A broad belt over the hips, with the brass hand wheel of a steam valve for a buckle. */
function belt(b: MeshBuilder, rig: Rig): void {
  b.line = 1.3;
  loft(b, torsoRings(rig, [[0.925, 0.158, 0.116, 0.001], [0.94, 0.162, 0.12, 0.001], [1.0, 0.174, 0.127, 0.004], [1.015, 0.17, 0.124, 0.005]], C.boot, 0.012),
    { segments: 20, stitched: true, spacing: 0.05 });
  const skin = rigid(B.spine2);
  const centre = v(0.01, 0.968, 0.152);
  const u = v(1, 0, 0);
  const up = v(0, 1, 0);
  b.line = 1;
  torus(b, centre, u, up, 0.052, 0.012, C.brass, skin, 12);
  for (const a of [0.3, 0.3 + (Math.PI * 2) / 3, 0.3 + (Math.PI * 4) / 3]) {
    rod(b, centre, v(centre.x + Math.cos(a) * 0.05, centre.y + Math.sin(a) * 0.05, centre.z), 0.008, 0.007, C.brass, skin, 4);
  }
  ellipsoid(b, centre, 0.015, 0.015, 0.012, C.iron, skin, 8, 4);
}

function body(b: MeshBuilder, rig: Rig): ChainSpec[] {
  buildNeck(b, HEAD, C.skin, PROPORTIONS.neck[1], 0.054);
  const hair = b.scaled(v(0, HEAD.chinY, 0), HEAD.scale, () => {
    buildHead(b, HEAD, C.skin);
    return junoHair(b, rig, HEAD);
  });
  loft(b, torsoRings(rig, HIPS, C.red), { segments: 30, capStart: true });
  loft(b, torsoRings(rig, CHEST, C.dark), { segments: 30, capEnd: true });
  belt(b, rig);
  b.line = 0.7;
  for (const sx of [-0.05, 0.05]) extrude(b, circleOutline(0.014, 12), v(sx, 0.86, 0.113), v(1, 0, 0), v(0, 1, 0), 0.012, C.brass, torsoSkin(rig, 0.86));
  b.line = 1;
  jacket(b, rig);
  for (const side of SIDES) {
    loft(b, armRings(rig, side, [[-0.15, 0.055, C.cream], [0.05, 0.097, C.cream], [0.2, 0.093, C.cream], [0.3, 0.083, C.cream], [0.42, 0.074, C.cream, 0.035, 2.5],
      [0.55, 0.081, C.cream, 0.045, 4.8], [0.66, 0.072, C.cream, 0.025, 1], [0.75, 0.066, C.cream]]),
    { segments: 22, side: v(0, 0, 1), capStart: true, thin: [0.2, 0.5] });
    loft(b, armRings(rig, side, [[0.72, 0.072, C.deep], [0.78, 0.076, C.deep], [0.84, 0.07, C.deep]]),
      { segments: 22, side: v(0, 0, 1), capStart: true, capEnd: true, stitched: true });
    b.line = 0.75;
    loft(b, armRings(rig, side, [[0.8, 0.054, C.skin], [1.0, 0.048, C.skin], [1.12, 0.053, C.skin], [1.3, 0.047, C.skin]]), { segments: 16, side: v(0, 0, 1) });
    b.line = 1;
    gauntlet(b, rig, side, PROPORTIONS.handScale);
  }
  legs(b, rig);
  boiler(b);
  return hair;
}

const FACE: FaceSpec = {
  irisDark: '#1d5a34', iris: '#5fb36b', irisLight: '#c4f0a4', lash: '#2a1216', brow: '#8a3122', line: '#8a4636',
  eyeAspect: 0.86, eyeTilt: 0.02, freckles: true,
  fringe: [[-0.35, 0.36], [-0.26, 0.5], [-0.13, 0.52], [0.04, 0.54], [0.2, 0.55], [0.33, 0.44]], fringeShade: 'rgba(176,82,70,0.38)',
};

/** Stubborn: the brow over her right eye down and that eye narrowed, the mouth pushed to one side. */
const SET: Uneven = { brows: [-0.042, 0.01], eye: -1, lid: 0.16, calm: [3, 5, -8], fierce: [-4, -7, 8] };

export const JUNO: FighterDesign = {
  id: 'juno',
  proportions: PROPORTIONS,
  head: HEAD,
  face: { ...FACE, over: (g, expression) => uneven(g, FACE, expression, SET) },
  outline: 0x1a0d10,
  glow: C.glow,
  ghost: 0xff6a3a,
  body,
  trail: [0.02, 0.26],
};
