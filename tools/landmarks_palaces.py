"""Palaces and other large houses: the Paço Episcopal, the Palácio das Cardosas, the garage of O Comércio do Porto, the
museum Soares dos Reis, the Casa Andresen in the botanical garden, the faculty of architecture and the Tram Museum.
See landmarks.py.

Coats of arms, signs and the letters on the garage and on the Tram Museum are left out. Plain blocks or an empty field
stand in their place.
"""
import math
from model_kit import (DARK, FINE, PANE, SLATE, TILE_ROOF, UNLIT, ZINC, Hole, Lifted, Model, Side, between, crown, grown, rectangle, regular, row)
from landmarks_baixa import curved_gable, disc
from landmarks_north import loop
from landmarks_town import facing, hip, rounded, side_at

GRANITE, WARM, SOOT, LIGHTER, LIME = '#b3a892', '#c2b596', '#a69a86', '#cfc4ae', '#f1ece0'


def ridged(m, quad, v, rise, colour=TILE_ROOF, over=.5):
    """A roof with four slopes over any shape with four corners. Its ridge runs along the longer side."""
    if math.dist(quad[0], quad[1]) + math.dist(quad[2], quad[3]) > math.dist(quad[1], quad[2]) + math.dist(quad[3], quad[0]):
        quad = quad[1:] + quad[:1]
    a, b, c, d = quad   # a-b and c-d are the short ends
    p, q = (((e[0] + f[0]) / 2, (e[1] + f[1]) / 2) for e, f in ((a, b), (c, d)))
    k = min(.45, math.dist(a, b) / 2 / math.dist(p, q))
    m.roof(quad, v, [tuple(s[i] + (t[i] - s[i]) * k for i in (0, 1)) for s, t in ((p, q), (q, p))], rise, colour, over)


def returned(side, s0, s1, v0, v1, d, colour=None):
    """The two narrow sides and the top of a part of a wall that stands d metres in front of the rest."""
    c = colour or side.model.stone
    for s in (s0, s1):
        side.quad((s, v0, 0), (s, v0, d), (s, v1, d), (s, v1, 0), c)
    side.quad((s0, v1, 0), (s1, v1, 0), (s1, v1, d), (s0, v1, d), c)


def bow(side, s, v, wide, rise, deep=.4, colour=None, n=5):
    """A curved ledge above a window."""
    c, half = colour or side.model.stone, wide / 2
    line = [(s + half * math.cos(math.pi * k / n), v + rise * math.sin(math.pi * k / n)) for k in range(n + 1)]
    for p, q in zip(line, line[1:]):
        side.quad((p[0], v, .08), (q[0], v, .08), (*q, .08), (*p, .08), c)
        a, b = (p[0], p[1] + .24), (q[0], q[1] + .24)
        side.quad((*p, 0), (*q, 0), (*q, deep), (*p, deep), c)
        side.quad((*p, deep), (*q, deep), (*b, deep), (*a, deep), c)
        side.quad((*a, deep), (*b, deep), (*b, 0), (*a, 0), c)


def balcony(side, s, v, wide, deep=.65, d=0., high=.95):
    """A stone slab with iron bars around it. v: where one stands."""
    a, b = s - wide / 2, s + wide / 2
    side.block(a, b, v - .22, v, deep, None, d)
    side.railing(a + .06, b - .06, v, high, d + deep - .06)


# ---------------------------------------------------------------------------------------------------------------------

def paco():
    """The bishops' palace: white walls between granite corners, high above the river. Each tall window has a heavy stone
    frame with a curved top, a balcony runs along the front, and the granite doorway in the middle reaches above the roof.
    Towards the river it stands on a row of round windows. A small dome over the stairs looks out of the roofs."""
    m = Model('paco episcopal', (2067.5, 2273.5), (2039.2, 2281.0), GRANITE, '#f4f0e4')
    m.low, eaves = -7, 15.4
    whole = loop(m, (2095.8, 2266), (2039.2, 2281), (2051, 2327.1), (2086.5, 2319), (2078.4, 2286.3), (2099.9, 2279.5))
    yard = loop(m, (2056.8, 2289.7), (2063.6, 2288.3), (2067.8, 2308.1), (2061, 2309.6))
    sides = m.sides(whole)
    front, west, south = (side_at(m, sides, *p) for p in ((2067.5, 2273.5), (2045.1, 2304), (2068.7, 2323)))
    def frames(s, places):
        """What stands out around the tall windows."""
        for t in places:
            s.block(t - 1.2, t + 1.2, 6.3, 6.62, .3)
            for k in (-1, 1):
                s.block(t + k * 1.3 - .15, t + k * 1.3 + .15, 7.5, 11, .2, None, 0, False)
            bow(s, t, 11, 3, .75, .5)
            s.block(t - 1.6, t + 1.6, 10.85, 11.1, .42)
            s.block(t - .2, t + .2, 11.9, 12.7, .3, LIGHTER)
    # the front: six windows, the doorway, six windows
    c, half, edge = front.long / 2, 3.1, 1.5
    places = between(edge, c - half, 6) + between(c + half, front.long - edge, 6)
    for s0, s1 in ((0, c - half), (c + half, front.long)):
        mine = [t for t in places if s0 < t < s1]
        front.wall(m.low, 6.3, LIME, [Hole(t, 2.9, 1.35, 2.3, rim=.38, bars=(1, 2)) for t in mine] + [Hole(t, .2, 1.5, 1.1, 'arch', rim=.28, deep=.35, fill='#45433f', bars=None, smooth=6, code=UNLIT) for t in mine], s0, s1)
        front.wall(6.3, eaves, LIME, [Hole(t, 6.9, 1.5, 3.6, rim=.42, bars=(1, 3)) for t in mine], s0, s1)
    frames(front, places)
    for s0, s1 in ((edge, c - half), (c + half, front.long - edge)):
        front.block(s0, s1, 6.35, 6.62, 1)
        front.railing(s0, s1, 6.62, 1, .94)
        for t in places:
            if s0 < t < s1:
                front.block(t - .2, t + .2, 5.7, 6.35, .75)
    gate = Lifted(front, .7)
    gate.wall(m.low, 6.3, GRANITE, [Hole(c, .05, 2.7, 4.7, 'arch', rim=.5, deep=1, fill='#33291f', bars=None, sill=False)], c - half, c + half)
    gate.wall(6.3, eaves, GRANITE, [Hole(c, 7, 1.7, 3.9, rim=.5, bars=(1, 3))], c - half, c + half)
    returned(front, c - half, c + half, m.low, 14.6, .7)
    gate.columns([c - 2.4, c + 2.4], .2, 5.9, .4, .5)
    gate.pilasters([c - 2.4, c + 2.4], 6.7, 14.2, .7, .3)
    gate.block(c - 3, c + 3, 6.1, 6.62, 1.3)
    gate.balustrade(c - 2.9, c + 2.9, 6.62, 1, 1.1, 1.5)
    crown(m, gate, c, 11.4, 3.6, deep=.55)
    gate.block(c - .8, c + .8, 12.5, 14.4, .3, LIGHTER)   # where the coat of arms is
    gate.block(c - half - .2, c + half + .2, 14.5, 14.9, .35)
    curved_gable(gate, c, [(3.1, 0), (3.1, .5), (2.3, .8), (2, 1.9), (1.1, 2.5), (.9, 3.1), (0, 3.4)], 14.9, thick=.8)
    u, _, w = gate.at(c, 0, -.3)
    m.urn(u, w, 18.5, 1.5)
    # the two sides that one sees from the river
    for s, n in ((west, 13), (south, 9)):
        places = between(1.5, s.long - 1.5, n)
        s.wall(m.low, 6.3, LIME, [Hole(t, 2.3, 1.35, 2.7, rim=.38, bars=(1, 3)) for t in places] + [Hole(t, -1.3, 1.1, 1.1, 'round', rim=.3, bars=None, smooth=5) for t in places])
        s.wall(6.3, eaves, LIME, [Hole(t, 6.9, 1.45, 3.6, rim=.42, bars=(1, 3)) for t in places])
        frames(s, places)
        for t in places:
            s.block(t - .7, t + .7, 1.3, 1.75, .25)
        s.block(0, s.long, .3, .7, .15)
    for s in sides:
        if s not in (front, west, south):   # towards the houses and gardens behind
            s.panel(0, s.long, m.low, eaves, LIME)
            for v, high in ((2.6, 2.3), (7, 3)):
                s.flat_windows(round((s.long - 2) / 4.2), v, 1.3, high, 1.4, s.long - 1.4, .3)
    for s in sides:
        for a in (0, s.long - 1.2):
            s.block(a, a + 1.2, m.low, eaves - .6, .22, None, 0, False)
    m.cornice(whole, eaves + .4, 1, .75)
    # four wings of the same width around the yard
    v, rise = eaves + .4, 4.3
    a, b, c, d, e, f = (m.local(*p) for p in ((2095.8, 2266), (2039.2, 2281), (2051, 2327.1), (2086.5, 2319), (2078.4, 2286.3), (2099.9, 2279.5)))
    p, q, r, t = (m.local(*p) for p in ((2056.8, 2289.7), (2063.6, 2288.3), (2067.8, 2308.1), (2061, 2309.6)))
    far = lambda k, l, h: tuple(k[i] + (l[i] - k[i]) * h for i in (0, 1))
    north = (b[0] + (c[0] - b[0]) * .3, f[1])   # where the back of the front wing meets the west side
    for quad in ([a, b, north, f], [b, c, (t[0], c[1]), (p[0], b[1])], [far(a, b, .38), (r[0], a[1]), (r[0], d[1]), d], [c, d, (d[0], r[1]), (c[0], t[1])]):
        ridged(m, quad if sum(k[0] * l[1] - k[1] * l[0] for k, l in zip(quad, quad[1:] + quad[:1])) < 0 else quad[::-1], v, rise)
    m.cap(yard, .5, '#a89d8a', UNLIT)
    for a, b in zip(yard, yard[1:] + yard[:1]):
        s = Side(m, b, a)
        s.panel(0, s.long, .5, v, LIME)
        for h in (2.6, 7.2, 11.4):
            s.flat_windows(max(1, round(s.long / 3.6)), h, 1.2, 2.2, .5, s.long - .5, .25)
    u, w, r = .6, -22, 2.5
    m.prism(regular(u, w, r, 8), 17, 21.6, WARM)
    for s in m.sides(regular(u, w, r, 8)):
        s.panel(.4, s.long - .4, 19.7, 21.2, PANE, .05, m.window())
        s.block(-.14, .14, 19.2, 21.5, .14, LIGHTER, 0, False)
    m.moulding(regular(u, w, r, 8), [(21.5, 0), (21.6, .4), (22, .4), (22, 0)], WARM, False)
    m.dome(u, w, 2.6, 22, 2.3, 8, '#9d9a78')
    m.lathe(u, w, [(24.1, .5), (24.9, .45), (25, .6), (25.2, .6), (26.5, .03)], 6, WARM)
    for k in (b := [m.local(*p) for p in ((2039.2, 2281), (2051, 2327.1), (2086.5, 2319), (2095.8, 2266))]):
        i = (k[0] * .975, k[1] * .985 - (.5 if k[1] > -5 else 0))
        m.box(i[0] - .4, i[0] + .4, eaves, eaves + 1.3, i[1] - .4, i[1] + .4)
        m.urn(*i, eaves + 1.3, 1.6)
    m.solid(whole, eaves)
    m.gates = [(0, 3), (-14, 3)]
    return m


# ---------------------------------------------------------------------------------------------------------------------

def cardosas():
    """The long palace at the foot of Avenida dos Aliados: 29 windows wide and four storeys high, with a wide gable over the
    seven in the middle. Granite below and around the corners, white between, and a small iron balcony at each window."""
    m = Model('cardosas', (2073.15, 1857), (2022, 1858), GRANITE, '#f6f3ea')
    m.low, top = -4, 18.2
    whole = loop(m, (2124.3, 1856), (2022, 1858), (2022, 1868.4), (2124, 1868.9))
    sides = m.sides(whole)
    front, east, west, back = (side_at(m, sides, *p) for p in ((2073.15, 1857), (2124.2, 1862.4), (2022, 1863.2), (2073, 1868.6)))
    def part(s, s0, s1, n, stone, d=0., door=None, low_balconies=False, attic=None):
        """n windows wide. stone: granite corners and top floor, instead of white walls. attic: another colour for the top floor."""
        places = between(s0, s1, n)
        ground = [Hole(t, .9, 1.5, 3.2, rim=.3, bars=(1, 1), code=213) if k != door else Hole(t, .05, 2.3, 4, rim=.35, deep=.5, bars=(3, 1), sill=False, code=214) for k, t in enumerate(places)]
        s.wall(m.low, 5.3, GRANITE, ground, s0, s1, d)
        s.wall(5.3, 14, LIME, [h for t in places for h in (Hole(t, 6, 1.35, 2.7, rim=.27, bars=(1, 3)), Hole(t, 10.3, 1.35, 2.8, rim=.27, bars=(1, 3)))], s0, s1, d)
        s.wall(14, top, attic or (GRANITE if stone else LIME), [Hole(t, 14.5, 1.35, 2.9, 'arch', rim=.27, bars=(1, 2), smooth=6) for t in places], s0, s1, d)
        for t in places:
            for v in (6, 10.3, 14.5) if low_balconies else (10.3, 14.5):
                balcony(s, t, v, 2.3, .6, d)
        s.block(s0, s1, 5.1, 5.4, .18, None, d)
        s.block(s0, s1, 13.5, 13.9, .14, None, d)
        for a in (s0, s1 - .8) if stone else ():
            s.block(a, a + .8, m.low, top, .2, None, d, False)
            for k in range(13):
                s.panel(a, a + .8, 1.2 + 1.3 * k, 1.26 + 1.3 * k, '#8c826f', d + .22, m.light + FINE)
        if d:
            returned(s, s0, s1, m.low, top, d)
    b = front.long / 29
    for s0, n, stone in ((0, 3, True), (3, 8, False), (11, 7, True), (18, 8, False), (26, 3, True)):
        part(front, s0 * b, (s0 + n) * b, n, stone, .35 if stone else 0., 3 if s0 == 11 else None, s0 == 11)
    part(east, 0, east.long, 4, True, attic=LIME)
    part(west, 0, west.long, 3, True, attic=LIME)
    back.panel(0, back.long, m.low, top, LIME)
    for v, high in ((1.4, 2.4), (6, 2.4), (10.3, 2.4), (14.5, 2.4)):
        back.flat_windows(26, v, 1.3, high, 1, back.long - 1, .22)
    # the edge of the roof, with openings, and the gable
    m.cornice(whole, top + .8, .9, .75)
    v = top + .8
    for s in (front, east, west):
        s.block(0, s.long, v, v + 1.2, .3, None, -.35)
        s.panel(0, s.long, v, v + 1.2, GRANITE, -.35)
        for t in between(0, s.long, round(s.long / b)):
            if s is not front or abs(t - s.long / 2) > 3.6 * b:
                s.panel(t - .65, t + .65, v + .3, v + .9, '#7f7667', -.03)
                for k in (-.4, 0, .4):
                    s.panel(t + k - .09, t + k + .09, v + .3, v + .9, LIGHTER, 0, m.light + FINE)
    c, half = front.long / 2, 3.5 * b + .5
    front.pediment(c - half, c + half, v + .1, 3.9, .7, None, '#aea38d', .35, .55)
    disc(front, c, v + 1.9, .95, .42, LIGHTER)
    disc(front, c, v + 1.9, .62, .47, '#3d4348')
    for t, up in ((c, v + 4.5), (c - half + .3, v + 1.2), (c + half - .3, v + 1.2), (.6, v + 1.2), (front.long - .6, v + 1.2), (3 * b, v + 1.2), (26 * b, v + 1.2)):
        u, _, w = front.at(t, 0, -.15)
        m.urn(u, w, up, 1.3)
    front.block(c - 5.4, c + 5.4, 4.45, 4.7, 2.6, '#2f3d37')   # a dark awning over the way in
    for k in range(5):
        front.block(c - 5.4 + 2.7 * k - .05, c - 5.4 + 2.7 * k + .05, 4.7, 5.1, 1.6 - abs(k - 2) * .3, '#2f3d37', .35)
    m.over.append(rectangle(-5.5, 5.5, 0, 2.7))
    edge = grown(whole, -.9)
    ridged(m, edge, v + .5, 3, over=0)
    # the lower part behind it
    rest = loop(m, (2033.5, 1868.3), (2117.5, 1868.6), (2117.5, 1871), (2103.7, 1871.8), (2059, 1873.5), (2033.6, 1872.7))
    for s in m.sides(rest):
        s.panel(0, s.long, m.low, 9, LIME)
        if s.long > 20 and abs(s.at(1, 0)[2]) > 13:
            for h in (1.2, 5.4):
                s.flat_windows(round(s.long / 3.6), h, 1.4, 2.4, .6, s.long - .6, .2)
    m.moulding(rest, [(8.7, 0), (8.7, .25), (9.1, .25), (9.1, 0)], None, False)
    m.cap(rest, 9.1, ZINC, UNLIT)
    # the house behind it, towards Largo dos Lóios
    house, v = loop(m, (2022, 1868.1), (2021.9, 1881.5), (2037.7, 1875.4), (2037.2, 1872.7), (2033.6, 1868.3)), 16.2
    for s in m.sides(house):
        if facing(m, s)[0] < -.9:
            t, places = 2.3, between(.3, 2.2, 1) + between(2.4, s.long - .3, 6)
            s.wall(m.low, 4.9, GRANITE, [Hole(k, .1 if j % 3 == 1 else .8, 1.15, 3.5 if j % 3 == 1 else 2.8, rim=.2, bars=(1, 1), sill=False, code=213) for j, k in enumerate(places)])
            for low, high, h in ((4.9, 8.9, 5.7), (8.9, 12.7, 9.4), (12.7, v, 13.1)):
                for s0, s1, colour, mine in ((0, t, LIME, places[:1]), (t, s.long, GRANITE, places[1:])):
                    s.wall(low, high, colour, [Hole(k, h, 1, 2.3 if h < 6 else 2.6, 'arch' if k > t else 'flat', rim=.2, bars=(1, 3), smooth=5, sill=False) for k in mine], s0, s1)
            for h in (9.4, 13.1):
                s.block(.2, s.long - .2, h - .22, h, .65)
                s.railing(.26, s.long - .26, h, .95, .6)
        else:
            s.panel(0, s.long, m.low, v, '#e9e4d8')
            if s.long > 10:
                for h in (1.5, 5.7, 9.4, 13.1):
                    s.flat_windows(6, h, 1.1, 2.1, 2, s.long - 1, .2)
    m.cornice(house, v + .4, .5, .5)
    ridged(m, [m.local(*p) for p in ((2022, 1868.1), (2035, 1868.1), (2037.7, 1875.4), (2021.9, 1881.5))], v + .4, 2, over=.2)
    m.solid(whole, top); m.solid(rest, 9); m.solid(house, v)
    m.gates = [(0, 3), (-25, 3), (25, 3)]
    return m


# ---------------------------------------------------------------------------------------------------------------------

def comercio():
    """The garage of the newspaper: pale blue walls, two long rows of office windows in boxes that hang over the street,
    high dark windows below them, and a round tower on the corner, above the way in for the cars."""
    wall, shade, dark = '#cfd7de', '#b3bcc6', '#24282e'
    m = Model('comercio garage', (2025.6, 1612), (2025.4, 1625.5), shade, '#eef1f2')
    m.low, top = -5, 20.4
    whole = loop(m, (2025.8, 1598.1), (2025.4, 1625.4), (2027.2, 1627.2), (2057.6, 1630.3), (2060.1, 1599))
    sides = m.sides(whole)
    west, corner, south, east, north = (side_at(m, sides, *p) for p in ((2025.6, 1612), (2026.3, 1626.3), (2042, 1628.7), (2059, 1615), (2043, 1598.5)))
    corner.panel(0, corner.long, m.low, top, dark if m.low > 0 else wall)
    for s, tower, tall, box, cars in ((west, west.long, (7.3, 9.8, 12.3), (4.3, 14.8), (17.2, west.long - .6)),
                                      (south, 0, (17.2, 19.9, 22.6), (14.8, south.long - 4.3), (.6, 8.4))):
        end = (0, 4.3) if tower else (s.long - 4.3, s.long)     # the strip with the stairs, far from the tower
        mid = sum(end) / 2
        gate = sum(cars) / 2, cars[1] - cars[0]
        s.wall(m.low, 3.4, wall, [Hole(gate[0], -1 if not tower else 0, gate[1], 3.3 if tower else 4.3, rim=0, deep=1.6, fill=dark, bars=None, sill=False, code=UNLIT)] +
               [Hole(mid, 0 if tower else -2, 1.5, 2.6, rim=.2, deep=.4, fill=dark, bars=None, sill=False)], min(end[0], 0) if tower else 0, s.long)
        s.wall(3.4, top, wall, [Hole(mid, 4.4, .9, 12.6, rim=.25, deep=.3, bars=(1, 15), sill=False), Hole(mid, 18, 1.9, 1.2, rim=.12, deep=.25, bars=(1, 0))])
        for t in tall:   # from the ground up
            s.block(t - 1.25, t - .85, 0 if tower else -2, 10, .45, wall, 0, False)
            s.block(t + .85, t + 1.25, 0 if tower else -2, 10, .45, wall, 0, False)
            s.panel(t - .85, t + .85, -.2 if tower else -2.2, 10, dark, .03)
            for j in range(5):
                s.panel(t - .8, t + .8, .5 + 1.95 * j, 2.2 + 1.95 * j, '#3b4a55', .06, m.window() if j % 2 else UNLIT)
        near = max(tall) + 1.9 if tower else min(tall) - 1.9    # ribs between these windows and the plain wall
        for k in (-.5, 0, .5):
            s.block(near + k - .12, near + k + .12, 0 if tower else -2, 11, .3, wall, 0, False)
        # the boxes with the office windows
        a, b = (box[0], s.long - 1.1) if tower else (1.1, box[1])
        d, split = 1, box[1] if tower else box[0]
        s.panel(a, b, 11.1, top, wall, d)
        low = (a, split) if tower else (split, b)
        s.panel(*low, 10, 11.1, wall, d)
        high = (split, b) if tower else (a, split)
        s.quad((high[0], 11.1, 0), (high[1], 11.1, 0), (high[1], 11.1, d), (high[0], 11.1, d), shade)
        s.quad((low[0], 10, 0), (low[1], 10, 0), (low[1], 10, d), (low[0], 10, d), shade)
        s.block(high[0] + (0 if tower else 1.2), high[1] - (1.2 if tower else 0), 10.5, 11.1, .5, wall)
        for t in (a, b):
            s.quad((t, 10 if t in low else 11.1, 0), (t, 10 if t in low else 11.1, d), (t, top, d), (t, top, 0), wall)
        s.quad((split, 10, 0), (split, 10, d), (split, 11.1, d), (split, 11.1, 0), wall)
        for v in (12.9, 17):
            s.glazing(a + .15, b - .15, v, v + 1.65, round((b - a) / .95), 1, d + .04, .1)
            s.block(a, b, v - .2, v - .05, .12, wall, d)
        s.block(a, b, top - .3, top, .14, shade, d)
        s.quad((a, top, 0), (b, top, 0), (b, top, d), (a, top, d), shade)
        s.block(*end, top, top + 1.2, 2.2, wall, -2)
        s.block(end[0] - .1, end[1] + .1, top + 1.1, top + 1.4, 2.5, None, -2.1)
        m.over.append([(p[0], p[2]) for p in (s.at(t, 0, e) for t, e in ((a, 0), (a, 1), (b, 1), (b, 0)))])
        m.over[-1] = m.over[-1] if sum(k[0] * l[1] - k[1] * l[0] for k, l in zip(m.over[-1], m.over[-1][1:] + m.over[-1][:1])) < 0 else m.over[-1][::-1]
        # a thin roof over the way in
        s.block(cars[0] - .6 if tower else -.3, s.long + .3 if tower else cars[1] + .6, 3.35, 3.65, 1.7, '#3a3f46')
        s.block(gate[0] - .35, gate[0] + .35, -1.5, 3.4, .2, '#3d434b', -.5)
    for s in (east, north):
        s.panel(0, s.long, m.low, top, '#c3c9ce')
        s.flat_windows(round(s.long / 5), 16.6, 2, 1.6, 1, s.long - 1, .12)
    m.cap(whole, top, '#9ba1a6', UNLIT)
    # the top floor stands further back
    attic = grown(whole, -1.9)
    for s in m.sides(attic):
        s.panel(0, s.long, top, top + 2.9, wall)
        if s.long > 20:
            n = round(s.long / 4.4)
            for t in between(.6, s.long - .6, n):
                s.glazing(t - 1.5, t + 1.5, top + .9, top + 2.2, 4, 1, .03, .09)
                s.block(t + s.long / n / 2 - .3, t + s.long / n / 2 + .3, top, top + 2.6, .7, wall, 0, False)
    m.moulding(attic, [(top + 2.6, 0), (top + 2.6, .8), (top + 3, .8), (top + 3, 0)], wall, False)
    m.cap(attic, top + 3, '#a4abb0', UNLIT)
    u, w = m.local(2026.7, 1626)
    m.lathe(u, w, [(m.low, 1.5), (3.3, 1.5)], 12, '#3d434b')
    m.lathe(u, w, [(3.4, 2.05), (20, 2.05), (20.4, 1.75), (24.8, 1.75), (25.1, 1.95)], 14, wall)
    m.lathe(u, w, [(25, 1.2), (25.9, 1.2)], 8, dark, code=UNLIT)
    for k in range(8):
        a = math.pi * k / 4
        m.box(u + 1.5 * math.cos(a) - .17, u + 1.5 * math.cos(a) + .17, 25, 25.9, w + 1.5 * math.sin(a) - .17, w + 1.5 * math.sin(a) + .17, wall)
    m.lathe(u, w, [(25.85, 2), (25.9, 2.3), (26.15, 2.3), (26.4, .3)], 14, shade)
    m.solid(whole, top)
    m.gates = [(0, 2), (10, 2)]
    return m


# ---------------------------------------------------------------------------------------------------------------------

def soares():
    """The museum Soares dos Reis: rough granite arches below, red walls between flat columns above, and a gable over the
    three windows in the middle, with stone vases along the edge of the roof. Long red wings go around a garden behind."""
    red, inner, green = '#b5524a', '#bfb39d', '#54756c'
    m = Model('soares dos reis', (1235.5, 1669.65), (1258.2, 1674.1), SOOT, '#f4f0e6')
    m.low, ledge, top = -4, 8.4, 15.5
    whole = loop(m, (1212.8, 1665.2), (1258.2, 1674.1), (1270, 1601.1), (1261.7, 1599.5), (1263.1, 1591.5), (1236, 1586), (1234.5, 1594.2), (1226.2, 1592.6))
    court = loop(m, (1252.4, 1650.1), (1260.8, 1603.7), (1234, 1598.8), (1225.5, 1645.2))
    sides = m.sides(whole)
    front = side_at(m, sides, 1235.5, 1669.65)
    c, half = front.long / 2, 7.7
    sidewards = between(2.2, c - half, 4) + between(c + half, front.long - 2.2, 4)
    middle = [c - 4.5, c, c + 4.5]
    frame, m.frame = m.frame, green
    mid, d = (c - half, c + half), .4
    for s0, s1 in ((0, mid[0]), (mid[1], front.long)):
        front.wall(m.low, ledge, SOOT, [Hole(t, 1.2, 2.3, 6.1, 'arch', rim=.25, deep=.3, fill=inner, bars=None, sill=False) for t in sidewards if s0 < t < s1], s0, s1)
        front.wall(ledge, top, red, [Hole(t, ledge + .8, 1.6, 3.7, rim=.35, bars=(1, 3)) for t in sidewards if s0 < t < s1], s0, s1)
    for t in sidewards:   # a barred window and a round one above it, in each arch
        front.panel(t - .8, t + .8, 2.3, 4.7, PANE, -.25, m.window())
        for k in range(1, 5):
            front.panel(t - .8 + .32 * k - .04, t - .8 + .32 * k + .04, 2.3, 4.7, green, -.2, UNLIT + FINE)
        for v in (3.1, 3.9):
            front.panel(t - .8, t + .8, v - .04, v + .04, green, -.2, UNLIT + FINE)
        ring = [(t + .8 * math.cos(math.pi * k / 6), 5.6 + .5 + .8 * math.sin(math.pi * k / 6), -.25) for k in range(7)]
        code = m.window()
        front.panel(t - .8, t + .8, 5.4, 6.1, PANE, -.25, code)
        for p, q in zip(ring, ring[1:]):
            front.tri((t, 6.1, -.25), p, q, PANE, code)
        front.railing(t - .8, t + .8, 5.4, .7, -.18)
    front.wall(m.low, ledge, SOOT, [Hole(t, 1, 2.5, 6.4, 'arch', rim=.35, deep=.5, bars=(4, 4), sill=False) for t in middle[::2]] +
               [Hole(c, .1, 2.5, 7.3, 'arch', rim=.35, deep=.6, fill='#a5473c', bars=None, sill=False)], *mid, d)
    front.panel(c - .7, c + .7, .2, 4.3, '#3a2a26', d - .56)
    m.frame = frame
    joints = [0] + [t for p in sorted(sidewards + middle) for t in (p - 1.75, p + 1.75)] + [front.long]
    for a, b in zip(joints[::2], joints[1::2]):   # the large blocks of the lower walls
        for k in range(1, 11):
            if b - a > .15:
                front.panel(a, b, 1.2 + .66 * k, 1.27 + .66 * k, '#857a69', (d if mid[0] < (a + b) / 2 < mid[1] else 0) + .02, m.light + FINE)
    front.block(0, front.long, m.low, 1.1, .2, '#978b78', 0, False)
    front.block(*mid, m.low, 1, .2, '#978b78', d, False)
    front.block(0, front.long, ledge - .1, ledge + .5, .6)
    front.block(*mid, ledge - .1, ledge + .5, .6, None, d)
    # the red storey
    v = ledge + .5
    front.wall(v, top, red, [Hole(t, v + .3, 1.6, 3.7, rim=.35, bars=(1, 3)) for t in middle], *mid, d)
    for t in sidewards + middle:
        e = d if t in middle else 0
        if e:
            front.pediment(t - 1.35, t + 1.35, v + 4.6, .6, .4, None, None, e, .25)
        else:
            bow(front, t, v + 4.5, 2.7, .6, .45)
        front.block(t - 1.1, t + 1.1, v + 4.25, v + 4.5, .22, None, e)
        balcony(front, t, v + .25, 2.5, .75, e)
    front.pilasters([.65, 1.75, front.long - 1.75, front.long - .65], v, top, .8, .25)
    front.pilasters([mid[0] + .6, (middle[0] + c) / 2, (middle[2] + c) / 2, mid[1] - .6], v, top, .95, .25, None, d)
    returned(front, *mid, m.low, top, d)
    front.block(0, front.long, top, top + 1.5, .2)
    front.block(*mid, top, top + 1.5, .2, None, d)
    front.block(0, front.long, top + 1.1, top + 1.6, .8)
    roof = top + 1.6
    for s0, s1 in ((0, mid[0]), (mid[1], front.long)):
        front.balustrade(s0, s1, roof, 1.3, .1, 3.8, gap=.6)
        for k, t in enumerate([s0 + (s1 - s0) * k / 4 for k in range(5)]):
            u, _, w = front.at(min(front.long - .4, max(.4, t)), 0, .1)
            m.urn(u, w, roof + 1.4, 2.4 if k in (0, 4) else 1.5)
    front.pediment(mid[0] - .3, mid[1] + .3, roof + .1, 3.1, .7, None, '#b5a993', d, .5)
    for k in range(-3, 4):   # the garland in the gable, as plain blocks
        front.block(c + k * 1.15 - .4, c + k * 1.15 + .4, roof + .9 - .09 * k * k + .3, roof + 1.35 - .09 * k * k + .3, .18, LIGHTER, d)
    # the wings
    for s in sides:
        if s is front:
            continue
        s.panel(0, s.long, m.low, roof - .4, red)
        if s.long > 6:
            for h, wide, high in ((3.6, 1.1, 1.6), (7.2, 1.2, 1.9), (11.4, 1.2, 2.3)):
                s.flat_windows(round(s.long / 4.6), h, wide, high, 2, s.long - 1, .2)
        for a in (0, s.long - .9):
            if s.long > 6:
                s.block(a, a + .9, m.low, roof - .6, .16, None, 0, False)
    m.cornice(whole, roof, .7, .45)
    a, b, c1, d1, e, f, g, h = (m.local(*p) for p in ((1212.8, 1665.2), (1258.2, 1674.1), (1270, 1601.1), (1261.7, 1599.5), (1263.1, 1591.5), (1236, 1586), (1234.5, 1594.2), (1226.2, 1592.6)))
    p, q, r, t = (m.local(*p) for p in ((1252.4, 1650.1), (1260.8, 1603.7), (1234, 1598.8), (1225.5, 1645.2)))
    def over(*quad):
        quad = list(quad)
        return quad if sum(k[0] * l[1] - k[1] * l[0] for k, l in zip(quad, quad[1:] + quad[:1])) < 0 else quad[::-1]
    far = lambda k, l, n: tuple(k[i] + (l[i] - k[i]) * n for i in (0, 1))
    ridged(m, grown(over(a, b, far(b, c1, .33), far(a, h, .33)), -.6), roof + .1, 4.4, over=0)
    ridged(m, over(far(a, h, .2), h, r, t), roof, 2.5, over=.3)
    ridged(m, over(far(b, c1, .2), c1, q, p), roof, 2.5, over=.3)
    ridged(m, over(h, c1, q, r), roof, 1.9, over=.3)
    ridged(m, over(d1, e, f, g), roof - .1, 2.6, over=.3)
    m.cap(court, 3.9, '#97a777', UNLIT)
    for k, l in zip(court, court[1:] + court[:1]):
        s = Side(m, l, k)
        s.panel(0, s.long, 3.9, roof, red)
        for o, high in ((4.6, 2.2), (8, 1.7), (11.6, 2.2)):
            s.flat_windows(round(s.long / 4.4), o, 1.2, high, 1, s.long - 1, .2)
    m.solid(whole, top)
    m.gates = [(0, 3), (-15, 3), (15, 3)]
    return m


# ---------------------------------------------------------------------------------------------------------------------

def andresen():
    """The dark pink house in the botanical garden: square, with five large white windows on every floor and side, iron
    bars around its roof, a stone stair at the front and a terrace with another one towards the roses behind."""
    pink, trim, stone = '#b8424f', '#a33845', '#c9bfac'
    m = Model('casa andresen', (-522.4, 990.2), (-536.5, 984.9), trim, '#fbf9f2')
    m.low, floor, eaves, half, deep = -3, 1.9, 12.6, 15.05, 29.9
    whole = rectangle(-half, half, -deep, 0)
    sides = m.sides(whole)
    places = [4.2, 10.5, 15.05, 19.6, 25.9]
    for k, s in enumerate(sides):
        arched = lambda t: k == 0 and abs(t - half) < 1
        doors = k in (0, 2)
        s.block(0, s.long, m.low, 1.3, .12, trim, 0, False)
        s.wall(1.3, 7.2, pink, [Hole(t, 2.5, 2.3, 3.5, rim=.3, bars=(3, 2)) if abs(t - half) > 1 or not doors else Hole(t, floor, 2.3, 4.3, 'arch' if k == 0 else 'flat', rim=.35, bars=(2, 3), sill=False) for t in places])
        s.wall(7.2, eaves, pink, [Hole(t, 7.9, 2.3, 3.5, 'arch' if arched(t) else 'flat', rim=.3, bars=(3, 2)) for t in places])
        for t in places:
            s.block(t - 1.6, t + 1.6, 6.3, 6.5, .35)
            s.railing(t - 1.15, t + 1.15, 7.9, .85, .12)
            s.railing(t - 1.15, t + 1.15, 2.5, .85, .12) if not (doors and abs(t - half) < 1) else None
        s.block(0, s.long, 7, 7.25, .18)
        s.block(0, s.long, 11.75, 11.9, .15)
        s.pilasters([.6, 7.3, s.long - 7.3, s.long - .6], 1.3, 11.8, .9, .18)
        s.railing(-.1, s.long + .1, eaves + .5, 1, .1)
    crown(m, sides[0], half, 6.55, 3.6, deep=.5)
    m.cornice(whole, eaves + .5, .9, .7)
    m.cap(whole, eaves + .5, '#a8a396', UNLIT)
    hip(m, -half + 1.6, half - 1.6, -deep + 1.6, -1.6, eaves + .5, 1.7, over=0)
    lamp = regular(0, -deep / 2, 2.3, 8)
    m.prism(lamp, 13, 15.7, '#f1efe6')
    for s in m.sides(lamp):
        s.panel(.15, s.long - .15, 14.1, 15.5, PANE, .04, m.window())
    m.roof(lamp, 15.7, [(0, -deep / 2)], 1.5, '#dfe3e0', .3)
    m.lathe(0, -deep / 2, [(17, .12), (18.2, .1), (18.3, .22), (18.6, .02)], 5, '#dfe3e0')
    for u, w in ((-7, -9), (7, -9), (-7, -21), (7, -21)):
        m.box(u - .45, u + .45, 13, 16, w - .45, w + .45, '#b0503f')
    def stair(u0, u1, w0, w1, way):
        """Steps down from a terrace to the garden, between stone rails. way 1: at the front, -1: behind."""
        if way > 0:
            m.stairs(u0, u1, w0, w1, 0, floor, 6, stone)
        else:
            for k in range(6):
                a, b, v = w1 + (w0 - w1) * k / 6, w1 + (w0 - w1) * (k + 1) / 6, floor * (1 - k / 6)
                m.box(u0, u1, m.low, v, b, a, stone)
        out, back = (w1, w0) if way > 0 else (w0, w1)
        for u in (u0, u1):
            for a, b in ((u - .2, u + .2), (u + .2, u - .2)):
                m.quad((a, m.low, back), (a, m.low, out), (a, 1, out), (a, floor + 1, back), stone)
            m.quad((u - .2, floor + 1, back), (u + .2, floor + 1, back), (u + .2, 1, out), (u - .2, 1, out), stone)
            m.box(u - .4, u + .4, m.low, 1.3, out - .4, out + .4, stone)
            m.urn(u, out, 1.3, 1, '#4c5a55')
    m.box(-4.6, 4.6, m.low, floor, 0, 2.2, stone)
    for u0, u1 in ((-4.6, -2.9), (2.9, 4.6)):
        Side(m, (u0, 2.1), (u1, 2.1)).balustrade(0, u1 - u0, floor, 1, 0, 1.7, LIGHTER)
    stair(-2.9, 2.9, 2.2, 6, 1)
    terrace = rectangle(-half, half, -deep - 4.2, -deep)
    m.prism(terrace, m.low, floor, trim, stone)
    for a, b in ((half, 2), (-2, -half)):
        Side(m, (a, -deep - 4), (b, -deep - 4)).balustrade(0, a - b, floor, 1, 0, 3.2, LIGHTER)
    for u in (-half + .2, half - .2):
        Side(m, (u, -deep), (u, -deep - 4)).balustrade(0, 4, floor, 1, 0, 2, LIGHTER)
    stair(-1.8, 1.8, -deep - 8, -deep - 4.2, -1)
    m.solid(whole, eaves); m.solid(rectangle(-4.6, 4.6, 0, 2.2), floor + 1); m.solid(rectangle(-3.1, 3.1, 2.2, 6), 1.4)
    m.solid(terrace, floor + 1); m.solid(rectangle(-2, 2, -deep - 8, -deep - 4.2), 1.4)
    m.gates = [(0, 7), (-8, 2), (8, 2)]
    return m


# ---------------------------------------------------------------------------------------------------------------------

CONCRETE, FOOT, PLAIN = '#ece9e0', '#c6c4bb', '#a7a69f'


def slit(s0, s1, v, high, deep=.4, n=None):
    """A long low window without a frame."""
    return Hole((s0 + s1) / 2, v, s1 - s0, high, rim=0, colour='#d5d2c8', deep=deep, bars=(n or max(1, round((s1 - s0) / 1.8)) - 1, 0), sill=False)


def volume(m, outline, high, cuts, foot=1.3, top=PLAIN):
    """A white block with a grey foot and a flat roof. cuts: the windows for a side, from the way it looks on the map."""
    for s in m.sides(outline):
        holes = [h for h in cuts(s, *facing(m, s)) if h]
        s.wall(m.low, foot, FOOT, [h for h in holes if h.v < foot])
        s.wall(foot, high, CONCRETE, [h for h in holes if h.v >= foot])
    m.moulding(outline, [(high - .02, 0), (high, .05), (high + .12, .05), (high + .12, -.3), (high - .25, -.3)], CONCRETE, False)
    m.cap(grown(outline, -.3), high - .25, top, UNLIT)


def towers():
    """The faculty of architecture, towards the street: four white towers in a row, each with other windows, like faces under
    their eyebrows. A low gallery joins them behind, with its roof as a path."""
    m = Model('architecture towers', (-21.55, 1404.6), (-16.6, 1405.5), CONCRETE, '#dfe3e2')
    m.low = -3
    e = loop(m, (-32, 1398.2), (-59.1, 1400.2), (-59.6, 1393.2), (-45, 1392.2), (-45.5, 1385.3), (-33, 1384.4))
    f = loop(m, (-12.8, 1387), (-16.6, 1405.5), (-26.5, 1403.7), (-22.9, 1385.1))
    g = loop(m, (-5, 1397.2), (-3.4, 1388.8), (6.7, 1390.6), (3.6, 1409.8), (-6.8, 1407.7), (-5.7, 1402.2), (-5.9, 1399))
    h = loop(m, (47, 1396.5), (43.5, 1415.5), (33.1, 1413.6), (36.6, 1394.6))
    def street(s, z):
        return z > .8 and s.long > 8
    def rows(s, a, b, levels, high=.75):
        return [slit(a, b, v, high) for v in levels]
    def cut_e(s, x, z):
        if s.long > 20 and z > .8:
            return [slit(1.5, 5.5, .2, 2.2), slit(9, 10.6, .1, 2.3), slit(2, 9, 3.6, .8), slit(14, 21, 3.6, .8), slit(3.5, 6, 7, .9), slit(15, 17, 7, .9), slit(20.5, 22.5, 9.2, 1)]
        if s.long > 6 and abs(x) > .8:
            return rows(s, 1.2, s.long - 1.2, (3.4, 6.8, 9.4))
        return rows(s, 2, s.long - 2, (3.6, 7)) if s.long > 10 else []
    def cut_f(s, x, z):
        if street(s, z):
            return [slit(3.6, 4.9, .1, 2.3), slit(1.3, 8.2, 4.3, .8), slit(2, 4, 8.3, .9), slit(6.6, 8.3, 8.1, .8), slit(4.7, 5.9, 11.2, 1.9, n=1)]
        if x > .8:
            return rows(s, 3, 15.5, (3.3, 7, 10.6), .9) + [slit(4, 9, .2, 1)]
        return [slit(3, 7, .2, 1)] + [slit(8, 10, v, .8) for v in (3.6, 6.4, 9)] + [slit(11.4, 12.1, v + .2, .8) for v in (3.6, 6.4)] if x < -.8 else []
    def cut_g(s, x, z):
        if street(s, z):
            return [slit(6.6, 7.8, .1, 2.3), slit(1.2, 8.6, 4.3, .8), slit(3, 6.2, 7.7, .9), slit(1.6, 3, 11.9, 1.5, n=1), slit(6.6, 8, 11.9, 1.5, n=1)]
        if x > .8 and s.long > 12:
            return rows(s, 2.5, 13, (3.3, 6.6, 9.9, 12.4), .8)
        return []
    def cut_h(s, x, z):
        if street(s, z):
            return [slit(5.3, 6.6, .1, 2.3), slit(1.4, 8.8, 3.9, .8), slit(1.4, 8.8, 7, .8), slit(2, 5, 10.2, .8), Hole(3.2, 12.9, 2.6, 3.3, rim=0, colour='#d5d2c8', deep=1.2, bars=(1, 1), sill=False)]
        if x > .8:
            return rows(s, 2.5, 12, (3.3, 6.6), .9) + rows(s, 2.5, 9.5, (9.9, 13.2), .9) + [slit(14.5, 16, v, .8) for v in (5, 8.3, 11.6)]
        return rows(s, 7, 12, (3.6, 7.2, 10.8, 14), .8) + [slit(4.4, 5.3, v, .7) for v in (3.6, 7.2, 10.8, 14)] if x < -.8 else []
    for outline, high, cuts in ((e, 11.6, cut_e), (f, 14, cut_f), (g, 15.2, cut_g), (h, 17.6, cut_h)):
        volume(m, outline, high, cuts)
        m.solid(outline, high)
        front = max(m.sides(outline), key=lambda s: facing(m, s)[1] * s.long)
        brow = lambda s0, s1, v, out=1.1: front.block(s0, s1, v, v + .2, out)
        if outline is e:
            brow(1.6, 10, 4.7); brow(13.6, 22, 4.7); brow(14.5, 18, 8.3, .8)
        elif outline is f:
            brow(.8, 9.9, 5.4, 1.3)
        elif outline is h:
            brow(.9, 9.7, 5); brow(.9, 9.7, 8.1)
            m.prism(loop(m, (39.5, 1398), (45.5, 1399), (44.8, 1403), (38.8, 1401.9)), high - .3, high + 1.5, CONCRETE, '#9fb6bc')   # the roof light
        else:
            brow(.8, 9.9, 5.4, 1.3)
            # the eyebrow at the top, on two triangles
            a, b, v = .5, 10, 13.9
            front.quad((a, v, 0), (b, v, 0), (b, v - .1, 1.5), (a, v - .1, 1.5), '#cfccc2')
            front.quad((a, v + .2, 0), (b, v + .2, 0), (b, v + .1, 1.5), (a, v + .1, 1.5), CONCRETE)
            front.panel(a, b, v - .1, v + .1, CONCRETE, 1.5)
            for t in (4, 5.7):
                for k in (-.12, .12):
                    front.tri((t + k, v - 2.3, 0), (t + k, v - .1, 0), (t + k, v - .1, 1.3), CONCRETE)
                front.quad((t - .12, v - 2.3, 0), (t + .12, v - 2.3, 0), (t + .12, v - .1, 1.3), (t - .12, v - .1, 1.3), CONCRETE)
            # a box that hangs out of the side towards the west
            side = max((s for s in m.sides(outline) if facing(m, s)[0] < -.5), key=lambda s: s.long)
            side.block(.2, side.long - .1, 5.6, 15, .9, CONCRETE)
    hall = loop(m, (-40, 1377.7), (60, 1394.4), (63.5, 1399.9), (60.7, 1417.4), (53.2, 1415.8), (56.1, 1396.6), (47.3, 1395.1), (47, 1396.5), (36.6, 1394.6), (36.8, 1393.7), (7.1, 1388.5), (6.7, 1390.6), (-3.4, 1388.8), (-3, 1386.5), (-12.4, 1384.8),
                (-12.8, 1387), (-22.9, 1385.1), (-32.5, 1382.7), (-33, 1384.4), (-45.5, 1385.3), (-47.7, 1385.4), (-49.1, 1379.8), (-45.4, 1378.8))
    volume(m, hall, 3.9, lambda s, x, z: [slit(1, s.long - 1, 1.5, 1.5)] if s.long > 8 and z > .8 else [], 1, '#c8c5ba')
    for s in m.sides(hall):
        if s.long > 20 or facing(m, s)[1] > .8 and s.long > 8:
            s.railing(.2, s.long - .2, 4, 1, -.2)
    m.solid(hall, 4.9)   # with its rails: the yard behind it is as high as its roof
    low = loop(m, (13.9, 1393), (26, 1395), (23.4, 1411), (11.6, 1408.8))   # a low room with grass on it
    volume(m, low, 2.9, lambda s, x, z: [slit(2, s.long - 2, 1.4, .9)] if z > .8 else [], 1, '#8fa763')
    m.solid(low, 2.9)
    m.gates = [(0, 3), (22, 3), (60, 3)]
    return m


def wing():
    """The faculty of architecture, further up the hill: a long wing with a wide flat roof over its windows, the round
    library, and the lecture rooms."""
    m = Model('architecture wing', (-21.3, 1373.9), (-2.6, 1370.1), CONCRETE, '#dfe3e2')
    m.low = -5
    a = loop(m, (-69.1, 1373.9), (-67.8, 1380.4), (-84.5, 1384), (-85.8, 1377.6))
    link = loop(m, (-68.7, 1376), (-67.1, 1383.5), (-45.4, 1378.8), (-46.7, 1371.4))
    b = loop(m, (-46.7, 1371.4), (-60.7, 1374.3), (-62.4, 1365.5), (-6, 1353.7), (-5.2, 1357.3), (-4.7, 1361.9), (-3.8, 1365.1), (-1.4, 1368.6), (-2.6, 1370.1), (-40, 1377.7), (-45.4, 1378.8))
    c = loop(m, (20.1, 1346.7), (-1.4, 1368.6), (-3.8, 1365.1), (-4.7, 1361.9), (-5.2, 1357.3), (-4.6, 1354.1), (-3.4, 1350.9), (-1, 1347.9), (1.8, 1346.2), (4.8, 1344.9), (8, 1344.4), (11.6, 1344.9))
    d = loop(m, (11.6, 1344.9), (11.9, 1335.3), (49.7, 1343.4), (47.5, 1352.5), (20.1, 1346.7))
    def cut_b(s, x, z):
        if z > .7 and s.long > 30:
            return [slit(2, s.long - 3, 7.7, 1), slit(1, 9, 3.9, 1), slit(12, 20, 3.9, 1), slit(1.5, 8, .2, 2.4), slit(10, 12, .1, 2.5), slit(14, 22, .2, 2.4), slit(26, 36, 3.2, .9)]
        return [slit(4, s.long - 6, 6.4, 1)] if s.long > 30 else []
    def cut_d(s, x, z):
        if z > .7 and s.long > 15:
            return [slit(2, 12, 6.4, .9), slit(15, 25, 6.4, .9), slit(3, 7, 2.7, 1.8), slit(10, 11.4, 2.5, 2.3)]
        return [slit(5, 30, 7.2, .8)] if s.long > 30 else []
    volume(m, a, 7.6, lambda s, x, z: [slit(2, s.long - 2, 4.8, 1)] if s.long > 10 else [])
    volume(m, b, 9.6, cut_b)
    volume(m, link, 9.1, lambda s, x, z: [slit(2, s.long - 2, 6.2, 1), slit(3, 9, 2.6, 1.2)] if s.long > 15 else [])
    volume(m, c, 10.4, lambda s, x, z: [])
    volume(m, d, 9.4, cut_d)
    long = max(m.sides(b), key=lambda s: (facing(m, s)[1] > .7) * s.long)
    long.block(-1, long.long + .3, 9.3, 9.65, 2.6, CONCRETE)   # the roof that hangs over the yard
    long.block(.5, 21, 5.2, 5.4, 1, CONCRETE)
    m.over.append([(p[0], p[2]) for p in (long.at(t, 0, e) for t, e in ((0, 0), (0, 2.6), (long.long, 2.6), (long.long, 0)))][::-1])
    if sum(k[0] * l[1] - k[1] * l[0] for k, l in zip(m.over[-1], m.over[-1][1:] + m.over[-1][:1])) > 0:
        m.over[-1] = m.over[-1][::-1]
    # the glass keel over the library
    p, q, r, t = (m.local(*k) for k in ((15.5, 1347.6), (-.5, 1364), (-3, 1359.5), (9, 1346.2)))
    top = [((p[0] + t[0]) / 2, (p[1] + t[1]) / 2), ((q[0] + r[0]) / 2, (q[1] + r[1]) / 2)]
    quad = [p, q, r, t] if sum(k[0] * l[1] - k[1] * l[0] for k, l in zip([p, q, r, t], [q, r, t, p])) < 0 else [t, r, q, p]
    m.roof(quad, 10.3, top, 1.9, '#a9c3ca', 0, 209)
    for outline, high in ((a, 7.6), (b, 9.6), (link, 9.1), (c, 10.4), (d, 9.4)):
        m.solid(outline, high)
    m.gates = [(0, 3), (-10, 3)]
    return m


# ---------------------------------------------------------------------------------------------------------------------

def trams():
    """The Tram Museum, in the old power station of the trams beside the river: a tall pink front between white strips, with
    large arched windows, and next to it the dark wooden sheds where the trams go in."""
    pink, white, brick, wood, soft = '#cf9d90', '#f3efe6', '#a98a7d', '#4b3b34', '#c48f82'
    m = Model('tram museum', (276.2, 1673.7), (284.6, 1679.1), white, '#a9b6b8')
    m.low, side, high = -5, 15.4, 17.2
    half, depth = 10.05, 8.
    body = rectangle(-half, half, -depth - 4, 0)
    front, right, back, left = m.sides(body)
    strips = [.55, 5.2, 14.9, front.long - .55]
    tall = [2.9, 7.7, 12.4, 17.2]
    front.wall(m.low, 5.8, pink, [Hole(2.9, 1.1, 2.9, 3.2, 'arch', rim=.35, bars=(3, 1), sill=False), Hole(6.9, 1.3, 1.5, 2.9, 'arch', rim=.35, bars=(1, 2), sill=False),
                                  Hole(9.7, .05, 3, 4.3, 'arch', rim=.35, deep=.45, bars=(3, 1), sill=False, code=213), Hole(13.1, .05, 1.9, 4.2, 'arch', rim=.35, deep=.45, fill='#5d6866', bars=None, sill=False),
                                  Hole(17.2, .05, 3.3, 5.6, rim=.05, deep=.4, fill='#868c89', bars=None, sill=False)])
    for k in range(-2, 3):   # the sheets of the tall door
        front.panel(17.2 + k * .66 - .03, 17.2 + k * .66 + .03, .05, 5.6, '#6c726f', -.36)
    front.wall(5.8, 11.5, pink, [Hole(t, 7, 2.7, 4.2, 'arch', rim=.16, bars=(4, 5)) for t in tall])
    front.wall(11.5, side - 1.2, pink, [Hole(t, 11.9, 2.7, 1.8, rim=.1, bars=(4, 3), colour=soft) for t in tall])
    front.panel(0, front.long, side - 1.2, side, soft)
    front.panel(strips[1], strips[2], side, high, pink)
    for t in tall[1:3]:   # a white arch above two of them
        for k in range(8):
            a, b = math.pi * k / 8, math.pi * (k + 1) / 8
            front.quad(*((t + r * math.cos(g), 9.85 + r * math.sin(g), .12) for r, g in ((1.62, a), (1.86, a), (1.86, b), (1.62, b))), white)
        front.block(t - .2, t + .2, 11.3, 12, .25)
    front.block(0, front.long, m.low, 1, .12, white, 0, False)
    for v, h in ((5.7, .2), (6.65, .22), (11.45, .25)):
        front.block(0, front.long, v, v + h, .14)
    front.block(0, front.long, side - 1.4, side - .9, .3)
    # the empty field where the letters are
    a, b = strips[1] + .9, strips[2] - .9
    for s0, s1, v0, v1 in ((a, b, side - .5, side - .36), (a, b, high - .5, high - .36), (a, a + .14, side - .5, high - .36), (b - .14, b, side - .5, high - .36)):
        front.panel(s0, s1, v0, v1, white, .05)
    for s0, s1, v in ((0, strips[1], side), (strips[2], front.long, side), (strips[1], strips[2], high)):
        front.block(s0, s1, v, v + .3, .2, None, -.2)
        front.block(s0, s1, v - .05, v + .3, .2, None, -.6)
    for t, v in zip(strips, (side, high, high, side)):
        front.block(t - .55, t + .55, m.low, v + .5, .4, None, 0, False)
        front.block(t - .7, t + .7, v + .5, v + .8, .55)
        front.block(t - .7, t + .7, side - 1.5, side - 1.1, .55)
        u, _, w = front.at(t, 0, -.15)
        m.box(u - .55, u + .55, v, v + .8, w - .5, w + .5)
    for s0, s1 in ((strips[1], strips[1] + .01), (strips[2], strips[2] + .01)):
        front.quad((s0, side, 0), (s0, side, -.6), (s0, high, -.6), (s0, high, 0), pink)
    for s in (right, left):
        s.panel(0, s.long, m.low, side, pink)
        for t in (.5, 7.4):
            s.block(t - .5, t + .5, m.low, side + .4, .35, None, 0, False)
        s.block(0, s.long, side - .1, side + .3, .25)
        s.block(0, s.long, side - 1.4, side - .9, .25)
        s.block(0, s.long, m.low, 1, .1, None, 0, False)
    back.panel(0, back.long, m.low, side, brick)
    front.panel(strips[1], strips[2], side, high, brick, -.6)
    m.cap(body, side - .2, PLAIN, UNLIT)
    def hall(u0, u1, w0, w1, eaves, rise, wall, every=5.5, panes=True, over=.5):
        """A long shed with a clay roof and a strip of glass along its ridge."""
        for k, s in enumerate(m.sides(rectangle(u0, u1, w0, w1))):
            s.panel(0, s.long, m.low, eaves, wall)
            if k in (1, 3) and panes:
                s.flat_windows(round(s.long / every), eaves - 3, 1.8, 1.9, .8, s.long - .8, .15, '#d8cfc4')
        m.gable(u0, u1, w0, w1, eaves, rise, TILE_ROOF, wall, over=over)
        c, h = (u0 + u1) / 2, rise / ((u1 - u0) / 2)
        for k in (-1, 1):
            m.quad((c + k * .2, eaves + rise + .02, w1 - 2), (c + k * 1.5, eaves + rise + .08 - 1.5 * h, w1 - 2), (c + k * 1.5, eaves + rise + .08 - 1.5 * h, w0 + 2), (c + k * .2, eaves + rise + .02, w0 + 2), '#9fb2b6', UNLIT)
    hall(-half, half - .3, -125, -depth - 4, 12, 4.1, brick)
    # lower halls to the left. They climb with the hill behind them
    hall(-27.2, -half, -28, 0, 5.8, 2.6, pink, 4.4)
    hall(-27.2, -half, -55.6, -28, 10.3, 2.8, brick)
    hall(-31.5, -half, -120, -55.6, 13.2, 3, brick)
    s = Side(m, (-27.2, 0), (-half, 0))
    for t in between(.6, s.long - .4, 4):
        s.glazing(t - 1.1, t + 1.1, 1.2, 3.7, 3, 2, .06, .09)
        s.block(t - 1.5, t + 1.5, 3.9, 4.15, .2)
    s.block(0, s.long, m.low, 1, .1, None, 0, False)
    for t in (.4, s.long - .5):
        s.block(t - .4, t + .4, m.low, 6, .3, None, 0, False)
    # the sheds for the trams: a wooden gable over a wide dark opening
    for u0, u1, rise in ((half + .1, 27.2, 4.2), (27.2, 38.4, 3)):
        hall(u0, u1, -58, -depth, 6.4, rise, wood, panes=False, over=.7)
        hall(u0, u1, -111, -58, 11.3, rise, brick, over=.4)
        f = Side(m, (u0, -depth), (u1, -depth))
        f.panel(.7, f.long - .7, m.low, 5, '#1f1d1f', .05, UNLIT)
        for t in (.35, f.long - .35):
            f.block(t - .35, t + .35, m.low, 6.3, .3, pink if u0 > 20 else white, 0, False)
        f.block(0, f.long, 4.9, 5.1, .25, '#5b4a42')
        n = round(f.long / .8)
        for k in range(1, n):   # the boards of the gable
            t = f.long * k / n
            f.panel(t - .04, t + .04, 5.1, 6.4 + rise * (1 - abs(2 * t / f.long - 1)) - .1, '#392c27', .03, m.light + FINE)
        for a, b in ((0, f.long / 2), (f.long, f.long / 2)):   # the red edge of the roof
            f.quad((a, 6.2, .75), (b, 6.2 + rise, .75), (b, 6.5 + rise, .75), (a, 6.5, .75), '#9c4a35')
        for t in between(0, f.long, 3 if u0 < 20 else 2):   # rails that come out
            for k in (-.5, .5):
                f.block(t + k - .05, t + k + .05, .02, .05, 1.2, '#6d6a66')
    for o, h in ((rectangle(-half, half, -125, 0), 12), (rectangle(-27.2, -half, -28, 0), 5.8), (rectangle(-27.2, -half, -55.6, -28), 10.3),
                 (rectangle(-31.5, -half, -120, -55.6), 13.2), (rectangle(half, 38.4, -58, -depth), 6.4), (rectangle(half, 38.4, -111, -58), 11.3)):
        m.solid(o, h)
    # open to the streets around it, for the trams. The streets lie over its edges
    m.yards = [loop(m, (268, 1635), (255, 1634), (244, 1645), (237, 1654), (227, 1669), (239, 1677), (262, 1692), (273, 1700), (302, 1720), (304, 1717), (324, 1688), (313, 1687.6), (300, 1676), (262, 1660))]
    m.gates = [(0, 3), (-7, 3)]
    return m


LANDMARKS = [paco, cardosas, comercio, soares, andresen, towers, wing, trams]
OLD = {'paco episcopal', 'cardosas', 'soares dos reis'}
