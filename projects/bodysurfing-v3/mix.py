import numpy as np, json, wave
SR=48000
W=json.load(open('word_timestamps.json'))
ws=lambda i: W[i]['start']
voice=np.fromfile('voice48.raw',dtype=np.float32).astype(np.float64)
DUR=1926/30
N=int(DUR*SR)
v=np.zeros(N); v[:min(N,len(voice))]=voice[:N]
rng=np.random.default_rng(7)
t=np.arange(N)/SR
# ambient bed: soft detuned pad chords (Am - F - C - G), lowpassed feel
def pad(freqs, n):
    tt=np.arange(n)/SR; s=np.zeros(n)
    for f in freqs:
        for d in (-0.6,0.6):
            s+=np.sin(2*np.pi*(f+d)*tt)*0.5+0.15*np.sin(2*np.pi*2*(f+d)*tt)
    return s/len(freqs)
chords=[[110,220,261.63,329.63],[87.31,174.61,220,261.63],[130.81,196,261.63,329.63],[98,196,246.94,293.66]]
seg=int(4*SR); bed=np.zeros(N)
for k in range(0,N,seg):
    n=min(seg,N-k); c=pad(chords[(k//seg)%4],seg)[:n]
    env=np.minimum(1,np.minimum(np.arange(n)/(0.8*SR),(n-np.arange(n))/(0.8*SR)+0.0))
    env=np.clip(np.minimum(np.arange(n)/(0.8*SR),1)*np.clip((n-np.arange(n))/(0.8*SR),0,1),0,1)
    bed[k:k+n]+=c*(0.4+0.6*env)
# gentle ocean-ish noise swell
noise=rng.standard_normal(N)
from numpy.fft import rfft, irfft
def lowpass(x,fc):
    X=rfft(x); f=np.fft.rfftfreq(len(x),1/SR); X[f>fc]=0; return irfft(X,len(x))
surf=lowpass(noise,500)*(0.5+0.5*np.sin(2*np.pi*t/7.0))**2
bed=bed/np.max(np.abs(bed))+0.6*surf/np.max(np.abs(surf))
fade=np.clip(t/1.5,0,1)*np.clip((DUR-t)/1.5,0,1)
bed*=fade
def rms(x): return np.sqrt(np.mean(x**2)+1e-12)
vr=rms(v[v!=0]) if np.any(v) else 1
bed=bed/rms(bed)*vr*10**(-28/20)
sfx=np.zeros(N)
def add(sig,at,g):
    i=int(at*SR); 
    if i<0: sig=sig[-i:]; i=0
    n=min(len(sig),N-i); sfx[i:i+n]+=sig[:n]*g
def whoosh():
    n=int(0.45*SR); x=rng.standard_normal(n); tt=np.arange(n)/n
    env=np.sin(np.pi*tt)**2
    # sweep via moving lowpass approx: mix of lowpassed variants
    lo=lowpass(x,800); hi=lowpass(x,3500)
    return (lo*(1-tt)+hi*tt)*env
def tick(f=1900):
    n=int(0.05*SR); tt=np.arange(n)/SR
    return np.sin(2*np.pi*f*tt)*np.exp(-tt*90)
def chime():
    n=int(0.5*SR); tt=np.arange(n)/SR
    return (np.sin(2*np.pi*880*tt)+np.sin(2*np.pi*1318.5*tt)*np.clip((tt-0.07)*1e3,0,1))*np.exp(-tt*7)*0.5
def thud():
    n=int(0.3*SR); tt=np.arange(n)/SR
    return np.sin(2*np.pi*(70+80*np.exp(-tt*20))*tt)*np.exp(-tt*12)
for i in [19,49,63,89,102,127,142,149,158,171]: add(whoosh(),ws(i)-0.3,1.0)
add(whoosh(),ws(13)-0.2,0.8)
for i in [1,3,5,8,15,16,31,41,46,56,58,62,71,82,86,91,95,103,104,114,118,119,122,132,134,137,140,147,150,153,155,157,159,163,172,174,176]:
    add(tick(1700 if i%2 else 2100),ws(i),1.0)
for i in [88,99]: add(thud(),ws(i)+0.15,1.0)
for i in [113,170]: add(chime(),ws(i),1.0)
add(tick(2600),ws(177)+0.1,1.2)
sfx=sfx/ (np.max(np.abs(sfx))+1e-9) * np.max(np.abs(v))*10**(-14/20)
mix=v+bed+sfx
st=np.stack([mix,mix],1)
st=st/np.max(np.abs(st))*0.7
with wave.open('mix_raw.wav','wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((st*32767).astype('<i2').tobytes())
print('bed rel dB', 20*np.log10(rms(bed)/vr), 'dur', N/SR)
