import type { DeviceStatus, UltView } from '../../core/contracts';
import type { FighterId, PlayerIndex } from '../../core/types';
import { FIGHTERS } from '../../sim/fighters';
import { signArt } from '../art';
import { add, h, markup, setText } from '../dom';
import { SIGN_OF } from '../../ultimate/signs';
import { FIGHTER_INFO, SIGN_NAMES } from '../fighterInfo';
import { drawHands } from './handOverlay';
import './ult.css';

export interface UltPanel {
  el: HTMLElement;
  setFighter(id: FighterId): void;
  setPractice(practice: boolean): void;
  /** Whose window it is when two play, and what they hold for the weaker version. Null: the one player's. */
  setOwner(who: PlayerIndex | null, key?: string): void;
  attach(video: HTMLVideoElement): void;
  detach(): void;
  /** Without `searched`, what was last said about that still holds. */
  setDevices(camera: DeviceStatus, mic: DeviceStatus, searched?: boolean): void;
  update(view: UltView): void;
  /** Clears the live readings for another go. */
  reset(): void;
}

function bar(parent: Element, label: string, className: string): { row: HTMLElement; name: HTMLElement; set(share: number): void } {
  const row = add(parent, h('div', `vb-ult-bar ${className}`));
  const name = add(row, h('span', '', label));
  const fill = add(add(row, h('span', 'vb-ult-track')), h('span', 'vb-ult-fill'));
  let last = -1;
  return {
    row,
    name,
    set(share) {
      const step = Math.round(Math.min(1, Math.max(0, share)) * 200);
      if (step === last) return;
      last = step;
      fill.style.transform = `scaleX(${step / 200})`;
    },
  };
}

export function ultPanel(): UltPanel {
  const el = h('div', 'vb-ult');
  el.setAttribute('role', 'group');
  el.setAttribute('aria-label', 'Ultimate');
  const name = add(el, h('div', 'vb-ult-name'));
  const who = add(name, h('p', 'vb-ult-who'));
  who.hidden = true;
  const kanji = add(name, h('p', 'vb-ult-kanji'));
  kanji.lang = 'ja';
  const romaji = add(name, h('p', 'vb-ult-romaji'));

  const left = add(el, h('div', 'vb-ult-side vb-ult-left'));
  const signName = add(left, h('h3'));
  const art = add(left, h('div', 'vb-ult-art'));
  const hold = bar(left, 'Holding the sign', 'vb-ult-sign-progress');
  const hint = add(left, h('p', 'vb-ult-hint'));
  const signStamp = add(left, h('p', 'vb-stamp vb-stamp-sign', 'Sign'));

  const right = add(el, h('div', 'vb-ult-side vb-ult-right'));
  add(right, h('h3', '', 'Your camera'));
  const frame = add(right, h('div', 'vb-ult-camera'));
  const canvas = add(frame, h('canvas'));
  canvas.width = 640;
  canvas.height = 480;
  canvas.setAttribute('aria-hidden', 'true');
  const cameraNote = add(frame, h('p', 'vb-ult-camera-note'));
  const shoutStamp = add(right, h('p', 'vb-stamp vb-stamp-shout', 'Shout'));

  const foot = add(el, h('div', 'vb-ult-foot'));
  const mic = bar(foot, 'Mic level', 'vb-ult-mic');
  const micNote = add(foot, h('p', 'vb-ult-note'));
  const time = bar(foot, 'Time left', 'vb-ult-time');
  const weak = bar(foot, 'Hold U for a weaker version', 'vb-ult-weak');

  let fighter: FighterId | null = null;
  let practice = false;
  let video: HTMLVideoElement | null = null;
  let syllables: HTMLElement[] = [];
  let lit = 0;
  let hands: UltView['sign']['hands'] | null = null;
  let videoWidth = 0;
  let devices: [DeviceStatus, DeviceStatus] = ['ready', 'ready'];
  let looked = false;
  let owner: PlayerIndex | null = null;
  let held = 'U';

  function notes(): void {
    const [camera, microphone] = devices;
    // The Practice screen shows Retry once both have settled.
    const settling = devices.some((status) => status === 'asking' || status === 'loading');
    const instead = !practice ? ` Hold ${held} for a weaker version.` : settling ? '' : ' Use Retry below.';
    const say = (what: string, status: DeviceStatus): string => {
      if (status === 'ready') return '';
      if (status === 'asking' || status === 'loading') return `${what} is not ready yet.${practice ? ' Wait a moment.' : instead}`;
      const why = status === 'denied' ? 'is blocked' : status === 'failed' ? 'is not working' : looked ? 'was not found' : 'is off';
      return `${what} ${why}.${instead}`;
    };
    setText(cameraNote, say('The camera', camera));
    setText(micNote, say('The mic', microphone));
    cameraNote.hidden = camera === 'ready';
    micNote.hidden = microphone === 'ready';
  }

  function setDevices(camera: DeviceStatus, microphone: DeviceStatus, searched = looked): void {
    if (camera === devices[0] && microphone === devices[1] && searched === looked) return;
    devices = [camera, microphone];
    looked = searched;
    notes();
  }

  function setFighter(id: FighterId): void {
    if (id === fighter) return;
    fighter = id;
    const def = FIGHTERS[id];
    el.dataset.fighter = id;
    kanji.textContent = def.ultKanji;
    syllables = [];
    lit = 0;
    romaji.replaceChildren();
    romaji.setAttribute('aria-label', def.ultRomaji);
    for (const syllable of FIGHTER_INFO[id].syllables) {
      const el = add(romaji, h('span', 'vb-syllable', syllable));
      el.setAttribute('aria-hidden', 'true');
      syllables.push(el);
    }
    setText(signName, SIGN_NAMES[SIGN_OF[id]]);
    art.replaceChildren(markup(signArt(SIGN_OF[id])));
  }

  function light(count: number): void {
    if (count === lit) return;
    lit = count;
    syllables.forEach((s, i) => s.classList.toggle('vb-lit', i < count));
  }

  function reset(): void {
    light(0);
    hands = null;
    canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    hold.set(0);
    mic.set(0);
    time.set(1);
    weak.set(0);
    hint.textContent = '';
    signStamp.classList.remove('vb-on');
    shoutStamp.classList.remove('vb-on');
  }

  /** A media element pauses when it leaves the page, and the recogniser still reads it. */
  const keepPlaying = (v: HTMLVideoElement): void => {
    if (v.srcObject) v.play().catch(() => {});
  };

  notes();
  return {
    el,
    setFighter,
    setDevices,
    reset,
    setOwner(next, key = 'U') {
      if (next === owner && key === held) return;
      owner = next;
      held = key;
      who.hidden = next === null;
      if (next === null) el.removeAttribute('data-owner');
      else {
        el.dataset.owner = String(next);
        who.textContent = `Player ${next + 1}: make the sign and shout`;
      }
      weak.name.textContent = `Hold ${key} for a weaker version`;
      notes();
    },
    setPractice(on) {
      practice = on;
      el.classList.toggle('vb-practising', on);
      time.row.hidden = on;
      weak.row.hidden = on;
      notes();
    },
    attach(v) {
      if (video !== v) {
        video?.remove();
        video = v;
        v.classList.add('vb-ult-video');
        frame.prepend(v);
      }
      v.muted = true;
      keepPlaying(v);
    },
    detach() {
      if (!video) return;
      video.classList.remove('vb-ult-video');
      video.remove();
      keepPlaying(video);
      video = null;
    },
    update(view) {
      setFighter(view.fighter);
      setDevices(view.camera, view.mic);
      const { sign, shout } = view;
      if (video && video.videoWidth > 0 && video.videoWidth !== videoWidth) {
        videoWidth = video.videoWidth;
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        frame.style.aspectRatio = `${video.videoWidth} / ${video.videoHeight}`;
        hands = null;
      }
      if (sign.hands !== hands) {
        hands = sign.hands;
        drawHands(canvas, hands);
      }
      setText(hint, sign.hint);
      hold.set(sign.ok ? 1 : sign.progress);
      mic.set(shout.level);
      light(Math.ceil((shout.ok ? 1 : shout.progress) * syllables.length));
      time.set(view.time);
      weak.set(view.hold);
      signStamp.classList.toggle('vb-on', sign.ok);
      shoutStamp.classList.toggle('vb-on', shout.ok);
    },
  };
}
