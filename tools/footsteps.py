"""Render the shoe library from CC0 recordings (see public/NOTICE.txt).
Usage: python3 tools/footsteps.py SOURCES
Use the Freesound HQ previews named KEY.mp3 and the six original footstep OGGs.
Requires ffmpeg, NumPy and SciPy. All shaping happens offline.
"""
from functools import lru_cache
from pathlib import Path
import json
import subprocess as sp
import sys
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

root = Path(sys.argv[1])
out = Path(__file__).resolve().parents[1] / 'src'
sr = 24000
rng = np.random.default_rng(1729)
samples = []
index = {}
slot = .48


@lru_cache(None)
def read(name):
    path = root / name if name.endswith('.ogg') else root / (name + '.mp3')
    data = sp.check_output(['ffmpeg', '-v', 'error', '-i', str(path), '-ac', '1',
                            '-ar', str(sr), '-f', 'f32le', '-'])
    return np.frombuffer(data, np.float32)


def peak(x):
    n = round(sr * .045)
    power = np.cumsum(x*x)
    return np.sqrt(np.max(power[n:] - power[:-n]) / n)


def take(name, at, band=(95, 4600), tail=.28, lead=.075):
    # Centre the contact at 80 ms. Retain the natural scuff before the heel.
    x = np.zeros(round(sr * slot))
    a = round(sr * at)
    pre = min(round(sr * lead), a)
    clip = read(name)[a-pre:a+round(sr*tail)].astype(float)
    clip = sosfilt(butter(2, band, fs=sr, btype='band', output='sos'), clip)
    f = min(round(sr * .036), pre)
    if f:
        clip[:f] *= np.sin(np.linspace(0, np.pi/2, f))**2
    n = min(round(sr * .124), len(clip)//2)
    clip[-n:] *= np.cos(np.linspace(0, np.pi/2, n))**2
    start = round(sr * .08) - pre
    x[start:start+len(clip)] = clip
    return x / peak(x)


def batch(name, clips, level=.041):
    index[name] = [len(samples), len(clips)]
    for x in clips:
        # Round hard attacks and isolate the ends of adjacent slots.
        x = np.tanh(x / (peak(x)*2.05))
        x[-1150:] *= np.cos(np.linspace(0, np.pi/2, 1150))**2
        x[:168] *= np.sin(np.linspace(0, np.pi/2, 168))**2
        samples.append(x * level/peak(x))


def layer(main, extra, amount):
    return [a + np.roll(extra[i % len(extra)], int(rng.integers(135, 575))) * amount
            for i, a in enumerate(main)]


def cuts(name, times, *args):
    return [take(name, t, *args) for t in times]


def hall(x):
    # A short diffuse mono reflection in the storage aisle. No feedback path.
    ir = rng.standard_normal(8500) * np.exp(-np.arange(8500) / 2170)
    ir[:640] = 0
    ir = sosfilt(butter(2, 3300, fs=sr, output='sos'), ir)
    return x + .57 * fftconvolve(x, ir / np.linalg.norm(ir))[:len(x)]


crew = []
for path in sorted(root.glob('*footstep*.ogg')):
    wave = read(path.name)
    hit = np.argmax(np.convolve(wave.astype(float)**2, np.ones(520), 'same'))
    crew.append(take(path.name, hit/sr, (118, 2900)))
assert len(crew) == 6
batch('crew', crew, .035)
# Paving, platform tile and tarmac have distinct heel materials.
tarmac = cuts('wet', [.74, 1.35, 1.95, 2.53, 3.16, 3.77, 4.38, 5.03, 6.27, 6.91, 7.54, 8.16],
              (91, 4450), .262)
batch('asphalt', tarmac)
stone = cuts('factory', [12.37, 13.04, 13.59, 14.16, 14.71, 15.28, 15.81, 16.37, 16.90, 18.54],
             (118, 3230), .252)
batch('pavers', layer(stone, crew, .32))
tile = cuts('tile', [.04, .93, 1.85, 2.77, 3.69, 4.61, 5.53], (108, 4200), .285)
batch('tile', layer(layer(tile, stone, .64), tarmac, .24))
spray = cuts('puddle', [.72, 1.10, 1.42, 1.8, 2.14, 2.5, 2.85], (204, 4870), .218, .048)
batch('puddle', layer(cuts('wet', [10.05, 11.36, 12.64, 14.51, 15.12, 17.58, 21.86, 24.31, 26.78],
                           (116, 3980), .238), spray, .49), .035)
grit = cuts('gravel', [.72, 1.48, 1.96, 2.53, 3.1, 3.73, 4.9, 5.56, 6.06, 6.76], (165, 3950), .278)
batch('grit', layer(tarmac[:10], grit, .88), .038)
# Preserve the actual resonances of the metal deck, treads and ladder.
plate = cuts('metal', [2.74, 3.30, 3.98, 4.7, 5.30, 5.89, 6.57, 7.28, 7.99, 8.64], (79, 3420), .34)
batch('deck', layer(plate, tarmac, .65))
rung = cuts('tread', [.02, 1.53, 3.03, 4.55, 6.04, 7.51, 9.03], (106, 4100), .33)
batch('ladder', layer(rung, tarmac, .64), .036)
stairs = cuts('stairs', [3.41, 4, 4.69, 5.28, 5.92, 6.56, 7.21, 7.83, 8.44, 9.09], (94, 2970), .35)
batch('stairs', layer(stairs, stone, .65), .035)
# Above the slab, open treads ring. Under the slab there is more room
# return and less direct sound. Use different takes at depth.
enclosed = cuts('metal', [8.64, 9.29, 9.95, 10.64, 11.37, 12.02, 12.7, 13.41, 14.06, 14.66],
                (92, 3100), .35)
batch('lowerStairs', [hall(x) for x in layer(layer(enclosed, stairs[::-1], .58), crew, .43)], .034)
room = cuts('factory', [10.2, 10.78, 11.38, 11.94, 17.45, 19.07, 19.64, 20.22, 21.41, 22.47],
            (75, 2880), .305)
rubber = cuts('vault', [1.67, 2.53, 3.02, 3.71, 4.74, 5.68, 7.51, 7.97, 8.86, 9.31],
              (275, 3790), .24)
batch('storage', [hall(sosfilt(butter(2, 1860, fs=sr, output='sos'), x))
                  for x in layer(layer(tarmac[:10], room, .36), rubber, .28)], .034)
# Short cloth and sole movements heard with a hard landing.
batch('scuff', cuts('wet', [28.02, 29.27, 30.53, 31.77, 33.64, 34.84], (145, 2760), .23), .032)

sp.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(sr),'-ac','1','-i','-',
        '-b:a','80k',str(out/'steps.mp3')],input=np.concatenate(samples).astype(np.float32).tobytes(), check=True)
table = [f'    "{name}": {json.dumps(v)}' for name,v in index.items()]
(out / 'footfalls.json').write_text('{\n  "slot": '+str(slot)+',\n  "banks": {\n'+',\n'.join(table)+'\n  }\n}\n')
print(len(samples), 'shoe contacts', len(index), 'groups')
