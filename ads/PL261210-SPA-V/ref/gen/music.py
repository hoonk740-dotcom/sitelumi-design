# 무료 배경음악·물소리 합성: 68BPM, D장조 펠트 피아노 + 현 패드 + 잔잔한 물소리 (30초, 48kHz 스테레오)
# 사용: python music.py → audio/music.wav, audio/water.wav, audio/mix.wav
import numpy as np, os
from scipy.signal import fftconvolve, butter, sosfilt
SR = 48000; DUR = 30.0; N = int(SR * DUR)
BAR = 60 / 68 * 4; T0 = 0.5
rng = np.random.default_rng(7)
os.makedirs('audio', exist_ok=True)
def hz(m): return 440 * 2 ** ((m - 69) / 12)
def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)

def piano(m, dur, vel):
    n = int(SR * dur); t = np.arange(n) / SR; f = hz(m)
    y = np.zeros(n)
    for k, a in enumerate([1, .45, .22, .12, .06, .03], 1):
        y += a * np.sin(2 * np.pi * f * k * (1 + .0004 * k * k) * t) * np.exp(-t * (1.1 + .7 * k))
    att = np.minimum(t / .012, 1)
    return lp(y * att * vel, 2600)  # 펠트처럼 고역을 깎는다

def pad(ms, dur):
    n = int(SR * dur); t = np.arange(n) / SR; y = np.zeros(n)
    for m in ms:
        for d in (-.07, 0, .06):
            y += np.sin(2 * np.pi * hz(m) * (1 + d / 100) * t + rng.uniform(0, 6.28))
    env = np.minimum(t / 1.4, 1) * np.minimum((dur - t) / 1.2, 1)
    return lp(y * np.clip(env, 0, 1), 1200) / (len(ms) * 3)

L = np.zeros(N); R = np.zeros(N)
def add(sig, at, pan=0., g=1.):
    i = int(at * SR); j = min(N, i + len(sig))
    if j <= i: return
    L[i:j] += sig[:j - i] * g * (1 - pan) ; R[i:j] += sig[:j - i] * g * (1 + pan)

# D장조: Dmaj9 · Bm9 · Gmaj7 · Asus2 / Dmaj9 · F#m7 · Gmaj9 · A(sus→D)
CH = [[50, 57, 61, 64, 66], [47, 54, 57, 61, 62], [43, 50, 54, 57, 62], [45, 52, 57, 59, 64],
      [50, 57, 61, 64, 69], [42, 49, 54, 57, 61], [43, 50, 54, 59, 62], [45, 52, 57, 59, 64]]
for b, ch in enumerate(CH):
    t = T0 + b * BAR
    lift = 1.0 if b < 5 else 1.25  # 20초 부근에서 부드럽게 커진다
    add(pad(ch[1:4], BAR + 1.2), t - .3, 0, .55 * (0.6 if b == 0 else 1) * lift)
    add(piano(ch[0] - 12, 4.5, .55), t, -.1, .8)
    beat = BAR / 4
    arp = [ch[2] + 12, ch[3] + 12, ch[4] + 12, ch[3] + 12]
    for k, m in enumerate(arp):
        if b == 0 and k < 2: continue
        add(piano(m, 3.5, .23 + .05 * (k == 0)), t + k * beat + rng.uniform(-.012, .012), .25 * (k % 2 * 2 - 1), lift)
# 끝 화음: 25.2초 D 화음이 30초까지 울린다
tend = T0 + 7 * BAR + BAR * .02
for k, m in enumerate([38, 50, 57, 62, 66, 69, 74]):
    add(piano(m, 6, .32), tend + k * .06, (k / 6 - .5) * .5)
add(pad([57, 62, 66], 5.2), tend - .2, 0, .6)

# 리버브: 3.2초 지수 감쇠 잡음 임펄스 (좌우 다르게)
def ir(seed):
    r = np.random.default_rng(seed); n = int(SR * 3.2); t = np.arange(n) / SR
    return lp(r.standard_normal(n) * np.exp(-t * 2.1), 5000) * .012
dry = np.stack([L, R]); wet = np.stack([fftconvolve(L, ir(1))[:N], fftconvolve(R, ir(2))[:N]])
mus = dry * .55 + wet * 1.0
mus = hp(mus, 40)
fade = np.ones(N); fo = int(SR * 1.2); fade[-fo:] = np.linspace(1, 0, fo) ** 1.5
fi = int(SR * .4); fade[:fi] = np.linspace(0, 1, fi)
mus *= fade

# 물소리: 낮게 깔린 물결(필터 잡음) + 드문드문 물방울
wn = rng.standard_normal((2, N))
water = np.stack([lp(hp(w, 180), 900, 4) for w in wn])
mod = .6 + .4 * lp(rng.standard_normal(N), 0.6, 1) / .02
water *= np.clip(mod, .2, 1.4) * .05
for _ in range(38):
    at = rng.uniform(.3, 29); f0 = rng.uniform(900, 2200); n = int(SR * .09); t = np.arange(n) / SR
    drop = np.sin(2 * np.pi * (f0 + 1800 * t / .09) * t) * np.exp(-t * 55) * rng.uniform(.02, .05)
    i = int(at * SR); p = rng.uniform(-.6, .6)
    water[0, i:i + n] += drop * (1 - p); water[1, i:i + n] += drop * (1 + p)
water = np.stack([fftconvolve(water[0], ir(3) * .6)[:N], fftconvolve(water[1], ir(4) * .6)[:N]]) + water * .7
water *= fade

def save(name, x):
    import wave
    x = x / max(1e-9, np.abs(x).max()) * .89
    with wave.open(f'audio/{name}', 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((x.T * 32767).astype('<i2').tobytes())
save('music.wav', mus); save('water.wav', water)
assert mus.shape == (2, N) and np.isfinite(mus).all() and np.isfinite(water).all()
print('ok', N / SR)
