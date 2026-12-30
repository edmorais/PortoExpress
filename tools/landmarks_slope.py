"""The slope between Batalha and the river: the longest piece of the Fernandina wall that still stands, with its three
towers and the rock below, and the funicular of Guindais beside it. See landmarks.py.

Both follow the ground, so their heights are given in metres above the sea, and Model.base only moves them all down. The
cabin of the funicular is not part of the model, because it moves: src/city/funicular.ts, with the line in `track`.
"""
import math
from model_kit import (DARK, DOOR, FINE, IRON, PANE, TILE_ROOF, UNLIT, WHITE, Hole, Lifted, Model, Side, between, grown, row)
from landmarks_north import loop
from landmarks_town import side_at

STONE, PALER, DUSKY, CONCRETE, SHADE = '#b3a78f', '#c4b99f', '#9a8e78', '#b9b7af', '#8f8d86'
ROCK, GRASS = ('#a09482', '#92876f', '#aca08c', '#867b68'), ('#7f8f4a', '#6f8443')

# the middle of the wall from north to south (x, z), its top, and the ground there
WALL = [(2316.7, 2203.7, 54, 45.4), (2311.4, 2230.7, 53.4, 44.4), (2304.7, 2251.5, 52.6, 43.6), (2300.5, 2262, 52.1, 43.2), (2294.7, 2275.6, 51.2, 42.4), (2287.6, 2291, 49.8, 41), (2280.2, 2303.8, 48.4, 39.6),
        (2271.9, 2316.4, 46.8, 38), (2258.8, 2337.7, 45.2, 34), (2247.6, 2354.8, 44.3, 28), (2237.6, 2369.8, 43.5, 21), (2235, 2374.4, 43.3, 17.5)]
THICK = 1.15   # half of it
TOWERS = [(((2319, 2195.6), (2326.9, 2197.3), (2325.2, 2205.4), (2317.3, 2203.7)), 57.6, 44), (((2303.1, 2259.1), (2309.5, 2261.4), (2307.3, 2267.3), (2300.7, 2265)), 55.6, 42), (((2232.7, 2374), (2237.9, 2374.9), (2237, 2380), (2231.8, 2379.1)), 47, 14)]

# the track of the funicular: from the station by the river up to where it goes into the ground, and how high its rails are
FOOT, HEAD = (2247.5, 2404), (2300.5, 2285)
RAILS = [(0, 6), (6, 7.1), (12, 9.5), (18, 12.2), (24, 15.6), (30, 19), (36, 22.2), (42, 25), (48, 27.6), (54, 29.8), (60, 31.7), (66, 33.4), (72, 34.8), (80, 36.3), (88, 37.6), (96, 38.7), (104, 39.6), (112, 40.3), (130, 41.4)]
GALLERY = 111   # from here on it is under a roof


def track():
    """The line of the cabin for the game: x, height of the rails, z. It stops inside the station and inside the gallery."""
    long = math.dist(FOOT, HEAD)
    return [[round(FOOT[0] + (HEAD[0] - FOOT[0]) * t / long, 2), y, round(FOOT[1] + (HEAD[1] - FOOT[1]) * t / long, 2)] for t, y in [(2.5, 6.5)] + [r for r in RAILS if 2.5 < r[0] <= 112] + [(118, 40.7)]]


def right_way(points):
    """An outline (u, w) in the order that Side needs."""
    return points if sum(a[0] * b[1] - a[1] * b[0] for a, b in zip(points, points[1:] + points[:1])) < 0 else points[::-1]


def merlons(side, s0, s1, v0, v1, every=1.95, high=1.55, thick=.6):
    """Teeth with a point along a wall whose top goes from v0 to v1."""
    n, m = max(2, round((s1 - s0) / every)), side.model
    for k, s in enumerate(between(s0, s1, n)):
        v, h = v0 + (v1 - v0) * (s - s0) / (s1 - s0), high * (.92 + .16 * m.luck.random())
        a, b, colour = s - .52, s + .52, m.luck.choice((STONE, PALER, DUSKY))
        side.block(a, b, v - .4, v + h * .72, thick, colour, -thick, False)
        side.panel(a, b, v - .4, v + h * .72, colour, -thick)
        top = side.at(s, v + h, -thick / 2)
        p = [side.at(*q) for q in ((a, v + h * .72, 0), (b, v + h * .72, 0), (b, v + h * .72, -thick), (a, v + h * .72, -thick))]
        for q, r in zip(p, p[1:] + p[:1]):
            m.tri(q, r, top, colour)


def stones(side, v0, v1, low):
    """Some blocks of a rough wall are lighter or darker. v0, v1: its top at both ends, low: the ground."""
    m = side.model
    for _ in range(int(side.long * 1.3)):
        s, wide = m.luck.random() * (side.long - 1.6), .8 + .7 * m.luck.random()
        top = v0 + (v1 - v0) * s / side.long
        v = low + .5 * m.luck.randrange(max(1, int((top - low) / .5) - 1))
        if v + .5 < top - .3:
            side.panel(s, s + wide, v, v + .46, m.luck.choice((PALER, DUSKY)), .02, m.light + FINE)


def muralha():
    """The wall: a long line of rough granite with pointed teeth, and three towers, of which the last stands on the rock
    above the river."""
    m = Model('fernandina wall', (2289, 2288.3), (2294.7, 2275.6), STONE)
    m.base = 36.
    h = lambda y: y - m.base
    points = [m.local(x, z) for x, z, _, _ in WALL]
    n = len(points)
    aside = []   # the direction across the wall at each point
    for k in range(n):
        a, b = points[max(0, k - 1)], points[min(n - 1, k + 1)]
        d = math.dist(a, b)
        aside.append((-(b[1] - a[1]) / d, (b[0] - a[0]) / d))
    east, west = ([(p[0] + a[0] * THICK * k, p[1] + a[1] * THICK * k) for p, a in zip(points, aside)] for k in (-1, 1))
    if east[5][1] < west[5][1]:   # east is the side that looks at the funicular
        east, west = west, east
    for k in range(n - 1):
        top, low = [h(WALL[j][2]) for j in (k, k + 1)], h(min(WALL[k][3], WALL[k + 1][3]))
        for p, q, outer in ((east[k], east[k + 1], True), (west[k], west[k + 1], False)):
            a, b, t = p, q, top
            s = Side(m, a, b)
            mid = [(a[i] + b[i]) / 2 for i in (0, 1)]
            if (s.n[0] * (mid[0] - (points[k][0] + points[k + 1][0]) / 2) + s.n[1] * (mid[1] - (points[k][1] + points[k + 1][1]) / 2)) < 0:
                a, b, t = q, p, top[::-1]
                s = Side(m, a, b)
            s.quad((0, low - 4, 0), (s.long, low - 4, 0), (s.long, t[1], 0), (0, t[0], 0), STONE)
            stones(s, *t, low - .5)
            if outer:
                merlons(s, .1, s.long - .1, *t)
        m.quad(*((p[0], v, p[1]) for p, v in ((west[k], top[0]), (east[k], top[0]), (east[k + 1], top[1]), (west[k + 1], top[1]))), DUSKY)
        m.solid(right_way([east[k], east[k + 1], west[k + 1], west[k]]), max(top) + 1)
    for outline, top, low in TOWERS:
        p = loop(m, *outline)
        for s in m.sides(p):
            s.wall(h(low) - 5, h(top), STONE, [Hole(s.long / 2, h(top) - 5.5, .35, 1.5, rim=.1, deep=.4, fill=DARK, bars=None)])
            stones(s, h(top), h(top), h(low))
            merlons(s, .1, s.long - .1, h(top), h(top), 1.75, 1.7)
            s.block(0, s.long, h(top) - .75, h(top) - .5, .12)
        m.cap(p, h(top), DUSKY)
        m.solid(p, h(top) + 1)
    # the rock under the last part
    ring = [(2273.4, 2316.8), (2266.5, 2327.8), (2259.8, 2338.5), (2252.9, 2348.9), (2246, 2359.4), (2239.7, 2369.2), (2238.6, 2374.7), (2237.4, 2380.5), (2231.4, 2379.5), (2232.2, 2373.7), (2235.6, 2369.3), (2242.8, 2358.7), (2250.1, 2347.9), (2257.3, 2336.9), (2264.3, 2326.4), (2270, 2316)]
    def at(z, table):
        for (a, u), (b, v) in zip(table, table[1:]):
            if z <= b:
                return u + (v - u) * max(0, z - a) / (b - a)
        return table[-1][1]
    crest = lambda z: at(z, [(2316, 37), (2338, 36.6), (2370, 34), (2381, 32.6)])
    ground = lambda z: at(z, [(2316, 37), (2338, 33.6), (2350, 29), (2360, 25), (2370, 20), (2381, 14)])
    base = loop(m, *ring)
    rows = 4
    def spot(j, k):
        u, w = grown(base, .25 + 1.45 * j)[k]
        _, z = m.world(*base[k])
        shake = [(m.luck.random() - .5) * (0 if j == 0 else 1.7) for _ in range(3)]
        return u + shake[0], h(crest(z) + (ground(z) - 3.5 - crest(z)) * j / rows) + shake[1] * (0 if j == rows else 1), w + shake[2]
    mesh = [[spot(j, k) for k in range(len(base))] for j in range(rows + 1)]
    for j in range(rows):
        for k in range(len(base)):
            i = (k + 1) % len(base)
            a, b, c, d = mesh[j + 1][k], mesh[j + 1][i], mesh[j][i], mesh[j][k]
            for t in ((a, b, c), (a, c, d)) if (j + k) % 2 else ((a, b, d), (b, c, d)):
                m.tri(*t, m.luck.choice(GRASS if m.luck.random() < (.45 if j == 0 else .16) else ROCK), UNLIT)
    m.cap(right_way([(p[0], p[2]) for p in mesh[0]]), h(33.2), ROCK[0], UNLIT)
    m.gates = [(0, 3)]
    return m


# ---------------------------------------------------------------------------------------------------------------------

def funicular():
    """The funicular: a concrete channel with two rails up the steep slope, a glass station by the river, and a roof over
    the track where it goes into the hill. Beside that stands the old house of the first lift."""
    m = Model('funicular', FOOT, (FOOT[0] + 9.13, FOOT[1] + 4.07), CONCRETE, '#d5d8d6')
    m.base, m.low = 4., -4
    h = lambda y: y - m.base
    half, wall = 1.75, .28
    steps = [(-t, h(y)) for t, y in RAILS]
    for (w0, v0), (w1, v1) in zip(steps, steps[1:]):
        slab = lambda u0, u1, d0, d1, colour, code=None: m.quad((u0, v0 + d0, w0), (u1, v0 + d1, w0), (u1, v1 + d1, w1), (u0, v1 + d0, w1), colour, code)
        slab(-half, half, -.18, -.18, SHADE)
        for k in (-1, 1):
            a, b = k * half, k * (half + wall)
            slab(a, a, -.18, .85, CONCRETE)
            slab(a, b, .85, .85, '#cfcdc5')
            slab(b, b, .85, -4.2, CONCRETE)
            for u in (k * .5, k * .64):   # a rail
                slab(u, u, -.18, 0, IRON, UNLIT)
            slab(k * .5, k * .64, 0, 0, '#8b8f92', UNLIT)
            m.tri((b, v0 + .85, w0), (b, v1 + .85, w1), (b, v1 + 1.75, w1), ('#000000', '#000000', '#ffffff'), 203)
            m.tri((b, v0 + .85, w0), (b, v1 + 1.75, w1), (b, v0 + 1.75, w0), ('#000000', '#ffffff', '#ffffff'), 203)
        n = max(1, round((w0 - w1) / 1.5))
        for k in range(n):   # sleepers
            f, g = (k + .35) / n, (k + .65) / n
            m.quad(*((u, v0 + (v1 - v0) * e - .12, w0 + (w1 - w0) * e) for u, e in ((-1.05, f), (1.05, f), (1.05, g), (-1.05, g))), '#b1afa7', UNLIT + FINE)
    # the roof over the upper end: a frame with a round arch, and plain walls that go into the hill
    y = next(h(a) for t, a in RAILS if t >= GALLERY)
    side = Side(m, (-2.75, -GALLERY), (2.75, -GALLERY))
    side.wall(y - 4, y + 5, CONCRETE, [Hole(2.75, y - .5, 3.9, 4.8, 'arch', rim=.3, deep=5.5, fill='#26292c', bars=None, sill=False, code=UNLIT)])
    side.block(-.15, 5.65, y + 4.8, y + 5.2, .35)
    for u in (-2.75, 2.75):
        m.quad((u, y - 4, -GALLERY), (u, y - 4, -131), (u, y + 5, -131), (u, y + 5, -GALLERY), CONCRETE)
    m.quad((-2.75, y - 4, -131), (2.75, y - 4, -131), (2.75, y + 5, -131), (-2.75, y + 5, -131), CONCRETE)
    m.quad((-2.75, y + 5, -GALLERY), (2.75, y + 5, -GALLERY), (2.75, y + 5, -131), (-2.75, y + 5, -131), '#a3a199', UNLIT)
    # the station by the river: glass between concrete walls, open towards the track
    u0, u1, w0, w1, top = -4.6, 4.6, -4, 6.4, 6.6
    for s in (Side(m, (u0, w1), (u1, w1)), Side(m, (u1, w1), (u1, w0))):
        s.panel(0, s.long, m.low, .3, SHADE)
        s.glazing(.3, s.long - .3, .3, 5.6, round(s.long / 1.8), 3, .04, .08, code=214)
        for t in (.2, s.long - .2):
            s.block(t - .2, t + .2, m.low, top, .1, CONCRETE, 0, False)
        s.panel(0, s.long, 5.6, top, CONCRETE)
    s = Side(m, (u0, w0), (u0, w1))
    s.panel(0, s.long, m.low, top, CONCRETE)
    s = Side(m, (u1, w0), (u0, w0))   # to the hill, with the way out for the cabin
    s.wall(m.low, top, CONCRETE, [Hole(4.6, 1.9, 3.5, 4.2, rim=.12, deep=2.2, fill='#26292c', bars=None, code=UNLIT)])
    m.moulding([(u0, w1), (u1, w1), (u1, w0), (u0, w0)], [(top - .1, 0), (top - .1, .8), (top + .3, .8), (top + .3, 0)], '#d2d0c8', False)
    m.cap([(u0, w1), (u1, w1), (u1, w0), (u0, w0)], top + .3, '#a3a199', UNLIT)
    # the old house beside the upper end
    house = loop(m, (2311.8, 2272.4), (2319.7, 2276.1), (2314.5, 2287.9), (2320.7, 2290.9), (2317.2, 2302), (2309.2, 2298.2), (2307.4, 2302.3), (2299.8, 2298.8))
    foot, eaves = h(42.2), h(47.6)
    for s in m.sides(house):
        s.wall(foot - 8, eaves, STONE, row(s, max(1, round(s.long / 4.2)), foot + 2, 1.1, 1.9, .5, s.long - .5, rim=.24, colour=PALER) if s.long > 5 else [])
        s.panel(0, s.long, eaves - .5, eaves, PALER, .1)
    m.cornice(house, eaves + .1, .4, .45, PALER)
    for quad, ridge in ((((2311.8, 2272.4), (2319.7, 2276.1), (2307.4, 2302.3), (2299.8, 2298.8)), ((2313.8, 2278.3), (2305.6, 2296.5))), (((2314.5, 2287.9), (2320.7, 2290.9), (2317.2, 2302), (2309.2, 2298.2)), ((2313, 2291.6), (2316, 2296.5)))):
        m.roof(loop(m, *quad), eaves + .1, [m.local(*p) for p in ridge], 2.2, TILE_ROOF, .4)
    m.solid(house, eaves)
    m.solid([(u0, w1), (u1, w1), (u1, w0), (u0, w0)], top)
    ends = [(4, 60), (60, GALLERY), (GALLERY, 131)]
    for a, b in ends:
        wide = 2.75 if a == GALLERY else half + wall
        m.solid([(-wide, -a), (wide, -a), (wide, -b), (-wide, -b)], h(45.6 if a == GALLERY else 42 if a == 60 else 33.5))
    m.gates = [(0, 8)]
    return m


LANDMARKS = [muralha, funicular]
BARRIERS = {459911510, 1567139551, 1567139552, 1567139553}   # the same wall and its towers in the street data
OLD = {'fernandina wall'}
