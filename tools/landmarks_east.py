"""The landmarks of the stadium and the east: the Dragão stadium with the arena beside it, the church and the glass tower of
Antas, the church of Bonfim, Campanhã station with its platforms, the bus terminal behind it, and the palace of Freixo.
See landmarks.py.
"""
import math
from model_kit import (CLOCK, DARK, DOOR, FINE, GLASS, IRON, PANE, TILE_ROOF, UNLIT, WHITE, WINE, Hole, Lifted, Model, Side,
                       between, crown, cut_up, grown, mirrored, rectangle, regular, row)
from landmarks_west import ring

CONCRETE, PLASTER, GRASS = '#cbc8bf', '#efeee8', ('#6fae45', '#5f9c3b')


def bar(m, p, q, r, colour, code=None):
    """A thin beam between two points (u, v, w): two flat strips through each other."""
    d = [b - a for a, b in zip(p, q)]
    flat = math.hypot(d[0], d[2])
    side = (-d[2] / flat * r, 0, d[0] / flat * r) if flat > 1e-6 else (r, 0, 0)
    long = math.hypot(flat, d[1])
    up = (-d[0] * d[1] / flat / long * r, flat / long * r, -d[2] * d[1] / flat / long * r) if flat > 1e-6 else (0, 0, r)
    for x in (side, up):
        m.quad(*(tuple(a + k * b for a, b in zip(e, x)) for e, k in ((p, -1), (q, -1), (q, 1), (p, 1))), colour, code)


# ---------------------------------------------------------------------------------------------------------------------

def dragao():
    """The stadium: a round terrace with a white wall around it, two high stands on the long sides, low ones at the ends
    where one can look in, and above all of it a roof that hangs from two long lattice arches."""
    m = Model('dragao stadium', (4407.5, 215.3), (4408.5, 215.3), CONCRETE)
    c, big, floor, field, n, m.low = -120.7, 120.7, 3.5, -5.5, 80, -12
    m.gates = [(-121.5, c)]
    turn = [2 * math.pi * k / n for k in range(n + 1)]      # from the south over the east

    def oval(a, b, e=2.):
        """How far an oval reaches in each direction. a: to the east and west, b: to the south and north, e: 2 round, more squarer."""
        return lambda t: ((abs(math.sin(t)) / a) ** e + (abs(math.cos(t)) / b) ** e) ** (-1 / e)

    def at(t, r, v):
        return r * math.sin(t), v, c + r * math.cos(t)

    def strip(ks, r0, v0, r1, v1, colour, code=None):
        """A band between two curves. Radii and heights can differ for each direction, and so can the colour for each piece."""
        f = [x if callable(x) else (lambda t, x=x: x) for x in (r0, v0, r1, v1)]
        for k in ks:
            a, b = turn[k % n], turn[k % n + 1]
            m.quad(at(a, f[0](a), f[1](a)), at(b, f[0](b), f[1](b)), at(b, f[2](b), f[3](b)), at(a, f[2](a), f[3](a)), colour(k) if callable(colour) else colour, code)
    everywhere, east, west = range(n), range(8, 32), range(48, 72)
    sides, ends = [*east, *west], [k for k in range(n) if not (8 <= k < 32 or 48 <= k < 72)]
    # the terrace and its wall, open below on the low side of the hill
    line = [at(t, big, 0)[::2] for t in turn[:-1]]
    m.solid(line, 14)
    for k, s in enumerate(m.sides(line)):
        s.panel(0, s.long, m.low, 4.5, PLASTER)
        s.block(0, .4, m.low, 4.5, .15, '#d8d6cd', under=False)
        if k % 5 in (1, 2, 3) and k < 44:
            s.panel(.4, s.long, m.low, -.6, DARK, .06, UNLIT)
            s.glazing(1.4, s.long - 1, m.low, -1.2, 3, 5, .1, .12, '#8a9196')
            s.block(0, s.long, -.6, -.1, .5, '#d8d6cd')
    strip(everywhere, big, 4.5, big - .6, 4.5, PLASTER)
    strip(everywhere, big - .6, 4.5, big - .6, floor, PLASTER)
    low = oval(69, 87, 3)
    strip(everywhere, big - .6, floor, low, floor, '#8b939b')
    for k in range(n):      # blue stripes on the ground
        a = turn[k]
        m.quad(at(a, 117, floor + .05), at(a + .035, 117, floor + .05), at(a + .06, 107, floor + .05), at(a + .025, 107, floor + .05), '#4a8fc0')
    # the grass
    m.box(-46, 46, m.low, field, c - 67, c + 67, '#5d8f3e', UNLIT)
    u0, u1, w0, w1 = -34, 34, c - 52.5, c + 52.5
    for k in range(14):
        a, b = c - 60 + 120 * k / 14, c - 60 + 120 * (k + 1) / 14
        m.quad((-39, field + .12, a), (39, field + .12, a), (39, field + .12, b), (-39, field + .12, b), GRASS[k % 2], UNLIT)
    mark = lambda a, b, d, e: m.quad((a, field + .24, d), (b, field + .24, d), (b, field + .24, e), (a, field + .24, e), '#eef0e6', UNLIT)
    for a, b, d, e in ((u0, u0 + .3, w0, w1), (u1 - .3, u1, w0, w1), (u0, u1, w0, w0 + .3), (u0, u1, w1 - .3, w1), (u0, u1, c - .15, c + .15)):
        mark(a, b, d, e)
    for k in (-1, 1):
        for wide, deep in ((20.2, 16.5), (9.2, 5.5)):
            e = c + k * (52.5 - deep)
            mark(-wide, wide, e - .15, e + .15)
            for u in (-wide, wide):
                mark(u - .15, u + .15, *sorted((e, c + k * 52.5)))
        for u in (-3.7, 3.7):   # the goals
            m.box(u - .1, u + .1, field, field + 2.4, c + k * 52.6 - .1, c + k * 52.6 + .1, '#f4f4f0', UNLIT)
        m.box(-3.7, 3.7, field + 2.3, field + 2.5, c + k * 52.6 - .1, c + k * 52.6 + .1, '#f4f4f0', UNLIT)
    circle = regular(0, c, 9.15, 20)
    for p, q in zip(circle, circle[1:] + circle[:1]):
        r = lambda t: (t[0] * .965, c + (t[1] - c) * .965)
        m.quad((p[0], field + .24, p[1]), (q[0], field + .24, q[1]), (r(q)[0], field + .24, r(q)[1]), (r(p)[0], field + .24, r(p)[1]), '#eef0e6', UNLIT)
    # the lower seats, all around
    blue = ('#2f57a4', '#294d95')
    inside = oval(43, 64.5, 10)
    mix = lambda f, g, x: (lambda t: f(t) + (g(t) - f(t)) * x)
    strip(everywhere, inside, field, inside, field + 1.1, '#dfe0dc')
    for j in range(3):
        v = lambda x: field + 1.1 + (floor - field - 1.1) * x
        strip(everywhere, mix(inside, low, j / 3), v(j / 3), mix(inside, low, (j + 1) / 3), v((j + 1) / 3), lambda k: blue[(k + j) % 2], UNLIT)
    for k in range(0, n, 2):    # steps between the seats
        a, b = turn[k] - .006, turn[k] + .006
        m.quad(at(a, inside(a), field + 1.2), at(b, inside(b), field + 1.2), at(b, low(b), floor + .1), at(a, low(a), floor + .1), '#c9ccd0', UNLIT)
    # the roof: high over the long sides, lower at both ends
    out, hole = oval(108, 112, 2.1), oval(46, 69, 6)
    wave = lambda t: abs(math.sin(t)) ** 1.6
    rim, lip = (lambda t: 22 + 13 * wave(t)), (lambda t: 23.5 + 7 * wave(t))
    under = lambda t, r: lip(t) + (rim(t) - lip(t)) * (r - hole(t)) / (out(t) - hole(t))
    for a, b, colour in ((0, .34, '#cfe0e4'), (.34, 1, '#e6e7e2')):
        r0, r1 = mix(hole, out, a), mix(hole, out, b)
        for lift, shade in ((0, '#b9bfbf'), (1.2, colour)):
            strip(everywhere, r0, lambda t: under(t, r0(t)) + lift, r1, lambda t: under(t, r1(t)) + lift, shade, UNLIT if lift else None)
    strip(everywhere, out, lambda t: rim(t) - .8, out, lambda t: rim(t) + 1.3, '#f1f0ea')
    strip(everywhere, hole, lambda t: lip(t) - .3, hole, lambda t: lip(t) + 1.3, '#f1f0ea')
    for k in range(0, n, 2):    # beams below it and ribs on top
        t = turn[k]
        p, q = at(t, hole(t), lip(t) - .5), at(t, out(t) - 3, rim(t) - .5)
        bar(m, p, q, .45, '#dcdcd6')
        m.quad(*(at(t, r, under(t, r) + 1.2 + e) for r, e in ((hole(t), 0), (out(t), 0), (out(t), .5), (hole(t), .5))), '#f1f0ea', UNLIT)
    # the two high stands
    front, face = oval(67, 85, 3), oval(101, 104, 2.2)
    back = lambda t: face(t) - 2.5
    top = lambda t: min(27.5, under(t, back(t)) - 2)
    strip(sides, low, floor, front, 7.2, '#8a9196')
    for k in sides:             # rooms behind glass, between the two rows of seats
        a, b = turn[k] + .008, turn[k + 1] - .008
        m.quad(*(at(t, low(t) + (front(t) - low(t)) * x - .1, floor + 3.7 * x) for t, x in ((a, .3), (b, .3), (b, .92), (a, .92))), PANE, m.window())
    strip(sides, front, 7.2, front, 8.6, '#eceae3')
    for j in range(4):
        v = lambda x: (lambda t: 8.6 + (top(t) - 8.6) * x)
        strip(sides, mix(front, back, j / 4), v(j / 4), mix(front, back, (j + 1) / 4), v((j + 1) / 4), lambda k: blue[(k + j) % 2], UNLIT)
    for k in [k for k in sides if k % 2 == 0]:
        a, b = turn[k] - .005, turn[k] + .005
        m.quad(at(a, front(a), 8.7), at(b, front(b), 8.7), at(b, back(b), top(b) + .1), at(a, back(a), top(a) + .1), '#c9ccd0', UNLIT)
    strip(sides, back, top, back, lambda t: under(t, back(t)), PLASTER)
    for k in (8, 32, 48, 72):   # their ends
        t = turn[k]
        m.face([at(t, r, v) for r, v in ((face(t), floor), (face(t), under(t, face(t))), (back(t), under(t, back(t))), (back(t), top(t)), (front(t), 8.6), (front(t), floor))], '#f1f0ea')
        m.face([at(t, r, v) for r, v in ((face(t), 21), (face(t) + 4, under(t, face(t)) + .1), (face(t), under(t, face(t)) + .1))], '#dbdad2')
    # outside: doors in the shade, bands of concrete and of blue glass, and slats that lean out below the roof
    less = lambda d: (lambda t: face(t) - d)
    strip(sides, less(3), floor, less(3), 8, '#8a9196')
    strip(sides, less(3), 8, face, 8, '#b9b6ad')
    for v0, v1, glass in ((8, 10.4, 0), (10.4, 14, 1), (14, 16.4, 0), (16.4, 19, 1), (19, 21, 0)):
        strip(sides, less(.4 * glass), v0, less(.4 * glass), v1, '#7f99aa' if glass else CONCRETE)
        if not glass:
            for v in (v0, v1):
                strip(sides, less(.4), v, face, v, CONCRETE)
    for k in sides:
        s = Side(m, at(turn[k], face(turn[k]), 0)[::2], at(turn[k + 1], face(turn[k + 1]), 0)[::2])
        for v0, v1 in ((10.4, 14), (16.4, 19)):
            for j in range(2):
                s.panel(s.long * j / 2 + .1, s.long * (j + 1) / 2 - .1, v0 + .1, v1 - .1, '#5b8db4', -.3, m.window())
        s.glazing(.3, s.long - .3, floor, 7.6, 3, 2, -2.9, .1, '#8a9196')
        if k % 2 == 0:
            m.box(*(lambda u, w: (u - .5, u + .5, floor, 8, w - .5, w + .5))(*at(turn[k], face(turn[k]) - .8, 0)[::2]))
    for j in range(5):
        lean = lambda x: (lambda t: face(t) + 4 * x)
        v = lambda x: (lambda t: 21 + (under(t, face(t)) + .1 - 21) * x)
        strip(sides, lean(j / 5), v(j / 5), lean((j + 1) / 5), v((j + 1) / 5), '#f4f3ee' if j % 2 else '#dbdad2')
    # both ends are open above the lower seats: pillars, and a white fence
    for k in (-1, 1):
        for u in (-42, 42):
            w = c + k * 97
            t = math.atan2(u, w - c)
            m.box(u - 2.3, u + 2.3, floor, under(t, math.hypot(u, 97)) + 6, w - 7.5, w + 7.5, '#aeaba3')
            m.box(u - 2.6, u + 2.6, under(t, math.hypot(u, 97)) + 3, under(t, math.hypot(u, 97)) + 5.4, w - 7.8, w + 7.8, '#6e767c', UNLIT)
        for u in (-13, 13):
            m.box(u - 1.6, u + 1.6, floor, 24, c + k * 98 - 3.5, c + k * 98 + 3.5, '#aeaba3')
    fence = oval(76, 93, 3)
    strip(ends, fence, floor, fence, floor + 2.6, '#f6f5f0')
    m.box(-8, 8, 12.5, 20.5, c + 80, c + 80.8, DARK, UNLIT)     # a screen
    bar(m, (-7, 20, c + 80.4), (-7, 24, c + 80.4), .2, IRON); bar(m, (7, 20, c + 80.4), (7, 24, c + 80.4), .2, IRON)
    # the lattice arches
    white, parts, reach = '#f4f4f0', 18, 97
    for x in (-43.5, 43.5):
        def low_(w, d):
            u = x + d
            return u, max(under(math.atan2(u, w), max(math.hypot(u, w), hole(math.atan2(u, w)))) + 1.3, 24), c + w
        top_ = lambda w: (x, 45 - 18 * (w / reach) ** 2, c + w)
        places = [-reach + 2 * reach * k / parts for k in range(parts + 1)]
        for a, b in zip(places, places[1:]):
            h = (a + b) / 2
            for d in (-2.6, 2.6):
                bar(m, low_(a, d), low_(b, d), .4, white)
                bar(m, low_(a, d), top_(h), .24, white); bar(m, low_(b, d), top_(h), .24, white)
            bar(m, low_(a, -2.6), low_(a, 2.6), .2, white)
        peaks = [places[0]] + [(a + b) / 2 for a, b in zip(places, places[1:])] + [places[-1]]
        for a, b in zip(peaks, peaks[1:]):
            bar(m, top_(a), top_(b), .55, white)
    return m


# ---------------------------------------------------------------------------------------------------------------------

def arena():
    """The sports hall beside the stadium: a long white box with sharp corners that hangs over a dark blue ground floor."""
    m = Model('dragao arena', (4509.4, -62.1), (4497, -47.4), '#e9e8e2')
    m.low = -12
    m.gates = [(0, 1), (17, 1), (19, -12)]
    line = [(-19.2, 0), (19.2, 0), (18, -12), (17.7, -23.4), (18.2, -34), (19.3, -43.8), (20.9, -53.1), (22.9, -62.6), (25.6, -72.5), (29, -82.2), (32.2, -90.3), (36.8, -99.8), (41.8, -108.7), (47.8, -117.8), (55.8, -128.9),
            (35.9, -145), (27.6, -139.8), (14.8, -131.2), (6.1, -123), (-2.4, -112.9), (-8.7, -102.6), (-13.8, -90.6), (-17, -78.8), (-18.4, -66.7)]
    m.solid(line, 12)
    top, foot = 14, 4.4
    inner = grown(line, -3)
    for i, s in enumerate(m.sides(line)):
        n = max(1, round(s.long / 3.4))
        base = foot if i < 14 else -1.5
        for k in range(n):
            s.panel(s.long * k / n, s.long * (k + 1) / n, base, top, '#f0efea' if k % 2 else '#e3e2dc')
        if i < 14:      # the side of the streets: doors in the shade
            t = Side(m, inner[i], inner[i + 1])
            t.panel(0, t.long, m.low, foot, '#2c3f63')
            if t.long > 6:
                t.glazing(1, t.long - 1, .3, 3.4, max(2, round(t.long / 2.2)), 1, .06, .12, '#24324f')
            m.quad((*s.a[:1], foot, s.a[1]), (s.b[0], foot, s.b[1]), (inner[i + 1][0], foot, inner[i + 1][1]), (inner[i][0], foot, inner[i][1]), '#c9c8c2')
        else:           # the side of the motorway: a grey foot down the slope
            s.panel(0, s.long, m.low, base, '#a9a7a0')
            s.block(0, s.long, base - .3, base, .25, '#c9c8c2')
            if s.long > 9:
                s.glazing(1.5, s.long - 1.5, 9.8, 11.6, max(2, round(s.long / 3)), 1, .02, .1, '#c9c8c2')
    for a, b in ((line[14], inner[14]), (inner[0], line[0])):
        s = Side(m, a, b)
        s.panel(0, s.long, m.low, foot, '#e3e2dc')
    m.moulding(line, [(top, 0), (top + .5, 0), (top + .5, -.6), (top - .1, -.6)], None, False)
    m.cap(grown(line, -.6), top - .1, '#c7c9c6', UNLIT)
    for u, w in ((0, -20), (2, -45), (4, -70), (14, -100)):
        m.box(u - 5, u + 5, top - .1, top + 1.6, w - 4, w + 4, '#dcdcd6', UNLIT)
    return m


# ---------------------------------------------------------------------------------------------------------------------

def antas():
    """The church at the upper end of the avenue: heavy walls of brown granite from the 1940s, a round choir with ribs, and
    a slender bell tower that stands apart."""
    m = Model('antas church', (3857.8, -201.2), (3857.321, -200.322), '#b7a585')
    g, dim, light, m.low = m.stone, '#a5936f', '#cbbb9c', -4
    m.gates = [(0, 1), (13, -12), (-13, -12)]
    line = [(-4.2, 0), (4.2, 0), (4.2, -2.7), (13.4, -2.7), (13.4, -10.6), (9.8, -10.6), (9.8, -34.2), (13.8, -38.6), (13.8, -52.8), (6.4, -52.8), (6.4, -44), (3.9, -46.7), (1.7, -49.3), (-1.7, -49.3), (-3.9, -46.7), (-6.4, -44),
            (-6.4, -52.8), (-13.8, -52.8), (-13.8, -42), (-16.1, -42), (-16.1, -38.4), (-9.8, -38.4), (-9.8, -10.6), (-13.4, -10.6), (-13.4, -2.7)]
    m.solid(line, 12)
    # the front: three tall arches in a gable, with lower rooms at both sides
    f = Side(m, (-4.2, 0), (4.2, 0))
    f.wall(m.low, 12, g, [Hole(t, .1, 1.7, 7.6, 'arch', .25, light, 1.4, '#5b3a2a' if k == 1 else DARK, None, sill=False, code=UNLIT) for k, t in enumerate(between(.5, f.long - .5, 3))])
    f.pediment(0, f.long, 12, 2.2, .3, light, g, thick=.35)
    f.block(.6, f.long - .6, 9.6, 10, .2, light)
    m.gable(-4.2, 4.2, -10.6, 0, 12, 2.2, '#8a8678', g, over=0)
    for k in (-1, 1):
        s = Side(m, (k * 4.2, 0), (k * 4.2, -2.7)) if k > 0 else Side(m, (k * 4.2, -2.7), (k * 4.2, 0))
        s.panel(0, s.long, m.low, 12, g)
        a, b = sorted((k * 4.2, k * 13.4))
        block = rectangle(a, b, -10.6, -2.7)
        for i, s in enumerate(m.sides(block)):
            s.wall(m.low, 8, g, row(s, 3 if i == 0 else 2, 2.4, 1, 3.6, .6, s.long - .6, top='arch', rim=.2, colour=light, bars=(1, 2)) if i == 0 or i == (1 if k > 0 else 3) else [])
        m.moulding(block, [(7.7, 0), (7.8, .3), (8.3, .3), (8.3, -.4)], light, False)
        m.cap(block, 8.2, '#9a9686', UNLIT)
    # the nave: strong pillars, windows high between them, and a vault of lead
    for k in (-1, 1):
        s = Side(m, (9.8, -10.6), (9.8, -38.6)) if k > 0 else Side(m, (-9.8, -38.6), (-9.8, -10.6))
        s.wall(m.low, 9.6, g, row(s, 6, 5, 1.8, 3.2, 1, s.long - 1, top='arch', rim=.25, colour=light, bars=(1, 2)))
        s.pilasters([1 + (s.long - 2) * j / 6 for j in range(7)], m.low, 9.6, 1, .55, dim, foot=0, head=.4)
        s.block(0, s.long, 9.6, 10.2, .4, light)
    s = Side(m, (-9.8, -10.6), (9.8, -10.6))
    s.panel(0, s.long, 8, 10.2, g)
    arch = [(7.4 * math.cos(math.pi * k / 10), 10.2 + 4.4 * math.sin(math.pi * k / 10)) for k in range(11)]
    for (a, v), (b, w) in zip(arch, arch[1:]):
        m.quad((a, v, -10.6), (a, v, -43.4), (b, w, -43.4), (b, w, -10.6), '#77786f', UNLIT)
        for e in (-10.6, -43.4):
            m.tri((0, 10.2, e), (a, v, e), (b, w, e), '#8f8c7c' if e < -20 else g)
    for a, b in ((-9.8, -7.4), (7.4, 9.8)):
        m.quad((a, 10.2, -10.6), (b, 10.2, -10.6), (b, 10.2, -43.4), (a, 10.2, -43.4), light, UNLIT)
    # high corners beside the choir
    for k in (-1, 1):
        a, b = sorted((k * 7, k * 9.8))
        m.box(a, b, 8, 14.8, -43.4, -34.2, g)
        m.box(a - .2, b + .2, 14.8, 15.2, -43.6, -34, light)
        # open porches with square pillars
        a, b = sorted((k * 6.4, k * 13.8))
        porch = rectangle(a, b, -52.8, -43.4)
        for s in m.sides(porch):
            s.panel(0, s.long, m.low, 2.2, dim)
            s.block(-.05, s.long + .05, 2.2, 2.5, .12, light)
            s.panel(0, s.long, 9, 10.4, g)
            s.block(0, s.long, 10.1, 10.5, .2, light)
            for t in (.45, s.long / 2, s.long - .45):
                u, _, w = s.at(t, 0, -.45)
                m.box(u - .45, u + .45, 2.2, 9, w - .45, w + .45, g)
        m.cap(porch, 2.4, light)
        m.cap(porch, 10.4, '#9a9686', UNLIT)
        m.cap(porch, 9, dim)
        side = rectangle(a, b, -43.4, -38.6)
        for s in m.sides(side):
            s.panel(0, s.long, m.low, 10.4, g)
        m.cap(side, 10.4, '#9a9686', UNLIT)
    for a, b in (((9.8, -34.2), (13.8, -38.6)), ((-9.8, -38.6), (-9.8, -34.2))):
        s = Side(m, a, b)
        s.panel(0, s.long, m.low, 10.2, g)
    m.quad((9.8, 10.2, -34.2), (13.8, 10.2, -38.6), (9.8, 10.2, -38.6), (9.8, 10.2, -38.6), light, UNLIT)
    # the round choir
    turn = [math.pi * k / 10 for k in range(11)]
    drum = [(-6.2 * math.cos(t), -43.4 - 6.2 * math.sin(t)) for t in turn][::-1]     # from the south to the north, seen from outside
    for a, b in zip(drum, drum[1:]):
        s = Side(m, a, b)
        s.panel(0, s.long, m.low, 11, '#c2ae88')
        s.panel(s.long / 2 - .3, s.long / 2 + .3, 5.4, 9.6, PANE, .05, m.window())
        s.block(-.3, .3, m.low, 11, .45, g)
        s.block(0, s.long, 11, 11.6, .55, light)
        s.block(0, s.long, m.low, 1.4, .3, dim)
        for lift in range(3):
            p, q = ([(u * math.cos(math.pi / 6 * (lift + e)), 11.6 + 2.6 * math.sin(math.pi / 6 * (lift + e)), -43.4 + (w + 43.4) * math.cos(math.pi / 6 * (lift + e))) for u, w in (a, b)] for e in (0, 1))
            m.quad(p[0], p[1], q[1], q[0], '#77786f', UNLIT)
    m.cross(0, -43.4, 14.5, 1.8, IRON, .07)
    # the bell tower
    u, w, r = -14.4, -40.2, 1.75
    line = rectangle(u - r, u + r, w - r, w + r)
    for s in m.sides(line):
        for k in range(14):     # courses of stone in two shades
            s.panel(0, s.long, m.low if k == 0 else 2 * k, 2 * k + 2, (g, '#c2b18f', dim)[(k * 5 + int(s.a[0] * 3)) % 3])
        for v in (8, 14, 20):
            s.panel(s.long / 2 - .2, s.long / 2 + .2, v, v + 2.2, DARK, .04, UNLIT)
        s.block(-.15, s.long + .15, 28, 28.6, .2, light)
        for t in (.3, s.long / 2, s.long - .3):
            s.block(t - .28, t + .28, 28.6, 33.4, 0.02, g, -.02)
            a, _, b = s.at(t, 0, -.3)
            m.box(a - .28, a + .28, 28.6, 33.4, b - .28, b + .28, g)
        s.panel(0, s.long, 31, 31.4, g, -.25)
        s.block(-.1, s.long + .1, 33.4, 34.2, .15, light)
    m.cap(line, 28.6, light); m.cap(line, 34.2, light)
    m.lathe(u, w, [(29.6, .7), (30.2, .6), (30.8, .3)], 8, '#48584f')
    m.lathe(u, w, [(34.2, .9), (34.8, .25)], 4, light)
    m.cross(u, w, 34.7, 4, '#e8e6dc', .13)
    return m


# ---------------------------------------------------------------------------------------------------------------------

def antas_tower():
    """The tower of blue glass on the avenue, seventy metres high, with a round side towards the south."""
    m = Model('antas tower', (4005.4, -286.6), (4006.349, -286.932), '#b9c4cb', '#8fa3b0')
    m.low, floors, high = -4, 20, 3.4
    m.gates = [(0, 1), (-18, -10), (26, -14)]
    line = [(-20.1, -5.5), (-16.2, -3.6), (-12, -2.1), (-7.8, -.7), (-4, -.1), (0, .1), (4.3, -.2), (8.5, -1), (12.4, -2.1), (17, -3.8), (21.4, -6), (24.4, -8), (27.3, -10.5), (30.1, -13.2), (13.8, -20.4), (9.4, -19.8), (-4.4, -28.7), (-10.3, -19.6), (-14.1, -19.7)]
    m.solid(line, 14)
    for i, s in enumerate(m.sides(line)):
        n = max(1, round(s.long / 3.2))
        s.panel(0, s.long, m.low, .5, '#8d979d')
        s.panel(0, s.long, .5, floors * high + 1.6, m.stone)
        for f in range(floors):
            v = .5 + f * high
            for k in range(n):
                a, b = s.long * k / n, s.long * (k + 1) / n
                s.panel(a + (.1 if k else .03), b - .06, v + (.1 if f == 0 else .75), v + high, ('#4f7fa8', '#5889b1', '#47759c')[(f * 7 + k * 3 + i) % 3], .06, m.window())
        for f in (2, floors):    # clear lines above the entrance and below the roof
            s.block(0, s.long, .5 + f * high - .1, .5 + f * high + .5, .4)
    m.cap(line, floors * high + 1, '#c4c9ca', UNLIT)
    core = rectangle(-6, 14, -17, -6)
    for s in m.sides(core):
        s.panel(0, s.long, floors * high + 1, floors * high + 4, '#9fb0bb')
    m.cap(core, floors * high + 4, '#c4c9ca', UNLIT)
    return m


# ---------------------------------------------------------------------------------------------------------------------

def bonfim():
    """The parish church of Bonfim on its hill: a front of grey granite with a gable between two bell towers."""
    m = Model('bonfim', (3609.8, 1248.4), (3615.93, 1256.3), '#c3bcab')
    g, light, dim, m.low = m.stone, '#d3cdbd', '#b1a997', -9
    m.gates = [(-12, 1), (0, 1)]
    m.solid([(-13.5, 0), (13.5, 0), (13.5, -41.3), (8.3, -48.3), (-5.6, -48.3), (-8.2, -35.5), (-8.2, -10.3), (-13.5, -10.3)], 14)
    c, first, second = 7.6, 10.6, 18.6     # half of the width between the towers, and the heights of both ledges
    whole = rectangle(-13.5, 13.5, -10.3, 0)
    # the middle
    f = Side(m, (-c, 0), (c, 0))
    h = f.long / 2
    f.wall(m.low, first, g, [Hole(h, .1, 2.8, 6.2, 'arch', .5, light, .9, WINE, None, sill=False)] + [Hole(h + k * 4.7, 2.4, 2, 3.8, 'arch', .4, light, bars=(2, 3)) for k in (-1, 1)])
    f.wall(first, second, g, [Hole(h + k * 4.7, 12.4, 1.7, 3.8, 'arch', .35, light, bars=(1, 3)) for k in (-1, 1)] + [Hole(h, 11.8, 2, 4.8, 'arch', .4, light, bars=(2, 3))])
    f.pilasters([.5, h - 2.5, h + 2.5, f.long - .5], .2, first - .5, .8, .22, light)
    f.pilasters([.5, h - 2.5, h + 2.5, f.long - .5], first + .1, second - .7, .7, .2, light)
    f.block(h - 1.9, h + 1.9, 11, 11.35, 1, light)
    f.balustrade(h - 1.8, h + 1.8, 11.35, .9, .9, 1.8, light)
    f.pediment(-.2, f.long + .2, second, 4.4, .6, light, dim, thick=.5)
    f.panel(h - 1.6, h + 1.6, second + .7, second + 2.4, light, .12)
    m.box(-.6, .6, second + 4.5, second + 5.6, -.9, .3, light)
    m.statue(0, -.3, second + 5.6, 2.8, light)
    m.gable(-c, c, -34, 0, second - .2, 4.4, TILE_ROOF, WHITE, over=0)
    for k in (-1, 1):   # the towers
        a, b = sorted((k * c, k * 13.5))
        line = rectangle(a, b, -5.9, 0)
        for i, s in enumerate(m.sides(line)):
            t, front, seen = s.long / 2, i == 0, i in (0, 1 if k > 0 else 3)
            s.wall(m.low, first, g, ([Hole(t, .1, 1.7, 3.4, 'arch', .3, light, .6, WINE, None, sill=False)] if front else []) + [Hole(t, 6.4, 1.5, 1.5, 'round', .3, light, bars=None)] if seen else [])
            s.wall(first, second, g, [Hole(t, 11.6, 1.5, 3.6, 'arch', .3, light, bars=(1, 2))] if seen else [])
            if seen:
                m.clock(s, t, 16.7, .85, .12, light, 4.2)
                s.pilasters([.45, s.long - .45], .2, first - .5, .8, .22, light)
                s.pilasters([.45, s.long - .45], first + .1, second - .7, .7, .2, light)
        bell = grown(line, -.35)
        for s in m.sides(bell):
            t = s.long / 2
            s.wall(second, 26, g, [Hole(t, second + 1.7, 1.7, 4.2, 'arch', .35, light, .8, DARK, None, code=UNLIT)])
            s.pilasters([.4, s.long - .4], second + .3, 25.4, .7, .22, light)
        m.cornice(bell, 26.4, .8, .7, light)
        u, w = (a + b) / 2, -2.95
        for q in grown(bell, -.3):
            m.urn(*q, 26.4, 1.6, light)
        m.lathe(u, w, [(26.4, 2.3), (27.3, 2.25), (27.5, 2.5), (28.4, 2.1), (29.6, 1.6), (29.8, 1.8), (30.8, 1.2), (31.4, .7), (31.6, .8), (32.4, .55), (33, .1)], 8, light)
        m.lathe(u, w, [(32.9, .1), (33.1, .32), (33.5, .32), (33.7, .05)], 6, '#7db09c')
        m.cross(u, w, 33.6, 1.8, '#7db09c', .06)
    m.cornice(whole, first, .7, .5, light)
    m.cornice(whole, second, .9, .7, light)
    m.plinth(whole, .4, .2, dim)
    back = Side(m, (13.5, -10.3), (-13.5, -10.3))
    back.panel(0, back.long, m.low, second, WHITE)
    for a, b in (((13.5, -5.9), (13.5, -10.3)), ((-13.5, -10.3), (-13.5, -5.9))):     # behind the towers
        s = Side(m, a, b)
        s.panel(0, s.long, m.low, second, g)
        s.pilasters([s.long - .45 if a[0] > 0 else .45], .2, second - .7, .8, .2, light)
    for u in (-13.5, 7.6):
        m.cap(rectangle(u, u + 5.9, -10.3, -5.9), second, light)
    # nave, choir, and the long wing on the right
    for a, b, high in (((-8.2, -35.5), (-8.2, -10.3), 16), ((8.2, -10.3), (8.2, -35.5), 16)):
        s = Side(m, a, b)
        s.wall(m.low, high, WHITE, row(s, 5, 11.6, 1.6, 2.6, 1, s.long - 1, top='arch', rim=.3))
        s.block(0, s.long, high, high + .6, .4)
        s.pilasters([.4, s.long - .4], m.low, high, .8, .2, foot=0)
    m.quad((-8.6, 16.6, -10.3), (-8.6, 16.6, -35.5), (0, 21.5, -35.5), (0, 21.5, -10.3), TILE_ROOF, UNLIT)
    m.quad((8.6, 16.6, -10.3), (8.6, 16.6, -35.5), (0, 21.5, -35.5), (0, 21.5, -10.3), TILE_ROOF, UNLIT)
    s = Side(m, (8.2, -35.5), (-8.2, -35.5))
    s.panel(0, s.long, m.low, 16.6, WHITE)
    m.tri((8.6, 16.6, -35.5), (-8.6, 16.6, -35.5), (0, 21.5, -35.5), WHITE)
    choir = rectangle(-5.6, 8.3, -48.3, -35.5)
    for s in m.sides(choir)[1:]:
        s.wall(m.low, 12, WHITE, row(s, 2, 6.6, 1.4, 2.4, 1, s.long - 1, top='arch', rim=.3))
        s.block(0, s.long, 11.7, 12.2, .35)
    m.roof(grown(choir, .4), 12.2, [(1.4, -35.5), (1.4, -43)], 3.6, TILE_ROOF)
    wing = rectangle(8.2, 13.5, -41.3, -10.3)
    for s in m.sides(wing)[1:]:
        n = max(1, round(s.long / 3.6))
        s.wall(m.low, 9.4, WHITE, row(s, n, 1.2, 1.2, 2, .6, s.long - .6, rim=.25) + row(s, n, 5.6, 1.2, 2.2, .6, s.long - .6, rim=.25))
        s.block(0, s.long, m.low, 0, .15); s.block(0, s.long, 9.3, 9.8, .35)
    m.quad((13.9, 9.8, -10.3), (13.9, 9.8, -41.7), (8.2, 12.2, -41.7), (8.2, 12.2, -10.3), TILE_ROOF, UNLIT)
    m.tri((13.9, 9.8, -41.3), (8.2, 9.8, -41.3), (8.2, 12.2, -41.3), WHITE)
    # the terrace in front of it and the wide steps
    for a, b in ((-14.5, -6), (6, 14.5)):
        m.box(a, b, m.low, 0, 0, 8, '#a79f8e')
        for s in m.sides(rectangle(a, b, 0, 8)):
            if s.t[0] > .5 or abs(s.a[0]) > 14 and abs(s.b[0]) > 14:
                s.balustrade(.2, s.long - .2, 0, 1, -.3, 3, light)
        m.solid(rectangle(a, b, 0, 8), 5)
    m.box(-6, 6, m.low, 0, 0, 3, '#a79f8e')
    m.stairs(-6, 6, 3, 13, -4, 0, 13, light)
    m.solid(rectangle(-6, 6, 0, 13), 3)
    return m


# ---------------------------------------------------------------------------------------------------------------------

def campanha():
    """The main railway station, from the 1870s: a high middle, two low wings and two pavilions, all with round arches."""
    m = Model('campanha station', (4253.6, 1538.5), (4253.445, 1539.488), '#b9ad97')
    g, wall, light, m.low = m.stone, '#f0eadb', '#cdc2ab', -3
    m.gates = [(0, 1), (-45, -2), (45, -2)]
    m.solid(mirrored([(15.5, 0), (15.5, -3.5), (37.5, -3.5), (37.5, -3), (51.5, -3), (51.5, -15.7)]), 9)

    def body(line, levels, n, top, ledge=.8):
        """Walls with a row of arches for each level: its foot, and the width, height and shape of its openings."""
        for s in m.sides(line):
            count = max(1, round(s.long / n))
            holes = []
            for j, (v, wide, high, shape, door) in enumerate(levels):
                holes += [Hole(t, .1 if door and s.t[0] > .5 else v, wide, high + (v - .1 if door and s.t[0] > .5 else 0), shape, .32, light, .35,
                               None, (1, 3), sill=not door) for t in between(.9, s.long - .9, count)]
            s.wall(m.low, top, wall, holes)
            s.block(0, s.long, m.low, .7, .14, g)
            s.pilasters([.4, s.long - .4], .7, top - .5, .9, .2, g, foot=0, head=0)
            for v, *_ in levels[1:]:
                s.block(0, s.long, v - 1.2, v - .8, .22, light)
        m.cornice(line, top + .3, .9, ledge, light)
    middle = rectangle(-15.5, 15.5, -15.5, 0)
    body(middle, [(1, 1.9, 4, 'arch', True), (7.9, 1.7, 3.4, 'arch', False)], 3.9, 13)
    for s in m.sides(middle):
        s.panel(0, s.long, 13.2, 14.6, wall)
        s.block(-.1, s.long + .1, 14.6, 14.9, .15, light)
    m.roof(grown(middle, -.4), 13.6, [(-8, -7.7), (8, -7.7)], 3.4, TILE_ROOF)
    f = Side(m, (-15.5, 0), (15.5, 0))
    c = f.long / 2
    f.block(c - 3, c + 3, 14.6, 16.6, .2, wall, -.4)
    f.pediment(c - 3.2, c + 3.2, 16.6, 1.1, .4, light, wall, thick=.3)
    m.clock(f, c, 15.6, .8, .05, light, 9.4)
    # a glass roof on iron arms above the doors
    m.quad((-12, 5.9, 0), (12, 5.9, 0), (12, 5.3, 3.4), (-12, 5.3, 3.4), '#a9c0c8', UNLIT)
    f.block(c - 12, c + 12, 5.1, 5.35, .12, IRON, 3.3)
    for t in between(c - 12, c + 12, 6):
        bar(m, (t - c, 4.2, .1), (t - c, 5.4, 3.3), .07, IRON)
    m.over = [rectangle(-12, 12, 0, 3.5)]
    for k in (-1, 1):
        a, b = sorted((k * 15.5, k * 37.5))
        low = rectangle(a, b, -15.7, -3.5)
        body(low, [(1, 1.8, 3.9, 'arch', k < 0)], 3.6, 6.6, .55)
        m.roof(grown(low, .4), 6.9, [(a, -9.6), (b, -9.6)], 3, TILE_ROOF)
        a, b = sorted((k * 37.5, k * 51.5))
        high = rectangle(a, b, -15.8, -3)
        body(high, [(1, 1.7, 3.6, 'arch', False), (7.2, 1.4, 2.6, 'arch', False)], 3.4, 11)
        m.roof(grown(high, .5), 11.3, [((a + b) / 2 - .8, -9.4), ((a + b) / 2 + .8, -9.4)], 3.4, TILE_ROOF)
        for u in ((a + b) / 2 - 4, (a + b) / 2 + 4):
            m.box(u - .5, u + .5, 11.5, 15, -10, -9, wall)
    return m


def platforms():
    """The platforms of the station with long flat canopies, a glass footbridge and a covered way to the bus terminal. The
    map knew all of them as houses."""
    m = Model('campanha platforms', (4272.9, 1540.6), (4272.735, 1541.587), '#c9c5ba')
    m.low = -2
    lines = [((4257.8, 1608), (4265.5, 1609.3), (4288, 1473.3), (4280.3, 1472)), ((4277.3, 1586.5), (4285.6, 1587.9), (4320, 1381.5), (4311.7, 1380.1)),
             ((4294.4, 1589.2), (4302.1, 1590.5), (4336.2, 1384.1), (4328.5, 1382.8)), ((4313, 1581), (4321.9, 1582.5), (4336.1, 1496), (4327.3, 1494.5)),
             ((4328.4, 1595.4), (4336.7, 1596.8), (4351.1, 1509.7), (4342.7, 1508.2))]
    for k, line in enumerate(lines):
        q = [m.local(*p) for p in line]
        u0, u1 = min(p[0] for p in q), max(p[0] for p in q)
        w0, w1 = (sum(sorted(p[1] for p in q)[i:i + 2]) / 2 for i in (0, 2))
        m.gates += [(u, (w0 + w1) / 2) for u in (u0 + 5, (u0 + u1) / 2, u1 - 5)]
        slab = rectangle(u0, u1, w0, w1)
        m.solid(slab, 1.5)
        m.prism(slab, m.low, .9, '#a9a69c', '#c9c5ba')
        for w in (w0 + .75, w1 - .75):      # the yellow line
            m.quad((u0, .93, w - .12), (u1, .93, w - .12), (u1, .93, w + .12), (u0, .93, w + .12), '#e8b93c')
        mid, a, b = (w0 + w1) / 2, u0 + 6, u1 - 6
        for lift, colour in ((0, '#b9bcb8'), (.35, '#e6e4dc')):     # two wings that rise from the middle
            for e in (w0 + .4, w1 - .4):
                m.quad((a, 4.7 + lift, mid), (b, 4.7 + lift, mid), (b, 5.5 + lift, e), (a, 5.5 + lift, e), colour, UNLIT if lift else None)
        for e in (w0 + .4, w1 - .4):
            m.quad((a, 5.5, e), (b, 5.5, e), (b, 5.85, e), (a, 5.85, e), '#4d6f8f')
        for u in (a, b):
            for e in (w0 + .4, w1 - .4):
                m.quad((u, 4.7, mid), (u, 5.5, e), (u, 5.85, e), (u, 5.05, mid), '#e6e4dc')
        n = round((b - a) / 12)
        for j, u in enumerate(between(a, b, n)):
            m.box(u - .16, u + .16, .9, 4.8, mid - .16, mid + .16, '#4d6f8f')
            for e in (w0 + 1.4, w1 - 1.4):
                bar(m, (u, 4, mid), (u, 5.25, e), .09, '#4d6f8f')
            if j % 3 == 1:                  # benches and notice boards
                m.box(u + 2, u + 4.4, 1.3, 1.42, mid - .5, mid + .5, '#8a6a48')
                m.box(u + 2.2, u + 2.4, .9, 1.3, mid - .4, mid + .4, IRON); m.box(u + 4, u + 4.2, .9, 1.3, mid - .4, mid + .4, IRON)
            elif j % 3 == 2:
                m.box(u + 2, u + 4, 3.5, 4.2, mid - .1, mid + .1, '#27456b')
                for s in (u + 2.3, u + 3.7):   # it hangs from the roof
                    m.box(s - .03, s + .03, 4.2, 4.72, mid - .03, mid + .03, IRON)

    def way(p, q, wide, step):
        """A straight way above the ground: its left and right side, and the places of its posts, which stop cars."""
        a, b = m.local(*p), m.local(*q)
        s = Side(m, a, b)
        side = [Side(m, *(s.at(t, 0, d)[::2] for t in ts)) for d, ts in ((wide / 2, (0, s.long)), (-wide / 2, (s.long, 0)))]
        m.over.append([side[0].a, side[0].b, side[1].a, side[1].b])
        posts = [s.at(t, 0)[::2] for t in between(0, s.long, round(s.long / step))]
        for u, w in posts:
            m.solid(rectangle(u - .4, u + .4, w - .4, w + .4), 3)
        return s, side, posts
    # the footbridge: a tube of glass with a lift at both ends
    s, side, posts = way((4323.6, 1222), (4280.6, 1466), 3.4, 17)
    for t in side:
        t.panel(0, t.long, 6, 6.9, '#e6e4dc')
        t.glazing(0, t.long, 6.9, 9, round(t.long / 4), 1, 0, .1, '#8fa3b0')
    for v, colour in ((6, '#b9bcb8'), (9, '#e6e4dc')):
        m.quad(*((u, v, w) for u, w in (side[0].a, side[0].b, side[1].a, side[1].b)), colour)
    for u, w in posts:
        m.box(u - .3, u + .3, m.low, 6, w - .3, w + .3, '#a9a69c')
    for u, w in (s.at(-1.6, 0)[::2], s.at(s.long + 1.6, 0)[::2]):
        lift = rectangle(u - 1.8, u + 1.8, w - 1.8, w + 1.8)
        m.solid(lift, 6)
        for t in m.sides(lift):
            t.panel(0, t.long, m.low, 9.6, '#c9c5ba')
            t.glazing(.3, t.long - .3, .2, 9.2, 1, 3, .04, .1, '#8fa3b0')
        m.cap(lift, 9.6, '#e6e4dc', UNLIT)
    # the covered way
    s, side, posts = way((4412.8, 1333), (4358.5, 1557.5), 3.3, 13)
    for v, colour in ((1.7, '#b9bcb8'), (2, '#e6e4dc')):
        m.quad(*((u, v, w) for u, w in (side[0].a, side[0].b, side[1].a, side[1].b)), colour, UNLIT if v > 1.8 else None)
    for t in side:
        t.panel(0, t.long, 1.7, 2, '#4d6f8f')
    for a, b in ((side[0].b, side[1].a), (side[1].b, side[0].a)):
        t = Side(m, a, b)
        t.panel(0, t.long, 1.7, 2, '#4d6f8f')
    for u, w in posts:
        m.box(u - .15, u + .15, m.low - 2, 1.7, w - .15, w + .15, '#4d6f8f')
    return m


# ---------------------------------------------------------------------------------------------------------------------

def terminal():
    """The bus terminal beside the station: a very long low building of white concrete, with a garden on its roof."""
    m = Model('bus terminal', (4480, 1220), (4509.7, 1097.8), '#e6e3da')
    m.low, top = -5, 8.2
    m.gates = [(-100, 1), (-50, 1), (0, 1), (50, 1), (110, 1)]
    line = [(-125.6, 0), (125.7, 0), (125.7, -32.2), (123.4, -32.2), (123.3, -80.2), (5.7, -60.9), (-16.9, -57.3), (-98.8, -53), (-115.6, -51), (-160.4, -40.1), (-140.3, -40.1), (-140.1, -31.8)]
    m.solid(line, 8)
    hole = regular(-59.5, -13.9, 9.9, 18, 0)
    for i, s in enumerate(m.sides(line)):
        s.panel(0, s.long, top - 1.9, top, m.stone)
        s.block(0, s.long, top - .25, top + .25, .15)
        if i:
            s.panel(0, s.long, m.low, top - 1.9, '#d6d2c8')
            continue
        # the open front: a deep hall behind columns
        t = Lifted(s, -7)
        t.panel(0, t.long, m.low, top - 1.9, '#8a9196')
        t.glazing(2, t.long - 2, .2, top - 2.2, 62, 1, .1, .14, '#5f666b')
        s.quad((0, top - 1.9, 0), (s.long, top - 1.9, 0), (s.long, top - 1.9, -7), (0, top - 1.9, -7), '#d6d2c8')
        s.quad((0, .12, 0), (s.long, .12, 0), (s.long, .12, -7), (0, .12, -7), '#b9b5aa')
        s.panel(0, s.long, m.low, .12, '#b9b5aa')
        for u in (0, s.long):
            s.quad((u, m.low, 0), (u, top - 1.9, 0), (u, top - 1.9, -7), (u, m.low, -7), m.stone)
        for u in between(0, s.long, 26):
            s.block(u - .35, u + .35, m.low, top - 1.9, 1.1, None, -1.2)
    # the garden
    edge = grown(line, -.8)
    ring(m, line, edge, top, m.stone)
    inner = regular(-59.5, -13.9, 10.7, 18, 0)
    ring(m, edge, inner, top - .05, '#7fb04e')
    ring(m, inner, hole, top + .5, m.stone)
    for o, a, b in ((inner, top - .05, top + .5), (hole, -1, top + .5)):
        for s in m.sides(o):
            s.panel(0, s.long, a, b, m.stone)
    m.cap(hole, .2, '#7fb04e', UNLIT)
    path = [(-118, -40), (-90, -30), (-72, -34), (-40, -36), (-10, -24), (30, -40), (70, -30), (112, -46)]
    for (a, b), (d, e) in zip(path, path[1:]):
        k = 1.4 / math.dist((a, b), (d, e))
        x, y = -(e - b) * k, (d - a) * k
        m.quad((a - x, top + .04, b - y), (d - x, top + .04, e - y), (d + x, top + .04, e + y), (a + x, top + .04, b + y), '#ddd2b4', UNLIT)
    clear = lambda u, w: all(math.dist((u, w), (a + (d - a) * t / 8, b + (e - b) * t / 8)) > 3.6 for (a, b), (d, e) in zip(path, path[1:]) for t in range(9)) and math.dist((u, w), (-59.5, -13.9)) > 14
    for k in range(90):         # bushes and small trees
        u, r = m.luck.uniform(-112, 118), m.luck.uniform(.7, 1.7)
        w = m.luck.uniform(-46 if u < 0 else -56, -4)
        if clear(u, w):
            m.lathe(u, w, [(top - .1, r * .8), (top + r * .7, r), (top + r * 1.5, r * .55), (top + r * 1.8, .05)], 6, ('#5f9440', '#6ea348', '#4f8540')[k % 3], code=UNLIT)
    for u in (-6, 44, 92):      # light for the hall
        m.box(u - 4, u + 4, top - .05, top + .9, -14, -8, m.stone)
        m.cap(rectangle(u - 3.6, u + 3.6, -13.6, -8.4), top + .95, PANE, GLASS + 2)
    m.lathe(-59.5, -13.9, [(.2, .3), (5, .25)], 6, '#7a5b41', code=UNLIT)
    m.lathe(-59.5, -13.9, [(4.6, 1.2), (6.6, 3.4), (9.2, 3.8), (11.4, 2.4), (12.4, .2)], 8, '#5f9440', code=UNLIT)
    return m


# ---------------------------------------------------------------------------------------------------------------------

def freixo():
    """The palace of Freixo by the river, from the 1740s: white walls, windows with rich granite frames, and a tower with a
    pyramid on each corner."""
    m = Model('freixo palace', (5144.7, 2245.7), (5153.2, 2250.3), '#b9a88a')
    g, wall, light, m.low = m.stone, '#f3efe4', '#cbbc9f', -4
    m.gates = [(0, 1), (-12, 2), (12, 2)]
    m.solid([(-16, .8), (15.9, .8), (15.9, -5.3), (10.7, -5.4), (10.7, -22.5), (15.6, -22.5), (15.6, -28.7), (-16, -28.7)], 14)
    first, top = 4.7, 11.6

    def rich(s, t, v, wide, high, tall=True):
        """A window with ears and a crown of stone."""
        s.block(t - wide / 2 - .55, t + wide / 2 + .55, v + high + .3, v + high + .65, .3, g)
        if tall:
            s.pediment(t - wide / 2 - .3, t + wide / 2 + .3, v + high + .65, .75, .2, g, thick=.2)
            s.block(t - wide / 2 - .45, t + wide / 2 + .45, v - .75, v - .3, .2, g)
        return Hole(t, v, wide, high, 'flat' if tall else 'arch', .34, g, bars=(1, 3) if tall else (1, 1))
    main = [(-10.4, 0), (10.4, 0), (10.7, -28), (-10.4, -28)]
    for i, s in enumerate(m.sides(main)):
        n = 5 if i % 2 == 0 else 4
        a, b = (1, s.long - 1) if i % 2 == 0 else (6.6, s.long - 6.6)
        places = between(a, b, n)
        holes = []
        for k, t in enumerate(places):
            if i == 0 and k == 2:   # the door at the top of the stairs
                holes += [Hole(t, first + .1, 1.7, 3.8, 'arch', .4, g, .5, DOOR, None, sill=False)]
                rich(s, t, first + .1, 1.7, 3.9)
            else:
                holes += [rich(s, t, 6, 1.4, 3), rich(s, t, 1.2, 1.3, 1.7, False)] if i != 2 else [rich(s, t, 6, 1.4, 3)]
        s.wall(m.low, top, wall, holes)
        s.block(0, s.long, m.low, .5, .15, g)
        s.block(0, s.long, first - .3, first, .2, g)
        s.balustrade(0, s.long, top + .4, 1.1, .1, 2.6, light)
        if i % 2 == 0:              # the gable with its scrolls
            c = s.long / 2
            s.pilasters([c - 2, c + 2], first, top - .4, .6, .25, g)
            s.block(c - 2.4, c + 2.4, top + .3, top + 1.7, .35, light)
            for k in (-1, 1):
                p = [(c, top + 4.2), (c + k * 1, top + 3.9), (c + k * 1.5, top + 2.9), (c + k * 2.6, top + 2.3), (c + k * 2.7, top + 1.7), (c, top + 1.7)]
                m.face([s.at(a, b, .3) for a, b in p][::-1], light)
                m.face([s.at(a, b, -.1) for a, b in p], light)
                for a, b in zip(p[:4], p[1:5]):
                    s.quad((*a, .3), (*b, .3), (*b, -.1), (*a, -.1), light)
            u, _, w = s.at(c, 0, .1)
            m.urn(u, w, top + 4.2, 1.7, light)
            for t in (3.4, s.long - 3.4):
                u, _, w = s.at(t, 0, .1)
                m.urn(u, w, top + 1.5, 1.6, light)
    m.cornice(main, top + .4, .8, .5, g)
    m.roof(grown(main, -.8), top + .5, [(0, -9), (0, -19)], 3.4, TILE_ROOF)
    for u in (-5, 5):
        m.box(u - .6, u + .6, top + 1, top + 5, -15, -13.6, wall)
        m.box(u - .8, u + .8, top + 5, top + 5.3, -15.2, -13.4, g)
    for u0, u1, w0, w1 in ((-16, -9.7, -5.5, .8), (9.6, 15.9, -5.3, .8), (-16, -9.7, -28.8, -22.5), (9.6, 15.6, -28.7, -22.5)):
        line, high = rectangle(u0, u1, w0, w1), 15.4
        for s in m.sides(line):
            t = s.long / 2
            u, _, w = s.at(t, 0, .5)
            hidden = -10.7 < u < 10.7 and -28.5 < w < .2
            holes = [] if hidden else [rich(s, t, 6, 1.5, 3), rich(s, t, 1.2, 1.3, 1.8, False)]
            s.wall(m.low, high, wall, holes + [rich(s, t, 12.4, 1.2, 1.7, False)])
            s.pilasters([.4, s.long - .4], m.low, high - .3, .8, .2, g, foot=0)
            for v in (first - .3, top):
                s.block(0, s.long, v, v + .4, .25, g)
            if not hidden:          # a small balcony
                s.block(t - 1.4, t + 1.4, 5.3, 5.6, .8, g)
                s.railing(t - 1.3, t + 1.3, 5.6, .9, .75)
        m.cornice(line, high + .4, .7, .5, g)
        u, w = (u0 + u1) / 2, (w0 + w1) / 2
        for q in grown(line, -.1):
            m.urn(*q, high + .4, 1.6, light)
        m.roof(grown(line, -.5), high + .4, [(u, w)], 4.6, '#dcd6c8')
        m.lathe(u, w, [(high + 4.7, .3), (high + 5.3, .35), (high + 5.7, .08), (high + 7, .03)], 6, IRON)
    # stairs up to the door from both sides
    m.box(-2.2, 2.2, m.low, first - .3, 0, 2.6, wall)
    for k in (-1, 1):
        m.box(k * 1.9 - .3, k * 1.9 + .3, m.low, first - .3, 2.6, 3.38, wall)
    m.box(-2.4, 2.4, first - .3, first, 0, 3.6, g)
    f = Side(m, (-2.2, 3.4), (2.2, 3.4))
    f.wall(m.low, first - .35, wall, [Hole(f.long / 2, .1, 1.8, 3, 'arch', .3, g, .5, DARK, None, sill=False, code=UNLIT)], d=.02)
    f.balustrade(0, f.long, first, 1, 0, 1.6, light)
    for k in (-1, 1):
        n = 12
        for j in range(n):
            a, b = sorted((k * (9.4 - 7.2 * j / n), k * (9.4 - 7.2 * (j + 1) / n)))
            v = first * (j + 1) / n
            m.quad((a, v, 1.2), (b, v, 1.2), (b, v, 3.2), (a, v, 3.2), light)
            m.quad((a, m.low, 3.2), (b, m.low, 3.2), (b, v, 3.2), (a, v, 3.2), wall)
            e = a if k < 0 else b
            m.quad((e, v - first / n, 1.2), (e, v - first / n, 3.2), (e, v, 3.2), (e, v, 1.2), light)
        for z in (1.2, 3.2):        # the slope of the stone railing
            m.quad((k * 9.4, .9, z), (k * 2.2, first + .95, z), (k * 2.2, first + .7, z), (k * 9.4, .65, z), light)
            for t in between(0, 1, 7):
                u, v = k * (9.4 - 7.2 * t), first * t
                m.box(u - .1, u + .1, v, v + .8, z - .1, z + .1, light, m.light + FINE)
        m.box(k * 9.6 - .3, k * 9.6 + .3, m.low, 1.4, 2.9, 3.5, g)
        m.urn(k * 9.6, 3.2, 1.4, 1.2, light)
    m.solid(rectangle(-9.8, 9.8, .5, 3.6), 3)
    return m


LANDMARKS = [dragao, arena, antas, antas_tower, bonfim, campanha, platforms, terminal, freixo]
