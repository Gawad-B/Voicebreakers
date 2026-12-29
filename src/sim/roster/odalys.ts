import { CHASE, combo, HAMMER, move, OPENER, ROUTES, SLAM, SPLAT, type Entry } from './make';

export const ODALYS: Entry = {
  def: {
    id: 'odalys',
    name: 'Odalys Brine',
    title: 'Street Organist',
    maxHp: 1050,
    runSpeed: 6.3,
    routes: ROUTES,
    combos: [
      combo('Prelude', 'light light heavy'),
      combo('Two-Step', 'light light light special dash heavy heavy'),
      combo('Rising Scale', 'light light light light jump light light heavy'),
      combo('Off-Beat', 'heavy light light heavy light light heavy'),
      combo('Encore', 'heavy heavy heavy jump light light heavy'),
      combo('Wall of Sound', 'light heavy special dash heavy light light', 'wall'),
    ],
    moves: {
      // All on the ground strike after 10 to 13 ticks and can be cancelled 1 or 2 ticks later: pressed with the beat a string lands
      // a beat apart, hammered it runs ahead of it. The long hitstun is what lets a blow that waits for the beat still connect.
      light1: move(10, 3, 20, 23, 27, 2.1, 65, 1.1, 1.2, 0, 'light', 4, 12),
      light2: move(10, 3, 21, 23, 28, 2.1, 65, 1.1, 1.4, 0, 'light', 4, 12),
      light3: move(11, 4, 22, 30, 30, 2.1, 90, 1.1, 2.4, 0, 'heavy', 4, 13),
      light4: move(12, 5, 26, 46, 40, 2.2, 70, 1.3, 2, 10, 'launch', 5, 17, CHASE),
      heavy1: move(11, 4, 22, 40, 29, 2.1, 80, 1.4, 2, 0, 'heavy', 4, 13),
      heavy2: move(11, 4, 23, 44, 30, 2.1, 80, 1.4, 2.5, 0, 'heavy', 4, 13),
      heavy3: move(13, 5, 29, 52, 40, 2.2, 70, 1.5, 2, 11, 'launch', 5, 19, CHASE),
      smash: move(12, 5, 28, 54, 40, 2.2, 65, 1.6, 12, 4, 'launch', 5, 18, SPLAT),
      hammer: move(12, 4, 28, 54, 40, 2.1, 65, 1.3, 1.5, 0, 'launch', 5, 19, HAMMER),
      air1: move(7, 3, 13, 22, 22, 2, 95, 0.7, 1, 0, 'light', 3, 11),
      air2: move(7, 3, 13, 22, 22, 2, 95, 0.7, 1, 0, 'light', 3, 11),
      air3: move(8, 4, 15, 26, 24, 2.1, 95, 0.7, 1, 0, 'heavy', 3, 13),
      slam: move(10, 10, 20, 52, 28, 2.1, 90, 0, 3, -14, 'heavy', 4, undefined, SLAM),
      dash: move(8, 6, 20, 32, 27, 2.2, 60, 2.5, 4, 0, 'heavy', 4, 15),
      dashHeavy: move(11, 5, 25, 48, 35, 2.3, 50, 3, 3, 0, 'heavy', 5, 19),
      // The chord, all round; with every pipe lit the full chord takes its place.
      special: move(18, 4, 24, 45, 34, 2.6, 180, 0, 8, 0, 'heavy', 4, 20),
      blast: move(18, 6, 30, 95, 44, 4.5, 180, 0, 8, 10, 'launch', 5),
      ultOpener: OPENER,
    },
    gauge: 'pipes',
    parry: 'pipes',
    throwsWeapon: false,
    strikes: 'fist',
    ultRomaji: 'Merodi',
    ultKanji: 'メロディー',
    ultMeaning: 'Melody',
  },
  // Always forward. The chord is sent by their own plan, never as a shot from range.
  style: { far: 1.3, close: 0, poke: 2.9, specialFrom: Infinity, specialTo: 0, rush: 0.035 },
  levels: {
    // Their moves are slow to come out for an arm this short, so they are at them again sooner than others.
    normal: { comboShare: 0.5, combos: 4, restMin: 8, restMax: 35, sidestep: 0.5, roll: 0.35, hop: 0.25, pace: 1, patience: 40, punish: 0.75 },
  },
};
