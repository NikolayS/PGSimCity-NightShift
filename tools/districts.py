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
    if name.startswith("chain"):
        with ZipFile(source / "winch.zip") as z:
            data = z.read("winch - Marker #" + name[5:] + ".wav")
    elif name.startswith("keys"):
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

# More than one take per machine, with separate sounds for the street,
# archive, WAL writer and data directory. Never tile a section of room tone.
cue("viaduct", cut("metro", 8.66, 5.62), (84, 2470), .76, 1.21)
cue("crossing", cut("pass", .45, 4.43), (95, 2550), .76, 1.14)
cue("tyres", cut("car", .16, 3.67, .93), (93, 2350), .52, 1.04)
cue("cycle", cut("bike", 3.98, 1.52, .72), (350, 2980), .075, .42)
cue("awning", cut("drop", 10.84, 3.92, .88), (173, 3470), .48, .91)
cue("gutter", cut("drop", 37.51, 2.88), (209, 3980), .31, .7)
cue("rainpipe", cut("drop", 81.31, 3.81, 1.05), (195, 4110), .56, .86)
cue("ferry", cut("horn", 1.42, 4.43), (100, 1660), .56, 1.26)
cue("tide", cut("harbor", 24.06, 4.34, 1.08), (140, 4650), .63, .96)
cue("trolley", cut("trolley", 4.12, 3.01, .79), (100, 2520), .44, .65)
cue("waggon", cut("trolley", 14.06, 2.89, .65), (123, 2170), .48, .92)
cue("queue", cut("cafe", 64.21, 4.6), (190, 2760), .73, 1.01)
cue("punch", cut("press", 1.04, 1.29, 1.08), (109, 3230), .11, .35)
cue("bolt", cut("lift", 23.1, 2.21, .83), (147, 3000), .13, .38)
cue("clutch", cut("chain5", .03, 1.67, .59), (103, 2230), .13, .39)
cue("winch", cut("chain6", .03, 1.86, .67), (118, 2090), .2, .41)
cue("rack", cut("robot", 1.56, 1.28, .74), (141, 3290), .14, .33)
cue("spindle", cut("disk", 7.25, 1.93, .78), (118, 2410), .34, .49)
cue("seek", cut("seek", .35, 1.47, .88), (146, 2850), .1, .32)
cue("pages", cut("seek", 5.16, 1.88, .69), (106, 2770), .22, .35)
cue("cartridge", cut("disk", 52.78, 1.98, .93), (123, 2460), .21, .53)
cue("spool", cut("disk", 65.94, 1.08, .86), (108, 2550), .12, .39)
cue("clicks", cut("keys006", .21, 1.71, .82), (162, 3120), .17, .25)
cue("pod", cut("robot", .02, .92, 1.15), (133, 2670), .13, .18)
cue("rotor", cut("robot", 4.22, 1.26, 1.04), (127, 2420), .19, .34)
cue("latch", cut("rattle1.wav", 0, .76, .66), (123, 2740), .09, .27)
cue("cable", cut("lift", 27.34, 4.91, .89), (98, 1960), .24, .64)
cue("canopy", cut("drop", 116.52, 3.34, .77), (167, 2410), .29, .63)
cue("pipe", cut("water_drops_1.ogg", 4.97, 2.04, .86), (136, 3500), .08, .17)
cue("sump", cut("harbor", 30.1, 2.79, .73), (112, 2310), .37, .62)
cue("relay", cut("lightclunk1.wav", 0, .37, .55), (148, 2630), .07, .15)
cue("bracket", cut("lightclunk2.wav", 0, .3, .39), (94, 1810), .06, .14)
cue("pulley", cut("chain7", 0, 1.81, .44), (87, 1370), .22, .38)
cue("sluice", cut("lift", 8.37, 2.48, 1.12), (106, 2310), .25, .57)
cue("motor", cut("motor", 64.73, 3.88, .82), (73, 1490), .74, .42)
# Ride starts and stops are synchronized to the moving platform. Leave
# space between the motor engaging and the brake catching.
for name, speed in (("rise", .91), ("lower", .73)):
    x = cut("motor", .36, 1.07, speed)
    y = cut("motor", 66.61, 1.37, speed)
    x[-2000:] *= np.linspace(1, 0, 2000)
    y[:3200] *= np.linspace(0, 1, 3200)
    cue(name, np.concatenate([x, np.zeros(round(sr*3.6)-len(x)-len(y)), y]),
        (86, 1900), .25, .29)

run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(sr), "-ac", "1",
     "-i", "pipe:0", "-b:a", "80k", str(out / "districts.mp3")],
    input=np.concatenate(frames).astype(np.float32).tobytes(), check=True)
table = [f'  "{key}": {json.dumps(interval)}' for key, interval in cues.items()]
(out / "cues.json").write_text("{\n" + ",\n".join(table) + "\n}\n")
