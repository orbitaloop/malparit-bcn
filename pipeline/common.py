"""Shared settings: play area, projection, paths."""
from pathlib import Path
from pyproj import Transformer
ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "raw"
OUT = ROOT / "public" / "data"
(ROOT / "shots").mkdir(exist_ok=True)   # pictures to check each step
UA = {"User-Agent": "city-game-build/1.0"}
# lat/lon box: Montjuic + Placa Espanya (SW) to Sant Pau + Park Guell (N), sea on the E
LAT0, LAT1, LON0, LON1 = 41.3640, 41.4165, 2.1440, 2.2040
to_utm = Transformer.from_crs(4326, 25831, always_xy=True)
to_ll = Transformer.from_crs(25831, 4326, always_xy=True)
_xs, _ys = zip(*[to_utm.transform(lo, la) for la in (LAT0, LAT1) for lo in (LON0, LON1)])
E0, E1 = round(min(_xs), -2), round(max(_xs), -2)
N0, N1 = round(min(_ys), -2), round(max(_ys), -2)
# game origin = Placa de Catalunya. x = east, z = -north (three.js, metres)
OE, ON = [round(v) for v in to_utm.transform(2.1701, 41.3870)]
def ll2xy(lon, lat):
    e, n = to_utm.transform(lon, lat)
    return e - OE, n - ON      # x east, y north (z = -y in the game)
