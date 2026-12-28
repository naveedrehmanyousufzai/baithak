"""Mixes the game's sound effects from CC0 recordings (see sounds/CREDITS.md).
Usage: bake-sounds.py <game-sound-effects package> <media-cut-workbench-sounds-sfx package> <output folder>
Needs numpy and ffmpeg. Only needed to change the sounds; the app uses the finished files."""
import sys, os, subprocess, glob, numpy as np
SR = 44100
A, B, OUT = sys.argv[1:4]
rng = np.random.default_rng(7)
used, cache = set(), {}

def raw(name):
    """'impact/x' from the first package, '034' from the second."""
    if name not in cache:
        p = (glob.glob(f'{B}/audio/{name}-*.wav') if name.isdigit() else glob.glob(f'{A}/public/sounds/{name}.mp3'))[0]
        used.add(os.path.relpath(p, B if name.isdigit() else A).split('/', 1)[1])
        x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(float)
        cache[name] = x / abs(x).max()
    return cache[name]
def band(x, lo=20, hi=20000):
    """Gentle filter: 12 dB per octave outside lo..hi."""
    n = len(x) + 4096; f = np.fft.rfftfreq(n, 1 / SR); f[0] = 1e-3
    return np.fft.irfft(np.fft.rfft(x, n) / (np.sqrt(1 + (lo / f) ** 4) * np.sqrt(1 + (f / hi) ** 4)), n)[:len(x)]
def S(name, rate=1, a=0, b=None, lo=20, hi=20000, fade=0.01):
    """A piece of a recording from a to b seconds, sped up by rate, starting at its first contact."""
    x = raw(name)[int(a * SR):None if b is None else int(b * SR)]
    if a == 0:
        x = x[max(0, np.argmax(abs(x) > 0.06) - 40):]
    x = np.interp(np.arange(0, len(x) - 1, rate), np.arange(len(x)), x)
    x = band(x, lo, hi); k = min(len(x) // 2, int(fade * SR)); x[-k:] *= np.linspace(1, 0, k)
    if a: x[:80] *= np.linspace(0, 1, 80)
    return x / abs(x).max()
def mix(*parts, sec=None):
    n = max(int(p[2] * SR if len(p) > 2 else 0) + len(p[0]) for p in parts); o = np.zeros(n)
    for p in parts:
        s = int(p[2] * SR) if len(p) > 2 else 0; o[s:s + len(p[0])] += p[0] * p[1]
    return o[:int(sec * SR)] if sec else o
def fade(x, a, b):
    t = np.arange(len(x)) / SR; return x * np.clip((b - t) / (b - a), 0, 1) ** 2
def loop(x, f=0.5):
    f = int(f * SR); n = len(x) - f; r = x[:n].copy(); w = np.linspace(0, 1, f)
    r[:f] = x[:f] * np.sqrt(w) + x[n:] * np.sqrt(1 - w); return r
def grains(names, sec, per_sec, lo, hi, r0, r1, spread=2.0):
    """A ball rolling is thousands of tiny knocks: build it from real knocks."""
    o = np.zeros(int((sec + 1) * SR)); g = [S(n, r, lo=lo, hi=hi) for n in names for r in np.linspace(r0, r1, 4)]
    for at in rng.uniform(0, sec, int(sec * per_sec)):
        x = g[rng.integers(len(g))]; s = int(at * SR); x = x[:len(o) - s]; o[s:s + len(x)] += x * rng.lognormal(-1, .5) * rng.choice([-1, 1])
    return o[:int(sec * SR)]
def even(x, win=0.25):
    """Level out a long recording so that it can loop."""
    n = int(win * SR); e = np.sqrt(np.convolve(x ** 2, np.ones(n) / n, 'same')); return x / (e + e.max() * .15)
def save(name, x, peak=.9, rate='72k'):
    x = band(x, 32); x = x * peak / abs(x).max(); k = min(400, len(x) // 4)
    if name not in LOOPS: x[-k:] *= np.linspace(1, 0, k)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', rate, '-map_metadata', '-1', f'{OUT}/{name}.mp3'], input=x.astype(np.float32).tobytes(), check=True)
LOOPS = {'roll', 'slide', 'sea', 'wind', 'crowd'}

W, P, I, O, R, C = 'impact-sounds/impactWood_', 'impact-sounds/impactPlank_medium_00', 'impact-sounds/impact', 'opengameart/', 'rpg-audio/', 'casino-audio/'
# --- bowling
pins = [mix((S(f'{W}medium_00{i}', 2.3 + .17 * i, lo=350), 1), (S(f'{W}light_00{i}', 2.6, lo=500), .8), (S(O + 'wood_chop-2', 1.05 + .06 * i, hi=7000), .35), (S(R + 'chop', 1.2 + .05 * i), .3)) for i in range(4)]
for i in range(3): save(f'pin{i+1}', pins[i])
def crash(seed, n):
    r = np.random.default_rng(seed); t = np.concatenate([[0, .012, .022], np.cumsum(r.exponential(.065, n)) + .03])
    return mix((S(f'{I}Plate_heavy_000', 1, hi=500), .35), (S(W + 'heavy_003', 1.3), .55), (S(P + '4', 1.4), .5), *[(np.interp(np.arange(0, len(pins[k % 4]) - 1, q), np.arange(len(pins[k % 4])), pins[k % 4]), .95 * .94 ** k * r.uniform(.6, 1), at) for k, (at, q) in enumerate(zip(t, r.uniform(.82, 1.25, len(t))))])
save('crash1', crash(1, 13)); save('crash2', crash(5, 16))
r1 = grains([f'{W}medium_00{i}' for i in range(5)] + [P + '0', P + '3'], 5, 260, 60, 420, .7, 1.2); air = even(S(O + 'airplane-1', 1.15, 3, 9.5, lo=60, hi=350))[:len(r1)]
roll = r1 / r1.std() + .8 * air / air.std(); save('roll', loop(roll), .8)
save('drop', mix((S(W + 'heavy_003', .9), 1), (S(P + '1', .85), .8), (S(I + 'Soft_heavy_000', 1), .6)))
save('gutter', mix((S(P + '2', .8), 1), (S(W + 'heavy_001', 1), .8), (S(I + 'Plate_medium_003', .8, hi=1200), .35, .03), (S(P + '0', .9), .4, .12)))
save('machine', mix((S('133', .6, hi=2500), .5), (S('freesound/generator-1', 1.2, .5, 1.7, lo=90, hi=900), .45), (S(P + '3', .8), .8, 1.0), (S(R + 'metalLatch', .8, hi=5000), .3, 1.0)), .7)
# --- darts, archery
save('whoosh', S('008', 1.0), .7); save('fly', S('002', .9), .7)
for i in range(3): save(f'thunk{i+1}', mix((S(f'{W}light_00{i}', 1.15), 1), (S(O + 'wood_chop-5', 1.3 + .1 * i), .7), (S(f'{I}Punch_medium_00{i}', 1.7, hi=900), .5), (S(C + 'chip-lay-3', 1.1), .35)))
save('wire', mix((S(I + 'Metal_light_001', 1.7), 1), (S(I + 'Metal_light_004', 2.1), .5)), .7)
save('bow', mix((S(O + 'arrow-1', 1, .36, .78), 1), (S(O + 'whip-1', 1.1, 0, .25, lo=200), .35), (S(O + 'drum-1', .75), .3)))
save('creak', mix((S(R + 'creak1', .62, hi=3000), 1), (S(R + 'dropLeather', .7, hi=1500), .3)), .6)
for i, (a, b) in enumerate([(.7, 1.05), (1.6, 1.85)]): save(f'straw{i+1}', mix((S(O + 'arrow-1', 1, a, b), 1), (S(f'{I}Punch_medium_00{i}', 1.1, hi=700), .7), (S('impact-sounds/footstep_grass_001', 1.1), .3)))
# --- basketball: one low thump, the ball's own hollow ring, the slap of rubber
for i in range(3): save(f'bounce{i+1}', mix((S(f'{I}Soft_heavy_00{i}', 1.15), 1), (S(f'{I}Punch_heavy_00{i}', 1.25), .8), (S('158' if i % 2 else '159', 1.5), .45), (S(C + 'die-throw-1', .7, hi=1600), .2), sec=.4))
for i in range(2): save(f'rim{i+1}', mix((S(O + f'clang-{i+1}', 1.3, 0, 1.1, lo=180, fade=.5), 1), (S(f'{I}Metal_medium_00{i*3}', .8), .5), (S(f'{I}Punch_heavy_00{i}', 1.3), .5), (S(R + 'metalLatch', 1), .15, .02)))
save('board', mix((S(P + '1', 1.2), 1), (S(f'{I}Punch_heavy_003', 1.2), .7), (S(O + 'clang-3', 1.6, 0, .6, fade=.4), .2)))
save('swish', mix((S(R + 'clothBelt2', 1.1, lo=500, hi=9000), .7), (S(R + 'cloth4', 1.25, lo=250), 1, .02), (S(R + 'cloth2', 1.4, lo=300), .7, .06), sec=.5))
save('step', mix((S('impact-sounds/footstep_wood_001', 1), 1), (S('impact-sounds/footstep_concrete_002', 1.2), .5)))
# --- mini golf
save('putt', mix((S(W + 'light_004', 2.6, lo=400), 1), (S(I + 'Metal_light_004', 1.5), .4), (S(C + 'die-throw-1', 1.8), .6)))
save('kerb', mix((S(W + 'light_002', 1.7), 1), (S(P + '0', 1.7), .4)))
cupk = mix((S(C + 'die-throw-1', 1.3), 1), (S(I + 'Plate_light_002', 1.5, lo=300, hi=4500), .5), (S(W + 'light_000', 2), .6))
save('cup', mix(*[(cupk, .8 ** k, at) for k, at in enumerate([0, .09, .16, .21, .25, .275])]))
save('splash', mix((S(O + 'splash-4', 1), .7), (S(O + 'splash-3', 1.25, 0, 1.6, fade=.8), 1, .01), (S(O + 'splash-2', 1), .4)))
save('sand', S('impact-sounds/footstep_snow_002', .85, hi=6000), .6)
# --- carrom
for i in range(3): save(f'clack{i+1}', mix((S(W + f'light_00{i}', 3.4, lo=700), 1), (S(C + f'chips-collide-{i+1}', .62, hi=7000), .6), (S(C + 'die-throw-1', 2.2 + .15 * i), .7), sec=.16))
save('cushion', mix((S(W + 'light_003', 1.6), 1), (S(R + 'bookPlace3', 1.2, hi=2500), .5)))
save('pocket', mix((S(W + 'medium_002', 1.3), 1), (S(C + 'chip-lay-3', .8), .6, .02), (S(R + 'dropLeather', 1.2), .5, .04), (S(C + 'die-throw-1', 1.4), .3, .13)))
sl = np.concatenate([S(C + 'card-slide-8', .9, .1, .4), S(C + 'card-slide-7', .9, .1, .4), S(C + 'card-slide-8', .85, .12, .4)]); save('slide', loop(even(band(np.tile(sl, 3), 500, 6500), .1), .3), .6)
# --- ludo
save('dice1', S(C + 'dice-throw-1', .92)); save('dice2', S(C + 'dice-throw-2', .9))
# a piece is sent back to its yard: four jokes
save('killed1', mix((S('093'), .9), (S('089', 1, 0, .9), .7, 1.75)))
save('killed2', mix((S('087', 1.1, 0, 1), .8), (S('092', .8), .8, .3), (S('083', 1), .9, 1.15)))
save('killed3', mix((fade(S(O + 'scream-1', 1.08), .7, 1.5), .75), (S('092', .7), .5, .35), (S('090', 1, 0, .9), .9, 1.35)))
save('killed4', mix((S(O + 'bicycle_horn-1'), .85), (S(O + 'laugh-2', 1.05), .85, .75)))
save('shake', S(C + 'dice-shake-1', 1.1, 0, .85, fade=.12))
save('place', mix((S(W + 'light_001', 1.9), 1), (S(C + 'chip-lay-3', .95), .5)), .7)
# --- battleship
save('cannon', mix((S('sci-fi-sounds/lowFrequency_explosion_001', 1), 1), (S(O + 'gunshot-3', .55, 0, .8, fade=.5), .75), (S('035', .9), .5)))
save('blast', mix((S('034', .85), .9), (S('sci-fi-sounds/lowFrequency_explosion_000', .9), 1), (S('033', .8), .6, .05), (S('sci-fi-sounds/explosionCrunch_002', .8), .3, .1), (S(O + 'car_crash-1', 1, 0, 1.2, fade=.6), .25, .06)))
save('sink', mix((S('034', .6), 1), (S('sci-fi-sounds/lowFrequency_explosion_000', .7), 1, .25), (S(O + 'thunder-1', .9), .7, .1), (S(O + 'bubbles-1', .7), .5, 1.2), (S(R + 'creak1', .35), .3, .9), sec=3.6))
save('shell', mix((S(O + 'ground_slam-4', .9), .6), (S(O + 'splash-3', .75, 0, 1.6, fade=.6), 1, .02), (S(O + 'splash-1', .7), .5)))
w = [S(O + f'ocean_wave-{i}', .8, fade=.8) for i in (1, 2, 3, 4)]
sea = mix((w[3], .8), (w[0], .9, 2.2), (w[1], .6, 5.2), (w[2], .7, 6.8), (w[3], .8, 8.4), sec=11.5); save('sea', loop(sea, 1.5), .6, '56k')
save('gull', S(O + 'seagull-5', 1), .5)
wd = even(S('freesound/traffic-1', 1, 0, 6, lo=100, hi=500), 1); lv = S(O + 'leaves-1', .8, hi=5000); save('wind', loop(mix((wd / abs(wd).max(), 1), (lv, .25, 1.2), (lv, .2, 3.6), sec=5.8), 1), .5, '48k')
# --- people, buttons, results
save('clap', fade(S(O + 'applause-1', 1, 3, 6.2), 1.2, 3.1), .7)
save('cheer', fade(mix((S(O + 'crowd-1', 1, 1, 4), 1), (S(O + 'applause-1', 1, 4, 7), .7)), 1, 2.9), .75)
save('tap', S('056', 1), .6)
save('good', S('music-jingles/jingles_PIZZI04', 1), .7); save('bad', S('music-jingles/jingles_PIZZI09', .9), .7)
save('win', mix((S('music-jingles/jingles_STEEL16', 1), 1), (fade(S(O + 'applause-1', 1, 3, 6.5), 1.6, 3.4), .45, .25)), .8, '80k')
open(f'{OUT}/sources.txt', 'w').write('\n'.join(sorted(used)) + '\n')
