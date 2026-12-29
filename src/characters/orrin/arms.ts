/** What of their arms the sleeves leave to be seen: the short shafts of the gloves, out of the dark of the cuffs, and the hands. */
import { B, SIDES, sideSign } from '../bones';
import type { MeshBuilder } from '../meshBuilder';
import type { Rig } from '../rig';
import { shade, sheet } from '../voss/figureCloth';
import { hand } from './armsHand';
import { C } from './build';
import { arm, armSkin, SHOULDER } from './figureForm';

const ROUND = 16;
/** Metres from the wrist back into the cuff, where the last row lies in the dark behind its lining, and how far the leather stands off. */
const ROWS = [[-0.1, 0.003], [-0.078, 0.0028], [-0.056, 0.0024], [-0.038, 0.0018], [-0.024, 0.0018], [-0.012, 0.002], [-0.003, 0.002], [0.002, -0.004]] as const;
/** The mouth of the cuff lies this far before the wrist: what is behind it is in its shade. */
const MOUTH = -0.026;

export function arms(b: MeshBuilder, rig: Rig): void {
  const held = b.line;
  const wrist = rig.restPos[B.handL]!.x - SHOULDER.x;
  for (const side of SIDES) {
    const s = sideSign(side);
    b.line = held * 0.7;
    sheet(b, {
      nu: ROUND, nv: ROWS.length - 1, closed: true, flip: s > 0, color: C.glove,
      at: (i, j) => {
        const a = (i * Math.PI * 2) / ROUND;
        const [back, off] = ROWS[j]!;
        const along = wrist + back;
        const p = arm(along, a, off);
        return { p: p.setX(p.x * s), paint: shade(Math.min((Math.sin(a) + 0.5) * 0.03, back - MOUTH)), skin: armSkin(side, along) };
      },
    });
    b.line = held * 0.5;
    hand(b, rig, side);
  }
  b.line = held;
}
