"""The bridges over the Douro that carry a road. Their arches, pillars and girders follow photographs; the places of the
pillars are those of OpenStreetMap. The road itself comes from road_sheets.py."""
import math
import numpy as np
from bridge_kit import CONCRETE, DECK, DIM, IRON, LIGHT, MARKING, OUTSIDE, PALE, RAIL, SHADE, STONE, Bridge
from model_kit import FINE, FLOODLIT, GILDED
from rail_bridges import maria_pia, sao_joao


def arrabida(b):
    """Two ribs of concrete, 270 m long, that carry the road on slender columns. A pair of towers stands at each end."""
    south, north, spring, crown = -87.0, 181.0, 5.5, 2.6   # crown: how thick the ribs are in the middle
    centre, half = (south + north) / 2, (north - south) / 2
    top = b.deck(centre) - DECK - .5
    k = lambda s: ((s - centre) / half) ** 2
    under = lambda s: spring + (top - crown - spring) * (1 - k(s))
    over = lambda s: under(s) + crown + 1.6 * k(s)
    n, wide, apart = 36, 3.3, 7.3
    beams = (-10.4, -7.3, -4.2, 4.2, 7.3, 10.4)
    b.roads.light = FLOODLIT
    for m in (-1, 1):
        ring = lambda s: [(s, b.middle(s)[0] + m * apart + e * wide, f(s)) for e, f in ((-1, over), (1, over), (1, under), (-1, under))]
        b.loft([ring(south + 2 * half * i / n) for i in range(n + 1)], (CONCRETE, CONCRETE, SHADE, CONCRETE))
    stations = [centre + half * v for v in (-.86, -.7, -.54, -.38, .38, .54, .7, .86)]
    for s in stations + [centre + half * v for v in (-.22, 0, .22)]:   # between the two ribs
        mid, y = b.middle(s)[0], (under(s) + over(s)) / 2
        b.box(s - .5, s + .5, mid - apart + wide - .1, mid + apart - wide + .1, y - .7, y + .7)
    for s, t in zip(stations, stations[1:]):
        if t - s < 30:
            for m in (-1, 1):
                b.bar((s, b.middle(s)[0] - m * (apart - wide), under(s) + 1), (t, b.middle(t)[0] + m * (apart - wide), under(t) + 1), .8, CONCRETE)
    def row(s, feet):
        """Four columns with a beam across."""
        (mid, wide_), y = b.middle(s), b.deck(s) - DECK
        if y - 1.1 - max(feet(o) for o in (-9.4, 9.4)) > .6:
            for o in (-9.4, -5.2, 5.2, 9.4):
                b.shaft(s, mid + o, [(feet(o), .5, .5), (y - 1, .45, .45)], CONCRETE, 4)
        b.box(s - .6, s + .6, mid - wide_ + 1.2, mid + wide_ - 1.2, y - 1.1, y + .05)
    for s in stations:
        row(s, lambda o: over(s) - .4)
    # on the banks the columns stand closer to each other
    banks = []
    for m, s, last in ((-1, south - 18, -160), (1, north + 14, 228)):
        while m * (last - s) > 0:
            t = next((v for v in (s, s - 2, s + 2, s - 4, s + 4, s - 6, s + 6) if b.free(v, b.middle(v)[0], .8, 10.5, b.deck(v) - 2)), None)
            ground = lambda o: b.ground(t, b.middle(t)[0] + o)
            if t is not None and b.deck(t) - max(ground(o) for o in (-9.4, 0, 9.4)) > 4.5:
                row(t, ground)
                banks.append(t)
            s += m * 14
    first, last = min(banks + [south]), max(banks + [north])
    cuts = np.linspace(first, last, 25)
    for o in beams:   # along the bridge, under the road
        b.loft([[(s, b.middle(s)[0] + o + e * .35, b.deck(s) - DECK - d) for e, d in ((-1, -.05), (1, -.05), (1, .85), (-1, .85))] for s in cuts], (CONCRETE, CONCRETE, SHADE, CONCRETE))
    for s in (south - 2.5, north + 2.5):
        mid, wide_ = b.middle(s)
        low = min(b.ground(s, mid + o) for o in (-15, -7, 7, 15))
        for m in (-1, 1):   # the feet of the ribs, and the towers with their two edges and a darker middle
            b.shaft(s, mid + m * apart, [(low, 5, 4.6), (spring - 1, 4.4, 4.2), (spring + 3.6, 3.4, 3.9)], CONCRETE, 4)
            o, y = mid + m * (wide_ + 2.4), b.deck(s)
            for e in (-1, 1):
                b.shaft(s + e * 2.9, o, [(low, 1.5, 1.7), (y + 8.6, 1.3, 1.5)], LIGHT, 4)
            b.box(s - 2, s + 2, o - 1.1, o + 1.1, low, y + 7.8, SHADE)
            b.foot(s, o, 4.6, 2.1)
            b.box(s - 4.6, s + 4.6, o - 1.9, o + 1.9, y + 8.4, y + 9.2, LIGHT)
            b.box(s - 3.4, s + 3.4, *sorted((mid + m * (wide_ - .3), o - m * 1.2)), y - DECK, y)
    b.roads.light = OUTSIDE
    b.low, b.high = first, last


def infante(b):
    """A deep, straight deck on a thin and very flat arch made of straight pieces, 272 m long. In the middle the two are one."""
    deep, thick, rise = 4.5, 1.5, 20.0
    south, north = -141.0, 119.0     # where the arch meets the cliffs
    centre, half = (south + north) / 2, (north - south) / 2
    crown = b.deck(centre) - deep - thick + .3
    arch = lambda s: crown - rise * max(0, (s - centre) ** 2 - 35 ** 2) / (half ** 2 - 35 ** 2)
    wide = lambda s: 5 + 4 * max(0, abs(s - centre) - 35) / (half - 35)   # half the width of the arch, which grows towards its feet
    b.roads.light = FLOODLIT
    def room(k):   # no road passes close below this piece of the box
        s = (k + .5) * 20.5
        (side, w), low = b.middle(s), b.deck(s) - deep
        return b.free(s, side, 10.25, w - 1, low + deep - 2, low - 4.5)
    box = [k for k in range(-9, 9) if room(k)]
    def ring(s):   # narrower at the bottom
        (side, w), y = b.middle(s), b.deck(s)
        return [(s, side + e * v, y - d) for e, v, d in ((-1, w - .1, DECK), (1, w - .1, DECK), (1, w - .1, DECK + .5), (1, w - 3.2, DECK + 1.1), (1, w - 4.4, deep), (-1, w - 4.4, deep), (-1, w - 3.2, DECK + 1.1), (-1, w - .1, DECK + .5))]
    for k in box:
        b.loft([ring(k * 20.5), ring((k + 1) * 20.5)], (LIGHT, LIGHT, DIM, LIGHT, DIM, LIGHT, DIM, LIGHT), False)
        for v in (k, k + 1):
            if v - (v == k) not in box or v not in box:
                r = ring(v * 20.5)
                b.quad(r[0], r[1], r[2], r[7], LIGHT)
                b.quad(r[7], r[2], r[3], r[6], LIGHT)
                b.quad(r[6], r[3], r[4], r[5], LIGHT)
    bends = [south, centre - 105, centre - 70, centre - 35, centre, centre + 35, centre + 70, centre + 105, north]
    b.loft([[(s, b.middle(s)[0] + e * wide(s), arch(s) + d) for e, d in ((-1, thick), (1, thick), (1, 0), (-1, 0))] for s in bends], (LIGHT, LIGHT, DIM, LIGHT))
    for s in (centre - 105, centre - 70, centre + 70, centre + 105):   # walls, as wide as the arch at the bottom
        b.shaft(s, b.middle(s)[0], [(arch(s) + thick - .3, 1.1, wide(s) - .4), (b.deck(s) - deep + .1, .9, 5.4)], LIGHT, 4)
    for s in (south, north):
        side, m = b.middle(s)[0], 1 if s > centre else -1
        t = b.spot(s + m * 1.5, side, 3.4, 10, 9, 8)
        if t is None:
            t = s + m * 1.5
            print('no room for the foot of', b.name, 'at', [round(v) for v in b.at(t, side, 0)])
        low = min(b.ground(t + e * 3, side + o) for e in (-1, 1) for o in (-9, 0, 9))
        b.shaft(t, side, [(low, 4.2, 10.4), (arch(s) + thick + .9, 3.2, 9.6)], LIGHT, 4)
        b.shaft(t + m * .8, side, [(arch(s) + thick + .5, 1.5, 9), (b.deck(t) - deep + .1, 1.1, 5.4)], LIGHT, 4)
    b.roads.light = OUTSIDE
    b.low, b.high = -147, 147


def freixo(b):
    """Two long bridges side by side. Below each road is a box of light concrete, deepest above its round pillars."""
    places = [-255, -138.2, 11.7, 121.7, 225, 325]
    islets = {-138.2: (3, 16), 11.7: (6.5, 16), 121.7: (4, 21)}   # the map has land around these pillars: its middle, and half its width
    piers = []
    for p in places:
        t = next((v for v in sorted(np.arange(-14, 15) + p, key=lambda v: abs(v - p)) if all(b.free(v, b.lane(k, v)[0], 1.8, 1.8, b.deck(v) - 3) for k in (0, 1))), None)
        if t is not None and min(b.deck(t) - b.ground(t, b.lane(k, t)[0]) for k in (0, 1)) > 7:
            piers.append(float(t))
    print('pillars of', b.name, 'at', [round(p) for p in piers])
    def deep(s):
        """How far the box reaches below the road."""
        a = max((p for p in piers if p <= s), default=piers[0] - 60)
        c = min((p for p in piers if p > s), default=piers[-1] + 60)
        x = abs(2 * (s - a) / (c - a) - 1)
        return 2.3 + (c - a) / 150 * 2.7 * x ** 2.4
    cuts = [piers[0] - 25] + [a + (c - a) * i / 10 for a, c in zip(piers, piers[1:]) for i in range(10)] + [piers[-1], piers[-1] + 25]
    for k in (0, 1):
        def ring(s):
            (side, w), y = b.lane(k, s), b.deck(s) - DECK
            w = min(w, 7.8) - .1
            return [(s, side + e * v, y - d) for e, v, d in ((-1, w, 0), (1, w, 0), (1, w, .3), (1, w * .62, .9), (1, w * .5, deep(s)), (-1, w * .5, deep(s)), (-1, w * .62, .9), (-1, w, .3))]
        b.loft([ring(s) for s in cuts], (LIGHT, LIGHT, DIM, LIGHT, DIM, LIGHT, DIM, LIGHT))
        for s, t in zip(cuts, cuts[1:]):
            b.hangs(s, t, b.lane(k, s)[0], 8, b.deck(s) - DECK - max(deep(s), deep(t)))
        for p in piers:
            side = b.lane(k, p)[0]
            b.shaft(p, side, [(b.ground(p, side), 1.6, 1.6), (b.deck(p) - DECK - deep(p) + .2, 1.45, 1.45)], LIGHT, 12)
    for p, (side, wide) in islets.items():   # the low blocks in the water that carry a pair of pillars
        b.shaft(p, side, [(-4, 6, wide + .4), (.5, 5.8, wide)], SHADE, 4)
    b.low, b.high = piers[0] - 25, piers[-1] + 25


def luis(b):
    """Dom Luís I: an iron arch that gets deeper towards its feet. The upper road lies on a long girder of thin iron on
    top of it, the lower one hangs from it, and stone gates stand at both ends of the lower road."""
    half, n, girder = 86.0, 22, 3.0
    crown = b.deck(0) - DECK - girder - .1
    inner = lambda s: crown - 5.2 - (crown - 4.2) * (s / half) ** 2
    outer = lambda s: crown - (crown - 15.5) * abs(s / half) ** 2.1
    lean = lambda y: 7.4 - .085 * y   # the two sides of the arch lean towards each other
    low = Bridge(b.roads, 'Ponte Luiz I (tabuleiro inferior)')
    road = lambda s: low.deck(low.place(b.at(s, 0, 0)[::2])[0]) if low.found else 5.2
    b.roads.light = GILDED
    for m in (-1, 1):
        p = lambda s, f: (s, m * lean(f(s)), f(s))
        for k in range(n):
            s, t = (half * (2 * i / n - 1) for i in (k, k + 1))
            b.bar(p(s, inner), p(t, inner), 1.0)
            b.bar(p(s, outer), p(t, outer), 1.0)
            b.bar(p(s, inner), p(s, outer), .5)
            b.bar(p(s, outer), p(t, inner), .36)
            b.bar(p(s, inner), p(t, outer), .36)
        b.bar(p(half, inner), p(half, outer), .5)
    for k in range(n + 1):   # across, between the two sides, high enough above the lower road
        s, t = (half * (2 * i / n - 1) for i in (k, k + 1))
        for f in (inner, outer):
            if f(s) > road(s) + 6:
                b.bar((s, -lean(f(s)), f(s)), (s, lean(f(s)), f(s)), .4)
                if k < n and f(t) > road(t) + 6:
                    for m in (-1, 1):
                        b.bar((s, -m * lean(f(s)), f(s)), (t, m * lean(f(t)), f(t)), .26)

    for m in (-1, 1):
        for k, floors in ((.52, 1), (.78, 2)):   # on the arch
            s = m * k * half
            y = outer(s)
            b.tower(s, y, b.deck(s) - DECK - girder, (1.3, 1.1), (lean(y), 3.7), floors)
        for s in (m * 15.6, m * 46.8):   # hangers, in pairs with crosses between them
            y, z = road(s) - .6, inner(s)
            for side in (-1, 1):
                b.bar((s, side * 6.2, y), (s, side * lean(z), z), .4)
            c = [road(s) + 6.2 + (z - road(s) - 6.2) * k / 3 for k in range(4)] if z > road(s) + 12 else [z - 5, z]
            w = lambda v: 6.2 + (lean(z) - 6.2) * (v - y) / (z - y)
            for v, u in zip(c, c[1:]):
                b.bar((s, -w(v), v), (s, w(u), u), .22)
                b.bar((s, w(v), v), (s, -w(u), u), .22)
                b.bar((s, -w(v), v), (s, w(v), v), .3)
        # the gate over the lower road, with the tallest of the towers on top
        b.roads.light = FLOODLIT
        mid = b.place(low.at(low.place(b.at(m * 91, 0, 0)[::2])[0], 0, 0)[::2])[1] if low.found else 0   # above the lower road, not the upper one
        far, top = 8.7, 13.6
        sides = mid - far, mid + far
        found = [b.spot(m * 91, side, 1.9, 1.4, 9, 14) for side in sides]
        for side, s in zip(sides, found):
            if s is None:
                print('no room for a pier of', b.name, 'at', [round(v) for v in b.at(m * 91, side, 0)])
            else:
                b.column(s, side, b.ground(s, side), 11.4, 1.9, 1.4, STONE, .3)
                b.column(s, side, 3.2, 3.7, 2.15, 1.65, PALE)
        if None in found:
            b.roads.light = GILDED
            continue
        s0, s1 = found
        at = lambda k, w, y: (s0 + (s1 - s0) * (w + far) / 2 / far + k * 1.9, w + mid, y)   # the two piers can be at different places
        inner_, outer_ = far - 1.4, far + 1.4
        curve = [(inner_ * math.cos(math.pi * k / 10), 8.4 + 3.3 * math.sin(math.pi * k / 10)) for k in range(11)]
        for (w0, y0), (w1, y1) in zip(curve, curve[1:]):
            b.quad(at(-1, w0, y0), at(1, w0, y0), at(1, w1, y1), at(-1, w1, y1), PALE)
            for k in (-1, 1):
                b.quad(at(k, w0, y0), at(k, w1, y1), at(k, w1, top), at(k, w0, top), STONE)
        for w in (-1, 1):   # above the piers, and a ledge around the top
            for k in (-1, 1):
                b.quad(at(k, w * inner_, 8.4), at(k, w * outer_, 8.4), at(k, w * outer_, top), at(k, w * inner_, top), STONE)
            b.quad(at(-1, w * outer_, 8.4), at(1, w * outer_, 8.4), at(1, w * outer_, top), at(-1, w * outer_, top), STONE)
        for y0, y1, e in ((top - .1, top + .7, 1.25), (10.9, 11.3, 1.1)):
            wide = outer_ + 2 * (e - 1)
            ring = [at(-e, -wide, 0), at(e, -wide, 0), at(e, wide, 0), at(-e, wide, 0)]
            for q, r in zip(ring, ring[1:] + ring[:1]):
                b.quad((*q[:2], y0), (*r[:2], y0), (*r[:2], y1), (*q[:2], y1), PALE)
            for y in (y0, y1) if y1 > top else ():
                b.quad(*((*q[:2], y) for q in ring), PALE)
        s, b.roads.light = (s0 + s1) / 2, GILDED
        b.tower(s, top + .7, b.deck(s) - DECK - girder, (2.6, 1.7), (7.2, 3.7), 3)
        # one more on the bank
        for t in sorted(np.arange(112, 136, 1.5), key=lambda t: abs(t - 122)):
            feet = [b.ground(m * t + a * 3, w * 6.8) + 1 for a in (-1, 1) for w in (-1, 1)]
            if b.free(m * t, 0, 3.6, 7.6, b.deck(m * t) - 6) and b.deck(m * t) - max(feet) > 14:
                y, b.roads.light = min(feet) - 1, FLOODLIT
                for a in (-1, 1):
                    for w in (-1, 1):
                        b.column(m * t + a * 3, w * 6.8, y, max(feet) + 1.2, .8, .8, STONE, .2)
                b.roads.light = GILDED
                b.tower(m * t, max(feet) + 1.1, b.deck(m * t) - DECK - girder, (3, 1.7), (6.8, 3.7), 3)
                break
        else:
            t = 92
        if m < 0:
            b.low = -t - 6
        else:
            b.high = t + 6

    # the girder below the upper road, as far as there is room for it
    step = 3.2
    def room(s):
        y = b.deck(s) - DECK
        return all(b.ground(s, w) + 1 < y - girder - .6 for w in (-3.7, 3.7)) and b.free(s, 0, step / 2, 3.9, y - 1, y - girder - 4.5)
    k0, k1 = (next((k for k in range(0, 70) if not room(m * (k + .5) * step)), 70) for m in (-1, 1))
    for k in range(-k0, k1):
        s, t = k * step, (k + 1) * step
        y, z = b.deck(s) - DECK, b.deck(t) - DECK
        for side in (-3.7, 3.7):
            b.roads.light = GILDED
            b.beam(s, t, side, y - girder, y - girder + .35, z - girder, z - girder + .35, .3, colour=IRON)
            b.beam(s, t, side, y - .45, y - .02, z - .45, z - .02, .25, colour=IRON)
            b.roads.light = GILDED + FINE
            b.lattice(side, s, t, y - girder + .3, y - .4, z - girder + .3, z - .4, .24)
        if not k % 2:
            b.bar((s, -3.7, y - girder + .15), (s, 3.7, y - girder + .15), .25)
    # and those on both sides of the lower one
    for k in range(round(-84 / step), round(84 / step)):
        s, t = k * step, (k + 1) * step
        y, z = road(s), road(t)
        for side in (-6.2, 6.2):
            b.roads.light = GILDED
            b.beam(s, t, side, y - 1.25, y - .95, z - 1.25, z - .95, .2, colour=IRON)
            b.beam(s, t, side, y + 1.15, y + 1.35, z + 1.15, z + 1.35, .16, colour=IRON)
            b.roads.light = GILDED + FINE
            b.lattice(side, s, t, y - .95, y + 1.15, z - .95, z + 1.15, .16)
    b.roads.light = MARKING
    for s in range(-190, 200, 15):   # metro rails, drawn like the lines on a road
        for o in (-2.45, -1.0, 1.0, 2.45):
            y0, y1 = b.deck(s) + .03, b.deck(s + 15) + .03
            b.quad((s, o - .04, y0), (s + 15, o - .04, y1), (s + 15, o + .04, y1), (s, o + .04, y0), RAIL)
    b.roads.light = OUTSIDE


def build_bridges(roads):
    """Builds the bridges. Returns where each one crosses the river: the middle, the direction, and how far each way. The
    road needs no other pillars there."""
    spans = {}
    for name, shape in (('Ponte da Arrábida', arrabida), ('Ponte Infante Dom Henrique', infante), ('Ponte Luiz I (tabuleiro superior)', luis), ('Ponte do Freixo', freixo)):
        b = Bridge(roads, name)
        if b.found:
            shape(b)
            spans[name] = (b.x, b.z), (b.dx, b.dz), b.low - 4, b.high + 4
    if 'Ponte Luiz I (tabuleiro superior)' in spans:   # both roads hang from the same arch
        spans['Ponte Luiz I (tabuleiro inferior)'] = spans['Ponte Luiz I (tabuleiro superior)']
    # the two halves of the bridge at the harbour hang from their frames (see landmarks_matosinhos.py)
    spans['Ponte Móvel de Leça'] = (-4860, -2905), (-.665, -.747), -54, 54
    maria_pia(roads)
    sao_joao(roads)
    return spans
