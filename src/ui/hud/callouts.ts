import type { GameEvent, MatchState, PlayerIndex } from '../../core/types';
import { add, h } from '../dom';
import { firstName } from './partner';
import './callouts.css';

/** `high`: up under the clock, for a call during which the fight goes on. */
interface Call { text: string; rank: number; ms: number; high?: true }

/** Ranks at or above this wait their turn; lower ones are dropped while a bigger call is up. */
const WORTH_WAITING = 4;
/** Counter hits come in runs; the word must not stay up through all of them. */
const COUNTER_GAP_MS = 2000;

export interface Callouts {
  el: HTMLElement;
  onEvents(events: readonly GameEvent[], s: MatchState): void;
  /** Shows the dodge warning in place of any other call-out while `on`. Cheap enough for every frame. */
  warn(on: boolean): void;
  clear(): void;
}

export function buildCallout(text: string, sub = ''): HTMLElement {
  const el = h('div', 'vb-call');
  add(el, h('span', '', text));
  if (sub) add(el, h('span', 'vb-call-sub', sub));
  return el;
}

export function callFor(e: GameEvent, s: MatchState): Call | null {
  const name = (i: PlayerIndex): string => firstName(s.fighters[i].id);
  switch (e.type) {
    case 'roundStart': return { text: `Round ${e.round}`, rank: 3, ms: 1300 };
    case 'fightStart': return { text: 'Fight', rank: 3, ms: 800 };
    case 'hit': return e.counter ? { text: 'Counter', rank: 1, ms: 600 } : null;
    case 'perfectGuard': return { text: 'Perfect guard', rank: 1, ms: 800 };
    case 'guardBreak': return { text: 'Guard break', rank: 2, ms: 900 };
    case 'thrown': return { text: 'Throw', rank: 2, ms: 700 };
    case 'throwBreak': return { text: 'Break!', rank: 2, ms: 700 };
    case 'overheatStart': return { text: 'Overheat', rank: 2, ms: 1000 };
    case 'ultFizzle': return e.reason === 'cancel' ? null : { text: 'Ultimate missed', rank: 2, ms: 1000 };
    case 'roundLost': {
      const down = e.who === null ? 'Both are down' : `${name(e.who)} is down`;
      return { text: e.onTime ? `Time! ${down}` : down, rank: 5, ms: 1100, high: true };
    }
    case 'ko': return { text: 'KO', rank: 5, ms: 1600 };
    case 'timeUp':
      if (e.winner === null) return { text: 'Time! Level: clock restarts', rank: 5, ms: 1600, high: true };
      return { text: 'Time up', rank: 5, ms: 1100 };
    case 'roundEnd': {
      const { partner } = s.fighters[e.winner];
      return { text: partner === null ? `${name(e.winner)} wins` : `${name(e.winner)} and ${firstName(partner)} win`, rank: 4, ms: 1500 };
    }
    default: return null;
  }
}

export function createCallouts(): Callouts {
  const el = h('div', 'vb-calls');
  el.setAttribute('role', 'status');
  const slot = add(el, h('div', 'vb-call-slot'));
  const alert = add(el, buildCallout('Dash!', 'or guard'));
  alert.classList.add('vb-warn');
  alert.hidden = true;
  let warning = false;
  let current: Call | null = null;
  let next: Call | null = null;
  let timer = 0;
  let counterAt = -Infinity;

  function play(call: Call): void {
    current = call;
    window.clearTimeout(timer);
    const node = buildCallout(call.text);
    if (call.high) node.classList.add('vb-high');
    node.style.animationDuration = `${call.ms}ms`;
    slot.replaceChildren(node);
    timer = window.setTimeout(() => {
      current = null;
      slot.replaceChildren();
      const waiting = next;
      next = null;
      if (waiting) play(waiting);
    }, call.ms);
  }

  function warn(on: boolean): void {
    if (on === warning) return;
    warning = on;
    alert.hidden = !on;
    slot.hidden = on;
  }

  return {
    el,
    warn,
    onEvents(events, s) {
      for (const e of events) {
        const call = callFor(e, s);
        if (!call) continue;
        if (!current || call.rank >= current.rank) {
          if (e.type === 'hit') {
            const now = performance.now();
            if (now - counterAt < COUNTER_GAP_MS) continue;
            counterAt = now;
          }
          next = null;
          play(call);
        } else if (call.rank >= WORTH_WAITING) next = call;
      }
    },
    clear() {
      window.clearTimeout(timer);
      current = next = null;
      counterAt = -Infinity;
      slot.replaceChildren();
      warn(false);
    },
  };
}
