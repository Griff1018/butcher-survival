"""屠夫声音的年轻版，先做来试听，不碰 assets/voice。  python tools/voice_young.py <maniacal_laughter_pack_1.ogg> <输出文件夹> <升几个半音>
和 voice.py 用同一份真人笑声和怪物录音。去掉显老的四样：整体降调、低八度的影子、每 0.12 秒一次的颤音、老女巫那段素材。
疯狂感改由别的东西给：笑到一半音高往上窜、更高的第二张嘴、血肉黏液、怪物喉咙只在笑声的缝里露出来。"""
import os, sys
src, out, UP = sys.argv[1], sys.argv[2], float(sys.argv[3])
code = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "voice.py"), encoding="utf-8").read().split("\nos.makedirs(")[0]
sys.argv = ["voice.py", src, src]; exec(code)
os.makedirs(out, exist_ok=True)

def leap(x, amt):  # 平时音高稳，隔三四百毫秒往上窜一次再滑回来
    n = len(x); t = np.arange(n) / SR; k = np.arange(0, t[-1] + .5, .11); c = np.zeros(len(k))
    for i in range(2, len(k) - 2, 3):
        if rng.random() < .6: c[i] = rng.uniform(.5, 1); c[i + 1] = c[i] * .4
    r = 2 ** (amt * np.interp(t, k, c) / 12); p = np.cumsum(r); p *= (n - 1) / p[-1]; return np.interp(p, np.arange(n), x)

def air(x, g):  # 气声：高频跟着声音的起伏走，听起来近、年轻
    return x + g * unit(band(rng.normal(0, 1, len(x)), 5200, 13000)) * env(x, 8)

def young(x, lv, throat, st=0., seed=0):
    x = unit(np.concatenate([x, np.zeros(int(.12 * SR))])); n = len(x); her = drop(x, st + UP) if st + UP else x; e = env(her); e /= e.max()
    y = unit(leap(her, [.4, 1.2, 2.4, 3.6][lv])); b = band(possess(her, throat), 260, 9000); y += unit(b) * [.10, .24, .42, .60][lv]
    if lv > 1: d = int(SR * .035 * lv); y[d:] += unit(librosa.effects.pitch_shift(her, sr=SR, n_steps=[0, 0, 3.2, 4.7][lv]))[:-d] * [0, 0, .34, .42][lv]
    if lv: y = y * .8 + tear(y, [0, 96, 88, 82][lv], .9) * [0, .10, .22, .34][lv]
    y += bubbles(n, [8, 20, 34, 46][lv], e) * [.35, .7, 1., 1.1][lv]
    return unit(np.tanh(unit(air(y, .25)) * [.4, .6, .9, 1.3][lv]))

def put(name, y, gain=1.):
    global HERE; h = HERE; os.makedirs(os.path.join(out, "voice"), exist_ok=True); HERE = out; save(name, y, gain); HERE = h

cut = lambda a, b: LAUGH[int(a * SR) : int(b * SR)]
for i, (a, b, th) in enumerate([(4.26, 5.25, "b4"), (21.69, 22.75, "b12"), (7.57, 8.45, "b7")]): put(f"g{i}", young(cut(a, b), 0, sfx(th)), .8)
for i, (a, b, th) in enumerate([(0.14, 1.75, "b10"), (15.45, 17.1, "b6"), (29.87, 31.4, "b2")]): put(f"l{i}", young(cut(a, b), 1, sfx(th)), .95)
for i, (a, b, th) in enumerate([(0.9, 2.84, "b11"), (7.57, 9.74, "b14"), (23.0, 24.96, "b9"), (4.26, 6.2, "b18")]): put(f"m{i}", breath(young(cut(a, b), 2, sfx(th))))
for i, (a, b, th, st) in enumerate([(10.97, 12.17, "b15", 1), (25.77, 27.9, "b1", 0), (18.70, 20.95, "b17", 0), (12.91, 14.40, "b13", 1)]): put(f"s{i}", breath(young(cut(a, b), 3, sfx(th), st), .4))
for i, (a, b, th) in enumerate([(22.4, 23.3, "b8"), (5.3, 6.3, "b16"), (30.6, 31.7, "b5"), (16.2, 17.2, "b2")]):
    x = drop(unit(cut(a, b)), UP - 2); e = env(x); e /= e.max(); put(f"t{i}", tear(unit(possess(x, sfx(th))) * .6 + unit(x) * .7 + bubbles(len(x), 60, e) * 1.6, 27, .6), .85)
for i, (a, b, th) in enumerate([(10.97, 11.42, "b8"), (25.77, 26.2, "b3"), (12.91, 13.4, "b5")]): put(f"h{i}", young(cut(a, b), 1, sfx(th), .5))
x = np.concatenate([cut(0.14, 2.84), cut(8.3, 9.74)]); y = young(x, 3, sfx("b14")); n = len(y); p = np.cumsum(np.linspace(1.05, .62, n)); p = p[p < n - 1]; put("d0", np.interp(p, np.arange(n), y) * np.linspace(1, .5, len(p)))

# 挨打：以前在笑到一半时硬切断。现在第一声之后接一个完整的音，拉长、往下滑、慢慢散成气声
def ache(a, s0, s1, throat, fall, long):
    head = cut(a, a + .17); z = librosa.effects.time_stretch(cut(a + s0, a + s1), rate=(s1 - s0) / long); n = len(z)
    r = 2 ** (np.interp(np.arange(n) / n, [0, .15, 1], [.6, 0, -fall]) / 12); p = np.cumsum(r); p = p[p < n - 1]; z = np.interp(p, np.arange(n), z); n = len(z); t = np.arange(n) / n
    z = z / (env(z, 60) + .12 * np.abs(z).max()); z = z / np.abs(z).max() * np.abs(head).max() * np.exp(-2.6 * t) * (1 - t ** 3)   # 音量先拉平再重新画一条平滑的下坡
    k = int(.03 * SR); w = np.linspace(0, 1, k); x = np.concatenate([head[:-k], head[-k:] * (1 - w) + z[:k] * w, z[k:]]); e = env(x, 30); m = len(x)
    y = young(x, 1, sfx(throat), .5)[:m]; y = y + unit(band(rng.normal(0, 1, m), 1800, 9000)) * e / e.max() * .35
    q = np.interp(np.arange(m), [0, len(head), m], [1, 1, 0]) ** 1.3; return np.concatenate([y * q, np.zeros(int(.05 * SR))])
def put_long(name, y, gain=.95):  # 和 save 一样对齐响度，但只看前半段，尾巴不被抬起来
    y = sosfilt(butter(2, 70, "highpass", fs=SR, output="sos"), y); y = resample_poly(y, OUT, SR); on = np.where(np.abs(y) > .004 * np.abs(y).max())[0]; y = y[max(0, on[0] - 60) : on[-1] + 1]
    y = np.tanh(y / rms(y[: int(.4 * OUT)]) * .22 * gain) * .95; y[:90] *= np.linspace(0, 1, 90); y[-3200:] *= np.linspace(1, 0, 3200); sf.write(os.path.join(out, "voice", name + ".wav"), y, OUT, subtype="PCM_16"); print(name, round(len(y) / OUT, 2))
for i, (a, s0, s1, th, fall, long) in enumerate([(10.97, .83, 1.10, "b8", 3.5, 1.05), (25.77, .78, .93, "b3", 5, .95), (12.91, .79, 1.04, "b5", 4, 1.2)]): put_long(f"h{i}", ache(a, s0, s1, th, fall, long))
