// Plays the same matches of Tamsin and Juno on two copies of the simulation and compares them tick for tick.
// Usage: node tests/probes/same-match.mjs <folder> <folder> [event to leave out ...]     Prints the first difference, or "same".
// Any two folders laid out like src/sim will do, such as a saved copy and src/sim. Both are played with the present src/core.
// An event that only the newer of the two says has to be left out, or it is the first difference.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const [first, second, ...without] = process.argv.slice(2);
const folders = [first, second].map((folder) => folder && resolve(folder));
if (!folders.every((folder) => folder && existsSync(`${folder}/match.ts`) && existsSync(`${folder}/cpu.ts`))) {
  console.error('Usage: node tests/probes/same-match.mjs <folder> <folder> [event to leave out ...]\nEach folder has to hold a simulation, as src/sim does.');
  process.exit(2);
}

const core = fileURLToPath(new URL('../../src/core/', import.meta.url));
const vite = await createServer({
  cacheDir: 'node_modules/.vite-probe', optimizeDeps: { noDiscovery: true, include: [] },
  resolve: { alias: [{ find: /^(?:\.\.\/)+core\/(.*)$/, replacement: `${core}$1` }] },
  server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error',
});
const load = async (dir) => ({
  ...(await vite.ssrLoadModule(`${dir}/match.ts`)),
  ...(await vite.ssrLoadModule(`${dir}/cpu.ts`)),
});
const sides = [await load(folders[0]), await load(folders[1])];

const BUTTONS = ['jump', 'attack', 'heavy', 'special', 'dash', 'guard', 'slip', 'ult'];
const frame = () => ({ moveX: 0, moveZ: 0, jump: false, attack: false, heavy: false, special: false, dash: false, guard: false, slip: false, ult: false });
const random = (seed) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** Buttons held for random stretches, the stick often toward the foe so that the two meet. */
function mash(seed) {
  const r = random(seed);
  const held = frame();
  return (m, k, out) => {
    const me = m.fighters[k];
    const foe = m.fighters[1 - k];
    if (r() < 0.12) {
      const d = Math.hypot(foe.x - me.x, foe.z - me.z) || 1;
      const pick = r();
      const yaw = r() * Math.PI * 2;
      held.moveX = pick < 0.5 ? (foe.x - me.x) / d : pick < 0.7 ? Math.sin(yaw) : 0;
      held.moveZ = pick < 0.5 ? (foe.z - me.z) / d : pick < 0.7 ? Math.cos(yaw) : 0;
    }
    for (const b of BUTTONS) {
      if (held[b]) held[b] = r() > (b === 'guard' || b === 'ult' ? 0.05 : 0.4);
      else held[b] = r() < (b === 'attack' ? 0.1 : b === 'ult' ? 0.01 : 0.03);
    }
    Object.assign(out, held);
  };
}

const FIGHTER = ['x', 'y', 'z', 'facing', 'hp', 'meter', 'guardStamina', 'heat', 'overheat', 'slips', 'action', 'actionTick', 'move', 'comboHits', 'specialCooldown', 'invulnerable'];
const MATCH = ['phase', 'phaseTick', 'timer', 'hitStop', 'round', 'winner'];
const SHOT = ['x', 'y', 'z', 'owner', 'returning'];

function seen(m, events) {
  return JSON.stringify([
    MATCH.map((k) => m[k]),
    m.fighters.map((f) => FIGHTER.map((k) => f[k])),
    m.projectiles.map((p) => SHOT.map((k) => p[k])),
    events.filter((e) => !without.includes(e.type)),
  ]);
}

const tally = {};
let ticks = 0;
function play(label, ids, kinds, seed) {
  const power = kinds.map((k) => (k === 'mash' ? 1 : sides[0].cpuPower(k)));
  const games = sides.map((side) => {
    const m = side.createMatch({ fighters: ids, controllers: kinds.map((k) => (k === 'mash' ? 'human' : 'cpu')), roundsToWin: 2, roundSeconds: 60, seed, power });
    const who = kinds.map((kind, k) => {
      if (kind === 'mash') return mash(seed * 31 + k);
      const brain = side.createCpu(kind, seed * (k ? 13 : 7) + k);
      return (s, i, out) => side.cpuInput(brain, s, i, out);
    });
    return { side, m, who, inputs: [frame(), frame()], signal: random(seed * 17 + 3) };
  });
  for (let t = 0; t < 60 * 600 && games[0].m.phase !== 'matchEnd'; t++) {
    const [was, now] = games.map((g) => {
      for (let k = 0; k < 2; k++) g.who[k](g.m, k, g.inputs[k]);
      const roll = g.signal();
      const signal = g.m.phase === 'ultWindow' ? { sign: roll < 0.02, shout: roll > 0.98, shoutPower: 0.7 } : null;
      return seen(g.m, g.side.stepMatch(g.m, g.inputs, signal));
    });
    ticks++;
    if (was !== now) {
      console.log(`DIFFERENT in ${label} (${ids}, ${kinds}, seed ${seed}) at tick ${t}\n first:  ${was}\n second: ${now}`);
      return false;
    }
    for (const e of JSON.parse(now)[3]) tally[e.type] = (tally[e.type] ?? 0) + 1;
  }
  tally.matches = (tally.matches ?? 0) + 1;
  if (games[0].m.phase !== 'matchEnd') tally.unfinished = (tally.unfinished ?? 0) + 1;
  return true;
}

const PAIRS = [['tamsin', 'juno'], ['juno', 'tamsin'], ['tamsin', 'tamsin'], ['juno', 'juno']];
const LEVELS = ['easy', 'normal', 'hard'];
let same = true;
// 40 matches of computer against computer: every level with every pair, and levels against each other.
for (let n = 0; same && n < 40; n++) {
  const a = LEVELS[n % 3];
  const b = n < 24 ? a : LEVELS[(n + 1) % 3];
  same = play(`computer ${n}`, PAIRS[n % 4], n % 8 < 4 ? [a, b] : [b, a], 100 + n);
}
for (let n = 0; same && n < 20; n++) {
  const kinds = n < 10 ? ['mash', 'mash'] : n % 2 ? ['mash', LEVELS[n % 3]] : [LEVELS[n % 3], 'mash'];
  same = play(`buttons ${n}`, PAIRS[(n >> 1) % 4], kinds, 500 + n);
}
if (same) {
  console.log(`${tally.matches} matches (${tally.unfinished ?? 0} cut off), ${ticks} ticks`);
  console.log(['hit', 'guarded', 'perfectGuard', 'thrown', 'slip', 'roll', 'sidestep', 'ultDamage', 'overheatStart', 'overheatEnd', 'roundLost', 'ko', 'timeUp'].map((k) => `${k} ${tally[k] ?? 0}`).join(', '));
  console.log('same');
} else process.exitCode = 1;
await vite.close();
