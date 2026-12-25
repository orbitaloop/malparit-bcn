"""Nine original songs for the three radio stations, written note by note below and rendered by voices_band.py.
  .venv/bin/python pipeline/voices_music.py [song ...] [--wav]     output: raw/audio_build/<song>.wav + .json, then public/assets/audio/<song>.m4a
A song is a set of sections (each with its tail) and a form: the game chains the sections, so 65 s of sound plays for more than 2 minutes."""
import json, sys, time
from voices_band import *
BUILD = ROOT / "raw" / "audio_build"; OUT = ROOT / "public" / "assets" / "audio"
X = None
SH = {  # guitar shapes, low E to high E, real fingerings
    "Am": (X, 45, 52, 57, 60, 64), "G": (43, 47, 50, 55, 59, 67), "F": (41, 48, 53, 57, 60, 65), "E": (40, 47, 52, 56, 59, 64), "E7": (40, 47, 50, 56, 59, 64), "Dm": (X, X, 50, 57, 62, 65),
    "C": (X, 48, 52, 55, 60, 64), "C7": (X, 48, 52, 58, 60, 64), "Bm7b5": (X, 47, 53, 57, 62, X), "Em": (40, 47, 52, 55, 59, 64), "D": (X, X, 50, 57, 62, 66), "D7": (X, X, 50, 57, 60, 66), "B7": (X, 47, 51, 57, 59, 66),
    "F#m7b5": (42, X, 52, 57, 60, X), "G7": (43, 47, 50, 55, 59, 65), "Em7": (40, 47, 50, 55, 59, 64)}
ROOTS = {"Am": 33, "G": 31, "G7": 31, "F": 29, "E": 28, "E7": 28, "Dm": 38, "C": 36, "C7": 36, "Bm7b5": 35, "Em": 28, "Em7": 28, "D": 38, "D7": 38, "B7": 35, "F#m7b5": 30}
FIFTH = {"Bm7b5": 6, "F#m7b5": 6}

# ------------------------------------------------------------------------------------------------ rumba catalana
def rumba(s, chords, drums=1., bass=True, organ=False, palmas=1., cong=True, stop=False):
    """ventilador: thumb down, palm on the strings, fingers up, accents 3-3-2, golpe on 2 and 4"""
    nb = len(chords)
    for bar, ch in enumerate(chords):
        o = bar * 4; cs = ch.split("/"); half = len(cs) > 1
        for b, (dv, off) in {"gtrL": (1., 0), "gtrR": (.92, .006)}.items():
            for st in range(16):
                c = SH[cs[1] if half and st >= 8 else cs[0]]; t = o + st / 4 + off
                if st in (4, 12): s.slap(b, t, True)
                elif st in (0, 8): s.strum(b, t, c, .82 * dv if st == 0 else .66 * dv, False, .013)
                elif st in (3, 6, 11, 14): s.strum(b, t, c, .74 * dv if st in (6, 14) else .62 * dv, True, .008)
                elif st in (2, 10) and b == "gtrR": s.slap(b, t)
                elif st in (5, 7, 13, 15) and (b == "gtrL" or st == 15): s.strum(b, t, c, .34 * dv, st % 4 != 1, .007, mute=st in (5, 13))
        for st in range(16):
            t = o + st / 4; v = int(s.r.integers(8))
            if palmas:
                if st in (0, 3, 6, 8, 11, 14): s.put("palmas", palma(v), t, palmas * (1 if st in (0, 6) else .8), -.45)
                if st % 2 == 0: s.put("palmas", palma(v, True), t + .004, palmas * (.55 if st % 4 else .38), .5)
            if drums:
                if st in (0, 6, 8) or (st == 14 and bar % 2): s.put("cajon", cajon("b", v), t, drums * (1 if st == 0 else .72), .05)
                if st in (4, 12): s.put("cajon", cajon("s", v), t, drums, -.05)
                elif st % 2 or st in (10,): s.put("cajon", cajon("g", v), t, drums * s.r.uniform(.35, .8), -.05)
                if bar == nb - 1 and st >= 12: s.put("cajon", cajon("s", v), t + (0 if st % 2 else 0), drums * (.5 + .12 * (st - 12)), .1)
            if cong and drums:
                if st in (6, 7): s.put("conga", conga("o", 196, v % 4), t, .8 if st == 6 else .6, .35)
                if st in (14, 15): s.put("conga", conga("o", 262 if st == 14 else 196, v % 4), t, .75, .35)
                if st in (4,): s.put("conga", conga("s", 262, v % 4), t, .7, .35)
                if st in (0, 2, 8, 10, 12): s.put("conga", conga("m", 262, v % 4), t, .6, .35)
                if st in (0, 8): s.put("guiro", guiro(v % 4), t, .8, -.6)
                if st in (4, 6, 12, 14): s.put("guiro", guiro(v % 4, False), t, .6, -.6)
        if bass:
            R = ROOTS[cs[0]]; N = ROOTS[(chords[(bar + 1) % nb]).split("/")[0]]; R2 = ROOTS[cs[1]] if half else R; f = FIFTH.get(cs[0], 7); up = 12 if R < 33 else 0
            for st, m, d in ((0, R + up, 1.35), (6, (R2 if half else R + (f if R + f + up < 48 else f - 12)) + up * (0 if half and R2 > 32 else 1), 1.3), (12, (R2 if half else R) + up + (12 if R + up < 34 else 0), .42), (14, N + (12 if N < 33 else 0), .5)):
                s.put("bass", bass_pluck(m, round(d * s.spb, 2), .95 if st in (0, 6) else .75, bar % 3), o + st / 4)
        if organ:
            for st in (2, 6, 10, 14): 
                for m in SH[cs[1] if half and st >= 8 else cs[0]][2:]:
                    if m: s.put("organ", organ_(m + 12, .16), o + st / 4, .8 if st in (6, 14) else .6, .3)
def organ_(m, d): return organ(m, d)
def melody(s, bus, text, inst, o=0., vel=.8, p=0., tr=0, leg=.95):
    ev, T = parse(text)
    for t, d, ms, acc in ev:
        for m in ms: s.put(bus, inst(m + tr, round(d * s.spb * leg, 3), min(1., vel + (.18 if acc else 0))), o + t, 1, p)
    return T
def glead(s, bus, text, o=0., vel=.82, tr=0):
    for t, d, ms, acc in parse(text)[0]:
        for k, m in enumerate(ms): s.lead(bus if k == 0 else bus + "2", o + t, m + tr, d, min(1, vel + (.15 if acc else 0) + s.r.uniform(-.06, .04)))
RUMBA_BUS = lambda ir, plate: {"gtrL": dict(lufs=-21.5, verb=(ir, .10)), "gtrR": dict(lufs=-21.5, verb=(ir, .10)), "lead": dict(lufs=-18.5, verb=(plate, .20)), "lead2": dict(lufs=-22, verb=(plate, .2)), "palmas": dict(lufs=-26.5, verb=(ir, .35)),
    "cajon": dict(lufs=-22, verb=(ir, .12)), "conga": dict(lufs=-26, verb=(ir, .18)), "guiro": dict(lufs=-35, verb=(ir, .15)), "bass": dict(lufs=-21.5, fx=lambda x: filt(x, "lp", 2500, order=1)), "organ": dict(lufs=-28, verb=(plate, .22)), "reed": dict(lufs=-20.5, verb=(plate, .22)),
    "voice": dict(lufs=-17.2, verb=(plate, .16), delay=(.75, .25, .10)), "coro": dict(lufs=-20, verb=(ir, .30)), "eh": dict(lufs=-24, verb=(ir, .4))}
def rumba_song(bpm, secs_, finish=None):
    S = {}
    for i, (n, (bars, f)) in enumerate(secs_.items()): s = Sec(bpm, bars, .05, 1.6, 100 + i, .0035); f(s); s.finish_guitars({"gtrL": -.62, "gtrR": .62, "lead": .08, "lead2": -.2}); S[n] = s
    return S
def m_malparit():
    P = ["Am", "G", "F", "E"]; CH = ["Dm", "G", "C", "F", "Bm7b5", "E7", "Am", "E7"]
    L1 = "E5:.5! D5:.25 C5:.25 B4:.5 C5:.5 A4:1! r:.5 A4:.25 B4:.25 | D5:.5! C5:.25 B4:.25 A4:.5 B4:.5 G4:1! r:.5 G4:.25 A4:.25 | C5:.5! B4:.25 A4:.25 G4:.5 A4:.5 F4:1! r:.5 F4:.25 A4:.25 | G#4:.5 B4:.5 E5:.5! D5:.25 C5:.25 B4:1.5 r:.5"
    L2 = "r:.5 A4:.25 C5:.25 E5:.5! A5:.5! G5:.25 F5:.25 E5:.5 r:.5 E5:.5 | r:.5 G4:.25 B4:.25 D5:.5! G5:.5! F5:.25 E5:.25 D5:.5 r:.5 D5:.5 | r:.5 F4:.25 A4:.25 C5:.5! F5:.5! E5:.25 D5:.25 C5:.5 B4:.25 A4:.25 C5:.5 | E4:.25 F4:.25 G#4:.25 A4:.25 B4:.25 C5:.25 D5:.25 E5:.25 F5:.25! E5:.25 D5:.25 C5:.25 B4:.25 A4:.25 G#4:.25 B4:.25"
    L3 = "A4+C5:.5 A4+C5:.25 B4+D5:.25 C5+E5:.5! B4+D5:.25 A4+C5:.25 E5+A5:1! r:1 | G4+B4:.5 G4+B4:.25 A4+C5:.25 B4+D5:.5! A4+C5:.25 G4+B4:.25 D5+G5:1! r:1 | F4+A4:.5 F4+A4:.25 G4+B4:.25 A4+C5:.5! G4+B4:.25 F4+A4:.25 C5+F5:1! E5:.25 D5:.25 C5:.25 A4:.25 | G#4+B4:.5! B4+E5:.5! r:.5 E5:.25 F5:.25 E5:.25 D5:.25 C5:.25 B4:.25 G#4:.5 r:.5"
    fill = "r:1 A4:.25 C5:.25 F5:.5! E5:.25 D5:.25 C5:.5 A4:.5 r:.5"; turn = "r:.5 E4:.25 G#4:.25 B4:.25 D5:.25 F5:.5! E5:.25 D5:.25 C5:.25 B4:.25 A4:.25 G#4:.25 B4:.5"
    def I(s): rumba(s, P, drums=0, bass=False, palmas=.8, cong=False); s.put("cajon", cajon("s", 1), 15.5, .8); s.put("cajon", cajon("s", 2), 15.75, 1); glead(s, "lead", "r:12 E4:.25 F4:.25 G#4:.25 B4:.25 D5:.5! C5:.25 B4:.25 r:2")
    def A(s): rumba(s, P * 2); glead(s, "lead", L1); glead(s, "lead", L2, 16)
    def A2(s): rumba(s, P * 2, organ=True); glead(s, "lead", L3); glead(s, "lead", L2, 16)
    def B(s): rumba(s, CH, organ=True, palmas=1.1); glead(s, "lead", fill, 12, .7); glead(s, "lead", turn, 28, .75)
    def K(s):
        rumba(s, ["Am", "Am"], bass=False, palmas=1.2)
        for b, c in ((8, "F"), (9.5, "F"), (11, "G"), (12, "E"), (13.5, "E")): 
            for g in ("gtrL", "gtrR"): s.strum(g, b, SH[c], .95, False, .02)
            s.put("bass", bass_pluck(ROOTS[c] + 12 if ROOTS[c] < 33 else ROOTS[c], .4, 1, 0), b); s.put("cajon", cajon("b", 1), b); s.put("palmas", palma(3), b)
        for g in ("gtrL", "gtrR"): s.slap(g, 12.9, True); s.slap(g, 14.5, True)
        for st in range(6): s.put("cajon", cajon("s", st), 14.5 + st / 4, .4 + .12 * st)
    def O(s): rumba(s, P[:3] + ["E"], organ=True); glead(s, "lead", L1.split("|")[0] + "|" + L1.split("|")[1] + "|" + L1.split("|")[2] + "| E4:.25 G#4:.25 B4:.25 D5:.25 F5:.25 E5:.25 D5:.25 B4:.25 C5:.25 B4:.25 A4:.25 G#4:.25 B4:.5 G#4:.5")
    def Z(s): 
        for g in ("gtrL", "gtrR"): s.strum(g, 0, SH["Am"], 1, False, .028)
        s.put("bass", bass_pluck(33, 1.6, 1, 0), 0); s.put("cajon", cajon("b", 0), 0); s.put("palmas", palma(1), 0); s.lead("lead", 0.02, 69, 3, .9)
    S = rumba_song(112, dict(I=(4, I), A=(8, A), C=(8, A2), B=(8, B), K=(4, K), O=(4, O), Z=(1, Z)))
    return S, RUMBA_BUS(room(.7, .006, 6000, 11), room(1.7, .02, 6500, 12)), "I A B C B K B O Z", -16
def m_terrassa():
    P = ["C", "Am", "Dm", "G", "C", "Am", "Dm/G", "C"]; Q = ["F", "G", "Em", "Am", "Dm", "G7", "C", "C7"]
    MA = "r:.5 G4:.5 C5:.5 E5:.5! D5:.5 E5:.5 C5:1 | r:.5 A4:.5 C5:.5 E5:.5! D5:.5 C5:.5 A4:1 | r:.5 A4:.5 D5:.5 F5:.5! E5:.5 F5:.5 D5:1 | r:.5 B4:.5 D5:.5 G5:.5! F5:.5 E5:.5 D5:1 | E5:.75! E5:.25 D5:.5 C5:.5 E5:1 G5:1 | A5:.75! G5:.25 E5:.5 D5:.5 C5:1.5 r:.5 | D5:.5 F5:.5 A5:.5! F5:.5 E5:.5 D5:.5 B4:.5 D5:.5 | C5:2 r:2"
    MB = "A5:1! C6:.5 A5:.5 G5:.5 F5:.5 E5:.5 F5:.5 | G5:1! B5:.5 G5:.5 F5:.5 E5:.5 D5:.5 E5:.5 | E5:.5 G5:.5 B5:1! A5:.5 G5:.5 E5:.5 G5:.5 | A5:2! r:.5 E5:.5 G5:.5 A5:.5 | F5:.5 A5:.5! F5:.5 D5:.5 E5:.5 F5:.5 G5:.5 A5:.5 | B5:1! A5:.5 G5:.5 F5:.5 D5:.5 B4:.5 D5:.5 | C5:1 E5:.5 G5:.5 C6:1.5! r:.5 | Bb5:.5! A5:.5 G5:.5 E5:.5 C5:1 r:1"
    rd = lambda m, d, v: reed(m, d, round(v, 2))
    def I(s): rumba(s, ["C", "Am", "Dm", "G"], drums=.8, bass=False, cong=False); melody(s, "reed", "r:12 r:.5 G4:.5 B4:.5 D5:.5 F5:.5 D5:.5 B4:.5 G4:.5", rd, 0, .6, .1)
    def A(s): rumba(s, P, organ=False); melody(s, "reed", MA, rd, 0, .72, .1)
    def B(s): rumba(s, Q, organ=True); glead(s, "lead", MB, tr=-12, vel=.85); melody(s, "reed", MB, rd, 0, .5, -.25)
    def K(s):
        rumba(s, ["F", "G", "Am", "G7"], palmas=1.1, organ=True, cong=True, bass=True); glead(s, "lead", "F4+A4:.5 A4+C5:.5 C5+F5:1! A4+C5:.5 F4+A4:.5 r:1 | G4+B4:.5 B4+D5:.5 D5+G5:1! B4+D5:.5 G4+B4:.5 r:1 | A4+C5:.5 C5+E5:.5 E5+A5:1! C5+E5:.5 A4+C5:.5 r:1 | B4+D5:.5 D5+F5:.5 F5+B5:.5! D5+F5:.5 B4+D5:.5 G4+B4:.5 r:1")
    def Z(s): 
        for g in ("gtrL", "gtrR"): s.strum(g, 0, SH["C"], 1, False, .03)
        s.put("bass", bass_pluck(36, 1.6, 1, 0), 0); s.put("cajon", cajon("b", 0), 0); s.put("reed", pan(sum(reed(m, 1.6, .5) for m in (60, 64, 67, 72)) / 3, .1), 0)
    S = rumba_song(104, dict(I=(4, I), A=(8, A), B=(8, B), K=(4, K), Z=(1, Z)))
    return S, RUMBA_BUS(room(.7, .006, 6000, 11), room(1.5, .02, 6000, 13)), "I A B A K B A Z", -16
def m_terrat():
    P = ["Em", "D", "C", "B7"]; Q = ["Am", "D7", "G", "C", "F#m7b5", "B7", "Em", "Em"]
    MA = "E5:.25 F#5:.25 G5:.5! F#5:.5 E5:.5 B4:1 r:1 | D5:.25 E5:.25 F#5:.5! E5:.5 D5:.5 A4:1 r:1 | C5:.25 D5:.25 E5:.5! D5:.5 C5:.5 G4:.5 A4:.5 C5:.5 E5:.5 | D#5:.5! B4:.5 F#5:.5! D#5:.5 B4:1 r:1 | G5:.5 E5:.5 B5:1! A5:.25 G5:.25 F#5:.5 E5:1 | F#5:.5 D5:.5 A5:1! G5:.25 F#5:.25 E5:.5 D5:1 | E5:.25 F#5:.25 G5:.25 A5:.25 G5:.5! E5:.5 C5:.5 E5:.5 G5:.5 E5:.5 | F#5:.25 G5:.25 F#5:.25 E5:.25 D#5:.25 E5:.25 D#5:.25 C5:.25 B4:1.5! r:.5"
    MB = "C5:.5 C5:.5 E5:1! D5:.5 C5:.5 A4:1 | D5:.5 D5:.5 F#5:1! E5:.5 D5:.5 A4:1 | B4:.5 D5:.5 G5:1.5! F#5:.5 G5:1 | E5:2! r:.5 G4:.5 C5:.5 E5:.5 | A5:1! G5:.5 F#5:.5 E5:1 C5:1 | B4:.5 D#5:.5 F#5:.5 A5:.5! G5:.5 F#5:.5 D#5:1 | E5:2! B4:1 G4:1 | E4:1 r:3"
    og = lambda m, d, v: organ(m, d, (.5, .1, 1, .8, .3, .5), .006) * v
    def I(s): rumba(s, P, drums=1, bass=False, palmas=1.2, cong=True)
    def A(s): rumba(s, P * 2); glead(s, "lead", MA)
    def B(s): rumba(s, Q, organ=False, palmas=1.2); melody(s, "reed", MB, og, 0, .8, .15); melody(s, "reed", MB, og, 0, .5, -.2, -12); glead(s, "lead", "r:28 E5:.25! D5:.25 B4:.25 A4:.25 G4:.25 A4:.25 B4:.25 D5:.25 E5:.5! r:1.5")
    def K(s): rumba(s, ["Em", "Em"], bass=False, palmas=1.3); rumba(s2 := s, ["Em"], drums=0, bass=False, palmas=0, cong=False) if False else None; [s.put("bass", bass_pluck(m, .3, 1, 0), 8 + b) for b, m in ((0, 40), (.75, 40), (1.5, 43), (2, 45), (2.75, 45), (3.5, 46), (4, 47), (4.75, 47), (5.5, 45), (6, 43), (7, 42))]; [s.put("cajon", cajon("b" if i % 3 == 0 else "s" if i % 4 == 2 else "g", i), 8 + i / 4) for i in range(32)]; [s.put("palmas", palma(i % 8), 8 + b) for i, b in enumerate((0, .75, 1.5, 2, 2.75, 3.5, 4, 4.75, 5.5, 6, 6.75, 7.5))]
    def Z(s): 
        for g in ("gtrL", "gtrR"): s.strum(g, 0, SH["Em"], 1, False, .024)
        s.put("bass", bass_pluck(40, 1.6, 1, 0), 0); s.put("cajon", cajon("b", 0), 0); s.put("palmas", palma(2), 0)
    S = rumba_song(122, dict(I=(4, I), A=(8, A), B=(8, B), K=(4, K), Z=(1, Z)))
    return S, RUMBA_BUS(room(.6, .005, 6500, 14), room(1.4, .018, 6500, 15)), "I A B A K B A B Z", -16

# ------------------------------------------------------------------------------------------------ house
def drums4(s, bars, kick_=True, clap=True, ohat=True, shk=True, fill=True, kind="house", hatv=1.):
    for i in range(bars * 16):
        t = i / 4; st = i % 16; v = i % 7; last = fill and i // 16 == bars - 1 and st >= 12
        if kick_ and st % 4 == 0 and not (last and st == 12): s.put("kick", kick(kind), t, 1, 0, 0); s.kicks.append(t * s.spb)
        if clap and st in (4, 12): s.put("clap", snare("clap", v % 3), t, 1, .04, .001)
        if ohat and st % 4 == 2: s.put("hat", hat("o", v % 4), t, .8 * hatv, .18, .001)
        if shk: s.put("shk", shaker(v, st % 4 == 2), t, .8 + .2 * (st % 2), -.35, .002); 
        if ohat and st in (3, 7, 11, 15): s.put("hat", hat("c", v % 4, 8000), t, .35 * hatv * s.r.uniform(.6, 1), .18, .002)
        if last and st % 2 == 1: s.put("clap", snare("rim", v % 3), t, .7, -.2)
HOUSE_BUS = lambda ir, big: {"kick": dict(lufs=-18.5), "clap": dict(lufs=-26, verb=(ir, .22)), "hat": dict(lufs=-30, verb=(ir, .06)), "shk": dict(lufs=-34), "bass": dict(lufs=-21, duck=.72, fx=lambda x: filt(x, "lp", 1800, order=1)), "stab": dict(lufs=-22.5, duck=.45, fx=lambda x: widen(x), verb=(big, .22), delay=(.75, .45, .42)),
    "pad": dict(lufs=-24.5, duck=.7, verb=(big, .3)), "mar": dict(lufs=-22, duck=.25, verb=(big, .28), delay=(.75, .42, .35)), "rho": dict(lufs=-23, duck=.4, verb=(big, .2)), "fx": dict(lufs=-32, verb=(big, .4)), "gtr": dict(lufs=-24.5, duck=.3, verb=(ir, .10)), "str": dict(lufs=-22.5, duck=.5, verb=(big, .35)),
    "lead": dict(lufs=-21, duck=.3, verb=(big, .25), delay=(.75, .35, .25)), "voice": dict(lufs=-20.5, duck=.25, verb=(big, .22), delay=(.75, .4, .35)), "arp": dict(lufs=-24, duck=.5, fx=lambda x: widen(x), verb=(big, .25), delay=(.75, .45, .4))}
def widen(x, a=.011, b=.017): m = x.mean(1); L = np.roll(m, secs(a)); R = np.roll(m, secs(b)); return x + .55 * np.stack([L, -R], 1) + .25 * np.stack([-R, L], 1)
def riser(s, beat, beats, up=True): n = secs(beats * s.spb); e = np.linspace(0, 1, n); e = e ** 2 if up else (1 - e) ** 2.5; r = np.random.default_rng(5); x = np.stack([noise(n, r), noise(n, r)], 1); s.put("fx", sweep_lp(filt(x, "hp", 400), 500 + 9000 * e, 1.5, block=256) * e[:, None], beat, 1, 0, 0)
def m_xamfra():
    V = [(63, 67, 70, 74), (60, 63, 67, 70), (56, 60, 63, 67), (58, 62, 65, 72)]; R = [36, 32, 29, 31]
    M1 = "r:.5 G5:.25 Bb5:.25 r:.25 C6:.25! r:.5 Bb5:.25 G5:.25 r:.5 F5:.25 G5:.25 r:.5 | Eb5:.5! r:.25 F5:.25 G5:.5 r:1 C5:.25 Eb5:.25 F5:.5 r:.5 | r:.5 G5:.25 Bb5:.25 r:.25 C6:.25! r:.5 Eb6:.25 C6:.25 r:.5 Bb5:.25 G5:.25 r:.5 | F5:.5! r:.25 D5:.25 Bb4:.5 r:1 F5:.25 D5:.25 C5:.5 r:.5"
    mr = lambda m, d, v: marimba(m, round(v, 2)); 
    def ba(s, bars):
        for b in range(bars):
            r = R[b % 4]; r += 12 if r < 31 else 0
            for st, iv, d in ((2, 0, .4), (3, 0, .2), (6, 12, .3), (7, 0, .22), (10, 0, .4), (13, 7, .22), (15, 10, .2)): s.put("bass", synbass(r + iv, round(d * s.spb, 3), .9 if st in (2, 10) else .72), b * 4 + st / 4)
    def ch(s, bars, cut=3200, lo=None):
        for b in range(bars):
            c = cut if lo is None else lo + (cut - lo) * b / bars
            for st, d, v in ((0, .3, .9), (3, .15, .7), (6, .15, .8), (11, .2, .7)) if b % 2 == 0 else ((0, .3, .9), (3, .15, .7), (6, .3, .85), (10, .12, .6), (13, .2, .75)): s.put("stab", stab(V[b % 4], round(d * s.spb, 3), round(c, -2), v), b * 4 + st / 4, 1, s.r.uniform(-.25, .25))
    def pd(s, bars, cut=900):
        for b in range(bars): s.put("pad", pad(tuple(x - 12 if i == 0 else x for i, x in enumerate(V[b % 4])), 4 * s.spb, cut, .35, 1.2, b), b * 4, 1, 0, 0)
    def I(s): drums4(s, 8, clap=False); ch(s, 8, 2600, 350); riser(s, 24, 8)
    def A(s): drums4(s, 8); ba(s, 8); ch(s, 8); s.put("fx", crash(), 0, .9)
    def B(s): drums4(s, 8); ba(s, 8); ch(s, 8, 2400); pd(s, 8); melody(s, "mar", M1, mr, 0, .75, -.15); melody(s, "mar", M1, mr, 16, .8, -.15); s.put("fx", crash(1), 0, .9)
    def K(s): drums4(s, 8, kick_=False, clap=False, shk=True, ohat=False, fill=False); pd(s, 8, 1500); melody(s, "mar", M1, mr, 0, .6, .15, -12); riser(s, 16, 16); [s.put("rho", rhodes(m, 3.6 * s.spb, .55), b * 4 + .02 * i, 1, -.3 + .2 * i) for b in range(8) for i, m in enumerate(V[b % 4])]; [s.put("clap", snare("clap", i % 3), 28 + i / 4, .25 + .05 * i) for i in range(16)]
    S = {}
    for i, (n, (b, f)) in enumerate(dict(I=(8, I), A=(8, A), B=(8, B), K=(8, K)).items()): s = Sec(121, b, .1, 2.2, 200 + i, .0015); f(s); S[n] = s
    return S, HOUSE_BUS(room(.5, .004, 7000, 21), room(2.6, .025, 5500, 22)), "I A B K B A B I", -15.5
def m_diagonal():
    G = {"Dm9": (X, X, 57, 60, 65, 69), "G13": (X, X, 57, 59, 65, 69), "Cmaj9": (X, X, 55, 59, 64, 67), "Am7": (X, X, 55, 60, 64, 67), "Fmaj7": (X, X, 57, 60, 64, 69), "Gadd": (X, X, 59, 62, 67, 71), "Em7": (X, X, 55, 59, 62, 67)}; R = {"Dm9": 38, "G13": 31, "Cmaj9": 36, "Am7": 33, "Fmaj7": 29, "Gadd": 31, "Em7": 28}
    P, Q = ["Dm9", "G13", "Cmaj9", "Am7"], ["Fmaj7", "Gadd", "Em7", "Am7"]
    ST = "A5:3 C6:1 | B5:3 A5:1 | G5:2 E5:1 G5:1 | A5:4"; LD = "A5:.75! G5:.75 E5:.5 C5:1 r:1 | B5:.75! A5:.75 G5:.5 D5:1 r:1 | G5:.75! E5:.75 D5:.5 B4:1 r:.5 B4:.5 | C5:.5 D5:.5 E5:.5 G5:.5 A5:1.5! r:.5 | A5:.75! G5:.75 E5:.5 C6:1 r:1 | B5:.75! A5:.75 G5:.5 E5:1 r:.5 D5:.5 | E5:.5 G5:.5 B5:1! A5:.5 G5:.5 E5:1 | A5:3! r:1"
    def ld(m, d, v): n = secs(d + .12); t = np.arange(n) / SR; f = fshift(m) * (1 + .005 * np.sin(2 * np.pi * 5.6 * t) * np.clip((t - .15) / .2, 0, 1)); y = sweep_lp(saw(f, n) + .7 * saw(f * 1.005, n, p0=.3) + .5 * square(f / 2, n), 900 + 3200 * v * np.exp(-t / .3) + 900, 1.2); return y * adsr(n, .008, .3, .75, .1, hold=d) * v * .4
    def gt(s, ch):
        for b, c in enumerate(ch):
            for st in range(16):
                t = b * 4 + st / 4
                if st in (0, 3, 6, 10, 11, 14): s.strum("gtr", t, G[c], .85 if st in (0, 6, 14) else .65, st % 2 == 1, .005, False, .32)
                elif st in (1, 4, 7, 12, 15): s.strum("gtr", t, G[c], .4, st % 2 == 1, .004, True, .3)
                else: s.slap("gtr", t)
    def ba(s, ch):
        for b, c in enumerate(ch):
            r = R[c] + (12 if R[c] < 29 else 0); nx = R[ch[(b + 1) % len(ch)]]; nx += 12 if nx < 29 else 0
            for st, m, d in ((0, r, .45), (2, r + 12, .22), (4, r, .4), (6, r + 12, .22), (7, r + 12, .15), (8, r, .42), (10, r + 12, .22), (11, r + 7, .2), (12, r, .4), (14, r + 12, .2), (15, nx - 1 if nx > r else nx + 2, .2)): s.put("bass", bass_pluck(m, round(d * s.spb, 3), .95 if st % 4 == 0 else .75, st % 3, "pick"), b * 4 + st / 4)
    def rh(s, ch):
        for b, c in enumerate(ch):
            for m in G[c][2:]: s.put("rho", rhodes(m, 1.4 * s.spb, .6), b * 4, 1, -.25); s.put("rho", rhodes(m, .4 * s.spb, .5), b * 4 + 2.5, 1, -.25)
    def st_(s, ch, o=0): [s.put("str", strings(tuple([m] + [m - 12]), round(d * s.spb, 3)), o + t, 1, 0) for t, d, ms, _ in parse(ST)[0] for m in ms]
    dr = lambda s, b, **k: drums4(s, b, kind="disco", **k)
    def I(s): dr(s, 4, clap=False); gt(s, P); riser(s, 8, 8)
    def A(s): dr(s, 8); gt(s, P * 2); ba(s, P * 2); rh(s, P * 2); st_(s, P, 16); s.put("fx", crash(), 0, .8)
    def B(s): dr(s, 8); gt(s, Q * 2); ba(s, Q * 2); rh(s, Q * 2); melody(s, "lead", LD, ld, 0, .8, 0); s.put("fx", crash(1), 0, .8)
    def K(s): dr(s, 8, kick_=False, clap=False, ohat=False, fill=False); rh(s, P * 2); st_(s, P); st_(s, P, 16); [s.put("pad", pad(tuple(G[c][2:]), 4 * s.spb, 1100, .3, 1., b), b * 4) for b, c in enumerate(P * 2)]; riser(s, 16, 16); [s.put("clap", snare("clap", i % 3), 30 + i / 4, .4 + .07 * i) for i in range(8)]; ba(s, []) if False else None
    S = {}
    for i, (n, (b, f)) in enumerate(dict(I=(4, I), A=(8, A), B=(8, B), K=(8, K)).items()): s = Sec(114, b, .06, 2.0, 300 + i, .002); f(s); s.finish_guitars({"gtr": .4}); S[n] = s
    return S, HOUSE_BUS(room(.45, .004, 7000, 23), room(2.2, .02, 6000, 24)), "I A B A K B A I", -15.5
def m_metro():
    V = [(66, 69, 73, 76), (66, 69, 74, 76), (64, 69, 73, 76), (64, 68, 71, 78)]; R = [30, 26, 33, 28]
    LD = "C#6:3 B5:1 | A5:3 F#5:1 | E5:2 A5:1 B5:1 | G#5:3.5 r:.5 | C#6:2 E6:1 C#6:1 | D6:2 A5:2 | C#6:1.5 B5:.5 A5:1 E5:1 | F#5:3 r:1"
    PT = [0, 2, 1, 3, 2, 0, 3, 1, 2, 3, 0, 2, 1, 3, 2, 1]
    def arp(s, bars, lo, hi):
        for b in range(bars):
            for st in range(16): c = lo + (hi - lo) * (b * 16 + st) / (bars * 16); s.put("arp", stab((V[b % 4][PT[st]] + (12 if st in (3, 6, 11) else 0),), .09, round(c, -2), .85 if st in (0, 3, 6, 10) else .6, 2.2), b * 4 + st / 4, 1, .5 * np.sin(st * 1.3))
    def ba(s, bars):
        for b in range(bars):
            r = R[b % 4] + (12 if R[b % 4] < 30 else 0)
            for st in (2, 3, 6, 7, 10, 11, 14, 15): s.put("bass", synbass(r + (12 if st == 15 else 0), round((.24 if st % 2 else .22) * s.spb, 3), .9 if st % 4 == 2 else .68, 420), b * 4 + st / 4)
    def pd(s, bars, cut): [s.put("pad", pad(tuple([V[b % 4][0] - 12] + list(V[b % 4])), 4 * s.spb, cut, .4, 1.4, b), b * 4) for b in range(bars)]
    vb = lambda m, d, v: vibes(m, d, round(v, 2))
    def I(s): drums4(s, 8, clap=False, ohat=False); arp(s, 8, 300, 1500); riser(s, 24, 8)
    def A(s): drums4(s, 8); arp(s, 8, 1300, 2400); ba(s, 8); pd(s, 8, 700); s.put("fx", crash(), 0, .8)
    def B(s): drums4(s, 8); arp(s, 8, 1500, 1800); ba(s, 8); pd(s, 8, 1300); melody(s, "lead", LD, vb, 0, .8, 0, -12); melody(s, "lead", LD, vb, 0, .4, .3); s.put("fx", crash(1), 0, .8)
    def K(s): pd(s, 8, 1700); arp(s, 8, 2200, 500); melody(s, "lead", LD, vb, 0, .7, 0, -12); riser(s, 16, 16); [s.put("clap", snare("clap", i % 3), 24 + i / 4, .1 + .03 * i) for i in range(32)]
    S = {}
    for i, (n, (b, f)) in enumerate(dict(I=(8, I), A=(8, A), B=(8, B), K=(8, K)).items()): s = Sec(123, b, .04, 2.2, 400 + i, .001); f(s); S[n] = s
    return S, HOUSE_BUS(room(.5, .004, 7000, 25), room(3., .03, 5000, 26)), "I A B K B A B I", -15.5

# ------------------------------------------------------------------------------------------------ lo-fi hip hop
def lofi_drums(s, bars, k=(0, 7, 10), k2=(0, 10, 13), g=1., sn=True):
    for b in range(bars):
        for st in (k2 if b % 2 else k): s.put("kick", kick("lofi"), b * 4 + st / 4, g * (1 if st == 0 else .8), 0, .003); s.kicks.append((b * 4 + st / 4) * s.spb)
        for st in range(16):
            t = b * 4 + st / 4; v = int(s.r.integers(6))
            if sn and st in (4, 12): s.put("snare", snare("lofi", v % 3), t + .012, g)
            if sn and (st == 15 and b % 2 or st == 9 and b % 4 == 2): s.put("snare", snare("lofi", v % 3), t, .22 * g)
            if st % 2 == 0: s.put("hat", hat("c", v % 4, 5500), t, g * (.8 if st % 4 == 0 else .55) * s.r.uniform(.7, 1.1), .2)
            elif s.r.random() < .28: s.put("hat", hat("c", v % 4, 5500), t, .3 * g, .2)
            if st == 14 and b % 4 == 3: s.put("hat", hat("o", v % 4, 5500), t, .5 * g, .2)
def dust(x):
    """12 bit sampler feel"""
    y = np.round(np.tanh(x * 1.6) * 512) / 512; return filt(filt(y, "lp", 7800, order=3), "hp", 45)
def wow(x, seed=0, depth=.0011):
    """tape speed variation"""
    n = len(x); t = np.arange(n) / SR; d = SR * depth * (np.sin(2 * np.pi * .55 * t + seed) * 1.5 + .28 * np.sin(2 * np.pi * 6.1 * t)) * np.minimum(1, t / .5); i = np.clip(np.arange(n) - 60 + d, 0, n - 1); return np.stack([np.interp(i, np.arange(n), x[:, c]) for c in range(2)], 1)
def crackle(s, g=1.):
    r = s.r; n = s.N; y = np.stack([noise(n, r), noise(n, r)], 1) * .010; y = filt(y, "bp", (300, 6000)); k = r.poisson(9 * n / SR)
    for _ in range(k): i = int(r.integers(n - 400)); m = int(r.integers(12, 90)); y[i:i + m, int(r.integers(2))] += filt(noise(m, r), "hp", 1200) * np.exp(-np.arange(m) / 14) * r.pareto(2.2) * .05
    s.put("vinyl", np.clip(y, -.6, .6) * fade(np.ones(n), .3, 1.)[:, None], 0, g, 0, 0)
LOFI_BUS = lambda ir, plate: {"kick": dict(lufs=-19.5, fx=dust), "snare": dict(lufs=-24, fx=dust, verb=(ir, .16)), "hat": dict(lufs=-33, fx=dust), "rho": dict(lufs=-20, duck=.32, verb=(plate, .14), fx=lambda x: wow(filt(filt(x, "lp", 5200, order=1), "peak", 1600, q=.7, gain=4))), "bass": dict(lufs=-22, duck=.25, fx=lambda x: filt(x, "lp", 700, order=1)),
    "vib": dict(lufs=-22, verb=(plate, .3), delay=(.75, .35, .18), fx=lambda x: wow(filt(x, "lp", 6000, order=1), 1)), "gtr": dict(lufs=-20.5, verb=(plate, .25), delay=(1.5, .3, .12), fx=lambda x: wow(filt(x, "lp", 5000, order=1), 2, .0008)), "vinyl": dict(lufs=-39), "voice": dict(lufs=-23, verb=(plate, .3), delay=(1., .35, .25), fx=lambda x: filt(filt(x, "lp", 3000), "hp", 350)), "pad": dict(lufs=-28, verb=(plate, .4), duck=.3)}
def lofi_song(bpm, V, R, mel, inst, sw=.26, seed=500, tr=0, walk=((0, 0, 1.6), (7, 0, .4), (10, 7, .9), (15, -1, .22)), k=(0, 7, 10), k2=(0, 10, 13)):
    def ch(s, bars, v=.55):
        for b in range(bars):
            for i, m in enumerate(V[b % len(V)]): s.put("rho", rhodes(m, round(2.3 * s.spb, 2), v), b * 4 + .035 * i, 1, -.3 + .18 * i); s.put("rho", rhodes(m, round(1.2 * s.spb, 2), v * .75), b * 4 + 2.5 + .02 * i, 1, -.3 + .18 * i)
    def ba(s, bars):
        for b in range(bars):
            r = R[b % len(R)]; nx = R[(b + 1) % len(R)]
            for st, iv, d in walk: s.put("bass", bass_pluck((nx + (1 if nx < r else -1)) if iv == -1 else r + iv, round(d * s.spb, 2), .9 if st == 0 else .7, b % 3), b * 4 + st / 4)
    def ml(s, o=0): 
        if inst == "gtr": glead(s, "gtr", mel, o, .62, tr)
        else: melody(s, "vib", mel, lambda m, d, v: vibes(m, d, round(v, 2)), o, .7, .15, tr)
    def I(s): crackle(s); ch(s, 4, .45); s.put("snare", snare("rim", 1), 15, .6); s.put("snare", snare("rim", 2), 15.5, .5)
    def A(s): crackle(s); lofi_drums(s, 8, k, k2); ch(s, 8); ba(s, 8)
    def B(s): crackle(s); lofi_drums(s, 8, k, k2); ch(s, 8, .5); ba(s, 8); ml(s)
    def K(s): crackle(s, 1.3); ch(s, 4, .5); ba(s, 4); lofi_drums(s, 4, (0,), (0, 10), .7, False); [s.put("pad", pad(tuple(V[b % 4]), 4 * s.spb, 900, .5, 1.4, b), b * 4) for b in range(4)]
    def Z(s): crackle(s); [s.put("rho", rhodes(m, 3.6, .5), .05 * i, 1, -.3 + .18 * i) for i, m in enumerate(V[(2 if len(V) > 2 else 0)])]; s.put("bass", bass_pluck(R[2 if len(R) > 2 else 0], 2., .8, 0), 0)
    S = {}
    for i, (n, (b, f)) in enumerate(dict(I=(4, I), A=(8, A), B=(8, B), K=(4, K), Z=(1, Z)).items()): s = Sec(bpm, b, sw, 2.2, seed + i, .006); f(s); s.finish_guitars({"gtr": .12}); S[n] = s
    return S, LOFI_BUS(room(.4, .004, 4500, 31), room(1.6, .02, 4200, 32)), "I A B K B A B Z", -17
def m_pluja(): return lofi_song(76, [(53, 57, 60, 64), (53, 57, 59, 64), (52, 55, 59, 62), (55, 61, 65, 69)], [38, 31, 36, 33],
    "r:1 A4:.5 C5:.5 E5:1! D5:.5 C5:.5 | B4:1.5 r:.5 A4:.5 B4:.5 D5:1 | E5:1! D5:.5 B4:.5 G4:1 r:1 | A4:.5 C#5:.5 F5:1! E5:.5 C#5:.5 r:1 | r:.5 E5:.5 F5:.5! E5:.5 C5:1 A4:1 | B4:.5 D5:.5 E5:1! D5:1 r:1 | G5:1.5! E5:.5 D5:.5 B4:.5 G4:1 | A4:2 r:2", "vib")
def m_bugaderia(): return lofi_song(84, [(56, 60, 63, 67), (56, 60, 61, 65), (55, 61, 65, 72), (55, 60, 63, 70)], [29 + 12, 34, 39, 32],
    "r:.5 C5:.5 Eb5:.5 F5:.5 G5:1! Eb5:.5 C5:.5 | Db5:1! F5:.5 Eb5:.5 C5:1 Bb4:1 | r:.5 Bb4:.5 Db5:.5 F5:.5 Eb5:1! C5:.5 Bb4:.5 | C5:2 r:2 | G5:.5! F5:.5 Eb5:.5 C5:.5 Eb5:2 | F5:.5! Eb5:.5 Db5:.5 Ab4:.5 C5:2 | Bb4:.5 C5:.5 Db5:.5 F5:.5 G5:1! F5:.5 Eb5:.5 | Eb5:1 C5:1 Ab4:1 r:1", "gtr", .22, 520, 0, k=(0, 3, 10), k2=(0, 7, 10))
def m_tres(): return lofi_song(71, [(55, 58, 62, 65), (54, 60, 65, 70), (53, 58, 62, 69), (52, 58, 62, 69)], [39, 38, 31, 36],
    "D5:1.5! F5:.5 G5:1 F5:.5 D5:.5 | C5:.5 Bb4:.5 F#4:1 Bb4:.5 C5:.5 Bb4:1 | A4:.5 Bb4:.5 D5:2! r:1 | E5:1! D5:.5 C5:.5 A4:1 r:1 | r:.5 Bb4:.5 D5:.5 F5:.5 A5:1! G5:.5 F5:.5 | F#5:.5 F5:.5 D5:.5 C5:.5 Bb4:1 r:1 | G4:.5 Bb4:.5 D5:.5 F5:.5 A5:1.5! G5:.5 | G5:.5 E5:.5 D5:.5 C5:.5 D5:1 r:1", "vib", .3, 540, 0, k=(0, 6, 11), k2=(0, 10))

SONGS = {  # file: (station, title, bpm, function)
    "rambla1": ("rambla", "Malparit (la rumba)", 112, m_malparit), "rambla2": ("rambla", "Terrassa amb ombra", 104, m_terrassa), "rambla3": ("rambla", "Festa al terrat", 122, m_terrat),
    "eixample1": ("eixample", "Xamfrà", 121, m_xamfra), "eixample2": ("eixample", "Sol ponent a la Diagonal", 114, m_diagonal), "eixample3": ("eixample", "Últim metro", 123, m_metro),
    "raval1": ("raval", "Pluja a la persiana", 76, m_pluja), "raval2": ("raval", "Bugaderia 24 hores", 84, m_bugaderia), "raval3": ("raval", "Tres del matí", 71, m_tres)}
GAP, HEAD = .12, .25
def build(name, keep=True):
    st, title, bpm, fn = SONGS[name]; t0 = time.time(); S, buses, form, lv = fn()
    try:
        import voices_sing; voices_sing.apply(name, S)
    except ImportError: pass
    out, rep = mix(S, buses, lv); marker = np.zeros((secs(HEAD), 2)); marker[secs(.05):secs(.05) + 3] = .8; parts = [marker]; idx = {}; pos = len(marker)
    for n, x in out.items():
        x = fade(x, 0, .35); idx[n] = [round(pos / SR, 5), round(S[n].L / SR, 5), round(len(x) / SR, 5)]; parts += [x, np.zeros((secs(GAP), 2))]; pos += len(x) + secs(GAP)
    y = np.concatenate(parts); BUILD.mkdir(parents=True, exist_ok=True); wav(BUILD / f"{name}.wav", y); D = sum(idx[c][1] for c in form.split())
    meta = dict(station=st, title=title, bpm=bpm, file=f"{name}.m4a", form=form.split(), sections=idx, marker=.05, duration=round(D, 1)); (BUILD / f"{name}.json").write_text(json.dumps(meta, ensure_ascii=False))
    print(f"{name}: {pos / SR:.0f} s of sound, plays {D:.0f} s, {time.time() - t0:.0f} s to render, raw bus LUFS {rep}", flush=True); return y, meta
# measured against the usual slope of mixed music (about -4 dB per octave): the middle was 5 dB low
EQ = {"rambla": "equalizer=f=1400:t=q:w=0.55:g=4,highshelf=f=6000:g=1.5", "eixample": "equalizer=f=1500:t=q:w=0.55:g=3.5,lowshelf=f=65:g=-4,highshelf=f=2600:g=2", "raval": "equalizer=f=1400:t=q:w=0.5:g=4.5,lowshelf=f=60:g=-2"} # and a laptop speaker plays nothing under 150 Hz
def encode(kbps=64):
    """all rendered songs -> public/assets/audio/*.m4a and one radio.json"""
    OUT.mkdir(parents=True, exist_ok=True); L = []; tot = 0
    for n in SONGS:
        m = json.loads((BUILD / f"{n}.json").read_text()); ff("-i", BUILD / f"{n}.wav", "-af", EQ[m["station"]] + ",alimiter=limit=0.89:level=false:attack=4:release=60", "-c:a", "aac_at", "-b:a", f"{kbps}k", "-movflags", "+faststart", OUT / f"{n}.m4a"); m["id"] = n; L.append(m); tot += (OUT / f"{n}.m4a").stat().st_size
    (OUT / "radio.json").write_text(json.dumps({"songs": L}, ensure_ascii=False, separators=(",", ":"))); print(f"{len(L)} songs, {tot / 1e6:.2f} MB, {sum(m['duration'] for m in L) / 60:.1f} minutes of programme")
if __name__ == "__main__":
    a = [x for x in sys.argv[1:] if not x.startswith("-")]
    if "--encode" not in sys.argv or a:
        for n in a or SONGS: build(n)
    encode()
