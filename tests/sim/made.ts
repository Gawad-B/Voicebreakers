/** A made-up fighter in Juno's body, to try what a fighter's own rule can reach. Put back after every test. */
import { afterEach } from 'vitest';
import type { FighterDef } from '../../src/core/types';
import { FIGHTERS } from '../../src/sim/fighters';
import { TRAITS } from '../../src/sim/traits';
import type { Trait } from '../../src/sim/traits/trait';

export const def = FIGHTERS.juno;
export const before: Readonly<FighterDef> = { ...def };
const traits = { ...TRAITS };

/** Juno's body with another rule, and with whatever else the test changes. */
export function made(own: Trait, change: Partial<FighterDef> = {}): void {
  TRAITS.juno = own;
  Object.assign(def, change);
}

afterEach(() => {
  Object.assign(TRAITS, traits);
  for (const key of Object.keys(def)) if (!(key in before)) delete def[key as keyof FighterDef];
  Object.assign(def, before);
});

export const MADE = { fighters: ['juno', 'tamsin'] } as const;
export const TWO = { fighters: ['juno', 'juno'] } as const;
