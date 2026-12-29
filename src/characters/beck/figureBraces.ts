/** His braces: up the front, over the shoulders, crossed behind, buttoned to the band with brass, and one tail that hangs loose. */
import { Vector3 } from 'three';
import { lerp, smoothstep } from '../../core/math';
import { B } from '../bones';
import { band, fine } from '../marrow/figureFittings';
import type { MeshBuilder, Skin } from '../meshBuilder';
import { addChain } from '../rig';
import type { Rig } from '../rig';
import type { ChainSpec } from '../springs';
import type { Seat } from '../voss/clockwork';
import { lathe } from '../voss/clockworkKit';
import { seatOn, sheet } from '../voss/figureCloth';
import type { Surface } from '../voss/figureCloth';
import { curves } from '../voss/figureForm';
import { C } from './build';
import { trunk, trunkSkin } from './figureForm';
import { angleAt, heightAt, jumperSkin, onJumper } from './figureJumper';
import { BAND, waistband } from './figureTrousers';

const HALF = 0.0185;
/** How far from the middle they run in front, on the shoulder and at the band behind. */
const FRONT = 0.126;
const BEHIND = 0.082;

/** How far the hem and the band below it stand off the body. */
const LOW = curves([[0.955, 0.0125], [0.985, 0.0135], [0.997, 0.0195], [1.045, 0.0195]]);

/** The jumper, and below its pouch the hem and the band: a strap follows them all. */
const under: Surface = (h, a, off = 0) => {
  const wool = smoothstep((h - 1.02) / 0.03);
  if (wool === 1) return onJumper(h, a, off).p;
  return trunk(h, a, LOW(h, 1) + off).lerp(onJumper(Math.max(1.048, h), a, off).p.setY(h), wool);
};
const skinAt = (h: number, a: number): Skin => (h >= 1.05 ? jumperSkin(h, a) : trunkSkin(h));

/** A domed button with a rim. */
function button(b: MeshBuilder, s: Seat, r: number): void {
  fine(b, 0.5, () => lathe(b, s, [[r, -r * 0.4], [r, r * 0.16, C.brassDeep], [r * 0.82, r * 0.36, C.brassPale], [r * 0.6, r * 0.26], [0, r * 0.42]], 12, C.brass, s.skin));
}

/** The angle of a place `x` from the middle; below the hem the band is asked, whose angles are nearly the jumper's. */
const angle = (h: number, x: number, behind: boolean): number => angleAt(Math.max(1.05, h), x, behind);

function strap(b: MeshBuilder, s: number): void {
  const front = [BAND - 0.012, 0.99, 1.01, 1.03, 1.05, 1.068, 1.09, 1.13, 1.18, 1.23, 1.28, 1.33, 1.375, 1.415, 1.45, 1.48, 1.505].map((h) =>
    [h, angle(h, s * lerp(FRONT - 0.012, FRONT, smoothstep((h - 1) / 0.3)), false)] as const);
  // Over the shoulder close to the neck, and down behind across the middle to the other side.
  const back = [1.505, 1.47, 1.43, 1.39, 1.35, 1.31, 1.27, 1.23, 1.19, 1.15, 1.115, 1.09, 1.068, 1.05, 1.03, 1.01, 0.99, BAND - 0.012].map((h) => {
    const x = s * lerp(-BEHIND, FRONT - 0.006, smoothstep((h - 1.0) / 0.52) * 0.35 + 0.65 * ((h - BAND) / (1.505 - BAND)));
    return [h, Math.abs(x) < 0.004 ? s * Math.PI * 0.9999 : angle(h, x, true)] as const;
  });
  const [a0, a1] = [front[front.length - 1]![1], back[0]![1]];
  const over = [0.15, 0.3, 0.45, 0.6, 0.75, 0.9].map((t) => {
    const a = lerp(a0, a1, t);
    return [heightAt(a, lerp(FRONT, FRONT - 0.006, t)), a] as const;
  });
  // The one from his left lies on top where they cross; both are flat there, for the lamp's foot.
  const lift = (h: number): number => 0.0065 + (s > 0 ? 0.0055 * smoothstep(1 - Math.abs(h - 1.2) / 0.075) : 0);
  const color = C.oilskinDeep;
  const skin = skinAt;
  band(b, under, { path: [...front, ...over], half: HALF, off: () => 0.0065, thick: 0.006, color, skin });
  // On its way past the middle the angle jumps from one side to the other: there the strap is built unbroken.
  const whole = back.map(([h, a]) => [h, s > 0 && a < 0 ? a + Math.PI * 2 : s < 0 && a > 0 ? a - Math.PI * 2 : a] as const);
  const wrap = (a: number): number => (a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a);
  const rows = [over[over.length - 1]!, ...whole];
  band(b, (h, a, off = 0) => under(h, wrap(a), off), {
    path: rows, half: HALF, color, thick: 0.006, skin: (h, a) => skin(h, wrap(a)), off: (t) => lift(rows[Math.round(t * (rows.length - 1))]![0]),
  });
  // The slide in front, and the buttons.
  const slide = seatOn(under, 1.155, angle(1.155, s * FRONT, false), 0.0066, trunkSkin(1.155));
  fine(b, 0.6, () => {
    const out = slide.u.clone().cross(slide.w);
    // A brass frame the strap runs through: four corners, each outside, on top and inside.
    const profile = [[1, 0], [1, 0.0045], [0, 0.0045], [0, 0]] as const;
    sheet(b, {
      nu: 4, nv: profile.length - 1, closed: true, color: C.brass,
      at: (i, j) => {
        const [x, y] = [[-1, -1], [1, -1], [1, 1], [-1, 1]][i] as [number, number];
        const [wide, up] = profile[j]!;
        const [w, t] = [HALF + 0.0015 + wide * 0.0055, 0.0095 + wide * 0.0055];
        return { p: slide.at.clone().addScaledVector(slide.u, x * w).addScaledVector(slide.w, y * t).addScaledVector(out, up), skin: slide.skin };
      },
    });
  });
  for (const [x, behind] of [[s * (FRONT - 0.012), false], [-s * BEHIND, true]] as const) {
    button(b, seatOn(under, BAND + 0.004, angle(BAND, x, behind), 0.0072, trunkSkin(BAND)), 0.0125);
  }
}

/** The end of the left one, too long by a hand and never cut: it hangs over his left hip from the button behind. */
function tail(b: MeshBuilder, rig: Rig): ChainSpec {
  const a = 2.05;
  const root = waistband(0.95, a, 0.004);
  const out = waistband(0.95, a, 0.05).sub(root).normalize();
  const across = new Vector3(0, 1, 0).cross(out).normalize();
  const length = 0.235;
  const at = (t: number): Vector3 => root.clone().addScaledVector(out, 0.004 + 0.03 * smoothstep(t * 1.6) + 0.01 * Math.sin(t * 5) * t).addScaledVector(across, 0.018 * Math.sin(t * 3.4) * t).setY(root.y + 0.012 - length * t);
  const [first, second] = addChain(rig, B.hips, [at(0.05), at(0.52)]) as [number, number];
  const rows = 12;
  sheet(b, {
    nu: 2, nv: rows, loose: true, flip: true, color: C.oilskinDeep,
    at: (i, j) => {
      const t = j / rows;
      const skin: Skin = t < 0.35 ? [B.hips, first, smoothstep(t / 0.12)] : [first, second, smoothstep((t - 0.4) / 0.24)];
      const turn = 0.5 * Math.sin(t * 2.6);
      const way = across.clone().multiplyScalar(Math.cos(turn)).addScaledVector(out, Math.sin(turn));
      // Its end is cut to a point.
      const p = at(t).addScaledVector(way, (i - 1) * HALF);
      if (j === rows && i !== 1) p.y += 0.014;
      return { p, skin, paint: 1 };
    },
    back: { thickness: 0.004, color: C.oilskinDeep, paint: () => 0.2 },
  });
  button(b, seatOn(waistband, 0.963, a, 0.0068, trunkSkin(0.963)), 0.0115);
  return { bones: [first, second], end: at(1), stiffness: 0.07, damping: 0.86, gravity: 13, maxAngle: 0.8, keep: { side: -1, slack: 0.06 } };
}

export function braces(b: MeshBuilder, rig: Rig): ChainSpec[] {
  for (const s of [1, -1]) strap(b, s);
  return [tail(b, rig)];
}
