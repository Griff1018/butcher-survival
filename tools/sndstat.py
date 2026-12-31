"""量 sndDump 存下来的音效。 PYTHONUTF8=1 python tools/sndstat.py work/loadpic 前缀 [旧前缀]
听感 dB：150 赫兹以上、最响的 50 毫秒；单音：能量挤在几个频率上的比例，越高越像合成器；峰 ms：响起后多久到最响"""
import sys, glob, os, numpy as np
from scipy.signal import butter, sosfilt
HP = butter(2, 150, 'high', fs=48000, output='sos')
def stat(f):
    x = np.frombuffer(open(f, 'rb').read(), '<i2') / 32768.0; e = np.convolve(x * x, np.ones(240) / 240, 'same')
    if e.max() <= 0: return None
    on = np.nonzero(e > e.max() * 1e-3)[0]; a, b = on[0], on[-1]; y = x[a:b + 1]; S = np.abs(np.fft.rfft(y * np.hanning(len(y)), 1 << 17)) ** 2; F = np.fft.rfftfreq(1 << 17, 1 / 48000); m = F > 180
    h = sosfilt(HP, x); loud = 10 * np.log10(np.convolve(h * h, np.ones(2400) / 2400, 'same').max() + 1e-12); eh = np.convolve(h * h, np.ones(240) / 240, 'same')
    return dict(db=loud, pk=np.abs(x).max(), ms=len(y) / 48, hz=(S * F).sum() / S.sum(), low=S[F < 150].sum() / S.sum() * 100, hi=S[F > 4000].sum() / S.sum() * 100, tone=np.sort(S[m])[::-1][:60].sum() / S[m].sum(), at=(eh.argmax() - a) / 48)
d, pre = sys.argv[1], sys.argv[2]; old = sys.argv[3] if len(sys.argv) > 3 else None
print('名          听感dB  (旧)   峰值  长ms  重心Hz  低%  高%  单音 (旧)  峰ms')
for f in sorted(glob.glob(os.path.join(d, pre + '*.png'))):
    n = os.path.basename(f)[len(pre):-4]; q = stat(f); o = old and os.path.exists(os.path.join(d, old + n + '.png')) and stat(os.path.join(d, old + n + '.png'))
    if not q: print(n, '无声'); continue
    print(f"{n:10s} {q['db']:6.1f} {o['db'] if o else 0:6.1f}  {q['pk']:.2f} {q['ms']:6.0f} {q['hz']:6.0f} {q['low']:5.0f} {q['hi']:4.0f}  {q['tone']:.2f} {o['tone'] if o else 0:.2f} {q['at']:5.0f}")
