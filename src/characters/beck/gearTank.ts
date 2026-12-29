/** What he carries on his back: the flat brass oil tank, held by belt and rib strap, and the iron plate the lamp's arm turns on. */
import { Vector2, Vector3 } from 'three';
import { B } from '../bones';
import { fine } from '../marrow/figureFittings';
import { ROOT } from '../marlo/lamp';
import { rigid } from '../meshBuilder';
import type { MeshBuilder } from '../meshBuilder';
import type { Seat } from '../voss/clockwork';
import { normalOf, plate, spot } from '../voss/clockworkKit';
import { shade, sheet } from '../voss/figureCloth';
import { C } from './build';
import { squared } from './figureForm';
import { angleAt } from './figureJumper';
import { wool } from './gearStraps';
import { rivet, spun } from './lampKit';

/** The tank goes with the loins, over which it lies; the plate with the chest, as the lamp does. */
const BONE = rigid(B.spine2);
const CHEST_BONE = rigid(B.spine3);
const X = 0.008;
const [LOW, HIGH] = [1.052, 1.232];
const WIDE = 0.106;
const DEEP = 0.0275;
/** Metres between the wool and the tank: room for the straps, which run behind it over the crossed braces. */
const ROOM = 0.0205;

/** The middle of the tank from front to back: as near as the back lets it come anywhere behind it. */
const MIDDLE = ((): number => {
  let z = 0;
  for (const h of [1.075, 1.1, 1.13, 1.17, 1.21]) for (const x of [0.02, 0.05, 0.08, 0.1]) z = Math.min(z, wool(h, angleAt(h, x, true), ROOM).z);
  return z - DEEP;
})();

const COLS = 26;
/** A place on the tank's side by its height, the column round it, how much of its breadth it has there and metres off it. */
function onTank(y: number, a: number, size = 1, off = 0): Vector3 {
  const inset = (1 - size) * DEEP;
  return new Vector3(X + squared(Math.sin(a), 4.5) * (WIDE - inset + off), y, MIDDLE - squared(Math.cos(a), 2.6) * (DEEP - inset + off));
}
const angle = (i: number): number => (i * Math.PI * 2) / COLS;

function body(b: MeshBuilder): void {
  const rows = [[LOW + 0.004, 0], [LOW, 0.55], [LOW + 0.003, 0.82], [LOW + 0.011, 1], [LOW + 0.06, 1], [HIGH - 0.06, 1], [HIGH - 0.011, 1], [HIGH - 0.003, 0.82], [HIGH, 0.55], [HIGH, 0]] as const;
  sheet(b, {
    nu: COLS, nv: rows.length - 1, closed: true, flip: true, color: C.brass,
    at: (i, j) => {
      const [y, size] = rows[j]!;
      return { p: size === 0 ? new Vector3(X + squared(Math.sin(angle(i)), 4.5) * 0.05, y, MIDDLE) : onTank(y, angle(i), size), paint: j < 3 ? 0.3 : shade((y - LOW - 0.012) * 0.8), skin: BONE };
    },
  });
  // Two bands hold it, each with its rivets behind.
  for (const y of [LOW + 0.036, HIGH - 0.036]) {
    const profile = [[-0.0085, -0.001], [-0.0078, 0.0034], [0.0078, 0.0034], [0.0085, -0.001]] as const;
    sheet(b, { nu: COLS, nv: 3, closed: true, flip: true, color: C.brassDeep, at: (i, j) => ({ p: onTank(y + profile[j]![0], angle(i), 1, profile[j]![1]), skin: BONE }) });
    for (const x of [-0.078, 0.078]) rivet(b, { at: new Vector3(X + x, y, MIDDLE - DEEP - 0.002), u: new Vector3(-1, 0, 0), w: new Vector3(0, 1, 0), skin: BONE }, 0.0062, C.brassPale);
  }
}

/** A drop of oil, cut from pale brass, on the broad side. */
function badge(b: MeshBuilder): void {
  const seat: Seat = { at: new Vector3(X, 1.137, MIDDLE - DEEP), u: new Vector3(-1, 0, 0), w: new Vector3(0, 1, 0), skin: BONE };
  const drop = (r: number): Vector2[] => [
    ...Array.from({ length: 11 }, (_, k) => {
      const a = Math.PI * 0.86 + (k / 10) * Math.PI * 1.28;
      return new Vector2(Math.cos(a) * r, Math.sin(a) * r);
    }),
    new Vector2(r * 0.42, r * 1.05), new Vector2(0, r * 1.95), new Vector2(-r * 0.42, r * 1.05),
  ];
  plate(b, seat, [drop(0.021)], { h0: -0.002, h1: 0.0028, bevel: 0.0014, color: C.brassPale, skin: BONE });
}

const UPWARD = (x: number, y: number): Seat => ({ at: new Vector3(x, y, MIDDLE), u: new Vector3(0, 0, 1), w: new Vector3(1, 0, 0), skin: BONE });
/** Where the hose is screwed on. */
export const OUTLET = new Vector3(X + 0.072, HIGH + 0.024, MIDDLE);

/** On its top the filler cap with a ribbed rim, and the nut of the hose. */
function fittings(b: MeshBuilder): void {
  spun(b, UPWARD(X - 0.066, HIGH), 14, [
    { color: C.brassDeep, rings: [[0.023, -0.002], [0.022, 0.006]] }, { color: C.brass, rings: [[0.0195, 0.006], [0.0205, 0.008], [0.0205, 0.0155], [0.018, 0.018]] },
    { color: C.brassPale, rings: [[0.018, 0.018], [0.009, 0.0205], [0, 0.021]] },
  ]);
  spun(b, UPWARD(OUTLET.x, HIGH), 6, [{ color: C.iron, rings: [[0.022, -0.002], [0.022, 0.009], [0.018, 0.0115]] }]);
  spun(b, UPWARD(OUTLET.x, HIGH), 10, [{ color: C.brass, rings: [[0.0155, 0.01], [0.0165, 0.013], [0.0165, 0.027], [0.013, 0.031], [0.01, 0.031]] }]);
}

/** Bolted to the straps between his shoulder blades. */
function mount(b: MeshBuilder): void {
  // It stands upright, so that its four corners lie on his back alike.
  const seat: Seat = { at: ROOT.clone().setZ(wool(ROOT.y, -angleAt(ROOT.y, 0.05, true), ROOM).z), u: new Vector3(-1, 0, 0), w: new Vector3(0, 1, 0), skin: CHEST_BONE };
  const [w, h, cut] = [0.05, 0.041, 0.013];
  const shape = [[-w, -h + cut], [-w + cut, -h], [w - cut, -h], [w, -h + cut], [w, h - cut], [w - cut, h], [-w + cut, h], [-w, h - cut]].map(([x, y]) => new Vector2(x, y));
  plate(b, seat, [shape], { h0: -0.012, h1: 0.004, bevel: 0.0018, color: C.iron, edge: C.iron, skin: CHEST_BONE });
  for (const x of [-1, 1]) for (const y of [-1, 1]) rivet(b, { ...seat, at: spot(seat, normalOf(seat), x * 0.036, y * 0.0275, 0.004) }, 0.0062, C.brass);
}

export function tank(b: MeshBuilder): void {
  fine(b, 0.8, () => {
    body(b);
    mount(b);
  });
  fine(b, 0.6, () => {
    badge(b);
    fittings(b);
  });
}
