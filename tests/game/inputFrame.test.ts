import { expect, it } from 'vitest';
import { clearInput, idleInput } from '../../src/game/inputFrame';
import { input } from '../sim/helpers';

it('lets go of the stick and every button', () => {
  const held = input({ moveX: 1, moveZ: -1, jump: true, attack: true, heavy: true, special: true, dash: true, guard: true, slip: true, ult: true, tag: true });
  expect(clearInput(held)).toEqual(input({ slip: false, tag: false }));
  expect(idleInput()).toEqual(input({ slip: false, tag: false }));
});
