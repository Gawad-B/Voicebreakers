import { Vector3 } from 'three';
import { clamp01, lerp, smoothstep } from '../../core/math';
import { torsoSkin } from '../body';
import { B } from '../bones';
import type { MeshBuilder, Skin } from '../meshBuilder';
import type { Rig } from '../rig';
import { ribbon, sheet } from '../sheet';
import { v } from '../shapes';
import { BACK, FRONT } from './build';
import { SABLE_COLOURS as C } from './colours';

/** Half the opening in front, radians. */
const OPEN = 0.34;

/** A point of the cape's outer face: round from the front edge on their left, and from the hem (0) to the neck (1). */
function capePoint(angle: number, t: number): Vector3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const side = c * c;
  const deep = s < 0 ? 0.14 : 0.15;
  // Stiff: it stands out over the shoulders and ends in a clean edge, a little lower behind.
  const hem = v(Math.sign(c) * Math.abs(c) ** 0.85 * 0.305, lerp(s > 0 ? 1.155 : 1.2, 1.285, side ** 2), -Math.sign(s) * Math.abs(s) ** 0.85 * deep);
  const shoulder = v(hem.x * 0.86, lerp(1.382, 1.49, side), hem.z * 1.02);
  const neck = v(c * 0.064, 1.424, -0.012 - s * 0.06);
  const d = 1 - t;
  return hem.multiplyScalar(d * d).addScaledVector(shoulder, 2 * t * d).addScaledVector(neck, t * t);
}

const angleAt = (s: number): number => lerp(FRONT + OPEN, FRONT + Math.PI * 2 - OPEN, s);

/** The stiff shoulder cape, with a darker band at its edge and the standing coat collar above it. */
export function cape(b: MeshBuilder, rig: Rig): void {
  const skin = (p: Vector3): Skin => {
    const share = smoothstep(clamp01((Math.abs(p.x) - 0.13) / 0.14));
    if (share <= 0) return torsoSkin(rig, Math.min(p.y, 1.36));
    // Over the shoulder it goes with the arm. In front and behind it is stiff: a hanging arm drew it into the armpit.
    const over = lerp(0.56, 0.1, smoothstep(clamp01(Math.abs(p.z) / 0.14)));
    return [B.spine3, p.x > 0 ? B.upperArmL : B.upperArmR, share * over];
  };
  b.line = 1.35;
  sheet(b, {
    cols: 40, rows: 8, color: C.slateCape, lining: C.slateDark, thickness: 0.009, stitched: true, skin,
    at: (s, t) => capePoint(angleAt(s), t),
  });
  const out = (p: Vector3): Vector3 => p.clone().sub(v(0, p.y - 0.06, -0.01)).normalize();
  const edge = (t: number): Vector3 => capePoint(angleAt(t), 0.13).addScaledVector(out(capePoint(angleAt(t), 0.13)), 0.0045);
  ribbon(b, edge, (t) => out(edge(t)), () => 0.018, 36, { cols: 1, skin, color: C.slatePale, lining: C.slatePale, thickness: 0.004 });
  // The yoke seam down the middle of the back.
  const spine = (t: number): Vector3 => capePoint(BACK, lerp(0.02, 0.9, t)).addScaledVector(out(capePoint(BACK, lerp(0.02, 0.9, t))), 0.005);
  ribbon(b, spine, (t) => out(spine(t)), () => 0.006, 10, { cols: 1, skin, color: C.slateDeep, lining: C.slateDeep, thickness: 0.003 });
  const neck = torsoSkin(rig, 1.4);
  sheet(b, {
    cols: 22, rows: 3, color: C.slate, lining: C.slateDark, thickness: 0.006, stitched: true, skin: () => neck,
    at: (s, t) => {
      const a = lerp(FRONT + 0.75, FRONT + Math.PI * 2 - 0.75, s);
      // Higher behind than in front, turned out a touch at the top.
      const high = lerp(0.03, 0.052, clamp01(Math.sin(a) * 0.6 + 0.6));
      const r = 0.066 - 0.012 * t + 0.007 * t * t;
      return v(Math.cos(a) * r, 1.41 + high * t, -0.013 - Math.sin(a) * (r - 0.002));
    },
  });
  b.line = 1;
}
