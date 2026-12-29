import type { SignId } from '../core/contracts';

const polar = (r: number, degrees: number): string => {
  const a = (degrees * Math.PI) / 180;
  return `${(50 + Math.sin(a) * r).toFixed(2)},${(50 - Math.cos(a) * r).toFixed(2)}`;
};

export function gearPath(teeth: number, outer: number, inner: number): string {
  const step = 360 / teeth;
  const points: string[] = [];
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    points.push(polar(inner, a), polar(outer, a + step * 0.2), polar(outer, a + step * 0.5), polar(inner, a + step * 0.7));
  }
  return `M${points.join('L')}Z`;
}

export const gear = (): string =>
  `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="${gearPath(8, 48, 36)}"/><circle cx="50" cy="50" r="13"/></svg>`;

/** Engraved marks between two angles, degrees clockwise from twelve. */
export function ticks(from: number, to: number, count: number, r1: number, r2: number, className: string): string {
  let out = '';
  for (let i = 0; i < count; i++) {
    const a = from + ((to - from) * i) / Math.max(1, count - 1);
    const [x1, y1] = polar(r1, a).split(',');
    const [x2, y2] = polar(r2, a).split(',');
    out += `<line class="${className}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  }
  return out;
}

export function arc(r: number, from: number, to: number): string {
  return `M${polar(r, from)}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${polar(r, to)}`;
}

/* The signs are one right hand, palm toward the viewer, little finger left and thumb right, built from rounded limbs. */
type Spot = readonly [number, number];

/** A finger from inside the hand to its rounded end. Open at the base, so that it grows out of what is under it. */
function limb([x0, y0]: Spot, [x1, y1]: Spot, width: number, joints: readonly number[] = []): string {
  const length = Math.hypot(x1 - x0, y1 - y0);
  const ux = (x1 - x0) / length;
  const uy = (y1 - y0) / length;
  const r = width / 2;
  const at = (x: number, y: number, side: number) => `${(x + uy * side).toFixed(1)},${(y - ux * side).toFixed(1)}`;
  const creases = joints.map((t) => {
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t;
    return `<path fill="none" d="M${at(x, y, r * 0.55)}L${at(x, y, -r * 0.55)}"/>`;
  }).join('');
  return `<path d="M${at(x0, y0, -r)}L${at(x1, y1, -r)}A${r} ${r} 0 0 0 ${at(x1, y1, r)}L${at(x0, y0, r)}"/>${creases}`;
}

type Finger = 'little' | 'ring' | 'middle' | 'index';
/** Where each finger grows from, where its tip is when stretched, its width, and where it stands when folded. */
const FINGERS: Record<Finger, readonly [Spot, Spot, number, number]> = {
  little: [[124, 140], [90, 62], 23, 112],
  ring: [[147, 130], [134, 34], 26, 137],
  middle: [[173, 128], [176, 22], 27, 163],
  index: [[198, 134], [219, 40], 27, 189],
};
const ORDER: readonly Finger[] = ['little', 'ring', 'middle', 'index'];

/** The forearm runs off the picture's edge, also when the drawing is turned. */
const PALM = `<path d="M138 190 L130 320 L198 320 L190 190"/>
  <path d="M112 122 Q160 100 212 122 L214 168 Q208 200 188 208 L140 208 Q116 196 112 166 Z"/>`;

/** A folded finger seen from the front: the knuckle on top and the nail's end curled under. */
const folded = (x: number, top: number): string =>
  `<rect x="${x}" y="${top}" width="26" height="${156 - top}" rx="13"/><path fill="none" d="M${x + 6} ${top + 34}q7 6 14 0"/>`;

const OUT_THUMB = limb([188, 188], [262, 112], 30, [0.6]);
/** Laid across the folded fingers. */
const LAID_THUMB = limb([212, 184], [144, 142], 30, [0.55]) + '<path fill="none" d="M150 137q-7 5 -4 13"/>';

function hand(raised: readonly Finger[], thumb = LAID_THUMB): string {
  const up = ORDER.filter((f) => raised.includes(f)).map((f) => {
    const [from, to, width] = FINGERS[f];
    return limb(from, to, width, [0.42, 0.7]);
  });
  const down = ORDER.filter((f) => !raised.includes(f)).map((f) => folded(FINGERS[f][3], f === 'little' ? 114 : 100));
  return PALM + up.join('') + down.join('') + thumb;
}

/** From the side of the thumb: the fingers curled toward the left, the thumb standing over them. */
const THUMB_UP = `<path d="M196 112 L320 176 L292 250 L188 190"/>
  <path d="M130 102 Q176 92 206 108 Q224 150 206 194 Q170 206 130 198 Z"/>
  ${[100, 125, 150, 175].map((y) => `<rect x="${y === 175 ? 100 : 88}" y="${y}" width="76" height="25" rx="12.5"/>`).join('')}
  ${limb([180, 128], [164, 20], 36, [0.55])}
  <path fill="none" d="M159 30q5 -8 11 -1"/>`;

const about = (x: number, y: number, inside: string): string => `<g transform="translate(${x} ${y})">${inside}</g>`;
const flat = hand(['little', 'ring', 'middle', 'index'], OUT_THUMB);

const DRAWINGS: Record<SignId, readonly [string, string]> = {
  oneUp: ['One hand with the index finger pointing up', about(-4, 0, hand(['index']))],
  fist: ['One closed fist', `<g transform="translate(160 220) scale(1.3) translate(-163 -220)">${hand([])}</g>`],
  openHand: ['One open hand with all fingers stretched', about(-16, 0, flat)],
  twoUp: ['One hand with the index and middle fingers up', about(-4, 0, hand(['middle', 'index']))],
  thumbUp: ['One hand with the thumb up', THUMB_UP],
  ears: ['One hand with the index and little fingers up', about(-4, 0, hand(['little', 'index']))],
  threeUp: ['One hand with the index, middle and ring fingers up', about(-4, 0, hand(['ring', 'middle', 'index']))],
  bothOpen: ['Two open hands side by side', `
    <g transform="translate(-54 40) scale(0.76)">${flat}</g>
    <g transform="translate(374 40) scale(-0.76 0.76)">${flat}</g>`],
  pointSide: ['One hand with the index finger pointing sideways',
    `<g transform="rotate(78 160 110) translate(-4 -6)">${hand(['index'])}</g>`],
};

export function signArt(sign: SignId): string {
  const [label, drawing] = DRAWINGS[sign];
  return `<svg class="vb-sign-art" viewBox="0 0 320 220" role="img" aria-label="${label}">${drawing}</svg>`;
}

const CRACK = '0,96 150,94 185,80 215,112 250,66 290,122 325,84 355,100 470,92 500,58 535,128 570,74 600,108 640,90 760,96 790,76 820,110 850,88 1000,92';

export function titleArt(): string {
  const word = '<text x="500" y="130" text-anchor="middle" textLength="950" lengthAdjust="spacingAndGlyphs">Voicebreakers</text>';
  return `<svg class="vb-title-art" viewBox="0 0 1000 180" aria-hidden="true">
    <defs>
      <clipPath id="vb-crack-top"><polygon points="0,0 1000,0 ${CRACK.split(' ').reverse().join(' ')}"/></clipPath>
      <clipPath id="vb-crack-bottom"><polygon points="${CRACK} 1000,180 0,180"/></clipPath>
    </defs>
    <g transform="translate(-4 -5)"><g clip-path="url(#vb-crack-top)">${word}</g></g>
    <g transform="translate(5 6)"><g clip-path="url(#vb-crack-bottom)">${word}</g></g>
    <polyline class="vb-wave" points="${CRACK}"/>
  </svg>`;
}

/** A fighter's badge: its two colours and its own mark, drawn in a box of 100 by 100. */
export interface Badge { main: string; deep: string; mark: string }

/** A stamped plate in the fighter's colours with the slanted corner of the game's buttons. */
export function badgeArt({ main, deep, mark }: Badge): string {
  return `<svg class="vb-badge" viewBox="0 0 100 100" aria-hidden="true">
    <path fill="${deep}" d="M0 0H100V84L84 100H0Z"/>
    <path fill="${main}" d="M0 62L100 20V56L0 98Z"/>
    <path class="vb-badge-rim" d="M4 4H96V82L82 96H4Z"/>
    <g class="vb-badge-mark">${mark}</g>
  </svg>`;
}
