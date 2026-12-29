/** The lower half of Ibo's apron: how its canvas lies on the lap, which bones carry it, and the sheet itself. */
import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { torsoSkin } from '../body';
import { B, sideSign } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import { v } from '../shapes';
import type { ChainSpec } from '../springs';
import { trunkPoint } from './build';
import { IBO_COLOURS as C } from './colours';

const FRONT = -Math.PI / 2;

/** The skirt is held at the belly, lies on the thighs as far as just past the knees and hangs free from there. */
const BELLY = 0.96;
const LAP = 0.63;
const HANG = 0.43;
const HEM = 0.3;
/** How close it comes to the thighs, as a share of how far the belly holds it off. */
const NEAR = 0.65;
/** How deep its two soft folds are at the hem. */
const FOLD = 0.005;
/** How much lower the hem hangs in the middle, where no thigh carries it. */
const SAG = 0.07;
/**
 * No row between belly and lap: two bones a point cannot say hips and both thighs, but the straight canvas between can.
 * With a row there the sides went up with the thighs, the middle stayed behind, and the canvas tore inside out.
 */
const ROWS: readonly number[] = [HEM, 0.335, 0.38, HANG, 0.47, 0.51, 0.55, 0.59, LAP, BELLY, 0.99, 1.02, 1.05, 1.08, 1.11, 1.14, 1.17];
const COLUMNS = 20;
/** The deep pocket's rows, those of the skirt it is sewn on. */
export const POCKET: readonly number[] = [0.59, LAP, BELLY];

/** How wide the canvas passes from one thigh to the other, metres: at the lap and at the hem. */
const PASS = 0.42;
const PASS_HEM = 0.56;

/** Which thigh the canvas goes with: across the whole lap from one to the other, so that it stays stretched between them. */
const across = (p: Vector3): number => smoothstep(clamp01(0.5 + p.x / lerp(PASS, PASS_HEM, clamp01((HANG - p.y) / (HANG - HEM)))));

export function apronSkin(rig: Rig, p: Vector3): Skin {
  return p.y > (LAP + BELLY) / 2 ? torsoSkin(rig, Math.max(BELLY, p.y)) : [B.thighR, B.thighL, across(p)];
}

/** The skirt's surface: on the belly above, then in to the thighs it lies on, and a little flared to the hem. */
export function skirtPoint(y: number, s: number, lift: number): Vector3 {
  const half = y > 1.05 ? 1.28 : lerp(1.15, 1.28, smoothstep(clamp01((y - 0.4) / 0.65)));
  const a = FRONT + lerp(-half, half, s);
  if (y >= 1.05) return trunkPoint(y, a, 0.02 + lift);
  const top = trunkPoint(1.05, a, 0.02 + lift);
  const down = smoothstep(clamp01((1.05 - y) / 0.65));
  const free = clamp01((HANG - y) / (HANG - HEM));
  const near = lerp(1, NEAR, smoothstep(clamp01((1.02 - y) / 0.28))) + 0.08 * free;
  // Two soft folds that open toward the hem.
  const fold = Math.sin(s * Math.PI * 5) * FOLD * down;
  return v(top.x * lerp(1, 0.94, down) * (1 + fold), y - SAG * free * (1 - (2 * s - 1) ** 2), 0.02 + (top.z - 0.02) * near + fold);
}

/**
 * The hem in two flaps that swing from the thighs. Canvas that only followed bones stood out as a stiff spike through
 * the floor when he crouched.
 */
function flaps(rig: Rig): { chains: ChainSpec[]; skin(p: Vector3): Skin } {
  const flap = (side: 'L' | 'R'): { bone: number; chain: ChainSpec } => {
    const top = v(0.17 * sideSign(side), HANG, 0.19);
    const bones = addChain(rig, side === 'L' ? B.thighL : B.thighR, [top]);
    // Longer than the canvas, so the far end meets the floor and swings the flap aside while the hem is still clear of it;
    // leaning forward, so it lies that way.
    const end = top.clone().add(v(0, -0.24, 0.04));
    // A raised thigh tips its own front upward: the slack lets the flap hang down over the knee, but never back into the shin.
    return { bone: bones[0]!, chain: { bones, end, stiffness: 0.012, damping: 0.75, gravity: 40, maxAngle: 1.9, keep: { side: 1, slack: 0.3 } } };
  };
  const left = flap('L');
  const right = flap('R');
  return {
    chains: [left.chain, right.chain],
    skin: (p) => (p.y >= HANG - 1e-6 ? apronSkin(rig, p) : [right.bone, left.bone, across(p)]),
  };
}

const THICK = 0.02;
/** The outline's share on the canvas, and on its lining away from the edges. */
const LINE = 1.2;
const LINING_LINE = 0.2;

/**
 * Canvas, lining and the edge between. In a long stride the canvas stands almost edgewise between the thighs, and a
 * full line round the lining came through it as a black patch; so only the lining's edge has one.
 */
export function skirt(b: MeshBuilder, rig: Rig): ChainSpec[] {
  const { chains, skin } = flaps(rig);
  const last = ROWS.length - 1;
  const front = ROWS.map((y) => Array.from({ length: COLUMNS + 1 }, (_, i) => skirtPoint(y, i / COLUMNS, 0)));
  const skins = ROWS.map((y, j) => front[j]!.map((p) => skin(v(p.x, y, p.z))));
  const width = front[last]![0]!.distanceTo(front[last]![COLUMNS]!);
  const [side, up] = [new Vector3(), new Vector3()];
  const canvas = front.map((row, j) => row.map((p, i) => {
    const toSide = Math.min(i, COLUMNS - i) / COLUMNS * width;
    const toEnd = Math.min(ROWS[j]! - HEM, ROWS[last]! - ROWS[j]!);
    const along = toEnd < toSide ? (i / COLUMNS) * width : ROWS[j]!;
    return b.vertex(p, j < 2 ? C.mossDeep : C.moss, skins[j]![i]!, 0, { seam: Math.min(toSide, toEnd), along });
  }));
  const lining = front.map((row, j) => row.map((p, i) => {
    side.copy(row[Math.min(COLUMNS, i + 1)]!).sub(row[Math.max(0, i - 1)]!);
    up.copy(front[Math.min(last, j + 1)]![i]!).sub(front[Math.max(0, j - 1)]![i]!);
    b.line = i === 0 || i === COLUMNS || j === 0 || j === last ? LINE : LINING_LINE;
    return b.vertex(p.clone().addScaledVector(side.cross(up).normalize(), -THICK), C.mossDeep, skins[j]![i]!);
  }));
  for (let j = 0; j < last; j++) {
    for (let i = 0; i < COLUMNS; i++) {
      b.quad(canvas[j]![i]!, canvas[j]![i + 1]!, canvas[j + 1]![i + 1]!, canvas[j + 1]![i]!);
      b.quad(lining[j]![i]!, lining[j + 1]![i]!, lining[j + 1]![i + 1]!, lining[j]![i + 1]!);
    }
    b.quad(canvas[j]![0]!, canvas[j + 1]![0]!, lining[j + 1]![0]!, lining[j]![0]!);
    b.quad(canvas[j]![COLUMNS]!, lining[j]![COLUMNS]!, lining[j + 1]![COLUMNS]!, canvas[j + 1]![COLUMNS]!);
  }
  for (let i = 0; i < COLUMNS; i++) {
    b.quad(canvas[0]![i]!, lining[0]![i]!, lining[0]![i + 1]!, canvas[0]![i + 1]!);
    b.quad(canvas[last]![i]!, canvas[last]![i + 1]!, lining[last]![i + 1]!, lining[last]![i]!);
  }
  b.line = 1;
  return chains;
}
