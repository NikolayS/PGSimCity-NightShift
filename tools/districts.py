"""Build the mono location cues. Requires ffmpeg, NumPy and SciPy.

Pass a directory containing the CC0 sources in public/NOTICE.txt. Name the
Freesound high-quality previews after their short names in the credits.
Keep the OpenGameArt ZIP files and audio in their original formats.
"""
import json
from functools import lru_cache
from pathlib import Path
from subprocess import run
import sys
from zipfile import ZipFile

import numpy as np
from scipy.signal import butter, sosfilt, resample_poly

source = Path(sys.argv[1])
out = Path(__file__).resolve().parents[1] / "src"
sr = 24000
frames = []
cues = {}


@lru_cache(None)
def recording(name):
    if name.startswith("keys"):
        with ZipFile(next(source.glob("unicae_games_keyboard_soundpack*.zip"))) as z:
            data = z.read("Human Typing/human_vel-" + name[4:] + ".wav")
    else:
        path = source / (name if "." in name else name + ".mp3")
        if not path.exists():
            path = source / path.name.replace(" ", "%20")
        data = path.read_bytes()
    result = run(["ffmpeg", "-v", "error", "-i", "pipe:0", "-ac", "1",
                  "-ar", str(sr), "-f", "f32le", "-"], input=data, capture_output=True, check=True)
    return np.frombuffer(result.stdout, dtype=np.float32)


def cut(name, start, length, speed=1):
    x = recording(name)[round(start * sr):round((start + length) * sr)]
    return x if speed == 1 else resample_poly(x, 100, round(100 * speed))


def cue(name, signal, band, fade_in, fade_out):
    # Remove rumble, soften metallic transients and match loudest 50 ms.
    x = sosfilt(butter(3, band, btype="band", fs=sr, output="sos"), signal)
    a, b = round(sr * fade_in), round(sr * fade_out)
    x[:a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    x[-b:] *= np.cos(np.linspace(0, np.pi / 2, b)) ** 2
    x = np.tanh(x / np.quantile(np.abs(x), .995) / 1.2)
    n = sr // 20
    energy = np.cumsum(x * x)
    x *= .04 / np.sqrt((energy[n:] - energy[:-n]).max() / n)
    # Padding keeps adjacent events separate even with encoder delay.
    offset = sum(map(len, frames)) + round(.06 * sr)
    cues[name] = [round(offset / sr, 4), round(len(x) / sr, 4)]
    frames.append(np.pad(x, round(.06 * sr)))


# Train passes, without the close horn blast at the start of the original.
cue("carriages", cut("express", 1.84, 5.35, .94), (67, 2600), .65, .85)
cue("wheels", cut("train", 62.48, 5.8, .93), (74, 2100), .78, 1.05)
cue("bell", cut("train", 18.94, 2.22, .85), (170, 2800), .38, .83)
cue("platform", cut("cafe", 124.9, 6.4), (170, 2750), .76, 1.3)
cue("arcade", cut("cafe", 19.92, 5.84), (155, 2100), .74, 1.28)
cue("hall", cut("cafe", 176.8, 5.26), (155, 2450), 1, 1)
cue("ticket", cut("ticket", .05, 2.24, .9), (140, 3600), .13, .42)
cue("receipt", cut("receipt", .68, 2, .86), (120, 2600), .15, .45)
cue("print", cut("press", .06, 2.45, .85), (130, 2500), .22, .36)
cue("feed", cut("press", 2.65, 1.85, .78), (125, 2100), .28, .32)
cue("typing", cut("keys005", 0, 2.66), (137, 3400), .11, .32)
cue("enter", cut("keys002", .95, 2.8), (105, 3700), .16, .24)
cue("space", cut("keys009", .23, 1.91), (125, 3900), .14, .28)
cue("elevator", cut("lift", 1.72, 6.3, .94), (103, 2900), .37, .84)
cue("slider", cut("lift", 11.7, 4.45), (90, 3250), .25, .65)
start = cut("motor", .24, 1.91, .74)
stop = cut("motor", 66.72, 2.2, .74)
blend = np.linspace(0, 1, sr // 4)
join = start[-len(blend):] * (1 - blend) + stop[:len(blend)] * blend
cue("hoist", np.concatenate([start[:-len(blend)], join, stop[len(blend):]]),
    (83, 2200), .19, .48)
cue("gears", np.concatenate([cut("mechanical2.wav", 0, .59, .70), np.zeros(6500),
                             cut("mechanical1.wav", 0, .92, .68)]), (110, 3030), .09, .14)
cue("shutter", cut("door", .05, 5.35), (76, 2700), .2, .65)
cue("ripples", cut("harbor", .15, 3.8), (142, 4900), .28, .86)
cue("lapping", cut("harbor", 16.16, 4.37), (112, 4350), .48, .72)
cue("wake", cut("harbor", 34, 5.1, .88), (75, 3650), .74, 1.15)
cue("dock", cut("harbor", 6.4, 3.9, .84), (95, 4200), .58, 1)
cue("drip", cut("water_drops_1.ogg", 1.92, 1.24, 1.15), (270, 5300), .05, .35)
cue("drops", cut("water_drops_1.ogg", 3.32, 2.55, 1.23), (205, 5500), .07, .31)
cue("gull", cut("Seagull Ambient 3.wav", 0, 1.12, .82), (680, 3400), .14, .27)
cue("call", cut("Seagull Ambient 6.wav", 0, 1.07, .78), (590, 3150), .12, .29)

run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(sr), "-ac", "1",
     "-i", "pipe:0", "-b:a", "80k", str(out / "districts.mp3")],
    input=np.concatenate(frames).astype(np.float32).tobytes(), check=True)
table = [f'  "{key}": {json.dumps(interval)}' for key, interval in cues.items()]
(out / "cues.json").write_text("{\n" + ",\n".join(table) + "\n}\n")
