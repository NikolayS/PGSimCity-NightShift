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
def rise(at,d,amp):
    t=time(d)
    for pan in [-.82,.8]:
        v=noise(t,172,3750)
        add(at,v*(t/d)**2*env(t,.08,.077),amp,pan)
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
for i,(root,third,fifth) in enumerate([(38,53,57),(34,50,53),(36,52,55),(33,48,52),(38,53,57),(34,50,53),(36,52,55),(38,53,57)]):
    at=i*4
    for n in [root,root+12,third,fifth,fifth+7]:brass(at,n,5,.031 if i!=3 else .022)
    for k in range(16):
        beat=at+.25*k
        if 10.95<beat<15.5 or beat>=27.5:continue
        if k%2==0 or i in (2,4,5,6):bass(beat,root-12+(12 if k%4==3 else 0),.14 if k%2==0 else .073)
        if beat>4 and beat<27.75:
            if k%4 in (0,2):kick(beat)
            if k%4==2:snap(beat)
            if k%2:
                t=time(.125)
                add(beat,noise(t,7200,14900)*np.exp(-30*t)*env(t,.001,.09),.061,(-1)**(k//2)*.48)
        if i in (1,2,4,5,6) or k%4==0:
            ping(beat,[root+24,fifth,third+12,fifth+12,root+36,fifth,third+12,fifth+12][k%8],.081 if k%2==0 else .052,.5*np.sin(k))
for beat in [0,4,7,11,15.5,17,20,22,24.5,26,28]:impact(beat,1 if beat in [0,4,17,28] else .56)
for end,d in [(4,1.5),(7,.88),(11,.86),(17,2),(22,1.4),(24.5,1.7),(28,2.2)]:rise(end-d,d,.053)
for step in np.arange(7,10.94,.318):
    t=time(.16)
    add(step,(noise(t,90,383)+noise(t,1100,6900)*.4)*np.exp(-24*t),.078,.26*np.sin(step*10))
for beat,n in [(4.03,81),(4.25,81),(11,72),(11.125,76),(13.25,76),(13.375,79),(15.5,74),(15.625,77),(15.75,81),(16,86),(28,62),(28.5,69),(29,74),(29.75,77),(30.5,81)]:
    ping(beat,n,.151)
echo=np.zeros_like(mix)
for a in [.069,.103,.176,.289,.412,.583]:
    k=round(sr*a)
    echo[k:]+=mix[:-k,::-1]*.083
mix+=echo
mix=np.tanh(mix*1.6)*.92
mix[-sr:]*=np.linspace(1,0,sr)[:,None]
write(sys.argv[1],sr,(mix*32767).astype(np.int16))
