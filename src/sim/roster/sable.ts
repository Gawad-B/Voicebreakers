import { CHASE, combo, HAMMER, move, OPENER, ROUTES, SLAM, SPLAT, type Entry } from './make';

export const SABLE: Entry = {
  def: {
    id: 'sable',
    name: 'Sable Orrin',
    title: 'Rain Warden',
    maxHp: 1000,
    runSpeed: 6.6,
    routes: ROUTES,
    combos: [
      combo('Drizzle', 'light light heavy'),
      combo('Overcast', 'heavy heavy light heavy'),
      combo('Cloudburst', 'special heavy heavy heavy'),
      combo('Long Reach', 'heavy light light heavy light light heavy'),
      combo('Flood Mark', 'heavy heavy heavy jump light light heavy'),
      combo('Storm Drain', 'light heavy special dash heavy', 'wall'),
    ],
    moves: {
      // Long thrusts. The second and third lunge a little farther than a blow pushes, so a string begun at the very end of
      // the umbrella stays on the tip for a few blows, and a hand that hammers drifts inside it. The recovery written here
      // is the one of a miss.
      light1: move(10, 3, 22, 28, 25, 2.7, 45, 0.5, 5, 0, 'light', 4, 14),
      light2: move(10, 3, 22, 30, 26, 2.7, 45, 0.75, 5, 0, 'light', 4, 14),
      light3: move(11, 3, 24, 40, 30, 2.7, 45, 0.75, 5, 0, 'heavy', 4, 14),
      // The end of the light string: no launch, a push out to the end of the umbrella.
      light4: move(14, 3, 28, 58, 30, 2.7, 45, 0.3, 13, 0, 'heavy', 5),
      // Upward, in a narrow arc: nobody up there reaches them while it is out.
      heavy1: move(11, 7, 23, 56, 30, 2.6, 35, 1.1, 4, 0, 'heavy', 4, 14, { antiAir: true }),
      heavy2: move(13, 3, 31, 58, 35, 2.7, 45, 0.55, 5, 0, 'heavy', 4, 14),
      heavy3: move(16, 3, 30, 66, 40, 2.7, 45, 0.6, 2, 11, 'launch', 5, 23, CHASE),
      smash: move(14, 3, 28, 58, 40, 2.7, 45, 0.6, 12, 4, 'launch', 5, 20, SPLAT),
      hammer: move(15, 3, 28, 66, 40, 2.7, 55, 0.6, 1.5, 0, 'launch', 5, 23, HAMMER),
      air1: move(7, 3, 14, 26, 23, 2.5, 80, 0.6, 1, 0, 'light', 3, 11),
      air2: move(7, 3, 14, 26, 23, 2.5, 80, 0.6, 1, 0, 'light', 3, 11),
      air3: move(8, 3, 16, 32, 24, 2.6, 80, 0.6, 1, 0, 'heavy', 3, 13),
      slam: move(10, 10, 22, 50, 27, 2.5, 80, 0, 3, -14, 'heavy', 4, undefined, SLAM),
      dash: move(9, 4, 24, 42, 29, 2.7, 45, 2.2, 4, 0, 'heavy', 4, 16),
      dashHeavy: move(13, 3, 28, 56, 36, 2.7, 40, 2.4, 3, 0, 'heavy', 5, 21),
      // No blow of the hand: the wave runs off along the floor when the startup is over, and the foe it meets stands and
      // reels long. It leads nowhere before it is over, so what is pressed for after it waits until it can reach.
      special: move(12, 1, 16, 70, 50, 9, 20, 0, 0.5, 0, 'heavy', 4, 30),
      ultOpener: OPENER,
    },
    gauge: 'wave',
    parry: 'flood',
    throwsWeapon: false,
    strikes: 'blade',
    ultRomaji: 'Arashi',
    ultKanji: '嵐',
    ultMeaning: 'Storm',
  },
  // Holds them at the end of the umbrella; giving ground inside it is their own plan, which easy does not have.
  style: { far: 2.9, close: 0, poke: 3, specialFrom: 4, specialTo: 8, rush: 0 },
  levels: {
    normal: { grab: 0.45, special: 0.25 },
    hard: { grab: 0.6 },
  },
};
