import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/dela-gothic-one/400.css';
import './base.css';
import './menus.css';
import type { GameUi, MenuAction, ScreenId, UiHandlers } from '../core/contracts';
import { DEFAULT_SETTINGS } from '../core/settings';
import type { ComboRecipe, FighterId, GameEvent, MatchState, PlayerIndex } from '../core/types';
import type { Seats } from '../input/seats';
import { FIGHTERS } from '../sim/fighters';
import { ultKey } from './controlRows';
import { add, h } from './dom';
import { FIGHTER_IDS } from './fighterInfo';
import { createCallouts } from './hud/callouts';
import { createHud } from './hud/hud';
import { practiceHud } from './hud/practiceHud';
import { focusAgain, navigate } from './menuNav';
import { errorScreen, loadingScreen, noticePlate } from './screens/loading';
import { modeScreen } from './screens/mode';
import { movesScreen } from './screens/moves';
import { pauseScreen } from './screens/pause';
import { practiceScreen } from './screens/practice';
import { practiceSettings } from './screens/practiceSettings';
import { resultsScreen } from './screens/results';
import { seatsScreen } from './screens/seats';
import { selectScreen } from './screens/select';
import { settingsScreen } from './screens/settings';
import { titleScreen } from './screens/title';
import type { Screen } from './screens/types';
import { buildCutIn } from './ult/cutIn';
import { ultPanel } from './ult/ultPanel';

const DESIGN_WIDTH = 1280;
const DESIGN_HEIGHT = 720;
const CUT_IN_MS = 900;

/** What the practice room's fight asks of its displays, and tells them. */
export interface RoomUi {
  /** The taught combo chosen there, null while none is shown. */
  readonly roomCombo: ComboRecipe | null;
  /** After every tick of that fight, also one on which nothing happened. */
  roomTick(events: readonly GameEvent[], s: MatchState): void;
}

/** The interface, and what the practice room and the seats of two people need of it. */
export interface Ui extends GameUi, RoomUi {
  /** Who plays with what when two play, as chosen last. Null before the first time. */
  readonly seats: Seats | null;
  setSeats(seats: Seats): void;
  /** Every frame: which controllers are there, and which have a button down. */
  setPads(pads: readonly boolean[], down: readonly boolean[]): void;
  /** Two people are at the menus or in the fight. */
  readonly two: boolean;
  /** `slot`: the place of the controller it came from, null or nothing for a key. */
  handleMenu(action: MenuAction, slot?: number | null): void;
}

export function createUi(host: HTMLElement, handlers: UiHandlers): Ui {
  const root = add(host, h('div', 'vb'));
  const stage = add(root, h('div', 'vb-stage'));
  const fit = (): void => {
    const k = Math.min(window.innerWidth / DESIGN_WIDTH, window.innerHeight / DESIGN_HEIGHT) || 1;
    stage.style.width = `${window.innerWidth / k}px`;
    stage.style.height = `${window.innerHeight / k}px`;
    stage.style.transform = `scale(${k})`;
  };
  window.addEventListener('resize', fit);
  fit();

  // The font is split by character range, so ask for the very characters before the first window needs them.
  const names = FIGHTER_IDS.map((id) => FIGHTERS[id].ultKanji + FIGHTERS[id].ultRomaji).join('');
  document.fonts.load("400 92px 'Dela Gothic One'", names).catch(() => {});

  const hud = createHud();
  const panel = ultPanel();
  const callouts = createCallouts();
  let current: ScreenId = 'loading';
  let ultOpen = false;
  /** The screen before this one: where Back leads from the settings and the move list, and from the seats over a paused fight. */
  let from: ScreenId = 'title';
  /** What had the focus there, for it to return to. */
  let leftAt: Element | null = null;
  /** The person's fighter in the fight on the HUD, and the other one. */
  const playing: [FighterId, FighterId] = [FIGHTER_IDS[0]!, FIGHTER_IDS[0]!];
  /** Who asked for the pause, as far as that is known. */
  let pausedBy: PlayerIndex = 0;
  /** Two play: chosen before the fighters, and then whatever the fight on the HUD is. On the title there is one person again. */
  let friend = false;
  /** The fighter screen is for the practice room. */
  let forRoom = false;
  /** The fight on the HUD is the practice room's. */
  let inRoom = false;
  /** Whose controller has been pulled out. */
  const missing: [boolean, boolean] = [false, false];

  const goPractice = (): void => {
    show('practice');
    handlers.onPractice(practice.fighter);
  };
  const leavePractice = (): void => {
    handlers.onLeavePractice();
    show('title');
  };
  const quitTo = (screen: 'title' | 'select'): void => {
    handlers.onQuit();
    show(screen);
  };
  const goBack = (): void => show(from, leftAt);

  const openRoom = (): void => {
    handlers.onSound('uiConfirm');
    handlers.onRoomSettings();
  };
  const roomHud = practiceHud(() => handlers.onRoomSettings(), (combo) => {
    handlers.onShowCombo(combo);
    cleared();
  });
  /** The two were put back: nothing on the screen may still tell of what went on. */
  function cleared(): void {
    hud.reset();
    callouts.clear();
    cutIns.replaceChildren();
  }
  function restartRoom(): void {
    handlers.onRestart();
    cleared();
    roomHud.restart();
  }

  const loading = loadingScreen();
  const error = errorScreen();
  const notice = noticePlate();
  const practice = practiceScreen(handlers, leavePractice, () => {
    panel.reset();
    panel.setFighter(practice.fighter);
    syncPanel();
  });
  const results = resultsScreen(handlers, () => quitTo('select'));
  const settings = settingsScreen(handlers, DEFAULT_SETTINGS, (next) => hud.showFps(next.showFps), goBack);
  const moves = movesScreen(goBack);
  const leaveSeats = (to: ScreenId): void => (from === 'pause' ? goBack() : show(to));
  const seats = seatsScreen(handlers, () => leaveSeats('select'), () => leaveSeats('mode'));
  const pause = pauseScreen(handlers, () => show('settings'), () => {
    moves.setFighter(playing[pausedBy], friend ? seats.seats : null);
    show('moves');
  }, () => (inRoom ? leaveRoom() : quitTo('title')), () => show('seats'));
  const select = selectScreen({
    ...handlers,
    onStart(choice) {
      if (choice.practice) roomHud.enter();
      handlers.onStart(choice);
    },
  }, () => {
    if (forRoom) show('title', title.roomButton);
    else show(friend ? 'seats' : 'mode');
  }, () => {
    moves.setFighter(select.fighter, friend ? seats.seats : null);
    show('moves');
  });
  const title = titleScreen(() => show('mode'), () => {
    forRoom = true;
    select.setMode({ team: false, friend: false, practice: true });
    show('select');
  }, goPractice, () => show('settings'));
  const leaveRoom = (): void => {
    handlers.onQuit();
    show('title', title.roomButton);
  };
  const roomSettings = practiceSettings(handlers, {
    close: () => handlers.onResume(),
    restart() {
      restartRoom();
      handlers.onResume();
    },
    pause: () => show('pause'),
    leave: leaveRoom,
    changed: (setup) => roomHud.setup(setup),
  });
  const screens: Record<Exclude<ScreenId, 'fight'>, Screen> = {
    room: roomSettings,
    loading,
    error,
    practice,
    results,
    settings,
    moves,
    seats,
    select,
    pause,
    title,
    mode: modeScreen((choice) => {
      friend = choice.friend;
      forRoom = false;
      select.setMode(choice);
      show(friend ? 'seats' : 'select');
    }, () => show('title')),
  };

  const cutIns = h('div', 'vb-cutins');
  stage.append(hud.el, roomHud.el, panel.el, ...Object.values(screens).map((s) => s.el), callouts.el, cutIns, notice.el);
  for (const [id, screen] of Object.entries(screens)) screen.el.hidden = id !== current;
  hud.el.hidden = roomHud.el.hidden = true;

  function syncPanel(): void {
    const practising = current === 'practice';
    panel.setPractice(practising);
    panel.el.hidden = !(practising ? !practice.gated : ultOpen && current === 'fight');
    hud.el.hidden = current !== 'fight';
    hud.el.classList.toggle('vb-covered', ultOpen);
    roomHud.el.hidden = current !== 'fight' || !inRoom;
    roomHud.el.classList.toggle('vb-covered', ultOpen);
  }

  function showPause(): void {
    pause.show(friend ? seats.seats : null, missing, inRoom, roomHud.combo !== null);
  }

  /** Player 2 only where it can have been nobody else: both may be on the keyboard. */
  function playerAt(slot: number | null): PlayerIndex {
    if (!friend || !seats.seats) return 0;
    const [one, two] = seats.seats.map((seat) => (slot === null ? typeof seat !== 'number' : seat === slot));
    return two && !one ? 1 : 0;
  }

  /** `focus`: where on that screen the person left off. Without it the screen starts on its first item. */
  function show(screen: ScreenId, focus: Element | null = null): void {
    if (screen === current) return;
    from = current;
    leftAt = document.activeElement;
    current = screen;
    if (screen === 'title') friend = false;
    if (screen === 'fight') pausedBy = 0;
    for (const [id, s] of Object.entries(screens)) s.el.hidden = id !== screen;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (screen !== 'fight') {
      callouts.clear();
      cutIns.replaceChildren();
    }
    // The settings and the move list can lie over a paused ultimate.
    const overFight = screen === 'pause' || screen === 'room' || screen === 'settings' || screen === 'moves' || (screen === 'seats' && from === 'pause');
    if (screen !== 'fight' && screen !== 'practice' && !overFight) closeUlt();
    if (screen === 'pause') showPause();
    if (screen === 'practice') {
      panel.reset();
      panel.setFighter(practice.fighter);
    }
    if (screen !== 'fight') {
      screens[screen].enter?.(from);
      focusAgain(screens[screen].el, focus);
    }
    syncPanel();
  }

  function closeUlt(): void {
    if (!ultOpen) return;
    ultOpen = false;
    panel.detach();
    panel.reset();
    panel.setOwner(null);
    syncPanel();
  }

  function handleMenu(action: MenuAction, slot: number | null = null): void {
    if (!notice.el.hidden) return;
    if (current === 'fight') {
      if (inRoom) {
        if (action === 'restart') return restartRoom();
        if (action === 'nextCombo') return roomHud.nextCombo();
        if (action === 'showCombo') return roomHud.showCombo();
        if (action === 'options' || action === 'start') return openRoom();
      }
      if (action !== 'pause' && action !== 'start') return;
      pausedBy = playerAt(slot);
      handlers.onPause();
      return;
    }
    if (current === 'seats' && slot !== null && !seats.hears(slot)) return;
    // The practice room's own: under its settings, starting again still counts. The only key that goes back is Backspace.
    if (current === 'room' && (action === 'restart' || (action === 'back' && slot === null))) {
      restartRoom();
      return handlers.onResume();
    }
    if (action === 'restart' || action === 'nextCombo' || action === 'showCombo') return;
    const screen = screens[current];
    if ((action === 'start' || action === 'options') && screen.options) {
      handlers.onSound('uiConfirm');
      screen.options();
    } else if (action === 'back' || action === 'pause' || action === 'start') {
      if (!screen.back) return;
      handlers.onSound('uiBack');
      screen.back();
    } else if (action !== 'options' && navigate(screen.layer ?? screen.el, action)) handlers.onSound('uiMove');
  }

  root.addEventListener('click', (e) => {
    if (e.target instanceof Element && e.target.closest('button')) handlers.onSound('uiConfirm');
  });
  // The app turns keys into menu actions; the browser's own handling would act on them twice.
  const swallow = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLButtonElement && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();
  };
  root.addEventListener('keydown', swallow);
  root.addEventListener('keyup', swallow);

  syncPanel();

  return {
    get screen() {
      return current;
    },
    show,
    setLoading: loading.set,
    showError(message) {
      notice.set(null);
      error.set(message);
      show('error');
    },
    setNotice: notice.set,
    setSettings(next) {
      settings.set(next);
      hud.showFps(next.showFps);
    },
    setDevices(camera, mic, searched) {
      practice.setDevices(camera, mic, searched);
      panel.setDevices(camera, mic, searched);
      syncPanel();
    },
    get seats() {
      return seats.seats;
    },
    setSeats: seats.set,
    setPads(pads, down) {
      seats.setPads(pads, down);
      let changed = false;
      for (let who = 0; who < 2; who++) {
        const seat = seats.seats?.[who as PlayerIndex];
        const lost = typeof seat === 'number' && !pads[seat];
        if (lost === missing[who]) continue;
        missing[who] = lost;
        changed = true;
      }
      if (changed && current === 'pause') showPause();
    },
    get two() {
      return friend;
    },
    updateHud(s, player, stats) {
      playing[0] = s.fighters[player].id;
      playing[1] = s.fighters[player === 0 ? 1 : 0].id;
      friend = s.config.controllers[1] === 'human';
      hud.update(s, player, stats);
      const room = s.config.endless !== undefined;
      if (room) roomHud.update(s);
      if (room !== inRoom) {
        inRoom = room;
        syncPanel();
      }
      if (friend && ultOpen && s.ult) panel.setOwner(s.ult.owner, ultKey(seats.seats?.[s.ult.owner] ?? 'keys'));
      // No event marks a wind-up, so it is read from the phase. Of two, either may have to get away.
      callouts.warn(current === 'fight' && s.phase === 'ultOpener' && s.ult !== null && (friend || s.ult.owner !== player));
    },
    onEvents(events, s) {
      hud.onEvents(events, s);
      if (current === 'fight') callouts.onEvents(events, s);
    },
    openUlt(video, practising) {
      ultOpen = true;
      panel.reset();
      panel.setOwner(null);
      if (practising) {
        practice.reset();
        panel.setFighter(practice.fighter);
      }
      panel.attach(video);
      syncPanel();
    },
    updateUlt(view) {
      if (current === 'practice') {
        const gated = practice.gated;
        practice.setFighter(view.fighter);
        practice.setDevices(view.camera, view.mic);
        if (gated !== practice.gated) syncPanel();
        if (!practice.done) panel.update(view);
        practice.update(view);
      } else panel.update(view);
    },
    closeUlt,
    setRoomPlace: roomSettings.setPlace,
    setRoomDevice: (device) => roomHud.setDevice(device),
    roomPress: (pressed) => roomHud.press(pressed),
    get roomCombo() {
      return roomHud.combo;
    },
    roomTick: (events, s) => roomHud.tick(events, s),
    cutIn(fighter: FighterId) {
      const el = buildCutIn(fighter);
      cutIns.replaceChildren(el);
      window.setTimeout(() => el.remove(), CUT_IN_MS);
    },
    showResults(s, player) {
      results.fill(s, player);
      show('results');
    },
    handleMenu,
  };
}
