/** The one place that knows every button of an input frame, so a new one cannot be forgotten. */
import type { InputFrame } from '../core/types';

/** Lets go of the stick and every button. */
export function clearInput(out: InputFrame): InputFrame {
  out.moveX = out.moveZ = 0;
  out.jump = out.attack = out.heavy = out.special = out.dash = out.guard = out.slip = out.ult = out.tag = false;
  return out;
}

export const idleInput = (): InputFrame => clearInput({} as InputFrame);
