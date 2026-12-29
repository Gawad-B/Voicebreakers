import type { HandPoint, MenuAction, Settings, StageStats, UiHandlers, UltView } from '../core/contracts';
import { DEFAULT_SETTINGS, PRESETS } from '../core/settings';
import type { FighterId, MatchState, PlayerIndex } from '../core/types';
import { FIGHTERS } from '../sim/fighters';
import { HEALTH_BARS, SLIP_MAX } from '../sim/constants';
import { createMatch } from '../sim/match';
import { recipeMoves } from '../sim/recipe';
import { buildCallout } from '../ui/hud/callouts';
import { buildCutIn } from '../ui/ult/cutIn';
import { FIGHTER_IDS } from '../ui/fighterInfo';
import type { Seats } from '../input/seats';
import { entries, selectScreen } from '../ui/screens/select';
import { createUi } from '../ui/ui';

declare global {
  interface Window {
    __ready?: boolean;
  }
}

const params = new URLSearchParams(location.search);
const screen = params.get('screen') ?? 'title';
const asked = params.get('fighter') ?? '';
const fighter: FighterId = asked in FIGHTERS ? asked as FighterId : 'tamsin';
const foe = params.get('foe') ?? '';
const opponent: FighterId = foe in FIGHTERS ? foe as FighterId : fighter === 'juno' ? 'tamsin' : 'juno';
/** `slips=5` shows the rows at a number that no fighter of the pair may have. */
const asMany = Number(params.get('slips'));
if (asMany > 0) for (const id of [fighter, opponent]) FIGHTERS[id].slips = asMany;

const handlers: UiHandlers = {
  onStart: () => ui.show('fight'),
  onPractice: () => {},
  onHighlight: () => {},
  onLeavePractice: () => {},
  onAllowDevices: () => {},
  onPause: () => ui.show('pause'),
  onResume: () => ui.show('fight'),
  onRematch: () => ui.show('fight'),
  onQuit: () => {},
  onRoomSettings: () => ui.show('room'),
  onRoom: () => {},
  onRestart: () => {},
  onShowCombo: () => {},
  onSettings: (next) => changes.push(next),
  onSettingShown: () => undefined,
  onSound: () => {},
};
/** Every `onSettings` call, to check against the keys that caused them. */
const changes: Settings[] = [];
const ui = createUi(document.querySelector<HTMLElement>('#ui')!, handlers);

const KEYS: Record<string, MenuAction> = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'confirm', ' ': 'confirm', Backspace: 'back', Escape: 'pause', b: 'options',
};
window.addEventListener('keydown', (e) => {
  const action = KEYS[e.key];
  if (action) ui.handleMenu(action);
});

const stats: StageStats = { fps: 60, frameMs: 16.6, onePercentLowFps: 54, gpuMs: 6.2, rhythmMs: 1000 / 60, renderScale: 1, drawCalls: 80, triangles: 120000 };
/** `friend`: two play. `pads=0,1` are the controllers plugged in, `down=0` one of them with a button pressed. */
const two = params.has('friend');
const slots = (name: string): boolean[] => [0, 1, 2, 3].map((slot) => (params.get(name) ?? '').split(',').includes(String(slot)));
ui.setPads(slots('pads'), slots('down'));

/** A fight of teams for `hud-team`, and for the other screens with `partners=ibo,quill`. */
const spare = FIGHTER_IDS.filter((id) => id !== fighter && id !== opponent);
const partners = params.get('partners')?.split(',') as [FighterId, FighterId] | undefined
  ?? (screen === 'hud-team' ? [spare[0]!, spare[1]!] as const : undefined);
const match: MatchState = createMatch({ fighters: [fighter, opponent], partners, controllers: ['human', two ? 'human' : 'cpu'], roundsToWin: params.has('one') ? 1 : 2, roundSeconds: params.has('endless') ? 0 : 90, seed: 7 });
match.phase = 'fight';
const [you, them] = match.fighters;

function fight(full: boolean): void {
  match.round = 2;
  match.wins = [params.has('one') ? 0 : 1, 0];
  match.timer = match.config.roundSeconds === 0 ? 0 : (full ? 8 : 47) * 60 + 20;
  you.action = them.action = 'idle';
  ui.show('fight');
  ui.updateHud(match, 0, stats);
  you.hp = Math.round(you.maxHp * (full ? 0.31 : 0.72));
  them.hp = Math.round(them.maxHp * (full ? 0.18 : 0.58));
  you.meter = full ? 100 : 62;
  them.meter = full ? 100 : 34;
  you.specialCooldown = full ? 0 : 150;
  them.specialCooldown = full ? 90 : 0;
  you.guardStamina = full ? 25 : 80;
  for (const f of match.fighters) {
    if (f.id !== 'juno') continue;
    f.heat = full ? 100 : 46;
    f.overheat = full ? 400 : 0;
  }
  if (full) {
    match.wins = params.has('one') ? [0, 0] : [1, 1];
    for (const f of match.fighters) f.seeds = 3;
    for (let hit = 1; hit <= 5; hit++) {
      you.comboHits = hit;
      ui.onEvents([{ type: 'hit', by: 0, on: 1, move: 'light1', strength: 'light', damage: 38, counter: false, x: 0, y: 1, z: 0 }], match, 0 as PlayerIndex);
    }
  }
  ui.updateHud(match, 0, stats);
}

/** Lands a combo of `hits` hits that ends as the fighter's longest listed recipe does. */
function combo(hits: number): void {
  const def = FIGHTERS[fighter];
  const moves = def.combos.map((c) => recipeMoves(def, c)).reduce((a, b) => (b.length > a.length ? b : a));
  for (let i = 0; i < moves.length; i++) {
    you.comboHits = i + 1;
    ui.onEvents([{ type: 'hit', by: 0, on: 1, move: moves[i]!, strength: 'light', damage: 24, counter: false, x: 0, y: 1, z: 0 }], match, 0);
  }
  you.comboHits = hits;
  ui.updateHud(match, 0, stats);
  // Held still for the picture: the name is gone after a second and a half.
  for (const a of document.querySelector('.vb-combo-name')!.getAnimations()) {
    a.pause();
    a.currentTime = 100;
  }
}

function hand(cx: number, cy: number, dx: number, dy: number): HandPoint[] {
  const points: HandPoint[] = [{ x: cx, y: cy + 0.14, z: 0 }];
  for (let finger = 0; finger < 5; finger++) {
    const spread = (finger - 2) * 0.035;
    for (let joint = 1; joint <= 4; joint++) {
      const raised = finger === 1;
      const bent = !raised && joint > 2 ? (4 - joint) * 0.02 : 0;
      points.push({
        x: cx + spread + (raised ? dx * joint * 0.05 : 0),
        y: cy + 0.09 - (raised ? dy * joint * 0.05 : joint === 1 ? 0.03 : 0.06 - bent),
        z: 0,
      });
    }
  }
  return points;
}

function view(state: 'live' | 'done' | 'off'): UltView {
  const done = state === 'done';
  const off = state === 'off';
  return {
    fighter,
    sign: {
      ok: done,
      progress: done ? 1 : off ? 0 : 0.6,
      hint: done ? 'Sign read' : off ? '' : fighter === 'juno' ? 'Close your hand' : 'Point your finger up',
      hands: off ? [] : [hand(0.5, 0.5, fighter === 'juno' || done ? 0 : -0.7, 1)],
    },
    shout: { ok: done, progress: done ? 1 : off ? 0 : 0.5, heard: off ? '' : FIGHTERS[fighter].ultKanji, level: off ? 0 : 0.64, power: done ? 0.8 : 0 },
    camera: off ? 'off' : 'ready',
    mic: off ? 'off' : 'ready',
    hold: done || off ? 0 : 0.35,
    time: done ? 0.4 : 0.7,
  };
}

const video = document.createElement('video');

/** To a friend's fighters by the menus: the second plate, the seats, and on. */
function friendMenus(team = false): void {
  ui.show('title');
  ui.show('mode');
  document.querySelectorAll<HTMLElement>('.vb-against button')[1]!.click();
  document.querySelectorAll<HTMLElement>('.vb-mode-plate')[team ? 1 : 0]!.click();
}

function draw(): void {
  if (two && screen !== 'seats' && screen !== 'mode') {
    const seats = params.get('seats')?.split(',').map((s) => (/\d/.test(s) ? Number(s) : s)) as Seats | undefined;
    ui.setSeats(seats ?? ['keysLeft', 'keysRight']);
  }
  switch (screen) {
    case 'loading':
      ui.setLoading(0.62, 'Loading the voice model');
      break;
    case 'mode':
      ui.show('title');
      ui.show('mode');
      if (two) document.querySelectorAll<HTMLElement>('.vb-against button')[1]!.click();
      break;
    case 'seats':
      friendMenus();
      break;
    // A friend's fighters at the step `at`, 1 to 4 in a team fight and 1 or 2 in a single one.
    case 'select-friend': {
      const team = params.has('team');
      friendMenus(team);
      document.querySelector<HTMLElement>('.vb-seat-foot .vb-big')!.click();
      for (let k = 1; k < Number(params.get('at') ?? 1); k++) document.querySelector<HTMLElement>('.vb-card[aria-disabled="false"]')!.click();
      break;
    }
    case 'select':
      ui.show('title');
      ui.show('select');
      break;
    case 'select-battle':
      ui.show('title');
      ui.show('select');
      ui.handleMenu('options');
      break;
    case 'practice':
      ui.setDevices('ready', 'ready');
      ui.show('practice');
      ui.openUlt(video, true);
      ui.updateUlt(view('live'));
      break;
    case 'practice-off':
      ui.show('practice');
      ui.updateUlt(view('off'));
      break;
    case 'pause':
      fight(false);
      ui.show('pause');
      break;
    case 'settings':
      ui.show('title');
      document.querySelector<HTMLElement>('.vb-title-menu button:last-child')!.click();
      break;
    case 'settings-custom':
      ui.setSettings({ ...DEFAULT_SETTINGS, preset: 'custom', graphics: { ...PRESETS.high, resolution: 0.6, reflections: 'off' } });
      ui.show('title');
      ui.show('settings');
      break;
    case 'settings-pause':
      fight(false);
      ui.show('pause');
      [...document.querySelectorAll<HTMLElement>('.vb-pause-menu button')].find((b) => b.textContent === 'Settings')!.click();
      break;
    case 'moves':
    case 'moves-juno':
      ui.show('title');
      ui.show('select');
      // The second card is Juno's; the screen then opens on whoever is highlighted.
      if (screen === 'moves-juno') document.querySelector<HTMLElement>('.vb-card.vb-juno')!.click();
      [...document.querySelectorAll<HTMLElement>('.vb-select-actions button')].find((b) => b.textContent === 'Combos')!.click();
      break;
    // With `friend` the keys of both, and the directions as two people see them.
    case 'moves-pause':
      fight(false);
      ui.show('pause');
      [...document.querySelectorAll<HTMLElement>('.vb-pause-menu button')].find((b) => b.textContent === 'Moves')!.click();
      break;
    // One with some ready and one with none, whose next is slow to come.
    case 'hud-slips':
      fight(false);
      you.slips = (you.slips = FIGHTERS[you.id].slips ?? SLIP_MAX) - 0.5;
      them.slips = 0.6;
      ui.updateHud(match, 0, stats);
      break;
    // You are in your second bar; the other has just got up from a lost round, and their bars are filling.
    case 'hud-bars': {
      fight(false);
      match.wins = [1, 0];
      you.hp = Math.round(you.maxHp * 0.3);
      them.hp = them.maxHp;
      them.fallen = 1;
      ui.updateHud(match, 0, stats);
      document.body.getBoundingClientRect();
      them.fallen = 0;
      ui.updateHud(match, 0, stats);
      document.body.getBoundingClientRect();
      // Held still part of the way through.
      for (const a of document.getAnimations()) {
        a.pause();
        a.currentTime = 650;
      }
      break;
    }
    case 'select-foe':
      ui.show('title');
      ui.show('select');
      document.querySelector<HTMLElement>('.vb-forward')!.click();
      break;
    // A fight of teams at its step `at`, 1 to 4: whoever comes first of those left is chosen on the way there.
    case 'select-team': {
      ui.show('title');
      ui.show('mode');
      document.querySelectorAll<HTMLElement>('.vb-mode-plate')[1]!.click();
      const at = Number(params.get('at') ?? 1);
      for (let k = 1; k < at; k++) document.querySelector<HTMLElement>('.vb-card[aria-disabled="false"]')!.click();
      break;
    }
    // Your partner is ready and theirs is waiting. With `switched`, yours have just changed places.
    case 'hud-team':
      fight(params.has('full'));
      them.tagWait = 150;
      if (params.has('switched')) {
        const from = you.id;
        const share = you.hp / you.maxHp;
        you.id = you.partner!;
        you.partner = from;
        you.maxHp = FIGHTERS[you.id].maxHp * (match.config.healthBars ?? HEALTH_BARS);
        you.hp = Math.round(share * you.maxHp);
        you.tagWait = 200;
        ui.onEvents([{ type: 'tag', who: 0, from, to: you.id, x: 0, z: 0 }], match, 0);
      }
      ui.updateHud(match, 0, stats);
      break;
    // Nine to choose from, with stand-ins for those still to come, and the plate at its tallest.
    case 'select-nine': {
      ui.show('title');
      ui.show('select');
      const real = entries();
      const all = Array.from({ length: 9 }, (_, i) => real[i] ?? { ...real[i % 2]!, id: `s${i}` as FighterId, name: 'Perpetua Vale' });
      const nine = selectScreen(handlers, () => {}, () => {}, all);
      for (const other of document.querySelectorAll('.vb-screen')) other.remove();
      document.querySelector('.vb-stage')!.append(nine.el);
      nine.el.querySelector<HTMLElement>('.vb-forward')!.click();
      nine.el.querySelector<HTMLElement>(`.vb-card.vb-${all[1]!.id}`)!.focus();
      break;
    }
    case 'callout-lost': {
      fight(false);
      const call = buildCallout('Time! Juno is down');
      call.classList.add('vb-high', 'vb-frozen');
      document.querySelector('.vb-call-slot')!.append(call);
      break;
    }
    case 'hud-combo':
      fight(false);
      combo(12);
      break;
    case 'results':
      match.wins = params.has('one') ? [1, 0] : [2, 1];
      // Of two, the second has won.
      if (two) match.wins = [match.wins[1], match.wins[0]];
      you.hp = Math.round(you.maxHp * (two ? 0 : 0.43));
      them.hp = two ? Math.round(them.maxHp * 0.43) : 0;
      ui.showResults(match, 0);
      break;
    case 'error':
      ui.showError('This browser does not support WebGL 2. Open the game in a current version of Chromium or Firefox.');
      break;
    case 'hud':
    case 'hud-full':
      fight(screen === 'hud-full');
      break;
    case 'ult':
    case 'ult-done':
      fight(true);
      ui.openUlt(video, false);
      ui.updateUlt(view(screen === 'ult' ? 'live' : 'done'));
      // With `owner=1` it is the second player's window.
      if (two) {
        match.phase = 'ultWindow';
        match.ult = { owner: params.get('owner') === '1' ? 1 : 0, tier: 'full', signOk: false, shoutOk: false, shoutPower: 0, holdTicks: 0, duration: 0 };
        ui.updateHud(match, 0, stats);
      }
      break;
    case 'callout-perfect':
    case 'callout-ko': {
      fight(false);
      const call = buildCallout(screen === 'callout-ko' ? 'KO' : 'Perfect guard');
      call.classList.add('vb-frozen');
      document.querySelector('.vb-call-slot')!.append(call);
      break;
    }
    case 'callout-dash':
      fight(false);
      match.phase = 'ultOpener';
      match.ult = { owner: 1, tier: 'full', signOk: false, shoutOk: false, shoutPower: 0, holdTicks: 0, duration: 0 };
      ui.updateHud(match, 0, stats);
      document.querySelector('.vb-warn')!.classList.add('vb-frozen');
      break;
    case 'cine-20':
    case 'cine-365': {
      const late = screen === 'cine-365';
      fight(false);
      match.phase = 'ultCinematic';
      match.phaseTick = late ? 365 : 20;
      match.ult = { owner: 0, tier: 'full', signOk: true, shoutOk: true, shoutPower: 0.8, holdTicks: 0, duration: 420 };
      // The damage lands at 360, so the later state shows it on the bar.
      if (late) them.hp = Math.max(0, them.hp - 340);
      ui.updateHud(match, 0, stats);
      if (late) break;
      const banner = buildCutIn(fighter);
      banner.classList.add('vb-frozen');
      document.querySelector('.vb-cutins')!.append(banner);
      break;
    }
    case 'cutin': {
      fight(false);
      const cut = buildCutIn(fighter);
      cut.classList.add('vb-frozen');
      document.querySelector('.vb-cutins')!.append(cut);
      break;
    }
    default:
      ui.show('title');
  }
}

draw();
// Again, now that the screen is up: the seats light, and the pause says whose controller is missing.
ui.setPads(slots('pads'), slots('down'));
// `keys=down,right,confirm` replays menu actions, and the corner then says where that led and what was told.
const keys = params.get('keys');
if (keys) {
  for (const key of keys.split(',')) ui.handleMenu(key as MenuAction);
  const active = document.activeElement;
  const log = document.body.appendChild(document.createElement('pre'));
  log.style.cssText = 'position:fixed;right:8px;bottom:8px;margin:0;padding:8px;background:#000;color:#fff;font:14px monospace;white-space:pre-wrap;max-width:45vw';
  const last = changes.at(-1);
  log.textContent = [
    `screen: ${ui.screen}`,
    `focus: ${active?.getAttribute('aria-label') ?? active?.textContent} = ${active?.getAttribute('aria-valuetext') ?? active?.getAttribute('aria-checked')}`,
    `onSettings calls: ${changes.length}`,
    last ? JSON.stringify(last) : '',
  ].join('\n');
}
const sample = `${Object.values(FIGHTERS).map((f) => f.ultKanji).join('')}Voicebreakers`;
Promise.all([document.fonts.load("40px 'Dela Gothic One'", sample), document.fonts.load("700 24px 'Barlow Condensed'")])
  .then(() => document.fonts.ready)
  .finally(() => window.setTimeout(() => {
    window.__ready = true;
  }, screen.startsWith('cine') ? 300 : 30));
