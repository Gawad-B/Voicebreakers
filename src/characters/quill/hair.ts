import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { B } from '../bones';
import { headPoint, scalp } from '../head';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import { v } from '../shapes';
import type { ChainSpec } from '../springs';
import { HEAD as D } from './build';
import { QUILL_COLOURS as C } from './colours';

const head = rigid(B.head);

/** Where the ink hair begins: the right side and back are shaved up to near the crown. */
const inkLine = (a: number): number => {
  if (a >= 0) return a < 0.6 ? 0.8 : a < 1.7 ? 0.8 - (a - 0.6) * 0.3 : Math.max(0.2, 0.47 - (a - 1.7) * 0.35);
  if (a > -0.6) return 0.8 + 0.05 * (-a / 0.6);
  if (a > -2.4) return 0.85;
  return lerp(0.85, 0.3, clamp01((-a - 2.4) / 0.74));
};
/** The stubble's own edge: a clean line above the ear and down to the nape. */
const stubbleLine = (a: number): number => {
  const t = Math.abs(a);
  if (t < 0.7) return 0.79;
  if (t < 1.25) return 0.79 - (t - 0.7) * 0.66;
  if (t < 1.95) return 0.43;
  return Math.max(0.16, 0.43 - (t - 1.95) * 0.34);
};

/**
 * A place on or off the skull; below the chin line it hangs straight on. Near the crown the lift eases upward, where
 * `headPoint` would raise it all at once and leave a step in the hair.
 */
export function onHead(h: number, a: number, grow: number): Vector3 {
  const p = headPoint(D, Math.max(0.04, h), a, grow);
  if (h < 0.04) p.y += (h - 0.04) * D.height;
  p.y += grow * (smoothstep(clamp01((h - 0.72) / 0.28)) - (h > 0.9 ? 1 : 0));
  return p;
}

/** [height, angle, lift off the skull] */
type Way = readonly [number, number, number];

interface Wave {
  from: Way; via: Way; to: Way;
  width: number;
  /** Sideways swing of the wave, metres, and where it starts. */
  swing: number; phase: number;
  color: number;
  skin?: (t: number) => Skin;
}

function waveAt(w: Wave, t: number): Vector3 {
  const q = (k: 0 | 1 | 2): number => (1 - t) ** 2 * w.from[k] + 2 * t * (1 - t) * (2 * w.via[k] - (w.from[k] + w.to[k]) / 2) + t * t * w.to[k];
  return onHead(q(0), q(1), q(2));
}

const STEPS = 14;
const ROUND = 8;

/**
 * One wavy lock lying on the head: a lens in section, its flat side always to the skull, so it never stands on edge.
 * Smooth at the root, it swings toward the end and finishes in a point.
 */
function wave(b: MeshBuilder, w: Wave): void {
  const centre = v(0, D.chinY + 0.55 * D.height, -0.005);
  const tangent = new Vector3();
  const out = new Vector3();
  const side = new Vector3();
  const rows: number[][] = [];
  const tips: Vector3[] = [];
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS;
    const p = waveAt(w, t);
    tangent.copy(waveAt(w, Math.min(1, t + 0.03))).sub(waveAt(w, Math.max(0, t - 0.03))).normalize();
    out.copy(p).sub(centre).normalize();
    side.crossVectors(out, tangent).normalize();
    out.crossVectors(tangent, side);
    p.addScaledVector(side, Math.sin(t * Math.PI * 2 + w.phase) * w.swing * Math.sin(Math.PI * t) * t * 1.5);
    const taper = Math.max(0.04, Math.sin(Math.PI * (0.16 + 0.84 * t)) ** 0.85);
    const skin = w.skin?.(t) ?? head;
    const extra = { seam: t, thin: smoothstep(clamp01((t - 0.45) / 0.55)) };
    rows.push(Array.from({ length: ROUND }, (_, k) => {
      const a = (Math.PI * 2 * k) / ROUND;
      const high = Math.sin(a);
      return b.vertex(p.clone().addScaledVector(side, Math.cos(a) * w.width * taper)
        .addScaledVector(out, high * w.width * taper * (high > 0 ? 0.34 : 0.14)), w.color, skin, 0, extra);
    }));
    if (i === 0 || i === STEPS) tips.push(p.clone().addScaledVector(tangent, i === 0 ? -0.004 : 0.006));
  }
  for (let j = 0; j < STEPS; j++) {
    for (let k = 0; k < ROUND; k++) b.quad(rows[j]![k]!, rows[j]![(k + 1) % ROUND]!, rows[j + 1]![(k + 1) % ROUND]!, rows[j + 1]![k]!);
  }
  const root = b.vertex(tips[0]!, w.color, w.skin?.(0) ?? head, 0, { seam: 0 });
  const tip = b.vertex(tips[1]!, w.color, w.skin?.(1) ?? head, 0, { seam: 1, thin: 1 });
  for (let k = 0; k < ROUND; k++) {
    b.tri(root, rows[0]![(k + 1) % ROUND]!, rows[0]![k]!);
    b.tri(tip, rows[STEPS]![k]!, rows[STEPS]![(k + 1) % ROUND]!);
  }
}

/** How low the raised hair comes at each angle: [angle, height], eased between. */
const CREST_LINE: readonly (readonly [number, number])[] = [
  [-Math.PI, 0.8], [-2, 0.88], [-0.6, 0.855], [0.2, 0.85], [1.3, 0.62], [2.4, 0.6], [Math.PI, 0.8],
];

function crestLine(a: number): number {
  const i = Math.max(1, CREST_LINE.findIndex(([at]) => at >= a));
  const [a0, h0] = CREST_LINE[i - 1]!;
  const [a1, h1] = CREST_LINE[i]!;
  return lerp(h0, h1, smoothstep(clamp01((a - a0) / (a1 - a0))));
}

const AROUND = 48;
const UP = 14;

/**
 * The raised mass of the long hair: one smooth surface rolling up from the parting and over to the long side, with
 * broad waves running the way the hair falls. It has no edges of its own on top, so nothing there can notch.
 */
function crest(b: MeshBuilder): void {
  const at = (a: number, u: number): { p: Vector3; ridge: number } => {
    const h = lerp(crestLine(a), 1, u);
    const skull = headPoint(D, h, a);
    const ridge = Math.sin(skull.z * 92 + Math.sin(skull.x * 34) * 1.3 + 0.6);
    const full = lerp(0.022, 0.035, smoothstep(clamp01(Math.sin(a) + 0.4)));
    const roll = lerp(0.005, full, Math.sqrt(1 - (1 - u) ** 2));
    const grow = lerp(roll, 0.03, u * u) + 0.0055 * ridge * Math.sin(Math.PI * u);
    return { p: onHead(h, a, grow), ridge };
  };
  const rows = Array.from({ length: UP }, (_, j) => Array.from({ length: AROUND }, (_, i) => {
    const turn = (Math.PI * 2 * i) / AROUND;
    const u = (j / UP) ** 1.5;
    const { p, ridge } = at(Math.atan2(Math.sin(turn), Math.cos(turn)), u);
    return b.vertex(p, ridge > 0.55 ? C.inkLight : C.ink, head, 0, { seam: 1 - u });
  }));
  for (let j = 0; j < UP - 1; j++) {
    for (let i = 0; i < AROUND; i++) b.quad(rows[j]![i]!, rows[j]![(i + 1) % AROUND]!, rows[j + 1]![(i + 1) % AROUND]!, rows[j + 1]![i]!);
  }
  const top = b.vertex(at(0, 1).p, C.ink, head, 0, { seam: 0 });
  for (let i = 0; i < AROUND; i++) b.tri(top, rows[UP - 1]![i]!, rows[UP - 1]![(i + 1) % AROUND]!);
}

/** The long wavy side, falling to their left, over a shaved right side. */
export function hair(b: MeshBuilder, rig: Rig): ChainSpec {
  b.line = 0.3;
  scalp(b, D, C.stubble, 0.0022, stubbleLine);
  b.line = 0.4;
  scalp(b, D, C.ink, 0.01, inkLine);
  crest(b);

  // A few broad waves from the parting to the long side, front to back. None crosses another.
  const locks: readonly (readonly [Way, Way, Way, number, number, number, number])[] = [
    // The fringe, swept down across the forehead.
    [[0.89, -0.8, 0.006], [0.84, 0.0, 0.03], [0.57, 0.72, 0.02], 0.038, 0.005, 0.6, C.ink],
    [[0.93, -0.85, 0.006], [0.92, 0.15, 0.04], [0.47, 1.02, 0.028], 0.046, 0.007, 0.8, C.inkLight],
    // The lock beside the face, over the ear and down past the jaw.
    [[0.97, -0.9, 0.012], [0.88, 0.85, 0.04], [0.1, 1.22, 0.028], 0.04, 0.011, 0.6, C.ink],
    // The long side, then round the back, short above the shaved nape.
    [[0.99, -0.5, 0.022], [0.86, 1.45, 0.044], [0.02, 1.62, 0.028], 0.048, 0.012, 0.8, C.ink],
    [[1.0, 1.0, 0.03], [0.82, 2.0, 0.045], [0.03, 2.08, 0.022], 0.052, 0.012, 1.0, C.inkLight],
    [[0.99, 2.6, 0.028], [0.76, 2.55, 0.043], [0.14, 2.52, 0.018], 0.052, 0.01, 1.2, C.ink],
    [[0.95, 3.9, 0.012], [0.74, 3.15, 0.034], [0.34, 2.96, 0.014], 0.048, 0.009, 1.4, C.ink],
  ];
  for (const [from, via, to, width, swing, phase, color] of locks) wave(b, { from, via, to, width, swing, phase, color });

  // The longest lock hangs in front of the ear below the chin and sways.
  const long: Wave = { from: [0.94, -0.1, 0.02], via: [0.68, 0.96, 0.056], to: [-0.12, 1.08, 0.022], width: 0.022, swing: 0.012, phase: 3.4, color: C.ink };
  const top = waveAt(long, 0.45);
  const mid = waveAt(long, 0.72);
  const end = waveAt(long, 1);
  const bones = addChain(rig, B.head, [b.place(top), b.place(mid)]);
  wave(b, { ...long, skin: (t) => (t < 0.45 ? [bones[0]!, B.head, 1 - smoothstep(clamp01((t - 0.3) / 0.15))]
    : [bones[0]!, bones[1]!, smoothstep(clamp01((t - 0.62) / 0.2))]) });
  b.line = 1;
  return { bones, end: b.place(end), stiffness: 0.1, damping: 0.89, gravity: 5, maxAngle: 0.8 };
}
