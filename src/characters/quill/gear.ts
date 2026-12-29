import { Vector3 } from 'three';
import { clamp01, lerp } from '../../core/math';
import { chainSkin } from '../body';
import { B, SIDES, sideSign } from '../bones';
import { headPoint } from '../head';
import { sheet } from '../sheet';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import { ellipsoid, loft, torus, v } from '../shapes';
import type { Ring } from '../shapes';
import type { ChainSpec } from '../springs';
import { HEAD as D } from './build';
import { QUILL_COLOURS as C } from './colours';
import { hair, onHead } from './hair';

const head = rigid(B.head);

/** Two lines cut into the stubble, curving down behind the ear: the skin shows in them. */
function razorLines(b: MeshBuilder): void {
  b.line = 0;
  for (const [high, from] of [[0.68, -1.05], [0.61, -1.25]] as const) {
    const rings: Ring[] = Array.from({ length: 13 }, (_, i) => {
      const t = i / 12;
      const r = 0.0035 * Math.max(0.15, Math.sin(Math.PI * t));
      return { p: headPoint(D, high - 0.22 * t * t, from - 1.3 * t, 0.0024), rx: r, rz: r * 0.4, color: C.skin, skin: head };
    });
    loft(b, rings, { segments: 6, side: v(0, 1, 0), spacing: 1 });
  }
  b.line = 1;
}

/** A coral paper ribbon plaited along the long side, tied behind the ear, its two folded tails hanging. */
function ribbon(b: MeshBuilder, rig: Rig): ChainSpec[] {
  b.line = 0.45;
  const way = (t: number): [number, number] => [lerp(0.69, 0.39, t * t * 0.4 + t * 0.6), lerp(0.72, 2.05, t)];
  for (const [shift, color] of [[0, C.coral], [(Math.PI * 2) / 3, C.ink], [(Math.PI * 4) / 3, C.coralDeep]] as const) {
    const rings: Ring[] = Array.from({ length: 45 }, (_, i) => {
      const t = i / 44;
      const [h, a] = way(t);
      const phase = t * Math.PI * 7 + shift;
      const p = onHead(h + Math.sin(phase) * 0.028, a, 0.064 + Math.sin(2 * phase) * 0.004 - (1 - Math.sin(Math.PI * clamp01(t * 1.5 + 0.1))) * 0.032);
      const r = 0.0095 * Math.min(1, 0.35 + t * 3);
      return { p, rx: r, rz: r * 0.75, color, skin: head };
    });
    loft(b, rings, { segments: 5, side: v(1, 0, 0), capStart: true, capEnd: true, spacing: 1 });
  }
  const knot = onHead(0.4, 2.08, 0.064);
  ellipsoid(b, knot, 0.019, 0.022, 0.019, C.coral, head, 10, 7);
  torus(b, knot, v(1, 0.5, 0).normalize(), v(0, 0, 1), 0.017, 0.006, C.coralDeep, head, 14);

  const out = v(Math.sin(2.08), 0, Math.cos(2.08));
  const across = v(Math.cos(2.08), 0, -Math.sin(2.08));
  const chains: ChainSpec[] = [];
  for (const [lean, length, color, lining] of [[0.32, 0.22, C.coral, C.coralDeep], [-0.22, 0.16, C.coralDeep, C.coral]] as const) {
    const top = knot.clone().addScaledVector(across, lean * 0.03);
    const at = (t: number): Vector3 => top.clone().addScaledVector(across, lean * length * t).addScaledVector(out, 0.015 + 0.055 * Math.sin(t * 1.9));
    const mid = at(0.5).add(v(0, -length * 0.5, 0));
    const end = at(1).add(v(0, -length, 0));
    const bones = addChain(rig, B.head, [b.place(top), b.place(mid)]);
    // Folded like a paper chain: the face turns back and forth on the way down.
    sheet(b, {
      cols: 2, rows: 8, color, lining, thickness: 0.004, thin: 0.55,
      at: (s, up) => {
        const t = 1 - up;
        const fold = (Math.floor(t * 3.99) % 2 ? 1 : -1) * 0.004 * Math.min(1, t * 5);
        const width = lerp(0.022, 0.044, t);
        const notch = t > 0.99 && s === 0.5 ? 0.028 : 0;
        return at(t).add(v(0, -length * t + notch, 0)).addScaledVector(across, (0.5 - s) * width).addScaledVector(out, fold);
      },
      skin: (p) => {
        const t = clamp01((top.y - p.y) / length);
        return chainSkin(t, B.head, [[bones[0]!, 0.08], [bones[1]!, 0.5]], 0.1);
      },
    });
    chains.push({ bones, end: b.place(end), stiffness: 0.05, damping: 0.91, gravity: 2.5, maxAngle: 1.0, keep: { side: -1, slack: 0.5 } });
  }
  b.line = 1;
  return chains;
}

/** The hollow of each ear, which the shaved side shows. */
function ears(b: MeshBuilder): void {
  b.line = 0.25;
  for (const side of SIDES) {
    const e = headPoint(D, 0.37, sideSign(side) * 1.68, 0.002);
    ellipsoid(b, e.clone().add(v(sideSign(side) * 0.011, -0.002, 0.003)), 0.005, 0.02, 0.012, C.skinDeep, head, 10, 7, 0, 0.7);
  }
  // A brass ring through the bare ear.
  const low = headPoint(D, 0.37, -1.68, 0.008);
  torus(b, v(low.x, low.y - 0.037, low.z), v(0, 1, 0), v(0, 0, 1), 0.011, 0.0028, C.brass, head, 16);
  b.line = 1;
}

/** Everything worn on the head. Built inside the head's scaling. */
export function headGear(b: MeshBuilder, rig: Rig): ChainSpec[] {
  ears(b);
  razorLines(b);
  return [hair(b, rig), ...ribbon(b, rig)];
}
