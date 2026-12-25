"""Real dimensions and driving data of every traffic model. Lengths in metres, masses in kg."""
from materials import L
# parts of four-wheelers: 1 FL, 2 FR, 3 rear pair, 4 second rear pair, 5 rear section (articulated), 6 wheels of the rear section
# parts of two-wheelers: 1 fork and handlebar, 2 front wheel, 3 rear wheel
def car(l, w, h, wb, zf, R, tw, tr, mass, kind='car', **k):
    """zf: z of the front axle, tr: half track"""
    zr = zf - wb; s = lambda x: [x, R, zf, 1]
    return dict(kind=kind, length=l, width=w, height=h, wheelbase=wb, wheelR=R, tyreW=tw / 2, mass=mass, rearAxle=-zr, zf=zf, zr=zr, tr=tr,
        parts={1: dict(p=[tr, R, zf], spin=1, s=s(tr)), 2: dict(p=[-tr, R, zf], spin=1, s=s(-tr)), 3: dict(p=[0, R, zr], spin=1)}, **k)
def moto(l, w, h, wb, zf, Rf, Rr, tilt, sp, mass, **k):
    zr = zf - wb
    return dict(kind='moto', length=l, width=w, height=h, wheelbase=wb, wheelR=Rf, tyreW=.05, mass=mass, rearAxle=-zr, zf=zf, zr=zr, tilt=tilt, Rr=Rr, plate=1, maxSteer=.6, tr=0,
        parts={1: dict(p=[0, 0, 0], spin=0, s=[*sp, 1]), 2: dict(p=[0, Rf, zf], spin=1, s=[*sp, 1]), 3: dict(p=[0, Rr, zr], spin=round(Rf / Rr, 4))}, **k)
T = dict(
    hatch=car(4.06, 1.78, 1.45, 2.56, 1.25, .312, .205, .765, 1150, driver=[.36, 1.0, -.10]),
    mini=car(3.62, 1.65, 1.50, 2.33, 1.10, .292, .185, .705, 980, driver=[.33, 1.02, -.05]),
    sedan=car(4.68, 1.83, 1.45, 2.72, 1.42, .325, .215, .785, 1450, driver=[.37, .98, .05]),
    suv=car(4.42, 1.84, 1.63, 2.65, 1.32, .345, .225, .790, 1480, driver=[.38, 1.15, .0]),
    taxi=car(4.68, 1.83, 1.45, 2.72, 1.42, .325, .215, .785, 1500, driver=[.37, .98, .05], free=1, colors=dict(a=0x121314, am=0, b=0xeda600, bm=0, free=1)),
    guardia=car(4.42, 1.84, 1.78, 2.65, 1.32, .345, .225, .790, 1600, driver=[.38, 1.15, .0], siren=1, colors=dict(a=0xe4e6e6, am=0, b=0x14224d, bm=0)),
    van=car(5.55, 2.02, 2.52, 3.45, 1.80, .345, .225, .86, 2300, 'van', driver=[.45, 1.65, 1.35], colors=dict(a=0xe2e3e1, am=0, b=0x55585b, bm=0)),
    truck=car(6.60, 2.20, 3.15, 3.55, 2.20, .37, .215, .87, 3500, 'truck', maxSteer=.7, driver=[.5, 1.75, 2.0], colors=dict(a=0xe2e3e1, am=0, b=0xe9eae8, bm=0)),
    butane=car(6.90, 2.20, 2.75, 3.80, 2.35, .37, .215, .87, 6500, 'truck', maxSteer=.7, driver=[.5, 1.75, 2.15], colors=dict(a=0xd2520f, am=0, b=0x55585b, bm=0)),
    garbage=car(8.60, 2.50, 3.45, 4.10, 3.00, .50, .29, 1.03, 16000, 'truck', maxSteer=.7, driver=[.6, 2.1, 3.3], colors=dict(a=0x2d6b45, am=0, b=0xd9a90a, bm=0)),
    bus=car(12.0, 2.55, 3.25, 5.95, 3.25, .48, .28, 1.07, 13000, 'bus', maxSteer=.75, led=1, driver=[.75, 1.9, 4.9], colors=dict(a=0xa50e19, am=0, b=0xdededa, bm=0)),
    scooter=moto(2.05, .76, 1.36, 1.47, .72, .335, .325, 25, [0, .80, .42], 135, driver=[0, .80, -.22]),
    vespa=moto(1.82, .70, 1.12, 1.29, .64, .258, .258, 26, [0, .75, .40], 110, driver=[0, .79, -.20]),
    naked=moto(2.09, .78, 1.10, 1.41, .71, .300, .310, 24.5, [0, .85, .38], 188, driver=[0, .81, -.22]),
    moped=moto(1.90, .70, 1.32, 1.33, .66, .270, .270, 26, [0, .78, .42], 98, driver=[0, .78, -.15]),
    pizza=moto(1.95, .70, 1.42, 1.33, .66, .270, .270, 26, [0, .78, .42], 112, driver=[0, .78, -.15], colors=dict(a=0xb3141c, am=0, b=0xb3141c, bm=0)),
    guardiamoto=moto(2.14, .86, 1.45, 1.45, .74, .305, .315, 25, [0, .85, .38], 265, driver=[0, .82, -.24], siren=1, colors=dict(a=0xe4e6e6, am=0, b=0x14224d, bm=0)),
)
TARGET = dict(car=(15000, 2500, 330), van=(13000, 2400, 330), truck=(13500, 2900, 330), bus=(19000, 3400, 340), moto=(9000, 1500, 480), tram=(12000, 2000, 260))
