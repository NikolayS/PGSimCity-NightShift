"""Render the English crew locally. Run from the project root with the
Kokoro ONNX v1.0 model directory as argument. Optional trailing keys limit
the render to a subset. No model or speech service ships with the game."""
import json
import os
from pathlib import Path
import subprocess
import sys

from kokoro_onnx import Kokoro
import numpy as np
import onnxruntime as ort

root = Path(__file__).resolve().parents[1]
models = Path(sys.argv[1])
dest = root / 'public' / 'voices'
dest.mkdir(parents=True, exist_ok=True)
ort.disable_telemetry_events()
options = ort.SessionOptions()
options.intra_op_num_threads = int(os.environ.get('VOICE_THREADS','4'))
options.inter_op_num_threads = 1
session = ort.InferenceSession(str(models / 'kokoro-v1.0.onnx'), options, providers=['CPUExecutionProvider'])
engine = Kokoro.from_session(session, str(models / 'voices-v1.0.bin'))

# Each role has its own delivery. Use the same voice for radio and street lines.
roles = [
    ('af_heart', 'af_bella', .19, 1.01),     # Mara
    ('bf_emma', 'bf_isabella', .15, 1.04),  # Nia
    ('hm_omega', 'hm_psi', .19, 1.01),     # Rook · Indian English
    ('bm_george', 'im_nicola', .57, .985), # Ivo · Eastern European English
    ('hf_alpha', 'hf_alpha', 0, 1.03),     # Uma · Indian English
    ('am_onyx', 'am_michael', .23, .98),    # Len
    ('ff_siwis', 'ff_siwis', 0, 1.01),      # Sola · French-accented English
    ('im_nicola', 'am_puck', .42, 1.025),   # Teo · Italian English
    ('jf_tebukuro', 'af_kore', .27, .995),  # Yui · Japanese English
    ('pm_alex', 'am_fenrir', .21, 1.02),    # Rafa · Brazilian English
]
script=json.loads(subprocess.check_output(['node','--experimental-strip-types','--input-type=module','-e',
    "import {script} from './src/dialogue.ts';console.log(JSON.stringify(script))"], cwd=root))

def pronounce(text):
    for name, spoken in [('pg_createsubscriber','P G create subscriber'), ('’',"'"), ('Postgres','Post-gres'), ('tebibytes','tebby bytes'),
                         ('Yui','Yoo-ee'), ('Rafa','Rah-fa'), ('Backend Row','Back end Row'), ('autovacuum','auto vacuum'),
                         ('standby','stand-by'), ('repack','ree-pack'), ('system ID','system I D')]:
        text=text.replace(name,spoken)
    return text

def render(key):
    line=script[key]
    main,second,ratio,pace=roles[line['actor']]
    voice=engine.get_voice_style(main)
    if ratio:
        voice=voice*(1-ratio)+engine.get_voice_style(second)*ratio
    lang='en-gb' if main.startswith('b') else 'en-us'
    speed=pace*(1.03 if key.endswith('-dispatch') else .97 if key.endswith('-1') else 1)
    text=pronounce(line['text'])
    # Keep the script intact. Give Ivo a light tapped r, clearer unstressed
    # syllables and shorter, steadier vowels in his English performance.
    custom=line['actor'] in (3, 7, 8, 9)
    if custom:
        text=engine.tokenizer.phonemize(text, lang='en-us')
        # Teo and the radio guests use light vowel and rhythm changes, keeping the
        # same intelligible English script in the captions.
        changes = {
          7: [('ɹ','r'),('ɚ','er'),('ɜː','ɛr'),('oʊ','oː'),('eɪ','eː'),('æ','a'),('ɑː','aː')],
          8: [('oʊ','oː'),('ɚ','əɹ'),('eɪ','eː'),('ɐ','a')],
          9: [('ɹ','ɾ'),('ɚ','eɾ'),('oʊ','oː'),('æ','ɛ'),('ɪ','i'),('ʌ','ɐ')],
          3: [('ɹ','r'),('ɚ','er'),('ɜː','ɛr'),('oʊ','oː'),('eɪ','eː'),
                              ('æ','a'),('ɐ','a'),('ɑː','aː'),('ʌ','a'),('ʊ','u'),('ð','d')]
        }
        for sound, target in changes[line['actor']]:
            text=text.replace(sound,target)
    samples,rate=engine.create(text, voice=voice, lang=lang, speed=speed, is_phonemes=custom,
                                sentence_pause=.19, clause_pause=.085)
    if not np.isfinite(samples).all() or np.max(abs(samples))<.02:
        raise ValueError(key)
    # Small fade at each splice. Leave the performance dry for spatial playback.
    n=int(.009*rate)
    samples[:n]*=np.linspace(0,1,n)
    samples[-n:]*=np.linspace(1,0,n)
    subprocess.run(['ffmpeg','-nostdin','-hide_banner','-loglevel','error','-y',
        '-f','f32le','-ar',str(rate),'-ac','1','-i','pipe:0',
        '-af','highpass=f=72,loudnorm=I=-18:TP=-2:LRA=9:linear=false:dual_mono=true',
        '-ar','24000','-codec:a','libmp3lame','-b:a','80k','-map_metadata','-1',
        str(dest / (key+'.mp3'))],input=samples.astype('<f4').tobytes(),check=True)
    print(f'{key} {len(samples)/rate:.2f}s',flush=True)

for key in sys.argv[2:] or script:
    render(key)
