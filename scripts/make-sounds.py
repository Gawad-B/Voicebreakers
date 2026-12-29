#!/usr/bin/env python3
"""Makes the sound effects in public/sounds. Needs numpy, scipy and ffmpeg.

    python3 scripts/make-sounds.py [id ...]

Every effect is this game's own: a few layers of real recordings (free CC0 packs from OpenGameArt, unpacked in
downloads/sounds, see THIRD_PARTY.md) over bass, cracks and ringing made here. src/audio/sfxTable.ts lists what must exist.
"""
import pathlib
import re
import subprocess
import sys

import numpy as np
from scipy import signal

SR = 48000
ROOT = pathlib.Path(__file__).resolve().parent.parent
PACKS = ROOT / 'downloads' / 'sounds'
OUT = ROOT / 'public' / 'sounds'
TAU = 2 * np.pi
FOLDERS = {'hit': 'x-independent_nu_ljudbank-hits_and_punches/hits/{}.mp3.flac',
           'break': 'x-sfx_breaking_and_falling/bfh1_{}.ogg', 'mat': 'x-100-CC0-wood-metal-SFX/{}.ogg', 'rpg': 'x-80-CC0-RPG-SFX_0/{}.ogg'}
rng = np.random.default_rng(1)
cache = {}


def rec(name, pitch=1.0, length=None, low=None, high=None, fade=0.02):
    """A recording from its first loud moment, at peak 1. `low` and `high` cut everything outside them."""
    pack, file = name.split('/')
    if name not in cache:
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(PACKS / FOLDERS[pack].format(file)), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
                             capture_output=True, check=True).stdout
        x = np.frombuffer(raw, np.float32).astype(np.float64)
        x = x / np.abs(x).max()
        start = max(0, int(np.argmax(np.abs(x) > 0.12)) - 24)
        end = len(x) - int(np.argmax(np.abs(x[::-1]) > 0.004))
        cache[name] = x[start:end]
    x = cache[name]
    if pitch != 1.0:
        x = np.interp(np.arange(0, len(x) - 1, pitch), np.arange(len(x)), x)
    if length:
        x = x[:int(length * SR)]
    x = x.copy()
    n = min(len(x), int(fade * SR))
    x[-n:] *= np.linspace(1, 0, n)
    if low:
        x = band(x, low, 'highpass')
    if high:
        x = band(x, high, 'lowpass')
    return x / (np.abs(x).max() or 1)


def band(x, freq, kind, order=2):
    return signal.sosfilt(signal.butter(order, freq, kind, fs=SR, output='sos'), x)


def times(seconds):
    return np.arange(int(seconds * SR)) / SR


def glide(a, b, seconds, t):
    return np.where(t < seconds, a * (b / a) ** (np.minimum(t, seconds) / seconds), b)


def drop(a, b, fall, tau, drive=2.5, attack=0.001):
    """Bass that falls in pitch. The drive gives it overtones, so that a small loudspeaker plays it too."""
    t = times(tau * 6)
    x = np.sin(TAU * np.cumsum(glide(a, b, fall, t)) / SR) * np.exp(-t / tau) * np.minimum(1, t / attack)
    return np.tanh(x * drive) / np.tanh(drive)


def hiss(seconds, tau, freq, width=1.0, attack=0.0006, to=None, sweep=None):
    """Noise round `freq`, gliding to `to`."""
    t = times(seconds)
    env = np.minimum(1, t / attack) * np.exp(-np.maximum(0, t - attack) / tau)
    x = rng.standard_normal(len(t))
    if to is None:
        lo, hi = freq / 2 ** (width / 2), min(freq * 2 ** (width / 2), SR * 0.46)
        x = signal.sosfilt(signal.butter(2, [lo, hi], 'bandpass', fs=SR, output='sos'), x)
    else:
        x = swept(x, glide(freq, to, sweep or seconds, t), 1.4 / width)
    x = x * env
    # A tail this long is held on purpose, and whoever asks for it shapes its end.
    if tau < seconds:
        x = let_go(x)
    return x / (np.abs(x).max() or 1)


def swept(x, freq, q):
    """A band-pass whose frequency moves, worked out in short overlapping pieces."""
    size, hop = 1024, 256
    win = np.hanning(size)
    out = np.zeros(len(x) + size)
    padded = np.concatenate([x, np.zeros(size)])
    bins = np.fft.rfftfreq(size, 1 / SR)
    for i in range(0, len(x), hop):
        f = freq[min(i, len(freq) - 1)]
        gain = 1 / np.sqrt(1 + (q * (bins / f - f / np.maximum(bins, 1))) ** 2)
        out[i:i + size] += np.fft.irfft(np.fft.rfft(padded[i:i + size] * win) * gain, size) * win
    return out[:len(x)] / 1.5


def let_go(x, part=0.3):
    """Fades the last part of a layer, so that it never stops dead inside a longer sound."""
    n = int(len(x) * part)
    x[-n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2
    return x


def crack(freq=3200, tau=0.004):
    return hiss(tau * 8, tau, freq, 2.2, 0.0002)


def ring(base, parts, seconds=None):
    """Struck metal or glass: (ratio, level, seconds to fall)."""
    seconds = seconds or max(p[2] for p in parts) * 5
    t = times(seconds)
    x = sum(level * np.exp(-t / tau) * np.sin(TAU * base * ratio * t + k) for k, (ratio, level, tau) in enumerate(parts))
    return let_go(x * np.minimum(1, t / 0.0004) / sum(p[1] for p in parts), 0.5)


CLANG = ((1, 1, 0.22), (1.47, 0.8, 0.17), (2.09, 0.7, 0.14), (2.56, 0.5, 0.1), (3.39, 0.5, 0.08), (4.98, 0.35, 0.05), (6.7, 0.25, 0.03))
BELL = ((0.5, 0.5, 1.8), (1, 0.8, 1.2), (1.183, 0.6, 0.95), (1.506, 0.35, 0.7), (2, 0.7, 0.65), (2.514, 0.3, 0.4), (2.662, 0.25, 0.35), (3.011, 0.2, 0.26), (4.166, 0.15, 0.14))


def string(freq, seconds, damp=0.996):
    """A plucked string: noise going round a loop that dulls it a little each time."""
    n = int(SR / freq)
    x = np.zeros(int(seconds * SR) + n + 1)
    x[1:n + 1] = band(rng.uniform(-1, 1, n), 5000, 'lowpass')
    for i in range(n + 1, len(x), n):
        m = min(n, len(x) - i)
        x[i:i + m] = damp * 0.5 * (x[i - n:i - n + m] + x[i - n - 1:i - n - 1 + m])
    return x[1:]


def guitar(notes, seconds, drive=14, slide_to=None):
    """A distorted chord through a loudspeaker cabinet."""
    x = sum(string(f * d, seconds)[:int(seconds * SR)] for f in notes for d in (1, 1.004))
    x = np.tanh(band(x, 90, 'highpass') * drive / len(notes))
    x = band(band(x, 85, 'highpass'), 4300, 'lowpass', 4)
    if slide_to:
        rate = glide(1, slide_to, seconds, times(seconds))
        x = np.interp(np.cumsum(rate), np.arange(len(x)), x)
    return x / np.abs(x).max()


def debris(seconds, tau, sources, count, start=0.03, pitch=(0.7, 1.3)):
    """Pieces coming down: small recordings, thick at first and then fewer."""
    out = np.zeros(int((seconds + 1) * SR))
    for at in start + rng.exponential(tau, count):
        if at > seconds:
            continue
        x = rec(sources[rng.integers(len(sources))], rng.uniform(*pitch))
        i = int(at * SR)
        out[i:i + len(x)] += x[:len(out) - i] * np.exp(-at / (tau * 2)) * rng.uniform(0.3, 1)
    return out[:int(seconds * SR)]


def lay(*layers):
    """Layers of (start in seconds, level, sound)."""
    out = np.zeros(max(int(s * SR) + len(x) for s, _, x in layers))
    for s, level, x in layers:
        i = int(s * SR)
        out[i:i + len(x)] += level * x
    return out


def room(x, wet, seconds=0.35, bright=5000, stereo=False, pre=0.008):
    """The stone court: a few early echoes, then a short tail."""
    t = times(seconds * 1.6)
    sides = []
    for side in range(2 if stereo else 1):
        tail = band(rng.standard_normal(len(t)), bright, 'lowpass') * np.exp(-t / (seconds / 3)) * np.minimum(1, t / 0.012)
        tail /= np.sqrt((tail ** 2).sum())
        for k, (at, level) in enumerate(((0.011, 0.5), (0.019, 0.4), (0.031, 0.32), (0.047, 0.22))):
            tail[int((at + side * 0.0023 * (k + 1)) * SR)] += level
        tail = band(tail, 140, 'highpass')
        wetted = signal.fftconvolve(x, tail)
        out = np.zeros(int(pre * SR) + len(wetted))
        out[:len(x)] += x
        out[int(pre * SR):] += wet * wetted
        sides.append(out)
    return np.stack(sides)


def widen(x, amount=0.25):
    """Two channels that differ in the highs only: bass stays in the middle."""
    low = band(x, 300, 'lowpass')
    high = x - low
    late = np.concatenate([np.zeros(29), high])[:len(high)]
    return np.stack([low + high * (1 - amount) + late * amount, low + high * (1 - amount) - late * amount])


def tight(x, drive, deep=0.45, bite=0.9):
    """A blow made for small loudspeakers: part of the deepest bass gives way to knock and bite, then all is pressed together."""
    x = x - (1 - deep) * band(x, 85, 'lowpass')
    knock = band(band(x, 140, 'highpass'), 420, 'lowpass')
    top = band(band(x, 1700, 'highpass'), 7500, 'lowpass')
    return np.tanh((x + 0.6 * knock + bite * top) * drive)


def heard(x):
    """Loudness of the loudest 60 ms as an ear on a small loudspeaker takes it, in dB."""
    y = np.atleast_2d(x)
    y = np.stack([band(c, 120, 'highpass') for c in y])
    n = int(0.06 * SR)
    power = np.stack([np.convolve(c ** 2, np.ones(n) / n)[:len(c)] for c in y]).mean(0)
    return 10 * np.log10(power.max() + 1e-12)


def finish(x, loud, fade=0.03, floor=0.003):
    """To its place in the mix: set the loudness, then round off peaks that would pass 0.97."""
    x = np.atleast_2d(x)
    x = np.stack([band(c, 28, 'highpass') for c in x])
    for _ in range(4):
        x = x * 10 ** ((loud - heard(x)) / 20)
        over = np.abs(x) > 0.7
        x = np.where(over, np.sign(x) * (0.7 + 0.27 * np.tanh((np.abs(x) - 0.7) / 0.27)), x)
    end = x.shape[1] - int(np.argmax(np.abs(x).max(0)[::-1] > floor))
    x = x[:, :end]
    n = min(x.shape[1], int(fade * SR))
    x[:, -n:] *= np.linspace(1, 0, n) ** 2
    return x


# ---- the effects. Each takes the number of the take. ----------------------------------------------------------------

LIGHT = ('hit/hit10', 'hit/hit11', 'hit/hit23', 'hit/hit31')
HEAVY = ('hit/hit19', 'hit/hit21', 'hit/hit24', 'hit/hit37')
BONE = ('mat/wood_breaking_01', 'break/breaking_02', 'mat/wood_cracking_04', 'break/wood_hit_03')
SNAP = ('mat/wood_cracking_01', 'mat/wood_hit_02', 'break/wood_breaking_02', 'mat/wood_cracking_01')
STEEL = ('mat/metal_hit_04', 'mat/hammer_02', 'mat/metal_open_01', 'mat/metal_sheet_01')
BLADE = ('rpg/blade_01', 'rpg/blade_03', 'mat/tools_05', 'mat/tools_08')
GLASS = ('break/glass_breaking_01', 'break/glass_breaking_02', 'break/glass_breaking_04', 'break/glass_breaking_05')
SHARDS = ('break/glass_falling_01', 'break/glass_falling_03', 'break/glass_hit_01', 'break/glass_falling_04', 'break/hit_11')
STONE = ('break/rock_breaking_01', 'break/rock_falling_02', 'break/rock_falling_08', 'break/rock_hit_01', 'break/hit_10', 'rpg/stones_04')
A = (1.0, 0.93, 1.07, 0.97)


def hit_light(k):
    return room(lay((0, 1, rec(LIGHT[k], 1.12 * A[k], 0.2)), (0, 0.55, rec(SNAP[k], 1.1)), (0, 0.5, crack(3400 * A[k], 0.003)),
                    (0.002, 0.7, drop(190 * A[k], 78, 0.05, 0.035, 2.2))), 0.16, 0.2)


def hit_heavy(k):
    body = lay((0, 1, rec(HEAVY[k], 0.94 * A[k], 0.42)), (0, 0.75, crack(2600 * A[k], 0.005)), (0.004, 0.7, rec(BONE[k], 0.85 * A[k], 0.25)),
               (0.012, 0.5, rec(SNAP[k], 0.8)), (0.002, 0.9, drop(210 * A[k], 58, 0.09, 0.075, 3.4)))
    return room(tight(body, 1.6), 0.24, 0.4)


def hit_launch(k):
    body = lay((0, 1, rec(HEAVY[k], 0.8 * A[k], 0.5)), (0, 0.9, crack(2300, 0.007)), (0.005, 0.9, rec(BONE[k], 0.72 * A[k], 0.32)),
               (0.028, 0.6, rec(BONE[(k + 1) % 4], 1.05)), (0.003, 1.1, drop(230, 48, 0.17, 0.14, 3.6)), (0.03, 0.45, hiss(0.7, 0.2, 700, 1.4, 0.06, 3400, 0.45)))
    return room(tight(body, 1.8), 0.3, 0.6, stereo=True)


def cut_light(k):
    return room(lay((0, 0.9, rec(BLADE[k], 1.1 * A[k], 0.18)), (0, 0.6, crack(5200, 0.004)), (0.004, 0.8, rec(LIGHT[k], 1.25, 0.13)),
                    (0, 0.28, ring(1480 * A[k], CLANG, 0.35)), (0.002, 0.45, drop(200, 90, 0.04, 0.028))), 0.18, 0.25, 8000)


def cut_heavy(k):
    body = lay((0, 0.9, rec(BLADE[k], 0.82 * A[k], 0.3)), (0, 0.8, crack(4300, 0.006)), (0.006, 1, rec(HEAVY[k], 1.02 * A[k], 0.36)),
               (0, 0.55, rec(STEEL[k], 0.75 * A[k])), (0.01, 0.45, rec(BONE[k], 1.1, 0.2)), (0, 0.34, ring(690 * A[k], CLANG, 0.9)),
               (0.003, 0.8, drop(200, 60, 0.08, 0.07, 3.2)))
    return room(tight(body, 1.5), 0.26, 0.45, 8000)


def counter(_):
    body = lay((0, 1, crack(1900, 0.009)), (0, 0.8, ring(392, CLANG, 1.4)), (0, 0.4, ring(415, CLANG, 1.2)), (0.045, 0.9, crack(2700, 0.006)),
               (0, 1.5, drop(130, 32, 0.4, 0.34, 3.6)), (0.045, 0.75, guitar((73.4, 110, 146.8), 1.0, 16, 0.94)), (0, 0.8, rec('mat/metal_sheet_05', 0.6)))
    env = np.exp(-np.maximum(0, np.arange(len(body)) / SR - 0.35) / 0.25)
    return room(tight(body, 1.5, 0.2, 1.2) * env, 0.32, 0.8, stereo=True)


def clash(k):
    return room(lay((0, 1, rec(LIGHT[k], 1.3 * A[k], 0.12)), (0, 0.7, rec(STEEL[k], 1.2 * A[k], 0.1)), (0, 0.7, crack(3900 * A[k], 0.003)),
                    (0.001, 0.6, drop(230, 105, 0.03, 0.022))), 0.14, 0.18)


def guard(k):
    return room(lay((0, 0.9, rec(('mat/metal_slam_01', 'break/metal_hit_05', 'break/metal_hit_04', 'mat/metal_hit_03')[k], 0.9, 0.22)),
                    (0, 0.8, rec(('mat/wood_slam_04', 'mat/wood_close_02', 'mat/wood_hit_08', 'mat/wood_close_01')[k], 0.95)),
                    (0, 0.22, ring(520 * A[k], CLANG, 0.3)), (0, 0.5, crack(2300, 0.003)), (0.001, 0.6, drop(170, 92, 0.05, 0.04))), 0.18, 0.25)


def perfect_guard(_):
    glass = ((1, 1, 0.5), (2.756, 0.55, 0.24), (5.404, 0.3, 0.1))
    x = lay((0, 1, crack(6200, 0.004)), (0, 0.6, rec('break/glass_hit_02', 1.2)), (0, 0.8, ring(1174.7, glass)), (0.055, 0.85, ring(1760, glass)),
            (0.055, 0.3, ring(1767, glass)), (0.12, 0.22, ring(3520, glass)), (0, 0.8, drop(210, 70, 0.09, 0.09)), (0.05, 0.22, hiss(0.7, 0.22, 7500, 1, 0.03)))
    return room(x, 0.4, 0.9, 9000, stereo=True)


def guard_break(_):
    x = lay((0, 1, crack(2100, 0.008)), (0, 0.9, rec('break/glass_breaking_01', 0.75)), (0.012, 0.8, rec('break/glass_breaking_04', 0.9)),
            (0, 0.9, rec('mat/metal_sheet_05', 0.7)), (0, 1.2, drop(160, 40, 0.2, 0.2, 3.2)), (0, 0.9, rec('hit/hit36', 0.85, 0.4)),
            (0.05, 0.55, debris(1.1, 0.25, SHARDS, 26)), (0.06, 0.3, debris(1.0, 0.3, ('break/metal_falling_04', 'break/metal_falling_05'), 5)))
    return room(tight(x, 1.5, 0.2, 1.5), 0.3, 0.8, 9000, stereo=True)


def splat(k):
    x = lay((0, 1, crack(1700, 0.01)), (0, 1.5, drop(125, 30, 0.3, 0.32, 3.4)), (0, 1, rec(('hit/hit35', 'hit/hit20')[k], 0.75, 0.5)),
            (0.008, 0.9, rec('break/rock_breaking_01', 0.6)), (0.014, 0.8, rec(GLASS[k], 0.7)), (0.05, 0.75, rec(GLASS[k + 2], 0.85)),
            (0.06, 0.7, debris(1.5, 0.35, STONE, 34, pitch=(0.45, 0.95))), (0.08, 0.35, debris(1.3, 0.3, SHARDS, 20)))
    return room(tight(x, 1.6, 0.15, 1.8), 0.34, 1.0, 7500, stereo=True)


def bounce(k):
    x = lay((0, 1, rec(('hit/hit07', 'hit/hit02')[k], 0.85, 0.4)), (0, 0.6, crack(1500, 0.006)), (0, 1.1, drop(120, 40, 0.12, 0.12, 3)),
            (0.01, 0.6, rec('break/rock_falling_02', 0.7)), (0.05, 0.5, debris(0.7, 0.18, STONE, 14, pitch=(0.6, 1.1))))
    return room(tight(x, 1.5, 0.2, 1.6), 0.24, 0.4)


def fall(k):
    x = lay((0, 1, rec(('break/hit_02', 'break/hit_07')[k], 1.1)), (0, 0.35, crack(1300, 0.006)), (0.05, 0.7, rec('hit/hit27', 1.0)), (0, 0.5, drop(150, 60, 0.06, 0.05)),
            (0.02, 0.4, debris(0.4, 0.12, STONE, 9)))
    return room(tight(x, 1.3, 0.2, 1.5), 0.2, 0.3)


def land(k):
    return room(lay((0, 1, rec(('break/wood_hit_03', 'mat/wood_close_01')[k], 0.9)), (0.004, 0.35, rec('rpg/stones_04', 0.9, 0.12)), (0, 0.5, drop(120, 65, 0.05, 0.035))), 0.14, 0.2)


def air(seconds, a, b, peak_at, width=1.2, q_noise=0.0):
    """Air parted by something fast: loudest at `peak_at` of its length."""
    t = times(seconds)
    rise = np.minimum(1, t / (seconds * peak_at)) ** 1.6
    away = np.exp(-np.maximum(0, t - seconds * peak_at) / (seconds * 0.17))
    x = swept(rng.standard_normal(len(t)), glide(a, b, seconds * 0.9, t), 1.4 / width) * rise * away
    return x / np.abs(x).max()


def swing_light(k):
    return lay((0, 1, air(0.16, 1500 * A[k], 4300 * A[k], 0.38)), (0, 0.35, air(0.14, 500, 1200, 0.4)))


def swing_heavy(k):
    return room(lay((0, 1, air(0.34, 420 * A[k], 1900 * A[k], 0.42, 1.5)), (0, 0.7, air(0.32, 160, 420, 0.45, 1.6)), (0.03, 0.25, air(0.25, 2600, 5200, 0.45))), 0.1, 0.2)


def dash(k):
    return room(lay((0, 0.35, rec('rpg/stones_04', 1.1, 0.1)), (0, 1, hiss(0.3, 0.07, 700 * A[k], 1.5, 0.012, 3200, 0.12)), (0, 0.6, drop(150, 70, 0.05, 0.035))), 0.12, 0.2)


def jump(k):
    return lay((0, 0.4, rec('break/wood_hit_03', 1.2, 0.05)), (0, 1, air(0.24, 700 * A[k], 2500, 0.3)), (0, 0.4, drop(130, 80, 0.04, 0.03)))


def chase(_):
    return room(lay((0, 0.8, crack(1800, 0.006)), (0, 0.8, drop(140, 60, 0.08, 0.07)), (0, 1, air(0.5, 380, 4200, 0.55, 1.4)), (0.1, 0.4, air(0.4, 1500, 7000, 0.6))), 0.2, 0.35, stereo=True)


def slip(_):
    # Gone and back: the air closes behind it, a short silence, then two tiny snaps on the other side.
    t = times(0.085)
    zip_ = np.sin(TAU * np.cumsum(glide(2600, 260, 0.085, t)) / SR) * np.minimum(1, t / 0.001) * (1 - t / 0.085)
    return room(lay((0, 0.8, crack(5200, 0.003)), (0, 0.5, zip_), (0, 1, hiss(0.12, 0.05, 7000, 1.2, 0.001, 700, 0.08)), (0.13, 0.9, crack(3600, 0.004)),
                    (0.13, 0.7, drop(260, 90, 0.05, 0.05)), (0.165, 0.5, crack(5600, 0.003))), 0.3, 0.45, 9000, stereo=True)


def sidestep(k):
    # A foot set down and cloth pulled round: short and dry, over before the next step.
    return room(lay((0, 0.7, rec('break/wood_hit_03', 1.35 * A[k], 0.05)), (0, 1, air(0.17, 900 * A[k], 3000 * A[k], 0.3)), (0, 0.45, drop(140, 80, 0.035, 0.028)),
                    (0.055, 0.4, rec('rpg/stones_04', 1.3 * A[k], 0.07))), 0.1, 0.18)


def roll(k):
    # Shoulder, back, feet: three soft thuds with cloth and grit running under them.
    return room(lay((0, 0.8, rec(('break/hit_02', 'break/hit_07')[k], 1.35, 0.12)), (0, 0.6, drop(130, 65, 0.06, 0.045)), (0.02, 0.9, air(0.4, 380 * A[k], 1500 * A[k], 0.45, 1.5)),
                    (0.14, 0.45, rec('rpg/stones_04', 0.85 * A[k], 0.14)), (0.2, 0.5, drop(110, 60, 0.05, 0.04)), (0.37, 0.7, rec('break/wood_hit_03', 1.0, 0.06)),
                    (0.37, 0.5, drop(120, 70, 0.045, 0.035))), 0.14, 0.25)


def grab(k):
    return lay((0, 1, air(0.15, 600 * A[k], 1700 * A[k], 0.5, 1.4)), (0.02, 0.35, air(0.12, 2400, 4600, 0.5)))


def hold(k):
    # Two hands closing on cloth: a slap, then the weave pulled tight.
    return room(tight(lay((0, 1, rec(LIGHT[k], 0.92, 0.12)), (0, 0.7, crack(2900 * A[k], 0.004)), (0, 0.7, drop(190, 80, 0.06, 0.045)),
                          (0.035, 0.45, hiss(0.2, 0.05, 2400, 1.1, 0.02, 1100, 0.12))), 1.4), 0.16, 0.25)


def throw_hit(k):
    # A whole body put down on stone: no sharp top, a deep floor under it and what it breaks loose.
    body = lay((0, 1, rec(('break/hit_02', 'break/hit_07')[k], 0.78, 0.5)), (0, 0.8, crack(1700, 0.009)), (0.004, 0.8, rec(HEAVY[k], 0.7, 0.45)), (0.002, 1.2, drop(190, 42, 0.18, 0.16, 3.6)),
               (0.02, 0.6, rec(BONE[k], 0.66, 0.3)), (0.03, 0.5, debris(0.7, 0.2, STONE, 14)))
    return room(tight(body, 1.8), 0.3, 0.55, stereo=True)


def throw_break(_):
    # Both hands knocked away: a hard double slap and a bright ring, clearly no hit.
    body = lay((0, 1, crack(3400, 0.005)), (0, 0.8, rec(LIGHT[0], 1.2, 0.12)), (0.04, 0.9, crack(2600, 0.006)), (0.04, 0.8, rec(LIGHT[1], 1.05, 0.14)),
               (0.04, 0.42, ring(880, CLANG, 0.6)), (0, 0.8, drop(210, 80, 0.07, 0.055)), (0.05, 0.4, air(0.3, 900, 3600, 0.3)))
    return room(tight(body, 1.4), 0.24, 0.4, 8000, stereo=True)


def blast(_):
    x = lay((0, 1, crack(1500, 0.012)), (0, 1.4, drop(150, 34, 0.25, 0.24, 3.2)), (0, 0.9, rec('rpg/spell_fire_07', 0.8)), (0, 0.8, hiss(0.7, 0.12, 500, 2.4)),
            (0.02, 0.8, hiss(1.4, 0.4, 4500, 1.8, 0.02, 1500, 1.1)), (0.02, 0.4, hiss(1.2, 0.3, 8000, 1, 0.02)))
    return room(tight(x, 1.5, 0.25, 1.3), 0.3, 0.7, 8000, stereo=True)


def pendulum(_):
    t = times(0.8)
    turn = np.sin(TAU * 5.5 * t)
    x = swept(rng.standard_normal(len(t)), 1000 + 750 * turn, 1.6) * (0.35 + 0.65 * np.maximum(0, turn)) * np.minimum(1, t / 0.03) * np.minimum(1, (0.8 - t) / 0.25)
    return room(lay((0, 0.7, rec('rpg/blade_03', 0.9)), (0, 1, x / np.abs(x).max()), (0, 0.16, ring(530, CLANG, 0.8))), 0.18, 0.3)


def steam_charge(_):
    t = times(0.47)
    x = hiss(0.47, 9, 2600, 2, 0.01) * (0.25 + 0.75 * (t / 0.47) ** 2)
    return room(np.tanh(1.2 * lay((0, 0.6, rec('mat/metal_close_01', 0.8)), (0, 0.55, x), (0.48, 1, rec('mat/metal_slam_01', 0.7)), (0.48, 1.2, drop(150, 42, 0.12, 0.12, 3)),
                                  (0.48, 0.8, crack(1800, 0.008)), (0.48, 0.5, hiss(0.5, 0.12, 4000, 1.8)))), 0.22, 0.4)


def overheat(_):
    t = times(1.1)
    climb = np.sin(TAU * np.cumsum(glide(380, 1900, 1.05, t) * (1 + 0.012 * np.sin(TAU * 11 * t))) / SR) * (t / 1.1) ** 2
    return room(np.tanh(1.2 * lay((0, 0.8, rec('mat/metal_close_01', 0.7)), (0, 0.6, hiss(1.1, 9, 500, 1.6, 0.01, 4200, 1.05) * (0.2 + 0.8 * t / 1.1)), (0, 0.3, climb),
                                  (1.1, 1, crack(1600, 0.01)), (1.1, 1.4, drop(140, 36, 0.2, 0.2, 3.2)), (1.1, 0.8, rec('rpg/spell_fire_07', 0.9)), (1.1, 0.7, hiss(0.9, 0.25, 5000, 2)))),
                0.28, 0.6, 8000, stereo=True)


def meter_full(_):
    soft = ((1, 1, 0.3), (2, 0.35, 0.16), (3.01, 0.15, 0.08))
    return room(lay((0, 0.6, drop(98, 98, 1, 0.22, 1.5, 0.02)), (0, 0.5, crack(5000, 0.003)), (0, 0.6, ring(587.3, soft)), (0.07, 0.6, ring(880, soft)), (0.14, 0.75, ring(1174.7, soft)),
                    (0.1, 0.15, hiss(0.6, 0.2, 8000, 1, 0.05))), 0.35, 0.7, 8000, stereo=True)


def ult_open(_):
    # Time stops: everything is drawn in, a blow in the deep, then only the heart.
    t = times(0.5)
    pull = hiss(0.5, 9, 6500, 1.6, 0.004, 160, 0.48) * (0.3 + 0.7 * (t / 0.5) ** 2) * np.minimum(1, (0.5 - t) / 0.012)
    heart = drop(118, 66, 0.07, 0.07, 3.4)
    return room(lay((0, 0.7, crack(3000, 0.005)), (0, 1, pull), (0.5, 1.0, drop(160, 42, 0.3, 0.3, 3.6)), (0.5, 0.9, crack(1300, 0.012)), (0.5, 0.8, ring(146.8, CLANG, 1.8)),
                    (1.15, 0.7, heart), (1.33, 0.5, heart)), 0.35, 1.0, 5000, stereo=True)


def sign_ok(_):
    return room(lay((0, 0.9, crack(3000, 0.004)), (0, 0.8, rec('mat/wood_hammer_02', 1.1)), (0, 0.8, drop(230, 95, 0.06, 0.05)), (0, 0.6, ring(587.3, ((1, 1, 0.22), (1.5, 0.6, 0.18), (3, 0.3, 0.1))))),
                0.28, 0.5, stereo=True)


def shout_ok(_):
    x = lay((0, 1, crack(2200, 0.008)), (0, 1, guitar((110, 164.8, 220), 1.1, 18)), (0, 1.2, drop(150, 50, 0.15, 0.16, 3)), (0, 0.6, rec('hit/hit21', 0.9)))
    t = np.arange(len(x)) / SR
    return room(np.tanh(x * 1.2) * np.exp(-np.maximum(0, t - 0.25) / 0.22), 0.3, 0.7, stereo=True)


def ult_rise(_):
    # 1.17 s, the way up to the last blow. It stops dead, and the blow falls into the gap.
    t = times(1.15)
    up = (t / 1.15) ** 1.7
    tone = sum(np.sign(np.sin(TAU * np.cumsum(glide(a, a * 4, 1.15, t)) / SR)) for a in (55, 55.6, 82.5))
    tone = swept(tone, glide(300, 5000, 1.1, t), 0.8)
    x = lay((0, 1, up * tone / np.abs(tone).max()), (0, 0.8, up * swept(rng.standard_normal(len(t)), glide(400, 7000, 1.15, t), 1.1)))
    at, gap = 0.0, 0.17
    while at < 1.08:
        x = lay((0, 1, x), (at, 0.2 + 0.4 * at, drop(190, 95, 0.04, 0.03)))
        at, gap = at + gap, max(0.045, gap * 0.86)
    x = x[:len(t)] * np.minimum(1, (1.15 - t) / 0.008)
    return widen(np.tanh(x * 1.1), 0.35)


def ult_boom(_):
    x = lay((0, 1.2, crack(1400, 0.016)), (0, 1.8, drop(120, 27, 0.7, 0.75, 3)), (0, 1.1, rec('hit/hit35', 0.6)), (0.02, 1, rec('rpg/spell_fire_07', 0.55)),
            (0, 1, hiss(2.2, 0.45, 380, 2.6)), (0, 0.7, hiss(1.4, 0.2, 2600, 2.6)), (0.03, 0.9, rec('break/rock_breaking_01', 0.5)), (0.11, 0.7, drop(90, 30, 0.3, 0.4, 3)),
            (0.1, 0.55, debris(2.4, 0.6, STONE, 46, pitch=(0.4, 0.9))), (0.1, 0.22, debris(2.0, 0.5, SHARDS, 20)))
    return room(tight(x, 1.7, 0.3, 1.6), 0.45, 1.8, 6500, stereo=True)


def ko(_):
    # The last blow, slowed down: the crunch stretched out, the floor dropping away, and a bell far off.
    slow = lay((0, 1, rec('hit/hit19', 0.5)), (0.012, 1, rec('mat/wood_breaking_01', 0.5)), (0.07, 0.9, rec('break/breaking_02', 0.55)), (0.15, 0.7, rec('mat/wood_cracking_04', 0.5)),
               (0.21, 0.55, rec('mat/wood_breaking_01', 0.7)))
    x = lay((0, 1.2, crack(1700, 0.014)), (0, 1.1, slow), (0, 1.7, drop(140, 26, 0.8, 0.65, 3.4)), (0, 0.8, rec('hit/hit36', 0.7)), (0.45, 0.14, band(ring(196, BELL, 2.6), 1500, 'lowpass')),
            (0.03, 0.35, hiss(1.6, 0.5, 300, 2)))
    return room(tight(x, 1.7, 0.3, 1.5), 0.42, 1.6, 6000, stereo=True)


def drum(pitch, tau, hard=1.0):
    return lay((0, 1, drop(pitch * 2.1, pitch, 0.06, tau, 2)), (0, 0.4 * hard, rec('mat/wood_slam_04', 0.8)), (0, 0.35 * hard, crack(1500, 0.006)))


def announce(_):
    roll = [(at, level, drum(p, 0.07)) for at, p, level in ((0, 96, 0.5), (0.13, 104, 0.6), (0.22, 112, 0.7), (0.29, 120, 0.8), (0.35, 128, 0.9))]
    return room(np.tanh(1.2 * lay(*roll, (0.48, 1.5, drum(58, 0.26, 1.6)), (0.48, 0.3, hiss(1.0, 0.25, 6500, 2)))), 0.35, 0.9, stereo=True)


def fight(_):
    x = lay((0, 1.4, drum(62, 0.24, 1.6)), (0, 1, guitar((82.4, 123.5, 164.8), 1.3, 18)), (0.11, 0.8, crack(2500, 0.006)), (0, 0.45, hiss(1.3, 0.35, 7000, 2.2)))
    t = np.arange(len(x)) / SR
    return room(np.tanh(x * 1.2) * np.exp(-np.maximum(0, t - 0.4) / 0.25), 0.3, 0.8, 8000, stereo=True)


def bell(_):
    return room(lay((0, 0.5, crack(2600, 0.004)), (0, 0.5, rec('mat/metal_hit_03', 0.7)), (0, 1.3, ring(233.1, BELL, 3.4)), (0, 0.5, drop(116, 116, 1, 0.3, 1.5))), 0.35, 1.2, stereo=True)


def tick(_):
    return room(lay((0, 1, rec('mat/metal_hit_05', 1.1)), (0, 0.6, rec('mat/wood_hit_06', 1.2)), (0, 0.3, ring(2100, ((1, 1, 0.012), (2.7, 0.5, 0.006))))), 0.2, 0.25)


def whistle(_):
    t = times(1.7)
    env = np.minimum(1, t / 0.04) * np.minimum(1, (1.7 - t) / 0.5)
    bend = (1 - 0.09 * np.exp(-t / 0.05)) * (1 + 0.006 * np.sin(TAU * 5.5 * t))
    tone = sum(level * (np.sin(TAU * np.cumsum(f * bend) / SR) + 0.25 * np.sin(2 * TAU * np.cumsum(f * bend) / SR)) for f, level in ((587, 1), (741, 0.8), (988, 0.6)))
    return room(env * (tone / 3 + 0.5 * hiss(1.7, 9, 3800, 1.6)), 0.35, 1.0, stereo=True)


def ui_move(_):
    return lay((0, 1, rec('mat/wood_hit_06', 1.3, 0.05)), (0, 0.4, ring(1900, ((1, 1, 0.01),))))


def ui_confirm(_):
    return room(lay((0, 0.8, rec('mat/wood_hammer_02', 1.4, 0.07)), (0, 0.6, crack(4200, 0.003)), (0.05, 0.6, ring(880, ((1, 1, 0.09), (1.5, 0.6, 0.07), (3, 0.2, 0.03)))), (0, 0.5, drop(240, 130, 0.04, 0.03))), 0.2, 0.3)


def ui_back(_):
    return room(lay((0, 1, rec('mat/wood_hit_05', 1.1)), (0.045, 0.7, rec('mat/wood_hit_05', 0.8)), (0, 0.4, drop(200, 90, 0.05, 0.03))), 0.15, 0.2)


# ---- what only one fighter has ----

def seed(k):
    # Pushed into the ground with a thumb: a hollow knock, soft earth, and one small wooden note.
    return room(lay((0, 1, rec(('mat/wood_hit_05', 'mat/wood_hit_07')[k], 0.8, 0.16)), (0, 0.8, drop(170, 62, 0.07, 0.07)), (0.01, 0.35, rec('rpg/stones_02', 0.8, 0.12, high=2500)),
                    (0.05, 0.4, ring(392 * A[k], ((1, 1, 0.09), (2.76, 0.4, 0.04), (5.4, 0.15, 0.02)), 0.5))), 0.2, 0.3)


def sprout(k):
    # Wood grows in a hurry: it creaks upward, splits the floor and snaps shut.
    body = lay((0, 0.8, rec(('mat/wood_squeak_01', 'mat/wood_squeak_02')[k], 1.25, 0.22)), (0, 0.6, air(0.2, 300, 1400, 0.8)), (0.12, 1, rec(BONE[k], 0.85, 0.35)), (0.12, 0.9, crack(2100, 0.006)),
               (0.12, 1.1, drop(180, 48, 0.11, 0.11, 3)), (0.15, 0.5, debris(0.5, 0.12, ('rpg/wood_02', 'rpg/wood_04', 'break/wood_falling_01'), 9)))
    return room(tight(body, 1.5), 0.24, 0.4)


def root(_):
    # It runs along under the stone: a rumble that comes closer, with splitting wood all the way.
    t = times(0.62)
    run = hiss(0.62, 9, 180, 1.8, 0.03, 420, 0.6) * (0.35 + 0.65 * (t / 0.62)) * (0.7 + 0.3 * np.sign(np.sin(TAU * 21 * t)))
    return room(tight(lay((0, 0.8, rec('break/rock_breaking_01', 0.75, 0.4)), (0, 1, let_go(run)), (0, 1, drop(120, 44, 0.1, 0.12, 3)), (0.05, 0.75, debris(0.6, 0.35, ('mat/wood_cracking_01', 'mat/wood_cracking_02', 'mat/wood_cracking_04'), 12, 0.02))), 1.3),
                0.22, 0.4)


def air_jump(k):
    # Paper that fills with wind at one stroke.
    return room(lay((0, 0.9, rec(('rpg/book_01', 'rpg/book_03')[k], 1.1, 0.16)), (0, 0.6, crack(1500 * A[k], 0.007)), (0, 1, air(0.26, 420 * A[k], 1900, 0.28, 1.5)), (0, 0.5, drop(170, 90, 0.05, 0.04))), 0.14, 0.25)


def kite(_):
    # A dive: the line sings downward while the paper beats faster and faster.
    t = times(0.55)
    beat = 0.55 + 0.45 * np.sin(TAU * np.cumsum(glide(16, 44, 0.5, t)) / SR)
    paper = let_go(hiss(0.55, 9, 1500, 1.8, 0.01, 3000, 0.5) * beat)
    line = np.sin(TAU * np.cumsum(glide(1500, 620, 0.5, t) * (1 + 0.006 * np.sin(TAU * 13 * t))) / SR) * np.minimum(1, t / 0.02) * (1 - t / 0.55)
    return room(lay((0, 0.7, rec('rpg/book_02', 1.2, 0.15)), (0, 1, paper), (0, 0.16, line), (0, 0.6, air(0.5, 300, 900, 0.4, 1.5))), 0.2, 0.35)


def kite_back(_):
    return room(lay((0, 1, rec('rpg/book_04', 1.35, 0.12)), (0.02, 0.5, rec('mat/keys_03', 1.2, 0.09)), (0.02, 0.35, ring(1318.5, ((1, 1, 0.06), (2, 0.3, 0.03)), 0.3))), 0.18, 0.25)


def hover(_):
    # A gas lamp turned up: the click of its valve, the pop, then light that pushes.
    return room(lay((0, 0.6, rec('rpg/lock_02', 1.1, 0.06)), (0.03, 0.9, crack(900, 0.012)), (0.03, 0.9, drop(150, 78, 0.06, 0.08)), (0.03, 1, hiss(0.5, 0.16, 900, 1.6, 0.03, 2400, 0.3)),
                    (0.03, 0.22, ring(196, ((1, 1, 0.2), (2, 0.6, 0.16), (3, 0.3, 0.1)), 0.6))), 0.18, 0.3)


def rush(_):
    return room(tight(lay((0, 1, crack(1400, 0.01)), (0, 0.9, rec('rpg/spell_fire_03', 1.0, 0.5)), (0, 1.2, drop(170, 52, 0.12, 0.13, 3)), (0, 1, air(0.5, 420, 3600, 0.35, 1.6)), (0, 0.3, rec('mat/metal_spring_01', 0.8, 0.3))), 1.3),
                0.22, 0.4, stereo=True)


def lens(_):
    # The 16 ticks in which the lens fills. A sound of its own, so that a beam that is stopped is never heard.
    fill = 16 / 60
    t = times(fill)
    rise = np.sin(TAU * np.cumsum(glide(190, 760, fill, t)) / SR) * (t / fill) ** 1.5
    light = hiss(fill, 9, 1200, 1.4, 0.01, 5200, fill) * (t / fill) ** 2
    end = np.minimum(1, (fill - t) / 0.02)
    return room(lay((0, 0.6, rec('mat/metal_spring_02', 0.9, 0.2)), (0, 0.7, rise * end), (0, 0.7, light * end)), 0.16, 0.25)


def beam(_):
    # A shutter thrown open and a column of light that hums.
    u = times(0.75)
    hum = np.tanh(2.2 * sum(level * np.sin(TAU * f * u + k) for k, (f, level) in enumerate(((98, 1), (147, 0.7), (196, 0.6), (293.7, 0.4), (587.3, 0.2))))) * np.minimum(1, u / 0.004) * np.exp(-np.maximum(0, u - 0.42) / 0.09)
    body = lay((0, 1, rec('mat/metal_slam_01', 1.1, 0.3)), (0, 1, crack(2600, 0.008)), (0, 1.2, drop(180, 46, 0.16, 0.16, 3.4)), (0, 0.5, hum), (0, 0.55, let_go(hiss(0.7, 0.3, 3800, 2, 0.002, 2200, 0.6))))
    return room(tight(body, 1.4), 0.28, 0.6, 8000, stereo=True)


def beam_clash(_):
    t = times(0.8)
    grind = np.sign(np.sin(TAU * 61 * t)) * 0.5 + 0.5
    body = lay((0, 1, crack(3600, 0.008)), (0, 0.9, rec('break/glass_hit_01', 0.8, 0.3)), (0, 1, drop(200, 55, 0.12, 0.14, 3)), (0, 0.7, let_go(hiss(0.8, 9, 2400, 2, 0.004, 4600, 0.7) * (0.35 + 0.65 * grind))), (0, 0.4, ring(293.7, CLANG, 0.9)))
    return room(tight(body, 1.4), 0.26, 0.5, 8000, stereo=True)


def double(_):
    # Card unfolded with one flick, and its foot set on the boards.
    return room(lay((0, 1, rec('rpg/book_03', 0.85, 0.2)), (0.05, 0.7, crack(1900, 0.006)), (0.05, 0.8, rec('mat/wood_hit_02', 1.15, 0.1)), (0.05, 0.5, drop(150, 85, 0.05, 0.045)), (0, 0.35, air(0.16, 700, 2200, 0.5))), 0.22, 0.35)


def swap(_):
    # A curtain torn aside and, on the other side, a wooden clack.
    return room(lay((0, 1, air(0.2, 2600, 500, 0.35, 1.7)), (0, 0.45, rec('mat/keys_05', 1.3, 0.14)), (0.13, 0.9, rec('mat/wood_hit_04', 1.25, 0.09)), (0.13, 0.8, crack(3000, 0.004)), (0.13, 0.7, drop(230, 95, 0.05, 0.05)),
                    (0.13, 0.3, ring(659.3, ((1, 1, 0.12), (1.5, 0.6, 0.1), (3, 0.2, 0.05)), 0.5))), 0.3, 0.45, 8000, stereo=True)


def double_hit(_):
    # Not flesh, card: it folds up with a flat crunch, and a rattle laughs at whoever struck it.
    body = lay((0, 1, rec('break/breaking_03', 1.15, 0.25)), (0, 0.8, rec('rpg/book_01', 0.7, 0.25)), (0, 0.8, crack(1500, 0.009)), (0, 0.7, drop(160, 80, 0.06, 0.055)), (0.11, 0.45, rec('mat/wood_hit_08', 1.5, 0.06)),
               (0.19, 0.4, rec('mat/wood_hit_08', 1.7, 0.06)), (0.26, 0.35, rec('mat/wood_hit_08', 1.9, 0.06)))
    return room(tight(body, 1.3), 0.24, 0.35)


def tip(k):
    # Laid over the cut: one clear note of steel, high and clean, so that the right distance can be heard.
    return room(lay((0, 0.8, crack(6000, 0.003)), (0, 1, ring(1975.5 * (1, 1.122)[k], ((1, 1, 0.16), (2.41, 0.5, 0.09), (4.1, 0.3, 0.05)), 0.8)), (0, 0.5, rec(BLADE[k], 1.5, 0.12, low=2500))), 0.3, 0.5, 9000, stereo=True)


def wave(_):
    # A gutter let loose: a slap on the water, then a front that rolls away hissing.
    t = times(0.9)
    churn = 0.6 + 0.4 * np.interp(t, np.linspace(0, 0.9, 40), rng.uniform(-1, 1, 40))
    front = let_go(hiss(0.9, 0.5, 700, 2.2, 0.03, 1500, 0.7) * churn, 0.5)
    drops = lay(*((at, rng.uniform(0.2, 0.7), drop(f := rng.uniform(700, 1600), f * 1.6, 0.03, 0.012, 1.2)) for at in rng.uniform(0.05, 0.75, 16)))
    return room(lay((0, 0.8, crack(1200, 0.014)), (0, 1, drop(150, 60, 0.09, 0.1, 2.6)), (0, 1, front), (0, 0.5, let_go(hiss(0.9, 0.4, 4200, 1.6, 0.05))), (0, 0.3, drops)), 0.22, 0.45, stereo=True)


def pipes(notes, seconds, bright=0.5, attack=0.012):
    """Organ pipes: whole overtones, a breath of air where each begins, a slow tremble. They play E and B."""
    t = times(seconds)
    out = np.zeros(len(t))
    for k, f in enumerate(notes):
        shake = 1 + 0.0022 * np.sin(TAU * 5.8 * t + k)
        phase = TAU * np.cumsum(f * shake * (1, 1.0018, 0.9985)[k % 3]) / SR
        out += sum(level * np.sin(n * phase + n) for n, level in ((1, 1), (2, 0.6), (3, bright), (4, 0.45 * bright), (5, 0.3 * bright), (6, 0.3 * bright), (8, 0.15 * bright)) if n * f < 15000)
    out *= np.minimum(1, t / attack) / len(notes)
    breath = lay(*((0, 0.12, hiss(0.07, 0.02, min(f * 4, 6000), 0.8, 0.004)) for f in notes))
    return lay((0, 1, let_go(out, 0.35)), (0, 1, breath))


E = 82.407  # the note all her pipes are built on


def on_beat(_):
    # Over the blow: a stab of three pipes and a drum. It says "in time" before the eye has seen it.
    return room(tight(lay((0, 1, pipes((E * 4, E * 6, E * 8), 0.26, 0.8, 0.004)), (0, 0.6, crack(2400, 0.006)), (0, 0.9, drop(165, 82.4, 0.05, 0.08, 3))), 1.2), 0.24, 0.4, stereo=True)


def pipe(_):
    # One pipe lights. Asked for at a higher rate for each that is lit already.
    return room(lay((0, 1, pipes((E * 8,), 0.3, 0.35)), (0, 0.3, rec('mat/metal_open_01', 1.5, 0.05))), 0.3, 0.45)


def chord(_):
    body = lay((0, 0.7, rec('mat/wood_slam_02', 0.9, 0.2)), (0, 1, drop(165, 41.2, 0.12, 0.16, 3)), (0, 1, pipes((E * 2, E * 3, E * 4, E * 6), 0.55, 0.7, 0.006)), (0, 0.5, crack(1700, 0.009)), (0, 0.5, let_go(hiss(0.4, 0.15, 900, 2))))
    return room(tight(body, 1.3), 0.28, 0.55, stereo=True)


def full_chord(_):
    # All seven pipes and the bellows with everything they have.
    body = lay((0, 1, crack(1500, 0.012)), (0, 0.9, rec('mat/wood_slam_04', 0.7, 0.4)), (0, 1.5, drop(165, 41.2, 0.2, 0.3, 3.4)), (0, 1.1, pipes((E, E * 1.5, E * 2, E * 3, E * 4, E * 6, E * 8), 1.3, 0.9, 0.005)),
               (0, 0.6, let_go(hiss(1.0, 0.35, 700, 2.4))), (0.02, 0.4, debris(0.7, 0.2, STONE, 10)))
    return room(tight(body, 1.5), 0.34, 0.9, 8000, stereo=True)


def full_pace(_):
    # The little wheels at the heels catch up with the feet, tick by tick, and sing.
    ticks = lay(*((at, 0.35 + 0.5 * n / 11, rec('mat/tools_02', 1.3 + 0.05 * n, 0.03)) for n, at in enumerate(0.42 * (1 - (1 - np.arange(12) / 12) ** 0.6))))
    return room(lay((0, 0.8, ticks), (0, 0.8, air(0.55, 600, 4200, 0.75, 1.5)), (0.42, 0.6, crack(4000, 0.004)), (0.42, 0.5, ring(987.8, ((1, 1, 0.16), (1.5, 0.7, 0.14), (3, 0.25, 0.06)), 0.6)), (0.42, 0.6, drop(190, 100, 0.05, 0.06))), 0.22, 0.4, stereo=True)


def train(_):
    # Past before one can turn round: it swells, passes, and its pitch falls behind it. Two short notes of a horn ride on it.
    t = times(0.6)
    horn = sum(np.sin(TAU * np.cumsum(f * glide(1.06, 0.88, 0.45, t)) / SR + f) for f in (311.1, 392.0, 466.2)) / 3
    horn = np.tanh(horn * 2.4) * np.minimum(1, t / 0.01) * (np.sin(TAU * 4.2 * t) > -0.35) * np.exp(-np.maximum(0, t - 0.25) / 0.09)
    horn = signal.fftconvolve(horn, np.hanning(480) / np.hanning(480).sum(), 'same')
    rails = lay(*((at, 0.7, rec('mat/hammer_03', 0.9, 0.05)) for at in (0, 0.05, 0.15, 0.2, 0.3, 0.35)))
    return room(tight(lay((0, 1, air(0.6, 1900, 350, 0.4, 1.8)), (0, 0.4, horn), (0, 0.5, rails), (0, 1, drop(140, 60, 0.12, 0.14, 2.8)), (0, 0.4, crack(1800, 0.008))), 1.2), 0.22, 0.4, stereo=True)


# id: how it is made, how loud its loudest moment is (dB, see heard)
MAKE = {
    'swingLight': (swing_light, -25), 'swingHeavy': (swing_heavy, -20), 'hitLight': (hit_light, -14), 'hitHeavy': (hit_heavy, -9.5), 'hitLaunch': (hit_launch, -8),
    'cutLight': (cut_light, -14.5), 'cutHeavy': (cut_heavy, -9.5), 'counter': (counter, -8.5), 'clash': (clash, -14), 'guard': (guard, -15), 'perfectGuard': (perfect_guard, -11),
    'guardBreak': (guard_break, -9), 'dash': (dash, -20), 'jump': (jump, -23), 'land': (land, -20), 'fall': (fall, -14), 'chase': (chase, -17), 'bounce': (bounce, -11.5),
    'splat': (splat, -8), 'slip': (slip, -14), 'blast': (blast, -9), 'pendulum': (pendulum, -18), 'steamCharge': (steam_charge, -13), 'overheat': (overheat, -11),
    'meterFull': (meter_full, -17), 'ultOpen': (ult_open, -11), 'signOk': (sign_ok, -14), 'shoutOk': (shout_ok, -10.5), 'ultRise': (ult_rise, -12), 'ultBoom': (ult_boom, -7.5),
    'tick': (tick, -20), 'bell': (bell, -14), 'whistle': (whistle, -16), 'ko': (ko, -7.5), 'uiMove': (ui_move, -28), 'uiConfirm': (ui_confirm, -21), 'uiBack': (ui_back, -24),
    'announce': (announce, -12), 'fight': (fight, -11),
    'sidestep': (sidestep, -21), 'roll': (roll, -18), 'grab': (grab, -22), 'hold': (hold, -14), 'throwHit': (throw_hit, -8), 'throwBreak': (throw_break, -11),
    'seed': (seed, -15), 'sprout': (sprout, -11), 'root': (root, -14), 'airJump': (air_jump, -19), 'kite': (kite, -17), 'kiteBack': (kite_back, -22), 'hover': (hover, -18), 'rush': (rush, -13),
    'beam': (beam, -9.5), 'beamClash': (beam_clash, -10), 'double': (double, -16), 'swap': (swap, -14), 'doubleHit': (double_hit, -12), 'tip': (tip, -15), 'wave': (wave, -13),
    'onBeat': (on_beat, -13), 'pipe': (pipe, -20), 'chord': (chord, -11), 'fullChord': (full_chord, -7.5), 'fullPace': (full_pace, -15), 'train': (train, -12), 'lens': (lens, -18),
}


def table():
    """What src/audio/sfxTable.ts asks for: takes for each id."""
    text = (ROOT / 'src/audio/sfxTable.ts').read_text()
    want = {}
    for name, kind, args in re.findall(r"(\w+): (small|blow|big)\(([^)]*)\)", text):
        nums = [float(a) for a in args.split(',')]
        want[name] = int(nums[1]) if kind == 'big' and len(nums) > 1 else 1 if kind == 'big' else int(nums[0])
    return want


def main():
    global rng
    want = table()
    assert set(want) == set(MAKE), f'table and maker differ: {set(want) ^ set(MAKE)}'
    chosen = sys.argv[1:] or list(MAKE)
    OUT.mkdir(parents=True, exist_ok=True)
    total = 0
    for name in chosen:
        make, loud = MAKE[name]
        for k in range(want[name]):
            rng = np.random.default_rng([list(MAKE).index(name), k])
            x = finish(make(k), loud)
            total += x.size * 4
            file = OUT / f'{name}-{k + 1}.flac'
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(x.shape[0]), '-i', '-', '-c:a', 'flac', '-sample_fmt', 's16',
                            '-compression_level', '12', str(file)], input=x.T.astype(np.float32).tobytes(), check=True)
            mid = x.mean(0)
            power = np.abs(np.fft.rfft(mid)) ** 2
            f = np.fft.rfftfreq(len(mid), 1 / SR)
            share = [100 * power[(f >= a) & (f < b)].sum() / power.sum() for a, b in ((0, 120), (120, 400), (400, 2500), (2500, 24000))]
            top = np.abs(x).max(0)
            first = 1000 * np.argmax(top > 0.02) / SR
            print(f'{name + "-" + str(k + 1):15} {x.shape[1] / SR:4.2f} s {x.shape[0]} ch  peak {top.max():.2f}  loud {heard(x):6.1f}  first {first:4.1f} ms  '
                  f'loudest at {1000 * np.argmax(top) / SR:5.0f} ms  bass {share[0]:3.0f}  low {share[1]:3.0f}  mid {share[2]:3.0f}  high {share[3]:3.0f}')
    print(f'{total / 1e6:.1f} MB when decoded, {sum(p.stat().st_size for p in OUT.glob("*.flac")) / 1e6:.1f} MB on disk')


main()
