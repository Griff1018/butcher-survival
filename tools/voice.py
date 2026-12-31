"""屠夫的怪笑怪叫：成熟女声打底，被血肉改造成怪物。输出 assets/voice/*.wav（32k 单声道 16 位）。
python tools/voice.py <maniacal_laughter_pack_1.ogg> <witch_cackle-1_0.ogg>
做法：真人笑声降调；拿笑声的频带起伏去推怪物录音（交叉合成），于是怪物的喉咙在「笑」；再加声带撕裂、黏液气泡、走音。等级 0→3 越来越不像人。"""
import os, sys
import numpy as np, soundfile as sf, librosa
from scipy.signal import butter, sosfilt, resample_poly

SR, OUT = 44100, 32000
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets")
rng = np.random.default_rng(7)
load = lambda p: librosa.load(p, sr=SR, mono=True)[0]
LAUGH, WITCH = load(sys.argv[1]), load(sys.argv[2])
sfx = lambda n: load(os.path.join(HERE, "sfx", n + ".wav"))
band = lambda x, lo, hi: sosfilt(butter(2, [lo, hi], "bandpass", fs=SR, output="sos"), x)
rms = lambda x: np.sqrt((x**2).mean()) + 1e-9
unit = lambda x: x / rms(x)


def fit(x, n):
    return np.tile(x, n // len(x) + 1)[:n]


def drop(x, st):  # 连音色一起降（像唱片放慢，但不变长）：胸腔变大，听起来更成熟
    k = 2 ** (st / 12)
    y = librosa.resample(x, orig_sr=SR, target_sr=int(SR / k))
    return librosa.effects.time_stretch(y, rate=len(y) / len(x))[: len(x)]


def warp(x, amt):  # 走音：音高慢慢漂，偶尔突然塌下去
    n = len(x); t = np.arange(n) / SR
    c = np.interp(t, np.arange(0, t[-1] + .2, .12), rng.normal(0, 1, int((t[-1] + .2) / .12) + 2)[: len(np.arange(0, t[-1] + .2, .12))])
    r = 2 ** (amt * c / 12); p = np.cumsum(r); p *= (n - 1) / p[-1]
    return np.interp(p, np.arange(n), x)


def env(x, ms=18):
    a = np.exp(-1 / (SR * ms / 1000)); from scipy.signal import lfilter
    return lfilter([1 - a], [1, -a], np.abs(x))


def possess(voice, throat):  # 交叉合成：throat 的声音，voice 的口型和节奏
    n = len(voice); T = unit(fit(throat, n)); V = librosa.stft(voice, n_fft=1024, hop_length=256); C = librosa.stft(T, n_fft=1024, hop_length=256)
    w = np.hanning(25)[:, None]; w /= w.sum(); from scipy.ndimage import convolve
    smooth = lambda M: convolve(np.abs(M), w, mode="nearest") + 1e-4
    return librosa.istft(C / smooth(C) * smooth(V), hop_length=256, length=n)


def tear(x, hz, depth):  # 声带撕裂：不规则的低频开合，每一下都不一样长
    n = len(x); f = hz * (1 + .35 * np.interp(np.arange(n), np.linspace(0, n, 60), rng.normal(0, 1, 60)))
    ph = np.cumsum(np.abs(f)) / SR % 1; return x * (1 - depth + depth * 1.7 * np.exp(-ph * 4.5))


def bubbles(n, rate, e):  # 喉咙里的黏液：一串往上挑的小气泡，只在出声时冒
    y = np.zeros(n + SR)
    for t in np.sort(rng.uniform(0, n, int(rate * n / SR))).astype(int):
        d = int(SR * rng.uniform(.018, .055)); q = np.arange(d) / SR; f = rng.uniform(170, 620); g = e[min(t, n - 1)]
        y[t : t + d] += g * np.sin(2 * np.pi * (f * q + f * rng.uniform(4, 14) * q**2)) * np.exp(-q * 70) * np.minimum(1, q * 900)
    return y[:n]


def make(x, lv, throat, st, seed=0):
    x = unit(np.concatenate([x, np.zeros(int(.12 * SR))])); n = len(x); her = drop(x, st); e = env(her); e /= e.max()
    k = [.22, .55, .95, 1.25][lv]; y = unit(warp(her, [.10, .35, .8, 1.3][lv])) * [1, .9, .74, .62][lv]
    beast = unit(possess(her, throat)); y += beast * k * .8
    low = unit(drop(her, -9)) ; y += np.tanh(1.8 * tear(low, 38, .85)) * [.10, .28, .45, .5][lv]
    if lv: y = tear(y, [0, 62, 54, 47][lv], [0, .22, .38, .5][lv])
    if lv > 1: # 第二张嘴：慢半拍、音高不同，跟着一起笑
        d = int(SR * .045 * lv); s = unit(librosa.effects.pitch_shift(her, sr=SR, n_steps=[0, 0, -6.4, 5.3][lv])); y[d:] += s[:-d] * [0, 0, .34, .42][lv]
    y += bubbles(n, [10, 24, 40, 52][lv], e) * [.5, .9, 1.2, 1.3][lv]
    y = unit(np.tanh(unit(y) * [.5, .8, 1.2, 1.7][lv])); return y


def breath(y, sec=.32):  # 开头接一口倒着放的抽气
    b = y[: int(sec * SR)][::-1] * np.linspace(0, 1, int(sec * SR)) ** 2 * .55; return np.concatenate([b, y])


def save(name, y, gain=1.0):
    y = sosfilt(butter(2, 70, "highpass", fs=SR, output="sos"), y); y = resample_poly(y, OUT, SR); on = np.where(np.abs(y) > .03 * np.abs(y).max())[0]; y = y[max(0, on[0] - 60) : on[-1] + 1]
    y = np.tanh(y / rms(y) * .20 * gain * 1.1) * .95; a, z = min(90, len(y) // 8), min(1600, len(y) // 5); y[:a] *= np.linspace(0, 1, a); y[-z:] *= np.linspace(1, 0, z)
    sf.write(os.path.join(HERE, "voice", name + ".wav"), y, OUT, subtype="PCM_16"); print(f"{name:7} {len(y)/OUT:.2f}s  峰值 {np.abs(y).max():.2f}")


os.makedirs(os.path.join(HERE, "voice"), exist_ok=True)
cut = lambda a, b: LAUGH[int(a * SR) : int(b * SR)]
# 轻笑：还像个人
for i, (a, b, th) in enumerate([(4.26, 5.25, "a2"), (21.69, 22.75, "b12"), (7.57, 8.45, "a9")]): save(f"g{i}", make(cut(a, b), 0, sfx(th), -3.5), .8)
# 大笑：喉咙里有东西
for i, (a, b, th) in enumerate([(0.14, 1.75, "a3"), (15.45, 17.1, "a6"), (29.87, 31.4, "a10")]): save(f"l{i}", make(cut(a, b), 1, sfx(th), -4), .95)
# 狂笑：两张嘴一起笑
for i, (a, b, th) in enumerate([(0.9, 2.84, "a8"), (7.57, 9.74, "b14"), (23.0, 24.96, "a1")]): save(f"m{i}", breath(make(cut(a, b), 2, sfx(th), -4.5)))
# 凄厉：尖叫着笑
for i, (a, b, th, st) in enumerate([(10.97, 12.17, "b15", 1.5), (25.77, 27.9, "b1", -1), (18.70, 20.95, "a6", -1.5), (12.91, 14.40, "b13", 2)]): save(f"s{i}", breath(make(cut(a, b), 3, sfx(th), st), .4))
# 喉咙自己的怪声：不是笑，是卡着、呛着、咯咯地开合
for i, (a, b, th, st) in enumerate([(22.4, 23.3, "a5", -9), (5.3, 6.3, "b16", -8), (30.6, 31.7, "a9", -11), (16.2, 17.2, "b2", -7)]):
    x = drop(unit(cut(a, b)), st); e = env(x); e /= e.max(); y = unit(possess(x, sfx(th))) * .9 + unit(tear(x, 24, .97)) * .7 + bubbles(len(x), 70, e) * 1.6; save(f"t{i}", tear(y, 19, .6), .85)
# 挨打：短促一声，立刻被呛住
for i, (a, b, th) in enumerate([(10.97, 11.42, "b8"), (25.77, 26.2, "a7"), (12.91, 13.4, "b5")]): save(f"h{i}", make(cut(a, b), 2, sfx(th), -1.5))
# 断气：狂笑一路塌下去
x = np.concatenate([cut(0.14, 2.84), cut(8.3, 9.74)]); y = make(x, 3, sfx("a8"), -3); n = len(y); p = np.cumsum(np.linspace(1.08, .42, n)); p = p[p < n - 1]; save("d0", np.interp(p, np.arange(n), y) * np.linspace(1, .5, len(p)))
# 女巫尖笑：混进第二套狂笑
x = np.concatenate([WITCH, np.zeros(1000)]); save("m3", breath(make(x, 2, sfx("b18"), -5)))
