export const ARENA_RADIUS = 17;
export const FIGHTER_RADIUS = 0.45;
export const TICKS_PER_SECOND = 60;
export const ULT_WINDOW_TICKS = 420;
export const ULT_HOLD_TICKS = 45;

export const DT = 1 / TICKS_PER_SECOND;
export const GRAVITY = 24;
export const JUMP_SPEED = 8.5;
export const START_OFFSET = 3.5;
export const HIT_HEIGHT = 1.6;
/** How far above its owner a blow made against the air reaches, and an opener: over the highest hover. */
export const HIT_ABOVE = 3.2;
export const TOUCH_DISTANCE = FIGHTER_RADIUS * 2;

export const INTRO_TICKS = 90;
export const KO_TICKS = 120;
export const ROUND_END_TICKS = 150;

export const ACCEL_TICKS = 6;
export const TURN_PER_TICK = 0.4;
/** How early any press may come: it is remembered this long. */
export const BUFFER_TICKS = 12;
export const LAND_TICKS = 4;
export const DOWN_TICKS = 24;
export const GETUP_TICKS = 22;
/** Health bars each fighter has. Who has lost them all lies this long, and is safe for so long after getting up. */
export const HEALTH_BARS = 2;
export const FALLEN_TICKS = 60;
export const RISE_SAFE_TICKS = 40;
/** A team: one on the court, one off it. Ticks between two changes, and how high the partner drops in from, in metres. */
export const TEAM_SIZE = 2;
export const TAG_TICKS = 240;
export const TAG_HEIGHT = 2.4;
/** For so long after a blow has met the guard nobody changes places. */
export const TAG_GUARD_TICKS = 20;
/** Untouchable after getting up. Attacking ends it, but not after a second knockdown in a row. */
export const WAKE_SAFE_TICKS = 10;
/** The hit that throws a fighter clear who has been neither free for long enough nor back on the ground since the first. */
export const ESCAPE_HITS = 15;
/** A hit on someone held this long throws them clear too: slow strings would outlast the longest hold before their 15th hit. */
export const ESCAPE_HELD_TICKS = 295;
export const ESCAPE_FREE_TICKS = 30;
export const ESCAPE_LIFT = 4;
export const ESCAPE_KNOCKBACK = 7;

/** What a hit keeps of its damage by its place in the combo; the last entry holds for all later ones. */
export const COMBO_SCALING = [1, 1, 1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.45, 0.4, 0.35, 0.3] as const;

/** Upward speed a hit gives someone already in the air, and both when the attacker is up there too. */
export const AIR_POP = 3.5;
/** The same from an attacker on the ground: high enough that the next blow of a ground string may come a little late. */
export const JUGGLE_POP = 4.5;
export const SLAM_FALL = 8;
export const BOUNCE_SPEED = 7;
export const SPLAT_SPEED = 4;
export const SPLAT_TICKS = 34;
/** Someone thrown up sticks no lower: let go at floor height they would be down at once, before a blow that comes a little late. */
export const SPLAT_HEIGHT = 0.2;

export const CHASE_TICKS = 12;
export const CHASE_GAP = 1.05;
/** The tick of a chase from which air moves can start. */
export const CHASE_AIR_FROM = 6;

export const SLIP_MAX = 4;
/** One slip comes back in this time while none is ready, and in the second while at least one is. */
export const SLIP_FILL_TICKS = 900;
export const SLIP_FILL_FAST_TICKS = 480;
export const SLIP_BEHIND = 1.5;
export const SLIP_SAFE_TICKS = 18;
export const SLIP_TICKS = 12;

export const DASH_SPEED = 14;
export const DASH_TICKS = 14;
export const DASH_COOLDOWN = 20;
export const DASH_SAFE_FROM = 2;
export const DASH_SAFE_TO = 9;

export const CHIP_SHARE = 0.08;
export const GUARD_COST_SHARE = 0.35;
export const GUARD_REFILL_PER_TICK = 18 / TICKS_PER_SECOND;
export const GUARD_REFILL_DELAY = 60;
export const GUARD_BREAK_TICKS = 70;
export const PERFECT_WINDOW = 8;
export const PERFECT_STAGGER = 45;
export const PERFECT_POSE_TICKS = 12;
export const PERFECT_METER = 10;
/** For how many ticks lost health is remembered. */
export const LOSS_TICKS = 120;

export const HIT_STOP = { light: 4, heavy: 7, launch: 9 } as const;

export const METER_MAX = 100;
export const METER_PER_TICK = 1.2 / TICKS_PER_SECOND;
export const METER_WHEN_HIT = 3;
export const METER_WHEN_BLOCKING = 1;

export const SPECIAL_COOLDOWN = 240;

export const OVERHEAT_TICKS = 600;
export const OVERHEAT_SPEED = 1.15;

export const ULT_FULL_DAMAGE = 340;
export const ULT_SHOUT_BONUS = 80;
export const ULT_WEAK_DAMAGE = 220;
export const ULT_CPU_DAMAGE = 300;
export const ULT_GUARDED_SHARE = 0.3;
export const ULT_TIMEOUT_COST = 40;
export const ULT_CANCEL_COST = 25;
export const CINEMATIC_FULL_TICKS = 420;
export const CINEMATIC_WEAK_TICKS = 150;
export const CINEMATIC_DAMAGE_LEAD = 60;
export const CINEMATIC_SPACING = 6;

/** Jump let go this soon after leaving the ground is a short hop with this top. */
export const SHORT_HOP_TICKS = 5;
export const SHORT_HOP_HEIGHT = 0.75;

/** Under this the stick says nothing. */
export const STICK_DEAD = 0.15;
/** The stick is pressed when it goes from under the first to over the second. */
export const STICK_REST = 0.3;
export const STICK_PRESS = 0.6;

export const SIDESTEP_TICKS = 18;
export const SIDESTEP_LENGTH = 1.8;
export const SIDESTEP_MOST = (80 * Math.PI) / 180;
export const SIDESTEP_SAFE_FROM = 2;
export const SIDESTEP_SAFE_TO = 9;
export const SIDESTEP_LEAVE_FROM = 11;
/** A move reaching this far round catches a sidestep. */
export const SIDESTEP_CATCH_ARC = (100 * Math.PI) / 180;

export const ROLL_TICKS = 28;
export const ROLL_LENGTH = 3.4;
export const ROLL_SAFE_FROM = 3;
export const ROLL_SAFE_TO = 19;
export const ROLL_COST = 15;

/** Light and guard pressed this close together ask for a throw. */
export const THROW_PRESS_GAP = 4;
export const GRAB_STARTUP = 6;
export const GRAB_ACTIVE = 2;
export const GRAB_RECOVERY = 26;
export const GRAB_REACH = 1.3;
export const GRAB_HEIGHT = 0.5;
export const GRAB_HALF_ARC = Math.PI / 2;
export const HOLD_DISTANCE = 0.9;
/** For how long the one caught is drawn in to that distance. */
export const HOLD_DRAW_TICKS = 4;
export const GRAB_HIT_STOP = 6;
export const THROW_BREAK_TICKS = 10;
export const THROW_BREAK_PUSH = 1;
export const THROW_BREAK_PUSH_TICKS = 10;
export const THROW_AT = 22;
export const THROW_TICKS = 40;
export const THROW_DAMAGE = 90;
export const THROW_METER = 8;
/** Together they carry the thrown about 2.5 m. */
export const THROW_LIFT = 6;
export const THROW_KNOCKBACK = 5.2;

/** The distance to the beat when none is handed in. */
export const NO_BEAT = 99;
