/** What of her arms the sleeves leave to be seen: slim forearms out of the dark of the cuffs, and her hands. */
import { B, SIDES, sideSign } from '../bones';
import type { MeshBuilder } from '../meshBuilder';
import type { Rig } from '../rig';
import { shade, sheet } from '../voss/figureCloth';
import { hand } from './armsHand';
import { C } from './build';
import { arm, armSkin, SHOULDER } from './figureForm';

const ROUND = 16;
/** Metres from the wrist back into the cuff, where the last row lies in the dark behind its lining. */
const ROWS = [-0.112, -0.095, -0.074, -0.054, -0.036, -0.022, -0.01, -0.002, 0.001] as const;
/** The mouth of the cuff lies this far before the wrist: what is behind it is in its shade. */
const MOUTH = -0.03;

export function arms(b: MeshBuilder, rig: Rig): void {
  const held = b.line;
  const wrist = rig.restPos[B.handL]!.x - SHOULDER.x;
  for (const side of SIDES) {
    const s = sideSign(side);
    b.line = held * 0.7;
    sheet(b, {
      nu: ROUND, nv: ROWS.length - 1, closed: true, flip: s > 0, color: C.skin,
      at: (i, j) => {
        const a = (i * Math.PI * 2) / ROUND;
        const along = wrist + ROWS[j]!;
        // Its end turns in round the ball of the hand, so that no gap opens where the wrist is bent.
        const p = arm(along, a, j === ROWS.length - 1 ? -0.0055 : j === ROWS.length - 2 ? -0.0012 : 0.0004);
        return { p: p.setX(p.x * s), paint: shade(Math.min((Math.sin(a) + 0.5) * 0.03, ROWS[j]! - MOUTH)), skin: armSkin(side, along) };
      },
    });
    b.line = held * 0.5;
    hand(b, rig, side);
  }
  b.line = held;
}
