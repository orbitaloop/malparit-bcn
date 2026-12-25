"""Streets that keep the classic wrought iron lamps, from the names in graph.json. Output: public/assets/furniture/zones.json
classic: 20 m cells along Rambla, Passeig de Gracia, Rambla de Catalunya...; old: outline of Ciutat Vella (the ring of the Rondes)."""
import json, math, os, re
R = os.path.join(os.path.dirname(__file__), '..'); g = json.load(open(R + '/public/data/graph.json')); N = g['names']
want = re.compile(r"^(La Rambla|la Rambla|Passeig de Gràcia.*|Rambla de Catalunya|Plaça de Catalunya|Passeig de Lluís Companys|Passeig de Colom|Rambla del Raval|Carrer de Ferran|Plaça Reial|Carrer del Bisbe|Rambla del Poblenou)$")
C = set()
for e in g['edges']:
    if not want.match(N[e[5]] or ''): continue
    p = e[6]
    for a in range(0, len(p) - 2, 2):
        x0, z0, x1, z1 = p[a:a + 4]; n = max(1, int(math.hypot(x1 - x0, z1 - z0) / 8))
        for k in range(n + 1): C.add((math.floor((x0 + (x1 - x0) * k / n) / 20), math.floor((z0 + (z1 - z0) * k / n) / 20)))
old = [[-575, 120], [-450, 100], [-60, -20], [240, -235], [560, -390], [820, -490], [1150, -185], [1010, 30], [960, 660], [670, 1230], [480, 1310], [-190, 1325], [-590, 935]]
json.dump({'cell': 20, 'classic': sorted([list(c) for c in C]), 'old': old}, open(R + '/public/assets/furniture/zones.json', 'w'), separators=(',', ':')); print(len(C), 'cells')
