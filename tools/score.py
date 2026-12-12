"""Mix the Patch Graveyard cut of the Descent trailer. Python 3, NumPy, SciPy, FFmpeg and Rubber Band 4."""
from pathlib import Path
from tempfile import TemporaryDirectory
import argparse
import json
import subprocess

import numpy as np
from scipy import signal
from scipy.io.wavfile import write
from scipy.ndimage import maximum_filter1d

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('output', type=Path)
parser.add_argument('music', type=Path, help='Original stereo orchestral take, before picture sync')
args = parser.parse_args()
frames = json.loads((root / 'tools/cues.json').read_text())
cue = {k: (v - frames['island']) / 24 for k, v in frames.items()}
sr = 48000
# Keep the original music edit intact. The graveyard is a separate
# six-second passage between the REPACK blackout and the title hit.
interlude = cue['title'] - cue['graveyard']
performance = cue['out'] - interlude
length = round(cue['out'] * sr)
clock = np.arange(length) / sr
mix = np.zeros((length, 2))


def decode(path, channels=1):
    raw = subprocess.check_output([
        'ffmpeg', '-v', 'error', '-nostdin', '-i', str(path), '-f', 'f32le',
        '-ac', str(channels), '-ar', str(sr), 'pipe:1'])
    x = np.frombuffer(raw, dtype='<f4')
    return x if channels == 1 else x.reshape((-1, channels))


def gain(db):
    return np.power(10., db / 20)


def fade(data, attack=.004, release=.018):
    x = np.arange(len(data)) / sr
    v = np.minimum(1, np.minimum(x / attack, (x[-1] - x) / release))
    return data * (v if data.ndim == 1 else v[:, None])


def place(at, data, level, pan=0):
    first = round(at * sr)
    v = data[max(0, -first):min(len(data), length-first)]
    if not len(v):
        return
    if v.ndim == 1:
        v = v[:, None] * np.sqrt([1-pan, 1+pan])
    first = max(0, first)
    mix[first:first+len(v)] += v * gain(level)


def band(x, low, high):
    filt = signal.butter(2, [low, high], btype='band', fs=sr, output='sos')
    return signal.sosfilt(filt, x, axis=0)


# Pin gestures in this specific take to picture, preserving pitch. A new
# performance will have different attacks and should get its own spotting pass.
anchors = [
    (0, 0), (6.78, 6.77), (8.84, cue['teo']), (14.88, cue['run']),
    (19.06, cue['summit']), (22.90, cue['convert']), (25.62, cue['subscriber']),
    (27.86, cue['fence']), (29.96, cue['switch']), (33.20, cue['storage']),
    (36.02, cue['hard']), (38.90, cue['graveyard']), (43.4, performance)]
original = decode(args.music, 2)
if len(original) < sr * anchors[-1][0]:
    raise ValueError('Orchestral performance is incomplete')
with TemporaryDirectory() as work:
    work = Path(work)
    points = work / 'timings'
    points.write_text(''.join(f'{round(a*sr)} {round(b*sr)}\n' for a, b in anchors[1:-1]))
    write(work/'source.wav', sr, original[:round(sr*anchors[-1][0])])
    subprocess.run(['rubberband', '-q', '-3', '--centre-focus', '-D', str(performance),
                    '-M', points, work/'source.wav', work/'print.wav'], check=True)
    orchestra = decode(work/'print.wav', 2)
base = round(performance * sr)
assert abs(len(orchestra)-base) < sr*.05
orchestra = np.pad(orchestra[:base], ((0, max(0, base-len(orchestra))), (0, 0)))
# Bring forward the felt piano and first low strings. Leave headroom for
# the elevated train in the descent. Pull the hall away before the title.
dynamics = [(0, 1), (3, 1), (5.3, -1), (6.8, -2), (8.3, -3), (12, -2),
            (14.5, -.8), (19.9, -2), (21, -3), (25.8, -3), (28.8, -4),
            (31.8, -8), (32, -1), (36.2, -3), (36.5, -9), (39.98, -3),
            (40, -1), (42.22, -2), (42.9, -26), (43.37, -32),
            (43.50, -.5), (46.6, 0), (48, -28)]
orchestra = band(orchestra, 28, 20200) * gain(np.interp(clock[:base], *zip(*dynamics)))[:, None]
# Split in the rest just before the tutti. Keep both edges click-free.
cut = round((cue['graveyard']-.148)*sr)
orchestra[cut-960:cut] *= np.linspace(1, 0, 960)[:,None]
orchestra[cut:cut+960] *= np.linspace(0, 1, 960)[:,None]
music = np.concatenate((orchestra[:cut], np.zeros((length-base, 2)), orchestra[cut:]))
# Reprise the opening piano over low strings from the final chord, then
# reverse only the chord's room decay into the dive down the aisle.
at = round((cue['graveyard']-.09)*sr)
keys = fade(band(original[round(.4*sr):round(3.58*sr)], 95, 7000), .25, .98)
music[at:at+len(keys)] += keys*gain(-5)
hush = fade(band(original[round(39.55*sr):round(45.15*sr)], 38, 700), .47, 1)
music[at:at+len(hush)] += hush*gain(-7)
# Build the downbeats from the orchestra's actual bass drum and brass release.
# Keep the low end mono. Reverse the room tails only on changes of scene.
def section(a, b):
    return original[round(sr*a):round(sr*b)].mean(axis=1)


big = section(38.84, 42.7)
drum = band(section(6.68, 7.52), 28, 250)
def accent(at, level, scale=1):
    tail = signal.resample_poly(big, round(100*scale), 100)
    place(at-.065*scale, fade(band(tail, 28, 470), .025, 1.7), level)
    place(at-.084, fade(drum, .025, .54), level-1.8)


def rise(at, duration, level):
    tail = section(38.95, 38.95+duration)[::-1]
    place(at-duration, fade(band(tail, 95, 5600), duration*.75, .04), level)


accent(.09, -1)
rise(cue['home'], 1.86, -7)
accent(cue['home'], -6)
rise(6.78, 1.4, -6)
accent(6.78, -5, 2)
accent(cue['alarm'], -4)
rise(cue['run'], .72, -8)
accent(cue['run'], -5)
accent(cue['summit'], -7)
rise(cue['convert'], .74, -9)
accent(cue['fence'], -8)
rise(cue['switch'], 1.62, -8)
accent(cue['switch'], -4, 2)
accent(cue['storage'], -4)
accent(cue['hard'], -4)
rise(cue['arch'], 1.21, -7)
accent(cue['arch'], -8, 1.33)
rise(cue['marker'], .78, -9)
accent(cue['marker'], -6, 1.6)
rise(cue['title'], .88, -10)
accent(cue['title'], -1, 2)
place(cue['title']-.052, fade(big, .01, .95), -7)
# Protect the centre channel under the crew without shrinking the stereo hall.
speech = []
for name, key in [('teo', 'crew-7-0'), ('radio', 'pg19-0-dispatch'),
                  ('uma', 'case-pg19-0-solved'), ('warning', 'report-pg19-9-7'),
                  ('contest', 'ghost-7')]:
    line = band(decode(root/'public/voices'/(key+'.mp3')), 100, 11300)
    at = cue[name]
    if name == 'contest':
        # Teo's first sentence ends in the pause before “Seven chairs”.
        line = fade(line[:round((cue['aisle']-at)*sr)], .006, .025)
    stop = at + len(line)/sr
    dip = np.interp(clock, [at-.21, at+.025, stop-.15, stop+.18], [0, 1, 1, 0])
    centre = music.mean(axis=1)
    music -= (dip*(.25*centre + .14*band(centre, 340, 4800)))[:, None]
    music *= gain(-5.3*dip)[:, None]
    speech.append((at, line))
mix += music

# Physical sounds come from the same banks as the game. No electronic beat,
# repetitive warning tones or synthesized clicks in the dialogue track.
bank = decode(root/'src/districts.mp3')
locations = json.loads((root/'src/cues.json').read_text())
def sound(at, name, level, pan=0, span=None):
    offset, duration = locations[name]
    v = bank[round(offset*sr):round((offset+min(span or duration, duration))*sr)]
    place(at, fade(v, .009, min(.22, duration*.13)), level, pan)


sound(.02, 'ferry', -3, -.22)
sound(2.85, 'carriages', -2, -.17)
sound(5.15, 'tyres', 0, .29, 2.8)
sound(6.33, 'viaduct', 2, -.12, 2.12)
sound(7.33, 'pod', 1, .35)
sound(7.92, 'awning', -5, .19, 3.2)
sound(11.67, 'rotor', -1, -.29)
sound(cue['alarm'], 'relay', 1)
sound(cue['run']+.04, 'viaduct', -2, -.23)
shoes = decode(root/'src/steps.mp3')
stride = json.loads((root/'src/footfalls.json').read_text())['slot']
for j, k in enumerate([7, 12, 14, 16, 37, 40, 11, 13, 17]):
    place(cue['run'] + .169*j, shoes[round(k*stride*sr):round((k+1)*stride*sr)], 0, .1*(-1)**j)
for j in range(9):
    sound(cue['ladder']+.17+.23*j, ['bracket','latch','rack'][j%3], -4, .23*(-1)**j, .28)
sound(cue['relay'], 'cable', -5, .09, 1.6)
sound(cue['convert']+.12, 'typing', -2, .15)
for label in ['choose', 'freezeDDL', 'preflight', 'subscriber', 'binaries', 'origin', 'hold', 'sync', 'short', 'long']:
    sound(cue[label], 'enter' if label in ['subscriber','sync'] else 'relay', -4, -.24, .34)
sound(cue['hold'], 'print', -4, .2, 2.36)
sound(cue['switch'], 'receipt', -1, .18)
sound(cue['sky'], 'carriages', -3, -.22, 3.3)
sound(cue['storage'], 'spindle', 0, -.29)
sound(cue['storage']+1.72, 'drip', -2, .31)
sound(cue['hard'], 'seek', 1, -.34)
sound(cue['long'], 'bolt', 2, .24, .92)
sound(cue['graveyard']-.15, 'canopy', -2, -.21, 3.4)
sound(cue['aisle']-.28, 'awning', -2, .19, 2.63)
sound(cue['arch']-.26, 'bracket', -4, -.18)
# One isolated station bell strike, lowered to match the score's D.
# Align its attack with the seal and let the echo fall away before titles.
bell = locations['bell'][0]
strike = bank[round((bell+1.196)*sr):round((bell+1.54)*sr)]
for when, factor, level, pan in [('graveyard', 6, -3, -.28), ('seal', 3, 1, -.24)]:
    toll = fade(signal.resample_poly(strike, factor, 1), .022, .21*factor)
    place(cue[when]-.023*factor, toll, level, pan)
    place(cue[when]-.023*factor+.14, toll, level-10, -pan)
sound(cue['title'], 'wheels', -3, .18)

for at, line in speech:
    rms = np.sqrt(np.mean(line**2))
    level = -17.8 - 20*np.log10(rms)
    place(at, line, level)
    place(at+.055, line, level-29, -.33)
    place(at+.102, line, level-32, .36)

mix = fade(mix, .018, 1.06)
# Stereo-linked lookahead limiter. Leave headroom for AAC true peaks.
peak = maximum_filter1d(abs(mix).max(axis=1), 2401)
control = np.minimum(1, .817/np.maximum(peak, 1e-6))
control = signal.fftconvolve(np.pad(control, 600, mode='edge'), np.hanning(1201)/600, mode='valid')
mix *= control[:, None]
assert np.isfinite(mix).all() and np.max(abs(mix)) < .86
write(args.output, sr, np.round(mix*32767).astype(np.int16))
