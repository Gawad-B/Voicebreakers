import { CHASE, combo, HAMMER, move, OPENER, ROUTES, SLAM, SPLAT, type Entry } from './make';

export const IBO: Entry = {
  def: {
  id: 'ibo',
  name: 'Ibo Marrow',
  title: 'Orchard Keeper',
  maxHp: 1200,
  runSpeed: 5.6,
  // Three blows to a string: there is no fourth light and no third one in the air. With the root back in the arm he is on again.
  routes: { ...ROUTES, light3: { heavy: 'hammer' }, special: { light: 'light1', heavy: 'heavy1' }, air2: { light: 'slam', heavy: 'slam' } },
  combos: [
    combo('First Furrow', 'light heavy light'),
    combo('Grafting', 'special light light heavy'),
    combo('Windfall', 'light light light jump light heavy'),
    combo('Deep Roots', 'heavy heavy heavy jump light light heavy'),
    combo('Harvest Home', 'dash heavy light light jump light light heavy'),
    combo('Garden Wall', 'heavy light heavy dash heavy', 'wall'),
  ],
  moves: {
    light1: move(12, 4, 29, 29, 28, 2.2, 65, 0.9, 1.2, 0, 'light', 3, 16),
    light2: move(12, 4, 30, 29, 28, 2.2, 65, 0.9, 1.2, 0, 'light', 3, 16),
    light3: move(13, 5, 40, 42, 42, 2.3, 70, 1.2, 1.5, 9.5, 'launch', 4, 19, CHASE),
    heavy1: move(16, 5, 36, 54, 34, 2.4, 70, 1.3, 1.5, 0, 'heavy', 5, 17),
    heavy2: move(16, 5, 34, 66, 36, 2.4, 70, 1.4, 1.5, 0, 'heavy', 5, 18),
    heavy3: move(20, 5, 38, 85, 42, 2.5, 70, 1.5, 2, 11, 'launch', 5, 27, CHASE),
    smash: move(16, 5, 36, 75, 42, 2.5, 65, 1.6, 12, 4, 'launch', 5, 23, SPLAT),
    hammer: move(18, 4, 36, 72, 42, 2.3, 60, 1.2, 1.5, 0, 'launch', 5, 26, HAMMER),
    air1: move(9, 3, 16, 24, 24, 2.2, 90, 0.6, 1, 0, 'light', 3, 13),
    air2: move(9, 3, 16, 24, 24, 2.2, 90, 0.6, 1, 0, 'light', 3, 13),
    slam: move(12, 10, 26, 78, 30, 2.2, 90, 0, 3, -14, 'heavy', 4, undefined, SLAM),
    dash: move(11, 6, 32, 44, 32, 2.3, 60, 2.5, 4, 0, 'heavy', 4, 18),
    dashHeavy: move(14, 5, 34, 64, 40, 2.4, 50, 3, 3, 0, 'heavy', 5, 23),
    // The long root. It is as long as the whole way out and back, and cut short when the root is back sooner.
    special: move(16, 4, 46, 55, 44, 2.2, 20, 0, 0, 0, 'heavy', 6, 62),
    ultOpener: OPENER,
  },
  gauge: 'seeds',
  parry: 'seed',
  grab: { reach: 1.8, damage: 120 },
  throwsWeapon: false,
  strikes: 'fist',
  ultRomaji: 'Minori',
  ultKanji: '実り',
  ultMeaning: 'Harvest',
  },
  // He walks in and stays close, where his arms and his throw are.
  style: { far: 1.4, close: 0, poke: 2.8, specialFrom: 2.5, specialTo: 5.3, rush: 0.008 },
  levels: {
    easy: { grab: 0.15, breakOut: 0.1 },
    // Slow to begin: he waits longer between strings than others and has a taught one less often.
    normal: { grab: 0.45, grabBlocked: 0.25, special: 0.35, comboShare: 0.35, punish: 0.4, restMin: 18, restMax: 42, guard: 0.5 },
    hard: { grab: 0.75, grabBlocked: 0.5, special: 0.55 },
  },
};
