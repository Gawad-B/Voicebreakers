import { CHASE, combo, HAMMER, move, OPENER, ROUTES, SLAM, SPLAT, type Entry } from './make';

export const TAMSIN: Entry = {
  def: {
  id: 'tamsin',
  name: 'Tamsin Voss',
  title: 'Clockmaker Duelist',
  maxHp: 1000,
  runSpeed: 7.2,
  routes: { ...ROUTES, special: { light: 'light2', heavy: 'heavy2' } },
  combos: [
    combo('Noon Strike', 'light light heavy'),
    combo('Morning Round', 'light light light light jump light light light heavy'),
    combo('Falling Weight', 'light light light heavy jump light light heavy'),
    combo('Winding Up', 'heavy heavy heavy jump light light heavy light light'),
    combo('Return Stroke', 'special dash light light light light'),
    combo('Against the Clock', 'light light heavy dash heavy light light', 'wall'),
  ],
  moves: {
    light1: move(8, 4, 16, 23, 19, 2.4, 70, 1, 1.5, 0, 'light', 4, 12),
    light2: move(8, 4, 17, 23, 23, 2.4, 70, 1, 1.5, 0, 'light', 4, 12),
    light3: move(10, 6, 22, 32, 28, 2.6, 180, 0.8, 3, 0, 'heavy', 4, 17),
    light4: move(14, 5, 26, 48, 40, 2.8, 70, 1.4, 2, 10, 'launch', 5, 16, CHASE),
    heavy1: move(14, 5, 22, 40, 27, 2.7, 75, 1.4, 2, 0, 'heavy', 4, 21),
    heavy2: move(14, 5, 24, 44, 30, 2.7, 75, 1.4, 2.5, 0, 'heavy', 4, 21),
    heavy3: move(17, 5, 30, 52, 40, 2.8, 70, 1.5, 2, 11, 'launch', 5, 24, CHASE),
    smash: move(13, 5, 28, 52, 40, 2.9, 70, 1.6, 12, 4, 'launch', 5, 21, SPLAT),
    hammer: move(15, 4, 28, 54, 40, 2.6, 60, 1.2, 1.5, 0, 'launch', 5, 24, HAMMER),
    air1: move(6, 3, 12, 20, 22, 2.3, 90, 0.6, 1, 0, 'light', 3, 10),
    air2: move(6, 3, 12, 20, 22, 2.3, 90, 0.6, 1, 0, 'light', 3, 10),
    air3: move(7, 4, 14, 24, 24, 2.4, 90, 0.6, 1, 0, 'heavy', 3, 12),
    slam: move(9, 10, 18, 42, 26, 2.3, 90, 0, 3, -14, 'heavy', 4, undefined, SLAM),
    dash: move(7, 6, 18, 34, 26, 2.6, 60, 2.5, 4, 0, 'heavy', 4, 15),
    dashHeavy: move(11, 5, 24, 48, 34, 2.8, 50, 3, 3, 0, 'heavy', 5, 19),
    special: move(12, 4, 20, 40, 29, 9, 20, 0, 3, 0, 'heavy', 4, 21),
    ultOpener: OPENER,
  },
  gauge: null,
  parry: 'rewind',
  throwsWeapon: true,
  strikes: 'blade',
  ultRomaji: 'Mayonaka',
  ultKanji: '真夜中',
  ultMeaning: 'Midnight',
  },
  // Her blade still lands from 3.4 m and she holds that distance.
  style: { far: 3.1, close: 1.8, poke: 3.4, specialFrom: 3.6, specialTo: 8, rush: 0 },
  levels: {
    // Tamsin gets away from someone behind her more often than she guards: her blade reaches where they do not.
    normal: { lostGuard: 0.5, lostDash: 0.5 },
    hard: { comboShare: 0.75, turtle: 0.85, lostGuard: 0.3, lostDash: 0.7, restMax: 75 },
  },
};
