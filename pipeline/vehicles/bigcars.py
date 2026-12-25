"""Van, trucks, garbage truck and city bus, on top of shell.py."""
from carbody import *
def shell0(t, sil, lines, K, bow, crown, sf, sr, z0, z1, H, center, ybot, holes=(), flare=.0, t1=.45):
    """shell between z0 and z1 with round wheel openings (z, y, r)"""
    def extra(Z, Y): return sum((flare * np.exp(-((np.hypot(Z - z, Y - y) - r) / .06) ** 2) * (Y > y - .1) for z, y, r in holes), np.zeros_like(Z))
    s = Shell(sil, lines, K, spl(bow), spl(crown), sf, sr, z0, z1, H, center=center, extra=extra if flare else None, ybot=ybot, t1=t1)
    for z, y, r in holes: a = np.radians(np.linspace(-8, 188, 40)); s.cut('S', Polygon([(z + np.cos(x) * r, y + np.sin(x) * r) for x in a] + [(z - r * .98, ybot - .25), (z + r * .98, ybot - .25)]), hole=True, gap=0)
    return s
def widths(z0, z1, taper, ys): tp = spl(taper); zs = np.linspace(z0 - .02, z1 + .02, 17); return [[(z, y, w * tp(z)) for z in zs] for y, w in ys]
def bigwheels(t, ri, mat='steel', dual=True):
    R, tw = t['wheelR'], t['tyreW'] * 2; tr = t['tr']; o = [both(frontdish(R, tw, ri, 1, mat).mv(tr - .02, R, t['zf']))]
    if dual: a = M.cat(tyre2(R, tw, ri, 3).mv(tr - .02, R, 0), tyre2(R, tw, ri, 3).mv(tr - .02 - tw * 1.06, R, 0), dishwheel(R, tw, ri, 3, mat).mv(tr - .02, R, 0))
    else: a = frontdish(R, tw, ri, 3, mat).mv(tr - .02, R, 0)
    return M.cat(*o, both(a.mv(0, 0, t['zr']), {}))
def sidedecal(x, rect, z0, z1, y0, y1, mat):
    """flat lettering on both sides, x = half width"""
    c = [(x, y0, z0), (x, y0, z1), (x, y1, z1), (x, y1, z0)]; return both(decal_uv(M(c, (1, 0, 0), [[0, 1, 2], [0, 2, 3]], None, mat).fix(), rect, (2, z1, z0), (1, y0, y1)), {})
def bigmirror(p, w=.20, h=.34, mat='black'):
    p = A(p, float); c = p + V(.17, -.12, .06); return M.cat(tube(fillet([p, p + V(.15, .04, .05), c + V(0, .10, 0)], .04, 3), .012, 6, 'black'), rbox(w, h, .075, .03, 2, mat).mv(*c), rbox(w * .84, h * .62, .004, .001, 1, 'mirror').mv(*(c + V(0, .045, -.039))), rbox(w * .84, h * .20, .004, .001, 1, 'mirror').mv(*(c + V(0, -.12, -.039))), rbox(.05, .02, .012, .004, 1, 'lensamber', light=L['blinkL']).mv(*(c + V(w * .3, 0, .038))))
def taillamp(x, y, z, w=.13, h=.42, box='black'):
    """upright lamp of trucks and vans, left side; faces -z"""
    k = h / 4; o = [rbox(w + .02, h + .02, .05, .012, 1, box).mv(x, y, z + .02)]
    for i, (m, l) in enumerate((('lensamber', 'blinkL'), ('lensred', 'tailbrake'), ('lensred', 'tail'), ('lens', 'reverse'))): o.append(rbox(w - .006, k - .008, .03, .008, 1, m, light=L[l]).mv(x, y + h / 2 - k * (i + .5), z - .008))
    return M.cat(o)
# ---------------------------------------------------------------- white delivery van
def van(t):
    L2 = t['length'] / 2; R = t['wheelR']; zf, zr = t['zf'], t['zr']
    sil = [(-2.68, .30, .06, 0), (-2.765, .40, .05, 0), (-2.775, .60, .03, 0), (-2.735, .665, .03, 0), (-2.70, 2.34, .10, .004), (-2.58, 2.485, .12, .010), (1.02, 2.52, .7, .010), (1.34, 2.44, .30, .018), (2.10, 1.40, .22, .030), (2.58, 1.14, .22, .012), (2.725, .99, .12, .004), (2.775, .66, .10, .004), (2.765, .42, .08, .002), (2.66, .24, .06, 0)]
    lines = widths(-L2, L2, [(-2.8, .985), (-2.5, 1), (1.2, 1), (1.9, .975), (2.35, .915), (2.8, .80)], [(.18, .94), (.32, .975), (.52, .995), (.90, 1.008), (1.28, 1.008), (1.42, .998), (2.02, .945), (2.34, .895), (2.60, .80)])
    s = shell0(t, sil, lines, lambda Z, Y: .06 + .05 * sstep(2.1, 2.4, Y) + .10 * sstep(2.0, 2.65, Z), [(-2.8, -.02), (0, .02), (1.2, .16), (2.8, .18)], [(-2.8, .03), (1, .035), (2.1, .06), (2.8, .02)], (2.685, 1.04), (-2.66, 2.43), -L2, L2, 2.54, (0, 1.05), .22, [(zf, R, R + .06), (zr, R, R + .06)], .012, t1=.32); s.inner_from = 1.34; o = []
    # cab glass
    dl = rounded([(1.965, 1.455), (1.90, 1.60), (1.42, 2.13), (1.34, 2.17), (.70, 2.17), (.70, 1.44)], .04); s.cut('S', dl, 'gloss', gap=.004, off=.003); s.cut('S', max(polys(dl.buffer(-.022).difference(sbox(1.60, 1, 1.645, 3))), key=lambda g: g.area), 'glass', gap=0, off=.006, lipmat='black')
    s.cut('T', Polygon([(0, 2.16), (.80, 2.05), (.82, 1.95), (.75, 1.36), (.70, 1.30), (0, 1.38)]), 'frit', gap=.004, off=.002); s.cut('T', Polygon([(0, 2.12), (.77, 2.01), (.70, 1.39), (.66, 1.355), (0, 1.425)]), 'glass', gap=0, off=.002, lip=0); s.cut('T', Polygon([(0, 2.24), (.84, 2.11), (.80, 2.05), (0, 2.16)]), 'black', gap=.003, off=.006, only=('paint', 'frit'))
    # doors, sliding door with its rail, rear doors
    for q, r in (([(2.02, 1.46), (1.86, 1.08), (1.70, .72)], [.2]), ([(1.42, .34), (.60, .34), (.60, 2.26), (1.30, 2.26), (1.46, 2.17)], [.06, .05, .2]), ([(.55, .34), (.55, 2.30), (-.80, 2.30), (-.80, .34), (.55, .345)], [.05, .05, .05])): s.line('S', fl(q, r))
    s.cut('S', sbox(-2.45, 1.235, -.82, 1.275), 'black', gap=0, off=.012, lip=.014); s.cut('S', sbox(-1.18, .60, 1.33, .74), 'plastic', gap=.003, off=-.010, lip=.012); s.cut('S', sbox(-2.60, .60, -2.12, .74), 'plastic', gap=.003, off=-.010, lip=.012); s.line('S', [(-2.62, .30), (-2.62, 2.40)], .005); s.line('S', [(.55, 2.345), (-2.62, 2.345)], .004)
    s.cut('S', sbox(-2.42, 1.32, -.10, 2.19), 'decalpaint', gap=0, off=0, lip=0, only=('paint',), uv=('van1', -.10, -2.42, 1.32, 2.19))
    for d in ('F', 'S'): s.cut(d, sbox(-.01 if d == 'F' else 2.25, .1, 3, .60), 'plastic', gap=.004, off=-.003, only=('paint',))
    for d in ('R', 'S'): s.cut(d, sbox(-3, .1, 1.2 if d == 'R' else -2.30, .56), 'plastic', gap=.004, off=-.004, only=('paint',))
    s.line('T', [(.60, 2.16), (.70, 2.32), (.66, 2.60)], .005); s.line('F', [(0, .955), (.40, .95), (.60, .945)], .005)
    s.line('R', [(0, .56), (0, 2.42)], .010); s.line('R', fl([(.90, .56), (.90, 2.34), (0, 2.34)], [.08]), .005)
    # lamps
    hl = rounded([(.50, .80), (.68, .77), (1.0, .82), (1.0, 1.06), (.74, 1.00), (.52, .93)], .02); s.cut('F', hl, 'clearlens', gap=.004, off=.002, lip=.004, lipmat='gloss'); o.append(both(lampbox(s, 'F', hl, .06))); w = s.wrap('F', hl, [(2.32, 1.10), (2.36, 1.02), (2.52, .86)])
    if not w.is_empty: s.cut('S', w, 'clearlens', gap=.004, off=.002, lip=.004, lipmat='gloss'); o.append(both(lampbox(s, 'S', w, .05)))
    p, n = onsurf(s, 'F', (.62, .865), -.026); o.append(both(projector(p, norm(n * [.4, .6, 1]), .046))); p, n = onsurf(s, 'F', (.735, .935), -.026); o.append(both(sphere((.032, .020, .02), 'lensamber', 8, 5, light=L['blinkL']).mv(p)))
    q = s.lift('F', resample(A([(.535, .815), (.66, .79), (.76, .80)]), .05)); o.append(both(tube(q - s.G(q) * .012, .007, 5, 'led', 'round', light=L['drl'])))
    s.cut('F', rounded([(-.4, .70), (.42, .70), (.47, .76), (.44, .885), (-.4, .895)], .02), 'grille', gap=.004, off=.018, lip=.024, lipmat='black'); s.cut('F', rounded([(-.4, .32), (.62, .33), (.66, .44), (-.4, .47)], .02), 'grille', gap=.004, off=.02, lip=.024, lipmat='black')
    o.append(both(s.mesh()))
    p, n = onsurf(s, 'F', (0, .53), .003); o.append(plate(p, n * [1, .3, 1])); p, n = onsurf(s, 'R', (-.42, .80), .004); o.append(plate(p, n)); p, n = onsurf(s, 'F', (0, .795), -.006); o.append(lathe_out([(0, .010), (.050, .010), (.058, .004), (.058, 0), (0, 0)], 20, 'alu').mat3(align((1, 0, 0), n)).mv(p))
    for y in (1.02, 1.45): p, n = onsurf(s, 'R', (.955, y)); 
    zb = -2.728; o.append(both(M.cat(taillamp(.935, 1.20, zb + .005, .10, .52), *[cyl((.915, y - .06, zb - .01), (.915, y + .06, zb - .01), .014, 8, 'paint') for y in (.78, 1.62, 2.18)]))); o.append(rbox(.04, .22, .03, .01, 1, 'black').mv(.075, 1.12, zb - .02)); p, n = onsurf(s, 'T', (0, -2.52)); o.append(rbox(.30, .025, .05, .008, 1, 'lensred', light=L['brake']).mv(0, 2.44, -2.67))
    o.append(both(M.cat(handle(s, .72, 1.22, .22, 'black'), handle(s, .42, 1.10, .22, 'black'), bigmirror(onsurf(s, 'S', (1.86, 1.52), -.01)[0] + V(-.02, .10, 0), .21, .33)))); o += [wiper((-.10, 2.17), (.62, 2.02), s), wiper((-.74, 2.09), (-.04, 2.10), s)]
    # cab
    d = t['driver']; o += [seat(x, .78, 1.02, .5, .66, 10) for x in (.48, -.18, -.62)]; o += [sdf_mesh(U(sdbox((0, 1.27, 1.86), (.84, .13, .24), .07), sdbox((.45, 1.40, 1.72), (.18, .05, .10), .03), k=.05), (-.95, 1.05, 1.5), (.95, 1.55, 2.2), .08, 'interior'), steering(V(.45, 1.34, 1.56), 48, .20), rbox(1.84, 1.9, .04, .01, 1, 'interior').mv(0, 1.42, .50), rbox(1.8, .05, 1.8, .01, 1, 'interior').mv(0, .70, 1.2), driver(V(.45, .98, 1.0))]
    o += [both(archliner(z, R, R + .06, .93, .52)) for z in (zf, zr)]; o += [under(t, .82, .30, -2.60, 2.55), wheels(t, .235, 'steel', 'steel')]; return M.cat(o)
# ---------------------------------------------------------------- cab-over trucks
def cab(t, z0, z1, y0, y1, w, face='paint', yb=None, bumper='plasticgrey'):
    W = w / 2; H = y1 - y0; R = t['wheelR']; zf = t['zf']; yb = yb or y0 + .50 * H; r = R + .07
    sil = [(z0 + .02, y0 + .02, .05, 0), (z0, y1 - .14, .12, .004), (z0 + .14, y1 - .01, .14, .010), (z1 - .74, y1, .30, .010), (z1 - .60, y1 - .06, .14, .020), (z1 - .17, yb, .14, .010), (z1 - .04, yb - .24, .12, .005), (z1, y0 + .34, .10, .003), (z1 - .03, y0 + .02, .07, 0)]
    lines = widths(z0, z1, [(z0, 1), (z1 - .65, 1), (z1 - .25, .975), (z1, .905)], [(y0, .95 * W), (y0 + .18, .985 * W), (yb - .35, W), (yb - .08, W), (yb + .02, .99 * W), (y1 - .25, .925 * W), (y1, .86 * W)])
    s = shell0(t, sil, lines, lambda Z, Y: .06 + .04 * sstep(y1 - .5, y1 - .1, Y) + .07 * sstep(z1 - .5, z1 - .1, Z), [(z0, 0), (z1 - .8, .06), (z1, .11)], [(z0, .02), (z1, .04)], (z1 - .625, y1 - .035), (z0 + .05, y1 - .06), z0, z1, y1 + .02, ((z0 + z1) / 2, (y0 + y1) / 2 + .1), y0 + .02, [(zf, R, r)], .008); s.inner_from = yb - .05; o = []
    # windscreen, side window, door
    ws = rounded([(-.3, yb + .07), (.875 * W, yb + .075), (.885 * W, yb + .11), (.795 * W, y1 - .17), (.76 * W, y1 - .135), (-.3, y1 - .115)], .03); s.cut('F', ws, 'frit', gap=.004, off=.002); s.cut('F', ws.buffer(-.035), 'glass', gap=0, off=.002, lip=0); s.cut('F', sbox(-.05, yb - .005, .87 * W, yb + .07), 'black', gap=.003, off=.004, only=('paint',))
    dw = rounded([(z1 - .29, yb + .05), (z1 - .60, y1 - .24), (z0 + .28, y1 - .24), (z0 + .28, yb + .05)], .05); s.cut('S', dw, 'gloss', gap=.004, off=.003); s.cut('S', dw.buffer(-.022), 'glass', gap=0, off=.006, lipmat='black')
    s.line('S', fl([(z1 - .20, yb + .02), (z1 - .20, yb - .35), (min(z1 - .30, zf + r * .72), R + r * .72 + .02)], [.10])); s.line('S', fl([(z1 - .20, yb), (z1 - .58, y1 - .16), (z0 + .20, y1 - .16), (z0 + .20, y0 + .12), (zf - r * .9, y0 + .12)], [.06, .08, .08]))
    # face: dark grille panel, bumper, lamps
    if face == 'paint': s.cut('F', rounded([(-.3, yb - .30), (.66 * W, yb - .29), (.72 * W, yb - .10), (-.3, yb - .085)], .03), 'gloss', gap=.004, off=.003); [s.cut('F', rounded(q, .012), 'grille', gap=0, off=.018, lip=.018, only=('gloss',)) for q in (R4(-.3, yb - .275, .60 * W, yb - .205), R4(-.3, yb - .185, .63 * W, yb - .115))]
    by = y0 + .36
    for d in ('F', 'S'): s.cut(d, sbox(-.05 if d == 'F' else zf + .2, 0, 9, by), bumper, gap=.005, off=-.012, lip=.02, only=('paint',))
    hl = rounded([(.54 * W, y0 + .19), (.90 * W, y0 + .20), (1.2 * W, y0 + .20), (1.2 * W, y0 + .42), (.60 * W, y0 + .40)], .02); s.cut('F', hl, 'clearlens', gap=.004, off=.0, lip=.006, lipmat='gloss'); o.append(both(lampbox(s, 'F', hl, .06))); ww = s.wrap('F', hl, [(z1 - .30, y0 + .40), (z1 - .32, y0 + .33), (z1 - .28, y0 + .22)])
    if not ww.is_empty: s.cut('S', ww, 'clearlens', gap=.004, off=.0, lip=.006, lipmat='gloss'); o.append(both(lampbox(s, 'S', ww, .05)))
    for x, q in ((.67, .052), (.82, .044)): p, n = onsurf(s, 'F', (x * W, y0 + .30), -.026); o.append(both(projector(p, norm(n * [.4, .5, 1]), q)))
    p = s.lift('F', resample(A([(.60 * W, y0 + .222), (.88 * W, y0 + .226)]), .06)); o.append(both(tube(p - s.G(p) * .012, .007, 5, 'led', 'round', light=L['drl']))); p, n = onsurf(s, 'S', (z1 - .235, y0 + .32), -.022); o.append(both(sphere((.02, .034, .034), 'lensamber', 8, 5, light=L['blinkL']).mv(p)))
    s.cut('F', rounded(R4(-.3, y0 + .05, .46 * W, y0 + .125), .012), 'grille', gap=0, off=.012, lip=.014, only=(bumper,)); o.append(both(s.mesh()))
    p, n = onsurf(s, 'F', (0, y0 + .22), .004); o.append(plate(p, n)); p, n = onsurf(s, 'F', (0, yb - .195), 0); o.append(lathe_out([(0, .012), (.055, .012), (.064, .005), (.064, 0), (0, 0)], 20, 'alu').mat3(align((1, 0, 0), n)).mv(p))
    o.append(both(M.cat(bigmirror(onsurf(s, 'S', (z1 - .42, yb + .34), 0)[0] + V(-.03, .24, .02), .21, .40), handle(s, z0 + .34, yb - .12, .20, 'black'), *[rbox(.24, .03, .34, .008, 1, 'steel').mv(W - .14, y, z0 + .10) for y in (y0 - .02,)]))); o += [wiper((x - .28, yb + .085), (x + .22, yb + .19), s, 'F') for x in (-.30 * W, .42 * W)]
    # inside
    d = t['driver']; fl_ = d[1] - .92; o += [seat(d[0], fl_ + .28, d[2] - .02, .5, .66, 8), seat(-d[0] * .8, fl_ + .28, d[2] - .02, .8, .62, 8, head=False), rbox(w * .84, .22, .42, .07, 2, 'interior').mv(0, yb - .02, z1 - .42), steering(V(d[0], yb + .10, z1 - .66), 38, .21), rbox(w * .88, .05, z1 - z0 - .2, .01, 1, 'interior').mv(0, max(fl_, y0 + .3), (z0 + z1) / 2 - .05), rbox(w * .84, y1 - yb, .03, .01, 1, 'interior').mv(0, (y1 + yb) / 2 - .06, z0 + .09), driver(V(d[0], fl_ + .44, d[2] - .04))]
    o.append(rbox(w * .80, .30, z1 - z0 - .30, .03, 1, 'under').mv(0, y0 + .16, (z0 + z1) / 2 - .05)); o.append(both(archliner(zf, R, r, W - .06, W - .52))); return M.cat(o), s
def R4(x0, y0, x1, y1): return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
def chassis(t, z0, z1, y=.62, w=.40, axles=True):
    R = t['wheelR']; o = [rbox(.08, .20, z1 - z0, .008, 1, 'under').mv(s * w, y, (z0 + z1) / 2) for s in (1, -1)]; o += [rbox(2 * w, .10, .08, .01, 1, 'under').mv(0, y, z) for z in np.linspace(z0 + .1, z1 - .1, 5)]; o += [cyl((-t['tr'], R, z), (t['tr'], R, z), .07, 8, 'under') for z in (t['zf'], t['zr'])]; o += [sphere((.20, .17, .20), 'castiron', 10, 6).mv(0, R, t['zr']), cyl((0, R + .05, t['zr']), (0, y, t['zf'] - .4), .05, 8, 'under')]; return M.cat(o)
def guards(x, z0, z1, ys, mat='alu'): return both(M.cat(*[rbox(.025, .10, z1 - z0, .008, 1, mat).mv(x, y, (z0 + z1) / 2) for y in ys], *[rbox(.03, max(ys) - min(ys) + .30, .05, .006, 1, 'black').mv(x - .03, max(ys) - .02, z) for z in (z0 + .15, z1 - .15)]), {})
def mudguard(t, x1, x0, a0=20, a1=160, gap=.08, mat='plastic'): R = t['wheelR'] + gap; m = lathe_out([(R - .01, x0), (R, x0), (R, x1), (R - .05, x1), (R - .05, x1 - .012), (R - .01, x1 - .012)], 18, mat, arc=(a0, a1)); return both(m.mv(0, t['wheelR'], t['zr']), {})
def rearbar(w, y, z, mat='black'): return M.cat(rbox(w, .12, .07, .015, 1, mat).mv(0, y, z), both(taillamp(w / 2 - .17, y + .0, z - .03, .30, .105) if False else M.cat(*[rbox(.085, .085, .03, .01, 1, m, light=L[l]).mv(w / 2 - .06 - i * .10, y, z - .042) for i, (m, l) in enumerate((('lensamber', 'blinkL'), ('lensred', 'tailbrake'), ('lensred', 'tail'), ('lens', 'reverse')))])), plate((0, y, z - .040), (0, 0, -1)))
def markers(x, zs, y): return both(M.cat(*[rbox(.012, .035, .09, .005, 1, 'lensamber', light=L['tail']).mv(x, y, z) for z in zs]), {})
def truck(t):
    """box truck of the movers and couriers"""
    c, s = cab(t, 1.56, 3.29, .42, 2.28, 2.02); o = [c]; x = 1.10; z0, z1, y0, y1 = -3.24, 1.44, .92, 3.12; zc, yc = (z0 + z1) / 2, (y0 + y1) / 2
    o.append(rbox(2 * x - .03, y1 - y0 - .03, z1 - z0 - .03, .012, 1, 'paint2').mv(0, yc, zc)); f = .055
    for sx in (1, -1): o += [rbox(f, f, z1 - z0, .012, 1, 'alu').mv(sx * (x - f / 2), y, zc) for y in (y0 + .02, y1 - .02)] + [rbox(f, y1 - y0, f, .012, 1, 'alu').mv(sx * (x - f / 2), yc, z) for z in (z0 + .02, z1 - .02)]
    o += [rbox(2 * x, f, f, .012, 1, 'alu').mv(0, y, z) for y in (y0 + .02, y1 - .02) for z in (z0 + .02, z1 - .02)]
    o.append(sidedecal(x - .0135, 'truck1', -2.85, 1.05, 1.10, 3.05, 'decalpaint2')); n = 16; h = (y1 - y0 - .36) / n
    # roller shutter
    o += [rbox(1.98, h - .014, .022, .006, 1, 'paint2').mv(0, y0 + .12 + h * (i + .5), z0 + .004) for i in range(n)]; o.append(rbox(2.02, .20, .05, .012, 1, 'alu').mv(0, y1 - .14, z0 - .005)); o += [rbox(.05, .26, .04, .01, 1, 'black').mv(0, y0 + .20, z0 - .015), rbox(.30, .035, .035, .01, 1, 'steel').mv(0, y0 + .36, z0 - .018)]
    o += [chassis(t, -3.1, 2.6), rearbar(2.10, .66, -3.20), guards(1.04, -.62, 1.38, (.50, .72)), mudguard(t, 1.08, .62), markers(x + .002, (-2.9, -1.2, .4, 1.3), .965), bigwheels(t, .235, 'steel'), both(rbox(.30, .42, .80, .06, 2, 'alu').mv(.80, .62, .10)) if False else rbox(.42, .40, .80, .06, 2, 'alu').mv(.74, .64, .55), rbox(.40, .34, .55, .03, 1, 'black').mv(-.74, .64, .65)]
    o.append(both(rbox(.05, .03, .02, .006, 1, 'lensred', light=L['tail']).mv(x - .12, y1 - .05, z0 - .02), {})); return M.cat(o)
def gasbottle(seg=9):
    """butane bottle: body, shoulder, collar"""
    return lathe_out([(0, .56), (.075, .56), (.075, .475), (.060, .455), (.135, .40), (.150, .34), (.150, .055), (.130, .02), (0, .02)], seg, 'orange', crease=32).rot('z', 90)
def butane(t):
    """orange truck with the gas bottles, the sound of nine in the morning"""
    c, s = cab(t, 1.68, 3.44, .42, 2.28, 2.02); o = [c]; x = 1.08; z0, z1 = -3.38, 1.50; yf = 1.00
    o += [rbox(2 * x, .12, z1 - z0, .015, 1, 'paint').mv(0, yf - .06, (z0 + z1) / 2), chassis(t, -3.2, 2.7), rearbar(2.08, .70, -3.36), guards(1.02, -.55, 1.40, (.48, .70)), mudguard(t, 1.06, .60), bigwheels(t, .235, 'steel'), markers(x + .003, (-3.0, -1.2, .5, 1.4), yf - .06)]
    b = gasbottle(); n = 14; dz = (z1 - z0 - .16) / n; lv = .60
    for k in range(3):
        y = yf + .01 + k * lv
        for i in range(n):
            if k == 2 and i in (0, 1, 2, 9): continue
            z = z0 + .08 + dz * (i + .5); o += [b.mv(sx * (x - .20), y, z) for sx in (1, -1)]
        o += [b.mv(q, y, z0 + .24) for q in (-.54, -.18, .18, .54)] if k < 2 else []
    top = yf + 2 * lv; o.append(rbox(1.42, 2 * lv - .04, z1 - z0 - 1.35, .02, 1, 'void').mv(0, yf + lv, (z0 + z1) / 2 + .62)); o += [b.mv(q, yf + .01 + k * lv, z0 + .24 + dz * i) for k in (0, 1) for i in (1, 2) for q in (-.54, -.18, .18, .54) if k or i < 2]; o += [b.mv(q, top, z0 + .08 + dz * (i + .5)) for i in (4, 6, 8, 11) for q in (-.45, .0, .42)]
    # cage: posts, rails, front board with the name
    m = 'alu'; zs = np.linspace(z0 + .03, z1 - .03, 5)
    for sx in (1, -1): o += [rbox(.045, 1.60, .045, .006, 1, m).mv(sx * (x - .022), yf + .80, z) for z in zs]; o += [rbox(.022, .035, z1 - z0, .006, 1, m).mv(sx * (x - .012), y, (z0 + z1) / 2) for y in (yf + .33, yf + .93, yf + 1.58)]
    o += [rbox(2 * x, .035, .022, .006, 1, m).mv(0, y, z0 + .012) for y in (yf + .33, yf + .93, yf + 1.58)]; o.append(rbox(2 * x, 1.70, .05, .012, 1, 'paint').mv(0, yf + .85, z1 + .0))
    c = lambda sx: decal_uv(rbox(.02, .50, 2.0, .006, 1, 'decalpaint').mv(sx * (x + .006), yf + .63, .15), 'butano', (2, 1.15, -.85) if sx > 0 else (2, -.85, 1.15), (1, yf + .38, yf + .88)); o += [c(1), c(-1)]; o.append(decal_uv(rbox(1.7, .425, .02, .006, 1, 'decalpaint').mv(0, 2.47, 1.60), 'butano', (0, -.85, .85), (1, 2.26, 2.68))); o.append(both(taillamp(.98, 1.35, z0 - .03, .10, .34), {})) ; return M.cat(o)
def garbage(t):
    """rear loader of the city cleaning service"""
    c, s = cab(t, 2.42, 4.29, .55, 2.78, 2.42, yb=1.72); o = [c]; x = 1.24; pm = 'paint'
    zb, za, y0, y1 = -2.75, 2.20, 1.08, 3.36
    # body: barrel-sided box with ribs
    sec = lambda k=1.: A([(-x * .90, y0), (x * .90, y0), (x * .985, y0 + .35), (x * 1.0, y0 + 1.1), (x * .97, y1 - .35), (x * .86, y1 - .06), (x * .62, y1), (-x * .62, y1), (-x * .86, y1 - .06), (-x * .97, y1 - .35), (-x, y0 + 1.1), (-x * .985, y0 + .35)])
    body = zup(extrude(Polygon(sec()).buffer(-.05).buffer(.05, quad_segs=4), za - zb, bevel=.02, mat=pm)) if False else None
    ring = np.array(Polygon(sec()).buffer(-.06, quad_segs=5).buffer(.06, quad_segs=5).exterior.coords)[:-1]
    def loft(rs, zs, mat, cap0=True, cap1=True): # rings of equal count
        k = len(rs[0]); P_ = np.concatenate([np.c_[r, np.full(k, z)] for r, z in zip(rs, zs)]); T_ = []; 
        for i in range(len(rs) - 1): a = np.arange(k) + i * k; b = np.roll(np.arange(k), -1) + i * k; T_ += [np.stack([a, b, a + k], 1), np.stack([b, b + k, a + k], 1)]
        T_ = np.concatenate(T_); fn = np.cross(P_[T_[:, 1]] - P_[T_[:, 0]], P_[T_[:, 2]] - P_[T_[:, 0]]); c0 = np.concatenate([np.tile([*np.mean(r, 0), z], (k, 1)) for r, z in zip(rs, zs)]); sg = np.sign((fn * (P_[T_[:, 0]] - c0[T_[:, 0]])).sum()); T_ = T_ if sg > 0 else T_[:, ::-1]; N_ = np.zeros_like(P_); fn *= sg; [np.add.at(N_, T_[:, i], fn) for i in range(3)]; m = [M(P_, norm(N_), T_, None, mat).fix()]
        for on, r, z, d in ((cap0, rs[0], zs[0], -1 if zs[0] < zs[-1] else 1), (cap1, rs[-1], zs[-1], 1 if zs[0] < zs[-1] else -1)):
            if on: q, tt = r, poly_tris(Polygon(r)); q = tt[0] if isinstance(tt, tuple) else q; tt = tt[1] if isinstance(tt, tuple) else tt; m.append(M(np.c_[q, np.full(len(q), z)], (0, 0, d), tt, None, mat).fix())
        return M.cat(m)
    big = lambda k: (ring - [0, 2.2]) * k + [0, 2.2]; o.append(loft([ring, ring], [zb, za], pm)); o += [loft([big(1.0), big(1.022), big(1.022), big(1.0)], [z - .055, z - .035, z + .035, z + .055], pm, False, False) for z in (-2.45, -1.35, -.25, .85, 1.95)]
    o.append(sidedecal(x + .034, 'neteja', -2.30, 1.80, 2.05, 2.05 + 4.10 * 144 / 1024, 'decalpaint')); o.append(both(rbox(.02, .10, za - zb - .3, .004, 1, 'paint2').mv(x + .018, 1.86, (za + zb) / 2), {}))
    # hopper at the back
    prof = rounded([(zb - .02, y1 - .06), (zb - .55, y1 - .10), (zb - 1.42, 2.30), (zb - 1.52, 1.62), (zb - 1.30, 1.45), (zb - 1.30, 1.05), (zb - 1.05, .72), (zb - .15, .72), (zb - .02, .95)], .05); hop = rounded([(zb - .55, 1.10), (zb - 1.60, 1.10), (zb - 1.65, 2.05), (zb - 1.05, 2.15), (zb - .62, 1.75)], .04); w_ = x * .985
    o.append(both(side(prof.difference(hop), .10, w_ - .10, mat=pm, bevel=.012, seg=1), {})); mid = [(zb - .02, y1 - .06), (zb - .55, y1 - .10), (zb - 1.40, 2.30), (zb - 1.44, 2.12)]; q = fillet([V(0, y, z) for z, y in mid], .12, 4); o.append(ribbon2(q, 2 * w_ - .16, .04, pm)); q = fillet([V(0, y, z) for z, y in ((zb - 1.42, 1.44), (zb - 1.30, 1.06), (zb - 1.05, .74), (zb - .15, .74))], .10, 4); o.append(ribbon2(q, 2 * w_ - .16, .04, pm))
    o += [rbox(2 * w_ - .18, 1.25, .05, .01, 1, 'castiron').rot('x', 24).mv(0, 1.66, zb - .78), rbox(2 * w_ - .16, .10, .14, .02, 1, 'steel').mv(0, 1.42, zb - 1.38), rbox(2 * w_ - .18, .05, .9, .01, 1, 'castiron').mv(0, 1.10, zb - .85), rbox(2 * w_ - .18, 1.4, .05, .01, 1, 'void').mv(0, 1.8, zb - .30)]
    o.append(both(M.cat(taillamp(w_ - .06, 1.98 if False else 2.45, zb - 1.33, .10, .40), cyl((w_ + .02, 1.55, zb - .30), (w_ + .02, 2.75, zb - .62), .045, 10, 'steel'), cyl((w_ + .02, 1.40, zb - .26), (w_ + .02, 2.15, zb - .46), .065, 10, 'black'), rbox(.36, .04, .34, .01, 1, 'steel').mv(w_ - .24, .52, zb - 1.18), cyl((w_ - .06, .55, zb - 1.10), (w_ - .06, 1.0, zb - 1.02), .018, 6, 'steel'), tube(fillet([V(w_ + .0, 1.70, zb - 1.46), V(w_ + .07, 1.72, zb - 1.52), V(w_ + .07, 2.20, zb - 1.50), V(w_, 2.22, zb - 1.42)], .03, 3), .016, 6, 'yellow')), {}))
    o += [rbox(1.0, .16, .012, .004, 1, 'chequer').mv(0, 1.25, zb - 1.325) if False else plate((0, 1.24, zb - 1.33), (0, -.1, -1)), both(lathe_out([(0, .10), (.055, .085), (.065, 0), (0, 0)], 12, 'lensamber', light=L['sirenA']).rot('z', 90).mv(.85, y1 - .02, zb - .20))]
    o += [chassis(t, -3.7, 3.4, .86, .42), guards(1.17, -.42, 2.30, (.62, .86)), mudguard(t, 1.21, .60, gap=.10), bigwheels(t, .292, 'steel'), rbox(.44, .50, 1.1, .08, 2, 'alu').mv(.85, .82, 1.0), rbox(.44, .46, .7, .03, 1, 'black').mv(-.85, .82, 1.2), rbox(1.9, 1.5, .16, .03, 1, 'black').mv(0, 1.9, 2.32), cyl((1.0, 1.0, 2.31), (1.0, 3.1, 2.31), .06, 10, 'steel')]
    o.append(both(lathe_out([(0, .10), (.055, .085), (.065, 0), (0, 0)], 12, 'lensamber', light=L['sirenA']).rot('z', 90).mv(.80, 2.78, 3.1))); return M.cat(o)
def ribbon2(q, w, t, mat): sec = rrect(t, w, t * .3, 2); return tube(q, 1, mat=mat, sec=np.array(sec.exterior.coords)[:-1], up=(1, 0, 0), caps='flat')

# ---------------------------------------------------------------- city bus
def flatquad(c, w, h, u, n, mat, uv=((0, 0), (1, 1)), light=0):
    """flat rectangle: centre, size, direction of the text (u), normal; uv = (left, top), (right, bottom)"""
    c, u, n = A(c, float), norm(A(u, float)), norm(A(n, float)); v = np.cross(n, u); (a, b), (d, e) = uv; q = lambda x, y: c + u * x * w / 2 + v * y * h / 2
    return M([q(-1, -1), q(1, -1), q(1, 1), q(-1, 1)], n, [[0, 1, 2], [0, 2, 3]], [(a, e), (d, e), (d, b), (a, b)], mat, 0, light).fix()
def ledpanel(c, w, h, u, n, u1=1.): c, n = A(c, float), norm(A(n, float)); return flatquad(c + n * .004, w, h, u, n, 'matrix', ((0, 0), (u1, 1)), L['led'])
def passenger_bust(p, mat='shirt', face=0, k=1.):
    """a head and shoulders behind tinted glass, 7 = hidden when empty"""
    p = A(p, float); m = M.cat(rbox(.42 * k, .50 * k, .23, .09, 2, mat, 7).mv(0, .27, 0), sphere((.078, .115, .095), 'skin', 8, 6, 7).mv(0, .68 * k, .02), sphere((.088, .10, .104), 'hair', 8, 5, 7).mv(0, .72 * k, -.002)); return m.rot('y', face).mv(p)
def bus(t):
    """12 m city bus: low floor, three doors on the right, LED destination, batteries on the roof"""
    R, zf, zr = t['wheelR'], t['zf'], t['zr']; r = R + .075; H = 3.02; bt, tp = 1.30, 2.60
    sil = [(-5.94, .30, .05, 0), (-6.0, .48, .06, 0), (-5.985, 2.62, .25, .006), (-5.86, 2.98, .16, .006), (-5.70, H, .12, .004), (5.42, H, .30, .004), (5.80, 2.90, .22, .012), (5.985, 1.55, .5, .016), (6.0, .62, .16, .002), (5.92, .30, .08, 0)]
    lines = widths(-6, 6, [(-6, .985), (-5.7, 1), (5.0, 1), (5.7, .975), (6, .945)], [(.30, 1.225), (.46, 1.258), (.95, 1.275), (1.30, 1.275), (2.60, 1.250), (2.82, 1.225), (3.02, 1.17)])
    def shell(right):
        s = shell0(t, sil, lines, lambda Z, Y: .10 + .06 * sstep(2.5, 2.8, Y) + .10 * sstep(5.2, 5.9, Z), [(-6, -.035), (-5.5, 0), (4.6, 0), (5.6, .06), (6, .095)], [(-6, .035), (6, .035)], (5.40, 3.012), (-5.84, 2.965), -6, 6, H, (0, 1.6), .29, [(zf, R, r), (zr, R, r)], .010); s.inner_from = bt - .12
        # livery: red, white roof and cant rail, one white slash behind the rear axle
        s.cut('S', sbox(-9, 2.685, 9, 9), 'paint2', gap=0, off=0, lip=0); s.cut('T', sbox(-.1, -9, 9, 9), 'paint2', gap=0, off=0, lip=0); s.cut('R', sbox(-.1, 2.685, 9, 9), 'paint2', gap=0, off=0, lip=0); s.cut('F', sbox(-.1, 2.965, 9, 9), 'paint2', gap=0, off=0, lip=0)
        s.cut('S', Polygon([(-4.95, 0), (-4.25, 0), (-3.05, 2.7), (-3.75, 2.7)]), 'paint2', gap=0, off=0, lip=0, only=('paint',)); s.cut('S', Polygon([(-4.12, 0), (-4.02, 0), (-2.82, 2.7), (-2.92, 2.7)]), 'paint2', gap=0, off=0, lip=0, only=('paint',))
        # glass band
        doors = ((4.12, 5.28), (-.55, .75), (-4.85, -3.62)) if right else (); band = rounded([(5.52, 1.12), (5.40, 2.60), (-5.62, 2.60), (-5.62, bt), (4.05, bt), (4.20, 1.12)] if not right else [(5.44, bt), (5.36, 2.60), (-5.62, 2.60), (-5.62, bt)], .07); s.cut('S', band, 'gloss', gap=.004, off=.004)
        for a, b in doors: s.cut('S', rounded([(a, .36), (b, .36), (b, 2.60), (a, 2.60)], .05), 'gloss', gap=.012, off=.012, lip=.02, lipmat='black')
        cuts = [5.6, 4.02, 2.50, 1.02, -.42, -1.86, -3.30, -4.50, -5.58] if not right else [4.02, 2.50, .86, -.66, -2.10, -3.52, -4.95, -5.58]
        for a, b in zip(cuts[1:], cuts[:-1]):
            if any(a < d1 - .03 and b > d0 + .03 for d0, d1 in doors): continue
            low = 1.17 if (b > 5 and not right) else bt + .05; q = [(b - .03, low), (b - (.15 if b > 5 else .03), 2.54), (a + .03, 2.54), (a + .03, low)]; s.cut('S', rounded(q, .05), 'glass', gap=0, off=.006, lipmat='black', only=('gloss',))
            if a > -5 and b < 4.5 and b - a > 1.3: s.line('S', [(b - .05, 2.24), (a + .05, 2.24)], .012, only=('glass',)) if False else None
        for a, b in doors:
            m = (a + b) / 2
            for x0, x1 in ((a + .06, m - .02), (m + .02, b - .06)): s.cut('S', rounded([(x0, .50), (x1, .50), (x1, 2.50), (x0, 2.50)], .05), 'glass', gap=0, off=.018, lipmat='black', only=('gloss',))
        # skirt: panel joints, black sill, reflectors
        s.cut('S', sbox(-9, 0, 9, .40), 'plastic', gap=.004, off=-.002, only=('paint', 'paint2')); s.line('S', [(-6.2, 1.16), (6.2, 1.16)], .004, only=('paint', 'paint2')); zz = [5.05, 2.30, 1.15, 0, -1.15, -2.02, -3.42, -4.6] if not right else [2.30, 1.0, -.9, -2.02, -3.45, -5.0]
        for z in zz: s.line('S', [(z, .3), (z, 1.16)], .0045, only=('paint', 'paint2'))
        if not right:
            s.cut('S', sbox(-1.95, .60, 1.45, 1.10), 'decalpaint', gap=0, off=0, lip=0, only=('paint',), uv=('busad', 1.10, -.90, .60, 1.10)) if False else s.cut('S', sbox(-1.62, .56, .58, 1.11), 'decalpaint', gap=0, off=0, lip=0, only=('paint',), uv=('busad', .58, -1.62, .56, 1.11))
            s.cut('S', sbox(.80, .62, 2.26, .985), 'decalpaint', gap=0, off=0, lip=0, only=('paint',), uv=('busop', 2.26, .80, .62, .985)); s.cut('S', sbox(-5.86, .62, -5.02, .83), 'decalpaint', gap=0, off=0, lip=0, only=('paint',), uv=('busclean', -5.02, -5.86, .62, .83))
        else: s.cut('S', sbox(1.02, .62, 2.26, .93), 'decalpaint', gap=0, off=0, lip=0, only=('paint',), uv=('busop', 2.26, 1.02, .62, .93)); s.cut('S', sbox(-2.0 + .1, .62, -.95, .86), 'decalpaint', gap=0, off=0, lip=0, only=('paint',), uv=('busclean', -.95, -1.90, .62, .86))
        s.cut('S', sbox(-4.4, 2.72, -.2, 2.95), 'decalpaint2', gap=0, off=0, lip=0, only=('paint2',), uv=('buseye', -.2, -1.25, 2.72, 2.95)) if False else None
        # front: one sheet of glass from the dash to the display
        ws = rounded([(-.3, 1.10), (1.10, 1.12), (1.135, 1.30), (1.075, 2.60), (1.02, 2.90), (-.3, 2.93)], .06); s.cut('F', ws, 'frit', gap=.005, off=.003); s.cut('F', rounded([(-.3, 1.18), (1.05, 1.20), (1.075, 1.34), (1.025, 2.52), (-.3, 2.545)], .05), 'glass', gap=0, off=.003, lip=0, only=('frit',))
        hl = rounded([(.66, .66), (1.28, .70), (1.28, .93), (.80, .90), (.70, .84)], .04); s.cut('F', hl, 'clearlens', gap=.005, off=.002, lip=.006, lipmat='gloss'); s.lampF = hl; s.lampS = s.wrap('F', hl, [(5.62, .91), (5.60, .84), (5.72, .72)])
        if not s.lampS.is_empty: s.cut('S', s.lampS, 'clearlens', gap=.005, off=.002, lip=.006, lipmat='gloss')
        s.cut('F', sbox(-.1, 0, 9, .46), 'plastic', gap=.005, off=-.004, only=('paint',)); s.cut('F', rounded([(-.3, .485), (.52, .485), (.56, .56), (.50, .64), (-.3, .64)], .02), 'grille', gap=.004, off=.02, lip=.024, lipmat='black', only=('paint',)); s.line('F', [(0, 1.03), (1.4, 1.05)], .005, only=('paint',))
        # back: window, grille of the engine bay, bumper
        s.cut('R', rounded([(-.3, 1.72), (1.03, 1.72), (.99, 2.58), (-.3, 2.58)], .07), 'gloss', gap=.005, off=.004); s.cut('R', rounded([(-.3, .86), (.84, .86), (.84, 1.52), (-.3, 1.52)], .03), 'paint', gap=.008, off=.002, only=('paint',)); s.cut('R', rounded([(-.3, 1.22), (.76, 1.22), (.76, 1.46), (-.3, 1.46)], .02), 'grille', gap=0, off=.018, lip=.02, lipmat='black', only=('paint',)); s.cut('R', sbox(-.1, 0, 9, .52), 'plastic', gap=.005, off=-.006, only=('paint',))
        s.line('T', [(0, -5.0), (1.4, -5.0)], .005); s.line('T', [(0, 4.6), (1.4, 4.6)], .005); return s
    s, d = shell(False), shell(True); o = [s.mesh(), undecal(d.mesh().flipx({1: 2}))]
    # lamps
    o.append(both(lampbox(s, 'F', s.lampF, .07)));
    if not s.lampS.is_empty: o.append(both(lampbox(s, 'S', s.lampS, .06)))
    for x, y, q in ((.80, .79, .058), (.98, .80, .058)): p, n = onsurf(s, 'F', (x, y), -.032); o.append(both(projector(p, norm(n * [.4, .5, 1]), q)))
    p = s.lift('F', resample(A([(.72, .885), (.86, .905), (1.10, .915)]), .05)); o.append(both(tube(p - s.G(p) * .014, .009, 5, 'led', 'round', light=L['drl']))); p, n = onsurf(s, 'F', (1.10, .81), -.030); o.append(both(sphere((.045, .032, .025), 'lensamber', 9, 6, light=L['blinkL']).mv(p)))
    zb = -6.0
    for y, m, l in ((1.70, 'lensamber', 'blinkL'), (1.50, 'lensred', 'tailbrake'), (1.30, 'lensred', 'tail'), (.70, 'lens', 'reverse')): p, n = onsurf(s, 'R', (1.10, y), 0); o.append(both(lathe_out([(0, .034), (.050, .032), (.074, .020), (.080, 0), (0, 0)], 20, m, light=L[l]).mat3(align((1, 0, 0), n)).mv(p))); o.append(both(lathe_out([(.078, .012), (.088, .010), (.090, 0), (.078, 0)], 20, 'chrome').mat3(align((1, 0, 0), n)).mv(p)))
    p, n = onsurf(s, 'R', (0, 2.66), 0); o.append(rbox(.36, .03, .03, .01, 1, 'lensred', light=L['brake']).mv(p)); o.append(both(rbox(.10, .05, .02, .006, 1, 'reflred').mv(.95, .47, -6.012)))
    # number plates, logos, displays
    p, n = onsurf(s, 'F', (0, .40), .010); o.append(plate(p, n)); p, n = onsurf(s, 'R', (0, 1.04), .006); o.append(plate(p, n)); p, n = onsurf(s, 'F', (0, .86), .0035); o.append(patch(s, 'F', sbox(-.38, .77, .38, .96), .001, 'decalpaint', .002, uv=('busop', -.38, .38, .77, .96)))
    p, n = onsurf(s, 'F', (0, 2.735), 0); o.append(ledpanel(p + V(0, 0, .012), 1.62, .255, (1, 0, 0), n)); o.append(rbox(1.72, .30, .02, .01, 1, 'gloss').mat3(align((0, 0, 1), n)).mv(p + V(0, 0, .002)))
    p, n = onsurf(s, 'R', (.62, 2.42), 0); o.append(ledpanel(p - V(0, 0, .010), .42, .20, (-1, 0, 0), (0, 0, -1), .12)); xs = onsurf(d, 'S', (3.25, 2.45))[0]; o.append(ledpanel(V(-xs[0] - .004, 2.44, 3.25), 1.30, .165, (0, 0, 1), (-1, 0, 0))); o.append(rbox(.02, .20, 1.36, .008, 1, 'gloss').mv(-xs[0] + .006, 2.44, 3.25))
    # roof: battery packs, air conditioning, antennas
    for z0, z1, w, h in ((-5.0, -3.2, 1.86, .24), (-2.75, 1.0, 1.98, .19), (1.45, 4.3, 1.86, .23)):
        o.append(rbox(w, h, z1 - z0, .07, 2, 'paint2').mv(0, H - .03 + h / 2, (z0 + z1) / 2)); o += [rbox(w * .985, .012, .02, .003, 1, 'black').mv(0, H - .025 + h, z) for z in np.linspace(z0 + .3, z1 - .3, 3 if z1 - z0 < 3 else 5)]; o += [rbox(.012, h * .5, .5, .004, 1, 'grille').mv(k * w / 2, H + h * .42, z) for k in (1, -1) for z in (z0 + .55, z1 - .55)]
    o += [cyl((x, H - .02, 4.8), (x, H + .16, 4.72), .008, 5, 'black') for x in (.4, -.4)]
    # mirrors on long arms
    for k in (1, -1): a = onsurf(s, 'F', (1.02, 2.80), -.02)[0] * V(k, 1, 1); o += [tube(fillet([a, a + V(k * .10, .06, .24), V(k * 1.34, 2.62, a[2] + .30), V(k * 1.36, 2.44, a[2] + .28)], .07, 4), .020, 7, 'black'), rbox(.26, .46, .13, .05, 2, 'black').mv(k * 1.36, 2.20, a[2] + .28), rbox(.215, .27, .006, .002, 1, 'mirror').mv(k * 1.36, 2.27, a[2] + .213), rbox(.215, .12, .006, .002, 1, 'mirror').mv(k * 1.36, 2.05, a[2] + .213)]
    o += [wiper((-.55, 1.17), (-.10, 2.02), s, 'F'), wiper((.42, 1.17), (.92, 2.0), s, 'F')]
    # inside: floor, ceiling light, seats, poles, people
    i0 = len(o)
    o += [rbox(w_, .04, b_ - a_, .01, 1, 'floor').mv(0, .39, (a_ + b_) / 2) for w_, a_, b_ in ((2.40, -5.75, zr - r - .05), (1.06, zr - r - .05, zr + r + .05), (2.40, zr + r + .05, zf - r - .05), (1.06, zf - r - .05, zf + r + .05), (2.40, zf + r + .05, 5.75))] + [rbox(2.3, .03, 11.4, .01, 1, 'interiorlight').mv(0, 2.80, -.1), rbox(2.36, 1.9, .05, .01, 1, 'interior').mv(0, 1.4, -5.40)] + [rbox(.14, .03, 9.8, .01, 1, 'led', light=L['inside']).mv(x, 2.775, -.3) for x in (.55, -.55)]
    o += [both(M.cat(lathe([(r + .025, .54), (r + .025, 1.19)], 16, 'interiorlight', arc=(-10, 190)).fix(), side(Point(0, 0).buffer(r + .025, quad_segs=8).intersection(sbox(-1, -.09, 1, 1)), .004, .54, mat='interiorlight')).mv(0, R, z), {}) for z in (zf, zr)]; rg = np.random.default_rng(12); row = lambda x, z, y: M.cat(rbox(.44, .07, .42, .03, 1, 'fabric').mv(x, y + .43, z), rbox(.44, .62, .07, .03, 1, 'fabric').rot('x', -8).mv(x, y + .78, z - .22), rbox(.05, .42, .3, .02, 1, 'plasticgrey').mv(x, y + .2, z))
    for z in (2.2, 1.35, -1.2, -1.95, -3.2, -4.0, -4.75):
        for x in (.98, .50, -.98, -.50):
            if x < 0 and (-.75 < z < .95 or z < -3.4 or z > 2.0): continue
            y = .42 + (.22 if z < -1.5 else 0); o.append(row(x, z, y))
            if rg.random() < .42 and abs(x) > .7: o.append(passenger_bust((x, y + .46, z + .02), ('shirt', 'red', 'cream', 'plasticgrey', 'navy')[rg.integers(5)], rg.uniform(-25, 25)))
    for x, z, f in ((-.35, .4, 95), (-.55, -.1, 70), (.1, 1.0, 20), (-.4, -4.1, -100)): o.append(passenger_bust((x, 1.02, z), ('shirt', 'cream', 'navy')[rg.integers(3)], f, 1.05)); o.append(rbox(.30, .66, .2, .06, 1, 'fabric', 7).mv(x, .72, z))
    o += [cyl((x, .42, z), (x, 2.78, z), .016, 6, 'yellow') for x, z in ((-.52, .86), (-.52, -.66), (.30, .1), (.30, -2.6), (-.30, -2.6), (-.5, -3.5), (-.5, 3.95), (.30, 2.6))] + [cyl((x, 2.18, 2.6), (x, 2.18, -5.0), .014, 5, 'yellow') for x in (.34, -.34)]
    for q in o[i0:]: q.A[(q.A[:, 2] == 0) & ~((q.A[:, 0] == MID['interiorlight']) & (q.P[:, 1].max() < 1.6)), 2] = L['inside'] # the ceiling light reaches everything behind the driver
    dv = t['driver']; o += [rbox(2.2, .28, .62, .10, 2, 'interior').mv(0, 1.06, 5.38), steering(V(.72, 1.30, 5.02), 32, .23), seat(.72, .92, 4.42, .5, .66, 8), driver(V(.72, 1.08, 4.42)), rbox(.05, 1.3, 1.1, .02, 1, 'interior').mv(.10, 1.15, 4.65), rbox(1.15, 1.55, .04, .01, 1, 'interior').mv(.66, 1.30, 3.92)]
    o += [both(archliner(z, R, r, 1.18, .58), {}) for z in (zf, zr)]; o += [under(t, 1.12, .29, -5.8, 5.75), bigwheels(t, .292, 'steel')]; return M.cat(o)
