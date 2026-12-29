import { CHASE, combo, HAMMER, move, OPENER, ROUTES, SLAM, SPLAT, type Entry } from './make';

export const NELL: Entry = {
  def: {
    id: 'nell',
    name: 'Nell Thimble',
    title: 'Shadow Puppeteer',
    maxHp: 900,
    runSpeed: 7,
    slips: 5,
    routes: ROUTES,
    combos: [
      combo('First Act', 'light light heavy'),
      combo('Quick Change', 'light light light light jump light light light heavy'),
      combo('Trapdoor', 'heavy heavy heavy jump light light heavy'),
      combo('Understudy', 'dash heavy light light light jump light light heavy'),
      combo('Full House', 'light light light heavy jump light light light heavy'),
      combo('Safety Curtain', 'heavy light heavy dash heavy light light', 'wall'),
    ],
    moves: {
      light1: move(6, 3, 15, 22, 21, 2.1, 65, 1.3, 1.2, 0, 'light', 4, 10),
      light2: move(6, 3, 16, 22, 23, 2.1, 65, 1.3, 1.4, 0, 'light', 4, 11),
      // The two puppets swung across. It holds long enough to change places out of it.
      light3: move(8, 4, 19, 30, 32, 2.2, 110, 1.2, 2.2, 0, 'heavy', 4, 13),
      light4: move(11, 5, 24, 44, 40, 2.2, 70, 1.4, 2, 10, 'launch', 5, 15, CHASE),
      heavy1: move(11, 4, 21, 38, 27, 2.2, 70, 1.5, 2, 0, 'heavy', 4, 17),
      heavy2: move(11, 4, 22, 42, 29, 2.2, 70, 1.5, 2.5, 0, 'heavy', 4, 17),
      heavy3: move(15, 5, 28, 50, 40, 2.3, 70, 1.6, 2, 11, 'launch', 5, 22, CHASE),
      smash: move(12, 5, 26, 50, 40, 2.3, 65, 1.6, 12, 4, 'launch', 5, 19, SPLAT),
      hammer: move(13, 4, 26, 52, 40, 2.2, 60, 1.3, 1.5, 0, 'launch', 5, 22, HAMMER),
      air1: move(5, 3, 11, 21, 21, 2.1, 95, 0.8, 1, 0, 'light', 3, 9),
      air2: move(5, 3, 11, 20, 21, 2.1, 95, 0.8, 1, 0, 'light', 3, 9),
      air3: move(7, 4, 13, 24, 23, 2.2, 95, 0.8, 1, 0, 'heavy', 3, 11),
      slam: move(9, 10, 18, 42, 26, 2.1, 90, 0, 3, -14, 'heavy', 4, undefined, SLAM),
      dash: move(7, 6, 18, 32, 26, 2.2, 60, 2.5, 4, 0, 'heavy', 4, 14),
      dashHeavy: move(11, 5, 24, 46, 34, 2.3, 50, 3, 3, 0, 'heavy', 5, 19),
      // No blow: she leaves the double, or changes places with it, when the startup is over.
      special: move(5, 1, 10, 0, 0, 0, 0, 0, 0, 0, 'light', 0),
      ultOpener: OPENER,
    },
    gauge: 'double',
    parry: 'swap',
    throwsWeapon: false,
    strikes: 'blade',
    ultRomaji: 'Maboroshi',
    ultKanji: '幻',
    ultMeaning: 'Phantom',
  },
  // She comes in close to strike; the double is laid and used by her own plan, never as a shot from range.
  style: { far: 1.8, close: 0, poke: 2.8, specialFrom: Infinity, specialTo: 0, rush: 0.012 },
  levels: {
    // Her blows are small, so she has to get many in: she strikes again sooner than others and seldom lets a string go.
    normal: { comboShare: 0.6, combos: 4, drop: 0.01, restMin: 5, restMax: 26 },
  },
};
