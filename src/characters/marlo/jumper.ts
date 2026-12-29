import type { Vector3 } from 'three';
import { lerp } from '../../core/math';
import { armRings, torsoSkin } from '../body';
import { B, sideSign } from '../bones';
import type { Side } from '../bones';
import { rigid } from '../meshBuilder';
import type { MeshBuilder, Skin } from '../meshBuilder';
import type { Rig } from '../rig';
import { ellipsoid, loft, v } from '../shapes';
import { FRONT, pouch, trunkOut, trunkPoint } from './build';
import { MARLO_COLOURS as C } from './colours';
import { cable, ribbed } from './knit';

/** The body of the jumper, its raised cables, ribbed hem and collar. */
export function jumper(b: MeshBuilder, rig: Rig): void {
  const around = 28;
  const rows = 12;
  const made = Array.from({ length: rows + 1 }, (_, j) => {
    const y = lerp(1.11, 1.512, j / rows);
    return Array.from({ length: around }, (_, i) => b.vertex(trunkPoint(y, (Math.PI * 2 * i) / around, pouch(y)), C.cream, torsoSkin(rig, y)));
  });
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < around; i++) b.quad(made[j]![i]!, made[j]![(i + 1) % around]!, made[j + 1]![(i + 1) % around]!, made[j + 1]![i]!);
  }
  const top = b.vertex(v(0, 1.517, -0.018), C.cream, rigid(B.neck));
  made[rows]!.forEach((a, i) => b.tri(top, a, made[rows]![(i + 1) % around]!));

  const skin = (p: Vector3): Skin => torsoSkin(rig, p.y);
  ribbed(b, 28, 4, (u, t, rib) => trunkPoint(lerp(1.085, 1.17, t), u * Math.PI * 2, [0.008, 0.019, 0.022, 0.019, 0.006][Math.round(t * 4)]! + rib * 0.004),
    () => C.cream, skin);

  b.line = 0.35;
  for (const s of [1, -1]) {
    const angle = FRONT + s * 0.33;
    // Both ends are hidden, under the hem and inside the collar.
    const y = (t: number): number => lerp(1.14, 1.488, t);
    cable(b, (t) => trunkPoint(y(t), angle, 0.006 + pouch(y(t))), () => v(1, 0, 0), (t) => trunkOut(y(t), angle), 0.034, 6, C.cream,
      (t) => torsoSkin(rig, y(t)), true);
    // A plain ridge each side of the cable.
    for (const off of [-0.17, 0.17]) {
      loft(b, Array.from({ length: 9 }, (_, i) => {
        const h = y(i / 8);
        return { p: trunkPoint(h, angle + off, 0.001 + pouch(h)), rx: 0.006, rz: 0.006, color: C.creamDeep, skin: torsoSkin(rig, h) };
      }), { segments: 5, capStart: true, capEnd: true, spacing: 1 });
    }
  }
  b.line = 0.7;
  // A thick ribbed roll turned over at the foot of the neck, low enough in front to show the neck under the chin.
  const collar: readonly (readonly [number, number])[] = [[1.478, 0.108], [1.497, 0.128], [1.521, 0.127], [1.539, 0.106], [1.53, 0.082]];
  ribbed(b, 20, 4, (u, t, rib) => {
    const [y, r] = collar[Math.round(t * 4)]!;
    const a = u * Math.PI * 2;
    // Smooth along its lower edge, whose shadow on the chest would otherwise break into teeth.
    const out = r + (t > 0.3 && t < 1 ? rib * 0.0022 : 0);
    return v(Math.cos(a) * out * 1.08, y - Math.max(0, -Math.sin(a)) * 0.014, -0.02 - Math.sin(a) * out);
  }, () => C.cream, () => [B.spine3, B.neck, 0.5]);
  b.line = 1;
}

/** A sleeve pushed up, gathered in three rolls over the elbow, a cable along its top. */
export function sleeve(b: MeshBuilder, rig: Rig, side: Side): void {
  const s = sideSign(side);
  const z = v(0, 0, 1);
  b.line = 1.3;
  loft(b, armRings(rig, side, [[-0.22, 0.068, C.cream], [-0.04, 0.108, C.cream], [0.2, 0.103, C.cream], [0.45, 0.09, C.cream, 0.015, 2],
    [0.7, 0.087, C.cream, 0.03, 4], [0.85, 0.085, C.cream]]), { segments: 16, side: z, capStart: true });
  loft(b, armRings(rig, side, [[0.8, 0.081, C.creamDeep], [0.85, 0.104, C.cream, 0.04, 1], [0.91, 0.084, C.creamDeep], [0.96, 0.102, C.cream, 0.05, 3],
    [1.02, 0.082, C.creamDeep], [1.08, 0.094, C.cream, 0.04, 5], [1.15, 0.071, C.creamDeep]]), { segments: 16, side: z, capStart: true, capEnd: true });
  const [shoulder, upper] = side === 'L' ? [B.shoulderL, B.upperArmL] : [B.shoulderR, B.upperArmR];
  ellipsoid(b, v(0.238 * s, 1.445, -0.022), 0.101, 0.09, 0.107, C.cream, [shoulder, upper, 0.35], 16, 10);

  const from = rig.restPos[upper]!;
  const elbow = rig.restPos[upper + 1]!;
  b.line = 0.35;
  cable(b, (t) => {
    const at = lerp(0.3, 0.8, t);
    const p = from.clone().lerp(elbow, at);
    p.y += at < 0.45 ? lerp(0.102, 0.092, (at - 0.3) / 0.15) : 0.088;
    return p;
  }, () => z, () => v(0, 1, 0), 0.028, 3, C.cream, () => rigid(upper));
  b.line = 1;
}
