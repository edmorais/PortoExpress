"""The landmarks downtown, around those of landmarks_centre.py: the two churches of Carmo with the narrow house between them,
the fountain of the lions, the statue of Dom Pedro IV, Congregados, Trindade, Lapa, the Capela das Almas and the Coliseu.
See landmarks.py.
"""
import math
from model_kit import (DARK, FINE, IRON, PANE, SLATE, TILE_ROOF, UNLIT, WHITE, ZINC, Hole, Model, Side, between,
                       crown, grown, mirrored, rectangle, regular, row)
from landmarks_centre import tiles

GRANITE, WOOD, BRONZE = '#bfb39d', '#5e3b2a', '#48584f'
PALE, SKY, BLUE, DEEP = '#d3e0ee', '#9dbbdd', '#5b86c2', '#3159a0'   # painted tiles


def limb(m, points, colour, n=6, flat=1., code=None):
    """A round bar through points (u, v, w, radius): legs, necks, tails and arms. flat: how thick it is against its width."""
    rings = []
    for k, (u, v, w, r) in enumerate(points):
        a, b = points[max(0, k - 1)], points[min(len(points) - 1, k + 1)]
        t = [b[i] - a[i] for i in range(3)]
        l = math.hypot(*t) or 1
        t = [x / l for x in t]
        e = (1, 0, 0) if abs(t[0]) < .8 else (0, 0, 1)
        p = [t[1] * e[2] - t[2] * e[1], t[2] * e[0] - t[0] * e[2], t[0] * e[1] - t[1] * e[0]]
        l = math.hypot(*p)
        p = [x / l for x in p]
        q = [p[1] * t[2] - p[2] * t[1], p[2] * t[0] - p[0] * t[2], p[0] * t[1] - p[1] * t[0]]
        rings.append([tuple(c + r * (x * math.cos(f) + y * flat * math.sin(f)) for c, x, y in zip((u, v, w), p, q)) for f in (2 * math.pi * i / n for i in range(n))])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            m.quad(a[i], a[j], b[j], b[i], colour, code)
    for ring in (rings[0], rings[-1]):
        m.face(ring, colour, code)


def curved_gable(side, c, half, v, colour=None, rim=None, d=0., thick=.9, out=.3, edge=.4):
    """A gable with any outline. half: distance from the middle and height above v, from the outside in."""
    colour, rim = colour or side.model.stone, rim or side.model.stone
    line = [(c - a, v + b) for a, b in half] + [(c + a, v + b) for a, b in half[::-1]]
    for p, q in zip(line, line[1:]):
        l = math.dist(p, q)
        if l < .01:
            continue
        if abs(q[0] - p[0]) > .01:
            for e in (d, d - thick):
                side.quad((p[0], v, e), (q[0], v, e), (*q, e), (*p, e), colour)
        x, y = (q[1] - p[1]) / l * edge, (p[0] - q[0]) / l * edge
        a, b = (p[0] + x, p[1] + y), (q[0] + x, q[1] + y)
        side.quad((*a, d + out), (*b, d + out), (*q, d + out), (*p, d + out), rim)
        side.quad((*p, d + out), (*q, d + out), (*q, d - thick), (*p, d - thick), rim)
        side.quad((*a, d), (*b, d), (*b, d + out), (*a, d + out), rim)


def disc(side, s, v, r, d, colour, n=12, code=None):
    ring = [(s + r * math.cos(2 * math.pi * k / n), v + r * math.sin(2 * math.pi * k / n), d) for k in range(n)]
    for p, q in zip(ring, ring[1:] + ring[:1]):
        side.tri((s, v, d), p, q, colour, code)


def picture(m, side, s0, s1, v0, v1, free=()):
    """A picture on tiles, as one sees it from afar: a blue frame, and in it people on a hill below some clouds.
    free: middle, lower edge, width and height of the windows and doors in it, which get a frame too."""
    if s1 - s0 < .7 or v1 - v0 < .7:
        return
    boxes = [(t - w / 2, t + w / 2, low, low + h) for t, low, w, h in free if t + w / 2 > s0 and t - w / 2 < s1 and low + h > v0 and low < v1]
    def cover(edge, colour, d):
        a, b, c, e = s0 + edge, s1 - edge, v0 + edge, v1 - edge
        gaps = [(x0 - edge, x1 + edge, y0 - edge, y1 + edge) for x0, x1, y0, y1 in boxes]
        levels = sorted({c, e} | {min(e, max(c, y)) for g in gaps for y in g[2:]})
        for y0, y1 in zip(levels, levels[1:]):
            at = a
            for x0, x1 in sorted(g[:2] for g in gaps if g[2] < (y0 + y1) / 2 < g[3]):
                side.panel(at, min(b, x0), y0, y1, colour, d)
                at = max(at, x1)
            side.panel(at, b, y0, y1, colour, d)
    for edge, colour, d in ((0, DEEP, .03), (.14, SKY, .05), (.3, PALE, .07)):
        cover(edge, colour, d)
    a, b, c, e = s0 + .36, s1 - .36, v0 + .36, v1 - .36
    wide, high, luck = b - a, e - c, m.luck
    if wide < .25 or high < .25:
        return
    def shape(points, colour, d=.09):
        x0, x1, y0, y1 = (f(p[k] for p in points) for k in (0, 1) for f in (min, max))
        if x0 < a or x1 > b or y0 < c or y1 > e or any(x0 < q[1] + .3 and x1 > q[0] - .3 and y0 < q[3] + .3 and y1 > q[2] - .3 for q in boxes):
            return
        for q, r in zip(points[1:], points[2:]):
            side.tri((*points[0], d), (*q, d), (*r, d), colour, m.light + FINE)
    oval = lambda x, y, r, h, colour, n=7, d=.09: shape([(x + r * math.cos(2 * math.pi * k / n), y + h * math.sin(2 * math.pi * k / n)) for k in range(n)], colour, d)
    if high < 1.5 or wide < 1.1:   # too narrow for people: leaves
        n, k = max(1, round(wide / .5)), max(1, round(high / .5))
        for i, x in enumerate(between(a, b, n)):
            for j, y in enumerate(between(c, e, k)):
                oval(x, y, min(.2, wide / n * .45), min(.2, high / k * .45), (BLUE, DEEP)[(i + j) % 2], 4 if (i + j) % 2 else 6)
        return
    steps = max(3, round(wide / .7))   # the hill
    tops = [c + high * luck.uniform(.1, .24) for _ in range(steps + 1)]
    for k in range(steps):
        x0, x1 = a + wide * k / steps, a + wide * (k + 1) / steps
        shape([(x0, c), (x1, c), (x1, tops[k + 1]), (x0, tops[k])], BLUE if k % 2 else SKY)
    size = min(high * .56, 2.3)
    for x in between(a + .1, b - .1, max(1, round(wide / (size * .42)))):
        h, x = size * luck.uniform(.72, 1), x + luck.uniform(-.08, .08)
        y, r, colour = c + high * luck.uniform(.06, .14), size * .15, DEEP if luck.random() < .55 else BLUE
        shape([(x - r, y), (x + r, y), (x + r * .85, y + h * .5), (x + r * .55, y + h * .8), (x - r * .55, y + h * .8), (x - r * .85, y + h * .5)], colour, .1)
        oval(x, y + h * .9, h * .085, h * .1, colour, 6, .1)
        arm = luck.choice((-1, 1))
        shape([(x + arm * r * .5, y + h * .74), (x + arm * r * 2, y + h * luck.uniform(.5, 1)), (x + arm * r * .7, y + h * .6)][::arm], colour, .1)
    for x in between(a, b, max(2, round(wide / .85))):
        for y, tint in ((.8, SKY), (.9, BLUE)):
            oval(x + luck.uniform(-.2, .2), c + high * (y + luck.uniform(-.04, .03)), luck.uniform(.22, .4), high * .04 + .03, tint)


def belfry(m, line, v0, v1, wide, colour=None, rim=None, foot=1.2, ledge=.5):
    """The storey of a tower where the bells hang: an open arch on each side."""
    for s in m.sides(line):
        h = s.long / 2
        s.wall(v0, v1, colour or m.stone, [Hole(h, v0 + foot, wide, v1 - v0 - foot - .8, 'arch', .3, rim or m.stone, .8, DARK, None, code=UNLIT)])
        s.pilasters([.35, s.long - .35], v0, v1, .65, .2, foot=0)
        u, _, w = s.at(h, 0, -.5)
        m.lathe(u, w, [(v0 + foot + .5, .5), (v0 + foot + .8, .4), (v0 + foot + 1.5, .3), (v0 + foot + 1.7, .1)], 6, '#8d7a45', code=UNLIT)
    m.cornice(line, v1 + .7, .7, ledge)
    m.cap(line, v1 + .7, m.stone)


def body(m, outline, eaves, colour=WHITE, every=5., v=6., wide=1.4, high=2.6, skip=(), rim=.3, stone=2.):
    """The walls behind a front: one row of windows, a foot and corners of granite, and a ledge."""
    for k, s in enumerate(m.sides(outline)):
        if k in skip:
            continue
        s.wall(m.low, eaves, colour, row(s, max(1, round(s.long / every)), v, wide, high, rim=rim) if s.long > 3 and high else [])
        s.block(0, s.long, m.low, stone, .12, None, 0, False)
        if s.long > 4:
            s.pilasters([.4, s.long - .4], stone, eaves, .7, .15, foot=0)
    m.cornice(outline, eaves + .6, .7, .45)


# ---------------------------------------------------------------------------------------------------------------------

def carmo():
    """The church on the right: a rich granite front with a curved gable and saints on top, and one long side of painted tiles."""
    m = Model('carmo', (1678.75, 1703.15), (1685.9, 1702.7), GRANITE)
    g, dim, up = m.stone, '#a99d87', .8
    m.gates = [(0, 1.5), (-5, 1.5), (5, 1.5)]
    line = [(-7.1, 0), (7.2, 0), (7.7, -7.2), (9.7, -32.4), (-2.4, -33.9), (-3.8, -22.3), (-5.4, -20.2), (-6.3, -9.8)]
    m.solid(line, 14)
    f = Side(m, (-7.1, 0), (7.2, 0))
    c = f.long / 2
    f.wall(m.low, 8.2, g, [Hole(c, up, 2.3, 4.4, 'arch', .5, dim, .8, WOOD, None, sill=False)] + [Hole(c + k * 4.7, 2.6, 1.3, 3.3, 'arch', .35, dim, .7, '#d8cdb8', None) for k in (-1, 1)])
    f.block(0, f.long, m.low, up, .25)
    f.block(0, f.long, 8.2, 9.1, .6)
    f.wall(9.1, 15.4, g, [Hole(c, 10.3, 1.9, 3.7, 'arch', .45, dim)] + [Hole(c + k * 4.7, 10.3, 1.4, 3, 'flat', .4, dim) for k in (-1, 1)])
    for v0, v1 in ((up, 8.2), (9.1, 15.4)):
        f.pilasters([.75, c - 2.55, c + 2.55, f.long - .75], v0, v1, 1, .35)
    f.block(0, f.long, 15.4, 16.4, .7)
    f.quad((0, 16.4, 0), (f.long, 16.4, 0), (f.long, 16.4, -1), (0, 16.4, -1), g)
    for t, v in ((c, 6.2), (c - 4.7, 6.7), (c + 4.7, 6.7), (c - 4.7, 13.9), (c + 4.7, 13.9)):
        crown(m, f, t, v, 3 if t == c else 2.3, dim, .45)
    curved_gable(f, c, [(6.4, 0), (6.4, .5), (5.2, 1.1), (4.5, 2.4), (3.7, 4), (2.5, 4.6), (1.6, 5.6), (0, 6.2)], 16.4, g, dim)
    for r, d, colour in ((1.25, .06, dim), (.85, .1, g), (.45, .14, dim)):
        disc(f, c, 19.6, r, d, colour)
    m.box(-.45, .55, 22.4, 23.1, -.6, .1)
    m.cross(.05, -.25, 23, 2.5, thick=.16)
    for k in (-1, 1):
        m.statue(k * 4.7 + .05, -.3, 2.65, 2.4, '#d3c8b2')      # in the niches beside the door
        m.statue(k * 6.4 + .05, -.2, 16.4, 3, dim)              # saints on the corners
        m.urn(k * 4.1 + .05, -.2, 20.3, 1.7)
        m.urn(k * 2 + .05, -.2, 21.4, 1.3)
    for a, b in (((7.2, 0), (7.2, -1)), ((-7.1, -1), (-7.1, 0))):
        Side(m, a, b).panel(0, 1, m.low, 16.4, g)
    # the long side with painted tiles, in three parts between granite pilasters
    high = 12.6
    for s, parts, n in ((Side(m, (7.2, 0), (7.7, -7.2)), [(.9, 6.6)], 1), (Side(m, (7.7, -7.2), (9.7, -32.4)), [(.6, 12.2), (13, 24.6)], 3)):
        holes, free, shown = [], [], []
        for a, b in parts:
            shown += [a + (b - a) * j / n for j in range(1, n)]   # pictures between the windows
            for t in between(a, b, n):
                holes += [Hole(t, 9.3, 1.3, 1.7, 'arch', .28, bars=(1, 1)), Hole(t, 4.6, 1.2, 3, 'flat', .28), Hole(t, 2.2, 1.1, .8, 'flat', .22, bars=(2, 0))]
                free += [(t, 9, 1.9, 2.4), (t, 4.3, 1.8, 3.6), (t, 1.9, 1.7, 1.4)]
        s.wall(m.low, high, PALE, holes)
        for a, b in parts:
            s.panel(a, b, 1.6, 1.85, DEEP, .03)
            s.panel(a, b, high - .5, high - .25, DEEP, .03)
            tiles(m, s, a + .1, b - .1, 1.9, high - .5, free + [(t, 3.3, 1.9, 5.4) for t in shown], .7)
            for t in shown:
                picture(m, s, t - .95, t + .95, 3.3, 8.7)
        s.block(0, s.long, m.low, 1.5, .2)
        s.pilasters([p for a, b in parts for p in (a - .45, b + .35)], 1.5, high, .8, .25)
        s.block(0, s.long, high, high + .7, .5)
        s.balustrade(.2, s.long - .1, high + .7, 1, -.1, 3.2)
        s.panel(.2, s.long - .1, high + .7, high + 1.6, dim, -.2)
        for a, b in parts:
            for p in (a - .4, b + .3):
                u, _, w = s.at(p, 0, -.1)
                m.urn(u, w, high + 1.7, 1.5)
    for s in m.sides(line)[3:]:
        s.wall(m.low, high, WHITE, row(s, 2, 6, 1.2, 2.2, rim=.25) if s.long > 9 else [])
        s.block(0, s.long, high, high + .7, .3)
    m.cap(grown(line, -.05), high + .7, g)
    m.roof([(-6, -1.2), (6, -1.2), (8.3, -31.9), (-2, -33.2), (-4.6, -20)], high + .7, [(.5, -1.2), (3.4, -28)], 3.6, TILE_ROOF)
    for i in range(4):
        m.box(-3.2 + .3 * i, 3.2 - .3 * i, m.low, up * (i + 1) / 4, 0, 1.8 - .4 * i, dim)
    return m


def carmelitas():
    """The older church on the left: three arches, a plain gable and one tower with a bulging dome. Beside it stands the
    narrow house that once kept the monks of one church away from the nuns of the other."""
    m = Model('carmelitas', (1661.0, 1704.9), (1670.2, 1703.8), '#c6bba6')
    g, dim = m.stone, '#aea28c'
    m.gates = [(3, 1.5), (-5, 1.5)]
    tower, nave = rectangle(-8, -1.5, -6.6, 0), [(-1.5, 0), (7.9, 0), (9.1, -9.9), (9.2, -36.6), (-1.2, -36.6), (-1.2, -6.6)]
    m.solid(tower, 16)
    m.solid(nave, 13)
    m.solid([(7.9, 0), (10.7, 0), (12.1, -9.8), (9.1, -9.9)], 9)
    f = Side(m, (-1.5, 0), (7.9, 0))
    c, t = f.long / 2, 3
    f.wall(m.low, 6.4, g, [Hole(c + k * t, .3, 1.9, 4.6 - .5 * abs(k), 'arch', .35, dim, 1.4, WOOD if k == 0 else DARK, None, sill=False, code=UNLIT) for k in (-1, 0, 1)])
    f.block(0, f.long, 6.4, 7, .4)
    f.wall(7, 13, g, [Hole(c, 8, 1.6, 3.2, 'arch', .35, dim)] + [Hole(c + k * t, 8.2, 1.3, 2.5, 'flat', .35, dim) for k in (-1, 1)])
    f.pilasters([.4, c - 1.5, c + 1.5, f.long - .4], .2, 6.4, .6, .22)
    f.pilasters([.4, c - 1.5, c + 1.5, f.long - .4], 7, 13, .6, .22)
    for k in (-1, 0, 1):
        crown(m, f, c + k * t, 11.7, 2.2, dim, .35)
    f.block(0, f.long, 13, 13.7, .5)
    curved_gable(f, c, [(4.7, 0), (4.7, .3), (3.4, 1), (2.7, 2.4), (1.4, 3.3), (0, 4)], 13.7, g, dim)
    disc(f, c, 15.4, .8, .06, dim)
    disc(f, c, 15.4, .5, .1, PANE, code=m.window())
    m.cross(3.2, -.3, 17.6, 1.9)
    for u in (-1.1, 7.5):
        m.urn(u, -.3, 13.7, 2)
    for k, s in enumerate(m.sides(nave)):
        if k:
            s.wall(m.low, 12.4, WHITE, row(s, round(s.long / 5.5), 7.5, 1.2, 2.2, rim=.25) if s.long > 15 else [])
    m.cornice(nave[1:-1], 13, .6, .3)
    m.roof(nave, 13, [(3.2, -.6), (4, -33)], 3.3, TILE_ROOF)
    # the tower
    for k, s in enumerate(m.sides(tower)):
        h = s.long / 2
        s.wall(m.low, 6.4, g, [Hole(h, 2.2, 1.2, 2.4, 'flat', .3, dim)] if k in (0, 3) else [])
        s.block(0, s.long, 6.4, 7, .4)
        s.wall(7, 13.4, g, [Hole(h, 8.4, 1.3, 2.6, 'flat', .35, dim)] if k in (0, 3) else [])
        s.pilasters([.45, s.long - .45], .2, 13.4, .8, .25)
    m.cornice(tower, 14.3, .9, .5)
    m.cap(tower, 14.3, g)
    top = rectangle(-7.5, -2, -6.1, -.5)
    belfry(m, top, 14.3, 19.6, 1.6, rim=dim)
    u, w = -4.75, -3.3
    m.lathe(u, w, [(20.3, 2.7), (20.8, 2.75), (21.2, 3), (22.3, 2.7), (23.3, 1.7), (23.8, 1.1), (24.6, 1), (24.8, 1.25), (25.4, .7), (25.8, .2), (26.4, .3), (26.8, .05)], 8, '#8fa9c4')
    m.cross(u, w, 26.6, 1.5, IRON, .05)
    for q in top:
        m.urn(*q, 20.3, 1.9)
    # the narrow house
    h = Side(m, (7.9, 0), (10.7, 0))
    h.wall(m.low, 8.6, '#ece4d4', [Hole(1.4, .15, 1, 2.3, 'flat', .22, g, .25, '#3f7a55', None, sill=False), Hole(1.4, 3.7, 1, 1.6, 'flat', .2, g), Hole(1.4, 6.3, 1, 1.5, 'flat', .2, g)])
    h.block(0, h.long, 8.6, 8.9, .25)
    m.face([(7.9, 8.9, 0), (10.7, 8.9, 0), (12.1, 10.4, -9.8), (9.1, 10.4, -9.9)], TILE_ROOF, UNLIT)
    return m


# ---------------------------------------------------------------------------------------------------------------------

def lions():
    """The fountain in front of the university: four winged lions of green bronze carry two bowls, in an eight-sided basin."""
    m = Model('lions fountain', (1732.6, 1726.3), (1742.5, 1727.6), '#d3cab8')
    b, dark, m.low = '#4c8370', '#3c6b5c', -2
    m.gates = [(0, 5), (5, 0), (-5, 0), (0, -5)]
    basin = regular(0, 0, 4.5, 8)
    m.solid(basin, 1.3)
    m.prism(grown(basin, 0), m.low, .22, '#bcb29e')
    m.moulding(grown(basin, -.3), [(.22, 0), (.5, .1), (.62, 0), (1.15, 0), (1.3, .16), (1.42, .16)])
    m.moulding(grown(basin, -.3), [(1.42, .16), (1.42, -.35), (1, -.35)], top=False)
    m.cap(grown(basin, -.6), 1.1, '#8fc3cf')
    m.lathe(0, 0, [(1, 1.5), (1.45, 1.5), (1.5, 1.2), (1.9, .8), (3.1, .6), (3.4, .8), (3.7, .7)], 8, b)
    m.lathe(0, 0, [(3.55, .7), (3.8, 1.7), (4.05, 2.15), (4.25, 2.2), (4.25, 2), (4, 1.5)], 16, b)
    m.lathe(0, 0, [(3.9, .5), (4.4, .3), (5, .28), (5.3, .5), (5.6, 1), (5.8, 1.1), (5.8, .95), (5.7, .5), (6.1, .2), (6.4, .22), (6.7, .34), (7, .26), (7.4, .02)], 10, b)
    for a in (0, 1, 2, 3):
        c, s = round(math.cos(math.pi / 2 * a)), round(math.sin(math.pi / 2 * a))
        at = lambda x, v, d, r: (x * c + d * s, v, -x * s + d * c, r)   # x across, d outwards
        limb(m, [at(0, 1.5, 1, .42), at(0, 1.9, 1.15, .5), at(0, 2.6, 1.45, .42), at(0, 3, 1.6, .3)], b)           # back and chest
        limb(m, [at(0, 2.85, 1.45, .3), at(0, 3.05, 1.6, .46), at(0, 3.05, 1.9, .36), at(0, 2.98, 2.15, .2)], b, 7)  # mane and head
        for k in (-1, 1):
            limb(m, [at(.26 * k, 2.4, 1.65, .15), at(.28 * k, 1.45, 1.95, .13), at(.28 * k, 1.45, 2.2, .13)], b, 5)
            limb(m, [at(.42 * k, 1.75, 1, .3), at(.46 * k, 1.5, 1.6, .16)], b, 5)
            p = [at(k * x, v, d, 0)[:3] for x, v, d in ((.4, 2.3, 1.35), (.75, 3.1, 1.15), (.85, 3.65, .75), (.7, 3, .5), (.45, 2, .8))]
            m.face(p, dark)                                                                                         # wing
        x, _, w, _ = at(0, 0, 2.2, 0)
        far = at(0, 0, 2.95, 0)
        m.quad((x - .04 * c, 2.95, w + .04 * s), (x + .04 * c, 2.95, w - .04 * s), (far[0] + .06 * c, 1.1, far[2] - .06 * s), (far[0] - .06 * c, 1.1, far[2] + .06 * s), '#dcf0f4', UNLIT + FINE)
    for k in range(8):   # water that runs over the edge of the upper bowl
        a = math.pi * k / 4 + .2
        x, w, e = math.sin(a), math.cos(a), .05
        m.quad((x * 1.1 - e * w, 5.75, w * 1.1 + e * x), (x * 1.1 + e * w, 5.75, w * 1.1 - e * x), (x * 1.4 + e * w, 4.2, w * 1.4 - e * x), (x * 1.4 - e * w, 4.2, w * 1.4 + e * x), '#dcf0f4', UNLIT + FINE)
    return m


def rider(m, u, w, v, k, colour=BRONZE):
    """A man on a horse that walks towards the viewer. k: metres for each metre of the real thing."""
    p = lambda x, y, z, r: (u + x * k, v + y * k, w + z * k, r * k)
    limb(m, [p(0, 1.15, -.95, .2), p(0, 1.25, -.75, .4), p(0, 1.2, 0, .38), p(0, 1.3, .6, .4), p(0, 1.4, .85, .25)], colour, 8)
    limb(m, [p(0, 1.3, .6, .34), p(0, 1.75, .9, .22), p(0, 2.05, 1, .17)], colour)
    limb(m, [p(0, 2.1, .92, .13), p(0, 1.95, 1.2, .14), p(0, 1.72, 1.4, .08)], colour)
    for x, z, knee, foot in ((.2, .6, (.72, .95), (.45, .75)), (-.2, .6, (.65, .68), (0, .62)), (.2, -.75, (.62, -.95), (0, -.9)), (-.2, -.75, (.62, -.7), (0, -.55))):
        limb(m, [p(x, 1.15, z, .19), p(x, knee[0], knee[1], .1), p(x, foot[0], foot[1], .08)], colour, 5)
    limb(m, [p(0, 1.4, -1.05, .08), p(0, 1.25, -1.35, .13), p(0, .5, -1.35, .06)], colour, 5)
    limb(m, [p(0, 1.45, -.05, .26), p(0, 1.9, -.05, .2), p(0, 2.2, -.02, .27), p(0, 2.35, 0, .1)], colour)
    limb(m, [p(0, 2.33, 0, .08), p(0, 2.45, .02, .13), p(0, 2.65, .02, .11)], colour)
    limb(m, [p(-.34, 2.62, .02, .04), p(0, 2.78, .02, .15), p(.34, 2.62, .02, .04)], colour, 5)
    for x in (-1, 1):
        limb(m, [p(.2 * x, 1.45, .05, .16), p(.42 * x, 1.2, .3, .12), p(.42 * x, .72, .15, .08), p(.42 * x, .7, .35, .06)], colour, 5)
    limb(m, [p(-.24, 2.18, 0, .1), p(-.5, 1.85, .15, .08), p(-.55, 1.95, .5, .06)], colour, 5)
    limb(m, [p(.24, 2.18, 0, .1), p(.36, 1.8, .1, .08), p(.12, 1.7, .4, .06)], colour, 5)


def pedro():
    """Dom Pedro IV on his horse, on a high white pedestal in the middle of Praça da Liberdade."""
    m = Model('pedro statue', (2085.7, 1799.7), (2095.56, 1801.35), '#e4ddcd')
    g, dim, m.low = m.stone, '#cbc2ae', -2
    m.gates = [(0, 4), (0, -4), (3, 0), (-3, 0)]
    foot = mirrored([(1.2, 3.7), (2.5, 3), (2.5, -3), (1.2, -3.7)])
    m.solid(foot, 5)
    m.prism(foot, m.low, .35, dim)
    m.prism(grown(foot, -.35), .35, .75, g)
    die = mirrored([(.75, 2.35), (1.35, 1.75), (1.35, -1.75), (.75, -2.35)])
    m.moulding(die, [(.75, .45), (1.3, .45), (1.5, .15), (1.9, 0), (4.6, 0), (4.75, .15), (4.95, .4), (5.2, .4)])
    m.cap(grown(die, .4), 5.2, g)
    m.prism(grown(die, -.15), 5.2, 5.6, dim)
    for k, s in enumerate(m.sides(die)):
        if s.long > 1.4:   # pictures in bronze
            s.block(.25, s.long - .25, 2.3, 4.2, .06, dim)
            s.panel(.4, s.long - .4, 2.45, 4.05, BRONZE, .1)
            for t in between(.4, s.long - .4, max(2, round(s.long / .8))):
                disc(s, t, 3.6, .16, .14, '#5d7064', 6)
                s.panel(t - .14, t + .14, 2.6, 3.45, '#5d7064', .14)
    rider(m, 0, 0, 5.6, 1.6)
    return m


# ---------------------------------------------------------------------------------------------------------------------

def congregados():
    """The church beside the station of São Bento: granite below, painted tiles between tall windows above."""
    m = Model('congregados', (2141.35, 1832.6), (2150.1, 1834.6), GRANITE)
    g, dim, gold = m.stone, '#a99d87', '#d9b66a'
    m.gates = [(0, 1.5), (-7, 1.5), (7, 1.5)]
    line = [(-9, 0), (9, 0), (9.3, -29.2), (-8.6, -29.3)]
    m.solid(line, 18)
    m.solid(rectangle(-6.6, 5.1, -41.3, -29.3), 14)
    f = Side(m, (-9, 0), (9, 0))
    c, e = f.long / 2, 5.5
    f.wall(m.low, 7.6, g, [Hole(c, .5, 2.4, 4.5, 'arch', .5, dim, .8, '#3d5a48', None, sill=False)] + [Hole(c + k * e, 1.4, 1.6, 2.8, 'flat', .35, dim) for k in (-1, 1)])
    for k in (-1, 1):
        crown(m, f, c + k * e, 4.9, 2.6, dim, .4)
        m.urn(k * 1.9, .35, 6.1, 1.2)
    f.pediment(c - 2.4, c + 2.4, 5.9, .9, .6, dim)
    f.block(0, f.long, 7.6, 8.5, .55)
    top = 18.6
    f.wall(8.5, top, SKY, [Hole(c + k * e, 10.6, 1.8, 4.8, 'flat', .5, gold, bars=(2, 5)) for k in (-1, 0, 1)])
    windows = [(c + k * e, 9.6, 3, 7.1) for k in (-1, 0, 1)]
    for a, b in ((1.25, c - 3.3), (c - 2.2, c + 2.2), (c + 3.3, f.long - 1.25)):
        picture(m, f, a, b, 8.7, top - .15, windows)
    for k in (-1, 0, 1):
        f.block(c + k * e - 1.4, c + k * e + 1.4, 9.7, 10.1, .3, gold)
        crown(m, f, c + k * e, 15.9, 3, gold, .45)
    for t in (.7, f.long - .7, c - 2.75, c + 2.75):   # tiles on the pilasters too
        f.block(t - .5, t + .5, 8.5, top, .3, g, under=False)
        f.panel(t - .3, t + .3, 9, top - .4, BLUE, .33)
    f.block(0, f.long, top, top + 1, .75)
    f.pediment(.2, f.long - .2, top + 1, 5, .5, field=SKY, thick=.5)
    for r, d, colour in ((1.3, .05, g), (.95, .1, DARK)):
        disc(f, c, top + 2.6, r, d, colour)
    m.statue(0, .25, top + 1.6, 1.9, '#efe7d6')
    for k in (-1, 1):
        picture(m, f, c + k * 3.6 - 1.7, c + k * 3.6 + 1.7, top + 1.2, top + 2.5)
        for u in (8.6, 7.2):
            m.lathe(k * u, -.4, [(top + 1, .4), (top + 1.9, .4), (top + 2.1, .55), (top + 2.3, .3), (top + 2.9, .4), (top + 4.4, .04)], 4)
    f.quad((0, top + 1, 0), (f.long, top + 1, 0), (f.long, top + 1, -1.5), (0, top + 1, -1.5), g)
    m.box(-.5, .5, top + 6, top + 6.7, -.7, .2)
    m.cross(0, -.25, top + 6.6, 2.4, thick=.15)
    eaves = 16.4
    for s in m.sides(line)[1:]:
        s.wall(m.low, eaves, '#d9d0be', [Hole(t, v, 1.3, h, rim=.25) for t in between(2, s.long - 1, max(1, round(s.long / 5))) for v, h in ((6, 2.2), (11.4, 2.8))])
    for a, b in (((9, 0), (9, -1.6)), ((-9, -1.6), (-9, 0))):
        Side(m, a, b).panel(0, 1.6, eaves - 1, top + 1, g)
    m.quad((-9, eaves, -1.6), (9, eaves, -1.6), (9, top + 1, -1.6), (-9, top + 1, -1.6), g)
    m.cornice(line, eaves + .6, .6, .4)
    m.roof([(-9.3, -1.6), (9.3, -1.6), (9.6, -29.5), (-8.9, -29.6)], eaves + .6, [(0, -1.6), (.3, -26)], 4.2, TILE_ROOF)
    back = rectangle(-6.6, 5.1, -41.3, -29.3)
    body(m, back, 13, '#d9d0be', 5, 7, 1.2, 2.2)
    m.roof(back, 13.6, [(-.7, -34), (-.7, -37)], 2.4, TILE_ROOF, .4)
    m.lathe(-.7, -35.4, [(14, 2.9), (18.4, 2.9), (18.6, 3.2), (18.9, 3.2), (19.8, 2.6), (21, 1.3), (21.4, .5), (22, .5), (22.3, .1)], 8, ZINC, code=UNLIT)
    return m


def trindade():
    """The large church behind City Hall: a heavy granite front with a pediment, and one tower with a pointed spire above it."""
    m = Model('trindade', (2157.4, 1319.05), (2164.9, 1324.0), '#b4a994')
    g, dim = m.stone, '#9c917c'
    m.gates = [(0, 2), (-8, 2), (8, 2)]
    nave, cross, choir = rectangle(-9, 8.9, -36.6, 0), rectangle(-15.1, 14.9, -53.5, -36.6), rectangle(-9.1, 8.8, -78.8, -53.5)
    for o, h in ((nave, 20), (cross, 17), (choir, 15)):
        m.solid(o, h)
    f = Side(m, (-9, 0), (8.9, 0))
    c, e, up = f.long / 2, 5.4, .9
    f.wall(m.low, 9.2, g, [Hole(c + k * e, up, 2.5 if k == 0 else 2, 5.4 if k == 0 else 4.4, 'arch', .45, dim, .9, WOOD, None, sill=False) for k in (-1, 0, 1)])
    for v in (2.2, 3.5, 4.8, 6.1, 7.4):   # rough courses
        for t in (1.75, f.long - 1.75):
            f.block(t - .7, t + .7, v, v + 1.1, .1, dim)
    f.block(0, f.long, m.low, up, .3)
    f.block(0, f.long, 9.2, 10.2, .7)
    f.wall(10.2, 18.6, g, [Hole(c + k * e, 12, 1.9, 4.2, 'arch' if k == 0 else 'flat', .45, dim, bars=(2, 4)) for k in (-1, 0, 1)])
    for v0, v1, d in ((up, 9.2, .4), (10.2, 18.6, .4)):
        f.pilasters([.6, 2.9, c - 2.2, c + 2.2, f.long - 2.9, f.long - .6], v0, v1, .95, d)
    for k in (-1, 0, 1):
        crown(m, f, c + k * e, 17, 3, dim, .4)
        f.balustrade(c + k * e - 1.4, c + k * e + 1.4, 10.3, 1.1, .45, 9, gap=.45)
    f.block(0, f.long, 18.6, 20, .9)
    f.pediment(c - 6.4, c + 6.4, 20, 2.8, .7, thick=.5)
    f.wall(20, 21.6, g, d=-.8)
    m.quad((-9, 20, 0), (8.9, 20, 0), (8.9, 20, -1), (-9, 20, -1), g)
    for k in (-1, 1):
        for u in (8.3, 6.4):
            m.urn(k * u, -.4, 20, 2.3)
    # the tower stands on the front
    t0 = rectangle(-3.9, 3.8, -8.6, -.9)
    m.prism(t0, 19, 24.6)
    fs = m.sides(t0)[0]
    m.clock(fs, fs.long / 2, 23.2, 1, .15, dim)
    m.cornice(t0, 25.4, .8, .5)
    m.cap(t0, 25.4, g)
    bells = rectangle(-3.2, 3.1, -7.9, -1.6)
    belfry(m, bells, 25.4, 32, 1.8, rim=dim, foot=1.4)
    for s in m.sides(bells):
        s.columns([.35, s.long - .35], 25.8, 31.8, .3, .5)
    for q in grown(bells, .1):
        m.urn(*q, 32.7, 2.2)
    m.lathe(-.05, -4.75, [(32.7, 2.7), (34.8, 2.6), (35, 3), (35.5, 3), (36, 2.2), (44.6, .35), (44.8, .6), (45.3, .5), (45.7, .06)], 8)
    m.cross(-.05, -4.75, 45.5, 2, IRON, .07)
    # nave, crossing with a flat dome, choir
    for a, b in (((8.9, 0), (8.9, -36.6)), ((-9, -36.6), (-9, 0))):
        s = Side(m, a, b)
        s.wall(m.low, 17, '#ddd4c2', [Hole(t, v, 1.6, h, 'flat', .3) for t in between(1.5, s.long - 1, 6) for v, h in ((3.4, 2.4), (10.6, 3.8))])
        s.block(0, s.long, 8.6, 9.2, .3)
        s.pilasters([.7] + [s.long * k / 6 for k in range(1, 6)], 0, 17, .9, .25)
        s.panel(0, .9, 17, 20, g) if a[1] == 0 else s.panel(s.long - .9, s.long, 17, 20, g)
    m.cornice(nave, 17.9, .9, .5)
    m.roof(rectangle(-9.3, 9.2, -36.6, -1), 17.9, [(0, -1), (0, -36.6)], 4.2, TILE_ROOF)
    m.quad((-9.3, 17.9, -1), (9.2, 17.9, -1), (9.2, 21.6, -1), (-9.3, 21.6, -1), g)
    body(m, cross, 16.4, '#ddd4c2', 5.5, 9, 1.6, 3.6)
    m.roof(cross, 17, [(-9, -45), (9, -45)], 4, TILE_ROOF, .4)
    body(m, choir, 14.4, '#ddd4c2', 5, 7.5, 1.4, 3)
    m.roof(choir, 15, [(0, -53.5), (0, -72)], 3.6, TILE_ROOF, .4)
    drum = regular(0, -45, 7.4, 12)
    for s in m.sides(drum):
        s.wall(17, 24, '#ddd4c2', [Hole(s.long / 2, 19.8, 1.3, 2.7, 'arch', .25)])
        s.pilasters([.05], 18, 24, .5, .2, foot=0)
    m.cornice(drum, 24.8, .8, .5)
    m.dome(0, -45, 7.5, 24.8, 5, 12, SLATE)
    m.lathe(0, -45, [(29.5, 1.3), (31.6, 1.2), (31.8, 1.5), (32.8, .5), (33.4, .1)], 8, '#ddd4c2')
    for i in range(5):
        m.box(-8 + .3 * i, 8 - .3 * i, m.low, up * (i + 1) / 5, 0, 2.3 - .42 * i, dim)
    return m


def lapa():
    """A wide church on its own square: two storeys of columns and a pediment between two tall towers."""
    m = Model('lapa', (2009.15, 619.35), (2019.2, 632.7), '#c3b8a3')
    g, dim, up = m.stone, '#aa9f8a', 1.2
    m.gates = [(0, 3), (-12, 3), (12, 3)]
    middle, nave = rectangle(-7.7, 7.7, -10, -1.4), rectangle(-10, 14.3, -39, -9)
    left, right = rectangle(-16.6, -7.7, -9.1, 0), rectangle(7.7, 16.8, -9, 0)
    choir, wing = rectangle(-9, 15.2, -62.6, -39), rectangle(14.3, 34.6, -40.8, -11)
    for o, h in ((middle, 24), (left, 30), (right, 30), (nave, 19), (choir, 17), (wing, 10)):
        m.solid(o, h)
    f = Side(m, (-7.7, -1.4), (7.7, -1.4))
    c, e = f.long / 2, 4.9
    low, mid, top = 11.4, 12.6, 22.6
    f.wall(m.low, low, g, [Hole(c + k * e, up, 2.4 if k == 0 else 1.9, 5.6 if k == 0 else 4.4, 'arch', .45, dim, .9, WOOD, None, sill=False) for k in (-1, 0, 1)])
    f.wall(mid, top, g, [Hole(c, 14.6, 2.4, 5, 'arch', .45, dim, bars=(2, 4))] + [Hole(c + k * e, 14.8, 1.7, 3.6, 'flat', .4, dim) for k in (-1, 1)])
    for v0, v1 in ((up, low), (mid, top)):
        f.columns([.5, c - 2.5, c + 2.5, f.long - .5], v0, v1, .5, .65, '#d2c8b4')
    f.block(0, f.long, low, mid, 1.3)
    f.block(0, f.long, top, top + 1.3, 1.3)
    f.pediment(-.1, f.long + .1, top + 1.3, 3.1, .9, d=.4, thick=.5)
    for k in (-1, 0, 1):
        crown(m, f, c + k * e, 20.2 if k == 0 else 19.2, 2.8, dim, .4)
    f.balustrade(c - 2, c + 2, mid, 1.1, .9, 9, gap=.45)
    m.cross(0, -.9, top + 4.6, 3, thick=.16)
    for o in (left, right):
        for k, s in enumerate(m.sides(o)):
            h, seen = s.long / 2, not (o is left and k == 1 or o is right and k == 3)
            s.wall(m.low, low, g, [Hole(h, 3.6, 1.6, 3.4, 'flat', .4, dim)] if seen and k != 2 else [])
            s.wall(mid, top, g, [Hole(h, 14.8, 1.7, 3.6, 'flat', .4, dim)] if seen and k != 2 else [])
            s.block(0, s.long, m.low, up, .3)
            for v0, v1 in ((up, low), (mid, top)):
                s.pilasters([.8, 2.3, s.long - 2.3, s.long - .8], v0, v1, .95, .35)
            if seen and k != 2:
                crown(m, s, h, 19.2, 2.8, dim, .4)
                crown(m, s, h, 7.8, 2.8, dim, .4)
        m.cornice(o, mid, 1.2, .7)
        m.cornice(o, top + 1.3, 1.3, .8)
        m.cap(o, top + 1.3, g)
        i = grown(o, -1.3)
        m.prism(i, top + 1.3, top + 4.6)
        s = m.sides(i)[0]
        m.clock(s, s.long / 2, top + 2.9, .95, .12, dim)
        m.cornice(i, top + 5.2, .6, .4)
        bells = grown(o, -1.7)
        belfry(m, bells, top + 5.2, top + 11.4, 1.7, rim=dim)
        for q in bells:
            m.urn(*q, top + 12.1, 2)
        u, w = (o[0][0] + o[1][0]) / 2, (o[0][1] + o[2][1]) / 2
        m.lathe(u, w, [(top + 12.1, 2.4), (top + 13, 2.3), (top + 14.4, 1.7), (top + 15, .9), (top + 15.3, .7), (top + 16.6, .7), (top + 16.8, 1), (top + 17.6, .3), (top + 18.2, .05)], 8)
        m.cross(u, w, top + 18, 1.6, IRON, .06)
    m.cap(rectangle(-7.7, 7.7, -10, -1.4), top + 1.2, ZINC, UNLIT)
    m.gable(-7.8, 7.8, -10, -1.3, top + 1.3, 3.1, TILE_ROOF, g, over=.1)
    body(m, nave, 18, '#e9e2d3', 6, 10, 1.8, 3.6)
    m.roof(nave, 18.6, [(2.1, -10), (2.1, -36)], 5, TILE_ROOF, .4)
    body(m, choir, 16, '#e9e2d3', 6, 8, 1.6, 3.2)
    m.roof(choir, 16.6, [(3.1, -40), (3.1, -54)], 4.6, TILE_ROOF, .4)
    for k, s in enumerate(m.sides(wing)):
        s.wall(m.low, 9, '#e9e2d3', [Hole(t, v, 1.3, 2.2, 'flat', .25) for t in between(.5, s.long - .5, round(s.long / 3.6)) for v in (1.6, 5.4)])
        s.block(0, s.long, m.low, .9, .12)
    m.cornice(wing, 9.6, .6, .4)
    m.roof(wing, 9.6, [(20, -26), (29, -26)], 3.2, TILE_ROOF, .3)
    for i in range(6):   # steps in front of the three doors
        m.box(-7.7, 7.7, m.low, up * (i + 1) / 6, -1.4, 1.4 - .45 * i, dim)
    return m


# ---------------------------------------------------------------------------------------------------------------------

def almas():
    """The chapel on the corner of Rua de Santa Catarina, covered from top to bottom in blue pictures of saints."""
    m = Model('capela das almas', (2564.1, 1422.35), (2563.0, 1426.2), GRANITE)
    g, dim = m.stone, '#a99d87'
    m.gates = [(0, 1.8)]
    line, tower = rectangle(-4, 4, -25.7, 0), rectangle(-8.7, -4, -4.7, 0)
    m.solid(line, 10)
    m.solid(tower, 12)
    eaves = 9.6
    f, long, back, north = m.sides(line)
    c = f.long / 2
    f.wall(m.low, eaves, SKY, [Hole(c, .3, 1.8, 3.3, 'flat', .4, g, .6, WOOD, None, sill=False), Hole(c, 5.6, 1.6, 2.7, 'arch', .4, g)])
    f.pediment(c - 1.7, c + 1.7, 4.2, .7, .5)
    free = [(c, .3, 2.6, 4.9), (c, 5.2, 2.4, 3.7)]
    picture(m, f, .85, c - 1.4, 1, 5)
    picture(m, f, c + 1.4, f.long - .85, 1, 5)
    picture(m, f, .85, f.long - .85, 5.15, eaves - .15, free)
    f.pediment(-.2, f.long + .2, eaves + .7, 2.6, .45, field=SKY, thick=.4)
    disc(f, c, eaves + 1.7, .75, .05, g)
    disc(f, c, eaves + 1.7, .5, .1, PANE, code=m.window())
    for k in (-1, 1):
        picture(m, f, c + k * 1.8 - .75, c + k * 1.8 + .75, eaves + .8, eaves + 1.8)
        m.lathe(k * 3.8, -.3, [(eaves + .7, .3), (eaves + 1.4, .3), (eaves + 1.5, .42), (eaves + 1.7, .25), (eaves + 2.1, .34), (eaves + 2.9, .03)], 4)
    m.cross(0, -.1, eaves + 3.6, 1.7)
    # the long side in five pictures, with windows above and a small door
    n, step = 5, (long.long - .9) / 5
    windows = [Hole(.45 + step * (k + .5), 6.3, 1.4, 1.9, 'flat', .3, g) for k in range(n) if k % 2 == 0 or k == 3]
    long.wall(m.low, eaves, SKY, windows + [Hole(.45 + step * 3.5, .7, 1.2, 2.4, 'flat', .3, g, .4, WOOD, None, sill=False)])
    free = [(h.s, 6, 2, 2.5) for h in windows] + [(.45 + step * 3.5, .4, 1.9, 3.2)]
    for k in range(n):
        a, b = .45 + step * k + .4, .45 + step * (k + 1) - .4
        picture(m, long, a, b, 1.4, 5.7, free)
        picture(m, long, a, b, 5.85, eaves - .1, free)
    long.pilasters([.45 + step * k for k in range(n + 1)], 1.2, eaves, .6, .18)
    north.wall(m.low, eaves, WHITE)
    back.wall(m.low, eaves, WHITE, [Hole(back.long / 2, 6, 1.2, 1.8)])
    for s in (f, long):
        s.block(0, s.long, m.low, 1, .15)
        s.block(0, s.long, eaves, eaves + .7, .45)
    f.pilasters([.4, f.long - .4], 1, eaves, .7, .25)
    m.cap(line, eaves + .65, g)
    m.gable(-4, 4, -25.7, -.1, eaves + .7, 2.5, TILE_ROOF, WHITE, over=.35)
    m.box(-1.6, 1.6, m.low, .28, 0, .9, dim)
    # the tower
    for k, s in enumerate(m.sides(tower)):
        h = s.long / 2
        s.wall(m.low, 10.4, SKY if k in (0, 3) else WHITE, [Hole(h, 6.6, .9, 1.5, 'flat', .25, g)] if k in (0, 3) else [])
        if k in (0, 3):
            picture(m, s, .7, s.long - .7, 1.3, 6)
            picture(m, s, .7, s.long - .7, 6.1, 10.2, [(h, 6.35, 1.4, 2)])
            s.pilasters([.35, s.long - .35], .8, 10.4, .6, .18)
        s.block(0, s.long, m.low, .9, .15)
    m.cornice(tower, 11.1, .7, .45)
    m.cap(tower, 11.1, g)
    top = grown(tower, -.25)
    belfry(m, top, 11.1, 14.9, 1.3, SKY, g, .7, .4)
    for q in top:
        m.urn(*q, 15.6, 1.4)
    u, w = -6.35, -2.35
    m.lathe(u, w, [(15.6, 1.9), (16.2, 1.7), (16.9, 1), (17.2, .5), (18, .45), (18.2, .6), (18.8, .05)], 8)
    m.cross(u, w, 18.6, 1.2, IRON, .05)
    return m


def coliseu():
    """The concert hall of the 1930s: smooth cream walls with bands of windows, upright ribs, and a tower like a fin."""
    m = Model('coliseu', (2569.8, 1758.35), (2586.9, 1762.6), '#ecdcb4', '#5a5f66')
    g, dim, m.low = m.stone, '#d6c49a', -4
    m.gates = [(0, 1), (-15, 1), (15, 1)]
    line = [(-17.6, 0), (17.6, 0), (34.9, -23.1), (45.3, -36.9), (57.2, -52.9), (48.4, -58.4), (50, -76.6), (15.7, -82.4), (15, -71.4), (7.6, -71.9), (-7.7, -64.1), (-11.9, -50.8), (.1, -33.7), (-3.7, -17), (-9.4, -11), (-17.7, -11.2)]
    m.solid(line, 13)
    for s in m.sides(line)[1:]:
        s.wall(m.low, 13.4, '#e6dcc4', [Hole(t, 9, 2.4, 1.2, 'flat', .12, bars=(2, 0)) for t in between(1, s.long - 1, max(1, round(s.long / 6)))] if s.long > 8 else [])
    m.cap(line, 13.4, '#b9b3a4', UNLIT)
    m.moulding(line, [(13.4, 0), (13.4, .25), (14, .25), (14, -.3), (13.4, -.3)], dim, False)
    drum = regular(21, -48, 21, 20)   # the round hall
    for s in m.sides(drum):
        s.wall(13.4, 18.5, '#e6dcc4', [Hole(s.long / 2, 15.4, 3.6, 1.5, 'flat', .12, bars=(3, 0))])
    m.cornice(drum, 19, .6, .5)
    m.lathe(21, -48, [(19, 21.4), (21.6, 14), (23.2, 7), (23.4, 3.4), (25, 3.4), (25.2, 3.8), (26.2, .1)], 20, ZINC, code=UNLIT)
    # the front: ground floor in the shade of a long canopy
    f = Side(m, (-17.6, 0), (17.6, 0))
    f.wall(m.low, 4.6, '#6d6250', [Hole(t, .1, 2.6, 3.2, 'flat', .12, '#a8916a', .4, None, (1, 0), sill=False) for t in between(1, f.long - 1, 9)])
    f.block(2, f.long - .6, 4.6, 5.2, 2, dim)
    f.block(0, f.long, 4.6, 5.2, .3, dim)
    a, b, d, e = 13.2, 18, 21, 28.4   # where the parts of the front meet
    heights = ((0, a, 23.5), (a, b, 23.5), (d, e, 27), (e, f.long, 19.5))
    deep = 10.8
    for s0, s1, top in heights:
        f.panel(s0, s1, 13, top, g, -deep)
        for s in (s0, s1):
            f.quad((s, 5, 0), (s, 5, -deep), (s, top, -deep), (s, top, 0), g)
        f.quad((s0, top, 0), (s1, top, 0), (s1, top, -deep), (s0, top, -deep), '#b9b3a4', UNLIT)
    f.wall(5.2, 23.5, g, [Hole(5.2, v, 8, 1.4, 'flat', .12, dim, bars=(5, 0)) for v in (7, 10.4, 13.8, 17.2, 20.6)], 0, a)
    for v in (7, 10.4, 13.8, 17.2, 20.6):   # round windows near the edge, and thin ledges
        f.block(.4, a - 2.6, v - .5, v - .2, .7, dim)
        disc(f, a - 1.4, v + .7, .85, .06, dim)
        disc(f, a - 1.4, v + .7, .62, .1, PANE, code=m.window())
    f.panel(a, b, 5.2, 23.5, g)
    f.glazing(a + .5, b - .2, 6, 22.6, 4, 9, gap=.1)
    # the tower: a tall fin with a dark slot and a golden cylinder
    top = 35
    for s0, s1, v1, out in ((b, b + 1.3, top, .9), (b + 1.3, b + 2, top - 2, .25), (b + 2, d, top - 5, .9)):
        c = DARK if out < .5 else g
        f.panel(s0, s1, 5.2, v1, c, out, UNLIT if out < .5 else None)
        for s in (s0, s1):
            f.quad((s, 5.2, -3.4), (s, 5.2, out), (s, v1, out), (s, v1, -3.4), g)
        f.panel(s0, s1, 13, v1, g, -3.4)
        f.quad((s0, v1, out), (s1, v1, out), (s1, v1, -3.4), (s0, v1, -3.4), g)
    u, _, w = f.at(b + 2.2, 0, -.2)
    m.lathe(u, w, [(29.8, .75)] + [(30 + .7 * k + q, .75 - .12 * (q == .35)) for k in range(7) for q in (0, .35)] + [(35, .75), (35.5, .4)], 10, '#d2a544')
    # upright ribs, with a round shield
    f.panel(d, e, 5.2, 27, g)
    for t in between(d, e, 6):
        f.block(t - .34, t + .34, 5.2, 25.6, .5, g)
        f.block(t - .34, t + .34, 25.6, 27.4, .95, dim)
    for r, z, colour in ((2.3, .56, dim), (1.95, .62, g), (1.2, .68, dim)):
        disc(f, (d + e) / 2, 20.6, r, z, colour, 18)
    f.wall(5.2, 19.5, g, [Hole((e + f.long) / 2, v, 5, 1.5, 'flat', .12, dim, bars=(3, 0)) for v in (7.4, 11.2, 15)], e, f.long)
    f.block(e, f.long, 19.5, 20, .3, dim)
    f.block(0, b, 23.5, 24.1, .3, dim)
    return m


LANDMARKS = [carmo, carmelitas, lions, pedro, congregados, trindade, lapa, almas, coliseu]
