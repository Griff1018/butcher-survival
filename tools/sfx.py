"""把下载的怪叫整理成游戏用的：单声道 16 位、切掉开头静音、响度拉平。
python -I tools/sfx.py <monster_sfx_pack 的 wav 目录> <monster-sounds-volume-2 的 wav 目录> <输出目录>"""
import os, re, sys, wave
import numpy as np

for tag, src in (("a", sys.argv[1]), ("b", sys.argv[2])):
    for name in os.listdir(src):
        m = re.fullmatch(r"monster-(\d+)\.wav", name, re.I)
        if not m:
            continue
        w = wave.open(os.path.join(src, name))
        assert w.getsampwidth() == 3 and w.getframerate() == 44100, name
        b = np.frombuffer(w.readframes(w.getnframes()), np.uint8).reshape(-1, 3).astype(np.int32)
        v = b[:, 0] | b[:, 1] << 8 | b[:, 2] << 16
        x = (np.where(v >= 1 << 23, v - (1 << 24), v) / (1 << 23)).reshape(-1, w.getnchannels()).mean(1)
        on = np.where(np.abs(x) > 0.02 * np.abs(x).max())[0]
        x = x[max(0, on[0] - 90) : on[-1] + 1].copy()
        x *= 0.17 / np.sqrt((x**2).mean())
        x = np.tanh(x * 1.05) * 0.95  # 峰值软压，不削顶
        n = min(400, len(x) // 4)
        x[-n:] *= np.linspace(1, 0, n)
        o = wave.open(os.path.join(sys.argv[3], f"{tag}{m[1]}.wav"), "wb")
        o.setnchannels(1), o.setsampwidth(2), o.setframerate(44100)
        o.writeframes((x * 32767).astype("<i2").tobytes()), o.close()
