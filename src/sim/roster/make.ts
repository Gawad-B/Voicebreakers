/** What every fighter's rules are written with. */
import type { ComboRecipe, ComboStep, Difficulty, FighterDef, HitStrength, MoveDef, Routes } from '../../core/types';
import type { CpuProfile, CpuStyle } from '../cpu-profile';

/** All that is written down about one fighter. */
export interface Entry {
  def: FighterDef;
  style: CpuStyle;
  /** What the fighter changes in each level of the computer. Not `power`, which is read without knowing who fights. */
  levels: Partial<Record<Difficulty, Partial<Omit<CpuProfile, 'power'>>>>;
}

const GUARDSTUN: Record<HitStrength, number> = { light: 11, heavy: 15, launch: 17 };
const rad = (degrees: number): number => (degrees * Math.PI) / 180;

/** Columns follow the design's move table; a missing cancel tick means the move cannot be cancelled. */
export function move(
  startup: number, active: number, recovery: number, damage: number, hitstun: number, reach: number, arcDegrees: number,
  lunge: number, knockback: number, lift: number, strength: HitStrength, meterGain: number, cancelFrom?: number,
  traits?: Pick<MoveDef, 'chase' | 'bounce' | 'splat' | 'antiAir'>,
): MoveDef {
  return {
    startup, active, recovery, damage, hitstun, guardstun: GUARDSTUN[strength], reach, halfArc: rad(arcDegrees),
    lunge, knockback, lift, strength, meterGain, cancelFrom: cancelFrom ?? startup + active + recovery, ...traits,
  };
}

export const OPENER = move(24, 10, 40, 0, 0, 3, 50, 7, 0, 0, 'heavy', 0);
export const CHASE = { chase: true } as const;
export const SPLAT = { splat: true } as const;
export const SLAM = { bounce: true } as const;
export const HAMMER = { bounce: true, chase: true } as const;

/** Where the buttons lead, the same for every fighter. */
export const ROUTES: Routes = {
  stand: { light: 'light1', heavy: 'heavy1' },
  dashing: { light: 'dash', heavy: 'dashHeavy' },
  jumping: { light: 'air1', heavy: 'slam' },
  light1: { light: 'light2', heavy: 'heavy2' },
  light2: { light: 'light3', heavy: 'smash' },
  light3: { light: 'light4', heavy: 'hammer' },
  heavy1: { light: 'light2', heavy: 'heavy2' },
  heavy2: { light: 'light3', heavy: 'heavy3' },
  dash: { light: 'light2', heavy: 'heavy2' },
  dashHeavy: { light: 'light2', heavy: 'heavy2' },
  air1: { light: 'air2', heavy: 'slam' },
  air2: { light: 'air3', heavy: 'slam' },
  air3: { light: 'slam', heavy: 'slam' },
  // For a fighter whose third blow leads to a fourth.
  air4: { light: 'slam', heavy: 'slam' },
};

export const combo = (name: string, steps: string, only?: 'wall' | 'hot'): ComboRecipe => ({
  name,
  steps: steps.split(' ') as ComboStep[],
  ...(only === 'wall' ? { wall: true as const } : only === 'hot' ? { hot: true as const } : {}),
});
