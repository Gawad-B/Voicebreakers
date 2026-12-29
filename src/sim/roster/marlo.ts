import type { MoveDef } from '../../core/types';
import { CHASE, combo, HAMMER, move, OPENER, ROUTES, SLAM, SPLAT, type Entry } from './make';

/** One of the beam's blows. Its reach is the whole line. It can be left early only when the third has landed. */
const BEAM = move(16, 24, 26, 20, 24, 11, 5, 0, 1, 0, 'heavy', 3, 34);
/** The third pushes away. */
export const BEAM_LAST: MoveDef = { ...BEAM, hitstun: 32, knockback: 7 };
/** What the one beam that has pushed the other back strikes with. */
export const BEAM_WON: MoveDef = { ...move(16, 24, 26, 60, 40, 11, 5, 0, 8, 8, 'launch', 5), cancelFrom: BEAM.cancelFrom };

export const MARLO: Entry = {
  def: {
    id: 'marlo',
    name: 'Marlo Beck',
    title: 'Lighthouse Keeper',
    maxHp: 1000,
    runSpeed: 6.8,
    routes: ROUTES,
    combos: [
      combo('Lamp Lighting', 'light light heavy'),
      combo('High Water', 'light light light light jump light light heavy'),
      combo('Fog Horn', 'heavy heavy special dash heavy heavy'),
      combo('Night Shift', 'heavy heavy heavy jump dash light light heavy'),
      combo('Homeward', 'dash heavy light light light jump dash light light heavy'),
      combo('Rock Bottom', 'light light heavy special dash heavy', 'wall'),
    ],
    moves: {
      light1: move(7, 3, 16, 19, 20, 2.1, 60, 1.6, 1.2, 0, 'light', 4, 12),
      light2: move(8, 3, 19, 21, 24, 2.1, 60, 1.5, 1.5, 0, 'light', 4, 13),
      // The sweep of the arm.
      light3: move(10, 4, 22, 28, 26, 2.1, 90, 1.1, 3, 0, 'heavy', 4, 15),
      light4: move(12, 5, 28, 54, 40, 2.2, 60, 1.2, 2, 9, 'launch', 5, 17, CHASE),
      heavy1: move(12, 4, 22, 36, 25, 2.1, 65, 1.6, 2, 0, 'heavy', 4, 18),
      heavy2: move(13, 4, 24, 40, 28, 2.1, 70, 1.3, 2.5, 0, 'heavy', 4, 19),
      heavy3: move(15, 5, 30, 54, 40, 2.3, 60, 1.4, 2, 11, 'launch', 5, 22, CHASE),
      smash: move(13, 5, 28, 58, 40, 2.3, 60, 1.5, 12, 4, 'launch', 5, 20, SPLAT),
      hammer: move(15, 4, 28, 56, 40, 2.1, 60, 1.2, 1.5, 0, 'launch', 5, 23, HAMMER),
      air1: move(5, 3, 11, 22, 22, 2.1, 90, 0.8, 1, 0, 'light', 3, 9),
      air2: move(6, 3, 12, 26, 22, 2.1, 90, 0.8, 1, 0, 'light', 3, 10),
      air3: move(7, 4, 14, 28, 23, 2.2, 90, 0.8, 1, 0, 'heavy', 3, 12),
      slam: move(9, 10, 22, 46, 28, 2.2, 90, 0, 3, -14, 'heavy', 4, undefined, SLAM),
      dash: move(10, 6, 24, 30, 27, 2.3, 60, 2.5, 4, 0, 'heavy', 4, 16),
      dashHeavy: move(14, 5, 30, 58, 36, 2.4, 55, 3, 3, 0, 'heavy', 5, 20),
      special: BEAM,
      ultOpener: OPENER,
    },
    gauge: 'oil',
    parry: 'dazzle',
    throwsWeapon: false,
    strikes: 'fist',
    ultRomaji: 'Akari',
    ultKanji: '明かり',
    ultMeaning: 'Lamplight',
  },
  // He walks in and swings; the beam is only for a long way off.
  style: { far: 1.5, close: 0, poke: 2.9, specialFrom: 4.5, specialTo: 10, rush: 0.015 },
  levels: {
    // His reach is short, so what he gets in has to count: he knows his whole list and seldom lets a string go.
    normal: { comboShare: 0.75, combos: 6, drop: 0, lateMax: 6, meet: 0.55, restMin: 12, restMax: 45 },
  },
};
