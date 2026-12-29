import { CHASE, combo, HAMMER, move, OPENER, ROUTES, SLAM, SPLAT, type Entry } from './make';

export const TAVI: Entry = {
  def: {
    id: 'tavi',
    name: 'Tavi Fenn',
    title: 'Express Courier',
    maxHp: 850,
    runSpeed: 8.2,
    routes: ROUTES,
    combos: [
      combo('Same Day', 'light light heavy'),
      combo('Return to Sender', 'special light light light heavy jump light light heavy'),
      combo('Signed For', 'light light light heavy light light light light heavy'),
      combo('Second Attempt', 'heavy heavy light heavy jump light light heavy'),
      combo('Fragile', 'light light light light jump light light light heavy'),
      combo('Doorstep', 'light heavy dash heavy light light special', 'wall'),
    ],
    moves: {
      // Many small quick kicks, and the satchel on the end.
      light1: move(5, 3, 14, 30, 20, 1.9, 65, 1.3, 1, 0, 'light', 3, 9),
      light2: move(5, 3, 14, 30, 21, 1.9, 65, 1.3, 1.1, 0, 'light', 3, 9),
      light3: move(6, 3, 16, 32, 27, 1.9, 70, 1.3, 1.4, 0, 'light', 3, 10),
      light4: move(10, 5, 24, 62, 40, 2, 70, 1.4, 2, 10, 'launch', 5, 14, CHASE),
      heavy1: move(10, 4, 22, 50, 26, 2, 70, 1.5, 2, 0, 'heavy', 4, 16),
      heavy2: move(10, 4, 22, 54, 30, 2, 70, 1.5, 2.5, 0, 'heavy', 4, 16),
      heavy3: move(14, 5, 28, 62, 40, 2.1, 70, 1.6, 2, 11, 'launch', 5, 21, CHASE),
      smash: move(11, 5, 26, 66, 40, 2.1, 65, 1.6, 12, 4, 'launch', 5, 18, SPLAT),
      hammer: move(12, 4, 26, 66, 40, 2, 60, 1.3, 1.5, 0, 'launch', 5, 21, HAMMER),
      air1: move(5, 3, 11, 30, 21, 1.9, 95, 0.8, 1, 0, 'light', 3, 9),
      air2: move(5, 3, 11, 30, 21, 1.9, 95, 0.8, 1, 0, 'light', 3, 9),
      air3: move(7, 4, 13, 36, 23, 2, 95, 0.8, 1, 0, 'heavy', 3, 11),
      slam: move(9, 10, 18, 54, 26, 1.9, 90, 0, 3, -14, 'heavy', 4, undefined, SLAM),
      dash: move(7, 6, 18, 40, 26, 2, 60, 2.5, 4, 0, 'heavy', 4, 14),
      dashHeavy: move(10, 5, 24, 56, 34, 2.1, 50, 3, 3, 0, 'heavy', 5, 19),
      // Through Train: its rule carries them there. It holds 6 ticks longer than a heavy blow, and nothing cancels it.
      special: { ...move(12, 2, 28, 55, 32, 1.9, 60, 0, 1, 0, 'heavy', 5, 99), guardstun: 8 },
      ultOpener: OPENER,
    },
    gauge: 'pace',
    parry: 'pace',
    throwsWeapon: false,
    strikes: 'fist',
    ultRomaji: 'Supido',
    ultKanji: 'スピード',
    ultMeaning: 'Speed',
  },
  // In close to kick; the train is sent by their own plan, never as a plain shot from range.
  style: { far: 1.5, close: 0, poke: 2.6, specialFrom: Infinity, specialTo: 6, rush: 0.03 },
  levels: {
    // Small blows: they have to strike often.
    normal: { comboShare: 0.9, combos: 6, drop: 0, lateMax: 4, guard: 0.75, wakeGuard: 0.2, meet: 0.8, breakOut: 0.5, recoverGuard: 0.5, restMin: 4, restMax: 24, punish: 0.8, grab: 0.55, grabBlocked: 0.3 },
    hard: { restMin: 6, restMax: 30 },
  },
};
