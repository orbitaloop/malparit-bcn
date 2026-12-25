"""Draw the decal atlas: plates, LED destinations, liveries, invented logos."""
import sys, io
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]; sys.path.insert(0, str(ROOT / 'raw/vehicles/pylib'))
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from fontTools.ttLib import TTFont
from atlas_rects import R, S
import math
FD = ROOT / 'raw/vehicles/fonts'; TT = FD / 'ttf'; TT.mkdir(exist_ok=True)
def F(fam, wt, size, it=False):
    k = f"{fam}-latin-{wt}-{'italic' if it else 'normal'}"; t = TT / (k + '.ttf')
    if not t.exists(): f = TTFont(FD / f'fontsource-{fam}-5.3.1/package/files/{k}.woff2'); f.flavor = None; f.save(t)
    return ImageFont.truetype(str(t), size)
B, C = 'barlow', 'barlow-condensed'
im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); SS = 2
def tile(name, bg=(0, 0, 0, 0)):
    x, y, w, h = R[name]; t = Image.new('RGBA', (w * SS, h * SS), bg); return t, ImageDraw.Draw(t), w * SS, h * SS
def put(name, t):
    x, y, w, h = R[name]; q = t.resize((w, h), Image.LANCZOS); im.paste(q, (x, y))
def bleed(t, c): bgc = Image.new('RGBA', t.size, (*c, 0)); a = t.split()[3]; r = Image.composite(t, bgc, a.point(lambda v: 255 if v > 0 else 0)); return r
def ctext(d, xy, s, f, fill, anchor='mm', track=0):
    if not track: d.text(xy, s, font=f, fill=fill, anchor=anchor); return
    w = sum(d.textlength(c, font=f) + track for c in s) - track; x = xy[0] - (w / 2 if anchor[0] == 'm' else 0)
    for c in s: d.text((x, xy[1]), c, font=f, fill=fill, anchor='l' + anchor[1]); x += d.textlength(c, font=f) + track
W, K, RD, YE, NV, OR = (240, 240, 236, 255), (24, 25, 27, 255), (184, 20, 30, 255), (244, 184, 8, 255), (14, 28, 74, 255), (236, 96, 18, 255)
# plates: glyph mask in alpha, black
t, d, w, h = tile('glyphs')
for i, c in enumerate('0123456789BCDFGHJKLMNPRSTVWXYZ'):
    f = F(B, 600, 124 * SS); cw = int(d.textlength(c, font=f)) + 8; g = Image.new('RGBA', (cw, h), (20, 20, 22, 0)); ImageDraw.Draw(g).text((cw / 2, 57 * SS), c, font=f, fill=(20, 20, 22, 255), anchor='mm'); mx = 58 * SS
    g = g.resize((mx, h), Image.LANCZOS) if cw > mx else g; t.paste(g, (int((i * 64 + 32) * SS - g.width / 2), 0))
put('glyphs', t)
t, d, w, h = tile('eu', (16, 60, 160, 255)); [d.ellipse([w / 2 + math.cos(a) * 40 - 5, h * .33 + math.sin(a) * 40 - 5, w / 2 + math.cos(a) * 40 + 5, h * .33 + math.sin(a) * 40 + 5], fill=YE) for a in [i * math.pi / 6 for i in range(12)]]; ctext(d, (w / 2, h * .80), 'E', F(B, 700, 76), W); put('eu', t)
# led rows
rows = [("V15", "VALL D'HEBRON"), ("V15", "BARCELONETA"), ("H12", "GORNAL"), ("H12", "BESÒS VERNEDA"), ("D20", "PG. MARÍTIM"), ("D20", "ERNEST LLUCH"), ("V13", "DRASSANES"), ("H16", "FÒRUM CAMPUS BESÒS"), ("V17", "PORT VELL"), ("H10", "BADAL"), ("H8", "CAMP NOU"), ("D50", "PARAL·LEL"), ("V19", "PL. ALFONS COMÍN"), ("47", "PL. CATALUNYA"), ("T4", "CIUTADELLA VILA OLÍMPICA"), ("T4", "ESTACIÓ DE SANT ADRIÀ")]
t, d, w, h = tile('led', (0, 0, 0, 255))
for i, (a, b) in enumerate(rows):
    y = (i * 40 + 20) * SS; d.text((8, y + 2), a, font=F(C, 700, 40 * SS), fill=(255, 255, 255, 255), anchor='lm'); sz = 32 * SS
    x0 = 92 * SS if a != "47" else 70 * SS
    while d.textlength(b, font=F(C, 600, sz)) > w - x0 - 8: sz -= 2
    d.text((x0 + (w - x0) / 2, y + 2), b, font=F(C, 600, sz), fill=(255, 255, 255, 255), anchor='mm')
put('led', t)
def wheelicon(d, x, y, r, c, lw):
    d.ellipse([x - r, y - r, x + r, y + r], outline=c, width=lw); [d.line([x, y, x + math.cos(a) * r, y + math.sin(a) * r], fill=c, width=max(lw // 3, 2)) for a in [i * math.pi / 4 for i in range(8)]]; d.ellipse([x - r * .16, y - r * .16, x + r * .16, y + r * .16], fill=c)
# BICI: two wheels as the dots over the i letters
t, d, w, h = tile('bici'); f = F(B, 900, 240, True); ctext(d, (w * .5, h * .60), 'BiCi'.replace('i', 'ı'), f, RD, track=6); 
tw = sum(d.textlength(c, font=f) + 6 for c in 'BıCı') - 6; x = w * .5 - tw / 2
for c in 'BıCı':
    cw = d.textlength(c, font=f)
    if c == 'ı': wheelicon(d, x + cw * .62, h * .205, 38, RD, 9)
    x += cw + 6
put('bici', bleed(t, RD[:3]))
t, d, w, h = tile('bicicirc'); d.ellipse([8, 8, w - 8, h - 8], fill=W); wheelicon(d, w * .5, h * .5, w * .40, RD, 26); put('bicicirc', bleed(t, W[:3]))
for n, col in (('flipa', OR), ('flipav', W)):
    t, d, w, h = tile(n); ctext(d, (w * .43, h * .5), 'FLIPA', F(B, 900, 170, True), col, track=4); d.text((w * .80, h * .40), '500', font=F(C, 700, 74), fill=W if n == 'flipa' else OR, anchor='lm'); d.text((w * .80, h * .72), 'WATTS', font=F(C, 600, 40), fill=W if n == 'flipa' else OR, anchor='lm'); put(n, bleed(t, col[:3]))
t, d, w, h = tile('fixie'); ctext(d, (w / 2, h * .52), 'TIBIDABO', F(B, 800, 128), (236, 226, 200, 255), track=34); put('fixie', bleed(t, (236, 226, 200)))
t, d, w, h = tile('ebike'); ctext(d, (w / 2, h * .52), 'TRAMUNTANA', F(B, 900, 124, True), W, track=8); put('ebike', bleed(t, W[:3]))
t, d, w, h = tile('cargo'); ctext(d, (w / 2, h * .52), 'LA MULA', F(B, 900, 150), (246, 236, 214, 255), track=18); put('cargo', bleed(t, (246, 236, 214)))
# taxi
t, d, w, h = tile('taxi'); d.ellipse([10, 10, w - 10, h - 10], fill=K); d.ellipse([26, 26, w - 26, h - 26], outline=YE, width=8); ctext(d, (w / 2, h * .33), 'TAXI', F(B, 900, 120), YE, track=4); d.line([90, h * .47, w - 90, h * .47], fill=YE, width=6); ctext(d, (w / 2, h * .62), '4827', F(B, 700, 116), W); ctext(d, (w / 2, h * .80), 'BARCELONA', F(C, 600, 50), W, track=3); put('taxi', bleed(t, K[:3]))
t, d, w, h = tile('taxiroof', (236, 238, 232, 255)); ctext(d, (w * .36, h * .54), 'TAXI', F(B, 900, 190), K, track=10); d.rounded_rectangle([w * .66, h * .12, w * .97, h * .88], 20, fill=(20, 24, 22, 255)); ctext(d, (w * .815, h * .52), '1', F(B, 800, 150), YE); put('taxiroof', t)
t, d, w, h = tile('taxinum'); ctext(d, (w / 2, h / 2), '4827', F(B, 700, 110), W, track=8); put('taxinum', bleed(t, W[:3]))
# police
t, d, w, h = tile('guardia'); ctext(d, (w / 2, h * .54), 'GUÀRDIA URBANA', F(B, 800, 196), NV, track=14); put('guardia', bleed(t, NV[:3]))
t, d, w, h = tile('gub092'); ctext(d, (w / 2, h / 2), '092', F(B, 800, 180), NV, track=8); put('gub092', bleed(t, NV[:3]))
t, d, w, h = tile('gubshield'); q = [(w * .5, 6), (w * .92, h * .5), (w * .5, h - 6), (w * .08, h * .5)]; d.polygon(q, fill=NV); q2 = [(w * .5, 24), (w * .83, h * .5), (w * .5, h - 24), (w * .17, h * .5)]; d.polygon(q2, fill=W); d.rectangle([w * .5 - 8, h * .2, w * .5 + 8, h * .8], fill=RD); d.rectangle([w * .26, h * .5 - 8, w * .74, h * .5 + 8], fill=RD); put('gubshield', bleed(t, NV[:3]))
# bus operator (a pun: "també" = also)
t, d, w, h = tile('busop'); d.ellipse([20, 28, 220, 228], fill=W); ctext(d, (120, 126), 'é', F(B, 900, 190), RD); d.text((250, h * .53), 'TMBé', font=F(B, 900, 200), fill=W, anchor='lm'); put('busop', bleed(t, W[:3]))
t, d, w, h = tile('busclean'); d.text((20, h * .32), '100% elèctric', font=F(B, 800, 116), fill=W, anchor='lm'); d.text((20, h * .76), '0% paciència', font=F(B, 500, 96), fill=W, anchor='lm'); put('busclean', bleed(t, W[:3]))
t, d, w, h = tile('buseye'); ctext(d, (w / 2, h * .52), 'Arribem quan arribem', F(C, 600, 92), W, track=3); put('buseye', bleed(t, W[:3]))
t, d, w, h = tile('busad', (18, 20, 26, 255)); ctext(d, (w * .37, h * .5), 'MALPARIT!', F(B, 900, 150, True), YE); d.text((w * .75, h * .36), 'el musical', font=F(B, 600, 56), fill=W, anchor='lm'); d.text((w * .75, h * .66), 'Paral·lel', font=F(B, 500, 48), fill=(236, 96, 18, 255), anchor='lm'); put('busad', t)
# vans
t, d, w, h = tile('van1'); BL = (18, 74, 134, 255); d.ellipse([60, 150, 380, 470], fill=BL); d.polygon([(220, 180), (120, 340), (320, 340)], fill=W); d.ellipse([116, 260, 324, 440], fill=W); d.text((440, 210), 'FONTANERIA', font=F(B, 600, 150), fill=BL, anchor='lm'); d.text((440, 390), 'PUIG', font=F(B, 900, 260), fill=BL, anchor='lm'); d.text((1010, 370), 'des de 1978', font=F(B, 500, 90), fill=BL, anchor='lm'); d.rectangle([60, 570, w - 60, 580], fill=RD); d.text((60, 665), 'Desembussos 24 h · truqui fort', font=F(C, 600, 118), fill=RD, anchor='lm'); put('van1', bleed(t, BL[:3]))
t, d, w, h = tile('van2'); GR = (32, 78, 48, 255); d.text((w / 2, 130), 'EMBOTITS', font=F(B, 600, 130), fill=GR, anchor='mm'); ctext(d, (w / 2, 350), 'CAN FANGA', F(B, 900, 300), GR, track=8); d.rounded_rectangle([300, 540, w - 300, 690], 74, fill=RD); d.text((w / 2, 615), 'fuet · llonganissa · secallona', font=F(B, 600, 92), fill=W, anchor='mm'); put('van2', bleed(t, GR[:3]))
t, d, w, h = tile('truck1'); d.text((90, 210), 'MUDANCES', font=F(B, 500, 190), fill=K, anchor='lm'); d.text((80, 470), 'EL PIANO', font=F(B, 900, 380), fill=OR, anchor='lm'); d.text((92, 760), 'Quart primera, sense ascensor?', font=F(B, 600, 116), fill=K, anchor='lm'); d.text((92, 890), 'Cap problema. Gairebé.', font=F(B, 600, 116), fill=K, anchor='lm'); put('truck1', bleed(t, K[:3]))
t, d, w, h = tile('truck2'); PU = (74, 28, 104, 255); d.polygon([(90, 150), (420, 90), (520, 180), (520, 480), (200, 540), (90, 440)], fill=(196, 146, 88, 255)); d.line([(90, 150), (200, 250), (520, 180)], fill=(120, 80, 40, 255), width=12); d.line([(200, 250), (200, 540)], fill=(120, 80, 40, 255), width=12); d.text((600, 320), "PAQUET'S", font=F(B, 900, 330, True), fill=PU, anchor='lm'); d.text((92, 740), 'Tard, malament, però arriba.', font=F(B, 600, 150), fill=PU, anchor='lm'); put('truck2', bleed(t, PU[:3]))
t, d, w, h = tile('neteja'); ctext(d, (w * .5, h * .36), 'BARCELONA NETA', F(B, 900, 190), W, track=10); ctext(d, (w * .5, h * .80), 'tu embrutes, nosaltres netegem', F(B, 500, 88), W, track=2); put('neteja', bleed(t, W[:3]))
t, d, w, h = tile('butano'); ctext(d, (w / 2, h * .42), 'BUTANO!', F(B, 900, 380, True), W, track=16); d.text((w / 2, h * .85), 'el crit de les nou del matí', font=F(B, 600, 100), fill=W, anchor='mm'); put('butano', bleed(t, W[:3]))
t, d, w, h = tile('moped'); ctext(d, (w / 2, h * .42), 'VOLTA', F(B, 900, 230, True), W, track=8); d.text((w / 2, h * .83), 'moto compartida', font=F(B, 600, 70), fill=W, anchor='mm'); put('moped', bleed(t, W[:3]))
t, d, w, h = tile('pizza'); d.ellipse([40, 90, 380, 430], fill=(232, 176, 60, 255)); d.ellipse([72, 122, 348, 398], fill=(196, 52, 30, 255)); [d.ellipse([x - 26, y - 26, x + 26, y + 26], fill=(240, 226, 196, 255)) for x, y in ((150, 210), (250, 190), (290, 290), (190, 320), (220, 255))]; d.text((420, 180), 'PIZZA', font=F(B, 900, 170), fill=W, anchor='lm'); d.text((420, 330), 'PAQUITA', font=F(B, 800, 132), fill=YE, anchor='lm'); put('pizza', bleed(t, W[:3]))
# eight invented car badges, chrome on transparent
t, d, w, h = tile('badges'); G = (222, 226, 230, 255); u = 256
for i in range(8):
    cx, cy = u * i + u / 2, h / 2; q = lambda *p: [(cx + a, cy + b) for a, b in p]
    if i == 0: d.ellipse([cx - 100, cy - 100, cx + 100, cy + 100], outline=G, width=16); d.polygon(q((-56, 40), (0, -66), (56, 40), (22, 40), (0, -4), (-22, 40)), fill=G)
    if i == 1: d.polygon(q((-110, 0), (0, -72), (110, 0), (0, 72)), outline=G, width=16); d.polygon(q((-50, 0), (0, -32), (50, 0), (0, 32)), fill=G)
    if i == 2: [d.rounded_rectangle([cx - 100 + k * 68, cy - 80 + abs(k - 1) * 30, cx - 56 + k * 68, cy + 80], 12, fill=G) for k in range(3)]
    if i == 3: d.ellipse([cx - 110, cy - 70, cx + 110, cy + 70], outline=G, width=14); ctext(d, (cx, cy), 'BM', F(B, 800, 100), G)
    if i == 4: d.rounded_rectangle([cx - 90, cy - 90, cx + 90, cy + 90], 34, outline=G, width=16); d.arc([cx - 50, cy - 50, cx + 50, cy + 50], 40, 320, fill=G, width=22)
    if i == 5: d.polygon(q((-90, -80), (-40, -80), (0, 10), (40, -80), (90, -80), (24, 90), (-24, 90)), fill=G)
    if i == 6: d.ellipse([cx - 100, cy - 100, cx + 100, cy + 100], fill=G); d.ellipse([cx - 78, cy - 78, cx + 78, cy + 78], fill=(30, 40, 70, 255)); d.polygon(q((0, -70), (18, 0), (0, 70), (-18, 0)), fill=G); d.polygon(q((-70, 0), (0, 18), (70, 0), (0, -18)), fill=G)
    if i == 7: ctext(d, (cx, cy), 'XATO', F(B, 900, 96, True), G)
put('badges', bleed(t, G[:3]))
t, d, w, h = tile('crate', (0, 0, 0, 0)); ctext(d, (w / 2, h * .3), 'FRÀGIL', F(B, 900, 170), (120, 20, 16, 255), track=8); d.text((w / 2, h * .62), 'aquest costat amunt', font=F(B, 600, 84), fill=(60, 40, 26, 255), anchor='mm'); d.text((w / 2, h * .84), '(o no)', font=F(B, 500, 66), fill=(60, 40, 26, 255), anchor='mm'); put('crate', bleed(t, (90, 40, 26)))
out = ROOT / 'public/assets/vehicles/atlas.webp'; out.parent.mkdir(parents=True, exist_ok=True); im.save(out, 'WEBP', quality=88, alpha_quality=90, method=5, exact=True); print(out.stat().st_size // 1024, 'KB')
pv = Image.new('RGBA', im.size, (110, 110, 110, 255)); pv.alpha_composite(im); pv.convert('RGB').save(ROOT / 'shots/vehicles_atlas.png')
