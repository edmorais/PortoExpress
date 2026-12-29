"""The landmarks of Gaia: the monastery of Serra do Pilar with its round church and the great wall below it, the church of Santa Marinha, the convent of
Corpus Christi, the market hall on the quay, the cable car, and the boats that once brought the wine down the river.
See landmarks.py.
"""
import math
from model_kit import (DARK, DOOR, FINE, GLASS, IRON, PANE, RAILING, TILE_ROOF, UNLIT, WHITE, WINE, Hole, Model, Side, between, grown,
                       rectangle, regular, row)
from landmarks_east import bar
import terraces

LIME, GRANITE, WOOD = '#f3f0e8', '#aea492', '#6b4a35'
FLAT, STEEL, CONCRETE = '#b5ada0', '#9aa1a6', '#c3c0b8'


def touching(m, u, w, r, angle, half):
    """A short wall that touches a circle. angle: 0 at the front, growing to the right."""
    s, c = math.sin(angle), math.cos(angle)
    x, y = u + r * s, w + r * c
    return Side(m, (x - c * half, y + s * half), (x + c * half, y - s * half))


def returns(side, s0, s1, v0, v1, deep, colour=None, d=0.):
    """The ends and the top of a thick wall, behind its front."""
    c, e = colour or side.model.stone, d - deep
    for s in (s0, s1):
        side.quad((s, v0, d), (s, v0, e), (s, v1, e), (s, v1, d), c)
    side.quad((s0, v1, d), (s1, v1, d), (s1, v1, e), (s0, v1, e), c)


def hall(m, outline, foot, eaves, windows=None, colour=LIME, roof=None, stone=None, corners=.7, edge=.45):
    """A simple building: walls with granite corners and a ledge. windows: what a side gets, by its number.
    roof: the ridge and how high it is above the eaves."""
    for k, s in enumerate(m.sides(outline)):
        holes = windows(k, s) if windows else []
        s.wall(m.low, eaves, colour, holes)
        if stone:
            s.block(0, s.long, m.low, stone, .12, GRANITE, 0, False)
        if corners and s.long > 4:
            for a in (0, s.long - corners):
                s.block(a, a + corners, foot, eaves - .3, .1, GRANITE, 0, False)
    m.cornice(outline, eaves + .1, edge, edge)
    if roof:
        m.roof(outline, eaves + .1, roof[0], roof[1], TILE_ROOF, .5)
    else:
        m.cap(outline, eaves + .1, FLAT, UNLIT)


# ---------------------------------------------------------------------------------------------------------------------

def barracks(m, side, s0, s1, eaves, gables):
    """The long white side above the river: two rows of small windows, and little gables with pinnacles above the eaves."""
    n = round((s1 - s0) / 3.6)
    side.wall(eaves - 8, eaves, LIME, [Hole(s, v, 1.1, h, rim=.2, deep=.2, bars=(1, 1)) for s in between(s0, s1, n) for v, h in ((eaves - 3, 1.7), (eaves - 6.4, 1.3))], s0, s1)
    side.wall(m.low, eaves - 8, GRANITE, (), s0, s1)
    side.block(s0, s1, eaves - 8.2, eaves - 7.8, .2)
    side.block(s0, s1, eaves - .5, eaves, .4)
    for s in between(s0, s1, gables):
        a, b = s - 1.5, s + 1.5
        side.wall(eaves, eaves + 2.2, LIME, [Hole(s, eaves + .35, 1.1, 1.5, rim=.2, deep=.2, bars=(1, 1))], a, b, .15)
        side.pediment(a - .2, b + .2, eaves + 2.2, 1.1, .3, field=LIME, d=.15, thick=.2)
        for e, k in ((a, -.4), (b, .4)):
            side.quad((e, eaves, .15), (e, eaves, -4.4), (e, eaves + 2.2, -4.4), (e, eaves + 2.2, .15), LIME)
            side.quad((e + k, eaves + 2.1, .4), (s, eaves + 3.5, .4), (s, eaves + 3.5, -5), (e + k, eaves + 2.1, -5), TILE_ROOF, UNLIT)
            u, _, w = side.at(e, 0, .25)
            m.lathe(u, w, [(eaves, .28), (eaves + 2.4, .28), (eaves + 2.5, .36), (eaves + 2.7, .3), (eaves + 4, .03)], 4)


def pilar():
    """A round church with a gallery on top and a low tiled dome. Behind it the choir, a round cloister and the wings
    of the monastery. All of it stands on the terrace: see terraces.py."""
    m = Model('serra do pilar', (2346.7, 2725.1), (2347.018, 2726.048), GRANITE)
    c, r, n, m.low = -16, 15.9, 24, -14
    drum, middle, top = regular(0, c, r, n), 10.6, 20.4
    m.plinth(drum, 1, .25)
    for k, s in enumerate(m.sides(drum)):
        h = s.long / 2
        s.wall(m.low, middle, LIME, [Hole(h, 6.4, .9, 1.1, rim=.2)] if k in (3, 6, 18, 21) else [])
        s.wall(middle, top, LIME, [Hole(h, 12.7, 1.6, 4.4, rim=.45, deep=.7, bars=(1, 3))] if k % 3 == 0 else [])
    for k in range(1, n, 3):
        a = 2 * math.pi * (k + .5) / n
        p = touching(m, 0, c, r, a, .75)
        p.block(0, 1.5, 0, 1.6, .75, None, -.3, False)
        p.block(.1, 1.4, 1.6, middle, .5, None, -.3, False)
        p.block(.2, 1.3, middle, top, .42, None, -.3, False)
        p.block(0, 1.5, middle + .4, middle + 1.7, .95, None, -.3)
        m.lathe((r + .3) * math.sin(a), c + (r + .3) * math.cos(a), [(middle + 1.7, .5), (middle + 1.9, .5), (middle + 2, .36), (middle + 5, .05), (middle + 5.1, .17), (middle + 5.4, .01)], 4, turn=0)
        m.urn((r + .55) * math.sin(a), c + (r + .55) * math.cos(a), top + 1.9, 2)
    m.cornice(drum, middle + .4, .9, .55)
    m.cornice(drum, top + .7, 1.4, 1.1)
    m.cap(drum, top + .7, FLAT)
    for s in m.sides(regular(0, c, r + .55, n)):
        s.balustrade(0, s.long, top + .7, 1.2, posts=4.5, gap=.62)
    # the dome with its ribs and the lantern
    base, high, wide = top + 1.6, 5.4, 11
    m.lathe(0, c, [(top + .7, wide + .2), (base, wide + .2)], n, LIME)
    m.dome(0, c, wide, base, high, 16, TILE_ROOF)
    for k in range(8):
        a = math.pi * k / 4 + math.pi / 8
        s_, c_ = math.sin(a), math.cos(a)
        line = [(wide * math.cos(math.pi / 2 * j / 4) + .1, base + high * math.sin(math.pi / 2 * j / 4) + .14) for j in range(5)]
        for (q0, v0), (q1, v1) in zip(line, line[1:]):
            m.quad(*((q * s_ + e * .32 * c_, v, c + q * c_ - e * .32 * s_) for q, v, e in ((q0, v0, -1), (q0, v0, 1), (q1, v1, 1), (q1, v1, -1))), LIME, UNLIT)
    v = base + high - .5
    m.lathe(0, c, [(v, 2.7), (v + 1, 2.7), (v + 1.1, 2.1), (v + 4, 2.1), (v + 4.2, 2.7), (v + 4.6, 2.7), (v + 4.7, 2.1), (v + 5.8, 1.6), (v + 6.6, .5), (v + 7.2, .3), (v + 7.4, .5), (v + 7.8, .3), (v + 8, .06), (v + 10, .04)], 8)
    for s in m.sides(regular(0, c, 2.12, 8)):
        s.panel(.45, s.long - .45, v + 1.5, v + 3.7, PANE, .03, GLASS + 6)
    m.solid(regular(0, c, r + .3, 12), 21)
    # the front door between columns, with a niche above it
    p = Side(m, (-3.9, .8), (3.9, .8))
    p.wall(-2, 7, GRANITE, [Hole(3.9, .1, 2.7, 5.3, 'arch', rim=.35, deep=.8, fill=DOOR, bars=None, sill=False)])
    returns(p, 0, 7.8, -2, 7, 1.6)
    for a, b in ((.15, 2.2), (5.6, 7.65)):
        p.block(a, b, -2, 1.1, .95, None, 0)
        p.columns([a + .5, b - .5], 1.1, 6.3, .3, .5)
    p.block(-.2, 8, 6.2, 7.1, .95)
    p.wall(7.1, 10, GRANITE, [Hole(3.9, 7.5, 1.1, 2, rim=.25, deep=.4, fill='#857c6d', bars=None)], 2.3, 5.5, -.35)
    returns(p, 2.3, 5.5, 7.1, 10, .8, None, -.35)
    for a, b in ((.7, 2.3), (7.1, 5.5)):
        t = (a + 3 * b) / 4
        p.tri((a, 7.1, -.35), (b, 7.1, -.35), (t, 8, -.35), GRANITE)
        p.tri((t, 8, -.35), (b, 7.1, -.35), (b, 9.4, -.35), GRANITE)
    p.pediment(1.9, 5.9, 10.1, 1.3, .55, d=-.35)
    m.cross(0, .6, 11.6, 1.5, GRANITE, .1)
    m.gates = [(0, 1.5), (-4, 1), (4, 1)]
    # the tower, and the small house beside it
    tower = rectangle(-28.5, -23.2, -28.4, -22.4)
    for k, s in enumerate(m.sides(tower)):
        s.wall(m.low, 11.6, GRANITE, [Hole(s.long / 2, 7, .8, 1.3, rim=.2)] if k != 2 else [])
        s.wall(11.6, 16.4, GRANITE, row(s, 2, 12.4, 1.35, 3.1, .4, s.long - .4, top='arch', rim=.2, deep=.9, fill=DARK, bars=None))
    m.cornice(tower, 11.8, .5, .35)
    m.cornice(tower, 16.7, .8, .5)
    m.cap(tower, 16.7, GRANITE)
    m.dome(-25.85, -25.4, 2.5, 16.7, 2.4, 8, GRANITE, None)
    m.lathe(-25.85, -25.4, [(19, .35), (19.6, .35), (20, .12), (21.4, .03)], 6)
    for u, w in tower:
        m.urn(u + (.5 if u < -26 else -.5), w + (-.5 if w > -25 else .5), 16.7, 1.5)
    small = [(-23.2, -21), (-13, -21), (-13, -32.6), (-23.2, -32.6)]
    hall(m, small, 1, 6.8, lambda k, s: [Hole(3.2, 3.6, 1, 1.6, rim=.2), Hole(6.6, .4, 1.5, 3, rim=.25, fill=DOOR, bars=None, sill=False)] if k == 0 else [], roof=([(-20, -26.8), (-16, -26.8)], 2))
    m.solid(tower, 16); m.solid(small, 7)
    # the choir, with a gable to the river
    choir = rectangle(-11.9, 13.5, -53, -25)
    hall(m, choir, 3, 10.4)
    for s in m.sides(rectangle(-6.5, 7.5, -53, -27)):
        s.wall(10, 14.4, LIME, row(s, 3 if s.long > 20 else 2, 11.6, 1.2, 1.7, rim=.25) if s.n[0] else [])
    m.gable(-6.5, 7.5, -53, -27, 14.4, 3, TILE_ROOF, LIME, over=.5)
    arm = Side(m, (-12, -48), (-12, -36))
    arm.wall(6, 13.4, LIME, [Hole(6, 10.3, 2.2, 0, 'round', rim=.4, deep=.4)])
    for s in m.sides(rectangle(-12, -6, -48, -36)):
        s.panel(0, s.long, 9, 13.4, LIME, -.02)
    m.gable(-12, 2, -48, -36, 13.4, 3.2, TILE_ROOF, LIME, 'u', .4)
    for w in (-48, -36):
        m.lathe(-11.7, w, [(13.4, .4), (14.6, .4), (14.8, .5), (15, .35), (17.2, .04)], 4)
    m.cross(-11.8, -42, 16.8, 1.8)
    m.solid(choir, 14)
    # the round cloister: a tiled roof on columns around an open court
    x, y, big, court, floor, eaves, flat = 2.7, -68, 16.6, 11.2, .4, 5.6, 6.4
    outer, inner = regular(x, y, big, 24), regular(x, y, court, 24)
    m.moulding(outer, [(m.low, 0), (eaves + 1, 0)], LIME, False)
    for k in range(24):
        j = (k + 1) % 24
        m.quad((*outer[k][:1], eaves + 1, outer[k][1]), (outer[j][0], eaves + 1, outer[j][1]), (inner[j][0], eaves, inner[j][1]), (inner[k][0], eaves, inner[k][1]), TILE_ROOF, UNLIT)
        for a, b, v0, v1, colour in ((inner[k], inner[j], eaves - 1.3, eaves + .1, GRANITE), (grown(inner, 3)[k], grown(inner, 3)[j], floor, eaves, '#c98f76')):
            m.quad((a[0], v0, a[1]), (b[0], v0, b[1]), (b[0], v1, b[1]), (a[0], v1, a[1]), colour)
        m.box(inner[k][0] - .22, inner[k][0] + .22, floor, eaves - 1.3, inner[k][1] - .22, inner[k][1] + .22)
        m.urn(*inner[k], eaves + .1, 1.4)
    m.cap(grown(inner, 3), floor, '#b8ae9c')
    m.lathe(x, y, [(floor, 1.8), (floor + .8, 1.8), (floor + .8, .3), (floor + 1.8, .3), (floor + 1.9, .9), (floor + 2.1, .9), (floor + 2.2, .2), (floor + 3, .05)], 8)
    m.solid(outer, 6)
    fill = [(-11.9, -53), (19.5, -53), (19.5, -89), (-11.9, -89)]
    for s in m.sides(fill):
        s.panel(0, s.long, m.low, flat, LIME)
    def edge(p):   # straight out from the middle of the court to the edge of the block
        dx, dy = p[0] - x, p[1] - y
        t = min((19.5 - x) / dx if dx > 0 else (-11.9 - x) / dx if dx else 1e9, (-53 - y) / dy if dy > 0 else (-89 - y) / dy if dy else 1e9)
        return x + dx * max(t, 1), y + dy * max(t, 1)
    for k in range(24):   # the flat roofs around it
        j = (k + 1) % 24
        a, b = edge(outer[k]), edge(outer[j])
        m.quad((outer[k][0], flat, outer[k][1]), (a[0], flat, a[1]), (b[0], flat, b[1]), (outer[j][0], flat, outer[j][1]), FLAT, UNLIT)
        if abs(a[0] - b[0]) > .01 and abs(a[1] - b[1]) > .01:   # around a corner of the block
            q = (19.5 if max(a[0], b[0]) > 19.4 else -11.9, -53 if max(a[1], b[1]) > -53.1 else -89)
            m.tri((a[0], flat, a[1]), (q[0], flat, q[1]), (b[0], flat, b[1]), FLAT, UNLIT)
    m.solid(fill, 6)
    # the wing above the river, in line with the long one further east
    north = rectangle(-28.5, -11.9, -89.6, -32.6)
    for k, s in enumerate(m.sides(north)):
        if k == 3:
            barracks(m, s, 0, s.long, 7.9, 3)
        else:
            s.wall(m.low, 7.9, LIME, row(s, 3, 4.6, 1.1, 1.7, rim=.2) if k == 0 else [])
    m.roof(north, 7.9, [(-20.2, -41), (-20.2, -81)], 3.4, TILE_ROOF, .4)
    m.solid(north, 8)
    # the wing on the other side
    south = rectangle(19.5, 33.7, -90, -36.5)
    front = rectangle(13.5, 33.7, -36.5, -24.3)
    def windows(k, s):
        n = round(s.long / 3.3)
        at = lambda v, h, **how: row(s, n, v, 1.3, h, 1.2, s.long - 1.2, rim=.25, **how)
        return at(5.8, 2.1) + at(2, 2.1) if k in (0, 1) else []
    hall(m, front, 0, 9.4, windows, roof=([(19, -30.4), (28, -30.4)], 3.2), stone=1.3)
    hall(m, south, 0, 9, lambda k, s: windows(k, s) if k == 1 else row(s, 3, 5.8, 1.3, 2.1, 1, s.long - 1, rim=.25) if k == 2 else [], roof=([(26.6, -43), (26.6, -83)], 3))
    m.solid(front, 10); m.solid(south, 9)
    return m


def niche(side, s0, s1, v0, v1, rise, deep, rock):
    """A deep opening with a flat arch in a thick wall, and rough rock in it. The wall goes on above the arch, up to v1 + rise."""
    m, n, wide = side.model, 6, s1 - s0
    r = (wide * wide / 4 + rise * rise) / (2 * rise)   # radius of the arch
    top = lambda s: v1 + math.sqrt(max(0, r * r - (s - (s0 + s1) / 2) ** 2)) - (r - rise)
    at = [s0 + wide * k / n for k in range(n + 1)]
    for a, b in zip(at, at[1:]):
        side.quad((a, top(a), 0), (b, top(b), 0), (b, v1 + rise, 0), (a, v1 + rise, 0), GRANITE)
        side.quad((a, top(a), -deep), (b, top(b), -deep), (b, top(b), 0), (a, top(a), 0), '#a59a86')
    side.quad((s0, v0, 0), (s0, v0, -deep), (s0, v1, -deep), (s0, v1, 0), '#a59a86')
    side.quad((s1, v0, -deep), (s1, v0, 0), (s1, v1, 0), (s1, v1, -deep), '#a59a86')
    side.quad((s0, v0, 0), (s1, v0, 0), (s1, v0, -deep), (s0, v0, -deep), '#bdb29c')
    cols, rows, high = max(2, round(wide / 1.8)), 3, v1 + rise - v0
    p = [[(s0 + wide * i / cols, v0 + high * j / rows, -deep - .05 + (0 if i in (0, cols) or j == rows else m.luck.random() * deep * .7)) for i in range(cols + 1)] for j in range(rows + 1)]
    for j in range(rows):
        for i in range(cols):
            a, b, c, d = p[j][i], p[j][i + 1], p[j + 1][i + 1], p[j + 1][i]
            for t in ((a, b, c), (a, c, d)) if (i + j) % 2 else ((a, b, d), (b, c, d)):
                side.tri(*t, m.luck.choice(rock))


def pilar_wall():
    """The great granite wall between the avenue and the terrace of the church: strong strips and bands, and rows of deep
    niches with rough rock between them. Along the ramp it gets lower and lower."""
    m = Model('serra do pilar wall', (2316.8, 2730.3), terraces.WALL[4], GRANITE)
    m.base, m.low = 34., -9
    top, high, pitch = terraces.TOP - terraces.SINK - m.base, 3.05, 4.15
    points = [m.local(*p) for p in terraces.WALL]
    rock = ('#8f8473', '#9a8f7c', '#83796a', '#8a8071')
    band, strip = '#bdb29c', '#b7ab95'
    for k, (a, b) in enumerate(zip(points, points[1:])):
        s = Side(m, a, b)
        tall = s.long > 40 and k < terraces.CORNER   # the two great sides
        bays = max(1, round(s.long / (8.6 if tall else 8)))
        wide = s.long / bays
        ends = [float(terraces.height(z)) - terraces.SINK - m.base if k >= terraces.CORNER else top for _, z in terraces.WALL[k:k + 2]]
        level = lambda t: ends[0] + (ends[1] - ends[0]) * t / s.long
        for i in range(bays):
            s0, s1 = i * wide, (i + 1) * wide
            v = min(level(s0), level(s1))   # the straight part of this bay
            rows = 5 if k == 0 else 3 if tall else 0 if s.long < 5 or k >= terraces.CORNER and v < 7.5 else 1
            half = .85 if tall else .6
            s.quad((s0, v - .9, 0), (s1, v - .9, 0), (s1, level(s1), 0), (s0, level(s0), 0), GRANITE)
            at = v - .9
            for j in range(rows):
                low = at - (pitch - .15)
                for e, f in ((s0, s0 + half), (s1 - half, s1)):
                    s.panel(e, f, low, at, GRANITE)
                niche(s, s0 + half, s1 - half, low + .75, low + .75 + high - 1, 1, 1.5, rock)
                s.panel(s0 + half, s1 - half, low + .75 + high, at, GRANITE)
                s.panel(s0 + half, s1 - half, low, low + .75, GRANITE)
                s.block(s0, s1, low - .1, low + .3, .22, band)
                at = low
            s.panel(s0, s1, m.low, at, GRANITE)
            # the edge of the terrace: a ledge, a low wall and a railing
            for (v0, d0), (v1, d1) in zip(((-.75, 0), (-.6, .35), (-.2, .35), (-.2, .2), (.4, .2)), ((-.6, .35), (-.2, .35), (-.2, .2), (.4, .2), (.4, -.3))):
                s.quad((s0, level(s0) + v0, d0), (s1, level(s1) + v0, d0), (s1, level(s1) + v1, d1), (s0, level(s0) + v1, d1), band)
            s.quad((s1, level(s1) - .2, -.3), (s0, level(s0) - .2, -.3), (s0, level(s0) + .4, -.3), (s1, level(s1) + .4, -.3), band)
            p = [(s0, level(s0) + .4, -.05), (s1, level(s1) + .4, -.05), (s1, level(s1) + 1.15, -.05), (s0, level(s0) + 1.15, -.05)]
            for t in ((0, 1, 2), (0, 2, 3)):
                m.tri(*(s.at(*p[j]) for j in t), tuple('#ffffff' if j > 1 else '#000000' for j in t), RAILING)
            m.solid([(q[0], q[2]) for q in (s.at(s0, 0, .2), s.at(s1, 0, .2), s.at(s1, 0, -.3), s.at(s0, 0, -.3))], max(level(s0), level(s1)) + 1.1)
        if s.long > 5:
            for i in range(bays + 1):
                e, f = max(0, i * wide - half), min(s.long, i * wide + half)
                v = min(level(e), level(f)) - .75
                s.block(e, f, m.low, v, .45, strip, 0, False)
    return m


def pilar_wing():
    """The long white wing on the edge of the rock, seen from all over the city."""
    m = Model('serra do pilar long wing', (2475.95, 2651.65), (2422.5, 2669.6), GRANITE)
    m.low, eaves, long = -15, 7.6, rectangle(-56.4, 56.3, -16.7, 0)
    sides = m.sides(long)
    barracks(m, sides[0], 0, sides[0].long, eaves, 6)
    for s in (sides[1], sides[3]):
        s.wall(m.low, eaves, LIME, row(s, 4, 4.4, 1.1, 1.7, rim=.2) + row(s, 4, 1.2, 1.1, 1.3, rim=.2) if s is sides[3] else [])
    back = sides[2]
    n = 30
    doors = {4, 15, 26}
    places = between(0, back.long, n)
    back.wall(m.low, eaves, LIME, row(back, n, 4.4, 1.1, 1.8, rim=.22) + [Hole(s, .1, 1.7, 3, 'arch', rim=.3, fill=DOOR, bars=None, sill=False) if k in doors else Hole(s, 1.1, 1.1, 1.6, rim=.22) for k, s in enumerate(places)])
    back.block(0, back.long, eaves - .5, eaves, .4)
    m.roof(long, eaves, [(-48, -8.35), (47.9, -8.35)], 3.4, TILE_ROOF, .4)
    m.solid(long, 8)
    m.gates = [(0, -18), (30, -18), (-30, -18)]
    return m


# ---------------------------------------------------------------------------------------------------------------------

def santa_marinha():
    """A white church with granite edges: a curved hood over the round window, a cross on the gable, and one tower."""
    m = Model('santa marinha', (1786.1, 2937.3), (1785.952, 2938.289), GRANITE)
    eaves, rise = 10.4, 3.9
    nave = rectangle(-6.4, 6.5, -35, 0)
    front, right, back, left = m.sides(nave)
    front.wall(m.low, eaves, LIME, [Hole(6.45, .2, 2.7, 4.7, rim=.5, deep=.5, fill=WOOD, bars=None, sill=False), Hole(6.45, 6.9, 2.3, 0, 'round', rim=.5, deep=.45)])
    front.block(0, front.long, m.low, 1.1, .12, None, 0, False)
    front.pilasters([.7, front.long - .7], 0, eaves, 1.3, .3)
    for s0, s1, v0, v1, v2 in ((4.6, 8.3, 5.3, 5.6, .7), (4.4, 8.5, 9.5, 9.8, .9)):   # hoods with a bend
        half = (s1 - s0) / 2
        for k in range(6):
            a, b = (s0 + (s1 - s0) * j / 6 for j in (k, k + 1))
            f = lambda s: v0 + v2 * max(0, 1 - ((s - s0 - half) / half) ** 2) ** .8
            front.quad((a, f(a), 0), (b, f(b), 0), (b, f(b), .5), (a, f(a), .5), GRANITE)
            front.quad((a, f(a), .5), (b, f(b), .5), (b, f(b) + v1 - v0 + .1, .5), (a, f(a) + v1 - v0 + .1, .5), GRANITE)
            front.quad((a, f(a) + v1 - v0 + .1, .5), (b, f(b) + v1 - v0 + .1, .5), (b, f(b) + v1 - v0 + .1, 0), (a, f(a) + v1 - v0 + .1, 0), GRANITE)
    front.pediment(-.3, front.long + .3, eaves, rise, .45, field=LIME, thick=.45)
    m.lathe(0, -.3, [(eaves + rise, .7), (eaves + rise + .7, .8), (eaves + rise + 1, .4), (eaves + rise + 1.4, .3)], 6)
    m.cross(0, -.3, eaves + rise + 1.3, 2.4)
    m.lathe(-6.2, -.4, [(eaves, .55), (eaves + 1.5, .55), (eaves + 1.7, .7), (eaves + 1.9, .5), (eaves + 3.6, .05)], 4)
    for s in (right, left):
        s.wall(m.low, eaves, LIME, row(s, 4, 6, 1.5, 2.6, 9, s.long - 1, rim=.3))
        s.block(0, s.long, eaves - .5, eaves, .35)
        s.pilasters([12, 20, 28], 0, eaves - .5, .9, .25)
    back.wall(m.low, eaves, LIME)
    m.gable(-6.4, 6.5, -35, -.35, eaves, rise, TILE_ROOF, LIME, over=.45)
    chancel = rectangle(-4.6, 5.1, -48.8, -35)
    hall(m, chancel, 0, 8.6, lambda k, s: row(s, 2, 5, 1.3, 2.2, rim=.3) if k in (1, 3) else [], roof=([(.25, -35), (.25, -44.5)], 3))
    for box in (rectangle(-9.6, -6.4, -28.3, -21.2), rectangle(6.5, 11.9, -42.2, -25.5)):
        hall(m, box, 0, 5.4, lambda k, s: row(s, max(1, round(s.long / 5)), 2.4, 1.1, 1.6, rim=.22) if s.long > 5 else [], edge=.35)
    stub = [(-8.6, -2.4), (-7.7, -1.4), (-6.4, -1.4), (-6.4, -7.6), (-7.7, -7.6), (-8.6, -6.6)]
    hall(m, stub, 0, 9, corners=0, edge=.35)
    # the tower
    tower = rectangle(4.6, 8.9, -7.4, -2.6)
    for s in m.sides(tower):
        h = s.long / 2
        s.wall(m.low, 14.6, LIME, [Hole(h, 6, .7, 1.4, rim=.2)] if s.n[1] < .5 else [])
        s.wall(14.6, 20, LIME, [Hole(h, 15.4, 1.5, 3.4, 'arch', rim=.35, deep=.8, fill=DARK, bars=None)])
        s.pilasters([.4, s.long - .4], 0, 20, .8, .15, foot=0)
    m.cornice(tower, 14.8, .6, .4)
    front_ = m.sides(tower)[0]
    m.clock(front_, front_.long / 2, 19.45, .62, .25, GRANITE)
    m.cornice(tower, 20.5, .8, .5)
    m.cap(tower, 20.5, GRANITE)
    u, w = 6.75, -5
    m.lathe(u, w, [(20.5, 2.5), (21.3, 1.9), (22, 1.7), (25, .4), (25.2, .5), (25.6, .3), (25.8, .05), (27, .03)], 4)
    for a, b in ((4.9, -2.9), (8.6, -2.9), (8.6, -7.1), (4.9, -7.1)):
        m.urn(a, b, 20.5, 1.6)
    for o, h in ((nave, 12), (chancel, 9), (rectangle(-9.6, -6.4, -28.3, -21.2), 5.4), (rectangle(6.5, 11.9, -42.2, -25.5), 5.4), (stub, 9), (tower, 20)):
        m.solid(o, h)
    m.gates = [(0, 1.5), (-5, 1.5), (5, 1.5)]
    return m


def corpus_christi():
    """The convent near the quay: a wall with a gate, a court with arches, and the porch of the church at its end."""
    m = Model('corpus christi', (1568.5, 2895.4), (1567.508, 2895.271), GRANITE)
    m.low = -4
    # the house left of the gate
    house = [(-22.1, 1), (-9.8, .5), (-9.6, -33.6), (-21.6, -33.6)]
    def windows(k, s):
        if k == 2:
            return []
        n = {0: 4, 1: 9, 3: 9}[k]
        return [w for v, h in ((8.2, 1.9), (4.8, 1.9)) for w in row(s, n, v, 1.3, h, .8, s.long - .8, rim=.28, bars=(1, 3))] + row(s, n, 1.5, 1.1, 1.2, .8, s.long - .8, rim=.25)
    hall(m, house, 0, 11, windows, roof=([(-15.8, -5.4), (-15.7, -27.5)], 2.8))
    m.solid(house, 12)
    # the gate
    wall = Side(m, (-9.8, .4), (3.4, .2))
    a, b = wall.long / 2 - 1.75, wall.long / 2 + 1.75
    for s0, s1 in ((0, a), (b, wall.long)):
        wall.panel(s0, s1, m.low, 4.6, LIME)
        wall.panel(s0, s1, m.low, 4.6, LIME, -.6)
        wall.block(s0, s1, 4.6, 5, .9, None, -.75)
        wall.block(s0, s1, m.low, .7, .1, None, 0, False)
    h = (a + b) / 2
    wall.wall(m.low, 5.4, GRANITE, [Hole(h, .1, 2.4, 4.3, 'arch', rim=.3, deep=.5, fill=WINE, bars=None, sill=False)], a, b, .15)
    wall.panel(a, b, m.low, 5.4, GRANITE, -.75)
    returns(wall, a, b, m.low, 5.4, .9, None, .15)
    wall.pediment(a - .2, b + .2, 5.5, 1.5, .3, d=.15, thick=.3)
    wall.pediment(a - .2, b + .2, 5.5, 1.5, .1, d=-.75, thick=.3)
    m.cross(*wall.at(h, 0, -.3)[::2], 7.1, 1.7)
    for s in (a - .6, b + .6):
        u, _, w = wall.at(s, 0, -.2)
        m.lathe(u, w, [(m.low, .5), (5.2, .5), (5.3, .65), (5.6, .65), (5.8, .3), (6.6, .5), (7.4, .25), (8.2, .05)], 4)
    m.solid([(-9.8, .4), (3.4, .2), (3.4, -.6), (-9.8, -.5)], 5)
    # the house on the right, and the arches along the court
    two = lambda n: lambda k, s: ([w for v, h in ((4.6, 1.8), (1.2, 1.8)) for w in row(s, max(2, round(s.long / 3.4)), v, 1.3, h, .8, s.long - .8, rim=.25)] if k in n else [])
    for box, ridge, n in (([(3.4, .1), (41.5, 1.1), (41.7, -10), (3.7, -11)], [(9, -5.4), (36, -4.7)], (0, 1)),
                          ([(32, -10), (41.7, -10), (42.9, -30.6), (32.6, -30)], [(37, -13), (37.6, -26)], (1, 3)),
                          ([(10.6, -30.6), (42.9, -30.6), (44, -38), (10.9, -39.3)], [(15, -35), (39, -34.4)], (0, 2))):
        hall(m, box, 0, 7.6, two(n), roof=(ridge, 2.4))
        m.solid(box, 8)
    porch = [(4.1, -11), (11.7, -10.8), (12.4, -30.6), (4.5, -30.9)]
    for k, s in enumerate(m.sides(porch)):
        s.wall(m.low, 5.8, LIME, row(s, 7, 1.2, 2, 3.4, .4, s.long - .4, top='arch', rim=.25, deep=1.6, fill='#a79f92', bars=None) if k == 3 else [])
        s.block(0, s.long, 5.4, 5.8, .3)
    m.roof(porch, 5.8, [(11.7, -10.8), (12.4, -30.6)], 1.7, TILE_ROOF, .3)
    m.solid(porch, 6)
    # the porch of the church: three arches with windows above, then the arch below the bell
    f = Side(m, (-9.5, -31.3), (4.5, -30.9))
    f.wall(m.low, 6.4, LIME, [*(Hole(s, 1.3, 2, 4.6, 'arch', rim=.3, deep=1.8, fill=DARK, bars=None) for s in (1.5, 4.3, 7.1)), Hole(11.4, 1.3, 3, 3.4, 'arch', rim=.35, deep=1.8, fill='#8b8375', bars=None)])
    f.wall(6.4, 11.6, LIME, [*(Hole(s, 7.4, 1.5, 2.2, rim=.35) for s in (1.5, 4.3, 7.1)), Hole(11.4, 7.6, 1.4, 1.9, rim=.3)])
    f.pilasters([.1, 2.9, 5.7, 8.5], 1, 11.6, .7, .3)
    f.block(-.2, 8.9, 6.2, 6.7, .4)
    f.block(-.3, 9, 11.4, 12.1, .6)
    f.block(9, f.long, 11.2, 11.6, .35)
    f.panel(-.2, 8.9, 11.6, 12.1, GRANITE, -.4)
    for s in (.2, 2.9, 5.7, 8.4):
        u, _, w = f.at(s, 0, .1)
        m.lathe(u, w, [(12.1, .45), (13, .45), (13.1, .55), (13.4, .3), (14.2, .5), (14.9, .2), (15.6, .04)], 6)
    f.pediment(3, 5.6, 12.1, 1.2, .3, d=.1)
    m.cross(*f.at(4.3, 0, .1)[::2], 13.4, 2.2)
    for d in (.1, -.7):   # the bell hangs in a gable of its own
        f.wall(11.6, 15, LIME, [Hole(11.4, 12.4, 1.2, 2, 'arch', rim=.25, deep=.4, fill=DARK, bars=None)] if d > 0 else [], 10.2, 12.6, d)
        f.pediment(10, 12.8, 15, .9, .2, d=d if d > 0 else d - .2, thick=.25)
    returns(f, 10.2, 12.6, 11.6, 15, .8, LIME, .1)
    m.cross(*f.at(11.4, 0, -.2)[::2], 15.9, 1.4)
    # the church itself has eight sides
    body = [(-9.6, -31.6), (4.5, -31), (10.4, -30.7), (15.2, -39.3), (15.2, -48.6), (14.9, -53.4), (6.6, -55.2), (-6, -54.8)]
    hall(m, body, 2, 11.6, lambda k, s: row(s, max(1, round(s.long / 6)), 8, 1.3, 2, rim=.25) if k in (3, 4, 6) else [], corners=0, roof=([(-1, -43), (8, -43)], 3.2))
    choir = regular(-17, -45.6, 12.6, 8)
    hall(m, choir, 3, 13, lambda k, s: [Hole(s.long / 2, 9.4, 1.6, 2.3, rim=.3)], roof=([(-17, -45.6)], 4.6))
    m.lathe(-17, -45.6, [(17, .5), (18.4, .5), (18.6, .7), (19.4, .1)], 8)
    m.solid(body, 12); m.solid(choir, 14)
    m.gates = [(-3.2, 1.5), (-15, 2), (20, 2)]
    return m


# ---------------------------------------------------------------------------------------------------------------------

def beira_rio():
    """The market hall on the quay: low and long, with a stepped gable over the gate and small pavilions at the ends."""
    PINK, CREAM = '#d98d70', '#f0e4cc'
    m = Model('beira-rio market', (1680.5, 2858.1), (1679.5245, 2858.3202), CREAM)
    m.low = -4
    long = [(-33, -.8), (34, -.8), (35.4, -17.4), (-33.2, -22.4)]
    def shops(s, a, b, n):
        for t in between(a, b, n):
            s.panel(t - 1.7, t + 1.7, 2.75, 3.5, '#3f4a40', .1)
            s.quad((t - 1.7, 3.1, .15), (t + 1.7, 3.1, .15), (t + 1.7, 2.6, 1.3), (t - 1.7, 2.6, 1.3), '#5c6b58', UNLIT)
        return [Hole(t, .15, 2.5, 2.7, rim=.2, deep=.3, bars=(2, 1), sill=False) for t in between(a, b, n)]
    for k, s in enumerate(m.sides(long)):
        holes = shops(s, 6.5, 25.6, 5) + shops(s, 41.4, 60.5, 5) if k == 0 else shops(s, 6, s.long - 6, 13) if k == 2 else row(s, 3, 1.2, 1.6, 2.2, 2, s.long - 2)
        s.wall(m.low, 5, PINK, holes)
        s.block(0, s.long, m.low, .5, .12, None, 0, False)
        s.block(0, s.long, 4.6, 5.6, .35)
        s.panel(0, s.long, 4.6, 5.6, CREAM, -.3)
        if k in (0, 2):
            s.pilasters([t for t in between(2, s.long - 2, 16) if k or abs(t - 33.5) > 7], 0, 4.6, .5, .2, foot=0, head=.3)
    m.roof(long, 5.1, [(-20, -11), (22, -9.5)], 2.6, TILE_ROOF, -.5)
    m.solid(long, 6)
    gate = rectangle(-6.9, 6.9, -5, 0)
    for k, s in enumerate(m.sides(gate)):
        if k:
            s.panel(0, s.long, m.low, 6.8, PINK)
            continue
        s.wall(m.low, 6.8, PINK, [Hole(6.9, .1, 3.6, 5, 'arch', rim=.4, deep=1, fill=IRON, bars=None, sill=False), Hole(2.5, .9, 2, 2.4, rim=.25), Hole(11.3, .9, 2, 2.4, rim=.25)])
        s.pilasters([.5, 4.4, 9.4, 13.3], 0, 7.4, .9, .3)
        s.wall(6.8, 8.4, PINK, [], 3.9, 9.9)
        s.block(3.7, 10.1, 8.4, 8.8, .35, None, -.3)
        s.pediment(4.6, 9.2, 8.8, 1.4, .3, field=PINK)
        for t in (.5, 4.4, 9.4, 13.3):
            u, _, w = s.at(t, 0, -.05)
            m.lathe(u, w, [(7.4, .5), (8, .5), (8.1, .62), (8.3, .62), (8.5, .2), (9, .35), (9.4, .03)], 4)
        returns(s, 3.9, 9.9, 6.8, 8.6, .6, PINK)
        s.panel(3.9, 9.9, 6.8, 8.6, PINK, -.6)
    m.cornice(gate, 7, .5, .3)
    m.roof(gate, 7, [(0, -3)], .6, TILE_ROOF)
    m.solid(gate, 8)
    for box in (rectangle(-33.2, -27.2, -6, .1), rectangle(27.2, 33.6, -6.3, -.2)):
        for k, s in enumerate(m.sides(box)):
            s.wall(m.low, 6.2, PINK, [Hole(s.long / 2, .8, 2.2, 3.2, 'arch', rim=.3)] if k in (0, 1, 3) else [])
            s.pilasters([.4, s.long - .4], 0, 6.2, .8, .2)
        m.cornice(box, 6.6, .6, .45)
        m.roof(box, 6.6, [(box[0][0] + 3, -3)], 1.8, TILE_ROOF, .3)
        m.solid(box, 6)
    m.gates = [(0, 1.5), (-20, 1), (20, 1), (0, -21)]
    return m


# ---------------------------------------------------------------------------------------------------------------------

MASTS = (1702, 2813), (1824, 2799), (2216, 2755)
CABIN = '#30363d'


def cable_car():
    """The station on the quay, three masts, and the ropes with their cabins up to the garden beside the bridge."""
    m = Model('cable car', (1694.2, 2814.2), (1694.1, 2813.2), STEEL)
    m.low = -3
    foot = rectangle(-4, 4, -20.5, -1.5)
    m.prism(foot, m.low, 4.2, CONCRETE)
    m.solid(foot, 11)
    for s in m.sides(foot):
        s.wall(m.low, 4.1, CONCRETE, [Hole(3, .1, 1.4, 2.4, rim=.1, fill=IRON, bars=None, sill=False)] if s.n[1] else [], d=.02)
    box = rectangle(-7, 7, -22.4, .5)
    front, right, back, left = m.sides(box)
    m.cap(box, 4.2, STEEL); m.cap(box, 11.6, '#8b9298', UNLIT)
    for s in (right, left, back):
        s.glazing(0, s.long, 4.2, 11.6, round(s.long / 1.6), 2, 0, .1, STEEL)
        for t in between(0, s.long, round(s.long / 1.3)):
            s.block(t - .13, t + .13, 4.4, 11.4, .5, '#8b9298', 0, False)
        s.block(0, s.long, 11.3, 11.9, .55)
        s.block(0, s.long, 4, 4.5, .55)
    front.wall(4.2, 11.6, STEEL, [Hole(7, 5, 11.6, 6, rim=.3, deep=4, fill='#4a4f55', bars=None, code=GLASS + 7)])
    for u in (-2.6, 2.6):   # a cabin in each door
        cabin(m, u, -1.4, 9.4)
    # the masts
    tops = []
    for (x, z), high in zip(MASTS, (13, 34.5, 42)):
        u, w = m.local(x, z)
        ground = {13: 0, 34.5: 1, 42: 30}[high]
        m.lathe(u, w, [(ground - 5, 1.1), (ground + .8, 1.1), (ground + .9, .62), (high, .5)], 10, WHITE)
        m.box(u - 3.4, u + 3.4, high - .3, high + .3, w - .3, w + .3, WHITE)
        for k in (-1, 1):
            m.box(u + k * 2.6 - .25, u + k * 2.6 + .25, high - .9, high - .3, w - 2.6, w + 2.6, DARK)
            bar(m, (u, high - 2.4, w), (u + k * 2.6, high - .4, w), .12, WHITE)
        m.box(u - .15, u + .15, high, high + 1.7, w - .15, w + .15, WHITE)
        m.solid(regular(u, w, 1.1, 6), high)
        tops.append((u, high - .95, w))
    # the ropes hang between them
    end = m.local(2229, 2744.6)
    stops = [(0, 9.4, -1.5), *tops, (end[0], 34.8, end[1])]
    for (u0, v0, w0), (u1, v1, w1), sag, hung in zip(stops, stops[1:], (0, 1.6, 9, .2), ((), (.33, .72), (.14, .34, .54, .74, .92), ())):
        d = math.dist((u0, w0), (u1, w1))
        n = max(1, round(d / 22))
        at = lambda t: (u0 + (u1 - u0) * t, v0 + (v1 - v0) * t - 4 * sag * t * (1 - t), w0 + (w1 - w0) * t)
        for k in (-2.6, 2.6):
            for j in range(n):
                p, q = at(j / n), at((j + 1) / n)
                bar(m, (p[0] + k, *p[1:]), (q[0] + k, *q[1:]), .05, '#565b60', UNLIT)
            for t in hung:
                u, v, w = at(t if k > 0 else t - .07)
                cabin(m, u + k, w, v)
    m.gates = [(0, 2), (4, 1)]
    return m


def cabin(m, u, w, v):
    """A cabin that hangs from the rope at height v."""
    m.box(u - .07, u + .07, v - 1.5, v, w - .07, w + .07, STEEL, UNLIT)
    rings = [(v - 3.75, .5), (v - 3.6, .95), (v - 3.1, 1.15)], [(v - 3.1, 1.15), (v - 2.1, 1.12)], [(v - 2.1, 1.12), (v - 1.6, .8), (v - 1.45, .3)]
    for ring, colour, code in zip(rings, (CABIN, PANE, CABIN), (UNLIT, GLASS + 5, UNLIT)):
        m.lathe(u, w, ring, 8, colour, code=code)


def cable_car_top():
    """The upper station: a wedge of plain concrete below the garden, with a terrace on its roof."""
    m = Model('cable car upper station', (2230, 2743.6), (2225, 2753.6), CONCRETE)
    m.low = -9
    outline = [m.local(*p) for p in ((2235, 2733.6), (2225, 2753.6), (2221.6, 2760.3), (2236, 2768), (2252.9, 2747.2))]
    for k, s in enumerate(m.sides(outline)):
        holes = [Hole(s.long / 2, .8, 9.4, 3.9, rim=.2, deep=3, fill='#4a4f55', bars=None, code=GLASS + 7)] if k == 0 else row(s, 3, 2.6, 3.4, 1.7, rim=.1) if k in (2, 3) else []
        s.wall(m.low, 5, CONCRETE, holes)
        s.block(0, s.long, 5, 6, .3, CONCRETE, -.3)
        s.panel(0, s.long, 5, 6, CONCRETE, -.3)
    m.cap(outline, 5.02, '#cfcbc1')
    m.solid(outline, 5)
    m.gates = [(0, 1.5), (6, 1.5)]
    return m


# ---------------------------------------------------------------------------------------------------------------------

BOATS = [(1879, 2736, 100, '#d9b23c'), (1906, 2730, 96, '#a8392f'), (1937, 2723, 104, '#e8e2d2'), (1970, 2715, 98, '#3f6f8f'), (2004, 2706, 102, '#d9b23c'), (2038, 2696, 95, '#7a9a4a')]   # x, z, where the bow points in degrees, colour


def boats():
    """The wooden boats that brought the wine from the valley: flat, with a high platform for the steersman, a long oar in
    place of a rudder, and a row of barrels. They lie in the river, 2 m below the quay."""
    m = Model('wine boats', (1960, 2745), (1959, 2745.2), WOOD)
    m.light = UNLIT
    m.gates = [m.local(1970, 2690)]   # in the river, where the ground of the map is at height 0: the quay is higher
    for x, z, turn, paint in BOATS:
        a = math.radians(turn)
        way = math.cos(a), math.sin(a)      # where the bow points, on the map
        def at(s, v, d):
            u, w = m.local(x + way[0] * s - way[1] * d, z + way[1] * s + way[0] * d)
            return u, v - 2, w
        # the hull: half its width, and the height of its edge, from the stern to the bow
        line = [(-9.5, .25, 1.75), (-8, 1.1, 1.25), (-5, 1.8, .95), (0, 2.05, .85), (5, 1.6, 1), (8, .8, 1.55), (10.2, .05, 2.5)]
        for (s0, b0, h0), (s1, b1, h1) in zip(line, line[1:]):
            for k in (-1, 1):
                m.quad(at(s0, -.5, k * b0 * .7), at(s1, -.5, k * b1 * .7), at(s1, h1 - .35, k * b1), at(s0, h0 - .35, k * b0), '#3d2b22')
                m.quad(at(s0, h0 - .35, k * b0), at(s1, h1 - .35, k * b1), at(s1, h1, k * b1 * 1.03), at(s0, h0, k * b0 * 1.03), paint)
                m.quad(at(s0, h0, k * b0 * 1.03), at(s1, h1, k * b1 * 1.03), at(s1, h1 - .5, k * b1 * .85), at(s0, h0 - .5, k * b0 * .85), WOOD)
            m.quad(at(s0, h0 - .5, -b0 * .85), at(s1, h1 - .5, -b1 * .85), at(s1, h1 - .5, b1 * .85), at(s0, h0 - .5, b0 * .85), '#8a6a4c')
        for s in (-2.4, -1.1, .2, 1.5, 2.8, 4.1):   # two barrels beside each other
            for d in (-.62, .62):
                for (p, r), (q, t) in (((s - .55, .42), (s, .52)), ((s, .52), (s + .55, .42))):
                    for k in range(8):
                        e, f = math.pi * k / 4, math.pi * (k + 1) / 4
                        m.quad(*(at(g, .85 + i * math.sin(j), d + i * math.cos(j)) for g, i, j in ((p, r, e), (p, r, f), (q, t, f), (q, t, e))), '#b48a5a')
                for g in (s - .55, s + .55):
                    m.face([at(g, .85 + .42 * math.sin(math.pi * k / 4), d + .42 * math.cos(math.pi * k / 4)) for k in range(8)], '#8f6a42')
        for s in (-6.6, -4.2):
            for d in (-1.2, 1.2):
                bar(m, at(s, .4, d), at(s, 3.1, d), .08, WOOD)
        for v in (2.9, 3.05):
            m.quad(at(-7, v, -1.5), at(-3.8, v, -1.5), at(-3.8, v, 1.5), at(-7, v, 1.5), '#8a6a4c')
        bar(m, at(-3.4, 3.9, .2), at(-15.5, .1, -.6), .1, '#7a5b42')
        bar(m, at(.6, .4, 0), at(.6, 11.5, 0), .11, WOOD)
        bar(m, at(.7, 8.6, -3), at(.7, 8.9, 3), .16, '#e6dcc4')   # the sail, rolled up
        for d in (-1.8, 1.8):
            bar(m, at(.6, 11, 0), at(-3.4, .9, d), .03, DARK)
        bar(m, at(.6, 11, 0), at(9.6, 2.1, 0), .03, DARK)
    return m


LANDMARKS = [pilar, pilar_wing, pilar_wall, santa_marinha, corpus_christi, beira_rio, cable_car, cable_car_top, boats]
