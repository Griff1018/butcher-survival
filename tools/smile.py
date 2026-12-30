"""画嘴：若有若无的浅笑，一侧嘴角高一点，只露一颗尖牙。输出 assets/say_smile.png（和 say_0 同尺寸同位置）。"""
from PIL import Image, ImageDraw
K = 6; im = Image.new('RGBA', (272 * K, 200 * K), (150, 50, 62, 0)); d = ImageDraw.Draw(im)
def at(t):  # 三次贝塞尔：左嘴角平，右嘴角翘
    p = [(74, 86), (112, 99), (170, 99), (208, 73)]; u = 1 - t
    return [sum(c * q[i] for c, q in zip((u**3, 3*u*u*t, 3*u*t*t, t**3), p)) for i in (0, 1)]
x, y = at(.72); d.polygon([((x - 6) * K, y * K), ((x + 6) * K, (y - 1) * K), ((x + 1) * K, (y + 13) * K)], fill=(250, 246, 242, 255), outline=(120, 70, 80, 255))
for i in range(601):
    t = i / 600; x, y = at(t); r = (1.1 + 1.7 * (4 * t * (1 - t)) ** .6) * K; d.ellipse([x*K - r, y*K - r, x*K + r, y*K + r], fill=(150, 50, 62, 255))
im.resize((272, 200), Image.LANCZOS).save('assets/say_smile.png')
