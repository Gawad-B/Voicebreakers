import type { BoneName } from '../core/contracts';

const TRUNK = ['hips', 'spine1', 'spine2', 'spine3', 'neck', 'head'] as const;
const ARM = ['shoulder', 'upperArm', 'foreArm', 'hand'] as const;
const LEG = ['thigh', 'shin', 'foot', 'toe'] as const;

/** Rig order. Parents always come before children, so one pass solves forward kinematics. */
export const BONE_NAMES: readonly BoneName[] = [
  ...TRUNK,
  ...ARM.map((n) => `${n}L` as const), ...ARM.map((n) => `${n}R` as const),
  ...LEG.map((n) => `${n}L` as const), ...LEG.map((n) => `${n}R` as const),
];

export const B = {
  hips: 0, spine1: 1, spine2: 2, spine3: 3, neck: 4, head: 5,
  shoulderL: 6, upperArmL: 7, foreArmL: 8, handL: 9,
  shoulderR: 10, upperArmR: 11, foreArmR: 12, handR: 13,
  thighL: 14, shinL: 15, footL: 16, toeL: 17,
  thighR: 18, shinR: 19, footR: 20, toeR: 21,
} as const;

export type Side = 'L' | 'R';
export const SIDES: readonly Side[] = ['L', 'R'];
/** +1 for the left side (+X), -1 for the right. */
export const sideSign = (s: Side): number => (s === 'L' ? 1 : -1);

export const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'] as const;
export const FINGER_BASE = BONE_NAMES.length;
export const fingerBone = (side: Side, finger: number, segment: number): number =>
  FINGER_BASE + (side === 'L' ? 0 : 15) + finger * 3 + segment;
export const RIG_BONES = FINGER_BASE + 30;

const SOURCE: Record<string, string> = {
  hips: 'hips', spine1: 'spine001', spine2: 'spine002', spine3: 'spine003', neck: 'neck', head: 'head',
  shoulder: 'shoulder', upperArm: 'upper_arm', foreArm: 'forearm', hand: 'hand',
  thigh: 'thigh', shin: 'shin', foot: 'foot', toe: 'toe',
};

/** Node names in the motion library (GLTFLoader has already stripped the dots), in rig order. */
export const SOURCE_NAMES: readonly string[] = (() => {
  const names = BONE_NAMES.map((name) => {
    const side = name.endsWith('L') || name.endsWith('R') ? name.slice(-1) : '';
    return `DEF-${SOURCE[side ? name.slice(0, -1) : name]}${side}`;
  });
  for (const side of SIDES) {
    for (const finger of FINGERS) {
      for (let s = 1; s <= 3; s++) names.push(`DEF-${finger === 'thumb' ? 'thumb' : `f_${finger}`}0${s}${side}`);
    }
  }
  return names;
})();

export const PARENT: readonly number[] = (() => {
  const parent = [
    -1, B.hips, B.spine1, B.spine2, B.spine3, B.neck,
    B.spine3, B.shoulderL, B.upperArmL, B.foreArmL,
    B.spine3, B.shoulderR, B.upperArmR, B.foreArmR,
    B.hips, B.thighL, B.shinL, B.footL,
    B.hips, B.thighR, B.shinR, B.footR,
  ];
  for (const side of SIDES) {
    for (let f = 0; f < 5; f++) {
      parent.push(side === 'L' ? B.handL : B.handR, fingerBone(side, f, 0), fingerBone(side, f, 1));
    }
  }
  return parent;
})();
