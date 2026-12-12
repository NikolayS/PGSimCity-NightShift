"""Original 120 BPM score. Python 3, NumPy, SciPy."""
import numpy as np
from scipy import signal
from scipy.io.wavfile import write
import sys
import json
import subprocess
from pathlib import Path

root=Path(__file__).resolve().parents[1]
cue={k:v/24 for k,v in json.loads((root/"tools/cues.json").read_text()).items()}
end=cue['out']

sr=48000
pi=np.pi
rng=np.random.default_rng(737)
mix=np.zeros((round(sr*end),2))
def time(d):return np.arange(round(d*sr))/sr
def note(n):return 440*2**((n-69)/12)
def noise(t,lo,hi):
    v=signal.sosfilt(signal.butter(2,[lo,hi],btype='band',fs=sr,output='sos'),rng.standard_normal(len(t)))
    return v/(np.std(v)+1e-6)
def add(start,v,amp,pan=0):
    start=round(start*sr)
    v=v[:len(mix)-start]*amp
    mix[start:start+len(v)]+=v[:,None]*np.sqrt([1-pan,1+pan])
def env(t,a,r):
    return np.minimum(1,t/a)*np.clip((t[-1]-t)/r,0,1)
def brass(at,n,d,amp):
    t=time(d)
    for detune,pan in [(-.003,-.7),(.003,.7)]:
        x=2*pi*t*note(n)*(1+detune)+.18*np.sin(2*pi*t*.58)
        v=sum(np.sin(k*x+.35*k)*np.exp(-t*k*.082)/k for k in range(1,13))
        add(at,v*env(t,.28,.84)*(.76-.17*np.cos(t*pi*4)),amp,pan)
def ping(at,n,amp,pan=0,d=1.6):
    t=time(d);x=2*pi*note(n)*t
    v=(np.sin(x+.77*np.sin(x*2)*np.exp(-9*t))+.18*np.sin(2.01*x)+.16*np.sin(3*x))*env(t,.005,.3)*np.exp(-4*t)
    add(at,v,amp,pan)
    if at+.375<end:add(at+.375,v,.29*amp,-pan)
    if at+.75<end:add(at+.75,v,.15*amp,pan)
def impact(at,amp=1):
    t=time(2.85)
    add(at,(np.sin(2*pi*36.7*t-7*np.exp(-t*21))+.3*noise(t,32,123))*env(t,.007,.55)*np.exp(-1.4*t),.35*amp)
    add(at,noise(t,750,5500)*env(t,.002,.45)*np.exp(-4*t),.104*amp,.32)
def bass(at,n,amp):
    t=time(.43);x=2*pi*note(n)*t
    v=np.tanh(1.34*np.sin(x)+.53*np.sin(x*2)+.21*np.sin(x*3))
    add(at,v*env(t,.023,.27)*np.exp(-1.72*t),amp)
def kick(at):
    t=time(.4)
    add(at,np.sin(2*pi*49*t-12*np.exp(-t*39))*env(t,.002,.1)*np.exp(-8*t),.445)
def snap(at):
    t=time(.5)
    add(at,(noise(t,310,7200)*.51+np.sin(2*pi*191*t))*env(t,.001,.15)*np.exp(-16*t),.219)
    add(at,noise(t,640,5400)*env(t,.009,.18)*np.exp(-7*t),.049,.45)
def swell(hit,d,level):
    t=time(d)
    for p in [-.78,.78]:
        env2=(t/d)**3*env(t,.03,.018)
        add(hit-d,(np.sin(2*pi*(48*t+190*t**2/d))+noise(t,230,5800))*env2,level,p)

def brasshit(at,n,d,amp):
    t=time(d)
    for pan in [-.7,.7]:
        x=2*pi*note(n)*(1+pan*.01)*(t+.009*(1-np.exp(-30*t)))
        v=sum(np.sin(k*x+.08*k)*np.exp(-k*(t+.07)*.24)/k**.74 for k in range(1,18))
        add(at,v*env(t,.028,d*.56),amp,pan)

def metal(at,n,amp,pan):
    t=time(.48)
    wave=sum(np.sin(t*2*pi*note(n)*r)*np.exp(-t*11*r) for r in [1,2.53,3.89,6.15])
    add(at,(wave+noise(t,850,6200)*np.exp(-30*t))*env(t,.002,.12),amp,pan)

# The music, gestures, captions and source recordings are placed on the
# same 24 fps time line. At 48 kHz each frame holds exactly 2,000 samples.
def mono(path):
    out=subprocess.check_output(['ffmpeg','-loglevel','error','-nostdin','-i',str(path),
          '-f','f32le','-ac','1','-ar',str(sr),'pipe:1'])
    return np.frombuffer(out,dtype='<f4')

def string(at,n,d,amp,pan):
    t=time(d)
    f=note(n)
    p=2*pi*t*f+.025*np.sin(2*pi*4.8*t)*np.clip(4*t,0,1)
    overtones=sum(np.sin(k*p+.21*k)*np.exp(-.087*k)/k**.52 for k in range(1,11))
    add(at,overtones*env(t,min(.18,d*.18),d*.46),amp,pan)

# A three-note call on the platform. The low brass takes over on red.
for n,at in [(62,.25),(69,.75),(74,1.5),(76,2),(77,2.25)]:
    ping(at,n,.112,-.3)
for i,rootnote in enumerate([38,34,36,33,38,41,36,33,34,36,38,33,33,38,41,34,31,33,33,38,38]):
    at=2*i
    third=rootnote+(4 if rootnote in [34,36,41,33] else 3)
    if at not in (24,30,36):
        for n in [rootnote,rootnote+12,third+12,rootnote+19,rootnote+26]:
            brass(at,n,2.55,.024 if at<26 else .031)
    for k in range(8):
        b=at+k/4
        if b>=40 or 2.4<=b<6 or 15<=b<18.5 or 22.92<=b<26 or 30<=b<34 or 36.72<b<37.5:continue
        if 26<=b<30:
            if k%2==0:ping(b,[rootnote+24,rootnote+31,third+24,rootnote+36][k//2],.054,.28*np.sin(b))
            continue
        if b<6:continue
        heavy=(8.5<=b<15 or 20.5<=b<23 or 34<=b<36.75)
        if k%2==0 or heavy:bass(b,rootnote-12+(12 if k%4==3 else 0),.112 if k%2==0 else .050)
        if heavy:
            if k in [0,3,4,6]:kick(b)
            if k in [2,6]:snap(b)
            if k%2:
                t=time(.16)
                add(b,noise(t,6700,12400)*np.exp(-23*t)*env(t,.002,.11),.037,(-1)**(k//2)*.37)
            string(b,[rootnote+24,rootnote+19,third+24,rootnote+31][k%4],.36,.064,(-1)**k*.38)

for at,n,d in [(1,69,1.65),(2.5,65,2),(4.5,67,1.6),(8.5,62,1.1),(9.5,65,.95),
               (10.5,69,1.55),(12,72,1.08),(13,74,1),(14,76,1.05),(15,77,2),
               (17,74,1.5),(18.5,72,1.0),(19.5,69,1),(20.5,74,1),(21.5,76,1.4),
               (26,62,1.6),(27,69,1),(28,72,1.5),(29,77,1.5),
               (34,57,1.6),(35,64,1.3),(36,67,.82),(37.5,62,2.85),(39.5,69,2.35)]:
    for dn,pan in [(0,.56),(-12,-.6)]:string(at,n+dn,d,.051,pan)
for name in ['home','teo','alarm','run','ladder','summit','relay','radio','convert','subscriber','fence','switch','sky','storage','hard','long','title']:
    hit=cue[name]
    big=name in ('home','alarm','switch','title')
    impact(hit,1.17 if big else .55)
    if big:
        brasshit(hit,38,2.73,.068)
        brasshit(hit,45,2.13,.055)
    if name not in ('home','radio','relay','summit','teo','storage','title'):
        swell(hit,1.5 if big else .62,.055 if big else .032)

for name in ['teo','radio','warning']:
    for j,n in enumerate([80,84,76]):
        metal(cue[name]+j*.084,n,.037,-.27)
for j in range(4):ping(cue['alarm']+.5*j,[86,81][j%2],.104,.24)
for i in range(9):metal(cue['ladder']+.3+i*.222,51+(i%3)*4,.073,.32*(-1)**i)
for name,n in [('summit',74),('relay',88),('choose',64),('freezeDDL',67),('preflight',69),('subscriber',74),('binaries',72),('origin',76),('hold',52),('sync',69),('short',68),('long',60)]:
    ping(cue[name],n,.122)
    metal(cue[name],n-7,.049,-.21)
for j in range(10):
    at=cue['hold']+j*.25
    metal(at,78 if j%2 else 71,.044+j*.003,.25*(-1)**j)
    if j%2==0:kick(at)
for j,n in enumerate([50,57,62,65,69,74]):brasshit(cue['switch']+.08*j,n,2.26,.025)
for j,n in enumerate([62,69,74,77,81,86,81]):ping(cue['title']+j*.5,n,.122)

# Actual game recordings, including individual shoe contacts on wet paving.
locations=json.loads((root/'src/cues.json').read_text())
bank=mono(root/'src/districts.mp3')
shoes=mono(root/'src/steps.mp3')
stride=json.loads((root/'src/footfalls.json').read_text())['slot']
def sound(at,name,gain,pan=0):
    offset,duration=locations[name]
    v=bank[round(sr*offset):round(sr*(offset+duration))]
    add(at,v,gain,pan)
sound(0,'carriages',.64,-.21)
sound(.26,'bell',.51,.22)
sound(3.4,'pod',.37,.23)
sound(5.5,'rotor',.52,-.26)
sound(9,'viaduct',.54,-.31)
sound(19.05,'typing',.35,.15)
sound(26.2,'receipt',.46,.2)
sound(30.53,'spindle',.67,-.25)
sound(31.9,'drip',.64,.32)
sound(34.0,'seek',.48,-.34)
sound(37.5,'wheels',.47,.3)
for j,k in enumerate([7,12,14,16,37,40,11,13,17]):
    add(cue['run']+.169*j,shoes[round(k*sr*stride):round((k+1)*sr*stride)],.79,.08*(-1)**j)

echo=np.zeros_like(mix)
for a in [.069,.103,.176,.289,.412,.583]:
    k=round(sr*a)
    echo[k:]+=mix[:-k,::-1]*.064
mix+=echo
# Clear the orchestra for the two clock previews and go quiet before
# the title. Pull back under every spoken line, leaving the voice centred.
clock=time(end)
mix*=np.interp(clock,[0,.14,22.8,23.2,25.45,25.91,26,30,30.43,30.5,36.48,36.91,37.45,37.50,40.8,42],
                   [.36,1,1,.48,.65,.12,1,1,.05,.64,1,.025,.025,1,1,0])[:,None]
for name,line in [('teo','crew-7-0'),('radio','pg19-0-dispatch'),('uma','case-pg19-0-solved'),('warning','report-pg19-9-7')]:
    v=mono(root/'public/voices'/(line+'.mp3'))
    v=signal.sosfilt(signal.butter(2,[115,8100],btype='band',fs=sr,output='sos'),v)
    at=cue[name]
    finish=at+len(v)/sr
    mix*=np.interp(clock,[at-.16,at+.045,finish-.24,finish+.18],[1,.315,.315,1])[:,None]
    add(at,v,1.41)
    add(at+.069,v,.066,-.24)
    add(at+.115,v,.047,.19)
# Roll one bar before the existing downbeat. Keep the radio and all actions
# locked to the original score. The rise finishes on the cut to Home.
lead=cue['home']-cue['island']
assert lead==2
mix=np.pad(mix,((round(sr*lead),0),(0,0)))
impact(0,.69)
brasshit(0,38,2.28,.053)
for n in [38,50,57,62,65]:
    brass(.03,n,2.27,.018)
for at,n,amp,pan in [(0,74,.107,.25),(.5,69,.082,-.3),(1,65,.089,-.18),(1.5,69,.07,.32)]:
    ping(at,n,amp,pan)
    string(at,n-12,1.48,.036,-pan)
swell(lead,1.42,.056)
# Small, spatially separated indicators land when the aerial labels appear.
for frame,n,pan in [(3,74,-.44),(6,77,.54),(10,81,.12),(16,86,-.23)]:
    metal(lead+frame/24,n,.03,pan)
mix=np.tanh(mix*1.47)*.866
mix[-sr:]*=np.linspace(1,0,sr)[:,None]
assert len(mix)==sr*(end+lead)
write(sys.argv[1],sr,(mix*32767).astype(np.int16))
