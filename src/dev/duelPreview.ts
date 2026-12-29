/**
 * Two fighters pressing scripted buttons through the real rules, poses and effects, with chosen ticks side by side:
 * fighters=juno,tamsin (the first is the one of `a`), human=<id> that one in the grown body, gap= metres between them, a= and b= what each holds, as
 * `guard:1-60,light:10-14,left:20-24`: jump, light, heavy, special, dash, guard, tag, and toward, away, left, right as seen by
 * that fighter. partners=ibo,quill makes it a fight of teams, and tag:30 switches. at= the ticks to show, cols= pictures in a row, turn= degrees the camera goes round (0 from the side),
 * near= how close it stands, wall=1 starts them with the wall behind the second one, meter=1 fills both. gfx= and place= as on arena.html.
 * ult=full or ult=weak plays the first one's ultimate instead, seen through its own camera, two to a row unless cols= says so:
 * at= are then its ticks, or from= and step= for as many as fit in count=.
 */
import { Vector3 } from 'three';
import { loadMotionLibrary } from '../characters/motion';
import type { CameraShot, GameUi } from '../core/contracts';
import type { FighterId, InputFrame, PlayerIndex, UltTier } from '../core/types';
import { createCast, resetActors } from '../game/cast';
import { createContacts } from '../game/contacts';
import { createDirector } from '../game/director/director';
import { createEffects } from '../game/effects';
import { human } from '../characters/human';
import { createFighterFx } from '../game/fighterFx';
import { clearInput, idleInput } from '../game/inputFrame';
import type { Sound } from '../game/sound';
import { createTeamStage } from '../game/teamStage';
import { createArena } from '../render/arena';
import { PLACE_IDS } from '../render/arena/places/names';
import { loadSurfaces } from '../render/arena/surfaces';
import { createCameraRig } from '../render/cameraRig';
import { createFx } from '../render/fx';
import { createStage } from '../render/stage';
import { copyMatch, createMatch, stepMatch } from '../sim/match';
import { graphicsFrom } from './graphicsFromUrl';

const params = new URLSearchParams(location.search);
const number = (name: string, fallback: number): number => {
  const value = Number(params.get(name) ?? fallback);
  return Number.isFinite(value) ? value : fallback;
};
const pair = (params.get('fighters') ?? 'juno,tamsin').split(',') as [FighterId, FighterId];
for (const id of params.get('human')?.split(',') ?? []) human.on.add(id as FighterId);
const partners = params.get('partners')?.split(',') as [FighterId, FighterId] | undefined;
const everyone = partners ? [...pair, ...partners] : pair;
const ult = (['full', 'weak'] as const).find((t) => t === params.get('ult')) ?? null;
const shown = params.has('at') || !ult
  ? (params.get('at') ?? '1,6,12,18,24,30,36,42').split(',').map(Number)
  : Array.from({ length: number('count', 12) }, (_, k) => number('from', 10) + k * number('step', ult === 'full' ? 36 : 12));
const cols = number('cols', ult ? 3 : 4);
const rows = Math.ceil(shown.length / cols);
const DT = 1 / 60;

interface Held { what: string; from: number; to: number }
const script = (text: string | null): Held[] => (text ?? '').split(',').filter(Boolean).map((part) => {
  const [what, span] = part.split(':') as [string, string];
  const [from, to] = span.split('-').map(Number) as [number, number?];
  return { what, from, to: to ?? from };
});
const scripts = [script(params.get('a')), script(params.get('b'))] as const;

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const sheet = document.querySelector<HTMLCanvasElement>('#sheet')!;
sheet.width = innerWidth;
sheet.height = innerHeight;
const pen = sheet.getContext('2d')!;
const stage = createStage(canvas);
stage.setGraphics({ ...graphicsFrom(params), adaptive: false });
const arena = createArena(stage, await loadSurfaces());
const fx = createFx(stage.scene);
const library = await loadMotionLibrary();
const place = PLACE_IDS.find((id) => id === params.get('place'));
if (place) arena.setPlace(place);
arena.update(0, 0);
arena.photograph();
arena.setMood('dusk', 0);
stage.setSurroundings('dusk');
const cast = createCast(library, stage.scene);
await cast.want(everyone, everyone.length);
resetActors(cast);
const silent = { play() {}, duck() {}, music() {}, stopEffects() {} } as unknown as Sound;
const fighterFx = createFighterFx(cast, fx, arena);
const effects = createEffects({ fx, sound: silent, arena, cast, tremble: fighterFx.tremble });
const contacts = createContacts(cast, stage.contacts, stage.casters);
const rig = createCameraRig(stage.camera);
const teamStage = createTeamStage(cast);

const match = createMatch({ fighters: pair, partners, controllers: ['human', 'human'], roundsToWin: 2, roundSeconds: 90, seed: 7 });
const prev = createMatch(match.config);
const inputs: [InputFrame, InputFrame] = [idleInput(), idleInput()];
while (match.phase !== 'fight') stepMatch(match, inputs, null);
const gap = number('gap', 1.2);
const middle = params.get('wall') === '1' ? 16.4 - gap / 2 : 0;
match.fighters[0].z = middle - gap / 2;
match.fighters[1].z = middle + gap / 2;
if (params.get('meter') === '1') match.fighters[0].meter = match.fighters[1].meter = 100;

function hold(i: PlayerIndex, tick: number): void {
  const out = inputs[i];
  clearInput(out);
  const me = match.fighters[i];
  const foe = match.fighters[i === 0 ? 1 : 0];
  const yaw = Math.atan2(foe.x - me.x, foe.z - me.z);
  for (const h of scripts[i]) {
    if (tick < h.from || tick > h.to) continue;
    const turn = ['toward', 'left', 'away', 'right'].indexOf(h.what);
    if (turn >= 0) {
      out.moveX = Math.sin(yaw + (turn * Math.PI) / 2);
      out.moveZ = Math.cos(yaw + (turn * Math.PI) / 2);
    } else if (h.what === 'light') out.attack = true;
    else out[h.what as 'jump' | 'heavy' | 'special' | 'dash' | 'guard' | 'tag'] = true;
  }
}

const target = new Vector3();
const eye = new Vector3();
const angle = Math.PI / 2 + (number('turn', 0) * Math.PI) / 180;
const near = number('near', 4.6);

/** Copies what is on the canvas, its middle cut to the shape of the cell. */
function paste(cell: number, words: string): void {
  const w = sheet.width / cols;
  const h = sheet.height / rows;
  const x = (cell % cols) * w;
  const y = Math.floor(cell / cols) * h;
  const cut = Math.min(canvas.width, (canvas.height * w) / h);
  const high = Math.min(canvas.height, (canvas.width * h) / w);
  pen.drawImage(canvas, (canvas.width - cut) / 2, (canvas.height - high) / 2, cut, high, x, y, w - 2, h - 2);
  pen.fillStyle = '#fff';
  pen.font = '14px monospace';
  pen.fillText(words, x + 8, y + 18);
}

function picture(tick: number, cell: number): void {
  const [a, b] = match.fighters;
  target.set((a.x + b.x) / 2, 0.85 + Math.max(0, (a.y + b.y) / 2 - 0.4), (a.z + b.z) / 2);
  eye.set(target.x + Math.sin(angle) * near, target.y + 0.35, target.z + Math.cos(angle) * near);
  rig.setShot({ position: eye, target, fov: 36, roll: 0 });
  rig.follow(match, match, 1, DT, 0);
  contacts();
  stage.render(16.7);
  paste(cell, `${tick}  ${a.action}${a.move ? ` ${a.move}` : ''} | ${b.action}${b.move ? ` ${b.move}` : ''}`);
}

function playDuel(): void {
  let cell = 0;
  for (let tick = 1; tick <= Math.max(...shown); tick++) {
    copyMatch(match, prev);
    hold(0, tick);
    hold(1, tick);
    const events = stepMatch(match, inputs, null);
    effects.watch(match, () => {});
    effects.ahead(events);
    for (const e of events) {
      if (e.type === 'tag') teamStage.leave(e, match);
      effects.play(e, match, () => {});
    }
    fighterFx.update(prev, match, 1, DT);
    teamStage.update(match, DT);
    fx.update(DT);
    arena.update(DT, 4);
    if (shown.includes(tick)) {
      // The first picture warms everything up, so nothing is missing from it.
      if (cell === 0) picture(tick, cell);
      picture(tick, cell++);
    }
  }
}

/** The timeline, the scenery and the mood as the game plays them; what the page's own rules do meanwhile is nothing. */
function playUltimate(tier: UltTier): void {
  const director = createDirector({ cast, fx, sound: silent, arena, ui: { cutIn() {} } as unknown as GameUi });
  const duration = tier === 'full' ? 420 : 150;
  match.phase = 'ultCinematic';
  match.ult = { owner: 0, tier, signOk: true, shoutOk: true, shoutPower: 0.8, holdTicks: 0, duration };
  match.fighters[0].z = -3;
  match.fighters[1].z = 3;
  const shot: CameraShot = { position: eye, target, fov: 40, roll: 0 };
  let cell = 0;
  for (let tick = 1; tick <= Math.min(duration, Math.max(...shown)); tick++) {
    match.phaseTick = tick;
    director.step(match, (strength) => rig.shake(strength));
    director.frame(match, 1, DT, shot);
    rig.setShot(shot);
    rig.follow(match, match, 1, DT, 0);
    fx.update(DT);
    arena.update(DT, 4);
    contacts();
    if (!shown.includes(tick)) continue;
    // The first picture warms everything up, so nothing is missing from it.
    for (let k = cell === 0 ? 0 : 1; k < 2; k++) stage.render(16.7);
    paste(cell++, `${tick}`);
  }
}

if (ult) playUltimate(ult);
else playDuel();
window.__ready = true;
