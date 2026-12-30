#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""《대항해 : 황금 항로의 제독》 BGM 합성 — numpy 절차적 오케스트라 5곡
   title / port / sea / battle / victory
   각 곡: 정확한 마디 길이의 무이음 루프(테일 폴딩) → WAV → ffmpeg loudnorm(2-pass) → MP3 160k
   목표: -13.8 ~ -14.8 LUFS, True Peak ≤ -1.0 dBTP
"""
import numpy as np, os, sys, subprocess, json, re, time

SR = 44100
OUT_DIR = sys.argv[1] if len(sys.argv) > 1 else 'port-royale-online/assets/bgm'
TMP_DIR = '/workspace/tmp/port_royale_bgm_wav'
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(TMP_DIR, exist_ok=True)
rng = np.random.default_rng(20261230)

NOTE = {'C':0,'C#':1,'Db':1,'D':2,'D#':3,'Eb':3,'E':4,'F':5,'F#':6,'Gb':6,'G':7,'G#':8,'Ab':8,'A':9,'A#':10,'Bb':10,'B':11}
def nf(name):
    if isinstance(name, (int, float)): return float(name)
    s = name; p = s[0]; i = 1; off = 0
    if s[i] == '#': off = 1; i += 1
    elif s[i] == 'b': off = -1; i += 1
    octv = int(s[i:])
    midi = 12 * (octv + 1) + NOTE[p] + off
    return 440.0 * 2 ** ((midi - 69) / 12.0)

def env_ar(n, a, r, curve=1.4):
    e = np.ones(n)
    na = min(n, int(a * SR)); nr = min(n, int(r * SR))
    if na > 1: e[:na] = np.linspace(0, 1, na) ** curve
    if nr > 1: e[n - nr:] *= np.linspace(1, 0, nr) ** curve
    return e

def smooth_noise(n, k):
    x = rng.standard_normal(n)
    if k <= 1: return x
    ker = np.ones(k) / k
    return np.convolve(x, ker, mode='same')

# ---------------- instruments ----------------
def pluck(f, dur, amp=1.0, bright=1.0, decay=4.2, nh=7):
    n = int(dur * SR); t = np.arange(n) / SR
    sig = np.zeros(n)
    atk = 1 - np.exp(-t * 300)
    for k in range(1, nh + 1):
        if f * k > 9000: break
        a = (bright ** (k - 1)) / (k ** 1.15)
        sig += a * np.exp(-t * (decay + k * 1.9)) * np.sin(2 * np.pi * f * k * t + 0.0003 * k)
    rel = min(n, int(0.02 * SR)); sig[-rel:] *= np.linspace(1, 0, rel)
    return sig * atk * amp

def piano(f, dur, amp=1.0, decay=1.3):
    n = int(dur * SR); t = np.arange(n) / SR
    sig = np.zeros(n)
    parts = [(1, 1.0, 1.0), (2, 0.42, 1.7), (3, 0.18, 2.6), (4, 0.08, 3.8), (5, 0.04, 5.0)]
    for k, a, d in parts:
        if f * k > 8000: continue
        sig += a * np.exp(-t * decay * d) * np.sin(2 * np.pi * f * k * t)
    nk = min(n, int(0.012 * SR))
    sig[:nk] += smooth_noise(nk, 6) * 0.25 * np.linspace(1, 0, nk)
    sig *= (1 - np.exp(-t * 500))
    rel = min(n, int(0.03 * SR)); sig[-rel:] *= np.linspace(1, 0, rel)
    return sig * amp

def strings(f, dur, amp=1.0, attack=0.35, release=0.5, vib=0.0055, bright=1.0, voices=3, nh=8):
    n = int(dur * SR); t = np.arange(n) / SR
    sig = np.zeros(n)
    vph = 2 * np.pi * 5.1 * t + rng.uniform(0, 6.28)
    dets = [0.0] if voices == 1 else [-0.0035, 0.0, 0.0035][:voices]
    for di, det in enumerate(dets):
        ff = f * (1 + det)
        for k in range(1, nh + 1):
            if ff * k > 8500: break
            a = (bright ** (k - 1)) / (k ** 1.05)
            ph = 2 * np.pi * ff * k * t + (vib * k * ff / 5.1) * np.sin(vph + di * 0.7) + di * 2.1
            sig += a * np.sin(ph)
    sig /= len(dets)
    e = env_ar(n, attack, release, 1.3) * (0.9 + 0.1 * np.sin(vph * 0.5))
    return sig * e * amp

def cello(f, dur, amp=1.0, attack=0.15, release=0.3, vib=0.007):
    n = int(dur * SR); t = np.arange(n) / SR
    vph = 2 * np.pi * 5.0 * t
    sig = np.zeros(n)
    for k in range(1, 11):
        if f * k > 4500: break
        a = 1.0 / (k ** 1.25) * (0.85 ** (k - 1) if k > 3 else 1.0)
        ph = 2 * np.pi * f * k * t + (vib * k * f / 5.0) * np.sin(vph + k * 0.3)
        sig += a * np.sin(ph)
    e = env_ar(n, attack, release, 1.4) * (0.92 + 0.08 * np.sin(vph * 0.5))
    return sig * e * amp * 0.6

def brass(f, dur, amp=1.0, attack=0.045, release=0.14, vib=0.003, bright=1.0, nh=13):
    n = int(dur * SR); t = np.arange(n) / SR
    sig = np.zeros(n)
    vph = 2 * np.pi * 5.3 * t + rng.uniform(0, 6.28)
    swell = np.clip(t / max(0.05, dur * 0.55), 0, 1)
    for k in range(1, nh + 1):
        if f * k > 8000: break
        a = (bright ** (k - 1)) / (k ** 0.92) * (0.35 + 0.65 * swell) ** (0.4 * max(0, k - 2))
        ph = 2 * np.pi * f * k * t + (vib * k * f / 5.3) * np.sin(vph)
        sig += a * np.sin(ph)
    e = env_ar(n, attack, release, 1.2)
    return sig * e * amp * 0.55

def horn(f, dur, amp=1.0, attack=0.12, release=0.25, bright=0.78):
    return brass(f, dur, amp=amp, attack=attack, release=release, vib=0.0022, bright=bright, nh=9)

def flute(f, dur, amp=1.0, attack=0.09, release=0.28):
    n = int(dur * SR); t = np.arange(n) / SR
    vph = 2 * np.pi * 5.4 * t
    ph = 2 * np.pi * f * t + 0.004 * np.sin(vph)
    sig = np.sin(ph) + 0.24 * np.sin(2 * ph) + 0.07 * np.sin(3 * ph) + 0.03 * np.sin(4 * ph)
    breath = smooth_noise(n, 4) * 0.05
    e = env_ar(n, attack, release, 1.5)
    return (sig + breath) * e * amp * 0.7

def choir(f, dur, amp=1.0, attack=0.5, release=0.7):
    n = int(dur * SR); t = np.arange(n) / SR
    sig = np.zeros(n)
    for det in (-0.004, 0.0, 0.004):
        ff = f * (1 + det)
        vph = 2 * np.pi * 4.6 * t + det * 500
        for k, a in [(1, 1.0), (2, 0.55), (3, 0.42), (4, 0.22), (5, 0.16), (6, 0.08)]:
            if ff * k > 6000: break
            ph = 2 * np.pi * ff * k * t + (0.004 * k * ff / 4.6) * np.sin(vph)
            sig += a * np.sin(ph)
    sig /= 3.0
    return sig * env_ar(n, attack, release, 1.4) * amp * 0.6

def bassnote(f, dur, amp=1.0, attack=0.04, release=0.2):
    n = int(dur * SR); t = np.arange(n) / SR
    sig = np.sin(2 * np.pi * f * t) + 0.42 * np.sin(2 * np.pi * 2 * f * t) + 0.18 * np.sin(2 * np.pi * 3 * f * t) + 0.07 * np.sin(2 * np.pi * 4 * f * t)
    return sig * env_ar(n, attack, release, 1.2) * amp * 0.8

def timpani(f, dur=0.85, amp=1.0):
    n = int(dur * SR); t = np.arange(n) / SR
    fr = f * (1 + 0.22 * np.exp(-t * 28))
    ph = 2 * np.pi * np.cumsum(fr) / SR
    sig = np.sin(ph) + 0.35 * np.sin(1.5 * ph) + 0.2 * np.sin(2 * ph)
    e = np.exp(-t * 4.2) * (1 - np.exp(-t * 900))
    thump = smooth_noise(n, 40) * np.exp(-t * 60) * 0.5
    return (sig * e + thump) * amp * 0.85

def taiko(dur=0.22, amp=1.0, f=92.0):
    n = int(dur * SR); t = np.arange(n) / SR
    fr = f * (1 + 0.55 * np.exp(-t * 48))
    ph = 2 * np.pi * np.cumsum(fr) / SR
    sig = np.sin(ph) * np.exp(-t * 13) + 0.2 * np.sin(2.3 * ph) * np.exp(-t * 22)
    click = smooth_noise(n, 30) * np.exp(-t * 90) * 0.55
    return (sig + click) * (1 - np.exp(-t * 1400)) * amp * 0.9

def snare(dur=0.14, amp=1.0):
    n = int(dur * SR); t = np.arange(n) / SR
    return (rng.standard_normal(n) * 0.7 + smooth_noise(n, 3) * 0.3) * np.exp(-t * 30) * amp * 0.45

def tambourine(dur=0.16, amp=1.0):
    n = int(dur * SR); t = np.arange(n) / SR
    x = rng.standard_normal(n)
    hp = x - smooth_noise(n, 3)
    jingle = hp * np.exp(-t * 26) * 0.55
    for f in (5200, 6800, 8100):
        jingle += np.sin(2 * np.pi * f * t + rng.uniform(0, 6)) * np.exp(-t * 34) * 0.09
    return jingle * (1 - np.exp(-t * 500)) * amp

def cymbal(dur=1.6, amp=1.0, bright=1.0):
    n = int(dur * SR); t = np.arange(n) / SR
    x = rng.standard_normal(n)
    hp = x - smooth_noise(n, 5)
    sig = hp * np.exp(-t * (2.6 / max(0.3, dur))) * 0.5
    for f in (3100, 4270, 5630, 6890):
        sig += np.sin(2 * np.pi * f * t + rng.uniform(0, 6)) * np.exp(-t * 3.5) * 0.05 * bright
    return sig * (1 - np.exp(-t * 80)) * amp

def riser(dur=1.2, amp=1.0):
    n = int(dur * SR); t = np.arange(n) / SR
    sig = smooth_noise(n, 3) - smooth_noise(n, 24) * 0.8
    return sig * (t / dur) ** 2.2 * amp * 0.5

def gong(f=92.0, dur=2.8, amp=1.0):
    n = int(dur * SR); t = np.arange(n) / SR
    sig = np.zeros(n)
    for k, a, d in [(1, 1.0, 1.4), (1.48, 0.55, 1.9), (2.12, 0.42, 2.4), (2.74, 0.3, 3.0), (3.5, 0.2, 4.0), (4.3, 0.12, 5.5)]:
        sig += a * np.sin(2 * np.pi * f * k * t + k * 0.7) * np.exp(-t * d)
    sig *= (1 - np.exp(-t * 120))
    return sig * amp * 0.5

def waves(n, amp=1.0, seed=7):
    """부드러운 파도 소리 패드 (저역 노이즈 스웰)"""
    r = np.random.default_rng(seed)
    x = r.standard_normal(n)
    k = 700
    sm = np.convolve(x, np.ones(k) / k, 'same')
    t = np.arange(n) / SR
    swell = 0.55 + 0.45 * np.sin(2 * np.pi * t / 7.0) ** 2
    return sm * swell * amp * 6.0

# ---------------- mixer ----------------
class Mixer:
    def __init__(self, beats, bpm, tail=5.0):
        self.beat = 60.0 / bpm
        self.N = int(round(beats * self.beat * SR))
        self.total = self.N + int(tail * SR)
        self.L = np.zeros(self.total); self.R = np.zeros(self.total)
    def add(self, sig, beat, gain=1.0, pan=0.0):
        if sig is None or len(sig) == 0: return
        i = int(round(beat * self.beat * SR))
        if i < 0: sig = sig[-i:]; i = 0
        if i >= self.total: return
        end = min(self.total, i + len(sig))
        s = sig[:end - i] * gain
        ang = (pan + 1.0) * np.pi / 4.0
        self.L[i:end] += s * np.cos(ang)
        self.R[i:end] += s * np.sin(ang)

def make_ir(dur=2.2, decay=3.2, seed=1):
    r = np.random.default_rng(seed)
    n = int(dur * SR); t = np.arange(n) / SR
    env = np.exp(-t * decay)
    L = r.standard_normal(n) * env
    R = r.standard_normal(n) * env
    k = 3
    L = np.convolve(L, np.ones(k) / k, 'same'); R = np.convolve(R, np.ones(k) / k, 'same')
    L *= (1 - np.exp(-t * 400)); R *= (1 - np.exp(-t * 400))
    ir = np.stack([L, R], axis=1)
    ir /= np.sqrt((ir ** 2).sum(axis=0).mean())
    return ir

def finish(mx, ir, wet, name, target=-14.2, tp=-1.3):
    N = mx.N
    L = mx.L; R = mx.R
    nfft = 1 << int(np.ceil(np.log2(len(L) + len(ir))))
    convL = np.fft.irfft(np.fft.rfft(L, nfft) * np.fft.rfft(ir[:, 0], nfft), nfft)[:len(L)]
    convR = np.fft.irfft(np.fft.rfft(R, nfft) * np.fft.rfft(ir[:, 1], nfft), nfft)[:len(L)]
    L = L + wet * convL; R = R + wet * convR
    outL = L[:N].copy(); outR = R[:N].copy()
    extra = len(L) - N
    if extra > 0:
        outL[:extra] += L[N:]; outR[:extra] += R[N:]
    peak = max(np.abs(outL).max(), np.abs(outR).max())
    outL *= 0.72 / peak; outR *= 0.72 / peak
    st = np.stack([outL, outR], axis=1)
    pcm = np.clip(st * 32767, -32768, 32767).astype(np.int16)
    wav = os.path.join(TMP_DIR, f'{name}.wav')
    import wave
    with wave.open(wav, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    dur = N / SR
    af = f'loudnorm=I={target}:TP={tp}:LRA=9:print_format=json'
    p = subprocess.run(['ffmpeg', '-hide_banner', '-i', wav, '-af', af, '-f', 'null', '-'], capture_output=True, text=True)
    txt = p.stderr
    m = re.search(r'\{[^{}]*"input_i"[^{}]*\}', txt, re.S)
    meas = json.loads(m.group(0))
    af2 = (f'loudnorm=I={target}:TP={tp}:LRA=9:measured_I={meas["input_i"]}:measured_TP={meas["input_tp"]}:'
           f'measured_LRA={meas["input_lra"]}:measured_thresh={meas["input_thresh"]}:offset={meas["target_offset"]}:linear=true:print_format=summary')
    mp3 = os.path.join(OUT_DIR, f'{name}.mp3')
    subprocess.run(['ffmpeg', '-y', '-hide_banner', '-loglevel', 'error', '-i', wav, '-af', af2,
                    '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '160k', mp3], check=True)
    v = subprocess.run(['ffmpeg', '-hide_banner', '-i', mp3, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True)
    summ = v.stderr[v.stderr.rfind('Summary:'):]
    I = re.search(r'I:\s*(-?[\d.]+) LUFS', summ)
    TP = re.search(r'Peak:\s*(-?[\d.]+) dBFS', summ)
    size = os.path.getsize(mp3)
    print(f'[{name}] {dur:.2f}s  {size/1024:.0f}KB  LUFS={I.group(1) if I else "?"}  TP={TP.group(1) if TP else "?"} dBFS')
    return {'name': name, 'dur': round(dur, 2), 'size': size, 'I': I.group(1) if I else None, 'TP': TP.group(1) if TP else None}

# ============================================================
# 1) TITLE — 84 BPM, D minor, 10 bars (40 beats) = 28.57s
#    웅장한 대항해 오케스트라 메인 테마 (호른 + 현악 + 바다의 설렘)
# ============================================================
def build_title():
    bpm = 84; beats = 40
    mx = Mixer(beats, bpm, tail=6.0)
    chords = ['Dm','Bb','F','C','Dm','Gm','Bb','A','Dm','A']
    CH = {
        'Dm': ['D3','A3','D4','F4'], 'Bb': ['Bb2','F3','Bb3','D4'], 'F': ['F3','C4','F4','A4'],
        'C': ['C3','G3','C4','E4'], 'Gm': ['G2','D3','G3','Bb3'], 'A': ['A2','E3','A3','C#4']
    }
    ROOT = {'Dm':'D2','Bb':'Bb1','F':'F2','C':'C2','Gm':'G2','A':'A2'}
    for i, ch in enumerate(chords):
        b = i * 4
        for j, nm in enumerate(CH[ch]):
            mx.add(strings(nf(nm), 4 * mx.beat + 0.5, attack=0.45, release=0.6, bright=0.82, voices=3), b, gain=0.13 if j < 2 else 0.1, pan=-0.35 + 0.22 * j)
        mx.add(bassnote(nf(ROOT[ch]), 4 * mx.beat, attack=0.08, release=0.35), b, gain=0.3, pan=0)
        tones = CH[ch]
        pat = [0, 1, 2, 3, 2, 1, 2, 3]
        for s in range(8):
            nm = tones[pat[s] % len(tones)]
            mx.add(pluck(nf(nm), mx.beat * 1.8, bright=0.72, decay=3.6), b + s * 0.5, gain=0.23, pan=0.3 * (1 if s % 2 else -1))
    mel = [(8,2,'D4'),(10,1,'F4'),(11,1,'A4'),(12,2,'G4'),(14,1,'F4'),(15,1,'E4'),
           (16,2,'F4'),(18,1,'A4'),(19,1,'Bb4'),(20,2,'A4'),(22,1,'G4'),(23,1,'F4'),
           (24,1.5,'D5'),(25.5,0.5,'C5'),(26,2,'Bb4'),(28,1,'A4'),(29,1,'G4'),(30,1,'A4'),(31,1,'C5'),
           (32,2,'D5'),(34,1,'C5'),(35,1,'A4'),(36,2,'A4'),(38,1,'G4'),(39,1,'E4')]
    for (b, db, nm) in mel:
        mx.add(horn(nf(nm), db * mx.beat + 0.12, attack=0.07, release=0.18, bright=0.9), b, gain=0.34, pan=-0.08)
        mx.add(strings(nf(nm), db * mx.beat + 0.15, attack=0.1, release=0.22, bright=0.9, voices=2, nh=6), b, gain=0.14, pan=0.22)
    for i in range(10):
        mx.add(timpani(nf('D2' if i % 2 == 0 else 'A1'), 0.9), i * 4, gain=0.26 if i % 4 == 0 else 0.16, pan=0.1)
    for s in range(4):
        mx.add(timpani(nf('A1'), 0.4), 38 + s * 0.5, gain=0.08 + s * 0.035, pan=0.1)
    for bb in (8, 24):
        mx.add(taiko(0.3, amp=0.6, f=78), bb, gain=0.3)
    mx.add(riser(1.3, 0.34), 22.5, gain=0.3, pan=0.2)
    mx.add(cymbal(2.2, 0.9), 24, gain=0.16, pan=0.25)
    mx.add(riser(1.3, 0.34), 38.5, gain=0.28, pan=-0.2)
    mx.add(cymbal(2.2, 0.9), 0, gain=0.12, pan=-0.25)
    for i, nm in [(4,'A5'),(5,'D6'),(6,'F5'),(7,'E5')]:
        mx.add(strings(nf(nm), 4 * mx.beat, attack=1.0, release=1.0, bright=0.9, voices=2, nh=5), i * 4, gain=0.05, pan=0.4)
    # 바다의 설렘 — 파도 패드
    mx.add(waves(mx.N, 0.10, 71), 0, gain=0.5, pan=0)
    return finish(mx, make_ir(2.8, 2.9, seed=11), 0.34, 'title')

# ============================================================
# 2) PORT — 112 BPM, G major, 12 bars (48 beats) = 25.71s
#    활기찬 지중해 항구/선술집 (류트풍 발현 + 플루트 + 탬버린)
# ============================================================
def build_port():
    bpm = 112; beats = 48
    mx = Mixer(beats, bpm, tail=5.0)
    chords = ['G','C','G','D','G','C','Am','D','G','C','D','G']
    CH = {
        'G': ['G3','B3','D4','G4'], 'C': ['C3','E3','G3','C4'], 'D': ['D3','F#3','A3','D4'],
        'Am': ['A2','C3','E3','A3'], 'Em': ['E3','G3','B3','E4']
    }
    ROOT = {'G':'G2','C':'C2','D':'D2','Am':'A2','Em':'E2'}
    for i, ch in enumerate(chords):
        b = i * 4
        tones = CH[ch]
        # 류트 스트럼: 8분음표 아르페지오 + 백비트 화음
        for s in range(8):
            nm = tones[[0,1,2,3,2,1,2,3][s]]
            mx.add(pluck(nf(nm) * (2 if s % 2 == 1 else 1), mx.beat * 1.3, bright=0.62, decay=5.2, nh=6), b + s * 0.5, gain=0.26, pan=-0.25 if s % 2 else 0.25)
        for off in (1.0, 3.0):
            for nm in tones[1:3]:
                mx.add(pluck(nf(nm), mx.beat * 0.9, bright=0.58, decay=6.0, nh=5), b + off, gain=0.13, pan=0.3)
        mx.add(bassnote(nf(ROOT[ch]), mx.beat * 1.9, attack=0.005, release=0.08), b, gain=0.34)
        mx.add(bassnote(nf(ROOT[ch]) * 1.5, mx.beat * 0.9, attack=0.005, release=0.06), b + 2, gain=0.24)
        # 탬버린 (백비트 + 16분 장식)
        for off in (1.0, 3.0):
            mx.add(tambourine(0.16, 0.8), b + off, gain=0.26, pan=0.35)
        for k in range(4):
            mx.add(tambourine(0.08, 0.45), b + 3.5 + 0.125 * k, gain=0.2, pan=-0.3)
        mx.add(taiko(0.14, 0.5, f=110), b + 0.0, gain=0.18, pan=-0.1)
        mx.add(taiko(0.12, 0.4, f=95), b + 2.5, gain=0.14, pan=-0.1)
    mel = [(0,1,'B4'),(1,0.5,'D5'),(1.5,1,'B4'),(2.5,0.5,'A4'),(3,1,'G4'),
           (4,1.5,'E4'),(5.5,0.5,'G4'),(6,1,'C5'),(7,1,'B4'),
           (8,1,'B4'),(9,0.5,'D5'),(9.5,1,'G5'),(10.5,0.5,'F#5'),(11,1,'D5'),
           (12,1.5,'A4'),(13.5,0.5,'B4'),(14,1,'A4'),(15,1,'F#4'),
           (16,1,'G5'),(17,0.5,'A5'),(17.5,0.5,'G5'),(18,1,'E5'),(19,1,'D5'),
           (20,1.5,'C5'),(21.5,0.5,'E5'),(22,1,'G5'),(23,1,'E5'),
           (24,1,'A4'),(25,0.5,'C5'),(25.5,0.5,'E5'),(26,1,'D5'),(27,1,'C5'),
           (28,1.5,'B4'),(29.5,0.5,'A4'),(30,1,'F#4'),(31,1,'A4'),
           (32,1,'B4'),(33,0.5,'G5'),(33.5,1,'E5'),(34.5,0.5,'D5'),(35,1,'B4'),
           (36,1,'C5'),(37,0.5,'E5'),(37.5,1,'G5'),(38.5,0.5,'E5'),(39,1,'C5'),
           (40,1.5,'D5'),(41.5,0.5,'F#5'),(42,1,'A5'),(43,1,'F#5'),
           (44,2,'G5'),(46,1,'D5'),(47,1,'B4')]
    for (b, db, nm) in mel:
        mx.add(flute(nf(nm), db * mx.beat + 0.06, attack=0.05, release=0.14), b, gain=0.34, pan=0.08)
        mx.add(pluck(nf(nm) / 2, db * mx.beat + 0.04, bright=0.6, decay=5.5, nh=5), b, gain=0.12, pan=-0.1)
    return finish(mx, make_ir(1.7, 3.4, seed=22), 0.22, 'port')

# ============================================================
# 3) SEA — 70 BPM, G major (ocean), 10 bars (40 beats) = 34.29s
#    광활한 대양 항해 (부드러운 파도 패드 + 첼로/호른 멜로디)
# ============================================================
def build_sea():
    bpm = 70; beats = 40
    mx = Mixer(beats, bpm, tail=6.0)
    chords = ['G','Em','C','D','G','Bm','C','D','Em','D']
    CH = {
        'G': ['G2','D3','G3','B3','D4'], 'Em': ['E2','B2','E3','G3','B3'], 'C': ['C3','G3','C4','E4','G4'],
        'D': ['D3','A3','D4','F#4','A4'], 'Bm': ['B2','F#3','B3','D4','F#4']
    }
    ROOT = {'G':'G1','Em':'E2','C':'C2','D':'D2','Bm':'B1'}
    for i, ch in enumerate(chords):
        b = i * 4
        chn = CH[ch]
        for j, nm in enumerate(chn):
            mx.add(strings(nf(nm), 4 * mx.beat + 1.0, attack=1.1, release=1.2, bright=0.72, voices=3, nh=6), b, gain=0.115 if j < 2 else 0.085, pan=-0.45 + 0.2 * j)
        mx.add(cello(nf(ROOT[ch]) * 2, 4 * mx.beat, attack=0.2, release=0.5), b, gain=0.26, pan=-0.1)
        mx.add(bassnote(nf(ROOT[ch]), 4 * mx.beat, attack=0.15, release=0.5), b, gain=0.22)
        # 잔잔한 하프 아르페지오
        for s in range(8):
            nm = chn[[1,2,3,4,3,2,3,4][s]]
            mx.add(piano(nf(nm) * 2, mx.beat * 2.4, decay=1.1), b + s * 0.5, gain=0.10, pan=0.25 if s % 2 else -0.2)
    mel = [(4,2,'B4'),(6,2,'D5'),(8,3,'E5'),(11,1,'D5'),(12,2,'B4'),(14,2,'G4'),
           (16,2,'E5'),(18,1,'D5'),(19,1,'C5'),(20,3,'B4'),(23,1,'A4'),
           (24,2,'D5'),(26,2,'F#5'),(28,3,'A5'),(31,1,'G5'),(32,2,'F#5'),(34,2,'E5'),
           (36,2,'D5'),(38,2,'B4')]
    for (b, db, nm) in mel:
        mx.add(horn(nf(nm) - 12, db * mx.beat + 0.15, attack=0.12, release=0.3, bright=0.72), b, gain=0.30, pan=-0.1)
        mx.add(cello(nf(nm) / 2, db * mx.beat + 0.1, attack=0.1, release=0.3), b, gain=0.20, pan=0.15)
        mx.add(strings(nf(nm), db * mx.beat + 0.2, attack=0.3, release=0.4, bright=0.8, voices=2, nh=5), b, gain=0.08, pan=0.3)
    for bar in (0, 4, 8):
        mx.add(timpani(nf(ROOT[chords[bar]]) * 2, 0.9), bar * 4, gain=0.16)
    mx.add(waves(mx.N, 0.14, 73), 0, gain=0.5, pan=0)
    mx.add(waves(mx.N, 0.10, 91), 0, gain=0.5, pan=0.4)
    return finish(mx, make_ir(3.2, 2.0, seed=33), 0.36, 'sea')

# ============================================================
# 4) BATTLE — 146 BPM, D minor, 16 bars (64 beats) = 26.30s
#    긴박한 함대 포격 해전 (태고/팀파니 + 금관 + 현악 스타카토)
# ============================================================
def build_battle():
    bpm = 146; beats = 64
    mx = Mixer(beats, bpm, tail=5.0)
    b16 = mx.beat / 4.0
    chords = ['Dm','Dm','Bb','C','Dm','F','Gm','A','Dm','Dm','Bb','C','Dm','F','Gm','A']
    CH = {
        'Dm': ['D3','A3','D4','F4'], 'Bb': ['Bb2','F3','Bb3','D4'], 'C': ['C3','G3','C4','E4'],
        'F': ['F3','C4','F4','A4'], 'Gm': ['G2','D3','G3','Bb3'], 'A': ['A2','E3','A3','C#4']
    }
    ROOT = {'Dm':'D2','Bb':'Bb2','C':'C2','F':'F2','Gm':'G2','A':'A2'}
    acc = [1.0, 0.32, 0.62, 0.32]
    for bar in range(16):
        for s in range(16):
            tbeat = bar * 4 + s * 0.25
            a = acc[s % 4] * (1.0 if s % 8 == 0 else 0.85)
            f = 104 if s % 4 == 0 else (78 if s % 4 == 2 else 90)
            mx.add(taiko(0.16, amp=0.9, f=f), tbeat, gain=0.20 * a, pan=0.12 if s % 2 else -0.12)
        mx.add(timpani(nf('D2'), 0.7), bar * 4, gain=0.36, pan=0)
        mx.add(timpani(nf('D2' if bar % 2 == 0 else 'A1'), 0.6), bar * 4 + 2, gain=0.22, pan=0)
        mx.add(snare(0.16, 0.8), bar * 4 + 1, gain=0.32, pan=0.2)
        mx.add(snare(0.16, 0.9), bar * 4 + 3, gain=0.36, pan=-0.2)
        if bar % 2 == 1:
            for s in range(4):
                mx.add(snare(0.09, 0.7), bar * 4 + 3.25 + 0.25 * s, gain=0.16 + 0.05 * s, pan=0.1)
    for bar in range(16):
        ch = CH[chords[bar]]
        patt = [ch[0], ch[0], ch[1], ch[0], ch[2], ch[0], ch[1], ch[3]]
        for s in range(8):
            nm = patt[s]
            for octv in (0, 1):
                f = nf(nm) * (2 if octv else 1)
                mx.add(strings(f, b16 * 1.9, attack=0.008, release=0.06, bright=0.95, voices=1, nh=7), bar * 4 + s * 0.5, gain=0.115 if octv == 0 else 0.075, pan=-0.35 if octv == 0 else 0.35)
    for bar in range(16):
        ch = CH[chords[bar]]
        rb = ROOT[chords[bar]]
        mx.add(bassnote(nf(rb), 4 * mx.beat, attack=0.02, release=0.15), bar * 4, gain=0.26)
        mx.add(brass(nf(rb) * 2, 0.65 * mx.beat, attack=0.02, release=0.12, bright=0.95, nh=10), bar * 4, gain=0.26, pan=-0.15)
        if bar % 2 == 1:
            mx.add(brass(nf(ch[1]), 0.5 * mx.beat, attack=0.02, release=0.1, bright=1.0), bar * 4 + 1.5, gain=0.15, pan=0.2)
    motif = [(0,0.5,'D4'),(0.5,0.5,'D4'),(1,1,'F4'),(2,1.5,'A4'),(3.5,0.5,'G4'),(4,1,'A4'),(5,1,'Bb4'),(6,2,'A4'),
             (8,0.5,'D5'),(8.5,0.5,'D5'),(9,1,'F5'),(10,1.5,'E5'),(11.5,0.5,'D5'),(12,1,'F5'),(13,1,'E5'),(14,2,'D5')]
    for base, tr in [(0,1),(16,1),(32,2),(48,2)]:
        for (b, db, nm) in motif:
            f = nf(nm) * tr
            mx.add(brass(f, db * mx.beat + 0.05, attack=0.03, release=0.1, bright=1.0), base + b, gain=0.30, pan=0.05)
            mx.add(brass(f / 2, db * mx.beat + 0.05, attack=0.03, release=0.1, bright=0.95), base + b, gain=0.17, pan=-0.15)
    for bar in range(16):
        ch = CH[chords[bar]]
        for nm in (ch[1], ch[2]):
            mx.add(choir(nf(nm), 4 * mx.beat + 0.2, attack=0.25, release=0.35), bar * 4, gain=0.085, pan=0.25)
    for bar in (0, 4, 8, 12):
        mx.add(cymbal(1.8, 1.0), bar * 4, gain=0.22, pan=0.2)
        mx.add(riser(0.9, 0.3), bar * 4 - 0.8, gain=0.3, pan=-0.2)
    mx.add(gong(nf('D2'), 2.6, 1.0), 0, gain=0.3)
    mx.add(gong(nf('D2'), 2.6, 1.0), 32, gain=0.3)
    return finish(mx, make_ir(1.6, 3.4, seed=44), 0.20, 'battle')

# ============================================================
# 5) VICTORY — 96 BPM, D major, 8 bars (32 beats) = 20s
#    승전·작위 승급 팡파르
# ============================================================
def build_victory():
    bpm = 96; beats = 32
    mx = Mixer(beats, bpm, tail=5.0)
    chords = ['D','G','A','D','Bm','G','A','D']
    CH = {
        'D': ['D3','A3','D4','F#4'], 'G': ['G2','D3','G3','B3'], 'A': ['A2','E3','A3','C#4'], 'Bm': ['B2','F#3','B3','D4']
    }
    ROOT = {'D':'D2','G':'G2','A':'A2','Bm':'B2'}
    for i, ch in enumerate(chords):
        b = i * 4
        chn = CH[ch]
        for j, nm in enumerate(chn):
            mx.add(brass(nf(nm), 4 * mx.beat + 0.1, attack=0.05, release=0.25, bright=0.92, nh=11, vib=0.003), b, gain=0.14, pan=-0.3 + 0.2 * j)
        mx.add(strings(nf(chn[2]) * 2, 4 * mx.beat, attack=0.3, release=0.4, bright=0.9, voices=2, nh=6), b, gain=0.08, pan=0.35)
        mx.add(bassnote(nf(ROOT[ch]), 4 * mx.beat, attack=0.03, release=0.2), b, gain=0.3)
        mx.add(choir(nf(chn[1]), 4 * mx.beat, attack=0.25, release=0.4), b, gain=0.08, pan=0.2)
        mx.add(timpani(nf(ROOT[ch]), 0.8), b, gain=0.34)
        if i % 2 == 1:
            mx.add(timpani(nf(ROOT[ch]), 0.5), b + 2.5, gain=0.2)
    mel = [(0,0.5,'D5'),(0.5,0.5,'D5'),(1,0.5,'D5'),(1.5,0.5,'F#5'),(2,1,'A5'),(3,1,'F#5'),
           (4,0.5,'G5'),(4.5,0.5,'G5'),(5,1,'B5'),(6,1,'A5'),(7,1,'G5'),
           (8,1,'A5'),(9,0.5,'E5'),(9.5,0.5,'A5'),(10,1,'C#6'),(11,1,'B5'),
           (12,2,'A5'),(14,1,'F#5'),(15,1,'D5'),
           (16,1,'B4'),(17,1,'D5'),(18,1,'F#5'),(19,1,'B5'),
           (20,1,'G5'),(21,1,'B5'),(22,1,'D6'),(23,1,'B5'),
           (24,1,'A5'),(25,1,'C#6'),(26,1,'E6'),(27,1,'C#6'),
           (28,2.5,'D6'),(30.5,0.5,'A5'),(31,1,'F#5')]
    for (b, db, nm) in mel:
        mx.add(brass(nf(nm), db * mx.beat + 0.06, attack=0.025, release=0.1, bright=1.0, nh=14, vib=0.0035), b, gain=0.34, pan=0.05)
        mx.add(brass(nf(nm) / 2, db * mx.beat + 0.06, attack=0.025, release=0.1, bright=0.95, nh=10), b, gain=0.18, pan=-0.15)
        mx.add(horn(nf(nm), db * mx.beat + 0.1, attack=0.04, release=0.14, bright=0.85), b, gain=0.16, pan=0.25)
    for k in range(8):
        mx.add(timpani(nf('D2'), 0.25), k * 0.125, gain=0.12 + k * 0.025)
    for k in range(16):
        mx.add(timpani(nf('A1'), 0.22), 30 + k * 0.125, gain=0.12 + k * 0.035)
    mx.add(cymbal(2.4, 1.0), 0, gain=0.26)
    mx.add(cymbal(2.4, 1.0), 16, gain=0.26)
    mx.add(cymbal(2.4, 1.0), 28, gain=0.2)
    mx.add(riser(1.0, 0.35), 15.0, gain=0.3)
    mx.add(riser(1.0, 0.35), 27.0, gain=0.3)
    mx.add(gong(nf('D2'), 2.6, 1.0), 28, gain=0.26)
    return finish(mx, make_ir(2.6, 2.8, seed=55), 0.30, 'victory')

if __name__ == '__main__':
    t0 = time.time()
    res = []
    for fn in (build_title, build_port, build_sea, build_battle, build_victory):
        tt = time.time(); r = fn(); r['sec'] = round(time.time() - tt, 1); res.append(r); print('   ', r['name'], 'built in', r['sec'], 's', flush=True)
    print(json.dumps(res, ensure_ascii=False))
    print('total', round(time.time() - t0, 1), 's')
