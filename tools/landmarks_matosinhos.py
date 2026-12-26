"""The landmarks of Matosinhos: the cruise terminal on the breakwater, the old crane that built it, the bridge that opens for
ships, the market, the town hall, and the church of Bom Jesus. See landmarks.py.
"""
import math
from model_kit import (DARK, DOOR, FINE, GLASS, IRON, PANE, TILE_ROOF, UNLIT, WHITE, WINE, Hole, Model, Side, between, rectangle,
                       regular, row, spokes)
from landmarks_east import bar
from landmarks_gaia import CONCRETE, FLAT, GRANITE, LIME, WOOD, hall, returns

TILES, PALE, RUST = '#eceae2', '#a6bcd6', '#a5402f'


def turned(outline):
    """The outline in the order that models need: from the left to the right along the front."""
    return outline if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(outline, outline[1:] + outline[:1])) < 0 else outline[::-1]


def cruise_terminal():
    """White ribbons around a round building. The upper one rises to one side and leaves a hollow with terraces in the
    middle; the lower one runs on as a bridge for people, down to the breakwater."""
    m = Model('cruise terminal', (-5510, -1591.5), (-5509, -1591.5), TILES)
    m.low = -5
    x, y, n = -1.5, -39.5, 40
    high = math.radians(135)   # the side where it is highest: north-east. Angles run from the front to the right
    turn = [2 * math.pi * k / n for k in range(n)]
    up = lambda a: ((1 + math.cos(a - high)) / 2) ** 1.3
    wave = lambda a: 1.1 * math.sin(a - high)
    at = lambda a, r, v: (x + r * math.sin(a), v, y + r * math.cos(a))
    def band(lower, upper, colour, code=None):   # each: radius and height for an angle
        for k in range(n):
            a, b = turn[k], turn[(k + 1) % n]
            c = code() if callable(code) else code
            m.quad(at(a, *lower(a)), at(b, *lower(b)), at(b, *upper(b)), at(a, *upper(a)), colour, c)
    glow = lambda: m.window()
    band(lambda a: (27, m.low), lambda a: (27, 5.2), PANE, glow)
    for a in turn[::2]:
        u, _, w = at(a, 27.2, 0)
        m.box(u - .25, u + .25, m.low, 5.2, w - .25, w + .25, '#8d5a44')
    band(lambda a: (27, 5), lambda a: (31.5, 5 + wave(a)), '#b9a08c')
    band(lambda a: (31.5, 5 + wave(a)), lambda a: (33.5, 5.7 + wave(a)), TILES)
    band(lambda a: (33.5, 5.7 + wave(a)), lambda a: (33.5, 10 + wave(a)), TILES)
    band(lambda a: (33.5, 10 + wave(a)), lambda a: (32, 10 + wave(a)), TILES)
    band(lambda a: (32, 10 + wave(a)), lambda a: (32, 12.4 + wave(a)), PANE, glow)
    band(lambda a: (32, 12.4 + wave(a)), lambda a: (33.5, 12.4 + wave(a)), '#c9c4b8')
    top = lambda a: 19.5 + 14 * up(a)
    rim = lambda a: 33.3 - 5 * up(a)
    band(lambda a: (33.5, 12.4 + wave(a)), lambda a: (33.8 - .8 * up(a), 18 + 4 * up(a)), TILES)
    band(lambda a: (33.8 - .8 * up(a), 18 + 4 * up(a)), lambda a: (rim(a), top(a)), TILES)
    band(lambda a: (rim(a), top(a)), lambda a: (rim(a) - 1.3, top(a)), TILES)
    # the hollow, in three steps
    r0, v0 = (lambda a: rim(a) - 1.3), top
    for r, v, colour in ((25, lambda a: 18 + 8 * up(a), '#dedbd1'), (19, lambda a: 17.8 + 3.4 * up(a), '#d2cec2')):
        band(lambda a: (r0(a), v0(a)), lambda a: (r + 1.8, v(a)), TILES)
        band(lambda a: (r + 1.8, v(a)), lambda a: (r - 1.6, v(a)), colour)
        r0, v0 = (lambda a, r=r: r - 1.6), v
    band(lambda a: (r0(a), v0(a)), lambda a: (14, 17.4), TILES)
    m.cap([at(a, 14, 0)[::2] for a in turn], 17.4, '#cfcabd')
    m.lathe(x, y, [(17.4, 7), (18.3, 7), (19.6, .01)], 16, PANE, code=GLASS + 8)
    m.solid(regular(x, y, 33.6, 16), 19)
    # two bridges for people, down to the breakwater and to the small harbour: their middle on the map, half their width and their height
    for way in ([(-5531, -1601, 1, 10), (-5522, -1595.6, 3, 10), (-5511, -1592.4, 4, 9.8), (-5501, -1594, 4.4, 9.5), (-5489, -1599.4, 3.8, 9), (-5474, -1607.6, 3, 7.8),
                 (-5460, -1615.3, 2.4, 6.8), (-5448, -1616.4, 2.2, 6.2), (-5434, -1617.8, 2.1, 5.6), (-5422, -1620.2, 2, 4.8), (-5411, -1625.6, 1.9, 2.6), (-5402, -1633.6, 1.8, .5)],
                [(-5541.5, -1628, 1.2, 8), (-5546, -1612.5, 1.6, 6.8), (-5550.5, -1598.2, 1.7, 5.6), (-5556.4, -1586.8, 1.7, 4.6), (-5562.8, -1579.3, 1.7, 3.8), (-5568.2, -1575, 1.6, 3.2),
                 (-5573.2, -1572.6, 1.5, 2.7), (-5579.3, -1571.3, 1.5, 2.2), (-5586.3, -1570.9, 1.5, 1.6), (-5593.4, -1571.5, 1.5, 1)]):
        sides = []
        for k, (px, pz, half, v) in enumerate(way):
            a, b = way[max(0, k - 1)], way[min(len(way) - 1, k + 1)]
            d = math.dist(a[:2], b[:2])
            nx, nz = -(b[1] - a[1]) / d * half, (b[0] - a[0]) / d * half
            sides.append((m.local(px + nx, pz + nz), m.local(px - nx, pz - nz), v))
        for (a, b, v), (c, d, t) in zip(sides, sides[1:]):
            m.quad((a[0], v, a[1]), (c[0], t, c[1]), (d[0], t, d[1]), (b[0], v, b[1]), '#d5d0c4')
            m.quad((a[0], v - 1.4, a[1]), (c[0], t - 1.4, c[1]), (d[0], t - 1.4, d[1]), (b[0], v - 1.4, b[1]), '#b3aea2')
            for p, q in ((a, c), (b, d)):
                m.quad((p[0], v - 1.4, p[1]), (q[0], t - 1.4, q[1]), (q[0], t + 1.2, q[1]), (p[0], v + 1.2, p[1]), TILES)
            if t > 3.4:
                m.over.append([a, c, d, b])
            else:   # too low to drive under
                m.solid(turned([a, c, d, b]), 5)
                for p, q in ((a, c), (b, d)):
                    m.quad((p[0], m.low, p[1]), (q[0], m.low, q[1]), (q[0], t - 1.4, q[1]), (p[0], v - 1.4, p[1]), '#b3aea2')
        a, b, v = sides[-1]
        m.quad((a[0], m.low, a[1]), (b[0], m.low, b[1]), (b[0], v + 1.2, b[1]), (a[0], v + 1.2, a[1]), TILES)
        for k in (4, 7, 9) if len(way) > 10 else (3,):   # posts, beside the roads that pass below
            a, b, v = sides[k]
            m.lathe((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, [(m.low, .45), (v - 1.3, .45)], 8, '#8d5a44')
    # the long gallery to the ships
    pier = turned([m.local(*p) for p in ((-5657.3, -1724.7), (-5503.8, -1659.6), (-5505.8, -1654.7), (-5659.3, -1719.9))])
    for s in m.sides(pier):
        s.wall(m.low, 9.6, TILES)
        n = max(1, round(s.long / 6))
        for t in between(0, s.long, n):
            half = s.long / n / 2
            s.panel(t - half + .2, t + half - .2, 5.4, 7.9, PANE, .05, m.window())
            s.panel(t - half + .7, t + half - .7, m.low, 3.7, '#4c5560', .05)
        s.block(0, s.long, 4.2, 4.8, .3)
        s.block(0, s.long, 9, 9.8, .3)
    m.cap(pier, 9.7, '#cfcabd', UNLIT)
    m.solid(pier, 10)
    m.gates = [(0, 2), (30, 0)]
    return m


# ---------------------------------------------------------------------------------------------------------------------

def titan():
    """The steam crane that laid the stones of the harbour around 1890: a long lattice arm on a turntable, on four legs."""
    m = Model('harbour crane', (-5134, -1829), (-5133.177, -1829.567), RUST)
    m.low = -3
    x, deck, foot = 11.5, 7.2, 1.7
    for u in (x - 4, x + 4):
        for w in (-3.6, 3.6):
            m.box(u - .45, u + .45, m.low, deck - .8, w - .45, w + .45, RUST)
            m.box(u - 1.3, u + 1.3, m.low, .9, w - .6, w + .6, '#6b3a30')
            bar(m, (u, 3.4, w), (x, deck - .7, w), .2, RUST)
            bar(m, (u, 3.4, w), (u, deck - .7, 0), .2, RUST)
            m.solid(rectangle(u - 1.3, u + 1.3, w - .6, w + .6), 6)
    m.prism(rectangle(x - 5, x + 5, -4.4, 4.4), deck - .8, deck, RUST, '#8f7a6a')
    m.lathe(x, 0, [(deck, 3.6), (deck + .9, 3.6)], 16, '#6b3a30')
    for s in m.sides(rectangle(x - 5, x + 5, -4.4, 4.4)):
        s.railing(0, s.long, deck, 1.1, -.1)
    # the arm: two lattice walls between an upper and a lower beam
    low = deck + 1
    ends = [-34.4, -29.6, -24.8, -20, -15.2, -10.4, -5.6, -.8, 4, 8.8, 13.6, 18.4, 23.2, 28, 32.8]
    upper = lambda u: low + 4.6 - (2.4 * (4 - u) / 38.4 if u < 4 else 0)
    under = lambda u: low + (1.7 * (4 - u) / 38.4 if u < 4 else 0)
    for w in (-foot, foot):
        for k, (a, b) in enumerate(zip(ends, ends[1:])):
            for f in (upper, under):
                bar(m, (a, f(a), w), (b, f(b), w), .26, RUST)
            bar(m, (a, under(a), w), (a, upper(a), w), .15, RUST)
            bar(m, *(((a, under(a), w), (b, upper(b), w)) if k % 2 else ((a, upper(a), w), (b, under(b), w))), .15, RUST)
        bar(m, (ends[-1], under(33), w), (ends[-1], upper(33), w), .2, RUST)
    for u in ends:
        bar(m, (u, upper(u), -foot), (u, upper(u), foot), .16, RUST)
        bar(m, (u, under(u), -foot), (u, under(u), foot), .16, RUST)
    m.quad((ends[0], upper(ends[0]) + .28, -.7), (ends[-1], upper(33) + .28, -.7), (ends[-1], upper(33) + .28, .7), (ends[0], upper(ends[0]) + .28, .7), '#8f7a6a')
    # the house with the engine, and the weight behind it
    house = rectangle(16.5, 27, -2.5, 2.5)
    for k, s in enumerate(m.sides(house)):
        s.wall(low + 1.2, low + 8, '#dcc894', row(s, 4 if k % 2 == 0 else 2, low + 5, 1, 1.3, .5, s.long - .5, rim=.12, deep=.12))
    m.gable(16.5, 27, -2.5, 2.5, low + 8, 1.3, '#8b8f92', '#dcc894', 'u', .3)
    m.box(28.4, 33, low + .3, low + 4.2, -1.5, 1.5, '#6b3a30')
    # hook and ropes
    for u in (-27, -15):
        m.box(u - 1, u + 1, upper(u) + .3, upper(u) + 1.5, -1.2, 1.2, '#6b3a30')
    m.box(-27.1, -26.9, 3.4, under(-27), -.06, .06, DARK, UNLIT)
    m.lathe(-27, 0, [(2.2, .05), (2.6, .5), (3.6, .5), (3.9, .1)], 6, '#6b3a30')
    m.over = [rectangle(-34.6, 33.2, -2.2, 2.2)]
    m.gates = [(x, 0), (x - 4, 3), (x + 4, -3)]
    return m


def movable_bridge():
    """The frames of the bridge at the harbour, which lift the two halves of the road for a ship. The road itself belongs to
    the network."""
    m = Model('movable bridge', (-4824.7, -2868), (-4823.953, -2868.665), PALE)
    m.low, deck, far, x = -5, 6.5, -102, .6
    for w0, way in ((0, 1), (far, -1)):   # way: towards the land
        for k in (-1, 1):
            u = x + k * 7.6
            m.prism(rectangle(u - 1.5, u + 1.5, w0 - 2, w0 + 2), m.low, 1.6, CONCRETE)
            m.box(u - .8, u + .8, 1.6, 34, w0 - .8, w0 + .8)
            back = w0 + way * 13
            m.prism(rectangle(u - 1.3, u + 1.3, back - 1.6, back + 1.6), m.low, 1.6, CONCRETE)
            for a, b in (((u, 1.4, back), (u, 21.5, w0 + way * .5)), ((u, 4.6, back - way * 2), (u, 4.6, w0))):
                beam(m, a, b, .62)
            # the bars that pull the road up, with a joint halfway
            joint, end = (u - k * .3, 14.6, w0 - way * 17), (u - k * .5, deck + 1, w0 - way * 35)
            beam(m, (u - k * .2, 22, w0 - way * .6), joint, .26)
            beam(m, joint, end, .2)
            m.box(joint[0] - .4, joint[0] + .4, joint[1] - .5, joint[1] + .5, joint[2] - .5, joint[2] + .5)
            m.box(u - 1.05, u + 1.05, 20.6, 23, w0 - 1.05, w0 + 1.05)
            m.solid(rectangle(u - 1.5, u + 1.5, w0 - 2, w0 + 2), 30)
            m.solid(rectangle(u - 1.3, u + 1.3, back - 1.6, back + 1.6), 3)
        for v in (32.4, 21.4):
            m.box(x - 7.6, x + 7.6, v, v + 1.5, w0 - .6, w0 + .6)
        m.box(x - 7.6, x + 7.6, 1.8, 3.4, w0 - .5, w0 + .5)
        for k in (-1, 1):   # red lamps for ships and planes
            m.box(x + k * 7.6 - .25, x + k * 7.6 + .25, 34, 34.6, w0 - .25, w0 + .25, '#d8452f', UNLIT)
    for k in (-1, 1):   # the edges of the road, deep at the hinges and thin where the halves meet
        u = x + k * 6.75
        line = [(-1, 2.6), (-14, 1.9), (-34, 1.3), (-51, .9), (-68, 1.3), (-88, 1.9), (-101, 2.6)]
        for (a, p), (b, q) in zip(line, line[1:]):
            for e in (u - .25, u + .25):
                m.quad((e, deck - p, a), (e, deck - q, b), (e, deck + .35, b), (e, deck + .35, a), PALE)
            for f, g in ((-p, -q), (.35, .35)):
                m.quad((u - .25, deck + f, a), (u - .25, deck + g, b), (u + .25, deck + g, b), (u + .25, deck + f, a), PALE)
    m.gates = [(x - 7, 3), (x + 7, 3)]
    return m


def beam(m, p, q, r, colour=None):
    """A square beam between two points that lie one behind the other: same u, or nearly so."""
    d = [b - a for a, b in zip(p, q)]
    long = math.hypot(d[1], d[2])
    up = (0, d[2] / long * r, -d[1] / long * r)
    ring = lambda c: [(c[0] + i * r, c[1] + j * up[1], c[2] + j * up[2]) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    a, b = ring(p), ring(q)
    for k in range(4):
        m.quad(a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k], colour or m.stone)
    m.quad(*a, colour or m.stone); m.quad(*b, colour or m.stone)


# ---------------------------------------------------------------------------------------------------------------------

def market():
    """A great vault of concrete from the 1950s, with bands of glass across it and a tall window with a clock in front."""
    m = Model('matosinhos market', (-4765.8, -2754.2), (-4796.6, -2733.4), '#dcd8cc')
    m.low, wide, long, foot, rise = -5, 37.1, 84, 8, 13.6
    PALE_WALL, n = '#e6e1d2', 16
    curve = [(wide * k / n, foot + rise * (1 - (2 * k / n - 1) ** 2)) for k in range(n + 1)]
    at = 0
    for k in range(8):
        for deep, glass in ((8.1, False), (2.4, True)):
            for j, ((a, v), (b, t)) in enumerate(zip(curve, curve[1:])):
                lit = glass and 0 < j < n - 1
                m.quad((a, v, -at), (b, t, -at), (b, t, -at - deep), (a, v, -at - deep), '#c4c0b4' if not lit else PANE, GLASS + 4 if lit else UNLIT)
                if lit:
                    m.quad((b - .06, t + .04, -at), (b + .06, t + .04, -at), (b + .06, t + .04, -at - deep), (b - .06, t + .04, -at - deep), WHITE, UNLIT)
                    p, q = ((a, v + .05), (b, t + .05))
                    m.quad((*p, -at - deep / 2 + .07), (*q, -at - deep / 2 + .07), (*q, -at - deep / 2 - .07), (*p, -at - deep / 2 - .07), WHITE, UNLIT)
            at += deep
    front, back = Side(m, (0, 0), (wide, 0)), Side(m, (wide, -long), (0, -long))
    for s in (front, back):
        for (a, v), (b, t) in zip(curve, curve[1:]):
            s.quad((a, foot, 0), (b, foot, 0), (b, t, 0), (a, v, 0), PALE_WALL)
            s.quad((a, v - .7, .35), (b, t - .7, .35), (b, t, .35), (a, v, .35), '#d3cec0')
            s.quad((a, v, .35), (b, t, .35), (b, t, 0), (a, v, 0), '#d3cec0')
            s.quad((a, v - .7, .35), (b, t - .7, .35), (b, t - .7, 0), (a, v - .7, 0), '#d3cec0')
        h = wide / 2
        s.block(h - 2.6, h + 2.6, 5.4, 20.4, .3, '#d3cec0', 0, False)
        for k in range(5):
            s.glazing(h - 2.1, h + 2.1, 5.7 + 2.95 * k, 8.4 + 2.95 * k, 6, 3, .32, .07, WHITE, GLASS + 6)
        m.clock(s, h, 15.9, .95, .45)
    front.wall(m.low, foot, PALE_WALL, [Hole(wide / 2, 1.7, 6, 3.4, rim=.25, deep=1, fill=WINE, bars=None, sill=False)])
    back.wall(m.low, foot, PALE_WALL)
    m.stairs(12.2, 23.2, .3, 4.6, 0, 1.7)
    m.box(12.2, 23.2, 5.2, 5.5, 0, 3)
    for u0, u1 in ((3, 11.9), (23.4, 31.4)):
        box = rectangle(u0, u1, -1, 5.1)
        for k, s in enumerate(m.sides(box)):
            s.wall(m.low if k else 5, 11, PALE_WALL, [])
        s = m.sides(box)[0]
        s.block(s.long / 2 - 1.8, s.long / 2 + 1.8, 6.6, 9.8, .12, '#b7ad92')
        s.panel(s.long / 2 - 1.5, s.long / 2 + 1.5, 6.9, 9.5, '#8a9a94', .16)
        s.wall(m.low, 5, PALE_WALL, row(s, 2, 2, 2.2, 1.2, 1, s.long - 1, rim=.15))
        m.cap(box, 11, FLAT, UNLIT)
        m.solid(box, 11)
    for u0, u1, outer in ((-11.4, 0, 3), (wide, 45.5, 1)):
        box = rectangle(u0, u1, -90, 3.4)
        for k, s in enumerate(m.sides(box)):
            holes = []
            if k == outer:   # the ground rises towards the back: no lower windows there
                front = lambda h: s.long - h.s if outer == 3 else h.s
                holes = row(s, 22, 6.9, 3, 1.5, 1, s.long - 1, rim=.15) + [h for h in row(s, 22, 2.4, 3, 1.9, 1, s.long - 1, rim=.15) if front(h) < 24]
            elif k == 0:
                holes = row(s, 3, 6.9, 2.2, 1.5, .6, s.long - .6, rim=.15) + row(s, 2, 1.4, 3.2, 2.7, .6, s.long - .6, rim=.15)
            s.wall(m.low, 9.5, PALE_WALL, holes)
            s.block(0, s.long, 9.1, 9.6, .35)
        m.cap(box, 9.6, FLAT, UNLIT)
        m.solid(box, 10)
    rear = rectangle(0, wide, -90, -long)
    s = m.sides(rear)[2]
    s.wall(m.low, 9.5, PALE_WALL, row(s, 9, 6.9, 2.6, 1.5, 1, s.long - 1, rim=.15))
    s.block(0, s.long, 9.1, 9.6, .35)
    m.cap(rear, 9.6, FLAT, UNLIT)
    m.solid(rear, 10)
    m.solid(rectangle(0, wide, -long, 0), 19)
    m.gates = [(wide / 2, 6), (wide / 2 - 8, 6), (wide / 2 + 8, 6)]
    return m


def town_hall():
    """Pale stone with deep openings between tall piers, a plain wall at one end, and offices on top."""
    STONE, DEEP = '#e2d2b0', '#54493c'
    m = Model('matosinhos town hall', (-3933, -2262), (-3932.675, -2261.054), STONE, '#6d6250')
    m.low = -3
    long = [(-69.8, -2.3), (-40.2, -1.4), (-31.6, -.1), (24.6, -.6), (23.9, -5.9), (22.9, -23.3), (-34.8, -23.2), (-71.9, -22)]
    sides = m.sides(long)
    for k, s in enumerate(sides):
        if k == 2:
            s.wall(m.low, 9.2, STONE, [Hole(t, .3, 2.4, 7.2, rim=.05, deep=2.2, fill=DEEP, bars=None, sill=False) for t in between(1, s.long - 1, 15)])
            for t in between(1, s.long - 1, 15):   # tall windows behind the piers
                s.glazing(t - .95, t + .95, .9, 7.1, 2, 4, -2.05, .06, '#6d6250')
        elif k == 1:
            s.wall(m.low, 9.2, STONE, [Hole(s.long / 2, .3, 3, 6, rim=.05, deep=1.5, fill=DEEP, bars=None, sill=False)])
        elif k in (4, 5, 6):
            s.wall(m.low, 9.2, STONE, [h for v in (1.1, 5.4) for h in row(s, max(2, round(s.long / 4.4)), v, 2.3, 2.3, 1, s.long - 1, rim=.06)])
        else:
            s.wall(m.low, 9.2, STONE, [])
        s.block(0, s.long, 9.2, 10, .15, None, -.2)
        s.panel(0, s.long, 9.2, 10, STONE, -.25)
    m.cap(long, 9.3, '#cdbf9f', UNLIT)
    m.solid(long, 10)
    upper = [(-40.6, -5.3), (5.9, -5.7), (5.3, -22.2), (3.7, -56.5), (-26.6, -55.1), (-25.9, -40.8), (-13.1, -41.3), (-12.9, -14.4), (-40.6, -14)]
    for k, s in enumerate(m.sides(upper)):
        n = max(1, round(s.long / 3.4))
        s.wall(m.low if k > 1 else 8, 16, STONE, [h for v in ((13, 10.4) if k < 2 or k == 7 else (13, 9.6, 5.6, 1.6)) for h in row(s, n, v, 1.8, 1.5, 1, s.long - 1, rim=.06, bars=(1, 0))])
        s.block(0, s.long, 16, 16.6, .1, None, -.2)
        s.panel(0, s.long, 16, 16.6, STONE, -.2)
    m.cap(upper, 16.05, '#cdbf9f', UNLIT)
    m.solid([(-13, -23.3), (5.2, -23.3), (3.7, -56.5), (-26.6, -55.1), (-25.9, -40.8), (-13.1, -41.3)], 16)
    tower = turned([m.local(*p) for p in ((-3877.4, -2275.8), (-3871.8, -2278.6), (-3878.2, -2290), (-3884.4, -2287.4))])
    for s in m.sides(tower):   # stairs and lifts at the back
        s.wall(m.low, 18, STONE)
        s.block(-.1, s.long + .1, 17.5, 18.1, .2)
    m.cap(tower, 18.05, '#cdbf9f', UNLIT)
    m.solid(tower, 18)
    drum = regular(-55.5, -12.6, 8.6, 20)   # the round council room
    m.prism(drum, 9, 13.6, STONE, '#cdbf9f')
    for s in m.sides(drum)[::2]:
        s.panel(.3, s.long - .3, 11.6, 12.7, PANE, .04, m.window())
    m.gates = [(0, 1.5), (-30, 1.5), (20, 1.5)]
    return m


def bom_jesus():
    """The church of the great summer feast: a wide baroque front of granite and white between two towers."""
    m = Model('bom jesus church', (-4022.3, -2680.6), (-4022.129, -2679.615), GRANITE)
    m.low, floor, order = -4, .9, 11.6
    m.stairs(-14.3, 14.3, .1, 3.2, 0, floor, 3)
    m.box(-7.5, 7, m.low, floor, -3.6, .1)
    f = Side(m, (-7.5, -3.6), (7, -3.6))
    h = f.long / 2
    doors = (2.5, 2.1, 4.2), (h, 2.7, 5.2), (f.long - 2.5, 2.1, 4.2)
    f.wall(m.low, order, LIME, [*(Hole(s, floor, w, v, rim=.45, deep=.5, fill=WINE if w < 2.5 else WOOD, bars=None, sill=False) for s, w, v in doors), *(Hole(s, 8, 1.7, 0, 'round', rim=.4, deep=.35) for s in (2.5, f.long - 2.5))])
    for s in (2.5, f.long - 2.5):
        spokes(f, s, 8.85, .85, -.3, GRANITE)
        f.block(s - 1.7, s + 1.7, 5.6, 6, .55)
        f.pediment(s - 1.5, s + 1.5, 6, .9, .4, thick=.2)
        f.block(s - 1.6, s + 1.6, 10, 10.3, .3)
    f.block(h - 2.2, h + 2.2, 6.7, 7.1, .7)   # a shell above the middle door, in place of a coat of arms
    for v0, v1, w in ((7.1, 8.1, 1.7), (8.1, 9.2, 1.35), (9.2, 9.9, .8)):
        f.block(h - w, h + w, v0, v1, .4)
    f.pilasters([.45, 4.75, f.long - 4.75, f.long - .45], floor, order - 1, .8, .35)
    f.block(0, f.long, order - 1, order, .6)
    # the middle rises above it, between scrolls
    a, b = h - 4.4, h + 4.4
    f.wall(order, 16.4, LIME, [Hole(h, 12.3, 2.7, 0, 'round', rim=.5, deep=.4)], a, b)
    spokes(f, h, 13.65, 1.35, -.32, GRANITE)
    f.pilasters([a + .5, a + 1.9, b - 1.9, b - .5], order, 16, .75, .3, foot=.4, head=.4)
    f.block(a - .3, b + .3, 15.8, 16.5, .6)
    f.pediment(a, b, 16.6, 2, .5)
    returns(f, a, b, order, 16.4, .8, LIME)
    for k in (-1, 1):
        s = h + k * 4.4
        for (p, q), (r, t) in zip(((0, 3), (.7, 1.9), (1.7, 1.3), (2.7, 1)), ((.7, 1.9), (1.7, 1.3), (2.7, 1), (2.8, 0))):
            f.quad((s + k * p, order, .1), (s + k * r, order, .1), (s + k * r, order + t, .1), (s + k * p, order + q, .1), GRANITE)
        for t, v in ((s + k * 1.9, order + 1), (s - k * .4, 16.6)):
            u, _, w = f.at(t, 0, .1)
            m.lathe(u, w, [(v, .4), (v + .7, .4), (v + .8, .55), (v + 1.2, .3), (v + 1.9, .5), (v + 2.6, .1), (v + 2.9, .02)], 6)
    m.cross(*f.at(h, 0, 0)[::2], 18.7, 2.6)
    # the towers
    for u0, u1 in ((-14.4, -7.5), (7, 14.3)):
        body, x = rectangle(u0, u1, -7.9, .1), (u0 + u1) / 2
        sides = m.sides(body)
        for k, s in enumerate(sides):
            c = s.long / 2
            s.wall(m.low, order, LIME, [Hole(c, 3.6, 1.6, 3.4, 'arch', rim=.5, deep=.7, fill='#a39a88', bars=None)] if k == 0 else [Hole(c, 6.5, 1, 1.7, rim=.3)])
            s.pilasters([.75, s.long - .75], 0, order - 1, 1.3, .3)
            s.block(-.2, s.long + .2, order - 1, order, .6)
            s.wall(order, 14, LIME, [], .3, s.long - .3, -.3)
            s.pilasters([.8, s.long - .8], order, 14, .9, .15, d=-.3, foot=0, head=.35)
        m.statue(x, -.15, 3.6, 2.6, '#c9c1b0')
        sides[0].block(sides[0].long / 2 - 1.5, sides[0].long / 2 + 1.5, 7.9, 8.3, .5)
        sides[0].pediment(sides[0].long / 2 - 1.3, sides[0].long / 2 + 1.3, 8.3, 1, .35, thick=.2)
        m.cap(rectangle(u0 - .1, u1 + .1, -8, .2), order, GRANITE)
        m.clock(sides[0], sides[0].long / 2, 12.75, .8, .05, GRANITE)
        bell = rectangle(u0 + .6, u1 - .6, -7.3, -.5)
        m.cornice(rectangle(u0 + .3, u1 - .3, -7.6, -.2), 14.2, .5, .4)
        for s in m.sides(bell):
            c = s.long / 2
            s.wall(14, 18.6, LIME, [Hole(c, 14.6, 1.7, 3.2, 'arch', rim=.4, deep=1, fill=DARK, bars=None)])
            s.pilasters([.5, s.long - .5], 14, 18.3, .9, .2)
            s.pediment(-.2, s.long + .2, 19, 1, .25, thick=.25)
        m.cornice(bell, 19, .6, .5)
        m.roof(bell, 19, [(x, -3.9)], 1.6, GRANITE, code=None)
        m.lathe(x, -3.9, [(20.2, .7), (21.4, .7), (21.6, .9), (22, .4), (22.6, .5), (23.4, .05)], 8)
        for u in (u0 + .8, u1 - .8):
            for w in (-7.1, -.7):
                m.urn(u, w, 19, 2)
        m.solid(body, 19)
    # the nave, the side chapels and the choir
    nave = rectangle(-11, 9.9, -38.7, -4.8)
    for k, s in enumerate(m.sides(nave)):
        if k in (1, 3):
            s.wall(m.low, 9.6, LIME, row(s, 5, 5.6, 1.6, 2.6, 5, s.long - 1, rim=.3))
            s.pilasters(between(5, s.long - 1, 6)[1:], 0, 9.2, .8, .2, foot=0)
            s.block(0, s.long, 9.1, 9.7, .4)
        else:
            s.wall(m.low, 9.6, LIME)
    m.gable(-11, 9.9, -38.7, -4.2, 9.7, 4.6, TILE_ROOF, LIME, over=.5)
    arms, choir = rectangle(-17.6, 16.1, -50, -38.7), rectangle(-7, 4.2, -60.6, -50)
    hall(m, arms, 0, 8.6, lambda k, s: row(s, max(2, round(s.long / 7)), 4.6, 1.5, 2.3, 1, s.long - 1, rim=.3) if k != 0 else row(s, 1, 4.6, 1.5, 2.3, 0, 6, rim=.3), roof=([(-11, -44.4), (9.5, -44.4)], 3.4))
    hall(m, choir, 0, 9.4, lambda k, s: row(s, 2, 5.4, 1.4, 2.3, 1, s.long - 1, rim=.3) if k else [], roof=([(-1.4, -48), (-1.4, -56)], 3.4))
    m.solid(nave, 12); m.solid(arms, 9); m.solid(choir, 10)
    m.gates = [(0, 4), (-10, 4), (10, 4)]
    return m


def church_garden():
    """The six small chapels beside the way to the church, and the bandstand."""
    m = Model('bom jesus chapels', (-4040, -2678), (-4040.15, -2677), GRANITE)
    m.low = -3
    for corners in (((-4018, -2645.7), (-4016.9, -2639.2), (-4010.3, -2640), (-4011.5, -2646.8)), ((-4029.9, -2643.5), (-4035.8, -2642.6), (-4034.9, -2636.5), (-4028.9, -2637.4)),
                    ((-4048.2, -2640.1), (-4053.9, -2639), (-4053, -2633.1), (-4047.3, -2634.4)), ((-4068.4, -2715), (-4062.5, -2716.1), (-4061.4, -2709.5), (-4067.6, -2708.6)),
                    ((-4050.3, -2718.4), (-4045.1, -2719.4), (-4043.8, -2713.3), (-4049.4, -2712.3)), ((-4032.5, -2721.9), (-4026.6, -2723.1), (-4025.5, -2717.3), (-4031.5, -2716.3))):
        box = turned([m.local(*p) for p in corners])
        u, w = (sum(p[k] for p in box) / 4 for k in (0, 1))
        sides = m.sides(box)
        door = min(sides, key=lambda s: math.dist(s.at(s.long / 2, 0, 0)[::2], (0, w)))   # towards the way to the church
        for s in sides:
            s.wall(m.low, 4.6, LIME, [Hole(s.long / 2, 0, 1.6, 3, 'arch', rim=.35, deep=.4, fill=DARK, bars=None, sill=False)] if s is door else [])
            s.pilasters([.4, s.long - .4], 0, 4.3, .8, .15, foot=0)
        m.cornice(box, 4.7, .5, .4)
        m.roof(box, 4.7, [(u, w)], 2.2, TILE_ROOF, .35)
        m.lathe(u, w, [(6.7, .35), (7.1, .35), (7.3, .5), (7.8, .3), (8.3, .04)], 6)
        m.solid(box, 6)
        m.gates.append((u, w))
    u, w = m.local(-3997, -2648.9)
    stand = regular(u, w, 4.4, 8)
    m.prism(stand, m.low, 1.1, '#8f877a', '#b9b0a0')
    for s in m.sides(regular(u, w, 4.1, 8)):
        s.railing(0, s.long, 1.1, 1, 0)
        p, _, q = s.at(0, 0, 0)
        m.lathe(p, q, [(1.1, .09), (4.4, .09)], 6, IRON)
        s.panel(0, s.long, 4, 4.5, IRON, 0)
    m.lathe(u, w, [(4.45, 5), (4.6, 5), (5.5, 2.2), (6.1, .3), (6.8, .05)], 8, '#6f757b')
    m.lathe(u, w, [(4.45, 5), (4.46, .01)], 8, '#8b9196')
    m.solid(stand, 3)
    return m


LANDMARKS = [cruise_terminal, titan, movable_bridge, market, town_hall, bom_jesus, church_garden]
