/** Contracts between the view, sound, recognition and UI modules. Types only. */
import type { Bone, Group, Object3D, PerspectiveCamera, Scene, Vector3, Vector4, WebGLRenderer } from 'three';
import type { ComboRecipe, ComboStep, Difficulty, Dummy, FighterId, FighterState, GameEvent, InputFrame, MatchState, PlayerIndex } from './types';

type Side = 'L' | 'R';
export type BoneName =
  | 'hips' | 'spine1' | 'spine2' | 'spine3' | 'neck' | 'head'
  | `${'shoulder' | 'upperArm' | 'foreArm' | 'hand' | 'thigh' | 'shin' | 'foot' | 'toe'}${Side}`;
export type Expression = 'calm' | 'fierce' | 'shout' | 'hurt' | 'smile' | 'closed';

export interface FighterModel {
  id: FighterId;
  root: Group;
  bones: Record<BoneName, Bone>;
  /** Ends of the swing trail: the blade for Tamsin, the lead gauntlet for Juno. */
  weaponTip: Object3D;
  weaponBase: Object3D;
  triangles: number;
  setExpression(e: Expression): void;
  /** 0..1. Overheat for Juno, ultimate charge for both. */
  setGlow(amount: number): void;
  /** Hidden while Tamsin's pendulum is thrown. */
  setWeaponVisible(visible: boolean): void;
  /** Shows the weapon's other shape, for one who has it, turned `spin` radians about the shaft: Sable's umbrella. */
  setWeaponOpen(open: boolean, spin?: number): void;
  /** What `leaveAfterimage` leaves. Goes into the scene beside `root`. */
  afterimages: Object3D;
  /** Leaves a see-through copy of the pose last shown where it stands. It fades over `seconds`, in step with `updateSprings`. */
  leaveAfterimage(seconds: number): void;
  updateSprings(dt: number): void;
  dispose(): void;
}

export type CinematicPose = 'sign' | 'charge' | 'release' | 'strike' | 'finish' | 'victim' | 'victimAir' | 'aftermath';

export interface Animator {
  /** Poses the model. `alpha` blends the previous and current tick. */
  update(prev: FighterState, now: FighterState, alpha: number, dt: number): void;
  /** Overrides the pose in a cinematic. `t` runs 0..1. Null hands control back to the fight state. */
  setCinematicPose(name: CinematicPose | null, t: number): void;
}

/** What the settings screen changes about the picture. */
export interface Graphics {
  /** Share of the full resolution, 0.5 to 1. */
  resolution: number;
  /** Goes below `resolution` by itself while frames come late. */
  adaptive: boolean;
  reflections: 'off' | 'low' | 'medium' | 'high';
  /** Sunlight bunched by moving water: on the stone under it, on the wall and on whoever stands near. */
  caustics: boolean;
  /** `high`: an edge gets softer the farther it falls from what casts it. */
  shadows: 'low' | 'medium' | 'high';
  /** Darkens creases and places where things meet, from what the camera sees. */
  occlusion: 'off' | 'low' | 'high';
  /** Light that goes into skin, hair and thin cloth and comes out again beside or behind it. */
  scattering: boolean;
  glow: 'off' | 'low' | 'high';
  /** The ACES film curve, which bends strong light toward white. Off: a plain soft shoulder. */
  film: boolean;
  /** Edges: nothing, a filter over the finished picture, or 2 or 4 samples a pixel. */
  smoothing: 'off' | 'filter' | 'x2' | 'x4';
  /** Grain, wear and folds of stone, metal and cloth. */
  materials: 'plain' | 'detailed';
  particles: 'few' | 'many';
}
export type GraphicsPreset = 'low' | 'medium' | 'high' | 'ultra';
export interface Settings {
  /** `auto` measures this computer and picks. `custom`: the person's own set. */
  preset: 'auto' | GraphicsPreset | 'custom';
  /** What is in force, whoever chose it. */
  graphics: Graphics;
  /** The person's own set, kept while a preset is on. Null until there is one. */
  custom: Graphics | null;
  /** The highest preset `auto` may pick: lowered when a fight was too much for one. */
  autoMost: GraphicsPreset;
  showFps: boolean;
  /** 0..1 */
  sfx: number;
}

export interface StageStats {
  fps: number;
  frameMs: number;
  onePercentLowFps: number;
  /** Median time the graphics chip spent on recent frames, -1 while unknown. */
  gpuMs: number;
  /** Time from one picture to the next that the screen and the browser allow, however light the picture: 16.7 at 60 a second, never less. */
  rhythmMs: number;
  renderScale: number;
  drawCalls: number;
  triangles: number;
}
/** The browser can take the graphics away at any time. `gone`: it did not bring them back in time. */
export type GraphicsState = 'lost' | 'back' | 'gone';
export interface Stage {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  stats: StageStats;
  resize(): void;
  /** Draws a frame, records timing and adjusts the render scale. */
  render(frameMs: number): void;
  setAutoScale(on: boolean): void;
  /** In force from the next frame. Costs nothing for what did not change. */
  setGraphics(g: Graphics): void;
  /** Photographs the arena as it looks now, for metal to mirror while `mood` is on. Again after the graphics came back. */
  captureSurroundings(mood: ArenaMood): void;
  /** Metal mirrors this mood's photograph from now on, and the sun shines in its colour. */
  setSurroundings(mood: ArenaMood): void;
  /** Places near the floor that darken it: x, y, z and radius in metres. Radius 0 is unused. The view fills it every frame. */
  readonly contacts: readonly Vector4[];
  /** What casts a shadow: x, y, z of its middle and the radius of a ball that holds it, 0 for not there. The view fills it every frame. */
  readonly casters: readonly Vector4[];
  /** Tells every change, and at once if the graphics are away already. */
  onGraphics(cb: (state: GraphicsState) => void): void;
}

export type ArenaMood =
  | 'dusk' | 'midnight' | 'boiler'
  | 'orchard' | 'festival' | 'beacon' | 'theatre' | 'storm' | 'organ' | 'express';
/** The court a fight is fought in, under whatever mood an ultimate lays over it. */
export type PlaceId = 'tower' | 'harbour' | 'grove' | 'playhouse' | 'station';
export interface ArenaView {
  root: Group;
  /** The mood `dusk` shows this place. */
  readonly place: PlaceId;
  /** Lets go of the place that stands and builds this one. `photograph` after it, or metal still mirrors the last. */
  setPlace(id: PlaceId): void;
  /** Cross-fades from the dusk arena to an ultimate's version. blend runs 0..1. */
  setMood(mood: ArenaMood, blend: number): void;
  update(dt: number, time: number): void;
  /** Takes the pictures that metal and wet stone mirror, one per mood. Again after the graphics came back. */
  photograph(): void;
  /** 0 dry to 1 standing water at this place on the dusk floor. 0 while another mood is on. */
  wetness(x: number, z: number): number;
  /** Sends a ring out over the wet floor from this place. `strength` runs 0..1. */
  ripple(x: number, z: number, strength: number): void;
}

export interface CameraShot { position: Vector3; target: Vector3; fov: number; roll: number }
export interface CameraRig {
  /** Camera yaw in radians, used to turn stick input into world directions. */
  readonly yaw: number;
  /** Behind `player`'s shoulder. Null: from the side, both as equals, and `yaw` is where the camera looks. */
  follow(prev: MatchState, now: MatchState, alpha: number, dt: number, player: PlayerIndex | null): void;
  setShot(shot: CameraShot): void;
  /** Returns from a shot to following, over this many seconds. */
  release(seconds: number): void;
  shake(strength: number): void;
}

/** `splash`: water thrown up from a puddle. `chips`: stone broken off wall or floor. `blast`: steam and fire all round. `slip`: where a fighter vanished. */
export type FxKind =
  | 'spark' | 'impactLight' | 'impactHeavy' | 'guard' | 'perfect' | 'dust' | 'steam' | 'ring' | 'gears' | 'ember' | 'slash'
  | 'splash' | 'chips' | 'blast' | 'slip' | 'scraps' | 'firework';
export interface Fx {
  burst(kind: FxKind, at: Vector3, opts?: { dir?: Vector3; color?: number; scale?: number }): void;
  trail(who: PlayerIndex, tip: Object3D, base: Object3D, on: boolean, color: number): void;
  /** `few` throws about half as many particles as `many`. */
  setAmount(amount: Graphics['particles']): void;
  update(dt: number): void;
  clear(): void;
}

export type SfxId =
  | 'swingLight' | 'swingHeavy' | 'hitLight' | 'hitHeavy' | 'hitLaunch' | 'cutLight' | 'cutHeavy' | 'counter' | 'clash'
  | 'guard' | 'perfectGuard' | 'guardBreak' | 'dash' | 'jump' | 'land' | 'fall' | 'chase' | 'bounce' | 'splat' | 'slip' | 'blast'
  | 'pendulum' | 'steamCharge' | 'overheat' | 'meterFull' | 'ultOpen' | 'signOk' | 'shoutOk' | 'ultRise' | 'ultBoom' | 'tick' | 'bell'
  | 'sidestep' | 'roll' | 'grab' | 'hold' | 'throwHit' | 'throwBreak'
  /** What only one fighter has: Ibo, Quill, Marlo, Nell, Sable, Odalys (`pipe` at a higher rate for each already lit), Tavi. */
  | 'seed' | 'sprout' | 'root' | 'airJump' | 'kite' | 'kiteBack' | 'hover' | 'rush' | 'lens' | 'beam' | 'beamClash'
  | 'double' | 'swap' | 'doubleHit' | 'tip' | 'wave' | 'onBeat' | 'pipe' | 'chord' | 'fullChord' | 'fullPace' | 'train'
  | 'whistle' | 'ko' | 'uiMove' | 'uiConfirm' | 'uiBack' | 'announce' | 'fight';
export interface GameAudio {
  /** Must be called from a click, key or pad press. */
  unlock(): Promise<void>;
  play(id: SfxId, opts?: { volume?: number; rate?: number }): void;
  /** Silences what a fight has left sounding. The menu's own sounds go on, and later calls to `play` are heard. */
  stopEffects(): void;
  setVolume(value: number): void;
}

/** One simple hand each, so that the other one stays on the keys. Only `bothOpen` takes two. */
export type SignId = 'oneUp' | 'fist' | 'openHand' | 'twoUp' | 'thumbUp' | 'ears' | 'threeUp' | 'bothOpen' | 'pointSide';
export type DeviceStatus = 'off' | 'asking' | 'loading' | 'ready' | 'denied' | 'failed';
export interface HandPoint { x: number; y: number; z: number }
export interface SignReading { ok: boolean; /** 0..1 hold progress */ progress: number; hint: string; hands: readonly (readonly HandPoint[])[] }
export interface ShoutReading { ok: boolean; /** 0 nothing yet, 0.5 the word may be there, 1 heard */ progress: number; heard: string; /** 0..1 live mic level */ level: number; /** 0..1 loudness of the accepted shout */ power: number }
export interface UltRecognizer {
  readonly camera: DeviceStatus;
  readonly mic: DeviceStatus;
  readonly video: HTMLVideoElement;
  /** Asks for the camera and mic and loads both models. Never rejects: failures show in the statuses. */
  prepare(): Promise<void>;
  start(fighter: FighterId): void;
  stop(): void;
  poll(): { sign: SignReading; shout: ShoutReading };
  dispose(): void;
}

/** Chosen before a fight. Without a clock a round lasts until someone falls; `rounds` is out of how many. */
export interface FightOptions { clock: boolean; rounds: 1 | 3; place: PlaceId | 'any' }

/**
 * Without `options` it is a fight with a clock, best of three. `partners`, yours and the computer's: a fight of teams.
 * With `friend`, `cpu` and the second partner are Player 2's. With `practice` it is the practice room: one against one, a
 * fight without an end, and `difficulty` says nothing.
 */
export interface MatchChoice {
  player: FighterId; cpu: FighterId; difficulty: Difficulty; options?: FightOptions; partners?: readonly [FighterId, FighterId]; friend?: true; practice?: true;
}

/** What the practice room's settings hold. `keys` and `combos`: what is shown. `place` null: the arena that stands. */
export interface RoomSetup { dummy: Dummy; meter: boolean; health: boolean; keys: boolean; combos: boolean; place: PlaceId | null }
/** A button as the practice room shows it among the person's presses. */
export type PressedButton = ComboStep | 'guard' | 'slip' | 'ult';

/** The last three are the practice room's alone. */
export type MenuAction = 'up' | 'down' | 'left' | 'right' | 'confirm' | 'back' | 'pause' | 'start' | 'options'
  | 'restart' | 'nextCombo' | 'showCombo';
/** Which the person used last. */
export type DeviceKind = 'keys' | 'pad';
export interface InputSource {
  /** Fills `out` from keyboard and gamepad, turned into world axes by the camera yaw. */
  read(cameraYaw: number, out: InputFrame): void;
  onMenu(cb: (action: MenuAction) => void): void;
  dispose(): void;
}

export type ScreenId = 'loading' | 'title' | 'mode' | 'seats' | 'select' | 'practice' | 'fight' | 'pause' | 'room' | 'settings' | 'moves' | 'results' | 'error';
export interface UiHandlers {
  onStart(choice: MatchChoice): void;
  onPractice(fighter: FighterId): void;
  /** The select or practice screen now shows this fighter. `own`: whom the person has picked, where that may be another. */
  onHighlight(fighter: FighterId, own?: FighterId): void;
  onLeavePractice(): void;
  onAllowDevices(): void;
  onPause(): void;
  onResume(): void;
  onRematch(): void;
  onQuit(): void;
  /** The practice room's settings are being opened: the fight is to stand still. */
  onRoomSettings(): void;
  /** Something in them was changed. `next` is complete. */
  onRoom(next: RoomSetup): void;
  /** Both back to the middle of the practice room. */
  onRestart(): void;
  /** The game is to play this taught combo once. */
  onShowCombo(combo: ComboRecipe): void;
  /** The person changed something. `next` is complete. */
  onSettings(next: Settings): void;
  /** The settings screen now explains this part of the picture. Null: a row that shows nowhere in particular. */
  onSettingShown(row: keyof Graphics | null): void;
  onSound(id: 'uiMove' | 'uiConfirm' | 'uiBack'): void;
}
export interface UltView {
  fighter: FighterId;
  sign: SignReading;
  shout: ShoutReading;
  camera: DeviceStatus;
  mic: DeviceStatus;
  /** 0..1 progress of holding the key for the weak version. */
  hold: number;
  /** 0..1 share of the window's time left. */
  time: number;
}
export interface GameUi {
  readonly screen: ScreenId;
  show(screen: ScreenId): void;
  setLoading(progress: number, label: string): void;
  showError(message: string): void;
  /** Covers whatever is on screen and blocks the menus, until it is called with null. */
  setNotice(message: string | null): void;
  /** Shows these settings, for instance after `auto` picked. Does not call `onSettings`. */
  setSettings(settings: Settings): void;
  /** `searched`: the browser has been asked, so a device that is `off` was not found. */
  setDevices(camera: DeviceStatus, mic: DeviceStatus, searched?: boolean): void;
  /** Called every frame in a fight. Touches the DOM only when a shown value changes. */
  updateHud(s: MatchState, player: PlayerIndex, stats: StageStats): void;
  onEvents(events: readonly GameEvent[], s: MatchState, player: PlayerIndex): void;
  openUlt(video: HTMLVideoElement, practice: boolean): void;
  updateUlt(view: UltView): void;
  closeUlt(): void;
  /** Full-screen slam of the move name. */
  cutIn(fighter: FighterId): void;
  /** The practice room's fight is in this arena. */
  setRoomPlace(place: PlaceId): void;
  setRoomDevice(device: DeviceKind): void;
  /** A button the person has just pressed in the practice room. */
  roomPress(button: PressedButton): void;
  showResults(s: MatchState, player: PlayerIndex): void;
  handleMenu(action: MenuAction): void;
}
