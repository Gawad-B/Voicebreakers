// Plays the taught combos without graphics. Usage: node tests/probes/combos.mjs [name part] [-v] [--gap m] [--wall m]
// Without --gap each is tried from 0.95 m and from the farthest distance at which its first move hits.
import { createServer } from 'vite';
const vite = await createServer({ cacheDir: 'node_modules/.vite-probe', optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
const { createMatch, stepMatch } = await vite.ssrLoadModule('/src/sim/match.ts');
const { FIGHTERS } = await vite.ssrLoadModule('/src/sim/fighters.ts');
const { recipeMoves, newRecipeRun, stepRecipe } = await vite.ssrLoadModule('/src/sim/recipe.ts');
const args = process.argv.slice(2), verbose = args.includes('-v');
const flag = (name, or) => (args.includes(name) ? Number(args[args.indexOf(name) + 1]) : or);
const part = args.find((a, k) => !a.startsWith('-') && !args[k - 1]?.startsWith('--')) ?? '';
const frame = () => ({ moveX: 0, moveZ: 0, jump: false, attack: false, heavy: false, special: false, dash: false, guard: false, slip: false, ult: false });

function stage(a, b, recipe, gap, wall) {
  const s = createMatch({ fighters: [a, b], controllers: ['human', 'human'], roundsToWin: 2, roundSeconds: 90, seed: 1 });
  for (let k = 0; k < 90; k++) stepMatch(s, [frame(), frame()], null);
  const [me, foe] = s.fighters;
  me.x = foe.x = 0;
  const z = recipe.wall ? 17 - wall : gap / 2;
  foe.z = z; me.z = z - gap; me.facing = 0; foe.facing = Math.PI;
  if (recipe.hot) { me.overheat = 600; me.heat = 100; }
  return s;
}

function play(a, b, recipe, gap, wall, log) {
  const s = stage(a, b, recipe, gap, wall), run = newRecipeRun(recipe), inputs = [frame(), frame()], hits = [], lines = [];
  const [me, foe] = s.fighters;
  let result = 'going', free = 0, gaps = 0, end = 0;
  for (let k = 0; k < 900 && result === 'going'; k++) {
    result = stepRecipe(run, s, 0, inputs[0]);
    if (result !== 'going') break;
    // Guard held from the first hit on: any free tick would raise it.
    if (hits.length) inputs[1].guard = true;
    const events = stepMatch(s, inputs, null);
    for (const e of events) if (e.type === 'hit') hits.push(e.move);
    if (events.some((e) => e.type === 'guarded' || e.type === 'perfectGuard')) free++;
    if (hits.length && !['hit', 'launched', 'splat', 'stagger'].includes(foe.action)) free++;
    if (log) {
      const i = inputs[0], pressed = ['attack', 'heavy', 'jump', 'dash', 'special'].filter((n) => i[n]).join(' ');
      const ev = events.map((e) => e.type + (e.move ? `:${e.move}` : '')).join(' ');
      lines.push(`${String(s.tick - 90).padStart(3)} me ${me.action} ${me.move ?? ''} t${me.actionTick} y${me.y.toFixed(2)} | foe ${foe.action} t${foe.actionTick} y${foe.y.toFixed(2)} vy${foe.vy.toFixed(1)} | d${Math.hypot(foe.x - me.x, foe.z - me.z).toFixed(2)} step ${run.step} ${pressed} ${ev}`);
    }
  }
  return { result, hits, free, damage: Math.round(foe.maxHp - foe.hp), lines };
}

function farthest(a, b, recipe, wall) {
  const first = recipeMoves(FIGHTERS[a], recipe)[0];
  let best = 0.95;
  for (let k = 20; k < 240; k++) {
    const gap = k / 20;
    if (play(a, b, { ...recipe, steps: recipe.steps.slice(0, 1) }, gap, wall).hits[0] !== first) break;
    best = gap;
  }
  return best;
}

for (const a of ['tamsin', 'juno']) {
  for (const recipe of FIGHTERS[a].combos) {
    if (!recipe.name.includes(part)) continue;
    const want = recipeMoves(FIGHTERS[a], recipe);
    const cells = [];
    for (const b of ['tamsin', 'juno']) {
      const wall = flag('--wall', recipe.wall ? 2 : 0);
      const gaps = flag('--gap', 0) ? [flag('--gap', 0)] : [0.95, farthest(a, b, recipe, wall)];
      for (const gap of gaps) {
        for (const w of recipe.wall && !args.includes('--wall') ? [1, 2, 3] : [wall]) {
          const r = play(a, b, recipe, gap, w, verbose);
          const seen = r.hits.filter((m, k) => !(m === 'special' && r.hits.indexOf('special') < k));
          const ok = r.result === 'done' && r.free === 0 && seen.join() === want.join();
          cells.push(`${b[0]}@${gap}${recipe.wall ? `/w${w}` : ''}:${ok ? r.damage : `FAIL(${r.result} free ${r.free} ${r.hits.join(',')})`}`);
          if (verbose) console.log(r.lines.join('\n'));
        }
      }
    }
    console.log(`${a} ${recipe.name} [${want.join(' ')}]\n    ${cells.join('  ')}`);
  }
}
await vite.close();
