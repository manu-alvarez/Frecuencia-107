#!/usr/bin/env python3
"""Órbita 107: original handpan-inspired ambient score and modal synthesizer.
No samples, melody borrowing or external audio. Output is a circular stereo loop.
Run with NumPy, SciPy and ffmpeg from the project directory.
"""
from pathlib import Path
import numpy as np
from scipy import signal
from scipy.io.wavfile import write
import subprocess, tempfile, json

FS=44100
BPM=58
BEAT=60/BPM
BARS=28
SECONDS=BARS*4*BEAT
N=round(SECONDS*FS)
rng=np.random.default_rng(107031)
buf=np.zeros((N,2),np.float32)
# Original, deliberately sparse handpan voicings. Each tuple: (beat, MIDI, velocity).
# D-centred minor pentatonic with occasional E, never a recognizable borrowed melody.
bars=[
 [(0,50,.72),(2.55,57,.49)],
 [(1.0,65,.38),(3.25,62,.44)],
 [(0,50,.62),(2.1,60,.40)],
 [(1.45,69,.31),(3.25,65,.39)],
 [(0,55,.54),(2.70,62,.44)],
 [(1.30,67,.39)],
 [(0,50,.67),(2.25,57,.42),(3.5,60,.28)],
 [(1.8,65,.35)],
 [(0,53,.54),(2.75,60,.42)],
 [(1.4,64,.28),(3.30,62,.36)],
 [(0,50,.62),(2.35,69,.35)],
 [(1.3,65,.38),(3.55,57,.31)],
 [(0,48,.51),(2.45,55,.38)],
 [(1.5,62,.34)],
 [(0,50,.70),(2.15,65,.40)],
 [(1.20,60,.35),(3.45,62,.32)],
 [(0,55,.51),(2.55,67,.32)],
 [(1.35,69,.31)],
 [(0,50,.67),(2.60,57,.39)],
 [(1.20,64,.35),(3.15,60,.29)],
 [(0,53,.52),(2.5,65,.37)],
 [(1.05,62,.36)],
 [(0,48,.52),(2.3,67,.33),(3.6,60,.24)],
 [(1.6,65,.34)],
 [(0,50,.65),(2.5,62,.39)],
 [(1.5,57,.31),(3.3,69,.29)],
 [(0,55,.50),(2.65,60,.35)],
 [(1.65,65,.32)]
]
def midi_hz(n): return 440*2**((n-69)/12)
def note(midi, vel):
    f=midi_hz(midi)
    dur=6.7
    t=np.arange(round(FS*dur),dtype=np.float32)/FS
    y=np.zeros_like(t)
    attack=.010 + .008*(1-vel)
    # First three main steel modes: fundamental, octave, octave+fifth.
    # Secondary inharmonic modes provide the lightly struck metallic body.
    modes=[(1,1.0,2.1),(2,.31,1.42),(3,.19,1.02),(4.03,.055,.58),
           (5.39,.029,.42),(6.09,.020,.26),(8.12,.007,.16)]
    for k,amp,decay in modes:
        detune=rng.uniform(-.0009,.0009)*(k!=1)
        phase=rng.uniform(-.12,.12)
        # small rapidly-decaying pitch transient, characteristic of a resonant struck shell
        pitch_bend=.0011*vel*np.exp(-t/.037)
        envelope=(1-np.exp(-t/attack))*np.exp(-t/(decay*(.80+.35*vel)))
        y+=amp*envelope*np.sin(2*np.pi*f*k*(1+detune)*t+2*np.pi*f*k*pitch_bend*t+phase)
    # Muted fingertip/metal transient, filtered noise only (no drum sample).
    click=rng.normal(0,1,len(t)).astype(np.float32)
    sos=signal.butter(2,[900,5200],btype='bandpass',fs=FS,output='sos')
    click=signal.sosfilt(sos,click).astype(np.float32)
    y+=.029*vel*click*(1-np.exp(-t/.0018))*np.exp(-t/.035)
    y*=vel*.55
    # raised cosine taper keeps the circular mix free of note-tail clicks
    fade=round(.25*FS)
    y[-fade:]*=np.cos(np.linspace(0,np.pi/2,fade,dtype=np.float32))**2
    return y
def add_circular(arr, voice, offset, gain):
    n=len(voice); start=offset%len(arr)
    head=min(n,len(arr)-start)
    arr[start:start+head]+=voice[:head,None]*gain
    if head<n:arr[:n-head]+=voice[head:,None]*gain

for b,events in enumerate(bars):
    for step,pitch,vel in events:
        # human-like placement, not a rigid beat grid
        jitter=float(rng.uniform(-.027,.027))
        at=round((b*4*BEAT+step*BEAT+jitter)*FS)
        pan=np.clip((pitch-60)/24+rng.uniform(-.08,.08),-.45,.45)
        stereo=np.array([np.sqrt((1-pan)/2),np.sqrt((1+pan)/2)],np.float32)
        add_circular(buf,note(pitch,vel),at,stereo)

# A soft room made from original early reflections and a band-limited diffuse tail.
# Circular delays/reverberation preserve the loop even at its boundary.
wet=np.zeros_like(buf)
for delay_ms,g in [(29,.115),(46,.09),(63,.073),(89,.055),(127,.035),(181,.020),(241,.013)]:
    delay=round(delay_ms/1000*FS)
    wet[:,0]+=np.roll(buf[:,1],delay)*g
    wet[:,1]+=np.roll(buf[:,0],delay+round(.006*FS))*g
# Tail built with a few low-level decaying reflected copies, darkened below.
for delay_ms in np.linspace(300,2200,18):
    delay=round(delay_ms/1000*FS)
    gain=.017*np.exp(-delay_ms/640)
    wet[:,0]+=np.roll(buf[:,int(rng.integers(0,2))],delay)*gain
    wet[:,1]+=np.roll(buf[:,int(rng.integers(0,2))],delay+round(.013*FS))*gain
sos=signal.butter(2,2400,btype='lowpass',fs=FS,output='sos')
wet=signal.sosfilt(sos,wet,axis=0).astype(np.float32)
out=buf+.8*wet
# Remove DC and low rumble, shape high metallic content, maintain natural dynamics.
out-=out.mean(axis=0)
sos=signal.butter(2,38,btype='highpass',fs=FS,output='sos')
out=signal.sosfilt(sos,out,axis=0).astype(np.float32)
peak=float(np.max(np.abs(out)))
out*=10**(-9/20)/max(peak,1e-8)
# Compact 112 kbps stereo; loop boundaries intentionally breathe.
path=Path('docs/assets/music/orbita-107.mp3')
path.parent.mkdir(parents=True,exist_ok=True)
with tempfile.TemporaryDirectory() as tmp:
    wav=Path(tmp)/'orbita.wav'
    write(wav,FS,np.int16(np.clip(out,-1,1)*32767))
    subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-i',str(wav),
                    '-codec:a','libmp3lame','-b:a','112k','-metadata','title=Órbita 107',
                    '-metadata','artist=Frecuencia 107 · composición original',str(path)],check=True)
print(json.dumps({'title':'Órbita 107','seconds':N/FS,'bpm':BPM,'notes':sum(len(b) for b in bars),
    'peak_dbfs':float(20*np.log10(np.max(np.abs(out)))),'rms_dbfs':float(20*np.log10(np.sqrt(np.mean(out**2)))),
    'bytes':path.stat().st_size},ensure_ascii=False))
