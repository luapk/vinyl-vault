# Places the artwork on the blank long sleeves. The print takes the shirt's
# own light: each print pixel is scaled by how much lighter or darker the
# fabric is there than its average, so folds run through the ink as they
# would on a real garment, and a slight softening stops it reading as pasted.
import os, sys
from PIL import Image, ImageFilter, ImageChops, ImageStat

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = '/home/user/vinyl-vault/promo/longsleeve'
ART = os.path.join(HERE, 'shirt-out')
OUT = os.path.join(SRC, 'options'); os.makedirs(OUT, exist_ok=True)

def place(shirt, art, width, cx, top):
    art = art.crop(art.getbbox())
    h = round(art.height * width / art.width)
    art = art.resize((width, h), Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.5))
    x, y = round(cx - width / 2), top
    region = shirt.crop((x, y, x + width, y + h)).convert('L')
    mean = ImageStat.Stat(region).mean[0] or 1
    # fabric shading relative to its mean, limited so ink never goes muddy
    shade = region.point(lambda v: int(max(0.78, min(1.12, v / mean)) * 200))
    rgb = art.convert('RGB')
    lit = ImageChops.multiply(rgb, Image.merge('RGB', [shade] * 3))
    lit = lit.point(lambda v: min(255, int(v * 255 / 200)))
    a = art.getchannel('A').point(lambda v: int(v * 0.97))
    shirt.paste(lit, (x, y), a)
    return shirt

OPTIONS = {
    '1-acid': ('front-script-acid-ink.png', 'back-acid.png'),
    '2-ink':  ('front-script-acid.png', 'back-ink.png'),
    '3-mono': ('front-script-white-bevel.png', 'back-mono.png'),
}
for name, (front, back) in OPTIONS.items():
    f = Image.open(os.path.join(SRC, 'blank-front.png')).convert('RGB')
    place(f, Image.open(os.path.join(ART, front)), 215, 1236, 520)
    f.save(os.path.join(OUT, f'{name}-front.png'))
    b = Image.open(os.path.join(SRC, 'blank-back.png')).convert('RGB')
    place(b, Image.open(os.path.join(ART, back)), 720, 1024, 390)
    b.save(os.path.join(OUT, f'{name}-back.png'))
    print('wrote', name)

# contact sheet: each option's front and back side by side, one row each
rows = []
for name in OPTIONS:
    a = Image.open(os.path.join(OUT, f'{name}-front.png')).resize((700, 700))
    b = Image.open(os.path.join(OUT, f'{name}-back.png')).resize((700, 700))
    r = Image.new('RGB', (1400, 700)); r.paste(a, (0, 0)); r.paste(b, (700, 0)); rows.append(r)
sheet = Image.new('RGB', (1400, 2100))
for i, r in enumerate(rows): sheet.paste(r, (0, i * 700))
sheet.save(os.path.join(HERE, 'shirt-out', 'sheet.png'))
