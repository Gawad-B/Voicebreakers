/** A person's ultimate window, its owner's: the panel, the recogniser and the signal the sim reads. */
import type { GameUi, ShoutReading, SignReading, UltRecognizer, UltView } from '../core/contracts';
import type { FighterId, MatchState, UltSignal } from '../core/types';
import { ULT_HOLD_TICKS, ULT_WINDOW_TICKS } from '../sim/constants';
import { FIGHTER_IDS } from '../ui/fighterInfo';

export function createUltWindow(recognizer: UltRecognizer, ui: GameUi) {
  const signal: UltSignal = { sign: false, shout: false, shoutPower: 0 };
  const signed: SignReading = { ok: true, progress: 1, hint: 'Got it', hands: [] };
  const shouted: ShoutReading = { ok: true, progress: 1, heard: '', level: 0, power: 0 };
  let view: UltView | null = null;
  let open = false;

  const owner = (s: MatchState): FighterId => s.fighters[s.ult?.owner ?? 0].id;

  function listen(s: MatchState): void {
    recognizer.start(owner(s));
  }

  function silence(): void {
    recognizer.stop();
  }

  return {
    signal,
    get open(): boolean {
      return open;
    },
    begin(s: MatchState): void {
      open = true;
      signal.sign = signal.shout = false;
      signal.shoutPower = 0;
      ui.openUlt(recognizer.video, false);
      listen(s);
    },
    /** Once per drawn frame. */
    frame(s: MatchState): void {
      if (!open) return;
      const { sign, shout } = recognizer.poll();
      signal.sign = sign.ok;
      signal.shout = shout.ok;
      signal.shoutPower = shout.power;
      view ??= { fighter: FIGHTER_IDS[0]!, sign, shout, camera: 'off', mic: 'off', hold: 0, time: 1 };
      view.fighter = owner(s);
      // What the sim has counted stays shown, even after a pause restarted the readers.
      view.sign = s.ult?.signOk && !sign.ok ? signed : sign;
      shouted.level = shout.level;
      view.shout = s.ult?.shoutOk && !shout.ok ? shouted : shout;
      view.camera = recognizer.camera;
      view.mic = recognizer.mic;
      view.hold = (s.ult?.holdTicks ?? 0) / ULT_HOLD_TICKS;
      view.time = 1 - s.phaseTick / ULT_WINDOW_TICKS;
      ui.updateUlt(view);
    },
    pause(): void {
      if (open) silence();
    },
    resume(s: MatchState): void {
      if (open) listen(s);
    },
    close(): void {
      if (!open) return;
      open = false;
      silence();
      ui.closeUlt();
    },
  };
}
