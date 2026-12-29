/** The hand signs. One hand makes a sign, except `bothOpen`; the other one stays on the keys. */
import type { HandPoint, SignId } from '../core/contracts';
import type { FighterId } from '../core/types';
import { handShape, type HandShape } from './handShape';

export interface SignCheck { match: boolean; hint: string }

export const SIGN_OF: Record<FighterId, SignId> = {
  tamsin: 'oneUp',
  juno: 'fist',
  ibo: 'openHand',
  quill: 'twoUp',
  marlo: 'thumbUp',
  nell: 'ears',
  sable: 'threeUp',
  odalys: 'bothOpen',
  tavi: 'pointSide',
};
export const NO_HAND = 'Show your hand';

const radians = (degrees: number) => (degrees * Math.PI) / 180;
/** `oneUp`: how far the finger may lean from upright. */
const UPRIGHT = Math.cos(radians(50));
/** `pointSide`: how far the finger may be from level. */
const LEVEL = Math.sin(radians(35));

/** What a hand has to do for a sign, in order: whether it is done, and what to say while it is not. */
type Step = readonly [done: (h: HandShape) => boolean, hint: string];

const fingers = (h: HandShape) => Number(h.index) + Number(h.middle) + Number(h.ring) + Number(h.little);
const onlyIndex = (h: HandShape) => h.index && fingers(h) === 1;
const open = (h: HandShape) => fingers(h) === 4;
const closed = (h: HandShape) => fingers(h) === 0;

/** The thumb counts only where `thumbUp` and `fist` would otherwise be the same sign. */
const STEPS: Record<Exclude<SignId, 'bothOpen'>, readonly Step[]> = {
  oneUp: [[onlyIndex, 'Raise just your index finger'], [(h) => -h.indexY >= UPRIGHT, 'Point your finger up']],
  pointSide: [[onlyIndex, 'Point with just your index'], [(h) => Math.abs(h.indexY) <= LEVEL, 'Point your finger sideways']],
  fist: [[closed, 'Close your hand'], [(h) => !h.thumbUp, 'Fold your thumb down']],
  thumbUp: [[closed, 'Close your fingers'], [(h) => h.thumbUp, 'Stick your thumb up']],
  openHand: [[open, 'Stretch out all your fingers']],
  twoUp: [[(h) => h.index && h.middle && !h.ring && !h.little, 'Raise index and middle finger']],
  ears: [[(h) => h.index && h.little && !h.middle && !h.ring, 'Raise index and little finger']],
  threeUp: [[(h) => fingers(h) === 3, 'Raise exactly three fingers']],
};

/** How many steps a hand has done before the first it has not. */
function stepsDone(h: HandShape, steps: readonly Step[]): number {
  const next = steps.findIndex(([done]) => !done(h));
  return next < 0 ? steps.length : next;
}

function judge(hint: string | null): SignCheck {
  return hint === null ? { match: true, hint: 'Hold it there' } : { match: false, hint };
}

/**
 * Any hand in the picture that fits is enough. The hint speaks to the hand nearest to making the sign, among equals
 * to the largest: the hand on the keys may be closer to the camera than the one held up.
 */
export function checkSign(hands: readonly (readonly HandPoint[])[], aspect: number, target: SignId): SignCheck {
  const shapes = hands.map((h) => handShape(h, aspect)).filter((h) => h !== null).sort((a, b) => b.size - a.size);
  if (shapes.length === 0) return judge(NO_HAND);
  if (target === 'bothOpen') {
    if (shapes.length < 2) return judge('Show both hands');
    return judge(shapes.filter(open).length >= 2 ? null : 'Open both hands wide');
  }
  const steps = STEPS[target];
  const nearest = shapes.reduce((best, h) => (stepsDone(h, steps) > stepsDone(best, steps) ? h : best));
  return judge(steps[stepsDone(nearest, steps)]?.[1] ?? null);
}
