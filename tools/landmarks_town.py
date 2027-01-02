"""Landmarks downtown, the second round: the old prison, the rectorate of the university, the Lello bookshop, the theatre
Rivoli, the cinema Batalha, the Casa do Infante and the Palácio Atlântico. See landmarks.py.

The carvings on Rivoli and Batalha are works of art, so a plain field with a few blocks stands in their place. The painted
figures and the name on the bookshop are left out too.
"""
import math
from model_kit import (DARK, DOOR, FINE, IRON, PANE, TILE_ROOF, UNLIT, WINE, ZINC, Hole, Lifted, Model, Side, between, crown, grown, rectangle, regular, row)
from landmarks_north import loop

GRANITE, DARKER, LIGHTER, LIME = '#b9ad97', '#9c907c', '#cfc4ae', '#f1ece0'
OCHRE, SOOT, CREAM, PALE, PLASTER, NIGHT = '#e0ad3f', '#a49a88', '#f4efdf', '#dcdad2', '#e9e4d6', '#39424b'


def side_at(m, sides, x, z):
    """The side whose middle is nearest to a point on the map."""
    p = m.local(x, z)
    return min(sides, key=lambda s: math.dist(p, ((s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2)))


def facing(m, side):
    """Which way a wall looks on the map (x, z). North is -z."""
    a, b = side.n
    return m.r[0] * a + m.f[0] * b, m.r[1] * a + m.f[1] * b


def hip(m, u0, u1, w0, w1, v, rise, colour=TILE_ROOF, over=.5):
    """A roof with four slopes over a rectangle. Its ridge runs along the longer side."""
    half = min(u1 - u0, w1 - w0) / 2
    m.roof(rectangle(u0, u1, w0, w1), v, [(u0 + half, (w0 + w1) / 2), (u1 - half, (w0 + w1) / 2)] if u1 - u0 > w1 - w0 else [((u0 + u1) / 2, w0 + half), ((u0 + u1) / 2, w1 - half)], rise, colour, over)


def rounded(p, q, r, radius, n=6):
    """Points of a round corner at q, between p and r."""
    a, b = ((k[0] - q[0], k[1] - q[1]) for k in (p, r))
    a, b = (tuple(c / math.hypot(*k) for c in k) for k in (a, b))
    half = math.acos(a[0] * b[0] + a[1] * b[1]) / 2
    far, mid = radius / math.sin(half), (a[0] + b[0], a[1] + b[1])
    c = [q[k] + mid[k] / math.hypot(*mid) * far for k in (0, 1)]
    start, end = ([q[k] + d[k] * radius / math.tan(half) - c[k] for k in (0, 1)] for d in (a, b))
    t, turn = math.atan2(start[1], start[0]), math.atan2(end[1], end[0])
    turn = math.remainder(turn - t, 2 * math.pi)
    return [(c[0] + radius * math.cos(t + turn * k / n), c[1] + radius * math.sin(t + turn * k / n)) for k in range(n + 1)]


def carving(side, s0, s1, v0, v1, d, colour):
    """A field with a few blocks in it, where the building has a work of art."""
    side.panel(s0, s1, v0, v1, colour, d + .04)
    cols, rows = max(2, round((s1 - s0) / .9)), max(2, round((v1 - v0) / 1.1))
    for j in range(rows):
        for i in range(cols):
            a, b = s0 + (s1 - s0) * (i + .12) / cols, v0 + (v1 - v0) * (j + .1) / rows
            side.block(a, a + (s1 - s0) / cols * .76, b, b + (v1 - v0) / rows * .8, .06 + .2 * side.model.luck.random(), colour, d + .04)


# ---------------------------------------------------------------------------------------------------------------------

def prison():
    """The old prison and court: three-sided, heavy granite below with barred windows, yellow above on its long side, and
    a narrow end full of ornaments: a fountain, a tall red door with a balcony, and trophies on the roof."""
    m = Model('old prison', (1698.1, 1994.1), (1667.7, 2015.6), GRANITE, '#ece6d8')
    m.low, eaves = -5, 16.2
    a, b, c, d, e = (1728.5, 1972.6), (1739.8, 1974.9), (1727.6, 2035.6), (1668.7, 2017.8), (1667.7, 2015.6)
    whole = loop(m, a, b, c, d, e)
    sides = m.sides(whole)
    long, narrow = side_at(m, sides, 1698.1, 1994.1), side_at(m, sides, 1734.2, 1973.8)
    for s in sides:
        if s in (long, narrow):
            continue
        s.panel(0, s.long, m.low, eaves, GRANITE)
        if s.long > 5:
            for v, wide, high in ((2, 1.2, 1.8), (7.6, 1.4, 2.6), (12.2, 1.3, 1.4)):
                s.flat_windows(round(s.long / 4.4), v, wide, high, 1.6, s.long - 1.6)
            s.block(0, s.long, 6, 6.5, .2)
    # the long side: two yellow parts, and a stone one between them with the way in
    bay = 24.6, 41.4
    for s0, s1, n in ((0, bay[0], 6), (bay[1], long.long, 8)):
        places = between(s0 + 1.6, s1 - 1.6, n)
        long.wall(m.low, 6.2, GRANITE, [Hole(t, 2.2, 1.3, 2.1, rim=.26, bars=(3, 3), code=UNLIT) for t in places], s0, s1)
        long.wall(6.2, 14.5, OCHRE, [Hole(t, 7.5, 1.6, 3, 'arch', rim=.34, bars=(1, 2)) for t in places] + [Hole(t, 12, 1.4, 1.5, rim=.3, bars=(1, 1)) for t in places], s0, s1)
        long.wall(14.5, eaves, GRANITE, (), s0, s1)
        long.block(s0, s1, 6, 6.6, .28)
        long.block(s0, s1, 14.3, 14.7, .16)
        for t in (s0 + .75, s1 - .75):
            long.block(t - .75, t + .75, m.low, eaves - .5, .16, None, 0, False)
        long.block(s0, s1, m.low, .9, .2, DARKER, 0, False)
    stone, half = Lifted(long, .9), (bay[1] - bay[0]) / 2
    mid = sum(bay) / 2
    holes = [Hole(mid, .1, 2.3, 4.3, 'arch', rim=.4, deep=.5, fill=WINE, bars=None, sill=False)] + [Hole(mid + k, 2.2, 1.3, 2.1, rim=.26, bars=(3, 3), code=UNLIT) for k in (-6.4, -3.6, 3.6, 6.4)]
    stone.wall(m.low, 6.2, GRANITE, holes, *bay)
    stone.wall(6.2, eaves, GRANITE, [Hole(mid + k, 7.5, 1.5, 3, 'arch', rim=.32) for k in (-6, -2.6, 2.6, 6)] + [Hole(mid, 7.5, 1.9, 3.4, 'arch', rim=.4)] + [Hole(mid + k, 12, 1.3, 1.5, rim=.3, bars=(1, 1)) for k in (-6, -2.6, 2.6, 6)], *bay)
    stone.block(*bay, 6, 6.6, .3)
    stone.pilasters([bay[0] + .7, mid - 4.3, mid + 4.3, bay[1] - .7], 6.6, eaves - .6, .9, .25)
    crown(m, stone, mid, 11.3, 3.4, deep=.5)
    crown(m, stone, mid, 5, 3.6, deep=.4)
    for t in bay:
        long.quad((t, m.low, 0), (t, m.low, .9), (t, eaves, .9), (t, eaves, 0), GRANITE)
    long.quad((bay[0], eaves, 0), (bay[1], eaves, 0), (bay[1], eaves, .9), (bay[0], eaves, .9), GRANITE)
    # the narrow end
    n = narrow.long
    narrow.wall(m.low, 6.2, GRANITE, [Hole(n / 2, .9, 2.9, 3.6, 'arch', rim=.45, deep=.7, fill=DARKER, bars=None)])
    narrow.block(n / 2 - 2, n / 2 + 2, m.low, .8, 1.3)   # the basin of the fountain
    m.lathe(*narrow.at(n / 2, 0, .1)[::2], [(1, .5), (1.9, .55), (2.6, .3), (3.1, .42), (3.6, .05)], 6)
    narrow.wall(6.2, eaves, GRANITE, [Hole(n / 2, 7.1, 2.5, 5, 'arch', rim=.5, deep=.45, fill=WINE, bars=None, sill=False)])
    narrow.block(n / 2 - 2.6, n / 2 + 2.6, 6.5, 6.95, 1.1)
    narrow.railing(n / 2 - 2.5, n / 2 + 2.5, 6.95, 1, 1)
    crown(m, narrow, n / 2, 12.8, 4.4, deep=.6)
    narrow.pilasters([.9, 3, n - 3, n - .9], 0, eaves - .7, 1.1, .35)
    m.cornice(whole, eaves + .4, 1.1, .8)
    for t, tall, wide in ((1.6, 3.4, .55), (n / 2, 5, .95), (n - 1.6, 3.4, .55)):   # the trophies
        x, _, y = narrow.at(t, 0, -.9)
        m.box(x - wide, x + wide, eaves + .4, eaves + 1.3, y - .6, y + .6)
        m.lathe(x, y, [(eaves + 1.3, wide), (eaves + 1.3 + tall * .3, wide * 1.25), (eaves + 1.3 + tall * .55, wide * .7), (eaves + 1.3 + tall * .75, wide * .85), (eaves + 1.3 + tall, .06)], 6)
        for k in (-1, 1):
            m.lathe(x + k * wide * 1.3, y, [(eaves + 1.3, .3), (eaves + 1.3 + tall * .4, .34), (eaves + 1.3 + tall * .62, .05)], 5)
    # the roof goes around a small yard
    corner = [m.local(*p) for p in (a, b, c, d)]
    tip = (1734.6, 1967.2)   # where the two long sides would meet
    ridge, court = (loop(m, *p) for p in (((1727.3, 1988), (1716.6, 2023.5), (1688.6, 2014.2)), ((1712.9, 2002.4), (1709.6, 2014.4), (1700.2, 2011.2))))
    near = lambda p, ring: min(ring, key=lambda q: math.dist(p, q))
    v = eaves + .4
    outer = grown(loop(m, a, b, c, d), .4)
    for p, q in zip(outer, outer[1:] + outer[:1]):
        e, f = near(p, ridge), near(q, ridge)
        if e == f:
            m.tri((p[0], v, p[1]), (q[0], v, q[1]), (e[0], v + 3, e[1]), TILE_ROOF, UNLIT)
        else:
            m.quad((p[0], v, p[1]), (q[0], v, q[1]), (f[0], v + 3, f[1]), (e[0], v + 3, e[1]), TILE_ROOF, UNLIT)
    for p, q in zip(ridge, ridge[1:] + ridge[:1]):
        e, f = near(p, court), near(q, court)
        m.quad((p[0], v + 3, p[1]), (q[0], v + 3, q[1]), (f[0], v + .6, f[1]), (e[0], v + .6, e[1]), TILE_ROOF, UNLIT)
        m.quad((e[0], v + .6, e[1]), (f[0], v + .6, f[1]), (f[0], 3, f[1]), (e[0], 3, e[1]), LIME)
    m.cap(court, 3, DARKER, UNLIT)
    m.solid(whole, eaves)
    m.gates = [(0, 2), (-15, 2)]
    return m


# ---------------------------------------------------------------------------------------------------------------------

def rectorate():
    """The rectorate: a dark granite front with a row of tall arches with iron gates, flat columns above them, a gable in
    the middle and urns along the edge. The other sides are white between granite strips."""
    m = Model('rectorate', (1726.9, 1753.85), (1697.3, 1749.2), SOOT, '#e6e2d6')
    m.low, eaves, half, deep = -4, 15.2, 29.95, 87.8
    whole = rectangle(-half, half, -deep, 0)
    front, right, back, left = m.sides(whole)
    def upper(n, s0, s1):
        return [h for t in between(s0, s1, n) for h in (Hole(t, 7.6, 1.45, 2.7, rim=.3, bars=(1, 2)), Hole(t, 11.6, 1.4, 1.5, rim=.28, bars=(1, 1)))]
    def arches(side, n, s0, s1, wide=2.3, d=0.):
        side.wall(m.low, 6.2, SOOT, [Hole(t, .1, wide, 4.8, 'arch', rim=.38, deep=.5, fill=NIGHT, bars=(3, 3), sill=False) for t in between(s0, s1, n)], s0, s1, d)
        side.block(s0, s1, 6.1, 6.9, .4, None, d)
    middle = half - 7.4, half + 7.4
    for s0, s1 in ((0, middle[0]), (middle[1], front.long)):
        arches(front, 6, s0, s1)
        front.wall(6.2, eaves, LIME, upper(6, s0, s1), s0, s1)
        front.pilasters([s0 + (s1 - s0) * k / 6 for k in range(7)], 6.9, eaves - .7, 1.05, .3)
        front.balustrade(s0, s1, eaves, 1.1, -.2, 3.8)
    out = 1.3
    arches(front, 3, *middle, 2.7, out)
    front.wall(6.2, eaves, SOOT, [Hole(t, 7.4, 2.5, 5.2, rim=.35, deep=.5, bars=(2, 4)) for t in between(*middle, 3)], *middle, out)
    front.pilasters([middle[0] + 14.8 * k / 3 for k in range(4)], 6.9, eaves - .7, 1.15, .35, None, out)
    front.pediment(middle[0] - .4, middle[1] + .4, eaves + .2, 2.9, .6, None, None, out, .5)
    for t in middle:
        front.quad((t, m.low, 0), (t, m.low, out), (t, eaves + .2, out), (t, eaves + .2, 0), SOOT)
    for s in (right, left):   # granite at both ends, white between them
        s.panel(0, s.long, m.low, 1.4, SOOT, .12)
        s.wall(1.4, eaves, LIME, [h for t in between(1.2, 13.2, 3) for h in (Hole(t, 1.9, 1.5, 2.7, rim=.3), Hole(t, 7.6, 1.45, 2.7, rim=.3), Hole(t, 11.6, 1.4, 1.5, rim=.28, bars=(1, 1)))] if s is left else
               [h for t in between(s.long - 13.2, s.long - 1.2, 3) for h in (Hole(t, 1.9, 1.5, 2.7, rim=.3), Hole(t, 7.6, 1.45, 2.7, rim=.3), Hole(t, 11.6, 1.4, 1.5, rim=.28, bars=(1, 1)))])
        s0, s1 = (13.6, s.long - 1) if s is left else (1, s.long - 13.6)
        for v, wide, high in ((1.9, 1.4, 2.6), (5.3, 1.3, 1.1), (7.6, 1.4, 2.7), (11.6, 1.3, 1.5)):
            s.flat_windows(18, v, wide, high, s0, s1, .26)
        for t in (0, 13.2, s.long - 14.2, s.long - 1):
            s.block(t, t + 1, m.low, eaves - .6, .3, None, 0, False)
        s.block(0, s.long, 6.4, 6.9, .25)
    back.panel(0, back.long, m.low, 1.4, SOOT, .12)
    back.wall(1.4, eaves, LIME)
    for v, wide, high in ((1.9, 1.4, 2.6), (7.6, 1.4, 2.7), (11.6, 1.3, 1.5)):
        back.flat_windows(5, v, wide, high, 1, 21.5, .26)
        back.flat_windows(5, v, wide, high, back.long - 21.5, back.long - 1, .26)
    back.wall(m.low, eaves, SOOT, [Hole(t, .2, 2, 4.4, 'arch', rim=.35, deep=.5, fill=NIGHT, bars=(2, 3), sill=False) for t in between(*middle, 3)] + [Hole(t, 7.5, 1.9, 5, rim=.35, bars=(1, 4)) for t in between(*middle, 3)], *middle, 1.2)
    back.pediment(middle[0] - .3, middle[1] + .3, eaves + .2, 2.6, .5, None, None, 1.2, .45)
    back.block(0, back.long, 6.1, 6.7, .3)
    for t in middle:
        back.quad((t, m.low, 0), (t, m.low, 1.2), (t, eaves + .2, 1.2), (t, eaves + .2, 0), SOOT)
    m.cornice(whole, eaves + .15, .9, .7)
    for u in (-half + .6, half - .6):
        for w in (-.6, -deep + .6):
            m.box(u - .55, u + .55, eaves, eaves + 1.4, w - .55, w + .55)
            m.urn(u, w, eaves + 1.4, 1.7)
    for u in (-22.6, -15.1, 15.1, 22.6):
        m.urn(u, -.2, eaves + 1.15, 1.4)
    # wings around two yards
    v = eaves + .1
    for box in ((-half, half, -17, -.4), (-half, half, -44, -31), (-half, half, -deep, -72.5), (-half, -16.5, -deep, 0), (16.5, half, -deep, 0)):
        hip(m, *box, v, 3.6, over=.1)
    for w0, w1 in ((-31, -17), (-72.5, -44)):
        court = rectangle(-16.5, 16.5, w0, w1)
        m.cap(court, .2, '#a89d8a', UNLIT)
        for p, q in zip(court, court[1:] + court[:1]):
            s = Side(m, q, p)   # seen from the yard
            s.panel(0, s.long, 0, v, LIME)
            for h in (1.9, 7.6):
                s.flat_windows(round(s.long / 4.6), h, 1.4, 2.6, .5, s.long - .5, .26)
    m.solid(whole, eaves)
    m.gates = [(0, 4), (-20, 3), (20, 3)]
    return m


# ---------------------------------------------------------------------------------------------------------------------

def lello():
    """The bookshop: narrow and cream coloured, like a small Gothic castle. One wide arch below, three joined windows
    above, and an open parapet between pinnacles."""
    m = Model('lello', (1793.95, 1761.1), (1796.4, 1763.0), CREAM, '#f7f3e8')
    m.low, top = -3, 11.6
    whole = loop(m, (1791.5, 1759.2), (1796.4, 1763), (1812.2, 1743.2), (1807.1, 1741))
    sides = m.sides(whole)
    front = side_at(m, sides, 1793.95, 1761.1)
    for s in sides:
        if s is not front:
            s.panel(0, s.long, m.low, top - .6, '#ded6c4')
    n = front.long
    c = n / 2
    front.wall(m.low, 6, CREAM, [Hole(c, .1, 4.3, 5, 'arch', rim=.32, deep=.6, bars=None, smooth=10, sill=False, code=214)])
    front.panel(c - .75, c + .75, .1, 2.9, WINE, -.5)   # the door between two shop windows
    front.panel(c - .5, c + .5, .5, 2.7, PANE, -.46, 214)
    front.block(c - 2.15, c + 2.15, 2.85, 3.1, .15, None, -.6)
    for t in (c - .85, c + .85):
        front.panel(t - .1, t + .1, .1, 2.9, CREAM, -.45)
        front.panel(t - .1, t + .1, 3.1, 4.75, CREAM, -.45)
    for k in range(9):   # small points along the arch
        a = math.pi * (k + .5) / 9
        s, v = c + 2.62 * math.cos(a), 2.95 + 2.62 * math.sin(a)
        front.block(s - .11, s + .11, v - .11, v + .11, .16, '#e2d9c0')
    front.block(.6, n - .6, 5.85, 6.1, .25)
    front.panel(.95, n - .95, 6.25, 7.05, '#d5cdb4', .05)
    front.block(.6, n - .6, 7.15, 7.35, .3)
    front.wall(6, top, CREAM, [Hole(c + k * 1.13, 7.6, .98, 2.9, rim=.08, deep=.35, bars=(2, 4)) for k in (-1, 0, 1)])
    for s0 in (.85, n - 1.35):   # where the painted figures are
        front.panel(s0, s0 + .5, 7.6, 10.3, '#cdd0b8', .05)
    front.block(.6, n - .6, 10.85, 11.1, .3)
    for s0 in (0, n - .75):   # strong edges, which end in tall pinnacles
        front.block(s0, s0 + .75, m.low, top + .5, .38, None, 0, False)
        for k in range(8):
            front.block(s0 + .22, s0 + .53, 1.2 + 1.3 * k, 1.65 + 1.3 * k, .1, '#ddd3b8', .38)
        u, _, w = front.at(s0 + .375, 0, .05)
        m.lathe(u, w, [(top + .5, .5), (top + .7, .52), (top + .75, .34), (top + 1.7, .32), (top + 1.75, .44), (top + 1.9, .3), (top + 3.4, .03)], 6)
    front.wall(top, top + 1.9, CREAM, [Hole(t, top + .3, .5, 1.15, 'arch', rim=.06, deep=.2, fill='#8fa3ad', bars=None, smooth=4, sill=False, code=UNLIT) for t in between(1, n - 1, 6)], 1, n - 1)
    front.block(.9, n - .9, top + 1.8, top + 2.05, .15)
    for t in between(.7, n - .7, 4):
        u, _, w = front.at(t, 0, -.05)
        m.lathe(u, w, [(top + 2.05, .2), (top + 2.5, .17), (top + 2.55, .24), (top + 3.7, .02)], 5)
    # behind the parapet a gable of glass and slates
    r = loop(m, (1791.9, 1758.8), (1796.8, 1762.6), (1812.2, 1743.2), (1807.1, 1741))
    a, b, d, e = sorted(r, key=lambda p: -p[1])[:2] + sorted(r, key=lambda p: -p[1])[2:]
    a, b = sorted((a, b)); e, d = sorted((d, e))
    p, q = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), ((e[0] + d[0]) / 2, (e[1] + d[1]) / 2)
    v = top - .6
    for (x, y), (s, t) in (((a, e), (p, q)), ((b, d), (p, q))):
        m.quad((x[0], v, x[1]), (y[0], v, y[1]), (t[0], v + 1.7, t[1]), (s[0], v + 1.7, s[1]), TILE_ROOF, UNLIT)
    m.tri((e[0], v, e[1]), (d[0], v, d[1]), (q[0], v + 1.7, q[1]), '#ded6c4')
    m.solid(whole, top)
    m.gates = [(0, 1)]
    return m


# ---------------------------------------------------------------------------------------------------------------------

def rivoli():
    """The theatre: pale grey, with a round corner. A deep canopy goes around it above dark shop fronts, tall windows come
    in pairs of storeys, and the tower of the stage stands behind."""
    m = Model('rivoli', (2244, 1652), (2244, 1644.7), PALE, '#59646b')
    m.low, eaves, hood = -4, 13.6, 4.4
    south = (2162.9, 1648.2)
    arc = rounded((2244, 1644.7), (2244, 1667.8), south, 7, 7)
    front = loop(m, (2244, 1644.7), *arc, (2214, 1660.55), (2219.8, 1638.9))
    behind = loop(m, (2214, 1660.55), south, (2171.3, 1640.9), (2179.9, 1629.1), (2219.8, 1638.9))
    for s in m.sides(front):
        x, z = m.world(*((a + b) / 2 for a, b in zip(s.a, s.b)))
        if x < 2220 or z < 1644.6:   # inside, or against the next house
            s.panel(0, s.long, m.low, eaves, PALE)
            continue
        round_part = s.long < 3
        s.panel(0, s.long, m.low, .3, '#8b8d88')
        s.panel(0, s.long, .3, hood, PALE)
        k = 1 if round_part else round(s.long / 3.1)
        s.glazing(.12, s.long - .12, .3, hood - .5, k, 1, .06, .16, '#4a4f52')
        s.block(0, s.long, hood + .5, hood + 1.1, .3)
        for t in between(0, s.long, k):
            w = s.long / k * (.8 if round_part else .56)
            s.block(t - w / 2 - .18, t + w / 2 + .18, 5.9, 6.1, .22)
            s.glazing(t - w / 2, t + w / 2, 6.1, 9.2, 1 if round_part else 2, 3, .05, .07)
            s.glazing(t - w / 2, t + w / 2, 10.2, 11.7, 1 if round_part else 2, 1, .05, .07)
            if not round_part:
                s.block(t + s.long / k / 2 - .14, t + s.long / k / 2 + .14, 5.6, eaves - .9, .2, None, 0, False)
        s.block(0, s.long, 12.4, 12.8, .22)
    m.moulding(front, [(eaves - .5, 0), (eaves - .4, .45), (eaves, .45), (eaves, 0)], None, False)
    m.cap(front, eaves, '#9b9d99', UNLIT)
    # the canopy
    edge = [p for p in grown(front, 2.1)]
    m.moulding(front, [(hood, 0), (hood, 2.1), (hood + .5, 2.1), (hood + .5, 0)], '#c9c8c1', False)
    m.over.append(edge)
    # the higher part over the corner, where the carving is
    a, b = (2244, arc[0][1] - 4.6), None
    d = math.dist(arc[-1], south)
    b = tuple(arc[-1][k] + (south[k] - arc[-1][k]) * 4.6 / d for k in (0, 1))
    top = loop(m, a, *arc, b, (2236.5, 1656.2))
    for s in m.sides(top):
        s.panel(0, s.long, eaves, 17, PALE)
        x, z = m.world(*((p + q) / 2 for p, q in zip(s.a, s.b)))
        if s.long < 3 and x > 2237.5:
            carving(s, .05, s.long - .05, eaves + .35, 16.2, 0, '#cfcdc4')
    m.moulding(top, [(16.6, 0), (16.7, .4), (17.1, .4), (17.1, 0)], None, False)
    m.cap(top, 17.1, '#9b9d99', UNLIT)
    # the long part behind: a dark sloping roof, and the tower of the stage
    for s in m.sides(behind):
        s.panel(0, s.long, m.low, 12.6, PALE)
        x, z = m.world(*((p + q) / 2 for p, q in zip(s.a, s.b)))
        if s.long > 40 and z > 1648:
            s.block(0, s.long, m.low, 1.3, .15, '#a5a69f', 0, False)
            for v, wide, high in ((2.4, 1.5, 1.7), (6.3, 1.5, 2.3), (10, 1.3, 1.2)):
                s.flat_windows(13, v, wide, high, 1.5, s.long - 1.5, .16, '#c4c3bb')
            for t in (9, 24, 39):
                s.block(t - 1.5, t + 1.5, 3.2, 3.5, 1.1)
                s.panel(t - 1.1, t + 1.1, .1, 3.1, '#4a4f52', .16)
    m.cornice(behind, 12.8, .6, .4)
    m.cap(behind, 12.8, ZINC, UNLIT)
    roof = loop(m, (2214, 1659.3), (2229, 1662.9), (2234, 1644), (2219.8, 1640.4))
    m.roof(roof, eaves, [tuple(sum(p[k] for p in roof) / 4 for k in (0, 1))], 3.6, '#6d757a', 0)
    for low, high, p in ((12.8, 16.6, ((2213.5, 1658.6), (2168, 1647.6), (2172, 1632.6), (2217.6, 1640.8))), (12.8, 25.5, ((2212, 1657), (2196, 1653.2), (2199.6, 1638), (2215.7, 1641.7)))):
        box = loop(m, *p)
        m.prism(box, low, high, '#7c858b' if high > 20 else '#a6aaa8', '#6d757a')
        m.moulding(box, [(high - .4, 0), (high - .4, .2), (high, .2), (high, 0)], '#8f979b', False)
    m.solid(front, eaves); m.solid(behind, 13)
    m.gates = [(0, 2), (-8, 2)]
    return m


# ---------------------------------------------------------------------------------------------------------------------

def batalha():
    """The cinema: a smooth cream body with a round corner hangs over a dark ground floor. Slim ribs stand between its tall
    windows, and a second, smaller body with round windows sits on the roof."""
    m = Model('batalha', (2452.6, 1918.5), (2459.9, 1932.2), CREAM, '#6d6a60')
    m.low, sill, eaves = -3, 4, 13.8
    north, south, tip = (2461.6, 1887.8), (2459.9, 1932.2), (2442.6, 1900.2)
    back = ((2483.8, 1920.5), (2474.7, 1901.4), (2470.4, 1903.9))
    def shape(d, r):
        """The outline, moved in by d metres on the two sides to the street."""
        out = []
        for p, q, k in ((north, tip, 1), (tip, south, 1)):
            t = ((q[0] - p[0]) / math.dist(p, q), (q[1] - p[1]) / math.dist(p, q))
            out.append((p[0] + t[1] * d, p[1] - t[0] * d)); out.append((q[0] + t[1] * d, q[1] - t[0] * d))
        a, b, c, e = out
        # where the two moved sides meet
        (x1, y1), (x2, y2), (x3, y3), (x4, y4) = a, b, c, e
        f = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / ((x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4))
        corner = x1 + f * (x2 - x1), y1 + f * (y2 - y1)
        return a, rounded(a, corner, e, r, 6), e
    inward = 1 if shape(1, 4)[1][3][0] > tip[0] else -1
    a, arc, b = shape(0, 5)
    body = loop(m, a, *arc, b, *back)
    a, arc, b = shape(1.7 * inward, 4)
    foot = loop(m, a, *arc, b, *back)
    for s in m.sides(foot):
        street = facing(m, s)[0] < -.4
        s.panel(0, s.long, m.low, sill, '#39453f' if street else CREAM)
        if street:
            n = max(1, round(s.long / 2.8))
            s.glazing(.1, s.long - .1, .5, 3.4, n, 1, .05, .14, '#2f3936')
    m.cap(body, sill, '#cbc5b4')
    for s in m.sides(body):
        s.panel(0, s.long, sill, eaves, CREAM)
        if s.long < 2.4:   # the corner: one window goes around it
            s.glazing(.03, s.long - .03, 5.6, 12, 1, 4, .02, .06)
            s.block(-.1, .1, 5.4, 12.2, .3, None, 0, False)
        elif facing(m, s)[0] < -.4 and s.long > 15:
            south_side = facing(m, s)[1] > 0
            s0, s1 = (5, s.long - .8) if south_side else (.8, s.long - 1.2)
            if south_side:
                carving(s, .9, 4.2, 5.2, 12.4, 0, '#e4decb')
            n = round((s1 - s0) / 1.15)
            s.block(s0 - .3, s1 + .3, 5.1, 5.5, .4)
            s.block(s0 - .3, s1 + .3, 12.1, 12.5, .4)
            s.glazing(s0, s1, 5.5, 12.1, n, 3, .02, .06)
            for k in range(n + 1):
                t = s0 + (s1 - s0) * k / n
                s.block(t - .1, t + .1, 5.5, 12.1, .4, None, 0, False)
    m.moulding(body, [(sill, 0), (sill, .15), (sill + .5, .15), (sill + .6, 0)], '#dcd5c2', False)
    m.moulding(body, [(eaves - .3, 0), (eaves - .3, .12), (eaves + .4, .12), (eaves + .4, -.3), (eaves, -.3)], None, False)
    m.cap(body, eaves, '#a8a294', UNLIT)
    a, arc, b = shape(3.2 * inward, 5)
    attic = loop(m, a, *arc, b, (2481, 1919.8), (2473, 1904.5), (2470.4, 1905.5))
    for s in m.sides(attic):
        s.panel(0, s.long, eaves, 16.6, '#e6e1d2')
        if facing(m, s)[0] < -.4:
            for t in between(0, s.long, max(1, round(s.long / 2.6))):
                n, r = 8, .42
                for k in range(n):
                    p, q = (2 * math.pi * (k + j) / n for j in (0, 1))
                    s.tri((t, 15.2, .05), (t + r * math.sin(q), 15.2 + r * math.cos(q), .05), (t + r * math.sin(p), 15.2 + r * math.cos(p), .05), PANE, 209)
    m.moulding(attic, [(16.3, 0), (16.3, .5), (16.8, .5), (16.8, 0)], '#dcd5c2', False)
    m.cap(attic, 16.8, '#a8a294', UNLIT)
    m.solid(foot, eaves)
    m.over.append(body)
    m.gates = [(0, 2), (-10, 2)]
    return m


# ---------------------------------------------------------------------------------------------------------------------

def house(m, outline, v0, v1, colour, floors, street, base=None, roof=2.4, wide=1.25, every=3.1, corner=True):
    """An old town house with a clay roof. floors: heights of the windows and how tall they are. street: the sides one sees."""
    sides = m.sides(outline)
    for s in sides:
        near = any(s is t for t in street(sides))
        holes = [h for t in between(.8, s.long - .8, max(1, round((s.long - 1.2) / every))) for h in (Hole(t, v, wide, high, rim=.26, bars=(2, 3)) for v, high in floors)] if near else []
        s.wall(v0, v1, colour, holes)
        if near:
            if base is not None:
                s.block(0, s.long, v0, base, .12, GRANITE, 0, False)
            if corner:
                for t in (.4, s.long - .4):
                    s.block(t - .4, t + .4, v0, v1 - .3, .15, GRANITE, 0, False)
    m.cornice(outline, v1 + .15, .5, .5)
    u, w = (sum(p[k] for p in outline) / len(outline) for k in (0, 1))
    m.roof(outline, v1 + .15, [(u, w)], roof, TILE_ROOF, .5)


def infante():
    """The Casa do Infante on its steep street: a tall house of bare granite with one big arch and a white marble frame
    above it, between two white houses with granite corners. The rooms of the museum lie behind."""
    m = Model('casa do infante', (1824.0, 2447.7), (1825.5, 2454.0), GRANITE, '#efeadd')
    m.low = -5
    a, b, c, d = (1820, 2430.8), (1822.5, 2441.4), (1825.5, 2454), (1828.5, 2466.5)
    stone = loop(m, b, c, (1839.1, 2450.8), (1836.1, 2438.2))
    sides = m.sides(stone)
    street = side_at(m, sides, 1824, 2447.7)
    n = street.long
    for s in sides:
        if s is not street:
            s.panel(0, s.long, m.low, 16.4, GRANITE)
    gate = n - 3.4
    small = [Hole(t, 2.6, 1.2, 1.9, rim=.2, colour=LIGHTER, bars=(3, 4), code=UNLIT) for t in (2, 5.2)]
    street.wall(m.low, 6, GRANITE, [Hole(gate, .1, 3, 4.6, 'arch', rim=.45, colour=LIGHTER, deep=.8, fill='#2f4a3c', bars=(1, 1), sill=False)] + small)
    street.wall(6, 16.4, GRANITE, [Hole(t, v, 1.15, 1.75, rim=.22, colour=LIGHTER, bars=(2, 3)) for v in (7, 10.4, 13.7) for t in (1.8, 5, 8.2, n - 1.7) if not (v < 9 and t > 8)])
    taken = [h.cell for h in small] + [(gate - 2.1, gate + 2.1, 0, 10.4)] + [(t - .9, t + .9, v - .4, v + 2.1) for v in (7, 10.4, 13.7) for t in (1.8, 5, 8.2, n - 1.7)]
    for _ in range(90):   # some of the large blocks are lighter or darker
        s, v = .1 + m.luck.random() * (n - 1.3), .67 * m.luck.randrange(24)
        if all(s + 1.1 < c[0] or s > c[1] or v + .6 < c[2] or v > c[3] for c in taken):
            taken.append((s, s + 1.1, v, v + .6))
            street.panel(s, s + 1.1, v, v + .6, m.luck.choice((LIGHTER, DARKER)), .015, m.light + FINE)
    # the marble frame, without what is written on it
    street.panel(gate - 1.2, gate + 1.2, 6.5, 10.1, '#efece3', .12)
    street.block(gate - 1.3, gate + 1.3, 6.2, 6.6, .4, '#e2ded2')
    for t in (gate - 1.05, gate + 1.05):
        u, _, w = street.at(t, 0, .25)
        m.lathe(u, w, [(6.6, .16), (8.8, .15), (8.9, .22), (10.2, .02)], 5, '#e2ded2')
    street.pediment(gate - .85, gate + .85, 8.4, 1.1, .2, '#e2ded2', '#efece3', .12, .14)
    m.cornice(stone, 16.5, .5, .5)
    m.roof(stone, 16.5, [tuple(sum(p[k] for p in stone) / 4 for k in (0, 1))], 2.6, TILE_ROOF, .5)
    near = lambda *places: lambda sides: [side_at(m, sides, *p) for p in places]
    # the white one at the lower corner, with a balcony over its narrow side
    white = loop(m, c, d, (1841.5, 2463.4), (1838.6, 2450.9))
    house(m, white, m.low, 15.2, LIME, ((.6, 2.4), (4.4, 2.6), (8.4, 2.3), (12, 1.9)), near((1827, 2460.2), (1835, 2465)), .2)
    s = side_at(m, m.sides(white), 1835, 2465)
    s.block(.6, s.long - .6, 7.9, 8.15, .9)
    s.railing(.7, s.long - .7, 8.15, 1, .85)
    # the one further up, where the street is six metres higher
    upper = loop(m, a, b, (1833.4, 2438.8), (1831.1, 2427.4), (1828.9, 2427.1))
    house(m, upper, m.low, 16.6, LIME, ((6.2, 2.4), (9.8, 2.1), (13.3, 1.8)), near((1821.2, 2436), (1824.4, 2428.9)), 5)
    # the museum, around its yard
    rest = loop(m, (1828.1, 2421.5), (1841.4, 2419.1), (1840.2, 2415.8), (1861.8, 2411.3), (1865.8, 2428.5), (1872.9, 2427.1), (1873.3, 2438.1), (1839, 2450.6), (1836.1, 2438.2), (1833.4, 2438.8), (1831.1, 2427.4), (1828.9, 2427.1))
    for s in m.sides(rest):
        s.panel(0, s.long, m.low, 12, LIME)
        if s.long > 6:
            s.flat_windows(round(s.long / 4), 8.4, 1.1, 1.8, .6, s.long - .6, .2, GRANITE)
    m.cap(rest, 12, '#b3a998', UNLIT)
    for p in (((1829.4, 2422), (1862, 2411.6), (1865, 2424), (1832, 2431)), ((1853, 2427.2), (1872.6, 2427.6), (1873, 2437.8), (1853.4, 2444.8))):
        q = loop(m, *p)
        e = max(range(4), key=lambda k: math.dist(q[k], q[(k + 1) % 4]))
        ends = [tuple((q[(e + i) % 4][k] + q[(e + j) % 4][k]) / 2 for k in (0, 1)) for i, j in ((0, 3), (1, 2))]
        mid = [tuple(x + (y - x) * f for x, y in zip(*ends)) for f in (.22, .78)]
        m.roof(q, 12, mid, 2.6, TILE_ROOF, .3)
    for p, h in ((stone, 16), (white, 15), (upper, 16), (rest, 12)):
        m.solid(p, h)
    m.gates = [(2.5, 2)]
    return m


# ---------------------------------------------------------------------------------------------------------------------

def palacio_atlantico():
    """The tall bank on the south side of Praça de Dom João I: a pale frame full of windows, which stands on eight columns
    with an open gallery behind them. The Blender map only has the columns, the top floor and the walls at the back. The
    paintings on the ceiling of the gallery are works of art, so it is plain."""
    m = Model('palacio atlantico', (2278.35, 1691.5), (2261.1, 1686.8), '#e6dfcf', '#dcd8cc')
    m.low, hood, eaves, top = -4, 7.5, 28.2, 31.5
    half, deep, stone, glass = math.dist((2261.1, 1686.8), (2295.6, 1696.2)) / 2, 4.05, '#b9a89a', '#5b6a6c'
    front = rectangle(-half, half, -deep, 0)
    behind = loop(m, (2294.6, 1700.1), (2292.3, 1708.3), (2279, 1704.7), (2277.6, 1709.9), (2270.2, 1707.9), (2271.6, 1702.8), (2257.8, 1699), (2260.1, 1690.7))
    bays, wide = 7, 2 * (half - .85) / 7
    # the gallery: columns in front, shop windows behind, and lamps in its ceiling
    for k in range(bays + 1):
        u = -half + .85 + wide * k
        m.box(u - .5, u + .5, m.low, hood, -1, 0, stone)
        m.solid(rectangle(u - .5, u + .5, -1, 0), hood)
    inner = Side(m, (half, -deep), (-half, -deep)) if Side(m, (half, -deep), (-half, -deep)).n[1] > 0 else Side(m, (-half, -deep), (half, -deep))
    inner.panel(0, inner.long, m.low, hood, stone)
    for k in range(bays):
        a = .85 + wide * k
        if k == bays // 2:   # the way in
            inner.glazing(a + .5, a + wide - .5, .1, 3.2, 4, 1, .06, .1, '#8c7a4d', UNLIT)
            inner.glazing(a + .5, a + wide - .5, 3.3, 6.6, 4, 1, .06, .1, '#8c7a4d')
        else:
            inner.glazing(a + .5, a + wide - .5, .5, 6.6, 3, 2, .06, .1, glass)
    m.cap(front, hood, '#efe9db')
    for t, colour, code in [m.tris.pop() for _ in range(2)]:
        m.tri(t[0], t[2], t[1], colour, code)   # it is seen from below
    # seven bays of seven floors in a deep frame, and an open top floor
    for s in m.sides(front):
        if s.n[1] < -.5:   # above the part behind
            s.panel(0, s.long, hood, top, m.stone)
            continue
        s.panel(0, s.long, hood, top, m.stone)
        if s.long < 10:   # the ends
            s.flat_windows(1, 29, 1.6, 1.7)
            continue
        s.block(0, s.long, hood, hood + 1.1, .25)
        s.block(0, s.long, eaves - .5, eaves + .25, .35)
        high = (eaves - .5 - hood - 1.1) / 7
        for k in range(bays + 1):
            s.block(.85 + wide * k - .42, .85 + wide * k + .42, hood + 1.1, eaves - .5, .35, None, 0, False)
        for k in range(bays):
            a, b = .85 + wide * k + .42, .85 + wide * (k + 1) - .42
            for j in range(7):
                v = hood + 1.1 + high * j
                s.panel(a, b, v, v + .85, '#8f9a8c', .05)   # green marble below each row of windows
                s.glazing(a, b, v + .85, v + high, 3, 1, .05, .09)
            s.glazing(a + .15, b - .15, eaves + .7, top - .75, 3, 1, .05, .1)
    m.cornice(front, top, .5, .55)
    m.cap(front, top, '#a9a79c', UNLIT)
    # the part behind, with the house of the lifts on its roof
    for s in m.sides(behind):
        s.panel(0, s.long, m.low, 29.3, '#ddd6c6')
        if s.n[1] > .5 or s.long < 4:
            continue
        for j in range(8):
            s.flat_windows(max(1, round(s.long / 3.4)), 4.1 + 3.1 * j, 1.5, 1.6, .6, s.long - .6, .12, '#c9c2b2')
    m.moulding(behind, [(28.9, 0), (28.9, .2), (29.3, .2), (29.3, 0)], None, False)
    m.cap(behind, 29.3, '#a9a79c', UNLIT)
    m.prism(loop(m, (2274.6, 1694.7), (2280.4, 1696.3), (2278.5, 1706.7), (2271.1, 1704.7)), 29.3, 32.1, '#d2cbbb', '#a9a79c')
    m.solid(behind, 29.3)
    m.over = [front]
    m.gates = [(0, .5), (-12, .5), (12, .5)]
    return m


LANDMARKS = [prison, rectorate, lello, rivoli, batalha, infante, palacio_atlantico]
OLD = {'old prison', 'rectorate', 'lello', 'casa do infante'}
