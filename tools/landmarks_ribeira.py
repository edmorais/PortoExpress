"""The landmarks around Praça do Infante and along the river below it: the Palácio da Bolsa, the church of São Francisco beside
it, the iron market hall of Ferreira Borges, the monument to Infante Dom Henrique, and the old customs house. See landmarks.py.
"""
import math
from model_kit import (DARK, IRON, PANE, TILE_ROOF, UNLIT, WHITE, ZINC, Hole, Model, Side, between, crown, grown,
                       mirrored, rectangle, regular, spokes)
from landmarks_baixa import BRONZE, WOOD, disc, limb

RED, LOUVRE = '#a2463d', '#46525e'


def hip(m, u0, u1, w0, w1, v, rise, over=.4, colour=TILE_ROOF):
    """A roof with four slopes over a rectangle."""
    half = min(u1 - u0, w1 - w0) / 2
    a, b = ((u0 + half, (w0 + w1) / 2), (u1 - half, (w0 + w1) / 2)) if u1 - u0 > w1 - w0 else (((u0 + u1) / 2, w0 + half), ((u0 + u1) / 2, w1 - half))
    m.roof(rectangle(u0, u1, w0, w1), v, [a, b] if math.dist(a, b) > .5 else [a], rise, colour, over)


# ---------------------------------------------------------------------------------------------------------------------

def bolsa():
    """The exchange: a long granite front with three rows of windows, columns and a pediment in the middle, and a clock tower."""
    m = Model('palacio da bolsa', (1748.6, 2369.5), (1749.3, 2342.5), '#c9bfab')
    g, dim, m.low = m.stone, '#b0a58f', -8
    m.gates = [(0, 3), (16, 2)]
    line = [(-28.6, 0), (27, 0), (28, -44), (27.3, -73), (11.6, -73), (11.7, -60.8), (7.1, -57.8), (-19.3, -57), (-21.5, -59.1), (-34.7, -59.2), (-34.6, -48.2), (-27.6, -47.1)]
    m.solid(line, 18)
    c, half, step = 28.6, 8.6, 2.85   # the middle of the front, half the width of its columns, and a window
    top = 17.4
    for k, s in enumerate(m.sides(line)):
        front, n = k == 0, max(1, round(s.long / 3.4))
        if s.long < 6:
            s.wall(m.low, top, g)
            continue
        if front:
            wings = [t for a, b in ((.6, c - half - .4), (c + half + .4, s.long - .6)) for t in between(a, b, 6)]
            middle = [c + step * k for k in (-2, -1, 0, 1, 2)]
        else:
            wings, middle = between(.8, s.long - .8, n), []
        if k in (0, 1, 2, 11):
            s.wall(m.low, 5.6, dim, [Hole(t, 1.2, 1.5, 2.9, 'arch' if front else 'flat', .3, g) for t in wings] + [Hole(t, .4, 1.8, 4.2, 'arch', .3, g, .9, WOOD, None, sill=False) for t in middle])
            s.wall(6.2, top, g, [Hole(t, 7.3, 1.5, 3.4, 'flat', .32) for t in wings + middle] + [Hole(t, 13.6, 1.4, 2.2, 'flat', .28) for t in wings + middle])
            for t in wings:
                crown(m, s, t, 11.3, 2.3, dim, .3)
        else:
            s.wall(m.low, 5.6, dim)
            s.wall(6.2, top, g)
            for v, h in ((1.2, 2.6), (7.3, 3), (13.6, 2)):
                s.flat_windows(n, v, 1.4, h, .8, s.long - .8)
        s.block(0, s.long, 5.6, 6.2, .35)
        s.block(0, s.long, 12.5, 12.9, .25)
        s.pilasters([.6, s.long - .6], 0, top, 1.1, .25, foot=0)
        for v in (1.7, 2.9, 4.1) if front else ():   # rough courses at the ends
            for t in (.7, s.long - .7):
                s.block(t - .7, t + .7, v, v + 1, .32, dim)
    m.cornice(line, top + 1, 1, .7)
    # columns before the middle windows, and a pediment
    f = m.sides(line)[0]
    f.block(c - half, c + half, 5.6, 6.3, 1.8)
    f.columns([c + step * k for k in (-2.5, -1.5, -.5, .5, 1.5, 2.5)], 6.3, 16, .42, 1.2, '#d8cfbc', 10)
    f.block(c - half, c + half, 16, 17.4, 1.8)
    for k in (-2, -1, 0, 1, 2):
        f.balustrade(c + step * k - 1, c + step * k + 1, 6.3, 1, 1.5, 9, gap=.4)
        f.block(c + step * k - step / 2 - .35, c + step * k - step / 2 + .35, m.low, 5.6, 1.6, dim)
    f.block(c + 2.5 * step - .35, c + 2.5 * step + .35, m.low, 5.6, 1.6, dim)
    f.block(c - half, c + half, 17.4, 18.4, 2.2)
    f.pediment(c - half, c + half, 18.4, 3, .6, d=1.6, thick=.45)
    for s in (c - half, c + half):
        f.tri((s, 18.4, 1.6), (c, 21.4, 1.6), (c, 21.4, -4), TILE_ROOF, UNLIT)
        f.tri((s, 18.4, 1.6), (c, 21.4, -4), (s, 18.4, -4), TILE_ROOF, UNLIT)
    for a, b in ((.3, c - half), (c + half, f.long - .3)):
        f.balustrade(a, b, 18.4, 1, 0, 4.4)
        f.panel(a, b, 18.4, 19.3, dim, -.1)
    # roofs around the court, which has a roof of glass
    hip(m, -28.2, 26.6, -13, -.6, 18.4, 3.4)
    hip(m, -28.2, -13, -46.5, -13, 18.4, 3.4)
    hip(m, 14, 27.2, -46.5, -13, 18.4, 3.4)
    hip(m, -28.2, 27.2, -57, -39, 18.4, 3.4)
    hip(m, 11.8, 27, -72.6, -57, 18.4, 3.2)
    m.cap(line, 18.35, ZINC, UNLIT)
    court = rectangle(-12.4, 13.3, -38.4, -13.4)
    for s in m.sides(court):
        s.panel(0, s.long, 18.4, 21, dim)
        s.glazing(.5, s.long - .5, 18.7, 20.8, 10, 1, gap=.1)
    eight = regular(.45, -25.9, 8.5, 8)
    m.roof(court, 21, [(-6, -25.9), (7, -25.9)], 2.6, ZINC, .3)
    for s in m.sides(eight):
        s.panel(0, s.long, 21, 25, g)
        s.glazing(.3, s.long - .3, 22.4, 24.8, 4, 1, gap=.1)
    m.lathe(.45, -25.9, [(25, 8.9), (25.4, 8.9), (28.4, 2), (28.5, 1.2), (29.6, 1.2), (30, .1)], 8, '#9db6bf', code=UNLIT)
    # the clock tower
    t0 = rectangle(-3.3, 3.3, -9.4, -2.8)
    m.prism(t0, 18, 24.4)
    s = m.sides(t0)[0]
    m.clock(s, s.long / 2, 23, 1.05, .15, dim)
    m.cornice(t0, 25.2, .8, .5)
    m.cap(t0, 25.2, g)
    ring = regular(0, -6.1, 2.75, 8)
    for s in m.sides(ring):
        s.wall(25.2, 31, g, [Hole(s.long / 2, 26.4, 1, 3.6, 'arch', .2, dim, .5, DARK, None, code=UNLIT)])
    for u, w in regular(0, -6.1, 3, 8):
        m.lathe(u, w, [(25.2, .34), (25.8, .24), (30.4, .22), (31, .34)], 6)
    m.cornice(ring, 31.8, .8, .6)
    m.lathe(0, -6.1, [(31.8, 2.7), (32.6, 2.6), (33.6, 2.1), (34.5, 1.2), (34.8, .8), (36, .75), (36.2, 1), (36.8, .4), (37.6, .05)], 8)
    m.box(-.04, .04, 37.4, 39.6, -6.14, -6.06, IRON)
    for i in range(4):   # steps to the doors
        m.box(-half + .35 * i, half - .35 * i, m.low, .35 * (i + 1), 0, 3.4 - .42 * i, dim)
    return m


def francisco():
    """A Gothic church above the river: bare granite, narrow pointed windows between buttresses, and a rose in its west front."""
    m = Model('sao francisco', (1700.0, 2406.0), (1699.0, 2417.0), '#b2a48c')
    g, dim, m.low = m.stone, '#9a8d77', -7
    m.gates = [(2, 1.5)]
    nave = [(-10.2, 0), (10.8, 0), (10, -21), (9.8, -42.7), (-11.6, -43.4)]
    apse = [(9.8, -42.7), (8.6, -45.8), (4, -48.2), (.6, -51), (-3.5, -50.8), (-6.6, -47.6), (-11.2, -45.2), (-11.6, -43.4)]
    porch, chapel = [(10, -21), (14.3, -21.2), (14.1, -27), (9.9, -27)], [(9.8, -35), (16.5, -35.2), (16.1, -41.3), (9.8, -41)]
    for o, h in ((nave, 12), (apse, 14), (porch, 8), (chapel, 8)):
        m.solid(o, h)
    aisle, mid = 9.6, 4.8
    f = Side(m, (-10.2, 0), (10.8, 0))
    c = 10.2
    f.wall(m.low, aisle, g, [Hole(c, .3, 2.6, 4.6, 'arch', .7, dim, 1, WOOD, None, sill=False)])
    f.pilasters([c - 2.6, c + 2.6], 0, 7, .7, .5, dim)
    f.block(c - 3.2, c + 3.2, 7, 7.7, .7, dim)
    rose = 11
    f.wall(aisle, 14.6, g, [Hole(c, rose - 2.3, 4.6, 0, 'round', .5, dim, .5, code=None)], c - mid, c + mid)
    spokes(f, c, rose, 2.3, -.3, dim)
    f.tri((c - mid, 14.6, 0), (c + mid, 14.6, 0), (c, 18, 0), g)
    f.pediment(c - mid - .2, c + mid + .2, 14.6, 3.4, .3, thick=.4)
    for a, b in ((0, c - mid), (c + mid, f.long)):   # the aisles have lower roofs that lean against the middle
        hi, lo = (12.4, aisle) if a else (aisle, 12.4)
        f.tri((a, aisle, 0), (b, aisle, 0), (a if a else b, 12.4, 0), g)
    for t in (c - mid, c + mid):
        f.block(t - .5, t + .5, m.low, 15.4, .8, dim)
        u, _, w = f.at(t, 0, .1)
        m.lathe(u, w, [(15.4, .65), (15.8, .7), (18, .05)], 4, dim)
    m.cross(0, -.1, 18.2, 1.8, dim)
    for k, s in enumerate(m.sides(nave)[1:4]):
        if k == 2:
            continue
        n = 3
        s.wall(m.low, aisle, g, [Hole(t, 3.4, 1, 4, 'arch', .3, dim, bars=(1, 2)) for t in between(1, s.long - 1, n)])
        for t in [s.long * i / n for i in range(n + 1)]:
            s.block(max(0, t - .5), min(s.long, t + .5), m.low, 7.6, 1.1, dim)
            s.quad((max(0, t - .5), 7.6, 1.1), (min(s.long, t + .5), 7.6, 1.1), (min(s.long, t + .5), 9, 0), (max(0, t - .5), 9, 0), dim)
        s.block(0, s.long, aisle - .4, aisle, .3, dim)
    Side(m, (-11.6, -43.4), (-10.2, 0)).wall(m.low, aisle, g)
    for u0, u1, k in ((-mid, mid, 0),):
        for a, b in (((mid, 0), (mid, -43)), ((-mid, -43), (-mid, 0))):
            s = Side(m, a, b)
            s.wall(aisle, 14.6, g, [Hole(t, 12.6, .9, 1.5, 'arch', .22, dim) for t in between(1, 42, 7)])
            s.block(0, s.long, 14.3, 14.7, .25, dim)
        m.gable(u0, u1, -43.2, -.2, 14.6, 3.2, TILE_ROOF, g, over=.35)
    for e, x0, x1 in ((1, 10.9, 9.9), (-1, 10.4, 11.8)):
        p = [(e * (x0 + .4), aisle, 0), (e * (x1 + .4), aisle, -43), (e * mid, 12.5, -43), (e * mid, 12.5, 0)]
        m.quad(*(p if e > 0 else p[::-1]), TILE_ROOF, UNLIT)
        m.tri((e * x1, aisle, -43), (e * mid, aisle, -43), (e * mid, 12.5, -43), g)
    # the choir with many sides
    for s in m.sides(apse)[:-1]:
        s.wall(m.low, 13, g, [Hole(s.long / 2, 3.6, 1, 6.6, 'arch', .3, dim, bars=(1, 3))] if s.long > 3 else [])
        s.block(0, .7, m.low, 11.6, .6, dim)
        s.quad((0, 11.6, .6), (.7, 11.6, .6), (.7, 12.8, 0), (0, 12.8, 0), dim)
    m.cornice(apse, 13.6, .6, .35, dim)
    m.roof(apse, 13.6, [(-.9, -43.4), (-.9, -45)], 3, TILE_ROOF, .3)
    # the side door in its porch, and a white chapel
    for k, s in enumerate(m.sides(porch)[:3]):
        s.wall(m.low, 6.4, g, [Hole(s.long / 2, -2.4, 2.6, 6, 'arch', .8, dim, .9, WOOD, None, sill=False)] if k == 1 else [])
    m.sides(porch)[1].pediment(0, 5.8, 6.4, 1.8, .3, dim, field=g)
    m.gable(9.9, 14.2, -27, -21.2, 6.4, 1.8, TILE_ROOF, g, 'u', .15)
    for k, s in enumerate(m.sides(chapel)[:3]):
        s.wall(m.low, 6.8, WHITE, [Hole(s.long / 2, 3.4, 1.6, 0, 'round', .3, dim)] if k == 1 else [])
        s.pilasters([.35, s.long - .35], -4, 6.8, .7, .15, dim, foot=0)
    m.cornice(chapel, 7.4, .6, .4, dim)
    m.roof(chapel, 7.4, [(9.9, -38), (12, -38)], 1.8, TILE_ROOF, .3)
    return m


def borges():
    """A market hall of red iron and glass on a base of stone, with three roofs side by side. The middle one is the highest."""
    m = Model('ferreira borges', (1792.8, 2321.4), (1811.4, 2321.1), '#cfc5b1', RED)
    g, dim, m.low = m.stone, '#b5aa95', -5
    m.gates = [(0, 2), (-15, 2)]
    line = rectangle(-18.7, 18.4, -52.4, 0)
    m.solid(line, 12)
    m.solid(rectangle(-10.4, 10.4, 0, 2.6), 3)
    floor, eaves = 5.4, 11
    f, right, back, left = m.sides(line)
    c = 18.7
    for k, s in enumerate((f, right, back, left)):
        if k == 0:
            holes = [Hole(c, .1, 3.4, 4.2, 'arch', .4, dim, .8, WOOD, None, sill=False)] + [Hole(c + e * t, 1.2, 1.5, 2.4, 'flat', .3, dim) for e in (-1, 1) for t in (11.6, 14.2, 16.8)]
        else:
            holes = [Hole(t, 1.4, 1.5, 2.2, 'flat', .3, dim) for t in between(1, s.long - 1, round(s.long / 4.4))] if k == 1 else []
        s.wall(m.low, floor, g, holes)
        s.block(0, s.long, floor - .5, floor, .3, dim)
        for t in (.5, s.long - .5):
            for v in (0, 1.3, 2.6, 3.9):
                s.block(t - .5, t + .5, v, v + 1.1, .12, dim)
    # side walls: panes and slats between red posts
    for s in (right, left):
        n = 13
        s.panel(0, s.long, floor, eaves, RED)
        for k, t in enumerate(between(0, s.long, n)):
            h = s.long / n / 2 - .22
            s.panel(t - h, t + h, floor + .5, floor + 2.6, PANE, .06, m.window())
            for j in range(5):
                v = floor + 2.9 + .5 * j
                s.quad((t - h, v, .2), (t + h, v, .2), (t + h, v + .42, .04), (t - h, v + .42, .04), LOUVRE, UNLIT)
        s.block(0, s.long, eaves - .2, eaves + .2, .5, RED)
    # the ends: a gable for each roof, with an arched window
    for s, out in ((f, 1), (back, -1)):
        a, b = (c - 4.9, c + 5) if out > 0 else (s.long - c - 5, s.long - c + 4.9)
        for s0, s1, v, rise in ((0, a, eaves, 4), (b, s.long, eaves, 4), (a, b, 13.6, 3.4)):
            mid, h = (s0 + s1) / 2, (s1 - s0) / 2
            if h > 5.5:
                s.panel(s0, s1, floor, v, RED)
            s.tri((s0, v, 0), (s1, v, 0), (mid, v + rise, 0), RED)
            s.pediment(s0, s1, v, rise, .5, RED, field=RED, thick=.35)
            if h < 5.5:   # the middle: one tall arch
                s.block(s0, s0 + .5, floor, v, .35, RED)
                s.block(s1 - .5, s1, floor, v, .35, RED)
                s.wall(floor + .1, v + .2, RED, [Hole(mid, floor + .3, 6.4, 7.6, 'arch', .3, '#84342d', .35, bars=(5, 3), sill=False)], s0, s1, .12)
                disc(s, mid, v + 1.3, .8, .12, '#84342d')
                disc(s, mid, v + 1.3, .6, .16, PANE, code=m.window())
            else:         # beside it: three arches with slats, and a fan above
                for k, t in enumerate(between(s0 + .5, s1 - .5, 3)):
                    q = (s1 - s0 - 1) / 6 - .35
                    s.panel(t - q, t + q, floor + .4, floor + 2.4, PANE, .08, m.window())
                    for j in range(5):
                        z = floor + 2.7 + .5 * j
                        s.quad((t - q, z, .22), (t + q, z, .22), (t + q, z + .42, .06), (t - q, z + .42, .06), LOUVRE, UNLIT)
                n = 8
                for k in range(n):
                    x0, x1 = (math.cos(math.pi * (j) / n) for j in (k + .12, k + .88))
                    y0, y1 = (math.sin(math.pi * (j) / n) for j in (k + .12, k + .88))
                    r = min(2.7, h * .42)
                    s.tri((mid + x0 * .4, v + .15 + y0 * .4, .1), (mid + x0 * r, v + .15 + y0 * r, .1), (mid + x1 * r, v + .15 + y1 * r, .1), PANE, m.window())
    dark = '#84423b'
    for u0, u1, v, rise in ((-18.7, -4.9, eaves, 4), (5, 18.4, eaves, 4), (-4.9, 5, 13.6, 3.4)):
        m.gable(u0, u1, -52.4, 0, v, rise, dark, RED, over=.3)
    for u, e in ((-4.9, -1), (5, 1)):   # the middle roof stands above the others
        s = Side(m, (u, 0), (u, -52.4)) if e > 0 else Side(m, (u, -52.4), (u, 0))
        s.panel(0, s.long, eaves - .5, 13.6, RED)
        s.glazing(.5, s.long - .5, eaves + .9, 13.3, 16, 1, gap=.12)
    for u0, u1, r in ((-18.7, -4.9, 15), (5, 18.4, 15), (-4.9, 5, 17)):   # lanterns on the ridges
        q = (u0 + u1) / 2
        m.gable(q - 1.1, q + 1.1, -48, -4, r + .5, .8, dark, RED, over=.25)
        for a, b in (((q + 1.1, -4), (q + 1.1, -48)), ((q - 1.1, -48), (q - 1.1, -4))):
            Side(m, a, b).panel(0, 44, r - .6, r + .5, LOUVRE, code=UNLIT)
    # two flights of steps up to the middle
    n = 14
    white = '#e9e0cd'
    m.box(-3.2, 3.2, m.low, floor - .1, 0, 1.8, white)
    for e in (-1, 1):
        for i in range(n):
            a, b = 3.2 + 7.2 * i / n, 3.2 + 7.2 * (i + 1) / n
            m.box(*sorted((e * a, e * b)), m.low, floor - .03 - (floor - .2) * i / n, 0, 2.4, white)
        s = Side(m, (e * 3.2, 2.5), (e * 10.4, 2.5)) if e > 0 else Side(m, (-10.4, 2.5), (-3.2, 2.5))
        at = lambda t: floor - (floor - .2) * (t if e > 0 else 1 - t)
        s.quad((0, at(0), 0), (s.long, at(1), 0), (s.long, at(1) + 1, 0), (0, at(0) + 1, 0), white)
        s.quad((0, at(0) - .35, .12), (s.long, at(1) - .35, .12), (s.long, at(1), .12), (0, at(0), .12), dim)   # the edge of the steps
        s.quad((0, at(0) + 1, -.25), (s.long, at(1) + 1, -.25), (s.long, at(1) + 1, .05), (0, at(0) + 1, .05), dim)
        s.quad((0, at(0), -.25), (s.long, at(1), -.25), (s.long, at(1) + 1, -.25), (0, at(0) + 1, -.25), white)
    s = Side(m, (-3.2, 2.7), (3.2, 2.7))
    for e in (0, s.long):
        s.quad((e, m.low, -.4), (e, m.low, 0), (e, floor + .9, 0), (e, floor + .9, -.4), white)
    s.wall(m.low, floor + .9, white, [Hole(3.2, .1, 2.6, 3.8, 'arch', .3, dim, .8, DARK, None, sill=False, code=UNLIT)])
    s.block(0, s.long, floor + .8, floor + 1, .1, dim)
    return m


def infante():
    """Infante Dom Henrique high on his pedestal points out to sea. Below him stand figures and horses of bronze."""
    m = Model('infante monument', (1792.2, 2371.55), (1802.2, 2371.5), '#d6ccb8')
    g, dim, b, m.low = m.stone, '#bdb29c', BRONZE, -3
    m.gates = [(0, 7), (0, -7), (5, 0), (-5, 0)]
    foot = mirrored([(1.2, 5.3), (2, 4.6), (3.85, 4.5), (3.85, -4.5), (2, -4.6), (1.2, -5.3)])
    m.solid(foot, 6)
    for i in range(3):
        m.prism(grown(foot, -.4 * i), m.low if i == 0 else .35 * i, .35 * (i + 1), dim if i % 2 else g)
    base = lambda a, d: mirrored([(a - .5, d), (a, d - .5), (a, .5 - d), (a - .5, -d)])
    m.moulding(base(2.5, 3), [(1.05, .2), (1.5, .2), (1.7, 0), (3.2, 0), (3.4, .3), (3.7, .3)])
    m.cap(base(2.8, 3.3), 3.7, g)
    m.moulding(base(1.95, 1.95), [(3.7, .35), (4.4, .2), (4.6, 0), (7.6, -.3), (7.8, 0), (8.2, .1), (8.4, .45), (8.8, .5)])
    m.cap(base(2.45, 2.45), 8.8, g)
    m.moulding(base(1.45, 1.45), [(8.8, .2), (9.2, 0), (9.6, 0), (9.8, .2), (10, .2)])
    m.cap(base(1.65, 1.65), 10, g)
    for e in (-1, 1):
        s = Side(m, (e * 1.95, e * 1.2), (e * 1.95, -e * 1.2))
        s.panel(.5, 1.9, 4.9, 7, b, .06)
        m.quad((e * 1.3, 7.5, 1.1), (e * 1.7, 5.2, 1.5), (e * 2.05, 4.6, .4), (e * 1.6, 7.2, .2), dim)
    # in front: a figure that drives two horses through the waves. Behind: a woman with a flag
    for x in (-1, 1):
        limb(m, [(x * .5, 2.4, 2.9, .4), (x * .75, 3.1, 3.7, .45), (x * .85, 3.9, 4.1, .27), (x * .9, 4.2, 4.2, .2)], b)
        limb(m, [(x * .9, 4.25, 4.15, .17), (x, 4, 4.5, .18), (x * 1.05, 3.65, 4.75, .1)], b)
        limb(m, [(x * .9, 3.1, 3.8, .17), (x * 1.2, 2.9, 4.5, .12), (x * 1.2, 2.3, 4.55, .09)], b, 5)
    m.statue(0, 3, 3.4, 3.1, b)
    limb(m, [(.2, 5.7, 3, .13), (.7, 6.3, 3.3, .1), (1, 6.9, 3.4, .07)], b, 5)
    m.lathe(0, 3.6, [(1.05, 1.7), (1.8, 1.5), (2.4, 1), (2.7, .3)], 9, b)
    m.statue(0, -3.1, 3.7, 3, b)
    m.box(.5, .58, 3.7, 7.6, -3.2, -3.1, b)
    m.quad((.54, 7.4, -3.15), (.54, 6.2, -3.15), (.4, 6, -4.4), (.45, 7.1, -4.3), b)
    m.lathe(0, -3.6, [(1.05, 1.6), (1.9, 1.3), (2.5, .6), (2.7, .1)], 9, b)
    # the prince, with a globe beside him
    v = 10
    for x in (-.24, .24):
        limb(m, [(x * 1.45, v, .25 if x > 0 else -.05, .15), (x * 1.25, v + .9, .05, .15), (x * .9, v + 1.75, 0, .22)], b)
    limb(m, [(0, v + 1.6, 0, .4), (0, v + 2.1, 0, .33), (0, v + 2.9, .02, .45), (0, v + 3.15, 0, .16)], b, 8)
    limb(m, [(0, v + 3.1, 0, .13), (0, v + 3.35, .05, .24), (0, v + 3.7, .03, .2), (0, v + 3.8, 0, .06)], b)
    limb(m, [(-.4, v + 2.85, .02, .17), (-1.05, v + 2.8, .25, .13), (-1.75, v + 2.9, .45, .09)], b, 5)
    limb(m, [(.42, v + 2.8, .02, .17), (.75, v + 2.2, 0, .13), (.85, v + 1.65, .25, .1)], b, 5)
    m.face([(-.42, v + 2.9, -.3), (.42, v + 2.9, -.3), (.4, v + 1.2, -.55), (-.4, v + 1.2, -.55)], b)
    m.lathe(1, .15, [(v, .3), (v + .5, .12), (v + .62, .3), (v + .9, .52), (v + 1.2, .52), (v + 1.45, .3), (v + 1.55, .02)], 8, b)
    return m


def alfandega():
    """The customs house of the 19th century: a tall middle building with two long, lower warehouses, all under tiled roofs."""
    m = Model('alfandega', (1243.3, 2153.35), (1217.9, 2132.2), '#c2b7a1')
    g, dim = m.stone, '#a89d87'
    m.gates = [(0, 2), (-20, 2), (20, 2)]
    house, left, right = rectangle(-32.9, 33.2, -56.8, 0), rectangle(-121.8, -32.9, -53.3, -9.2), rectangle(33.2, 121.6, -55, -10.5)
    for o, h in ((house, 15), (left, 10), (right, 10)):
        m.solid(o, h)
    top = 15
    for k, s in enumerate(m.sides(house)):
        n, c = round(s.long / 4.4), s.long / 2
        places = between(.8, s.long - .8, n)
        if k == 2:   # nobody comes near on the side of the river
            s.wall(m.low, top, g)
            for v, h in ((1, 3), (6.6, 3), (11.3, 2.1)):
                s.flat_windows(n, v, 1.5, h, .8, s.long - .8, .3, dim)
        else:
            s.wall(m.low, 5.4, g, [Hole(t, .3 if j % 3 == 1 else 1.3, 1.9, 4 if j % 3 == 1 else 2.8, 'arch', .35, dim, .5, WOOD if j % 3 == 1 else None, None if j % 3 == 1 else (1, 2), sill=j % 3 != 1) for j, t in enumerate(places)])
            s.wall(5.9, top, g, [Hole(t, 6.7, 1.6, 3, 'arch', .35, dim) for t in places] + [Hole(t, 11.5, 1.5, 2, 'flat', .3, dim) for t in places])
        s.block(0, s.long, 5.4, 5.9, .3, dim)
        s.block(0, s.long, 10.5, 10.8, .2, dim)
        s.pilasters([.6, s.long - .6], 0, top, 1.1, .3, dim, foot=0)
    m.cornice(house, top + .9, .9, .6, dim)
    for k in (0, 2):   # the middle of the front stands out a little, under a pediment
        s = m.sides(house)[k]
        c, step = s.long / 2, (s.long - 1.6) / 15   # between the windows
        half = 2.5 * step + .8
        s.pilasters([c + step * j for j in (-2.5, -1.5, 1.5, 2.5)], 0, top, 1, .4, dim)
        s.block(c - half, c + half, top, top + 1, .9, dim)
        s.pediment(c - half, c + half, top + 1, 3, .8, dim, field=g)
        for e in (c - half, c + half):
            s.tri((e, top + 1, 0), (c, top + 4, 0), (c, top + 4, -8), TILE_ROOF, UNLIT)
            s.tri((e, top + 1, 0), (c, top + 4, -8), (e, top + 1, -8), TILE_ROOF, UNLIT)
        disc(s, c, top + 2.1, .75, .08, dim)
        disc(s, c, top + 2.1, .55, .12, PANE, code=m.window())
    for a, b in zip((-32.9, -10.9, 11.1), (-10.9, 11.1, 33.2)):
        hip(m, a, b, -56.8, 0, top + .9, 4.4, 0)
    m.cap(house, top + .85, dim)
    eaves = 8.8
    for o in (left, right):
        for k, s in enumerate(m.sides(o)):
            if s.long < 50 and (o is left) == (k == 1):   # against the middle building
                continue
            n = round(s.long / 5)
            places = between(1, s.long - 1, n)
            if k == 2:
                s.wall(m.low, eaves, g)
                for v, h in ((1.2, 2.6), (5.6, 1.9)):
                    s.flat_windows(n, v, 1.6, h, 1, s.long - 1, .3, dim)
            else:
                s.wall(m.low, eaves, g, [Hole(t, .3 if j % 4 == 2 else 1.3, 2, 3.6 if j % 4 == 2 else 2.5, 'arch', .3, dim, .45, WOOD if j % 4 == 2 else None, None if j % 4 == 2 else (1, 2), sill=j % 4 != 2) for j, t in enumerate(places)] + [Hole(t, 5.6, 1.5, 1.9, 'flat', .3, dim) for t in places])
            s.block(0, s.long, 4.5, 4.8, .2, dim)
            s.pilasters([.6] + [s.long * j / 4 for j in range(1, 4)] + [s.long - .6], 0, eaves, 1, .25, dim, foot=0)
        m.cornice(o, eaves + .7, .7, .5, dim)
        m.cap(o, eaves + .65, dim)
        u0, u1, w0, w1 = o[0][0], o[1][0], o[2][1], o[0][1]
        for i in range(4):
            hip(m, u0 + (u1 - u0) * i / 4, u0 + (u1 - u0) * (i + 1) / 4, w0, w1, eaves + .7, 4, 0)
    return m


LANDMARKS = [bolsa, francisco, borges, infante, alfandega]
