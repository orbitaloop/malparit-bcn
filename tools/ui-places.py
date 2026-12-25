"""Places of the interface and of the missions, taken from the OpenStreetMap download (never typed by hand). -> src/ui/places.json
Run again when more map tiles are downloaded: .venv/bin/python tools/ui-places.py"""
import sys, os, json, re
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent; os.chdir(ROOT / "pipeline"); sys.path.insert(0, ".")
import osm, shapely
WANT = {  # id: (exact name, a tag that must be there)
 "guell": ("^Park Güell$", "tourism"), "arc": ("^Arc de Triomf$", "historic"), "cathedral": ("^Catedral de la Santa Creu", "building"), "bisbe": ("^Pont del Bisbe$", None), "mar": ("^Basílica de Santa Maria del Mar$", None),
 "pi": ("^Parròquia Basílica de Santa Maria del Pi$", None), "reial": ("^Plaça Reial$", None), "jaume": ("^Plaça de Sant Jaume$", "place"), "boqueria": ("^Mercat de Sant Josep", None), "liceu": ("^Gran Teatre del Liceu$", None),
 "palau": ("^Palau de la Música Catalana$", None), "macba": ("^Museu d'Art Contemporani de Barcelona$", None), "gat": ("^(El )?Gat( de Botero)?$", None), "santpaucamp": ("^Sant Pau del Camp$", "historic"), "canaletes": ("^Font de Canaletes$", None),
 "santpau": ("^Sant Pau Recinte Modernista$", None), "monumental": ("^Plaça de Braus Monumental$", None), "arenas": ("^(Centre Comercial )?(Les )?Aren[ae]s( de Barcelona)?$", None), "espanya": ("^Font de la Plaça d'Espanya$", None), "mnac": ("^Museu Nacional d'Art de Catalunya$", "tourism"),
 "magica": ("^Font [Mm]àgica( de Montjuïc)?$", None), "castell": ("^Castell de Montjuïc$", "historic"), "miramar": ("^Mirador de Miramar$", None), "sol": ("^Plaça del Sol$", "place"), "virreina": ("^Plaça de la Virreina$", "place"),
 "born": ("^El Born: Museu", None), "santantoni": ("^Mercat de Sant Antoni$", "building"), "cascada": ("^(Cascada|Cascada Monumental|Cascada del Parc de la Ciutadella|Font de la Cascada)$", None), "estadi": ("^Estadi Olímpic", None), "poble": ("^Poble Espanyol", "tourism"),
 "santjaumeEsc": ("^Sant Jaume$", "building"), "catalunya": ("^Plaça de Catalunya$", "place"), "triomfEncants": ("^Mercat (dels )?Encants|^Encants Barcelona|^Mercat de Bellcaire", None), "dona": ("^Dona i [Oo]cell$", None), "vila": ("^Plaça de la Vila de Gràcia$", None), "sortidor": ("^Plaça del Sortidor$", None),
 "llibertat": ("^Mercat de la Llibertat$", None), "platja": ("^Platja de la Barceloneta$", None), "somorrostro": ("^Platja del Somorrostro$", None), "santsebastia": ("^Platja de Sant Sebastià$", None), "bogatell": ("^Platja del Bogatell$", None) }
def main():
    out, dist = {}, []
    for k in ("areas", "buildings", "nodes", "roads"):
        for (i, t, g) in osm.load(k):
            n = t.get("name", "")
            if t.get("boundary") == "administrative" and t.get("admin_level") == "9" and not any(d["name"] == n for d in dist):
                g = g.simplify(12); ps = [p for p in (g.geoms if g.geom_type == "MultiPolygon" else [g]) if p.area > 5e4]; dist.append(dict(name=n, rings=[[[round(x), round(-y)] for x, y in p.exterior.coords] for p in ps]))
            for q, (rx, tag) in WANT.items():
                if n and re.search(rx, n) and (tag is None or tag in t):
                    c = g.interpolate(.5, normalized=True) if g.geom_type == "LineString" else g.representative_point() if g.geom_type != "Point" else g; r = 0 if g.geom_type == "Point" else (g.area / 3.1416) ** .5
                    if q not in out or r > out[q][3]: out[q] = (round(c.x, 1), round(-c.y, 1), n, round(r))
    for q in WANT: print(f"{q:14s}", out.get(q, "MISSING"))
    prev = ROOT / "src/ui/places.json"; old = json.loads(prev.read_text())["places"] if prev.exists() else {}
    (ROOT / "src/ui").mkdir(exist_ok=True); prev.write_text(json.dumps(dict(places={**old, **{q: dict(x=v[0], z=v[1], osm=v[2], r=v[3]) for q, v in out.items()}}, districts=dist), ensure_ascii=False, separators=(",", ":"))); print(len(dist), "districts", prev.stat().st_size, "bytes")
main()
