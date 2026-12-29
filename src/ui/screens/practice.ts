import type { DeviceStatus, UiHandlers, UltView } from '../../core/contracts';
import type { FighterId } from '../../core/types';
import { FIGHTERS } from '../../sim/fighters';
import { add, button, h, setText } from '../dom';
import { SIGN_OF } from '../../ultimate/signs';
import { DEVICE_WORDS, FIGHTER_IDS, FIGHTER_TABS, MANY_TABS, NOT_FOUND, SIGN_NAMES, type FighterTab } from '../fighterInfo';
import { focusFirst, hasFocus } from '../menuNav';
import type { Screen } from './types';

export interface PracticeScreen extends Screen {
  readonly fighter: FighterId;
  /** True until the camera and mic have been asked for; the panel stays hidden meanwhile. */
  readonly gated: boolean;
  /** Both were accepted; the readings stay on screen until "Try again". */
  readonly done: boolean;
  setFighter(id: FighterId): void;
  /** Without `searched`, what was last said about that still holds. */
  setDevices(camera: DeviceStatus, mic: DeviceStatus, searched?: boolean): void;
  update(view: UltView): void;
  reset(): void;
}

const settling = (status: DeviceStatus): boolean => status === 'asking' || status === 'loading';

/** The voice model turns every noise into a word it knows, so only the fighter's own word is worth showing. */
function heardLine(text: string, word: string): string {
  if (!text) return 'Heard: nothing yet';
  return text.split(' ').includes(word) ? `Heard: ${word}` : 'Heard something else';
}

export function practiceScreen(
  handlers: UiHandlers, onBack: () => void, onChanged: () => void, fighters: readonly FighterTab[] = FIGHTER_TABS,
): PracticeScreen {
  const el = h('section', 'vb-screen vb-practice');
  el.setAttribute('aria-label', 'Practice your ultimate');
  let fighter: FighterId = FIGHTER_IDS[0]!;
  let gated = true;
  let done = false;
  let looked = false;

  const many = fighters.length > MANY_TABS;
  const head = add(el, h('div', many ? 'vb-practice-head vb-compact' : 'vb-practice-head'));
  head.dataset.row = '';
  add(head, button('Back', onBack));
  const tabs = fighters.map(({ id, name }) => {
    const tab = add(head, button(many ? name.split(' ')[0]! : name, () => choose(id), 'vb-toggle'));
    tab.setAttribute('aria-label', name);
    return tab;
  });
  add(head, h('h2', 'vb-banner', many ? 'Practice' : 'Practice your ultimate'));

  const gate = add(el, h('div', 'vb-plate vb-gate'));
  const gateKanji = add(gate, h('p', 'vb-gate-kanji'));
  gateKanji.lang = 'ja';
  const gateRomaji = add(gate, h('p', 'vb-gate-romaji'));
  const gateSign = add(gate, h('p'));
  add(gate, h('p', '', 'Your camera and mic stay on this laptop.'));
  const none = add(gate, h('p', '', 'No camera or mic was found. Plug one in, then press the button again.'));
  none.setAttribute('role', 'status');
  none.hidden = true;
  const allow = add(gate, button('Turn on camera and mic', () => handlers.onAllowDevices(), 'vb-big'));
  allow.dataset.autofocus = '';

  const success = add(el, h('div', 'vb-plate vb-success'));
  success.hidden = true;
  success.setAttribute('role', 'status');
  add(success, h('p', '', 'Both read. That fires the full ultimate.'));
  add(success, button('Try again', () => {
    reset();
    handlers.onPractice(fighter);
    onChanged();
    focusFirst(el);
  }, 'vb-big'));

  const foot = add(el, h('div', 'vb-practice-foot'));
  const heard = add(foot, h('p', 'vb-heard', 'Heard: nothing yet'));
  const devices = add(foot, h('div', 'vb-devices'));
  devices.dataset.row = '';
  const rows = (['Camera', 'Mic'] as const).map((name) => {
    const row = add(devices, h('div', 'vb-device'));
    add(row, h('strong', '', name));
    const state = add(row, h('span', '', DEVICE_WORDS.off));
    state.setAttribute('role', 'status');
    const retry = add(row, button('Retry', () => handlers.onAllowDevices()));
    retry.setAttribute('aria-label', `Retry the ${name.toLowerCase()}`);
    retry.hidden = true;
    return { row, state, retry };
  });

  function reset(): void {
    done = false;
    success.hidden = true;
    heard.textContent = 'Heard: nothing yet';
  }

  function show(): void {
    gate.hidden = !gated;
    foot.hidden = gated;
    const def = FIGHTERS[fighter];
    gateKanji.textContent = def.ultKanji;
    gateRomaji.textContent = `${def.ultRomaji}: ${def.ultMeaning.toLowerCase()}`;
    gateSign.textContent = `Make the sign "${SIGN_NAMES[SIGN_OF[fighter]].toLowerCase()}" and shout the word.`;
    tabs.forEach((tab, i) => {
      const current = fighters[i]!.id === fighter;
      tab.setAttribute('aria-pressed', String(current));
      // While the plate is up, its button is the one to start on.
      tab.toggleAttribute('data-autofocus', current && !gated);
    });
  }

  function choose(id: FighterId): void {
    if (id === fighter) return;
    fighter = id;
    reset();
    show();
    handlers.onHighlight(id);
    handlers.onPractice(id);
    onChanged();
  }

  show();
  return {
    el,
    get fighter() {
      return fighter;
    },
    get gated() {
      return gated;
    },
    get done() {
      return done;
    },
    enter() {
      reset();
      show();
      handlers.onHighlight(fighter);
    },
    back: onBack,
    setFighter(id) {
      if (id === fighter) return;
      fighter = id;
      reset();
      show();
    },
    setDevices(camera, mic, searched = looked) {
      looked = searched;
      none.hidden = !looked;
      const nowGated = camera === 'off' && mic === 'off';
      const focused = hasFocus(el);
      // Until both have settled, Retry would only join the load that is running.
      const busy = settling(camera) || settling(mic);
      [camera, mic].forEach((status, i) => {
        const row = rows[i]!;
        setText(row.state, looked && status === 'off' ? NOT_FOUND : DEVICE_WORDS[status]);
        row.retry.hidden = busy || status === 'ready';
        row.row.classList.toggle('vb-ready', status === 'ready');
      });
      if (nowGated !== gated) {
        gated = nowGated;
        show();
        if (!el.hidden && !hasFocus(el)) focusFirst(el);
      }
      // A Retry that was just pressed is gone by now.
      if (focused && !hasFocus(el)) focusFirst(el);
    },
    update(view) {
      if (done) return;
      setText(heard, heardLine(view.shout.heard, FIGHTERS[fighter].ultKanji));
      if (!view.sign.ok || !view.shout.ok) return;
      done = true;
      success.hidden = false;
      focusFirst(success);
    },
    reset,
  };
}
