// Plays matches without graphics and reports how fair, long and varied they are.
// Usage: node tests/probes/balance.mjs [--moves] [--n 60]     Runs in a few seconds.
//   --bars 1  --rounds 1  --clock 0   health bars, rounds to win and seconds a round (0: none); the game's own are 2, 2 and 90
//   --only length --n 40   computer against computer per level, every fighter in turn: how long, on time, slips; with --clock 0, whether all finish
//   --only pairs --fighter ibo,quill   computer against computer on normal, these against everyone, and the player as each of them
//   --only computers  or  people   the two halves of `pairs` by themselves: all fighters of either at once take too long for one job
//   --team --n 100   two against two on normal (--levels for others): length, first seat, changes a round, how many were hit within a second
//   --style juno.rush=0.05   --only mirror,player,ladder   --levels normal,hard   --set normal.guard=0.5,hard.slip=1   --watch normal:tamsin (player as Tamsin against normal, as text)
// "player" is a model of a casual person: walks in, mashes attack (one press in six heavy), reacts late, guards a
// little, slips out of one combo in three, and gets the sign and shout right seven times out of ten.
import { createServer } from 'vite';
const vite = await createServer({ cacheDir: 'node_modules/.vite-probe', optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
const { createMatch, stepMatch } = await vite.ssrLoadModule('/src/sim/match.ts');
const { createCpu, cpuInput } = await vite.ssrLoadModule('/src/sim/cpu.ts');
const args = process.argv.slice(2), moves = args.includes('--moves'), N = Number(args[args.indexOf('--n') + 1]) || 60;
const { FIGHTERS } = await vite.ssrLoadModule('/src/sim/fighters.ts');
const IDS = Object.keys(FIGHTERS);
const { recipeMoves } = await vite.ssrLoadModule('/src/sim/recipe.ts');
const COMBOS = Object.fromEntries(Object.values(FIGHTERS).map((f) => [f.id, f.combos.map((c) => ({ name: c.name, moves: recipeMoves(f, c).join() }))]));
const { profileOf, STYLES } = await vite.ssrLoadModule('/src/sim/cpu-profile.ts');
const value = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : '');
for (const set of value('--set').split(',').filter(Boolean)) {
  const [path, v] = set.split('='), [level, key, id] = path.split('.');
  for (const f of id ? [id] : IDS) profileOf(level, f)[key] = Number(v);
}
for (const set of value('--style').split(',').filter(Boolean)) {
  const [path, v] = set.split('='), [id, key] = path.split('.');
  STYLES[id][key] = Number(v);
}
// Ticks to the nearest beat of the fight, 156 a minute, counted from the round's first tick; negative before it.
const BEAT = 3600 / 156, beatAt = (t) => Math.round(Math.round(t / BEAT) * BEAT - t);
const frame = () => ({ moveX: 0, moveZ: 0, jump: false, attack: false, heavy: false, special: false, dash: false, guard: false, slip: false, ult: false, tag: false });
const random = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

function person(seed) {
  const r = random(seed); let press = 0, guardFor = 0, side = 1, seen = 0, plan = null, want = 0;
  const signal = { sign: false, shout: false, shoutPower: 0 };
  // The combo on them: how far it is, whether they mean to get out of this one, and when they press for it.
  let taken = 0, out2 = null, slipAt = -1;
  const reeling = (f) => f.action === 'hit' || f.action === 'launched' || f.action === 'splat';
  function slip(s, k) {
    const hits = s.fighters[1 - k].comboHits, me = s.fighters[k];
    if (hits === 0) { taken = 0; out2 = null; slipAt = -1; return false; }
    if (hits > taken) {
      taken = hits; out2 ??= r() < 1 / 3;
      if (out2 === true && hits >= 3 && me.slips >= 1 && slipAt < 0) slipAt = s.tick + 14 + Math.floor(r() * 13) - 1;
    }
    if (slipAt < 0 || s.tick < slipAt) return false;
    slipAt = -1; out2 = false; return reeling(me);
  }
  const person = {
    signal,
    input(s, k, out) {
      const press2 = slip(s, k);
      person.act(s, k, out);
      out.slip = press2;
    },
    act(s, k, out) {
      Object.assign(out, frame()); const me = s.fighters[k], foe = s.fighters[1 - k];
      if (s.phase === 'ultWindow' && s.ult.owner === k) {
        plan ??= r() < 0.7 ? { sign: 70 + r() * 80, shout: 110 + r() * 140, power: 0.4 + r() * 0.5 } : { hold: 200 + r() * 60 };
        signal.sign = plan.sign !== undefined && s.phaseTick > plan.sign; signal.shout = plan.shout !== undefined && s.phaseTick > plan.shout; signal.shoutPower = plan.power ?? 0;
        out.ult = plan.hold !== undefined && s.phaseTick > plan.hold; return;
      }
      plan = null; signal.sign = signal.shout = false;
      if (s.phase !== 'fight' && s.phase !== 'ultOpener') return;
      const dx = foe.x - me.x, dz = foe.z - me.z, d = Math.hypot(dx, dz) || 1;
      if (r() < 0.01) side = -side;
      const incoming = foe.action === 'attack' ? ++seen : (seen = 0);
      if (incoming === 16 && r() < 0.35) guardFor = 20 + r() * 25;
      if (s.phase === 'ultOpener' && s.ult.owner !== k) { if (incoming === 18) want = r() < 0.45 ? 1 : 0; if (want === 1 && incoming >= 20) { out.dash = true; out.moveX = dz / d; out.moveZ = -dx / d; want = 0; } return; }
      if (guardFor > 0) { guardFor--; out.guard = true; return; }
      const toward = d > 1.8 ? 1 : 0; out.moveX = (dx / d) * toward + (dz / d) * side * 0.4; out.moveZ = (dz / d) * toward - (dx / d) * side * 0.4;
      const len = Math.hypot(out.moveX, out.moveZ); if (len > 1) { out.moveX /= len; out.moveZ /= len; }
      if (me.meter >= 100 && r() < 0.02) out.ult = true;
      if (press > 0) press--; else if (d < 3.2) { if (r() < 1 / 6) out.heavy = true; else out.attack = true; press = 7 + r() * 9; }
      if (d > 2 && d < 7 && me.specialCooldown === 0 && r() < 0.015) out.special = true;
      if (d > 5 && r() < 0.012) out.dash = true;
      if (d > 2.5 && d < 5 && r() < 0.003) out.jump = true;
    },
  };
  return person;
}

const seats = (kind, seed) => { if (kind === 'player') return person(seed); const brain = createCpu(kind, seed); return { brain, input: (s, k, out) => cpuInput(brain, s, k, out) }; };
const number = (name, otherwise) => (args.includes(name) ? Number(value(name)) : otherwise);
const RULES = { healthBars: number('--bars', 2), roundsToWin: number('--rounds', 2), roundSeconds: number('--clock', 90) };
function play(ids, kinds, seed, tell, partners) {
  const m = createMatch({ partners, fighters: ids, controllers: kinds.map((k) => (k === 'player' ? 'human' : 'cpu')), ...RULES, seed, power: kinds.map((k) => (k === 'player' ? 1 : profileOf(k, 'tamsin').power)) });
  const who = [seats(kinds[0], seed * 7 + 1), seats(kinds[1], seed * 13 + 5)], inputs = [frame(), frame()], rounds = []; let began = 0, ticks = 0, onTime = false, limit = 0, full = [null, null];
  const by = ids.map(() => ({ swings: {}, hits: {}, damage: {}, blocked: 0, openers: 0, ults: 0, perfect: 0, hot: 0, slips: 0, taught: {}, big: 0, longest: 0 }));
  // Changes of fighters, and those hit within a second of one.
  const team = { changes: 0, punished: 0 }, changedAt = [null, null];
  // The blows of each side's unbroken combo, to tell which taught ones it held.
  const chain = [[], []];
  const close = (k) => {
    if (!chain[k].length) return;
    const got = chain[k].join(), best = COMBOS[ids[k]].filter((c) => `,${got},`.includes(`,${c.moves},`)).sort((a, b) => b.moves.length - a.moves.length)[0];
    by[k].longest = Math.max(by[k].longest, chain[k].length);
    if (best) { add(by[k].taught, best.name); if (best.moves.split(',').length >= 5) by[k].big++; }
    chain[k].length = 0;
  };
  const add = (o, k, v = 1) => { o[k] = (o[k] ?? 0) + v; };
  while (m.phase !== 'matchEnd' && limit++ < 60 * 1200) {
    for (let k = 0; k < 2; k++) {
      const b = who[k].brain, before = b?.striking, step = b?.run.step;
      who[k].input(m, k, inputs[k]);
      if (tell && b) {
        if (b.striking && !before) tell(m, k, `starts ${b.run.recipe.name || `light x${b.run.recipe.steps.length}`} (${b.run.recipe.steps.join(' ')})`);
        if (before && !b.striking) tell(m, k, `stops at step ${step}${b.blocked ? ', on a guard' : ''}`);
      }
    }
    const owner = m.ult?.owner, signal = m.phase === 'ultWindow' ? who[owner].signal ?? null : null;
    for (const e of stepMatch(m, inputs, signal, beatAt(m.tick + 1 - began))) {
      if (e.type === 'roundStart') began = m.tick;
      if (tell && !['swing', 'land', 'jump'].includes(e.type)) tell(m, e.who ?? e.by ?? 0, `${e.type} ${e.move ?? ''} ${e.damage ?? ''}`);
      if (e.type === 'swing') { add(by[e.who].swings, e.move); if (e.move === 'ultOpener') by[e.who].openers++; }
      if (e.type === 'hit') {
        add(by[e.by].hits, e.move); add(by[e.by].damage, e.move, e.damage);
        // The blade coming back is not a step of a recipe.
        if (!(e.move === 'special' && chain[e.by].includes('special'))) chain[e.by].push(e.move);
      }
      if (e.type === 'slip') by[e.who].slips++;
      if (e.type === 'tag') { team.changes++; changedAt[e.who] = m.tick; }
      if (e.type === 'hit' && changedAt[e.on] !== null) { if (m.tick - changedAt[e.on] <= 60) team.punished++; changedAt[e.on] = null; }
      if (e.type === 'overheatStart') by[e.who].hot++;
      if (e.type === 'guarded') { by[e.on].blocked++; add(by[e.by].damage, 'chip', e.damage); }
      if (e.type === 'perfectGuard') by[e.who].perfect++;
      if (e.type === 'ultDamage') { by[e.by].ults++; add(by[e.by].damage, 'ult', e.damage); }
      if (e.type === 'meterFull' && full[e.who] === null) { full[e.who] = ticks / 60; }
      // A round is over with a `roundLost` while the match goes on, and with a `roundEnd` when it decides it.
      if (e.type === 'timeUp') onTime = e.winner !== null;
      if (e.type === 'roundLost') { rounds.push({ s: ticks / 60, winner: e.who === null ? null : 1 - e.who, timeUp: e.onTime }); ticks = 0; }
      if (e.type === 'roundEnd') { rounds.push({ s: ticks / 60, winner: e.winner, timeUp: onTime }); ticks = 0; }
    }
    for (let k = 0; k < 2; k++) if (m.fighters[k].comboHits === 0) close(k);
    if (m.phase === 'fight') ticks++;
  }
  return { ids, kinds, by, rounds, length: m.tick / 60, winner: m.winner, full, team, finished: m.phase === 'matchEnd' };
}
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0), pct = (a, b) => `${b ? Math.round((100 * a) / b) : 0}%`, mid = (l) => [...l].sort((a, b) => a - b)[l.length >> 1] ?? 0;
/** Mean and longest match, the share of rounds that end on time, and slips a round of both. */
function lengths(games) {
  const rounds = games.flatMap((g) => g.rounds), slips = games.reduce((a, g) => a + g.by[0].slips + g.by[1].slips, 0);
  return `match ${(games.reduce((a, g) => a + g.length, 0) / games.length).toFixed(0)} s (longest ${Math.max(...games.map((g) => g.length)).toFixed(0)}), ` +
    `rounds on time ${pct(rounds.filter((r) => r.timeUp).length, rounds.length)}, slips ${(slips / 2 / rounds.length).toFixed(2)} a round each` +
    (games.some((g) => !g.finished) ? ', SOME DID NOT FINISH' : '');
}
function report(label, games, pickA) {
  const rounds = games.flatMap((g) => g.rounds), n = rounds.length;
  const A = games.map((g) => pickA(g)), wins = games.filter((g, i) => g.winner === A[i]).length;
  console.log(`${label}: ${pct(wins, games.length)} | round ${mid(rounds.map((r) => r.s)).toFixed(0)} s (90% under ${[...rounds.map((r) => r.s)].sort((a, b) => a - b)[Math.floor(n * 0.9)].toFixed(0)}), time-ups ${pct(rounds.filter((r) => r.timeUp).length, n)}, first full meter ${mid(games.flatMap((g) => g.full.filter((x) => x !== null))).toFixed(0)} s, ${lengths(games)}`);
  for (const f of IDS) {
    const mine = games.flatMap((g) => g.by.filter((_, k) => g.ids[k] === f)), foes = games.flatMap((g) => g.by.filter((_, k) => g.ids[k] !== f)); if (!mine.length) continue;
    const t = (fn) => mine.reduce((x, y) => x + fn(y), 0), hitsTaken = foes.reduce((x, y) => x + sum(y.hits), 0), blocked = t((x) => x.blocked);
    console.log(`    ${f.padEnd(6)} damage ${Math.round(t((x) => sum(x.damage)) / n)}, blocks ${pct(blocked, blocked + hitsTaken)} of what arrives, perfect ${(t((x) => x.perfect) / n).toFixed(1)}, openers ${(t((x) => x.openers) / n).toFixed(2)}, ultimates landed ${(t((x) => x.ults) / n).toFixed(2)}, overheats ${(t((x) => x.hot) / n).toFixed(1)} a round` +
      `\n           slips ${(t((x) => x.slips) / n).toFixed(2)}, taught combos ${(t((x) => sum(x.taught)) / n).toFixed(2)} (five hits or more ${(t((x) => x.big) / n).toFixed(2)}) a round, longest ${Math.max(...mine.map((x) => x.longest))}` +
      (moves ? `\n           ` + COMBOS[f].map((c) => `${c.name} ${(t((x) => x.taught[c.name] ?? 0) / n).toFixed(2)}`).join('  ') : '') +
      (moves ? `\n           ` + Object.keys(FIGHTERS[f].moves).map((k) => `${k} ${(t((x) => x.hits[k] ?? 0) / n).toFixed(1)}/${(t((x) => x.swings[k] ?? 0) / n).toFixed(1)}`).join('  ') : ''));
  }
}
const t0 = Date.now(), T = ['tamsin', 'juno'], J = ['juno', 'tamsin'], LEVELS = value('--levels') ? value('--levels').split(',') : ['easy', 'normal', 'hard'];
const only = value('--only') || 'mirror,player,ladder', watch = value('--watch');
const mirror = (d, n) => Array.from({ length: n }, (_, i) => play(i % 2 ? J : T, [d, d], 1000 + i));
const versus = (ids, d, n) => Array.from({ length: n }, (_, i) => play(ids, ['player', d], 3000 + i));
const ladder = (x, y, n) => Array.from({ length: n }, (_, i) => play(i % 4 < 2 ? T : J, i % 2 ? [y, x] : [x, y], 5000 + i));
// Each pairing from both seats. A share outside the first limits is marked; a fighter's own over all pairings has the second ones.
const PAIR_LIMITS = [0.4, 0.6], OWN_LIMITS = [0.43, 0.57];
const mark = (wins, n, [low, high]) => `${pct(wins, n)}${wins / n < low || wins / n > high ? ' !' : ''}`;
function pairs(who, n) {
  for (const a of who) {
    let won = 0, all = 0; const parts = [];
    for (const b of IDS) {
      if (a === b) continue;
      const games = Array.from({ length: n }, (_, i) => play(i % 2 ? [b, a] : [a, b], ['normal', 'normal'], 7000 + i));
      const wins = games.filter((g) => g.winner === g.ids.indexOf(a)).length;
      const rounds = games.flatMap((g) => g.rounds.map((r) => r.s));
      won += wins; all += n;
      parts.push(`${b} ${mark(wins, n, PAIR_LIMITS)} (${mid(rounds).toFixed(0)} s${games.some((g) => !g.finished) ? ', SOME DID NOT FINISH' : ''})`);
    }
    console.log(`${a.toUpperCase()} WINS, normal against normal: ${parts.join('  ')}  | over all ${mark(won, all, OWN_LIMITS)}`);
  }
}
// Four different fighters for each match, every one of them in turn in every place.
const four = (i) => { const r = random(11000 + i), left = [...IDS]; return Array.from({ length: 4 }, (_, k) => (k === 0 ? left.splice(i % IDS.length, 1) : left.splice(Math.floor(r() * left.length), 1))[0]); };
if (args.includes('--team')) {
  for (const d of value('--levels') ? LEVELS : ['normal']) {
    const games = Array.from({ length: N }, (_, i) => { const [a, b, c, e] = four(i); return play([a, b], [d, d], 11000 + i, undefined, [c, e]); });
    const rounds = games.flatMap((g) => g.rounds), changes = games.reduce((a, g) => a + g.team.changes, 0), punished = games.reduce((a, g) => a + g.team.punished, 0);
    console.log(`TEAMS, ${d} against ${d}, ${N} matches: first seat wins ${pct(games.filter((g) => g.winner === 0).length, N)}, ${lengths(games)}, ` +
      `changes ${(changes / rounds.length).toFixed(2)} a round (both sides), hit within a second ${pct(punished, changes)} of ${changes}`);
  }
} else if (['pairs', 'computers', 'people'].some((mode) => only.includes(mode))) {
  const who = (value('--fighter') || IDS.join()).split(',');
  if (!only.includes('people')) pairs(who, N);
  if (only.includes('computers')) who.length = 0;
  const all = Object.fromEntries(LEVELS.map((d) => [d, []])), against = Object.fromEntries(LEVELS.map((d) => [d, 0]));
  for (const f of who) for (const d of LEVELS) {
    const foes = IDS.filter((x) => x !== f);
    const games = Array.from({ length: N }, (_, i) => play([f, foes[i % foes.length]], ['player', d], 3000 + i));
    if (moves) report(`PLAYER WINS as ${f}, ${d}`, games, () => 0);
    else console.log(`PLAYER WINS as ${f}, ${d}: ${pct(games.filter((g) => g.winner === 0).length, N)}`);
    all[d].push(...games);
    against[d] += games.filter((g) => g.winner === 0).length;
  }
  for (const d of LEVELS) if (all[d].length) console.log(`PLAYER against ${d}, all of these: wins ${pct(against[d], all[d].length)}, ${lengths(all[d])}`);
} else if (only.includes('length')) {
  for (const d of LEVELS) console.log(`${d} against ${d}, clock ${RULES.roundSeconds}: ${lengths(Array.from({ length: N }, (_, i) => play([IDS[i % IDS.length], IDS[(i * 4 + 1) % IDS.length]], [d, d], 9000 + i)))}`);
} else if (watch) {
  // One round against the simulated person, a line for each thing that happens.
  const [level, name] = watch.split(':'), ids = name === 'juno' ? J : T; let done = false;
  play(ids, ['player', level], 3000, (m, k, what) => {
    if (done) return; const [a, b] = m.fighters;
    console.log(`${String(m.tick).padStart(5)} ${k ? 'cpu ' : 'you '} ${what.padEnd(40)} d ${Math.hypot(a.x - b.x, a.z - b.z).toFixed(1)} hp ${a.hp.toFixed(0)}/${b.hp.toFixed(0)} ${a.action}/${b.action}`);
    done = what.startsWith('roundEnd') || what.startsWith('roundLost');
  });
} else {
  if (only.includes('mirror')) for (const d of LEVELS) report(`TAMSIN WINS, ${d} computer against ${d} computer`, mirror(d, N), (g) => g.ids.indexOf('tamsin'));
  if (only.includes('player')) for (const [name, ids] of [['tamsin', T], ['juno', J]]) for (const d of LEVELS) report(`PLAYER WINS as ${name}, ${d}`, versus(ids, d, N), () => 0);
  if (only.includes('ladder')) for (const [x, y] of [['easy', 'normal'], ['normal', 'hard']]) report(`${y.toUpperCase()} WINS against ${x}`, ladder(x, y, N), (g) => g.kinds.indexOf(y));
}
console.log(`${((Date.now() - t0) / 1000).toFixed(1)} s`); await vite.close();
