"""Original 120 BPM score. Python 3, NumPy, SciPy."""
import numpy as np
from scipy import signal
from scipy.io.wavfile import write
import sys

sr=48000
pi=np.pi
rng=np.random.default_rng(737)
mix=np.zeros((sr*33,2))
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
    if at+.375<33:add(at+.375,v,.29*amp,-pan)
    if at+.75<33:add(at+.75,v,.15*amp,pan)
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
t=time(33)
for p in [-.88,.88]:
    add(0,noise(t,680,6890)*(.75+.18*np.cos(t*1.8)),.016,p)
    add(0,noise(t,62,265)*(.5+.3*np.sin(t*2)),.022,p)
# The edit and music use the same 24fps event list. Every cue starts at the
# first sample of its frame (2000 samples per frame at 48 kHz).
import json
from pathlib import Path
cue={k:v/24 for k,v in json.loads(Path(__file__).with_name("cues.json").read_text()).items()}
assert cue['out']*sr==len(mix)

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

# Street, dispatcher, signal failure, sprint and ascent. Drop drums under
# the diagnostic decisions, then narrow to a single clock before cutover.
for i,root in enumerate([38,38,34,33,38,41,36,33,34,36,33,33,38,38,38,38]):
    at=i*2
    if 23<=at<26:continue
    third=root+(4 if root in [34,36,41] else 3)
    for n in [root,root+12,third+12,root+19,root+26]:
        brass(at,n,2.74,.029 if at<23 else .036)
    for k in range(8):
        b=at+k/4
        if 2.9<=b<5.75 or 22.9<=b<26 or b>29:continue
        if b<3 or b>=26:
            if k%2==0:ping(b,[root+24,root+31,third+24,root+36][k//2],.066,.36*np.sin(b))
            continue
        hard=(6<=b<15 or 17.5<=b<19 or 21.5<=b<23)
        if k%2==0 or hard:bass(b,root-12+(12 if k%4==3 else 0),.117 if k%2==0 else .051)
        if hard:
            if k in [0,3,4,6]:kick(b)
            if k in [2,6]:snap(b)
            if k%2:
                t=time(.14)
                add(b,noise(t,7200,14900)*np.exp(-28*t)*env(t,.001,.09),.051,(-1)**(k//2)*.48)
            ping(b,[root+24,root+19,third+24,root+31][k%4],.059,.43*np.sin(k))
for key in ['street','radio','alarm','run','ladder','summit','relay','convert','subscriber','yard','surgery','freeze','archive','fence','switch','sky','title']:
    hit=cue[key]
    big=key in ('street','alarm','switch','title')
    impact(hit,1.12 if big else .57)
    if big:
        brasshit(hit,38,2.62,.071)
        brasshit(hit,45,1.95,.053)
    if key not in ('street','radio','relay','summit','freeze'):
        swell(hit,1.7 if big else .68,.059 if big else .036)
for i,n in enumerate([80,84,76]):
    metal(cue['radio']+i*.087,n,.061,-.38)
t=time(.46)
add(cue['radio'],noise(t,380,3600)*env(t,.004,.33),.049,-.31)
# A Doppler pass, followed by a two-tone lock alarm.
t=time(2.5)
phase=2*pi*(231*t-18*t**2)
for pan in [-.85,.85]:
    v=(.38*np.sin(phase)+.15*np.sin(phase*2.025)+noise(t,65,560))*env(t,.19,.77)
    add(cue['alarm'],v*(1+np.sin(phase/9))*(.6+pan*(t/2.5-.5)),.062,pan)
for j in range(4):
    ping(cue['alarm']+.5*j,[86,81][j%2],.142,.26)
for step in range(10):
    at=cue['run']+step*.156
    t=time(.17)
    add(at,(noise(t,90,383)+noise(t,1100,6900)*.38)*np.exp(-22*t),.146,.27*(-1)**step)
for i in range(9):
    metal(cue['ladder']+.3+i*.222,51+(i%3)*4,.073,.41*(-1)**i)
for name,n in [('summit',74),('relay',88),('choose',64),('freezeDDL',67),('subscriber',74),('inspect',73),('freeze',81),('hold',52),('sync',69)]:
    ping(cue[name],n,.156)
    metal(cue[name],n-7,.047,-.26)
# Cut the band to a low pulse, then count down at twice the rate.
for j in range(12):
    at=cue['hold']+j*.25
    if at>=cue['switch']:break
    metal(at,78 if j%2 else 71,.039+j*.003,.25*(-1)**j)
    if j%2==0:kick(at)
for j,n in enumerate([50,57,62,65,69,74]):
    brasshit(cue['switch']+.08*j,n,2.26,.022)
for j,n in enumerate([62,69,74,77,81,86]):ping(cue['title']+j*.5,n,.132)
echo=np.zeros_like(mix)
for a in [.069,.103,.176,.289,.412,.583]:
    k=round(sr*a)
    echo[k:]+=mix[:-k,::-1]*.078
mix+=echo
mix=np.tanh(mix*1.63)*.87
mix[-sr:]*=np.linspace(1,0,sr)[:,None]
write(sys.argv[1],sr,(mix*32767).astype(np.int16))
