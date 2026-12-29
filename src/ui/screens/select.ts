/**
 * First your fighter, then the opponent the same way; in a team fight a partner after each. Against a friend the second
 * choice is theirs. For the practice room it is one against one with no battle settings.
 */
import type { MatchChoice, SignId, UiHandlers } from '../../core/contracts';
import type { FighterId } from '../../core/types';
import { FIGHTERS } from '../../sim/fighters';
import { SIGN_OF } from '../../ultimate/signs';
import { badgeArt, signArt, type Badge } from '../art';
import { add, button, h, markup, setText } from '../dom';
import { FIGHTER_IDS, FIGHTER_INFO, SIGN_NAMES, stats, type Stat } from '../fighterInfo';
import { battleSettings } from './battleSettings';
import type { Screen } from './types';
import './select.css';

/** Up to this many fighters the cards stand side by side in one tall row. */
const FEW = 3;
const COLUMNS = 3;

/** All that a card and the plate beside it say. */
export interface Entry {
  id: FighterId;
  name: string;
  title: string;
  style: string;
  rule: string;
  stats: readonly Stat[];
  sign: SignId;
  kanji: string;
  romaji: string;
  badge: Badge;
}

export function entries(): Entry[] {
  return FIGHTER_IDS.map((id) => {
    const def = FIGHTERS[id];
    const { style, rule, badge } = FIGHTER_INFO[id];
    return { id, name: def.name, title: def.title, style, rule, badge, stats: stats(id), sign: SIGN_OF[id], kanji: def.ultKanji, romaji: def.ultRomaji };
  });
}

export interface SelectScreen extends Screen {
  /** Whoever is being looked at: your own fighter, or the opponent under the highlight. */
  readonly fighter: FighterId;
  /** One against one or two against two, against the computer or a friend; starts again with the first fighter. */
  setMode(mode: { team: boolean; friend: boolean; practice?: true }): void;
}

type Step = 'you' | 'mate' | 'foe' | 'foeMate';
type Foe = FighterId | 'surprise';
const SINGLE: readonly Step[] = ['you', 'foe'];
const TEAM: readonly Step[] = ['you', 'mate', 'foe', 'foeMate'];
/** `taken`: what a card says of one who is chosen in an earlier step. */
interface Words { banners: Record<Step, string>; captions: Record<Step, string>; taken: Record<Step, string> }
const AGAINST_CPU: Words = {
  banners: { you: 'Choose your fighter', mate: 'Choose your partner', foe: 'Choose your opponent', foeMate: 'Choose their partner' },
  captions: { you: 'You', mate: 'Partner', foe: 'Opponent', foeMate: 'Their partner' },
  taken: { you: 'you', mate: 'your partner', foe: 'your opponent', foeMate: 'their partner' },
};
const NAMED: Record<Step, string> = { you: 'Player 1', mate: "Player 1's partner", foe: 'Player 2', foeMate: "Player 2's partner" };
const AGAINST_FRIEND: Words = {
  banners: { you: 'Player 1, choose your fighter', mate: 'Player 1, choose your partner', foe: 'Player 2, choose your fighter', foeMate: 'Player 2, choose your partner' },
  captions: NAMED,
  taken: NAMED,
};

const PRACTICE: Words = {
  ...AGAINST_CPU,
  banners: { ...AGAINST_CPU.banners, you: 'Choose who you practise with', foe: 'Choose who you practise against' },
};

export function selectScreen(handlers: UiHandlers, onBack: () => void, onMoves: () => void, roster: readonly Entry[] = entries()): SelectScreen {
  const el = h('section', 'vb-screen vb-select');
  const banner = add(el, h('h2', 'vb-banner'));
  // Each step is said once, when the last one is done.
  banner.setAttribute('aria-live', 'polite');
  const few = roster.length <= FEW;
  const columns = few ? roster.length : roster.length === 4 ? 2 : COLUMNS;
  el.dataset.count = few ? 'few' : 'many';
  el.style.setProperty('--columns', String(columns));

  let step: Step = 'you';
  let picked: FighterId = roster[0]!.id;
  let mate: FighterId = roster[1]!.id;
  let foe: Foe = 'surprise';
  let foeMate: Foe = 'surprise';
  /** Two against two, chosen on the screen before. */
  let team = false;
  let friend = false;
  /** For the practice room. */
  let practice = false;
  const words = (): Words => (practice ? PRACTICE : friend ? AGAINST_FRIEND : AGAINST_CPU);
  let looking: FighterId = picked;
  const entry = (id: FighterId): Entry => roster.find((e) => e.id === id)!;
  const steps = (): readonly Step[] => (team ? TEAM : SINGLE);
  const last = (): boolean => step === steps().at(-1);
  const theirs = (): boolean => step === 'foe' || step === 'foeMate';
  const chosen = (of: Step): Foe => (of === 'you' ? picked : of === 'mate' ? mate : of === 'foe' ? foe : foeMate);
  /** The earlier step that took this one, or null while they are free. */
  const takenAt = (id: FighterId): Step | null => {
    const order = steps();
    for (let i = 0; i < order.length && order[i] !== step; i++) if (chosen(order[i]!) === id) return order[i]!;
    return null;
  };
  const free = (): Entry[] => roster.filter((e) => takenAt(e.id) === null);

  const panel = add(el, h('div', 'vb-roster'));
  panel.dataset.grid = '';
  const head = add(panel, h('div', 'vb-roster-head'));
  const yours = add(head, h('p', '', 'Who do you fight as?'));
  const surpriseRow = add(head, h('div'));
  surpriseRow.dataset.row = '';
  const surprise = add(surpriseRow, button('Surprise me', () => confirm('surprise'), 'vb-surprise'));
  const whom = add(surprise, h('small'));
  surprise.addEventListener('focus', () => look('surprise'));

  const grid = add(panel, h('div', 'vb-grid'));
  let row = grid;
  /** Whether the fighter under the pointer was already the one shown before the press moved the focus there. */
  let was = false;
  const cards = roster.map((e, i) => {
    if (i % columns === 0) {
      row = add(grid, h('div', 'vb-grid-row'));
      row.dataset.row = '';
    }
    const card = add(row, h('button', `vb-card vb-${e.id}`));
    card.type = 'button';
    add(card, markup(badgeArt(e.badge), 'vb-badge-box'));
    add(card, h('span', 'vb-card-name', e.name));
    add(card, h('span', 'vb-card-title', e.title));
    const taken = add(card, h('span', 'vb-card-taken', 'Taken'));
    card.addEventListener('focus', () => look(e.id));
    card.addEventListener('pointerdown', () => {
      was = looking === e.id;
    });
    card.addEventListener('click', (event) => {
      // Where another step follows, a first click only shows who that is; a key or the pad has seen it under the focus already.
      if (!last() && event.detail > 0 && !was) look(e.id);
      else confirm(e.id);
    });
    return { el: card, taken };
  });

  const detail = add(el, h('div', 'vb-plate vb-detail'));
  const caption = add(el, h('p', 'vb-looking'));
  caption.setAttribute('aria-hidden', 'true');
  add(el, h('p', 'vb-hint', 'Arrows choose. Enter confirms.'));

  const battle = battleSettings(el, () => handlers.onSound('uiBack'));
  const foot = add(el, h('div', 'vb-select-foot vb-select-actions'));
  foot.dataset.row = '';
  add(foot, button('Back', () => back()));
  add(foot, button('Combos', onMoves));
  add(foot, battle.opener);
  const forward = add(foot, button('', () => {
    if (!last()) return advance();
    start();
  }, 'vb-big vb-forward'));
  add(el, battle.el);

  /** Whoever is left to chance is drawn from those nobody has: the opponent first, then their partner. */
  function start(): void {
    const left = roster.filter((e) => e.id !== picked && !(team && (e.id === mate || e.id === foeMate)));
    const draw = (): FighterId => left.splice(Math.floor(Math.random() * left.length), 1)[0]!.id;
    const cpu = foe === 'surprise' ? draw() : foe;
    if (practice) {
      toStep('you');
      handlers.onStart({ player: picked, cpu, difficulty: battle.difficulty, practice: true });
      return;
    }
    const choice: MatchChoice = { player: picked, cpu, difficulty: battle.difficulty, options: { ...battle.options } };
    if (friend) choice.friend = true;
    if (team) {
      const at = left.findIndex((e) => e.id === cpu);
      if (at >= 0) left.splice(at, 1);
      const partners: [FighterId, FighterId] = [mate, foeMate === 'surprise' ? draw() : foeMate];
      toStep('you');
      handlers.onStart({ ...choice, partners });
      return;
    }
    toStep('you');
    handlers.onStart(choice);
  }
  // Coming down from the cards lands here.
  forward.dataset.autofocus = '';

  function fighterPlate(e: Entry): void {
    add(detail, h('h3', '', e.name));
    add(detail, h('p', 'vb-detail-title', e.title));
    add(detail, h('p', 'vb-detail-style', e.style));
    const rule = add(detail, h('p', 'vb-detail-rule'));
    add(rule, h('strong', '', 'Own rule'));
    add(rule, h('span', '', e.rule));
    const bars = add(detail, h('div', 'vb-detail-stats'));
    for (const stat of e.stats) {
      const line = add(bars, h('p', 'vb-stat'));
      add(line, h('span', '', stat.label));
      add(add(line, h('span', 'vb-stat-track')), h('span', 'vb-stat-fill')).style.transform = `scaleX(${stat.share})`;
      add(line, h('span', 'vb-stat-value', stat.value));
    }
    const ult = add(detail, h('div', 'vb-detail-ult'));
    add(ult, markup(signArt(e.sign), 'vb-detail-sign'));
    const words = add(ult, h('div'));
    add(words, h('span', 'vb-detail-kanji', e.kanji)).lang = 'ja';
    add(words, h('span', 'vb-detail-romaji', `Shout: ${e.romaji}`));
    add(words, h('span', 'vb-detail-signname', `Sign: ${SIGN_NAMES[e.sign].toLowerCase()}`));
  }

  function surprisePlate(): void {
    add(detail, h('h3', '', 'Surprise me'));
    const two = team && step === 'foe';
    add(detail, h('p', 'vb-detail-style', two ? 'Two of the others step in when the fight starts.' : 'One of the others steps in when the fight starts.'));
    const others = add(detail, h('div', 'vb-detail-others'));
    for (const e of free()) if (e.id !== picked) add(others, markup(badgeArt(e.badge), 'vb-badge-box'));
  }

  /**
   * Shows this one: on the plate, in the picture and in the caption, and takes them for this step. A card that an earlier step
   * has taken changes nothing.
   */
  let plate: string | null = null;
  function look(who: Foe): void {
    if (who === 'surprise') {
      if (!theirs()) return;
    } else if (takenAt(who) !== null) return;
    if (step === 'you') picked = who as FighterId;
    else if (step === 'mate') mate = who as FighterId;
    else if (step === 'foe') foe = who;
    else foeMate = who;
    const shown = who === 'surprise' ? picked : who;
    const changed = shown !== looking;
    looking = shown;
    mark();
    // "Surprise me" says something else at each step.
    const key = who === 'surprise' ? `${step} ${team}` : who;
    if (key !== plate) {
      plate = key;
      detail.replaceChildren();
      if (who === 'surprise') surprisePlate();
      else fighterPlate(entry(who));
      const { badge } = entry(shown);
      detail.style.setProperty('--fighter', badge.main);
      caption.style.setProperty('--fighter', badge.main);
    }
    setText(caption, `${words().captions[who === 'surprise' ? 'you' : step]}: ${entry(shown).name}`);
    if (changed) handlers.onHighlight(shown, picked);
  }

  function mark(): void {
    const value = chosen(step);
    roster.forEach((e, i) => {
      const { el: card, taken } = cards[i]!;
      const current = value === e.id;
      const by = takenAt(e.id);
      card.setAttribute('aria-pressed', String(current));
      card.setAttribute('aria-disabled', String(by !== null));
      card.setAttribute('aria-label', `${e.name}, ${e.title}${by === null ? '' : `, taken: that is ${words().taken[by]}`}`);
      // The screen opens here, and coming back to the cards lands here, so passing through changes nothing.
      card.toggleAttribute('data-autofocus', current);
      taken.hidden = by === null;
    });
    surprise.setAttribute('aria-pressed', String(value === 'surprise'));
    surprise.toggleAttribute('data-autofocus', value === 'surprise');
  }

  function toStep(next: Step): void {
    step = next;
    el.dataset.step = next;
    // Somebody an earlier step has taken since is not chosen any more.
    if (step === 'mate' && mate === picked) mate = free()[0]!.id;
    if (foe !== 'surprise' && step === 'foe' && takenAt(foe) !== null) foe = 'surprise';
    if (foeMate !== 'surprise' && step === 'foeMate' && takenAt(foeMate) !== null) foeMate = 'surprise';
    const title = words().banners[step];
    el.setAttribute('aria-label', title);
    banner.textContent = title;
    yours.hidden = theirs();
    yours.textContent = step === 'mate' ? 'Who stands by you?' : practice ? 'Who do you practise with?' : 'Who do you fight as?';
    surpriseRow.hidden = !theirs();
    const drawn = !team ? (friend ? 'a random fighter' : 'a random opponent') : step === 'foe' ? 'a random team' : 'a random partner';
    whom.textContent = drawn;
    surprise.setAttribute('aria-label', `Surprise me: ${drawn}`);
    forward.textContent = !last() ? 'Next' : practice ? 'Practise' : 'Fight';
    plate = null;
    look(chosen(step));
  }

  const current = (): HTMLElement => {
    const value = chosen(step);
    return value === 'surprise' ? surprise : cards[roster.findIndex((e) => e.id === value)]!.el;
  };

  /** To the next step, with the focus on what is chosen there. */
  function advance(): void {
    // "Surprise me" for the opponent fills both, so what is left to do is to start.
    const both = step === 'foe' && foe === 'surprise';
    if (both) foeMate = 'surprise';
    toStep(steps()[steps().indexOf(step) + 1]!);
    (both ? forward : current()).focus({ preventScroll: true });
  }

  function confirm(who: Foe): void {
    if (who !== 'surprise' && takenAt(who) !== null) return;
    look(who);
    if (last()) forward.focus({ preventScroll: true });
    else advance();
  }

  function back(): void {
    if (battle.isOpen) return battle.close();
    const at = steps().indexOf(step);
    if (at === 0) return onBack();
    toStep(steps()[at - 1]!);
    current().focus({ preventScroll: true });
  }

  toStep('you');

  return {
    el,
    get fighter() {
      return looking;
    },
    enter() {
      battle.close(false);
      handlers.onHighlight(looking, picked);
    },
    back,
    get options() {
      return practice ? undefined : () => battle.toggle();
    },
    get layer() {
      return battle.isOpen ? battle.panel : el;
    },
    setMode(mode) {
      ({ team, friend } = mode);
      practice = mode.practice === true;
      battle.setFriend(friend);
      battle.opener.hidden = practice;
      toStep('you');
    },
  };
}
