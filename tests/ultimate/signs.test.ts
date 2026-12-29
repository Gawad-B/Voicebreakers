import { describe, expect, it } from 'vitest';
import type { HandPoint, SignId } from '../../src/core/contracts';
import { handShape } from '../../src/ultimate/handShape';
import { checkSign, SIGN_OF } from '../../src/ultimate/signs';

interface Fixture { aspect: number; hands: HandPoint[][] }

const files = import.meta.glob<Fixture>('../fixtures/landmarks/*.json', { eager: true, import: 'default' });
const read = Object.fromEntries(Object.entries(files).map(([path, data]) => [path.split('/').pop()!.replace('.json', ''), data]));

const SIGNS: readonly SignId[] = ['oneUp', 'fist', 'openHand', 'twoUp', 'thumbUp', 'ears', 'threeUp', 'bothOpen', 'pointSide'];
/** Index, middle, ring, little. */
const BASES = [5, 9, 13, 17];

/**
 * No photo shows these, so one is made from the open hand by laying the other fingers into the palm:
 * each folded joint goes to the joint of a real fist, seen from its own knuckle.
 */
function raise(...fingers: number[]): Fixture {
  const open = read.openHand!.hands[0]!;
  const fist = read.fist!.hands[0]!;
  const size = (h: HandPoint[]) => Math.hypot(h[9]!.x - h[0]!.x, h[9]!.y - h[0]!.y);
  const scale = size(open) / size(fist);
  const hand = open.map((p) => ({ ...p }));
  for (const base of BASES) {
    if (fingers.includes(base)) continue;
    for (let i = base + 1; i < base + 4; i++) {
      hand[i] = {
        x: open[base]!.x + (fist[i]!.x - fist[base]!.x) * scale,
        y: open[base]!.y + (fist[i]!.y - fist[base]!.y) * scale,
        z: open[base]!.z + (fist[i]!.z - fist[base]!.z) * scale,
      };
    }
  }
  return { aspect: read.openHand!.aspect, hands: [hand] };
}

const fixtures: Record<string, Fixture> = {
  ...read,
  ears: raise(5, 17),
  threeUp: raise(5, 9, 13),
  threeUpNoIndex: raise(9, 13, 17),
};

const MATCHES: Record<string, readonly SignId[]> = {
  oneUp: ['oneUp'], pointSide: ['pointSide'], fist: ['fist'], twoUp: ['twoUp'], thumbUp: ['thumbUp'], openHand: ['openHand'],
  // Two open hands are also one open hand.
  bothOpen: ['bothOpen', 'openHand'],
  ears: ['ears'], threeUp: ['threeUp'], threeUpNoIndex: ['threeUp'], empty: [],
};

type Change = (p: HandPoint) => HandPoint;

/** Small repeatable generator, so a failure can be run again. */
function noise(amount: number): Change {
  let seed = 12345;
  const next = () => {
    seed = (seed * 48271) % 2147483647;
    return (seed / 2147483647) * 2 - 1;
  };
  return (p) => ({ x: p.x + next() * amount, y: p.y + next() * amount, z: p.z + next() * amount });
}

const changes: Record<string, () => Change> = {
  'as read': () => (p) => p,
  smaller: () => (p) => ({ x: p.x * 0.5, y: p.y * 0.5, z: p.z * 0.5 }),
  larger: () => (p) => ({ x: p.x * 1.7, y: p.y * 1.7, z: p.z * 1.7 }),
  shifted: () => (p) => ({ x: p.x + 0.15, y: p.y - 0.1, z: p.z }),
  mirrored: () => (p) => ({ x: 1 - p.x, y: p.y, z: p.z }),
  // 1% of a hand, which is about 0.16 of the image height here.
  noisy: () => noise(0.0016),
};

/** Turns the picture clockwise about its middle. */
function tilt(fixture: Fixture, degrees: number): HandPoint[][] {
  const a = (degrees * Math.PI) / 180;
  const { aspect } = fixture;
  return fixture.hands.map((hand) => hand.map((p) => {
    const x = (p.x - 0.5) * aspect;
    const y = p.y - 0.5;
    return { x: (x * Math.cos(a) - y * Math.sin(a)) / aspect + 0.5, y: x * Math.sin(a) + y * Math.cos(a) + 0.5, z: p.z };
  }));
}

const fits = (name: string, target: SignId, hands = fixtures[name]!.hands) => checkSign(hands, fixtures[name]!.aspect, target).match;

describe('handShape', () => {
  const extended = (hand: HandPoint[], aspect: number) => {
    const { index, middle, ring, little, thumbUp } = handShape(hand, aspect)!;
    return { index, middle, ring, little, thumbUp: thumbUp && !(index || middle || ring || little) };
  };

  for (const [name, fixture] of Object.entries(fixtures)) {
    it(`reads ${name} the same tilted up to 35 degrees, mirrored or not`, () => {
      const upright = fixture.hands.map((h) => extended(h, fixture.aspect));
      for (const degrees of [-35, -20, 20, 35]) {
        const tilted = tilt(fixture, degrees);
        expect(tilted.map((h) => extended(h, fixture.aspect)), `${degrees}`).toEqual(upright);
        const mirrored = tilted.map((h) => h.map((p) => ({ x: 1 - p.x, y: p.y, z: p.z })));
        expect(mirrored.map((h) => extended(h, fixture.aspect)), `${degrees}, mirrored`).toEqual(upright);
      }
    });
  }

  it('finds a thumb up on a fist that has one, and on no other', () => {
    expect(handShape(fixtures.thumbUp!.hands[0]!, 4 / 3)!.thumbUp).toBe(true);
    expect(handShape(fixtures.fist!.hands[0]!, 4 / 3)!.thumbUp).toBe(false);
  });
});

describe('checkSign', () => {
  it('has all the fixtures', () => expect(Object.keys(fixtures).sort()).toEqual(Object.keys(MATCHES).sort()));

  it('gives each fighter its sign', () => expect(SIGN_OF).toEqual({ tamsin: 'oneUp', juno: 'fist', ibo: 'openHand', quill: 'twoUp', marlo: 'thumbUp', nell: 'ears', sable: 'threeUp', odalys: 'bothOpen', tavi: 'pointSide' }));

  for (const [name, fixture] of Object.entries(fixtures)) {
    for (const target of SIGNS) {
      for (const [label, change] of Object.entries(changes)) {
        it(`${name} against ${target}, ${label}`, () => {
          const map = change();
          const hands = fixture.hands.map((h) => h.map(map));
          expect(fits(name, target, hands)).toBe(MATCHES[name]!.includes(target));
        });
      }
    }
  }

  it('is satisfied by either hand in the picture', () => {
    const [one, fist] = [fixtures.oneUp!.hands[0]!, fixtures.fist!.hands[0]!];
    for (const hands of [[one, fist], [fist, one]]) {
      expect(checkSign(hands, 4 / 3, 'oneUp').match).toBe(true);
      expect(checkSign(hands, 4 / 3, 'fist').match).toBe(true);
    }
  });

  it('lets a finger lean 50 degrees from upright, and be 35 from level', () => {
    // The photos' own fingers are within 2 degrees of upright and level.
    expect(fits('oneUp', 'oneUp', tilt(fixtures.oneUp!, 45))).toBe(true);
    expect(fits('oneUp', 'oneUp', tilt(fixtures.oneUp!, -45))).toBe(true);
    expect(fits('oneUp', 'oneUp', tilt(fixtures.oneUp!, 55))).toBe(false);
    expect(fits('oneUp', 'oneUp', tilt(fixtures.oneUp!, 180))).toBe(false);
    expect(fits('pointSide', 'pointSide', tilt(fixtures.pointSide!, 30))).toBe(true);
    expect(fits('pointSide', 'pointSide', tilt(fixtures.pointSide!, -30))).toBe(true);
    expect(fits('pointSide', 'pointSide', tilt(fixtures.pointSide!, 42))).toBe(false);
  });

  it('names the next thing to do in at most six words', () => {
    for (const fixture of Object.values(fixtures)) {
      for (const target of SIGNS) {
        expect(checkSign(fixture.hands, fixture.aspect, target).hint.split(' ').length).toBeLessThanOrEqual(6);
      }
    }
    const hint = (name: string, target: SignId) => checkSign(fixtures[name]!.hands, fixtures[name]!.aspect, target).hint;
    expect(hint('empty', 'fist')).toBe('Show your hand');
    expect(hint('oneUp', 'fist')).toBe('Close your hand');
    expect(hint('thumbUp', 'fist')).toBe('Fold your thumb down');
    expect(hint('pointSide', 'oneUp')).toBe('Point your finger up');
    expect(hint('openHand', 'bothOpen')).toBe('Show both hands');
  });

  /** The hints for a hand near the camera and one further off, whichever of them was read first. */
  function hints(near: string, far: string, target: SignId): string[] {
    const large = fixtures[near]!.hands[0]!;
    const small = fixtures[far]!.hands[0]!.map((p) => ({ x: p.x * 0.5, y: p.y * 0.5, z: p.z * 0.5 }));
    expect(handShape(large, 4 / 3)!.size).toBeGreaterThan(handShape(small, 4 / 3)!.size);
    return [[large, small], [small, large]].map((hands) => checkSign(hands, 4 / 3, target).hint);
  }
  const both = (hint: string) => [hint, hint];

  it('speaks to the hand that is nearest to the sign, not to the one nearest to the camera', () => {
    expect(hints('fist', 'pointSide', 'oneUp')).toEqual(both('Point your finger up'));
    expect(hints('pointSide', 'fist', 'oneUp')).toEqual(both('Point your finger up'));
    expect(hints('fist', 'oneUp', 'pointSide')).toEqual(both('Point your finger sideways'));
    expect(hints('oneUp', 'fist', 'pointSide')).toEqual(both('Point your finger sideways'));
    expect(hints('openHand', 'thumbUp', 'fist')).toEqual(both('Fold your thumb down'));
    expect(hints('openHand', 'fist', 'thumbUp')).toEqual(both('Stick your thumb up'));
  });

  it('speaks to the larger of two hands that are equally far', () => {
    expect(hints('fist', 'openHand', 'oneUp')).toEqual(both('Raise just your index finger'));
    expect(hints('openHand', 'fist', 'oneUp')).toEqual(both('Raise just your index finger'));
    expect(hints('openHand', 'twoUp', 'fist')).toEqual(both('Close your hand'));
  });
});
