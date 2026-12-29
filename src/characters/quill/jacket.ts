import type { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { chainSkin, torsoSkin } from '../body';
import { B } from '../bones';
import { ribbon, sheet } from '../sheet';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import { circleOutline, ellipsoid, extrude, rod, torus, v } from '../shapes';
import type { ChainSpec } from '../springs';
import { trunkOut, trunkPoint } from './build';
import { QUILL_COLOURS as C } from './colours';

const FRONT = -Math.PI / 2;
const BACK = Math.PI / 2;
/** Where the jacket closes: off the middle, toward their left. */
const CLOSE = FRONT + 0.44;

/** The corners of the kite sewn on the back. */
const NOSE = [0, 1.184] as const;
const TAIL = [0, 1.098] as const;
const SIDE_R = [-0.32, 1.159] as const;
const SIDE_L = [0.32, 1.159] as const;

/** The hem: long in front, short behind so the sash shows. */
const hem = (a: number): number => {
  const s = Math.sin(a);
  return 1.028 + 0.062 * Math.sign(s) * Math.abs(s) ** 0.6;
};

function jacket(b: MeshBuilder, rig: Rig): void {
  const skin = (p: Vector3): Skin => torsoSkin(rig, p.y);
  const spec = { skin, color: C.saffron, lining: C.saffronDeep, stitched: true };
  sheet(b, {
    ...spec, cols: 36, rows: 12, thickness: 0.007, band: [C.saffronDeep, 0.08],
    at: (s, t) => {
      const a = CLOSE + s * Math.PI * 2;
      const y = lerp(hem(a), 1.262, t);
      // Stiff cloth: it flares at the hem and pulls in creases under the arms.
      const flare = 0.012 * (1 - smoothstep(clamp01(t / 0.3)));
      const crease = 0.004 * Math.sin(a * 9 + y * 60) * Math.sin(Math.PI * t) * Math.abs(Math.cos(a));
      return trunkPoint(y, a, 0.017 + flare + crease);
    },
  });
  // The front flap's raised edge, from the collar down to the hem.
  ribbon(b, (t) => trunkPoint(lerp(1.252, hem(CLOSE) + 0.006, t), CLOSE - 0.03, 0.024), (t) => trunkOut(lerp(1.252, hem(CLOSE), t), CLOSE),
    () => 0.012, 16, { skin, color: C.saffronDeep, lining: C.saffronDeep, thickness: 0.007, stitched: true });
  // Three toggles: a wooden peg lying across the edge, held by a loop of cord from either side.
  b.line = 0.7;
  for (const y of [1.195, 1.128, 1.062]) {
    const hold = torsoSkin(rig, y);
    const on = (turn: number, lift: number): Vector3 => trunkPoint(y, CLOSE + turn, lift);
    for (const s of [1, -1]) {
      rod(b, on(s * 0.36, 0.025), on(s * 0.12, 0.033), 0.0038, 0.0038, C.tie, hold, 6);
      ellipsoid(b, on(s * 0.38, 0.025), 0.008, 0.008, 0.005, C.tie, hold, 8, 6);
    }
    rod(b, on(-0.2, 0.033), on(0, 0.039), 0.006, 0.0085, C.toggle, hold, 8);
    rod(b, on(0, 0.039), on(0.2, 0.033), 0.0085, 0.006, C.toggle, hold, 8);
  }
  b.line = 1;
  // A yoke seam across the shoulders, and a small white kite shape sewn on between them.
  ribbon(b, (t) => trunkPoint(1.19, lerp(0.1, Math.PI - 0.1, t), 0.022), (t) => trunkOut(1.19, lerp(0.1, Math.PI - 0.1, t)), () => 0.007, 16,
    { skin, color: C.saffronDeep, lining: C.saffronDeep, thickness: 0.004 });
  sheet(b, {
    cols: 4, rows: 4, color: C.white, lining: C.white, thickness: 0.004, stitched: true, skin,
    at: (s, t) => {
      // A kite's outline, [turn from the spine, height]: short above its widest part and long below.
      const mix = (k: 0 | 1): number => lerp(lerp(TAIL[k], SIDE_R[k], s), lerp(SIDE_L[k], NOSE[k], s), t);
      return trunkPoint(mix(1), BACK + mix(0), 0.022);
    },
  });
  // Armholes, bound.
  b.line = 1.35;
  for (const s of [1, -1]) {
    const [shoulder, upper] = s > 0 ? [B.shoulderL, B.upperArmL] : [B.shoulderR, B.upperArmR];
    torus(b, v(0.132 * s, 1.209, -0.002), v(0.28 * s, 1, 0).normalize(), v(0, 0, 1), 0.046, 0.0105, C.saffronDeep, [shoulder, upper, 0.3], 24);
  }
  b.line = 1;
  collar(b, rig);
}

/** High and stiff: it stands off the neck, lowest under the chin, with a white edge along the top. */
function collar(b: MeshBuilder, rig: Rig): void {
  const skin: Skin = torsoSkin(rig, 1.262);
  const place = (s: number, t: number, lift: number) => {
    const open = 0.26;
    const a = CLOSE + open + s * (Math.PI * 2 - open * 2);
    const top = 1.322 + 0.014 * Math.sin(a) - 0.018 * (1 - smoothstep(clamp01(Math.min(s, 1 - s) / 0.12)));
    const r = lerp(0.064, 0.05, Math.sin((t * Math.PI) / 2)) + 0.008 * t * t * t + lift;
    return v(Math.cos(a) * r * 1.06, lerp(1.236, top, t), -0.011 - Math.sin(a) * r);
  };
  sheet(b, { cols: 24, rows: 4, color: C.saffron, lining: C.saffronDeep, thickness: 0.007, stitched: true, skin: () => skin, at: (s, t) => place(s, t, 0) });
  ribbon(b, (t) => place(t, 1, 0.001), (t) => place(t, 1, 0.1).sub(place(t, 1, 0)).normalize(), () => 0.0034, 24,
    { cols: 2, skin: () => skin, color: C.white, lining: C.white, thickness: 0.005 });
}

/** The teal sash, wound twice, knotted behind their left hip with two long ends. */
function sash(b: MeshBuilder, rig: Rig): ChainSpec[] {
  const skin = (p: Vector3): Skin => torsoSkin(rig, p.y);
  sheet(b, {
    cols: 30, rows: 6, color: C.teal, lining: C.tealDeep, thickness: 0.008, skin,
    at: (s, t) => {
      const a = BACK + s * Math.PI * 2;
      const y = lerp(0.935, 1.1, t) - 0.012 * Math.max(0, -Math.sin(a));
      return trunkPoint(y, a, 0.011 + 0.0035 * Math.sin(t * Math.PI * 4 + Math.sin(a * 2)));
    },
  });
  ribbon(b, (t) => { const a = t * Math.PI * 2; return trunkPoint(0.985 + 0.028 * Math.sin(a + 0.6), a, 0.016); },
    (t) => trunkOut(0.99, t * Math.PI * 2), () => 0.012, 28, { cols: 2, skin, color: C.tealDeep, lining: C.tealDeep, thickness: 0.006 });

  const angle = BACK + 0.62;
  const knot = trunkPoint(1.0, angle, 0.04);
  const hold = skin(knot);
  ellipsoid(b, knot, 0.037, 0.032, 0.028, C.teal, hold, 14, 9);
  torus(b, knot, v(0.75, 0.65, 0).normalize(), v(0, 0, 1), 0.029, 0.012, C.tealDeep, hold, 16);
  const out = trunkOut(1.0, angle);
  const across = v(out.z, 0, -out.x);
  const chains: ChainSpec[] = [];
  for (const [side, length] of [[1, 0.36], [-1, 0.29]] as const) {
    const top = knot.clone().addScaledVector(across, side * 0.02).add(v(0, -0.015, 0));
    const at = (t: number): Vector3 => top.clone().add(v(0, -length * t, 0)).addScaledVector(across, side * 0.085 * t)
      .addScaledVector(out, 0.012 + 0.075 * Math.sin(t * 1.8));
    const mid = at(0.5);
    const end = at(1);
    const bones = addChain(rig, B.hips, [top, mid]);
    sheet(b, {
      cols: 4, rows: 12, color: C.teal, lining: C.tealDeep, thickness: 0.006, band: [C.coral, 0.1], stitched: true, thin: 0.3,
      at: (s, up) => {
        const t = 1 - up;
        const pleat = Math.sin(s * Math.PI * 3 + t * 3) * 0.008 * t;
        return at(t).addScaledVector(across, (0.5 - s) * lerp(0.034, 0.075, t)).addScaledVector(out, pleat);
      },
      skin: (p) => chainSkin(clamp01((top.y - p.y) / length), B.hips, [[bones[0]!, 0.08], [bones[1]!, 0.5]], 0.1),
    });
    chains.push({ bones, end, stiffness: 0.06, damping: 0.9, gravity: 4, maxAngle: 1.1, keep: { side: -1, slack: 0.25 } });
  }
  // A spare reel of line tucked into the sash on the other hip.
  const at = trunkPoint(0.975, -0.35, 0.036);
  const reel = rigid(B.hips);
  const axis = trunkOut(0.975, -0.35);
  const up = v(0, 1, 0);
  const u = up.clone().cross(axis).normalize();
  extrude(b, circleOutline(0.026, 18), at, u, up, 0.007, C.bamboo, reel);
  rod(b, at, at.clone().addScaledVector(axis, 0.014), 0.017, 0.017, C.thread, reel, 14);
  extrude(b, circleOutline(0.026, 18), at.clone().addScaledVector(axis, 0.018), u, up, 0.007, C.bamboo, reel);
  ellipsoid(b, at.clone().addScaledVector(axis, 0.024), 0.008, 0.008, 0.006, C.brass, reel, 8, 6);
  return chains;
}

export function clothes(b: MeshBuilder, rig: Rig): ChainSpec[] {
  const ends = sash(b, rig);
  jacket(b, rig);
  return ends;
}
