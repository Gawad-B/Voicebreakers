/** The locks of their hair as they are built: the broad curls, the ringlets that hang free and the small hooks at the outline. */
import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import type { MeshBuilder, NormalShape, Skin } from '../meshBuilder';
import { C, HEAD } from './build';
import { evenly, MIDDLE, onCloud, ringsOf } from './hairShape';
import type { Ring } from './hairShape';
import { place } from './headShape';

/** Where the drawn shade lies: away from a light high up on their left. */
const DOWN = new Vector3(-0.3, -0.95, 0).normalize();

/** The light sees a lock mostly as part of the whole cloud. */
export const cloudLight = (share: number): NormalShape => (at, out) => {
  out.set(at.x, at.y - HEAD.chinY, at.z).divideScalar(HEAD.height).sub(MIDDLE);
  if (out.y < 0) out.y *= 0.4;
  out.normalize();
  return share;
};

export interface Look {
  /** From which a lock's lines are drawn, no two alike. */
  number: number;
  /** Corners on its outer side, one less than there are places across; and how thick it is, as a share of half its breadth. */
  outer: 2 | 4 | 5; thick: number;
  line: number;
  /** How far down from the root the locks above shade it. */
  shaded?: number;
  /** How far along it the shine lies. */
  shine?: number;
}

/** How much of a lock's breadth the shader is told of: less than all, and it draws no pale edges, fewer lines and one light. */
const LINES = 0.55;

/** One lock through its rings: round across, closed at both ends, its under side in one clean shade. */
export function lock(b: MeshBuilder, rings: readonly Ring[], look: Look, skinAt: (t: number) => Skin): void {
  const { outer, thick, number } = look;
  const round = outer + 1;
  const p = new Vector3();
  b.line = look.line;
  b.shaped(cloudLight(0.5), () => {
    /** `turn` goes round the outer side, 0..1; the inner one, never seen, is flat. */
    const vertex = ({ t, at, out, across, half }: Ring, turn: number): number => {
      const c = Math.cos(Math.PI * turn);
      p.copy(at).addScaledVector(across, half * c).addScaledVector(out, half * thick * Math.sin(Math.PI * turn));
      let open = 0.42 - c * across.dot(DOWN);
      if (look.shaded) open = Math.min(open, (t - look.shaded) * 4);
      return b.vertex(place(p.x, p.y, p.z), C.hair, skinAt(t), 0, { seam: t, along: number + (look.shine ?? 0), thin: c * LINES, paint: clamp01(0.45 + open * 0.8) });
    };
    const rows = rings.map((ring) => Array.from({ length: round }, (_, k) => vertex(ring, k / outer)));
    for (let i = 0; i + 1 < rows.length; i++) {
      for (let k = 0; k < round; k++) b.quad(rows[i]![k]!, rows[i]![(k + 1) % round]!, rows[i + 1]![(k + 1) % round]!, rows[i + 1]![k]!);
    }
    const last = rows.length - 1;
    const [root, tip] = [vertex(rings[0]!, 0.5), vertex(rings[last]!, 0.5)];
    for (let k = 0; k < round; k++) {
      b.tri(root, rows[0]![(k + 1) % round]!, rows[0]![k]!);
      b.tri(tip, rows[last]![k]!, rows[last]![(k + 1) % round]!);
    }
  });
  b.line = 1;
}

/** A corkscrew that hangs along `path`: a flat lock wound round nothing, `turns` times. */
export interface Ringlet { path: readonly [Vector3, Vector3, Vector3]; radius: number; turns: number; start: number; turn: 1 | -1 }

export function ringletRings({ path: [a, via, z], radius, turns, start, turn }: Ringlet): Ring[] {
  const axis = (t: number): Vector3 => a.clone().multiplyScalar((1 - t) ** 2).addScaledVector(via, 2 * t * (1 - t)).addScaledVector(z, t * t);
  const wide = (t: number): number => radius * lerp(0.75, 1, smoothstep(t * 3)) * lerp(1, 0.55, smoothstep((t - 0.5) * 2));
  const off = (t: number): Vector3 => {
    const angle = start + turn * turns * Math.PI * 2 * t;
    return new Vector3(Math.sin(angle), 0, Math.cos(angle));
  };
  const pitch = a.distanceTo(z) / turns;
  return ringsOf(evenly(Math.round(turns * 13)), (t) => axis(t).addScaledVector(off(t), wide(t)), off, (t) => pitch * 0.47 * lerp(0.3, 1, smoothstep(t * 5)) * (1 - 0.95 * smoothstep((t - 0.72) / 0.28)));
}

/** A small loose curl that stands off the outline: out of the cloud and round, flat to whoever sees it against the air. */
export interface Hook { deg: number; h: number; radius: number; turn: 1 | -1; round: number }

export function hookRings({ deg, h, radius, turn, round }: Hook): Ring[] {
  const root = onCloud(deg, h);
  const out = root.clone().sub(MIDDLE).normalize();
  // The plane it winds in holds the way out and what of up or aside lies across that.
  const flat = new Vector3(Math.sign(out.x || 1) * 0.25 * Math.abs(out.z), 0.1, Math.abs(out.x) + Math.abs(out.y) > 0.6 ? 1 : 0.2);
  flat.addScaledVector(out, -flat.dot(out)).normalize();
  const aside = new Vector3().crossVectors(flat, out).multiplyScalar(turn);
  const at = (t: number): Vector3 => {
    const a = -Math.PI * 0.75 + t * round * Math.PI * 2;
    const r = radius * (1 - 0.6 * t);
    return root.clone().addScaledVector(out, 0.04 + radius * 0.75 + Math.sin(a) * r).addScaledVector(aside, Math.cos(a) * r);
  };
  return ringsOf(evenly(8), at, () => flat.clone(), (t) => radius * 0.42 * (1 - 0.93 * t ** 1.6));
}
