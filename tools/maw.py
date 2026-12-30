# 把露齿照片和 CC0 口腔照片剪成拼贴用的三片：上唇连上排牙、下唇连下排牙（沿牙缝剪开）、口腔，外加选装界面用的一张合成嘴。
# 用法：python -I tools/maw.py <照片文件夹> <输出文件夹>；照片来源见 PROJECT.md
import sys, os, math, random
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance, ImageOps
src, out = sys.argv[1:]
random.seed(7)
K = 2; W, H = 678 * K, 452 * K
face = Image.open(os.path.join(src, 'teeth.png')).convert('RGB').resize((W, H), Image.LANCZOS)
SEAM = [(24, 156), (60, 186), (95, 208), (150, 223), (200, 227), (250, 235), (300, 237), (370, 237), (420, 235), (460, 227), (500, 222), (545, 211), (590, 182), (634, 148)]  # 上下两排牙之间那条缝
def jag(pts, n, k):  # 剪刀剪出来的边：长短不一的直线段，不是平滑曲线
    o = []
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        for i in range(n): t = i / n; o.append((x0 + (x1 - x0) * t + random.uniform(-k, k), y0 + (y1 - y0) * t + random.uniform(-k, k)))
    return o + [pts[-1]]
def mask(poly): S = 2; m = Image.new('L', (W * S, H * S), 0); ImageDraw.Draw(m).polygon([(x * K * S, y * K * S) for x, y in poly], fill=255); return m.resize((W, H), Image.LANCZOS)
top = jag([(24, 156), (10, 128), (60, 78), (150, 40), (260, 18), (350, 24), (450, 14), (560, 48), (640, 92), (664, 126), (634, 148)], 2, 5); bot = jag([(634, 148), (650, 200), (612, 300), (530, 380), (430, 424), (330, 438), (230, 424), (130, 376), (50, 290), (18, 205), (24, 156)], 2, 5)
inner = mask(top + bot).filter(ImageFilter.MinFilter(9)); paper = Image.composite(face, Image.new('RGB', (W, H), (58, 14, 11)), inner)  # 只有外圈露一道干血边，牙缝那一刀不露
for name, poly in (('maw_up', top + SEAM[::-1][1:]), ('maw_lo', bot + SEAM[1:])): q = paper.copy(); q.putalpha(mask(poly)); q.save(os.path.join(out, name + '.png'))
o = ImageOps.exif_transpose(Image.open(os.path.join(src, 'open.jpg'))).convert('RGB'); w, h = o.size; o = o.crop((int(w * .08), 0, int(w * .92), int(h * .86))).resize((768, 590), Image.LANCZOS)
v = Image.new('L', o.size, 0); ImageDraw.Draw(v).ellipse((10, 6, 758, 584), fill=255); v = v.filter(ImageFilter.GaussianBlur(46)); throat = Image.composite(o, Image.new('RGB', o.size, (10, 1, 2)), v)
throat.save(os.path.join(out, 'maw_in.jpg'), quality=88)
# 选装界面那格：设计者给的露齿照片。沿嘴唇外缘剪下来，皮肤去掉；嘴唇压暗、牙齿留亮，印成红黑后一眼看得出一排牙
t = Image.open(os.path.join(src, 'teeth.png')).convert('RGB').resize((678, 452)); m = Image.new('L', t.size, 0)
ImageDraw.Draw(m).polygon([(22, 150), (120, 98), (230, 62), (340, 70), (450, 54), (560, 92), (636, 148), (606, 240), (525, 335), (430, 385), (340, 397), (240, 385), (150, 345), (68, 250)], fill=255); m = m.filter(ImageFilter.GaussianBlur(3))
r, g, b = t.split(); lum = Image.new('L', t.size); lum.putdata([int(min(255, max(0, (.3 * x + .6 * y + .1 * z - 40) * 1.25) * (1 - .72 * min(1, max(0, (x - y) / (x + 1) - .12) / .2)))) for x, y, z in zip(r.getdata(), g.getdata(), b.getdata())])
lum = Image.composite(lum, Image.new('L', t.size, 0), m).crop((18, 70, 642, 442)); c = Image.new('L', (1024, 552), 0); lum = lum.resize((926, 552), Image.LANCZOS); c.paste(lum, (49, 0)); c.convert('RGB').save(os.path.join(out, 'mouth.jpg'), quality=90)
