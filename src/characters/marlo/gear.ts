import type { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { B } from '../bones';
import { headPoint, headShape } from '../head';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import { clump, ellipsoid, v } from '../shapes';
import type { ChainSpec } from '../springs';
import { HEAD as D } from './build';
import { MARLO_COLOURS as C } from './colours';
import { ribbed } from './knit';

const head = rigid(B.head);

/** A place off the skull, its lift eased upward near the crown where `headPoint` would raise it all at once. */
function onHead(h: number, a: number, grow: number): Vector3 {
  const p = headPoint(D, h, a, grow);
  p.y += grow * (smoothstep(clamp01((h - 0.72) / 0.28)) - (h > 0.9 ? 1 : 0));
  return p;
}

/** Where the cap ends: at the brows in front, over the tops of the ears, low behind. */
const brim = (a: number): number => 0.578 - 0.19 * smoothstep(clamp01((Math.abs(a) - 0.95) / 1.9));
const wrap = (u: number): number => Math.atan2(Math.sin(u * Math.PI * 2), Math.cos(u * Math.PI * 2));

/** The knitted cap: a thick turned-up ribbed edge, a full crown that sags a little to the back, a knot on top. */
function cap(b: MeshBuilder, rig: Rig): ChainSpec {
  b.line = 0.7;
  // [height above the edge, lift] of the turned-up band.
  const band: readonly (readonly [number, number])[] = [[0.02, 0.006], [0, 0.017], [0.012, 0.025], [0.07, 0.028], [0.125, 0.026], [0.14, 0.018], [0.135, 0.01]];
  ribbed(b, 22, band.length - 1, (u, t, rib) => {
    const a = wrap(u);
    const [h, grow] = band[Math.round(t * (band.length - 1))]!;
    return onHead(brim(a) + h, a, grow + (grow > 0.012 ? rib * 0.0006 : 0));
  }, () => C.navy, () => head);
  ribbed(b, 22, 7, (u, t, rib) => {
    const a = wrap(u);
    const h = lerp(brim(a) + 0.11, 1, t * 0.985);
    const sag = Math.sin(Math.PI * Math.min(1, t * 1.1)) * (0.004 + 0.012 * Math.max(0, -Math.cos(a)));
    return onHead(h, a, 0.015 + sag + 0.012 * t + rib * 0.0004 * (1 - t));
  }, () => C.navyDeep, () => head);
  const top = onHead(1, 0, 0.028);
  top.z = -0.012;
  ellipsoid(b, top, 0.03, 0.008, 0.03, C.navyDeep, head, 16, 6);
  b.line = 0.6;
  const root = top.clone().add(v(0, 0.004, 0));
  const centre = root.clone().add(v(0, 0.027, -0.004));
  const [bone] = addChain(rig, B.head, [b.place(root)]);
  const knot = rigid(bone!);
  ellipsoid(b, centre, 0.036, 0.031, 0.036, C.navy, knot, 16, 10);
  b.line = 1;
  return { bones: [bone!], end: b.place(centre.clone().add(v(0, 0.035, 0))), stiffness: 0.09, damping: 0.89, gravity: 2.5, maxAngle: 0.55 };
}

/** [height, angle from the front, lift off the skull] */
type Way = readonly [number, number, number];
const STEPS = 10;
const ROUND = 8;

/**
 * One thick tuft lying along the skull: a lens in section with its flat side to the head, full a third of the way
 * along and ending in a point.
 */
function tuft(b: MeshBuilder, s: number, from: Way, via: Way, to: Way, width: number, color: number): void {
  const at = (t: number): Vector3 => {
    const q = (k: 0 | 1 | 2): number => (1 - t) ** 2 * from[k] + 2 * t * (1 - t) * via[k] + t * t * to[k];
    return headPoint(D, q(0), s * q(1), q(2));
  };
  const centre = v(0, D.chinY + 0.5 * D.height, -0.005);
  const rows = Array.from({ length: STEPS + 1 }, (_, j) => {
    const t = j / STEPS;
    const p = at(t);
    const along = at(Math.min(1, t + 0.04)).sub(at(Math.max(0, t - 0.04))).normalize();
    const side = p.clone().sub(centre).cross(along).normalize();
    const out = along.clone().cross(side).normalize();
    const full = Math.max(0.04, Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.78)) ** 0.8);
    return Array.from({ length: ROUND }, (_, i) => {
      const a = (i / ROUND) * Math.PI * 2;
      const q = p.clone().addScaledVector(side, Math.cos(a) * width * full).addScaledVector(out, Math.sin(a) * width * 0.26 * full);
      return b.vertex(q, color, head, 0, { seam: 0.3 * (1 - t) });
    });
  });
  for (let j = 0; j < STEPS; j++) {
    for (let i = 0; i < ROUND; i++) b.quad(rows[j]![i]!, rows[j]![(i + 1) % ROUND]!, rows[j + 1]![(i + 1) % ROUND]!, rows[j + 1]![i]!);
  }
  const end = b.vertex(at(1), color, head);
  const root = b.vertex(at(0), color, head);
  for (let i = 0; i < ROUND; i++) {
    b.tri(end, rows[STEPS]![i]!, rows[STEPS]![(i + 1) % ROUND]!);
    b.tri(root, rows[0]![(i + 1) % ROUND]!, rows[0]![i]!);
  }
}

/** A full sideburn: a mass in front of the ear and three broad tufts over it, brushed forward off the cheek. */
function sideburn(b: MeshBuilder, s: number): void {
  tuft(b, s, [0.66, 1.42, 0.002], [0.36, 1.4, 0.012], [0.09, 1.12, 0.006], 0.032, C.rust);
  tuft(b, s, [0.66, 1.38, 0.004], [0.48, 1.36, 0.018], [0.4, 0.94, 0.01], 0.03, C.rust);
  tuft(b, s, [0.52, 1.48, 0.004], [0.31, 1.38, 0.02], [0.23, 0.9, 0.011], 0.032, C.rust);
  tuft(b, s, [0.38, 1.48, 0.004], [0.17, 1.42, 0.018], [0.09, 1.0, 0.009], 0.028, C.rust);
}

/** The hair that shows under the cap: a close mass from ear to ear and soft points at the nape. */
function nape(b: MeshBuilder): void {
  const around = 24;
  const rows = 6;
  const made = Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: around + 1 }, (_, i) => {
    const a = lerp(1.84, Math.PI * 2 - 1.84, i / around);
    const t = j / rows;
    const low = 0.15 + 0.14 * clamp01((Math.abs(Math.PI - a) - 0.7) / 0.6);
    const lift = 0.003 + 0.014 * Math.sin(Math.PI * (0.1 + t * 0.6)) * Math.sin(Math.PI * clamp01(0.05 + (i / around) * 0.9)) ** 0.4;
    return b.vertex(headPoint(D, lerp(low, 0.62, t), a, lift + 0.0035 * Math.sin(a * 13) * (1 - t)), C.rust, head, 0, { seam: 1 - t });
  }));
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < around; i++) b.quad(made[j]![i]!, made[j]![i + 1]!, made[j + 1]![i + 1]!, made[j + 1]![i]!);
  }
  for (let i = 0; i < 7; i++) {
    const a = lerp(2.25, Math.PI * 2 - 2.25, i / 6);
    const to = headPoint(D, 0.085 + (i % 2) * 0.03, a + (i - 3) * 0.02, 0.008);
    clump(b, headPoint(D, 0.37, a, 0.008), headPoint(D, 0.23, a, 0.028), to, 0.022, 0.009, i % 2 ? C.rustDeep : C.rust, () => head,
      v(Math.cos(a), 0, -Math.sin(a)), 8, 8);
  }
}

/** Everything worn on the head. Built inside the head's scaling. */
export function headGear(b: MeshBuilder, rig: Rig): ChainSpec[] {
  b.line = 0.3;
  // Each tuft keeps some shape of its own; most of its light is the skull's, so the shine stays in one soft band.
  b.shaped((at, out) => headShape(D, at, out) * 0.65, () => {
    for (const s of [1, -1]) sideburn(b, s);
  });
  b.shaped((at, out) => headShape(D, at, out) * 0.85, () => nape(b));
  b.line = 1;
  return [cap(b, rig)];
}
