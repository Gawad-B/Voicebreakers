import type { Group } from 'three';
import type { Animator, FighterModel } from '../core/contracts';
import type { FighterId } from '../core/types';
import { ADARO } from './adaro';
import { createStyledAnimator } from './animator';
import { BECK } from './beck';
import { BRINE } from './brine';
import { human } from './human';
import { IBO_STYLE } from './ibo/style';
import { JUNO_STYLE } from './junoStyle';
import { KETTLE } from './kettle';
import { MARROW } from './marrow';
import { MARLO_STYLE } from './marlo/style';
import { assembleFighter, assembleSteps, type FighterDesign } from './model';
import type { MotionLibrary } from './motion';
import { NELL_STYLE } from './nell/style';
import { ODALYS } from './odalys';
import { ODALYS_STYLE } from './odalys/style';
import { ORRIN } from './orrin';
import { QUILL_STYLE } from './quill/style';
import { SABLE, SABLE_STYLE } from './sable';
import type { FighterStyle } from './style';
import { TAMSIN_STYLE } from './tamsinStyle';
import { TAVI } from './tavi';
import { TAVI_STYLE } from './tavi/style';
import { THIMBLE } from './thimble';
import { thrownPendulum } from './thrownPendulum';
import { VOSS } from './voss';

export { release } from './model';

const FIGHTERS: Record<FighterId, { design: FighterDesign; style: FighterStyle }> = {
  tamsin: { design: VOSS, style: TAMSIN_STYLE },
  juno: { design: KETTLE, style: JUNO_STYLE },
  ibo: { design: MARROW, style: IBO_STYLE },
  quill: { design: ADARO, style: QUILL_STYLE },
  marlo: { design: BECK, style: MARLO_STYLE },
  nell: { design: THIMBLE, style: NELL_STYLE },
  sable: { design: SABLE, style: SABLE_STYLE },
  odalys: { design: ODALYS, style: ODALYS_STYLE },
  tavi: { design: TAVI, style: TAVI_STYLE },
};

/** Bodies drawn anew that are not in the game yet; the picture pages show them. */
const GROWN: Partial<Record<FighterId, FighterDesign>> = { sable: ORRIN, odalys: BRINE };

/** The design a fighter is built from: the new one where the switch says so. */
export function designOf(id: FighterId): FighterDesign {
  return (human.on.has(id) ? GROWN[id] : undefined) ?? FIGHTERS[id].design;
}

export const styleOf = (id: FighterId): FighterStyle => FIGHTERS[id].style;

/** Tamsin's blade on its own, as she throws it: the one of the body she has. */
export function buildThrownPendulum(): Group {
  return thrownPendulum(designOf('tamsin'));
}

export function buildFighter(id: FighterId, lib: MotionLibrary): FighterModel {
  return assembleFighter(designOf(id), lib);
}

/** `buildFighter` in pieces, for building while the picture goes on. */
export function fighterSteps(id: FighterId, lib: MotionLibrary): Generator<void, FighterModel> {
  return assembleSteps(designOf(id), lib);
}

export function createAnimator(model: FighterModel, lib: MotionLibrary): Animator {
  return createStyledAnimator(model, lib, FIGHTERS[model.id].style);
}
