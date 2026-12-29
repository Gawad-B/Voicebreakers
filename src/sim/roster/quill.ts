import { CHASE, combo, HAMMER, move, OPENER, ROUTES, SLAM, type Entry } from './make';

export const QUILL: Entry = {
  def: {
  id: 'quill',
  name: 'Quill Adaro',
  title: 'Kite Dancer',
  maxHp: 880,
  runSpeed: 7.4,
  // The short cut in the middle leads back into the lights, and the air string is one blow longer.
  routes: {
    ...ROUTES, smash: { light: 'light3' }, special: { light: 'light2', heavy: 'heavy2' },
    air3: { light: 'air4', heavy: 'slam' }, air4: { light: 'slam', heavy: 'slam' },
  },
  combos: [
    combo('Paper Cut', 'light light heavy light'),
    combo('Updraft', 'light light light light jump light light light light heavy'),
    combo('Tail Wind', 'light light special dash heavy light light light'),
    combo('Loop the Loop', 'light light light heavy jump light light jump light light heavy'),
    combo('Crossed Lines', 'heavy heavy special light light light'),
    combo('High Season', 'heavy heavy heavy jump light light dash light light heavy'),
  ],
  moves: {
    light1: move(6, 3, 14, 22, 21, 2, 75, 1.6, 1.2, 0, 'light', 4, 10),
    light2: move(6, 3, 15, 22, 22, 2, 75, 1.6, 1.2, 0, 'light', 4, 10),
    light3: move(8, 4, 18, 31, 27, 2.1, 180, 1.4, 2, 0, 'heavy', 4, 14),
    light4: move(11, 5, 23, 48, 40, 2.2, 70, 1.6, 2, 10, 'launch', 5, 15, CHASE),
    heavy1: move(11, 4, 20, 40, 27, 2.2, 75, 1.8, 2, 0, 'heavy', 4, 17),
    heavy2: move(11, 4, 21, 40, 30, 2.2, 75, 1.8, 2, 0, 'heavy', 4, 17),
    heavy3: move(15, 5, 28, 48, 40, 2.3, 70, 1.8, 2, 11, 'launch', 5, 22, CHASE),
    smash: move(10, 4, 21, 38, 29, 2.2, 70, 1.6, 1.5, 0, 'heavy', 5, 15),
    hammer: move(13, 4, 26, 48, 40, 2.2, 60, 1.4, 1.5, 0, 'launch', 5, 22, HAMMER),
    air1: move(5, 3, 11, 21, 22, 2, 100, 0.9, 1, 0, 'light', 3, 9),
    air2: move(5, 3, 11, 21, 22, 2, 100, 0.9, 1, 0, 'light', 3, 9),
    air3: move(6, 3, 12, 24, 23, 2.1, 100, 0.9, 1, 0, 'light', 3, 10),
    air4: move(7, 4, 13, 30, 24, 2.1, 120, 0.9, 1, 0, 'heavy', 3, 11),
    slam: move(9, 10, 18, 46, 26, 2.1, 90, 0, 3, -14, 'heavy', 4, undefined, SLAM),
    dash: move(7, 6, 18, 32, 26, 2.2, 60, 2.8, 3, 0, 'heavy', 4, 14),
    dashHeavy: move(11, 5, 24, 44, 34, 2.3, 50, 3.2, 3, 0, 'heavy', 5, 18),
    // The kite. Its reach is the whole way it flies.
    special: move(10, 4, 12, 40, 30, 9, 20, 0, 1, 0, 'heavy', 4, 14),
    ultOpener: OPENER,
  },
  gauge: 'kites',
  parry: 'recall',
  throwsWeapon: false,
  strikes: 'fist',
  ultRomaji: 'Hanabi',
  ultKanji: '花火',
  ultMeaning: 'Fireworks',
  },
  // Quill hangs just out of reach and comes in from there.
  style: { far: 2.6, close: 1.2, poke: 2.8, specialFrom: 3, specialTo: 8, rush: 0.012 },
  levels: {
    // Light blows have to come often: Quill waits less between strings, and knows more of them on normal.
    normal: { comboShare: 0.65, combos: 5, restMin: 4, restMax: 24, drop: 0, lateMax: 4, guard: 0.75, wakeGuard: 0.2, meet: 0.8, breakOut: 0.5, recoverGuard: 0.5 },
  },
};
