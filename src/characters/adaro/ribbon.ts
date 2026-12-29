/** The coral paper ribbon: the third strand of a plait from the parting to behind her left ear, knotted there, with two folded tails. */
import { CatmullRomCurve3, Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { B } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import type { ChainSpec } from '../springs';
import { framesOf } from '../voss/hairLocks';
import { C, HEAD } from './build';
import { s, t } from './hairLocks';
import { place } from './headShape';

const BONE = rigid(B.head);
const metres = (p: Vector3): Vector3 => place(p.x, p.y, p.z);
const v = (x: number, h: number, z: number): Vector3 => new Vector3(x, h, z);

/** Over the crown between the great wave and the next lock, then down behind the ear. */
const LINE = [t(-0.245, 0.13, -0.01), t(-0.2, 0.135, 0.08), t(-0.02, 0.14, 0.12), s(58, 0.88, 0.185), s(72, 0.69, 0.215), s(90, 0.54, 0.235), s(108, 0.45, 0.225)];
const KNOT = s(112, 0.43, 0.235);

/** Three strands that cross as in any plait, two of hair and one of folded paper. */
function plait(b: MeshBuilder, number: number): void {
  const [steps, round, crossings] = [40, 6, 3.6];
  const frames = framesOf({ path: LINE, half: 1 }, steps);
  b.line = 0.55;
  for (const [k, paper] of [false, false, true].entries()) {
    const line = frames.map(({ t: on, at, out, across }) => {
      const turn = Math.PI * 2 * (crossings * on + k / 3);
      const wide = 0.034 * smoothstep(clamp01(on * 6 + 0.25));
      return at.clone().addScaledVector(across, wide * Math.sin(turn)).addScaledVector(out, 0.019 * Math.sin(turn * 2) + 0.012);
    });
    const rows = frames.map(({ t: on, out }, i) => {
      const along = line[Math.min(steps, i + 1)]!.clone().sub(line[Math.max(0, i - 1)]!).normalize();
      const up = out.clone().addScaledVector(along, -out.dot(along)).normalize();
      const across = new Vector3().crossVectors(up, along);
      const full = smoothstep(clamp01(on * 5 + 0.3));
      return Array.from({ length: round }, (_, j) => {
        const a = (Math.PI * 2 * j) / round;
        const p = line[i]!.clone().addScaledVector(across, (paper ? 0.037 : 0.033) * full * Math.cos(a)).addScaledVector(up, (paper ? 0.013 : 0.025) * full * Math.sin(a));
        // Where it dives under the others it lies in their shade.
        const low = Math.sin(Math.PI * 4 * (crossings * on + k / 3)) < -0.45 || Math.sin(a) < -0.1;
        return paper ? b.vertex(metres(p), C.coral, BONE, 0, { paint: low ? 0.25 : 1 })
          : b.vertex(metres(p), C.hair, BONE, 0, { paint: low ? 0.25 : 1, seam: on, along: number + k, thin: Math.cos(a) });
      });
    });
    closed(b, rows);
  }
  b.line = 1;
}

/** A closed skin over rings that run from the across side over the outside to the other. */
function closed(b: MeshBuilder, rows: readonly (readonly number[])[]): void {
  const n = rows[0]!.length;
  const last = rows[rows.length - 1]!;
  for (let i = 0; i + 1 < rows.length; i++) {
    for (let k = 0; k < n; k++) b.quad(rows[i]![k]!, rows[i]![(k + 1) % n]!, rows[i + 1]![(k + 1) % n]!, rows[i + 1]![k]!);
  }
  for (let k = 1; k + 1 < n; k++) {
    b.tri(rows[0]![0]!, rows[0]![k + 1]!, rows[0]![k]!);
    b.tri(last[0]!, last[k]!, last[k + 1]!);
  }
}

interface Strip { path: readonly Vector3[]; half: readonly [number, number]; look: Vector3; folds: number; slant?: number; deep?: number }

/** Across the strip, how far up, and which half it belongs to: the crease along its middle has two sets of corners. */
const SECTION = [[1, 0, 1], [0, 1, 1], [0, 1, -1], [-1, 0, -1], [0, -0.3, 0]] as const;

/** A strip of paper with a crease along its middle, folded a few times to and fro: every second piece turns one half from the light. */
function strip(b: MeshBuilder, { path, half, look, folds, slant = 0, deep = 0.014 }: Strip, skinAt: (t: number) => Skin): void {
  const line = new CatmullRomCurve3([...path], false, 'centripetal');
  const parts = 3;
  const ring = (piece: number, part: number): number[] => {
    const fold = piece + part / parts;
    const on = fold / folds;
    const at = line.getPointAt(on);
    const along = line.getTangentAt(on);
    const out = look.clone().addScaledVector(along, -look.dot(along)).normalize();
    const across = new Vector3().crossVectors(out, along);
    const wide = lerp(half[0], half[1], smoothstep(clamp01(on * 1.8)));
    const corner = (k: number): number => (k > 0 && k < folds ? (k % 2 ? deep : -deep) : 0);
    const off = lerp(corner(piece), corner(piece + 1), part / parts);
    return SECTION.map(([c, up, side]) => {
      const p = at.clone().addScaledVector(across, c * wide).addScaledVector(out, off + up * 0.24 * wide)
        // The folds lie aslant, and so does the cut at the end.
        .addScaledVector(along, c * lerp(fold > 0 ? 0.4 * wide : 0, slant, on));
      const lit = side === 0 ? 0.2 : side > 0 || piece % 2 === 1 ? 1 : 0.25;
      return b.vertex(metres(p), C.coral, skinAt(on), 0, { paint: lit });
    });
  };
  b.line = 0.65;
  // Each piece has corners of its own, so that a fold stays a sharp edge.
  const pieces = Array.from({ length: folds }, (_, i) => Array.from({ length: parts + 1 }, (_, k) => ring(i, k)));
  const n = SECTION.length;
  for (const rings of pieces) {
    for (let i = 0; i < parts; i++) {
      for (let k = 0; k < n; k++) b.quad(rings[i]![k]!, rings[i]![(k + 1) % n]!, rings[i + 1]![(k + 1) % n]!, rings[i + 1]![k]!);
    }
  }
  const [first, last] = [pieces[0]![0]!, pieces[folds - 1]![parts]!];
  for (let k = 1; k + 1 < n; k++) {
    b.tri(first[0]!, first[k + 1]!, first[k]!);
    b.tri(last[0]!, last[k]!, last[k + 1]!);
  }
  b.line = 1;
}

/** The tails, 22 and 16 cm long: the way each hangs from the knot, back and outward, clear of neck and shoulder. */
const TAILS = [
  { length: 0.22, way: [v(0, 0, 0), v(0.05, -0.04, -0.09), v(0.1, -0.2, -0.17), v(0.13, -0.4, -0.22), v(0.2, -0.58, -0.3)], slant: 0.06 },
  { length: 0.16, way: [v(0, 0, 0), v(0.09, 0.01, -0.05), v(0.17, -0.12, -0.08), v(0.2, -0.29, -0.11), v(0.29, -0.42, -0.13)], slant: -0.05 },
] as const;

export function ribbon(b: MeshBuilder, rig: Rig, number: number): ChainSpec[] {
  plait(b, number);
  const chains = TAILS.map(({ length, way, slant }): ChainSpec => {
    const own = new CatmullRomCurve3([...way], false, 'centripetal').getLength() * HEAD.height;
    const path = way.map((q) => q.clone().multiplyScalar(length / own).add(KNOT));
    const line = new CatmullRomCurve3(path, false, 'centripetal');
    const bones = addChain(rig, B.head, [metres(path[0]!), metres(line.getPointAt(0.5))]);
    const skinAt = (on: number): Skin => on < 0.12 ? [B.head, bones[0]!, smoothstep(on / 0.12)] : [bones[0]!, bones[1]!, smoothstep(clamp01((on - 0.36) / 0.28))];
    strip(b, { path, half: [0.03, 0.07], look: v(0.75, 0.25, -0.6), folds: length > 0.2 ? 4 : 3, slant }, skinAt);
    return { bones, end: metres(path[path.length - 1]!), stiffness: 0.16, damping: 0.86, gravity: 2, maxAngle: 0.6, keep: { side: -1, slack: 0.05 } };
  });
  // The knot: one turn of the paper over the other.
  const turn = (path: readonly Vector3[], half: number): void =>
    strip(b, { path: path.map((q) => q.clone().add(KNOT)), half: [half, half], look: v(0.92, 0.05, -0.35), folds: 2, deep: 0.004 }, () => BONE);
  turn([v(-0.03, 0.05, 0.07), v(0.02, 0.025, 0.035), v(0.035, 0, 0), v(0.02, -0.025, -0.045), v(-0.03, -0.05, -0.08)], 0.05);
  turn([v(-0.04, -0.075, 0.03), v(0.035, -0.04, 0.012), v(0.055, 0, 0), v(0.035, 0.04, -0.012), v(-0.04, 0.075, -0.03)], 0.036);
  return chains;
}
