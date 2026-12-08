# Back-print artwork for the long sleeve: the rocket sticker's circle lockup,
# drawn by build_rim's own compose() (same geometry, rim text, band, URL and
# flight character as the printed sticker B), with no die-cut and no white
# vinyl, in three colourways. Writes transparent PNGs to shirt-out/.
import os, re, sys
os.environ.setdefault('ROCKET_H', '300'); os.environ.setdefault('ROCKET_DX', '22'); os.environ.setdefault('ROCKET_TOP', '-100')
os.environ.setdefault('RIM', 'DIGITAL CATALOGING|MADE EASY')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_rim as B

OUT = os.path.join(B.HERE, 'shirt-out'); os.makedirs(OUT, exist_ok=True)
REPO = B.REPO
FONTS = B.FONTS
NONE = 'none'
WAYS = {
    'acid': dict(v=dict(ground=B.ACID, ring=B.INK, band=B.INK, band_text=B.ACID, url=B.INK), logo='script-acid-ink.svg'),
    'ink':  dict(v=dict(ground=B.INK, ring=B.ACID, band=B.ACID, band_text=B.INK, url=B.PAPER), logo='script-acid-ink.svg'),
    # One white ink: no ground, the shirt is the ground; the band is white with
    # the tagline knocked out to the shirt; the character's lines are the shirt.
    'mono': dict(v=dict(ground=NONE, ring=B.PAPER, band=B.PAPER, band_text=B.INK, url=B.PAPER), logo='script-white-bevel.svg'),
}

ch = B.character('flight')
hk_band = f'{FONTS}/hanken-grotesk-latin-{B.BAND_WEIGHT}-normal.woff'
jb = '/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-SemiBold.ttf'
R = B.R
_, bcap = B.text_path(hk_band, 'Y', 28, 0, 0, 0)
tag_d, _ = B.text_path(hk_band, 'YOUR VINYL, SORTED', 28.0, 0.14, R, (B.BAND[0] + B.BAND[1]) / 2 + bcap / 2)
left, right = B.RIM.split('|')
_, _, rcap = B.arc_text(hk_band, 'Y', B.RIM_SIZE, 0, 200, 0)
r_base = 251.0 - rcap
_, lspan, _ = B.arc_text(hk_band, left, B.RIM_SIZE, B.RIM_TRACK, r_base, 0)
_, rspan, _ = B.arc_text(hk_band, right, B.RIM_SIZE, B.RIM_TRACK, r_base, 0)
E = B.RIM_GAP + max(lspan, rspan)
ld, _, _ = B.arc_text(hk_band, left, B.RIM_SIZE, B.RIM_TRACK, r_base, 360 - E)
rd, _, _ = B.arc_text(hk_band, right, B.RIM_SIZE, B.RIM_TRACK, r_base, 31.0)
rim_d = ld + ' ' + rd
url_d, _ = B.text_path(jb, 'foundsound.co', 22.0, 0.04, R, 496)

view = (-40.0, -120.0, 620.0, 700.0)
for name, w in WAYS.items():
    svg = open(f'{REPO}/brand/v2/out/{w["logo"]}').read()
    inner = re.search(r'<svg[^>]*>(.*)</svg>', svg, re.S).group(1)
    art = B.compose(w['v'], ch, inner, tag_d, url_d, rim_d=rim_d)
    if name == 'mono':
        # knock the tagline out of the band rather than printing black ink
        art = art.replace(f'<path d="{tag_d}" fill="{B.INK}"/>', '')
        band = f'<path d="{B.band_d(*B.BAND)}" fill="{B.PAPER}"/>'
        art = art.replace(band, f'<mask id="ko"><rect x="-200" y="-300" width="1000" height="1100" fill="#fff"/><path d="{tag_d}" fill="#000"/></mask>'
                                f'<path d="{B.band_d(*B.BAND)}" fill="{B.PAPER}" mask="url(#ko)"/>')
    B.render(B.wrap(art, view=view, w=2400), os.path.join(OUT, f'back-{name}.png'), 2400)
    print('wrote', name)
