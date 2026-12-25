"""City traffic models. Usage: cars.py [type ...]"""
import sys, time
from parts import *
from cartypes import T as TY, TARGET, L
import carbody, motos, bigcars
MODELS = {k: (lambda k=k: getattr(carbody, k)(TY[k])) for k in ('hatch', 'mini', 'sedan', 'suv', 'taxi', 'guardia')}; MODELS |= {k: (lambda k=k: getattr(motos, k)(TY[k])) for k in ('scooter', 'vespa', 'naked', 'moped', 'pizza', 'guardiamoto')}; MODELS |= {k: (lambda k=k: getattr(bigcars, k)(TY[k])) for k in ('van', 'truck', 'butane', 'garbage', 'bus')}
def model(f): MODELS[f.__name__] = f; return f
def proxy(name):
    """right size, right wheels, nothing else: placeholder while the real model is being drawn"""
    t = TY[name]; l, w, h, R = t['length'], t['width'], t['height'], t['wheelR']; o = []
    if t['kind'] == 'moto':
        o = [rbox(.30, .34, .95, .08, 3, 'paint').mv(0, .55, -.25), rbox(.28, .14, .62, .06, 3, 'leather').mv(0, .76, -.36), cyl((0, R, t['zf']), (0, .98, .30), .05, 10, 'black', part=1), cyl((-.34, 1.0, .28), (.34, 1.0, .28), .015, 8, 'black', part=1), rbox(.34, .5, .10, .05, 3, 'paint', part=1).mv(0, .72, .46), rbox(.2, .1, .03, .01, 2, 'lens', part=1, light=L['head']).mv(0, .86, .52), rbox(.2, .05, .03, .01, 2, 'lensred', light=L['tailbrake']).mv(0, .72, -.75)]
        for z, r, p in ((t['zf'], t['wheelR'], 2), (t['zr'], t['Rr'], 3)): o.append(tyre(r, .11, .09, 32, 'tyre', p).mv(0, r, z)); o.append(lathe_out([(0, .04), (r - .08, .04), (r - .08, -.04), (0, -.04)], 24, 'aludark', p).mv(0, r, z))
        return M.cat(o)
    big = t['kind'] != 'car'; y0 = .2; bh = h - y0 if big else .62
    if big: o.append(rbox(w, h - .35, l, .14, 3, 'paint').mv(0, .35 + (h - .35) / 2, 0)); o.append(rbox(w * .9, h * .28, .04, .01, 1, 'glassdark').mv(0, h * .62, l / 2 + .002))
    else: o.append(rbox(w, .60, l, .16, 4, 'paint').mv(0, .52, 0)); o.append(rbox(w * .80, h - .75, l * .55, .20, 4, 'glassdark').mv(0, .78 + (h - .80) / 2, -.25)); o.append(rbox(w * .74, .06, l * .42, .03, 3, 'paint').mv(0, h - .03, -.28))
    for s in (1, -1): o += [rbox(.32, .12, .05, .02, 2, 'lens', light=L['head']).mv(s * w * .36, .68, l / 2 - .02), rbox(.30, .14, .05, .02, 2, 'lensred', light=L['tailbrake']).mv(s * w * .36, .80, -l / 2 + .02), rbox(.08, .08, .05, .02, 2, 'lensamber', light=L['blinkL' if s > 0 else 'blinkR']).mv(s * w * .47, .60, l / 2 - .03)]
    for s in (1, -1):
        for z, p in ((t['zf'], 1 if s > 0 else 2), (t['zr'], 3)): o.append(tyre(R, t['tyreW'] * 2, R * .34, 40, 'tyre', p).mv(s * t['tr'], R, z)); o.append(lathe_out([(0, .08), (R * .66, .08), (R * .66, -.08), (0, -.08)], 24, 'alu', p).mv(s * t['tr'], R, z))
    return M.cat(o)
def finish(name, m):
    t = TY[name]; m = tess(m.fix(), .34, [MID[k] for k in ('paint', 'paint2', 'decalpaint', 'decalpaint2', 'busred', 'buswhite', 'white', 'gvert', 'tramgreen', 'glassdark', 'gloss', 'butane', 'plasticgrey', 'floor', 'busgrey')]); ao = bake_ao(m, 64, .45 if t['kind'] != 'moto' else .25, skip=('void', 'interior'), eps=.005 if t['kind'] != 'moto' else .002); a_ = np.isin(m.A[:, 0], [MID['void'], MID['under']]); ao[a_] = np.minimum(ao[a_], .35)
    if t['kind'] in ('truck', 'van', 'bus'): b_ = np.isin(m.A[:, 0], [MID[k] for k in ('paint', 'paint2', 'decalpaint', 'decalpaint2')]); ao[b_] = 1 - (1 - ao[b_]) * .42 # wide flat panels: per-vertex occlusion shows its triangles, keep it faint
    g = TARGET[t['kind']]; meta = {k: v for k, v in t.items() if k not in ('zf', 'zr', 'tr', 'Rr')}; save('car_' + name, m, ao, dict(meta, err=.0028, flags=['Permissive'], target=g[0], lod1=g[1], lod2=g[2]))
if __name__ == '__main__':
    for n in (sys.argv[1:] or TY):
        t = time.time(); finish(n, (MODELS.get(n) or (lambda: proxy(n)))()); print(f"  {n} {time.time() - t:.1f}s", flush=True)
