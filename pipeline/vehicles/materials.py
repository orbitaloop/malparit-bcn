"""Material table shared by the Python builder and the shader. name: (sRGB hex, roughness, metalness, clearcoat, kind)"""
K = dict(plain=0, paint=1, paint2=2, tyre=3, griptape=4, metal=5, wood=6, decal=7, decalpaint=8, plate=9, led=10, display=11, grille=12, lens=13, chequer=14, fabric=15, chain=16, glass=17, spoke=18, decalpaint2=19, bus=20, paper=21, spring=22, clearlens=23, blur=24)
_T = {
 'black': ('1b1c1e', .55, 0, 0, 'plain'), 'plastic': ('202224', .62, 0, 0, 'plain'), 'plasticgrey': ('55585b', .6, 0, 0, 'plain'), 'gloss': ('0e0f10', .12, 0, .6, 'plain'), 'void': ('0a0a0a', .95, 0, 0, 'plain'),
 'rubber': ('1d1d1d', .82, 0, 0, 'plain'), 'tyre': ('242424', .85, 0, 0, 'tyre'), 'tyretan': ('a87b4c', .8, 0, 0, 'tyre'), 'griptape': ('1a1b1c', .95, 0, 0, 'griptape'),
 'steel': ('b9bcc0', .28, 1, 0, 'metal'), 'alu': ('c3c6c9', .36, 1, 0, 'metal'), 'aludark': ('55585d', .42, 1, 0, 'metal'), 'chrome': ('dcdee0', .08, 1, 0, 'metal'), 'brass': ('c79a4b', .3, 1, 0, 'metal'), 'castiron': ('4a4744', .7, .8, 0, 'metal'),
 'paint': ('ffffff', .42, .15, 1, 'paint'), 'paint2': ('ffffff', .42, .1, 1, 'paint2'), 'paintmatt': ('ffffff', .46, .25, 0, 'paint'), 'decalpaint': ('ffffff', .42, .15, 1, 'decalpaint'), 'decalpaint2': ('ffffff', .42, .1, 1, 'decalpaint2'), 'decalmatt': ('ffffff', .46, .25, 0, 'decalpaint'),
 'white': ('dfe0de', .38, 0, .7, 'plain'), 'red': ('b3141c', .35, 0, .8, 'plain'), 'yellow': ('f0b400', .38, 0, .8, 'plain'), 'orange': ('e2560c', .42, 0, .5, 'plain'), 'navy': ('101d42', .35, 0, .8, 'plain'), 'green': ('1f7a3c', .4, 0, .5, 'plain'), 'cream': ('d9cfb4', .5, 0, .3, 'plain'),
 'leather': ('231f1d', .58, 0, 0, 'fabric'), 'brown': ('6a3f22', .5, 0, 0, 'fabric'), 'fabric': ('3a3c40', .95, 0, 0, 'fabric'), 'interior': ('2a2b2d', .85, 0, 0, 'plain'), 'interiorlight': ('6d6a64', .9, 0, 0, 'plain'),
 'wood': ('bd8850', .6, 0, .15, 'wood'), 'plywood': ('b98f5c', .6, 0, .15, 'wood'),
 'lens': ('e8ecef', .1, 0, .6, 'lens'), 'lensred': ('8c0a10', .14, 0, .9, 'lens'), 'lensamber': ('d06a08', .16, 0, .8, 'lens'), 'lensblue': ('0a2ec0', .12, 0, .9, 'lens'), 'reflector': ('d8dadc', .14, 1, 0, 'lens'), 'reflred': ('a30d12', .2, .1, .6, 'lens'), 'reflamber': ('e07a10', .2, .1, .6, 'lens'),
 'led': ('f4f6ff', .3, 0, 0, 'plain'), 'display': ('050607', .12, 0, .8, 'display'), 'matrix': ('08090a', .25, 0, .6, 'led'), 'grille': ('121315', .55, 0, 0, 'grille'), 'plate': ('e9e9e4', .4, 0, .3, 'plate'), 'plateblue': ('0d3f9e', .4, 0, .3, 'plate'),
 'decal': ('1b1c1e', .55, 0, 0, 'decal'), 'decalwhite': ('dfe0de', .4, 0, .6, 'decal'), 'decalred': ('b3141c', .35, 0, .8, 'decal'), 'decalyellow': ('f0b400', .38, 0, .8, 'decal'), 'decalorange': ('e2560c', .42, 0, .5, 'decal'), 'chequer': ('e4e5e4', .38, 0, .8, 'chequer'),
 'chain': ('8a8984', .38, 1, 0, 'chain'), 'spoke': ('d4d6d8', .22, 1, 0, 'spoke'), 'spokedark': ('3a3b3d', .35, .9, 0, 'spoke'), 'spring': ('c8281e', .35, 0, .6, 'spring'), 'mirror': ('e8eaec', .03, 1, 0, 'plain'),
 'glass': ('0b0e0f', .03, 0, 0, 'glass'), 'glassdark': ('08090a', .05, 0, .8, 'plain'), 'frit': ('08090a', .08, 0, .8, 'plain'), 'clearlens': ('f2f6f8', .03, 0, 0, 'clearlens'), 'blur': ('9a9c9e', .4, .6, 0, 'blur'),
 'skin': ('b98468', .6, 0, 0, 'plain'), 'shirt': ('4b5a6b', .9, 0, 0, 'fabric'), 'hair': ('1e1712', .8, 0, 0, 'plain'), 'cardboard': ('a9814f', .92, 0, 0, 'paper'), 'tape': ('c9a46a', .3, 0, .2, 'plain'), 'paella': ('cf8d1c', .75, 0, 0, 'paper'), 'leaf': ('4f7f34', .7, 0, 0, 'paper'), 'petalred': ('b0162a', .6, 0, 0, 'plain'), 'petalwhite': ('e8e2d4', .6, 0, 0, 'plain'), 'petalpink': ('d85c86', .6, 0, 0, 'plain'), 'petalyellow': ('eab51e', .6, 0, 0, 'plain'),
 'shrimp': ('d8512a', .45, 0, .2, 'plain'), 'mussel': ('e08a2e', .5, 0, .2, 'plain'), 'carddecal': ('a9814f', .92, 0, 0, 'decal'), 'decalcargo': ('17191b', .4, 0, .5, 'decal'),
 'busred': ('b80f1c', .35, 0, .9, 'bus'), 'buswhite': ('e6e6e3', .35, 0, .9, 'bus'), 'busgrey': ('7d8185', .4, 0, .5, 'plain'), 'tramgreen': ('0d6e63', .35, 0, .8, 'plain'), 'gvert': ('6f8a2a', .4, 0, .6, 'plain'), 'floor': ('4a4c4e', .8, 0, 0, 'plain'), 'under': ('121212', .9, 0, 0, 'plain'), 'butane': ('e5610e', .45, 0, .25, 'plain'), 'butanedecal': ('e5610e', .45, 0, .25, 'decal'),
}
MATS = [(n, *v[:4], K[v[4]]) for n, v in _T.items()]
MID = {m[0]: i for i, m in enumerate(MATS)}
GLASS = [n for n, v in _T.items() if v[4] in ('glass', 'clearlens', 'blur')]
# light ids
L = dict(none=0, head=1, tail=2, brake=3, blinkL=4, blinkR=5, reverse=6, sirenA=7, sirenB=8, free=9, led=10, drl=11, inside=12, tailbrake=13)
# part ids for bikes
P = dict(frame=0, steer=1, wheelF=2, wheelR=3, crank=4, pedalL=5, pedalR=6, stand=7, swing=8, forkL=9, coil=10, rod=11, bar=12)
