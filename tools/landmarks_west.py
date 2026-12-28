"""The landmarks of Boavista and the west: Casa da Música, the monument in the middle of the Rotunda, the pavilion of the
Palácio de Cristal, the old hospital of Santo António, the market of Bom Sucesso, the villa and the museum of Serralves, the
Bessa stadium, and by the sea the glass building, the two forts, the pergola, the lighthouse of Felgueiras and the church of
Foz. See landmarks.py.

The statue in front of City Hall is here as well: it was the last plain block of the old map there.
"""
import math
from model_kit import (CLOCK, DARK, DOOR, FINE, GLASS, IRON, PANE, TILE_ROOF, UNLIT, WHITE, Hole, Lifted, Model, Side, Slope,
                       between, crown, grown, mirrored, rectangle, regular, row)

BRONZE, GRANITE, RED = '#48584f', '#b9ae9b', '#b8322c'


def group(m, u, w, v, places, colour=BRONZE):
    """Figures of bronze close together: for each its place beside the middle, and its height."""
    for a, b, high in places:
        m.statue(u + a, w + b, v, high, colour)


# ---------------------------------------------------------------------------------------------------------------------

def casa_da_musica():
    """The concert hall: a white stone, cut flat on all sides, that is wider halfway up than on the ground."""
    m = Model('casa da musica', (458.1, 446.6), (485.6, 448.4), '#e4e1d8', '#c9d2d4')
    g, m.low = m.stone, -3
    m.gates = [(9, 1), (33, -21), (0, 1)]
    a, b, c, d, e, f, h = (-37.3, -10.7), (-28.2, -43.8), (-15.3, -61.7), (24.4, -53.9), (42.3, -21.5), (27.6, 0), (-27.6, 0)
    top = lambda p: 38.5 - .17 * (p[0] + 27.6)      # the roof comes down towards the east
    at = lambda p, v: (p[0], v, p[1])
    north = Side(m, d, c)
    ground = [(.4, 0), (18.4, 0), (33.1, -21.5), north.at(9, 0)[::2], north.at(25, 0)[::2], (-17, -36), (-21, -12)]
    s0, s1, e0, n0, n1, b0, a0 = ground
    waist = {a: 20, b: 22, c: 22, d: 14, e: 12.6, f: 12.6, h: 25}
    # upright walls above, and below them walls that lean back to a smaller foot
    m.face([at(p, v) for p, v in ((h, top(h)), (h, 25), (s0, 0), (s1, 0), (f, 12.6), (f, top(f)))], g)
    m.face([at(p, v) for p, v in ((c, top(c)), (c, 22), (n1, 0), (n0, 0), (d, 14), (d, top(d)))], g)
    for p, q, p0, q0 in ((f, e, s1, e0), (e, d, e0, n0), (c, b, n1, b0), (b, a, b0, a0), (a, h, a0, s0)):
        m.face([at(p, top(p)), at(p, waist[p]), at(q, waist[q]), at(q, top(q))], g)
        m.face([at(p, waist[p]), at(p0, 0), at(q0, 0), at(q, waist[q])], '#d6d2c8')
    m.face([at(p, top(p)) for p in (a, b, c, d, e, f, h)], '#d9d5cb', UNLIT)
    m.solid(grown(ground, .2), 14)
    m.over = [[h, f, e, d, c, b, a]]
    for s in m.sides(ground):
        s.panel(0, s.long, m.low, .02, g)
    # the hall ends in large windows towards the Rotunda and on the other side
    light = [GLASS + k for k in (0, 1, 3, 2, 4, 5)]     # lit from early in the evening
    s = Side(m, f, e)
    s.glazing(1.2, s.long - 1.2, 14.4, 25.2, 9, 3, .15, .12, '#aeb9bd', light[0])
    s = Side(m, c, b)
    s.glazing(1.2, s.long - 1.2, 24, 35, 8, 3, .15, .12, '#aeb9bd', light[1])
    s = Side(m, a, h)
    s.glazing(3, s.long - 3, 27, 37, 3, 4, .15, .12, '#aeb9bd', light[2])
    f_ = Side(m, h, f)
    f_.glazing(41, 50.5, 23.6, 29.2, 5, 2, .15, .12, '#aeb9bd', light[3])
    north.glazing(17, 27, 22, 29, 5, 3, .15, .12, '#aeb9bd', light[4])
    Side(m, e, d).glazing(12, 18, 16.5, 20, 3, 1, .15, .12, '#aeb9bd', light[5])
    # glass at the foot, under the slopes
    for p, q, p1 in ((s1, e0, f), (n1, b0, c), (a0, s0, None)):
        s = Side(m, p, q)
        lean = ((p1[0] - p[0]) * s.n[0] + (p1[1] - p[1]) * s.n[1]) / waist[p1] if p1 else ((h[0] - p[0]) * s.n[0] + (h[1] - p[1]) * s.n[1]) / 25
        t = Slope(m, p, q, 0, lean)
        t.glazing(2.2, s.long - (2.2 if p1 else 5), .3, 4.4, 6, 1, .12, .1, '#aeb9bd', light[0])
    # steps up to the entrance
    m.stairs(2, 13, 0, 9, 0, 4.4, 13, '#cfcabf')
    m.solid(rectangle(2, 13, 0, 9), 2.4)
    f_.panel(28, 41, 4.4, 7.4, DARK, .1, UNLIT)
    f_.panel(43, 45.6, .1, 3, PANE, .1, m.window())
    return m


# ---------------------------------------------------------------------------------------------------------------------

def monument():
    """The column in the middle of the Rotunda: soldiers and people around its foot, and a lion on top that holds an eagle down."""
    m = Model('boavista monument', (597.2, 532.0), (605.2, 533.8), '#cbbfa8')
    g, dim, c, m.low = m.stone, '#b5a88f', -8.25, -2
    m.gates = [(0, 1), (0, -18), (12, c), (-12, c)]
    line = mirrored([(8.2, 0), (8.2, -3.6), (9.8, -5), (10.4, c), (9.8, -11.5), (8.2, -12.9), (8.2, -16.5)])
    m.solid(line, 5)
    square = lambda r: rectangle(-r, r, c - r, c + r)
    for i in range(5):
        o = grown(line, -.75 * i)
        m.prism(o, m.low if i == 0 else .38 * i, .38 * (i + 1), g if i % 2 else dim)
    for v0, v1, r in ((1.9, 3, 5), (3.1, 4.2, 4.75), (4.3, 5.4, 4.5)):   # rough courses of stone
        m.prism(square(r), v0, v1 + .1, g)
    m.moulding(square(3.4), [(5.4, .5), (6, .2), (6.1, 0), (11.2, -.35), (11.4, .3), (12.1, .45)])
    for s in m.sides(square(3.2)):   # panels in the pedestal
        s.panel(1.4, s.long - 1.4, 7, 10.6, dim, .12)
    m.prism(square(2.75), 12.1, 14.6)
    m.cornice(square(2.75), 15.2, .6, .35)
    eight = regular(0, c, 2.45, 8)
    m.moulding(eight, [(15.2, .15), (15.8, 0), (20.6, -.35), (20.8, .1), (21.4, .12)])
    for k, (u, w) in enumerate(regular(0, c, 2.35, 8)):   # figures in the stone
        m.statue(u, w, 16, 4, dim)
    profile = [(21.4, 1.95)]
    for k in range(7):
        v, r = 21.4 + 14 * k / 7, 1.9 - .35 * k / 7
        profile += [(v + .1, r), (v + 1.75, r - .05), (v + 1.76, r + .09), (v + 2, r + .09)]
    m.lathe(0, c, profile + [(35.5, 1.5), (36.2, 1.9), (36.7, 2.1)], 14)
    m.prism(square(2.15), 36.7, 37.5)
    # the eagle with hanging wings, and the lion on its back
    b = BRONZE
    m.lathe(0, c, [(37.5, 1.2), (38.6, 1.5), (39.8, 1.2), (40.2, .5)], 7, b)
    for k in (-1, 1):
        for w0, w1 in ((c + .3, c + .9), (c - .3, c - .9)):
            m.quad((k * .8, 39.8, w0), (k * 2.6, 40.2, w1), (k * 3.5, 38.6, w1), (k * 1, 37.9, w0), b)
            m.quad((k * 3.5, 38.6, w1), (k * 3.3, 36.2, w1), (k * 2.2, 35.7, w1), (k * 1.6, 37.9, w0), b)
        m.quad((k * 2.6, 40.2, c + .9), (k * 2.6, 40.2, c - .9), (k * 3.5, 38.6, c - .9), (k * 3.5, 38.6, c + .9), b)
        m.quad((k * 3.5, 38.6, c + .9), (k * 3.5, 38.6, c - .9), (k * 3.3, 36.2, c - .9), (k * 3.3, 36.2, c + .9), b)
    m.lathe(0, c - .5, [(39.6, .9), (40.6, 1.15), (41.6, 1.05), (42.3, .7)], 7, b)
    m.lathe(0, c + .5, [(40.6, .5), (41.4, 1.15), (42.6, 1.35), (43.6, 1), (44.3, .25)], 8, b)
    m.box(-.45, .45, 41.8, 42.7, c + 1.4, c + 2.2, b)
    # the groups around the foot, higher in the middle
    for u, w, turn in ((0, c + 4.6, 0), (0, c - 4.6, 2), (4.6, c, 1), (-4.6, c, 3)):
        many = [(0, .1, 4.6), (-1.1, .3, 3.4), (1.2, .2, 3.2), (-2.2, .4, 2.6), (2.3, .5, 2.4), (-.6, 1.4, 2.2), (.9, 1.5, 1.9), (3.2, .1, 2), (-3.2, .1, 2.2)]
        co, si = round(math.cos(math.pi / 2 * turn)), round(math.sin(math.pi / 2 * turn))
        group(m, u, w, 3.1 if turn % 2 == 0 else 3, [(a * co + d * si, -a * si + d * co, h * (1 if turn % 2 == 0 else .85)) for a, d, h in many])
    m.box(.3, .42, 6, 11.4, c + 5, c + 5.12, b)       # a flag
    m.quad((.4, 11.2, c + 5.06), (2.6, 10.3, c + 5.6), (2.3, 8.6, c + 5.5), (.4, 9.2, c + 5.06), b)
    m.box(-2.7, -1.9, 3.1, 3.9, c + 5.2, c + 7.4, b)  # a gun
    for u in (-2.9, -1.8):
        s = Side(m, (u, c + 6.9), (u, c + 5.3))
        for p, q in zip(*(lambda l: (l, l[1:] + l[:1]))(regular(.8, 3.8, .75, 9))):
            s.tri((.8, 3.8, .05), (*p, .05), (*q, .05), b)
    return m


# ---------------------------------------------------------------------------------------------------------------------

def cristal():
    """The pavilion in the gardens of the Palácio de Cristal: a low dome of green copper with rows of round windows."""
    m = Model('cristal', (869.2, 1715.8), (868.2, 1715.8), '#e6e2d6')
    c, n, m.low = -44.2, 36, -8
    m.gates = [(0, 1), (-14, -1), (14, -1)]
    ring = lambda r, turn=.5: regular(0, c, r, n, turn)
    m.solid(ring(44.5), 14)
    m.moulding(ring(44.4), [(m.low, 0), (.25, 0), (.25, -4.4)], '#c4bca9', False)
    for s in m.sides(ring(40.2)):   # glass behind leaning pillars
        s.panel(0, s.long, .2, 1, '#cfc9ba')
        s.glazing(0, s.long, 1, 8.4, 3, 3, .02, .1, '#dcd8cc')
    m.moulding(ring(40), [(8.2, 0), (8.2, 2.5), (9.5, 3), (9.5, 2.2)], None, False)
    out = [(math.cos(a), math.sin(a)) for a in (2 * math.pi * k / n for k in range(n))]
    for x, y in out:
        for t in (-.45, .45):
            p = lambda r, v, e=t: (x * r - y * e, v, c + y * r + x * e)
            m.quad(p(44.2, .2), p(42.2, 9.2), p(41.2, 9.2), p(43.1, .2), m.stone)
        m.quad((x * 44.2 + y * .45, .2, c + y * 44.2 - x * .45), (x * 44.2 - y * .45, .2, c + y * 44.2 + x * .45), (x * 42.2 - y * .45, 9.2, c + y * 42.2 + x * .45), (x * 42.2 + y * .45, 9.2, c + y * 42.2 - x * .45), m.stone)
    # the dome
    big = 55.2
    height = lambda r: math.sqrt(big ** 2 - r ** 2) - 35.2 + 9.6
    radii = [42.6, 38.5, 34, 29.2, 24.2, 19, 13.7, 8.3, 5.2]
    m.lathe(0, c, [(height(r), r) for r in radii], n, '#86b3a0', code=UNLIT)
    m.lathe(0, c, [(height(5.2) - .2, 5.6), (30, 5.6), (30.2, 5.2), (30.8, 4.6)], 18, '#5f7a72', code=UNLIT)
    for k, r in enumerate((40.6, 37.3, 33.8, 30.1, 26.3, 22.4, 18.4, 14.3, 10.4)):   # skylights
        many = n if k < 6 else n // 2
        size, tilt = max(.55, .98 - .05 * k), math.asin(r / big)
        for i in range(many):
            a = 2 * math.pi * (i + (0 if many < n else .5 * (k % 2))) / many
            x, y = math.cos(a), math.sin(a)
            inside = math.cos(math.pi / n) if (i + .5 * (k % 2)) % 1 else 1.   # the dome is flat between its seams
            r_ = r * (inside + 1) / 2
            normal, up, side = (x * math.sin(tilt), math.cos(tilt), y * math.sin(tilt)), (-x * math.cos(tilt), math.sin(tilt), -y * math.cos(tilt)), (-y, 0, x)
            at = lambda t, q, lift: tuple(o + up[j] * math.sin(t) * q + side[j] * math.cos(t) * q + normal[j] * lift for j, o in enumerate((x * r_, height(r), c + y * r_)))
            light = m.window()
            for j in range(8):
                t0, t1 = math.pi * j / 4, math.pi * (j + 1) / 4
                m.tri(at(0, 0, .42), at(t0, size, .42), at(t1, size, .42), '#d7e6e4', light)
                m.quad(at(t0, size * 1.12, -.2), at(t1, size * 1.12, -.2), at(t1, size, .42), at(t0, size, .42), '#5f8a7a', UNLIT + FINE)
    # the entrance
    m.box(-9, 9, 4.2, 4.8, -5, 2.6)
    for u in (-8.4, -2.8, 2.8, 8.4):
        m.box(u - .2, u + .2, m.low, 4.3, 1.8, 2.2)
    m.solid(rectangle(-8.8, 8.8, -1, 2.3), 4)
    m.box(-9, 9, m.low, .22, -4, 2.8, '#c4bca9')
    s = Side(m, (-8, -3.6), (8, -3.6))
    s.glazing(0, s.long, .3, 4.2, 8, 1, 0, .1, '#8a9196')
    return m


# ---------------------------------------------------------------------------------------------------------------------

def santo_antonio():
    """The old hospital: a long front of granite in the English taste of the 1770s, with six large columns in the middle."""
    m = Model('santo antonio', (1527.3, 1716.4), (1525.5, 1706.7), '#b8ab94')
    g, dim, light = m.stone, '#a3967f', '#cabda5'
    m.gates = [(0, 1), (-9, 1), (9, 1)]
    half = [(9.8, 0), (9.8, -3.8), (20, -3.8), (20, -2.4), (28.2, -2.4), (28.2, -4), (60.6, -4), (88.8, -4), (88.8, -84.3), (65.6, -84.3), (65.6, -29.3)]
    line, upper = mirrored(half), mirrored(half[:5] + [(28.2, -7.2), (60.6, -7.2)] + half[6:])   # the upper floors stand back in two places
    m.solid(line, 15)
    top, floor = 15, 5.6
    for s in m.sides(line):
        w = (s.a[1] + s.b[1]) / 2
        front = abs(s.t[1]) < .1 and s.t[0] > 0 and w > -10
        if s.long < 6:
            s.panel(0, s.long, m.low, top, g)
        elif front and s.long > 19 and w > -1:   # behind the columns
            back = Lifted(s, -3.4)
            s.wall(m.low, floor, dim, [Hole(t, .1, 2.2, 4.2, 'arch', .35, g, 1.2, DOOR if k == 2 else DARK, None, sill=False, code=UNLIT) for k, t in enumerate(between(.4, s.long - .4, 5))])
            back.wall(floor, top, g, row(back, 5, 7, 1.6, 3.4, .4, s.long - .4, rim=.3) + row(back, 5, 12.2, 1.4, 1.5, .4, s.long - .4, rim=.25))
            m.quad((-9.8, floor, 0), (9.8, floor, 0), (9.8, floor, -3.4), (-9.8, floor, -3.4), g)
            for k in (-9.8, 9.8):
                m.quad((k, floor, -3.4), (k, floor, -3.8), (k, top, -3.8), (k, top, -3.4), g)
        elif front:
            n = max(1, round(s.long / 3.7))
            s.wall(m.low, floor, dim, row(s, n, 1, 1.6, 3.4, .5, s.long - .5, top='arch', rim=.3, colour=g, sill=False, deep=.4))
            terrace = 28 < abs(s.a[0] + s.b[0]) / 2 < 60
            e = Lifted(s, -3.2) if terrace else s
            if terrace:
                s.quad((0, floor, 0), (s.long, floor, 0), (s.long, floor, -3.2), (0, floor, -3.2), dim)
                s.balustrade(.4, s.long - .4, floor, 1, 0, 3.6, light)
                for t in (0, s.long):
                    s.quad((t, floor, 0), (t, top, 0), (t, top, -3.2), (t, floor, -3.2), g)
            e.wall(floor, top, g, row(e, n, 7, 1.5, 3.4, .5, s.long - .5, rim=.28, colour=light) + row(e, n, 12.2, 1.4, 1.5, .5, s.long - .5, rim=.22, colour=light))
            for t in between(.5, s.long - .5, n):
                crown(m, e, t, 11, 2.5, light)
        else:
            n = max(1, round(s.long / 4.2))
            s.panel(0, s.long, m.low, floor, dim)
            s.panel(0, s.long, floor, top, g)
            for v, high in ((1.4, 2.4), (7, 3), (12, 1.6)):
                s.flat_windows(n, v, 1.4, high, .8, s.long - .8, colour=light)
        if s.long > 6:
            s.block(0, s.long, floor - .5, floor, .25, light)
            if front and w < -1 and not 28 < abs(s.a[0] + s.b[0]) / 2 < 60:
                s.pilasters([.5, s.long - .5], m.low, top, .9, .25, light, foot=0)
    m.cornice(upper, top + .9, .9, .75, light)
    f = Side(m, (-9.8, 0), (9.8, 0))
    f.columns([.9 + 17.8 * k / 5 for k in range(6)], floor, top, .62, -.75, light, 10)
    f.pediment(-.4, f.long + .4, top + .9, 3.4, .5, light, g, d=.2, thick=.5)
    for t, high in ((.4, 2.4), (f.long / 2, 3), (f.long - .4, 2.4)):
        u, _, w = f.at(t, 0, -.2)
        m.statue(u, w, top + (4.9 if 2 < t < 15 else 1.2), high, light)
    m.gable(-9.8, 9.8, -14, 0, top + .9, 3.4, TILE_ROOF, g)
    # higher corners on both sides of the middle
    for k in (-1, 1):
        a, b = sorted((k * 19.8, k * 28.3))
        block = rectangle(a, b, -11.2, -2.4)
        for s in m.sides(block):
            s.wall(top, 19.4, g, row(s, 2, 16.7, 1.3, 1.7, .8, s.long - .8, rim=.25, colour=light))
        m.cornice(block, 20.2, .8, .6, light)
        for s in m.sides(block):
            s.balustrade(.2, s.long - .2, 20.2, .9, .1, 3, light)
        for p in block:
            m.urn(*p, 21, 1.8, light)
        m.roof(grown(block, -.5), 20.3, [((a + b) / 2, -6.8)], 2, TILE_ROOF)
        # the ends of the front, with half columns and a gable
        a, b = sorted((k * 60.6, k * 88.8))
        s = Side(m, (a, -4), (b, -4))
        c = s.long / 2
        s.pilasters([c - 7.6, c - 2.6, c + 2.6, c + 7.6], floor, top, 1, .45, light)
        s.block(c - 8.6, c + 8.6, top - .1, top + 1, .9, light)
        s.pediment(c - 8.8, c + 8.8, top + 1, 2.8, .5, light, g, d=.45, thick=.4)
        m.quad((a + c - 8.8, top + 1, -3.5), (a + c, top + 3.8, -3.5), (a + c, top + 3.8, -12), (a + c - 8.8, top + 1, -8), TILE_ROOF, UNLIT)
        m.quad((a + c + 8.8, top + 1, -3.5), (a + c, top + 3.8, -3.5), (a + c, top + 3.8, -12), (a + c + 8.8, top + 1, -8), TILE_ROOF, UNLIT)
        for t in (c - 8.4, c, c + 8.4):
            u, _, w = s.at(t, 0, .4)
            m.urn(u, w, top + (4 if t == c else 1.2), 1.8, light)
    # roofs: behind the front, and over the two wings
    m.roof(grown(rectangle(-65.6, 65.6, -29.3, -7.2), .5), top + .9, [(-56, -18), (56, -18)], 4.4, TILE_ROOF)
    for k in (-1, 1):
        a, b = sorted((k * 65.6, k * 88.8))
        m.roof(grown(rectangle(a - (6 if k > 0 else 0), b + (6 if k < 0 else 0), -84.3, -4), .5), top + .9, [(k * 77, -17), (k * 77, -72)], 4.4, TILE_ROOF)
    return m


# ---------------------------------------------------------------------------------------------------------------------

def villa():
    """The pink villa of Serralves from the 1930s: smooth walls, a round bay towards the garden, and tall narrow windows."""
    m = Model('serralves villa', (-1686, 352.4), (-1676, 354.7), '#e5b6a8', '#f3ece2')
    g, dim, m.low = m.stone, '#d2a092', -3
    m.gates = [(0, -30), (10, -20), (-10, -30)]
    line = [(-27.1, -12), (-25, -12), (-25, -9.9), (-16.9, -9.9), (-16.9, -11.7), (-5.5, -11.7), (-5.5, -1.9), (-5, -.8), (-3.9, -.1), (-1.95, .2), (0, -.1), (1.1, -.8), (1.6, -1.9), (1.6, -6.5),
            (17.8, -6.5), (17.8, -5.2), (28.5, -5.2), (28.5, -17.5), (30.5, -17.5), (30.5, -20.8), (29.6, -22), (28, -22.4), (24.9, -22.4), (24.9, -20.2), (17.5, -20.2), (17.5, -13), (12.2, -13),
            (12.2, -24.1), (5.1, -24.1), (5.1, -29), (-20.6, -29), (-20.6, -24.2), (-25, -24.2), (-25, -22.1), (-27.1, -22.1)]
    m.solid(line, 9)
    top = 10.4
    m.plinth(line, .5, .1, '#b9ae9b')
    for i, s in enumerate(m.sides(line)):
        holes = []
        if i == 5:      # tall windows between ribs, beside the round bay
            s.panel(0, s.long, m.low, top, g)
            s.glazing(5.6, s.long - .5, .8, 9.4, 5, 5, .1, .1, '#d9d2c6')
            for t in range(6):
                s.block(5.5 + (s.long - 6.1) * t / 5 - .16, 5.5 + (s.long - 6.1) * t / 5 + .16, .8, top + .5, .55)
            s.flat_windows(1, 6.4, 2.2, 1.7, .6, 5, colour=dim)
            s.flat_windows(1, 1, 2.2, 2.8, .6, 5, colour=dim)
            continue
        if i == 13:
            s.panel(0, s.long, m.low, top, g)
            s.glazing(.5, 5.4, .8, 9.4, 4, 5, .1, .1, '#d9d2c6')
            for t in range(5):
                s.block(.5 + 4.9 * t / 4 - .16, .5 + 4.9 * t / 4 + .16, .8, top + .5, .55)
            s.flat_windows(2, 6.4, 2, 1.7, 6.4, s.long - .4, colour=dim)
            s.flat_windows(2, .9, 2, 2.9, 6.4, s.long - .4, colour=dim)
            continue
        if s.long > 4:
            n = max(1, round(s.long / 4.4))
            door = i == 29
            holes = row(s, n, 6.4, 2.2, 1.7, .4, s.long - .4, rim=.12, colour=dim, bars=(2, 0)) + [h for k, h in enumerate(row(s, n, 1.2, 2.2, 2, .4, s.long - .4, rim=.12, colour=dim, bars=(2, 1))) if not (door and k == n // 2)]
            if door:
                t = between(.4, s.long - .4, n)[n // 2]
                holes.append(Hole(t, .1, 2.4, 3.2, 'flat', .3, WHITE, .5, '#6d4a34', None, sill=False))
                s.block(t - 2.6, t + 2.6, 3.7, 4, 1.8, g)
        s.wall(m.low, top, g, holes)
    m.moulding(line, [(top, 0), (top, .22), (top + .35, .22), (top + .35, -.5), (top - .3, -.5)], g, False)
    m.cap(grown(line, -.5), top - .3, '#c98b6a', UNLIT)
    # the bay: a tall door to the garden, a balcony and a window above
    f = Side(m, (-5, .16), (1.1, .16))
    c = f.long / 2
    f.glazing(c - 1.2, c + 1.2, .6, 4.6, 2, 3, .05, .08)
    f.glazing(c - 1.2, c + 1.2, 6, 8.6, 2, 2, .05, .08)
    f.block(c - 1.9, c + 1.9, 5.5, 5.75, 1.1)
    f.railing(c - 1.8, c + 1.8, 5.75, .9, 1)
    m.stairs(-4.6, .7, .2, 2.4, -.4, .5, 3, '#b9ae9b')
    m.solid(rectangle(-4.6, .7, .2, 2.4), 1.2)
    # flat roofs on top of each other: the little tower
    m.box(20.5, 24.5, top - .3, 12.6, -14.5, -10.5)
    m.box(19.6, 25.4, 12.6, 12.9, -15.4, -9.6)
    m.box(21.4, 23.6, 12.9, 14.2, -13.6, -11.4)
    m.box(20.3, 24.7, 14.2, 14.5, -14.7, -10.3)
    m.box(-14, -12, top - .3, 12.2, -20, -18.6)
    return m


# ---------------------------------------------------------------------------------------------------------------------

def museum():
    """The museum in the park of Serralves: long white walls almost without windows, on a slope."""
    m = Model('serralves museum', (-1938, 333), (-1939, 332.35), '#f1eee6')
    m.gates = [(0, 10), (-3, 11)]
    m.low = -7
    main = [(-27, -21.1), (-19.9, -18), (-17.6, -12), (-9.9, -22), (-1.8, -34.6), (15.8, -24.1), (16.4, -20.8), (12.3, -23.1), (4.9, -10.8), (-3.7, 9.2), (-29.6, -12.5), (-32, -9.2), (-40.5, -10), (-40.8, -15.7), (-37.4, -15.7),
            (-53.5, -30.4), (-57.3, -35), (-60.8, -37.4), (-88.5, -60), (-98.2, -64.4), (-93.3, -76.3), (-89.9, -74.6), (-92.6, -68), (-88.4, -64.4), (-80.3, -74.1), (-70.4, -65.8), (-64.9, -61.2), (-54.1, -70.5), (-65.7, -80.2),
            (-72.5, -83.1), (-85, -96), (-77.9, -112.3), (-57.5, -103.6), (-59.6, -99.2), (-53.9, -98.8), (-53.7, -95.2), (-11, -54.2), (-2, -43.6), (-4.8, -40.1), (-8.8, -43.5), (-15.8, -34.6), (-20.2, -29.4)][::-1]
    wing = [(-64.6, -167), (-41.9, -181.6), (-33.5, -168.7), (-42.7, -161.8), (-28.4, -140.9), (-16.5, -111.9), (-23.4, -109.1), (-12, -101.9), (-15.9, -95.9), (-30, -101.3), (-29.8, -106.9), (-38.9, -128.9), (-43.4, -118.9), (-52.3, -122), (-44, -138.9)][::-1]
    for line, top in ((main, 8.2), (wing, 11)):
        if sum(p[0] * q[1] - p[1] * q[0] for p, q in zip(line, line[1:] + line[:1])) > 0:
            line = line[::-1]
        m.solid(line, top - 1)
        m.plinth(line, .9 if line[0] in main else 1.6, .06, '#c9c0ae')
        for s in m.sides(line):
            s.panel(0, s.long, m.low, top, m.stone)
            if s.long > 16:
                t = s.long * (.3 + .4 * m.luck.random())
                s.glazing(t - 3, t + 3, 1.4, 4.6, 3, 1, .06, .08, '#d8d4c8')
            elif s.long > 11:
                s.glazing(s.long / 2 - 1.3, s.long / 2 + 1.3, 4.4, 6.6, 1, 1, .06, .1, '#d8d4c8')
        m.moulding(line, [(top, 0), (top, .06), (top + .25, .06), (top + .25, -.4), (top - .35, -.4)], None, False)
        m.cap(grown(line, -.4), top - .35, '#d3cec1', UNLIT)
    for u, w, a, b, high in ((-24, -46, 8, 5, 3), (-48, -62, 9, 6, 2.6), (-66, -60, 5, 4, 2.2), (-76, -98, 7, 5, 2.6), (4, -22, 5, 4, 2.4)):   # light from above
        m.box(u - a, u + a, 7.7, 8.2 + high, w - b, w + b)
    m.quad((-3.7, 3.6, 9.2), (-29.6, 3.6, -12.5), (-32, 3.6, -9.6), (-6.1, 3.6, 12.1), m.stone)   # a roof along the way in
    m.quad((-3.7, 3.9, 9.2), (-29.6, 3.9, -12.5), (-32, 3.9, -9.6), (-6.1, 3.9, 12.1), m.stone)
    m.quad((-32, 3.6, -9.6), (-6.1, 3.6, 12.1), (-6.1, 3.9, 12.1), (-32, 3.9, -9.6), m.stone)
    return m


# ---------------------------------------------------------------------------------------------------------------------

def stand(m, s, deep, high, field, cladding, chairs, doors=6, foot=0.):
    """A side of a stadium. s: its outer wall. deep: how far it reaches in. Two tiers of seats under a roof.
    field: height of the grass. foot: height of the doors."""
    long, half = s.long, deep * .52
    s.wall(m.low, foot + 4, '#8b9095', [Hole(t, foot + .1, 3, 2.9, 'flat', .15, '#6b7075', .5, DARK, None, sill=False, code=UNLIT) for t in between(2, long - 2, doors)] if doors else [])
    s.panel(0, long, foot + 4, high, cladding)
    for k in range(int((high - foot - 5) / 1.6)):
        s.block(0, long, foot + 5 + 1.6 * k, foot + 5.25 + 1.6 * k, .18, '#7f878e', under=False)
    levels = [(-deep, field + 1.2, -half, field + 5.2), (-half - .6, field + 7, -1.6, high - 1.7)]
    for t in (0, long):   # the ends
        m.face([s.at(t, v, d) for v, d in ((m.low, 0), (m.low, -deep), (field + 1.2, -deep), (field + 5.2, -half), (field + 7, -half - .6), (high - 1.7, -1.6), (high, -1.6), (high, 0))], '#c3c4c0')
    s.panel(0, long, m.low, field + 1.2, '#d9d8d2', -deep)
    s.quad((0, field + 5.2, -half), (long, field + 5.2, -half), (long, field + 7, -half - .6), (0, field + 7, -half - .6), '#d9d8d2')
    s.panel(0, long, high - 1.7, high, '#8b9095', -1.6)
    n = round(long / 5)
    for i, (d0, v0, d1, v1) in enumerate(levels):
        for k in range(n):
            for j in range(3):
                p = lambda x, y: (long * (k + x) / n, v0 + (v1 - v0) * (j + y) / 3, d0 + (d1 - d0) * (j + y) / 3)
                s.quad(p(0, 0), p(1, 0), p(1, 1), p(0, 1), chairs[(k + j + i) % 2 if (k // 4 + i) % 3 else 2], UNLIT)
    # the roof leans up towards the field
    a, b = .9, -deep * .82
    for lift in (0, .7):
        s.quad((0, high + lift, a), (long, high + lift, a), (long, high + 2.2 + lift, b), (0, high + 2.2 + lift, b), '#e3e3de' if lift else '#a9adae', UNLIT)
    s.quad((0, high, a), (long, high, a), (long, high + .7, a), (0, high + .7, a), '#e3e3de')
    s.quad((0, high + 2.2, b), (long, high + 2.2, b), (long, high + 2.9, b), (0, high + 2.9, b), '#e3e3de')
    for t in (0, long):
        s.quad((t, high, a), (t, high + 2.2, b), (t, high + 2.9, b), (t, high + .7, a), '#e3e3de')
    for t in between(0, long, max(3, round(long / 22))):   # beams on top
        s.quad((t - .25, high + .7, 0), (t + .25, high + .7, 0), (t + .25, high + 2.9, b), (t - .25, high + 2.9, b), '#e3e3de')


def bessa():
    """The stadium of Bessa: four stands with chequered seats around the grass, one of them round on the outside."""
    m = Model('bessa', (-588.2, 13.5), (-588.665, 14.385), '#c3c4c0')
    m.low = -7
    m.gates = [(0, 1), (-60, -12), (70, -12)]
    curve = [(-61.8, -13.3), (-40.5, -6.1), (-21.7, -1.1), (0, 0), (24.9, -1.4), (48.5, -5.8), (72.1, -12.7)]
    m.solid(curve + [(84.6, -17.7), (88.5, -17.7), (88.5, -124.9), (72, -124.9), (72, -132.4), (-63, -132.4), (-63.1, -124.8), (-79.4, -124.8), (-79.3, -19.6), (-62, -19.6)], 14)
    metal, high, field = '#a9b2b8', 17.5, 4.9    # the ground rises towards the east, and the grass lies above all of it
    seats = ('#2f3338', '#e4e2da', '#8f979c')
    stand(m, Side(m, (-61.8, -14.2), (72.1, -14.2)), 17, high, field, metal, seats, 0)
    stand(m, Side(m, (88.5, -20), (88.5, -124.9)), 20, high, field, metal, seats, 0)
    stand(m, Side(m, (72, -132.4), (-63, -132.4)), 24, high + 2, field, metal, seats, 0)
    stand(m, Side(m, (-79.4, -124.8), (-79.4, -19.6)), 21, high, field, metal, seats, 6, 2.2)
    for a, b in zip(curve, curve[1:]):   # the round front of the stand towards the avenue
        s = Side(m, a, b)
        middle = a[0] in (-21.7, 0)
        s.wall(m.low, 5, '#7c3a2e' if middle else '#8b9095', row(s, 1 if middle else 3, .1, 4 if middle else 3, 3.4, rim=.15, colour='#5f2c23' if middle else '#6b7075', deep=.6, fill=DARK, bars=None, sill=False, code=UNLIT))
        s.panel(0, s.long, 5, high + .4, metal)
        for k in range(8):
            s.block(0, s.long, 5.4 + 1.5 * k, 5.7 + 1.5 * k, .18, '#7f878e', under=False)
        s.block(0, s.long, high + .4, high + 1, .3, '#e3e3de')
    m.cap(curve + [(72.1, -14.2), (-61.8, -14.2)], high + 1, '#d3d4cf', UNLIT)
    # grass with stripes, and white lines
    u0, u1, w0, w1 = -47, 57, -106, -38
    m.box(-72, 84, m.low, field + .15, -120, -24, '#6d8f4a', UNLIT)
    for k in range(12):
        a, b = u0 + (u1 - u0) * k / 12, u0 + (u1 - u0) * (k + 1) / 12
        m.quad((a, field + .3, w0), (b, field + .3, w0), (b, field + .3, w1), (a, field + .3, w1), '#6fae45' if k % 2 else '#5f9c3b', UNLIT)
    mark = lambda a, b, c, d: m.quad((a, field + .4, c), (b, field + .4, c), (b, field + .4, d), (a, field + .4, d), '#eef0e6', UNLIT)
    mid = (u0 + u1) / 2
    for a, b, c, d in ((u0, u1, w0, w0 + .3), (u0, u1, w1 - .3, w1), (u0, u0 + .3, w0, w1), (u1 - .3, u1, w0, w1), (mid - .15, mid + .15, w0, w1)):
        mark(a, b, c, d)
    for a, b in ((u0, u0 + 16.5), (u1 - 16.5, u1)):
        mark(a, b, -92.2, -91.9); mark(a, b, -52.1, -51.8)
        e = b if a == u0 else a
        mark(e - .15, e + .15, -92.2, -51.8)
    circle = regular(mid, -72, 9.15, 20)
    for p, q in zip(circle, circle[1:] + circle[:1]):
        r = lambda t: (mid + (t[0] - mid) * .965, -72 + (t[1] + 72) * .965)
        m.quad((p[0], field + .4, p[1]), (q[0], field + .4, q[1]), (r(q)[0], field + .4, r(q)[1]), (r(p)[0], field + .4, r(p)[1]), '#eef0e6', UNLIT)
    # floodlights in the corners
    for u, w in ((-66, -17), (77, -17), (80, -128), (-71, -128)):
        m.box(u - .5, u + .5, m.low, 33, w - .5, w + .5, '#9aa1a6', UNLIT)
        m.solid(rectangle(u - .6, u + .6, w - .6, w + .6), 14)
        x, y = 5 - u, -72 - w
        d = math.hypot(x, y); x, y = x / d, y / d
        p = lambda e, v, o: (u - y * e + x * o, v, w + x * e + y * o)
        m.quad(p(-4, 31, .8), p(4, 31, .8), p(4, 36, .4), p(-4, 36, .4), '#6e767c', UNLIT)
        m.quad(p(-4, 31, .6), p(4, 31, .6), p(4, 36, .2), p(-4, 36, .2), '#6e767c', UNLIT)
        for i in range(5):
            for j in range(3):
                m.quad(*(p(-3.8 + 1.55 * i + a, 31.3 + 1.6 * j + b, .92) for a, b in ((0, 0), (1.3, 0), (1.3, 1.2), (0, 1.2))), '#f6f3e4', UNLIT)
    return m


# ---------------------------------------------------------------------------------------------------------------------

def glass_building():
    """The Edifício Transparente between the park and the sea: a white frame filled with glass on both long sides."""
    m = Model('edificio transparente', (-4325.2, -979.6), (-4301.6, -932), '#eceae1', '#eceae1')
    g, m.low = m.stone, -4
    m.gates = [(0, -16), (-50, -16), (50, -16)]
    line = rectangle(-52.3, 52.3, -15.3, 0)
    m.solid(line, 15)
    top, n, k = 17.6, 36, 6
    front, right, back, left = m.sides(line)
    for s in (front, back):
        s.panel(0, s.long, m.low, .3, '#c9c4b6')
        for j in range(k):
            v0, v1 = .3 + 2.6 * j, .3 + 2.6 * (j + 1)
            for i in range(n):
                a, b = s.long * i / n, s.long * (i + 1) / n
                s.panel(a + .1, b - .1, v0, v1, PANE, -.55, m.window())
            s.block(0, s.long, v1 - .16, v1 + .16, .55, d=-.55)
        s.panel(0, s.long, .3 + 2.6 * k, top, PANE, -1.6, m.window())
        for i in range(n + 1):
            t = min(s.long - .16, max(.16, s.long * i / n))
            s.block(t - .16, t + .16, .3, top if i % 3 == 0 else .3 + 2.6 * k, .55, d=-.55, under=False)
    for s, way in ((right, 1), (left, -1)):   # white ends with a slanting pane
        s.panel(0, s.long, m.low, top, g)
        a, b = (0, 1) if way > 0 else (s.long, -1)
        for j in range(5):
            v0, v1 = .6 + 3.3 * j, .6 + 3.3 * (j + 1) - .4
            e0, e1 = 5.2 + .75 * (v0 > 9) * (v0 - 9), 5.2 + .75 * (v1 > 9) * (v1 - 9)
            s.quad((a + b * .5, v0, .12), (a + b * e0, v0, .12), (a + b * e1, v1, .12), (a + b * .5, v1, .12), PANE, m.window())
            for e in (.5, 2.1, 3.7):
                s.panel(*sorted((a + b * e - .08, a + b * e + .08)), v0, v1, g, .2)
    m.moulding(line, [(top, 0), (top, 1.3), (top + .55, 1.3), (top + .55, 0)], None, True)
    m.cap(line, top + .55, '#d8d5ca', UNLIT)
    m.box(-30, -18, top + .5, top + 2.6, -11, -5)
    m.box(14, 34, top + .5, top + 2.2, -11, -6)
    return m


# ---------------------------------------------------------------------------------------------------------------------

def lookout(m, u, w, v, r=1.15):
    """A small round sentry box that hangs on the corner of a fort."""
    m.lathe(u, w, [(v - 2.4, .15), (v - 1.5, .6), (v - .4, r), (v - .1, r + .2), (v + .1, r + .2), (v + .1, r), (v + 2.2, r), (v + 2.3, r + .22), (v + 2.55, r + .22)], 8)
    m.dome(u, w, r + .05, v + 2.55, 1, 8, None, m.light, 3)
    m.lathe(u, w, [(v + 3.5, .12), (v + 3.75, .26), (v + 4, .22), (v + 4.2, .02)], 6)
    for k in range(0, 8, 2):
        for s in m.sides(regular(u, w, r, 8))[k:k + 1]:
            s.panel(s.long / 2 - .14, s.long / 2 + .14, v + .8, v + 1.7, DARK, .03, UNLIT)


def queijo():
    """The Castelo do Queijo, a small fort of the seventeenth century on the rocks by the sea."""
    m = Model('castelo do queijo', (-4491.4, -662), (-4487.2, -670.3), '#b7ab93')
    g, dim, light = m.stone, '#a1957d', '#c8bca4'
    m.gates = [(0, 2), (-4, 2), (4, 2)]
    line = [(-27.9, 10.8), (-9.4, 5.3), (-9.4, 0), (9.3, 0), (9.3, 5.2), (27.9, 10.2), (22.2, -15), (5.6, -23.8), (-18.6, -18.7)]
    m.solid(grown(line, .8), 7)
    deck = 6.9
    m.moulding(line, [(m.low, 1.3), (deck, 0), (deck, .3), (deck + .35, .3), (deck + .35, 0), (deck + 1.7, -.12), (deck + 1.7, -1.3), (deck + .2, -1.3)], None, False)
    m.cap(grown(line, -1.3), deck + .2, dim, UNLIT)
    for i, s in enumerate(m.sides(line)):   # openings for guns, towards the sea and in the flanks
        if s.long > 15 and i != 2:
            for t in between(3, s.long - 3, round(s.long / 6)):
                s.panel(t - .55, t + .55, deck + .75, deck + 1.72, DARK, .06, UNLIT)
        for v in (1.6, 3.9):
            Slope(m, s.a, s.b, deck, -1.3 / (deck - m.low)).block(0, s.long, v, v + .12, .05, dim, under=False)
    for u, w in ((-27.6, 10.4), (27.6, 9.9), (22, -14.8), (-18.4, -18.4)):
        lookout(m, u, w, deck + .5)
    # the gate
    f = Side(m, (-3.6, 1.1), (3.6, 1.1))
    c = f.long / 2
    f.wall(m.low, deck + .4, light, [Hole(c, .1, 2.1, 3.5, 'arch', .4, g, .7, '#5b3b4a', None, sill=False)])
    for t in (0, f.long):
        f.quad((t, m.low, 0), (t, m.low, -1.4), (t, deck + .4, -1.4), (t, deck + .4, 0), light)
    f.quad((0, deck + .4, 0), (f.long, deck + .4, 0), (f.long, deck + .4, -1.4), (0, deck + .4, -1.4), light)
    f.panel(c - .75, c + .75, 4.5, 5.9, g, .1)
    f.pediment(c - 1.6, c + 1.6, deck + .4, .8, .3, light)
    # the houses inside, whose roofs look over the wall
    for u0, u1, w0, w1 in ((-9, -2.6, -8.5, -3), (2.6, 9, -8.5, -3), (-8, 8, -15.5, -10)):
        for s in m.sides(rectangle(u0, u1, w0, w1)):
            s.panel(0, s.long, deck, 9.1, '#ded6c4')
            s.flat_windows(max(1, round(s.long / 3.4)), deck + .7, .8, 1, colour=light)
        m.roof(grown(rectangle(u0, u1, w0, w1), .35), 9.1, [(u0 + 2.4, (w0 + w1) / 2), (u1 - 2.4, (w0 + w1) / 2)], 1.9, TILE_ROOF)
    for u in (-3, 0, 3):
        m.lathe(u, -1.9, [(deck, .09), (deck + 7, .05), (deck + 7.1, .12), (deck + 7.3, .02)], 5, '#dcdcd6', code=UNLIT)
    return m


def fort():
    """The fort of São João Baptista at the mouth of the Douro: low walls outside, higher ones inside, and in the yard an old house and church."""
    m = Model('fort of foz', (-3205, 1490), (-3206, 1490), '#b3a78f')
    g, dim, light = m.stone, '#9d917a', '#c4b8a0'
    m.gates = [(0, 0), (-54, -20), (30, 4)]
    outer = [(-52.3, -24.2), (-48.5, -15.5), (-56, 3.6), (-51.3, 10.5), (-10.6, .6), (-11, -5.3), (11.7, -5.5), (12.2, -1.1), (51.1, 4.8), (57.5, -.5), (58, -6.6), (47.2, -38.2), (54.1, -41.3), (61.9, -54.6), (24.6, -76.4), (-.2, -75.4), (-22, -60), (-49, -62.1), (-46.9, -45.5), (-49.1, -27.6)]
    inner = [(-39.2, -15.3), (-43.8, -3.4), (-19.7, -6.7), (-19.6, -11.1), (17.6, -11.5), (17.2, -6.7), (35.7, -3), (32.5, -20.2), (28.3, -20.8), (28.4, -35.2), (30.5, -35.5), (35, -56.7), (17.4, -53.8), (16.4, -46.5), (-22.3, -48.1), (-22.5, -52.6), (-38.4, -52.7), (-37.4, -39.8), (-37.3, -27.1)]
    m.solid(grown(outer, .4), 5)     # the walls are thicker at their foot
    low, high = 4.6, 9.4
    m.moulding(outer, [(m.low, .9), (low, 0), (low + .9, -.1), (low + .9, -1.1), (low, -1.1), (low, -4.6)], None, False)
    second = grown(outer, -4.4)
    m.moulding(second, [(low - .4, 0), (high - .3, -.9), (high - .3, -.6), (high, -.6), (high, -.9), (high + 1, -1), (high + 1, -2), (high, -2)], None, False)
    bridge = grown(second, -2)
    ring(m, bridge, inner, high, '#a7a184')
    for s in m.sides(inner[::-1]):   # the yard
        s.panel(0, s.long, m.low, high, dim)
    for i, s in enumerate(m.sides(outer)):   # holes to shoot through
        if s.long > 8:
            for t in between(1.5, s.long - 1.5, round(s.long / 5)):
                Slope(m, s.a, s.b, low, -.9 / (low - m.low)).panel(t - .35, t + .35, 2, 2.6, DARK, .06, UNLIT)
    for i, s in enumerate(m.sides(second)):
        if s.long > 9:
            t = Slope(m, s.a, s.b, low, -.9 / (high - low))
            t.block(0, s.long, 7, 7.12, .04, dim, under=False)
            for q in between(2, s.long - 2, round(s.long / 7)):
                Lifted(s, -.95).panel(q - .6, q + .6, high + .25, high + 1.02, DARK, .08, UNLIT)
    for k in (3, 9, 13, 14):
        u, w = second[k]
        m_u, m_w = sum(p[0] for p in second) / len(second), sum(p[1] for p in second) / len(second)
        d = math.hypot(u - m_u, w - m_w)
        lookout(m, u - (u - m_u) / d * 1.1, w - (w - m_w) / d * 1.1, high + .3)
    # the gate house, towards the city
    p = [m.local(*q) for q in ((-3145.9, 1516.3), (-3152.7, 1510.4), (-3158, 1515.4), (-3150.9, 1521.7))]
    p = p if sum(a[0] * b[1] - a[1] * b[0] for a, b in zip(p, p[1:] + p[:1])) < 0 else p[::-1]
    m.solid(p, 6)
    sides = m.sides(p)
    face = max(sides, key=lambda s: s.n[0] * -1 + s.n[1])
    for s in sides:
        c = s.long / 2
        s.wall(m.low, 6.4, light if s is face else g, [Hole(c, .1, 2.8, 4.2, 'arch', .5, g, 1, '#4a3b30', None, sill=False)] if s is face else [])
        if s is face:
            s.pilasters([.8, 2, s.long - 2, s.long - .8], 0, 6, .8, .3, light)
            s.pediment(-.2, s.long + .2, 7.1, 2.1, .5, light, g, thick=.4)
    m.cornice(p, 7.1, .8, .5, light)
    m.roof(p, 7.1, [(sum(q[0] for q in p) / 4, sum(q[1] for q in p) / 4)], 1.8, TILE_ROOF)
    # in the yard: a long old house and the church with eight sides
    loc = lambda x0, x1, z0, z1: rectangle(-(x1 + 3205), -(x0 + 3205), -(z1 - 1490), -(z0 - 1490))
    for line, top in ((loc(-3225.6, -3217.4, 1508.2, 1524.4), 11.6), (loc(-3225.6, -3180.5, 1524.3, 1529.6), 11.6), (loc(-3180, -3168.4, 1506, 1538.6), 12.4)):
        for s in m.sides(line):
            s.panel(0, s.long, m.low, top, '#e8e0cf')
            n = max(1, round(s.long / 3.6))
            s.flat_windows(n, 4, 1, 1.7, colour=light)
            s.flat_windows(n, 8.6, 1, 1.7, colour=light)
        m.cornice(line, top + .4, .5, .35, light)
        a, b = line[0], line[2]
        u0, u1, w0, w1 = min(a[0], b[0]), max(a[0], b[0]), min(a[1], b[1]), max(a[1], b[1])
        e = min(u1 - u0, w1 - w0) / 2
        m.roof(grown(line, .4), top + .4, [(u0 + e, w0 + e), (u1 - e, w1 - e)] if u1 - u0 > w1 - w0 else [((u0 + u1) / 2, w0 + e), ((u0 + u1) / 2, w1 - e)], 2, TILE_ROOF)
    u, w = m.local(-3186.4, 1515.6)
    eight = regular(u, w, 6.4, 8)
    for i, s in enumerate(m.sides(eight)):
        s.wall(m.low, 13.4, '#e8e0cf', [Hole(s.long / 2, 9.6, 1, 2.2, 'arch', .25, light)] if i % 2 else [])
        s.pilasters([0], 0, 13.4, .6, .15, light)
    m.cornice(eight, 14, .6, .45, light)
    m.dome(u, w, 6.1, 14, 3.4, 12, '#efe9dc', m.light)
    m.lathe(u, w, [(17.3, .8), (18.4, .75), (18.6, .95), (19.3, .1)], 8, light)
    m.cross(u, w, 19.2, 1.1, IRON, .05)
    return m


def ring(m, outer, inner, v, colour):
    """A level surface with a hole: each stretch of the outer edge is joined with the nearest corner inside, and the other way around."""
    near = lambda p, l: min(range(len(l)), key=lambda k: math.dist(l[k], p))
    n = len(inner)
    way = lambda l: sum(a[0] * b[1] - a[1] * b[0] for a, b in zip(l, l[1:] + l[:1])) > 0
    inner = inner if way(inner) == way(outer) else inner[::-1]
    start = near(outer[0], inner)
    i, j, a, b = 0, 0, len(outer), n
    while i < a or j < b:   # like a zip: always the shorter of the two possible next steps
        p, q = outer[i % a], inner[(start + j) % n]
        p1, q1 = outer[(i + 1) % a], inner[(start + j + 1) % n]
        if j == b or i < a and math.dist(p1, q) <= math.dist(p, q1):
            m.tri(*((u, v, w) for u, w in (p, p1, q)), colour, UNLIT); i += 1
        else:
            m.tri(*((u, v, w) for u, w in (p, q1, q)), colour, UNLIT); j += 1


# ---------------------------------------------------------------------------------------------------------------------

def pergola():
    """The pergola on the promenade of Foz: two rows of columns with beams on top, along the curve of the shore."""
    m = Model('pergola', (-3922.5, 535.9), (-3919, 542.1), '#ecdcb0')
    m.low = -3
    sea = [(-34.7, -2.2), (-28.3, -1.3), (-22.1, -1), (-7, 0), (7, 0), (21.6, -2.1), (35.1, -5.4), (48.1, -8.1)]
    land = [(-34.7, -5.9), (-26.7, -6.2), (-21.9, -6.4), (-5.9, -5.8), (7.5, -6.3), (20.6, -8), (34.5, -10.4), (47.4, -12.9)]
    m.gates = sea[1:7:2] + land[1:7:2]
    m.solid(sea + land[::-1], 4)

    def along(l, n):
        """n + 1 points on a line, equally far apart."""
        far = [0]
        for a, b in zip(l, l[1:]):
            far.append(far[-1] + math.dist(a, b))
        for k in range(n + 1):
            t = far[-1] * k / n
            i = min(len(l) - 2, max(i for i in range(len(l)) if far[i] <= t + 1e-9))
            f = (t - far[i]) / (far[i + 1] - far[i])
            yield l[i][0] + (l[i + 1][0] - l[i][0]) * f, l[i][1] + (l[i + 1][1] - l[i][1]) * f
    n, high = 24, 4.1
    a, b = list(along(grown(sea + land[::-1], -.6)[:len(sea)], n)), list(along(grown(sea + land[::-1], -.6)[len(sea):][::-1], n))
    m.moulding(sea + land[::-1], [(m.low, 0), (.15, 0)], '#c9bfa8', False)
    m.cap(sea + land[::-1], .15, '#cfc6b0')
    for p, q in zip(a, b):
        for u, w in (p, q):
            m.lathe(u, w, [(.15, .42), (.55, .42), (.6, .3), (high - .45, .25), (high - .4, .36), (high, .4)], 7)
        s = Side(m, p, q)
        s.block(-.9, s.long + .9, high + .45, high + .8, .22, d=-.11)     # across, sticking out on both sides
        s.quad((-.9, high + .45, -.11), (s.long + .9, high + .45, -.11), (s.long + .9, high + .8, -.11), (-.9, high + .8, -.11), m.stone)
    for row_ in (a, b):
        for k, (p, q) in enumerate(zip(row_, row_[1:])):
            s = Side(m, p, q)
            s.block(0, s.long, high, high + .5, .4, d=-.2)
            s.panel(0, s.long, high, high + .5, m.stone, -.2)
            if row_ is a:
                s.balustrade(.3, s.long - .3, .15, .95, 0, 9, gap=.5)
    for p, q, p1, q1 in zip(a, b, a[1:], b[1:]):   # thinner beams between
        for f in (1 / 3, 2 / 3):
            c, d = ((x[0] + (y[0] - x[0]) * f, x[1] + (y[1] - x[1]) * f) for x, y in ((p, p1), (q, q1)))
            s = Side(m, c, d)
            s.block(-.6, s.long + .6, high + .48, high + .7, .14, d=-.07)
            s.panel(-.6, s.long + .6, high + .48, high + .7, m.stone, -.07)
    return m


def lighthouse():
    """The lighthouse of Felgueiras at the end of its pier: a tower of granite with six sides, and a red lantern."""
    m = Model('felgueiras lighthouse', (-3435.2, 1766.2), (-3436.8, 1763.6), '#bdb199')
    m.low, w = -3, -3.4
    m.gates = [(0, 1), (0, -3)]
    m.solid(rectangle(-1.9, 1.9, -5.2, 0), 8)
    six = lambda r: regular(0, w, r, 6)
    m.moulding(six(1.95), [(m.low, .2), (.4, .2), (.5, 0), (7.6, -.22), (7.7, .1), (8, .42), (8.3, .42)])
    tower = [Slope(m, s.a, s.b, .5, -.22 / 7.1) for s in m.sides(six(1.95))]
    for v in (3.6, 5.8):
        for s in (tower[0], tower[3]):
            s.panel(s.long / 2 - .45, s.long / 2 + .45, v, v + 1.2, RED, .05)
            s.panel(s.long / 2 - .28, s.long / 2 + .28, v + .16, v + 1.04, PANE, .11, m.window())
    for v in (1.6, 2.8, 4, 5.2, 6.4):
        for s in tower:
            s.block(0, s.long, v, v + .06, .02, '#a1957d', under=False)
    for s in m.sides(six(2.25)):   # gallery
        s.railing(0, s.long, 8.3, .95)
    m.lathe(0, w, [(8.3, 1.15), (9.4, 1.15), (9.5, 1.25), (9.6, 1.25)], 10, RED)
    m.lathe(0, w, [(9.6, .95), (10.9, .95)], 10, '#f7ecc4', code=CLOCK)
    for u, y in regular(0, w, 1, 5):
        m.box(u - .06, u + .06, 9.6, 10.9, y - .06, y + .06, RED)
    m.lathe(0, w, [(10.8, 1.2), (11, 1.25), (11.5, 1), (11.9, .55), (12.1, .18), (12.3, .3), (12.5, .28), (12.7, .05), (13.7, .03)], 10, RED)
    # the white house at its foot, with a round roof
    f = Side(m, (-1.55, 0), (1.55, 0))
    f.wall(m.low, 2.1, WHITE, [Hole(1.55, .1, 1.1, 1.95, 'flat', .02, WHITE, .15, RED, None, sill=False)])
    arch = [(-1.55 * math.cos(math.pi * k / 10), 2.1 + 1.55 * math.sin(math.pi * k / 10)) for k in range(11)]
    m.face([(u, v, 0) for u, v in arch], WHITE)
    for (u, v), (x, y) in zip(arch, arch[1:]):
        m.quad((u, v, .1), (x, y, .1), (x, y, w), (u, v, w), WHITE)
    for u in (-1.55, 1.55):
        m.quad((u, m.low, 0), (u, 2.1, 0), (u, 2.1, w), (u, m.low, w), WHITE)
    return m


def poet():
    """The statue in front of City Hall: a man in a long coat on a block of granite."""
    m = Model('statue at city hall', (2140.5, 1444.4), (2141.5, 1444.4), '#cfc4ae')
    m.low, w = -2, -1.4
    m.gates = [(0, 0)]
    square = lambda r: rectangle(-r, r, w - r, w + r)
    m.solid(square(1.4), 3)
    m.prism(square(1.4), m.low, .35, '#b9ae9b')
    m.moulding(square(.95), [(.35, .12), (.6, .12), (.7, 0), (2.5, -.06), (2.6, .12), (2.8, .12)])
    m.lathe(0, w, [(2.8, .55), (3, .52), (3.2, .36), (4.4, .42), (5.2, .5), (5.5, .46), (5.7, .2), (5.8, .15), (5.9, .25), (6.15, .27), (6.35, .2), (6.42, .02)], 9, BRONZE)
    for k in (-1, 1):   # arms, one of them with a book
        m.quad((k * .42, 5.5, w + .1), (k * .66, 5.3, w + .1), (k * .6, 4.4, w + .3), (k * .4, 4.4, w + .3), BRONZE)
        m.quad((k * .66, 5.3, w + .1), (k * .66, 5.3, w - .15), (k * .6, 4.4, w - .1), (k * .6, 4.4, w + .3), BRONZE)
    m.box(-.3, .1, 4.5, 4.62, w + .3, w + .62, BRONZE)
    return m


def along(line, n):
    """n + 1 places at equal distances on a line of points."""
    at = [0.]
    for p, q in zip(line, line[1:]):
        at.append(at[-1] + math.dist(p, q))
    out = []
    for k in range(n + 1):
        d = at[-1] * k / n
        i = min(len(line) - 2, max(0, sum(a <= d for a in at) - 1))
        f = (d - at[i]) / (at[i + 1] - at[i])
        out.append(tuple(a + (b - a) * f for a, b in zip(line[i], line[i + 1])))
    return out


def shells(m, inner, outer, v, colour):
    """A roof in front of a door that looks like a row of shells, on thin posts."""
    n, k = len(inner) - 1, 5
    for (a, b), (c, d) in zip(zip(inner, inner[1:]), zip(outer, outer[1:])):
        at = lambda p, q, f: (p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f)
        for i in range(k):
            f, g = i / k, (i + 1) / k
            y, z = (v + .95 * math.sin(math.pi * e) for e in (f, g))
            (u0, w0), (u1, w1), (u2, w2), (u3, w3) = at(a, b, f), at(a, b, g), at(c, d, g), at(c, d, f)
            for lift, tint in ((0, '#efe2b4'), (.22, colour)):
                m.quad((u3, y + .5 + lift, w3), (u2, z + .5 + lift, w2), (u1, z + lift, w1), (u0, y + lift, w0), tint)
            m.quad((u3, y + .5, w3), (u2, z + .5, w2), (u2, z + .72, w2), (u3, y + .72, w3), colour)
    for p, q in zip(inner, outer):
        u, w = p[0] + (q[0] - p[0]) * .8, p[1] + (q[1] - p[1]) * .8
        m.lathe(u, w, [(m.low, .13), (v + .55, .13)], 6, '#f4f1e6')


def bom_sucesso():
    """The market of the 1950s: a bent hall with a high round roof on walls of glass, above a low ring of shops."""
    m = Model('bom sucesso market', (566.0, 747.0), (566.0, 757.0), '#d9c79a', '#eceae0')
    g, stone, white = m.stone, '#c3b18c', '#eceae0'
    m.gates = [(0, 2), (20, 2)]
    curve = [(-4.3, -.1), (1.9, -.5), (6.7, -1.4), (13.3, -2.1), (19.8, -3.7), (24.6, -5.4), (29.1, -7.6), (33.5, -10.2), (38.1, -12.1), (43.1, -15.3), (48.5, -20.3)]
    line = [(-57.9, -11.2), (-12.8, -1.3)] + curve + [(79.8, -55.4), (46.3, -85), (15.7, -56.3), (4.9, -50.7), (-6.4, -49.1), (-48.1, -54.9)]
    m.solid(line, 8)
    eaves = 7.4
    for s in m.sides(line):
        n = max(1, round(s.long / 5))
        s.panel(0, s.long, m.low, .5, stone)
        s.panel(0, s.long, .5, 3.9, stone)
        s.panel(0, s.long, 3.9, eaves, g)
        for t in between(0, s.long, n):
            h = s.long / n / 2 - .35
            s.glazing(t - h, t + h, .5, 3.5, max(1, round(h)), 1, .06, .08)
            s.glazing(t - h, t + h, 4.9, 6.5, max(1, round(h * 1.4)), 1, .06, .08)
        s.block(0, s.long, 3.8, 4.2, .5, white)
        s.block(0, s.long, eaves, eaves + .5, .6, white)
    m.cap(line, eaves + .45, '#c9c4b6', UNLIT)
    # the hall: bays of glass that lean inwards, and a round roof on top
    outer = [(-47.5, -19.3), (-9.2, -10.9), (-2.6, -10.2), (4.1, -10.3), (10.7, -11.2), (17.2, -12.9), (23.5, -15.3), (29.5, -18.5), (35.1, -22.4), (40.2, -26.9), (66.1, -56.4)]
    inner = [(-41.7, -45.8), (-3.4, -37.3), (.6, -37), (4.6, -37.3), (8.5, -38), (12.7, -39.5), (16.7, -41.7), (20.2, -44.4), (46.2, -73.9)]
    n, foot, high = 34, eaves + .45, 11.6
    a, b = along(outer, n), along(inner, n)
    shape = [(0, 0), (.035, .28), (.09, .52), (.17, .72), (.28, .88), (.4, .97), (.5, 1)]
    shape += [(1 - f, v) for f, v in shape[-2::-1]]
    at = lambda k, j, lift=0.: (lambda p, q, f, v: (p[0] + (q[0] - p[0]) * f, foot + v * high + lift, p[1] + (q[1] - p[1]) * f))(a[k], b[k], *shape[j])
    mix = lambda p, q, f: tuple(x + (y - x) * f for x, y in zip(p, q))
    last = len(shape) - 1
    for k in range(n):
        for j in range(last):
            p, q, r, s = at(k, j), at(k + 1, j), at(k + 1, j + 1), at(k, j + 1)
            if 3 <= j < last - 3:
                m.quad(p, q, r, s, '#dcd8cb', UNLIT)
                continue
            m.quad(p, q, r, s, white)
            pane = lambda f, e: (lambda c: (c[0], c[1] + .05, c[2]))(mix(mix(p, q, f), mix(s, r, f), e))
            out = .1 if j < 3 else -.1   # in front of the frame
            du, dw = (a[k][0] - b[k][0]) / 27 * out, (a[k][1] - b[k][1]) / 27 * out
            for f0, f1 in ((.06, .47), (.53, .94)):
                m.quad(*((x + du, y, z + dw) for x, y, z in (pane(f0, .07), pane(f1, .07), pane(f1, .93), pane(f0, .93))), PANE, m.window())
    for k in (0, n):   # the closed ends
        for j in range(last):
            p, q = at(k, j), at(k, j + 1)
            m.quad((p[0], foot, p[2]), (q[0], foot, q[2]), q, p, g)
            for lift in (0,):
                e = -1 if k == 0 else 1
                x, z = (a[k][0] - a[k - e][0]), (a[k][1] - a[k - e][1])
                l = math.hypot(x, z) / .5
                m.quad(p, q, (q[0] + x / l, q[1], q[2] + z / l), (p[0] + x / l, p[1], p[2] + z / l), white)
                m.quad((p[0] + x / l, p[1], p[2] + z / l), (q[0] + x / l, q[1], q[2] + z / l), (q[0] + x / l, q[1] - .6, q[2] + z / l), (p[0] + x / l, p[1] - .6, p[2] + z / l), white)
    front = [(6.7, -1.4), (13.3, -2.1), (19.8, -3.7), (24.6, -5.4), (29.1, -7.6), (33.5, -10.2)]
    edge = [(6.8, 4.9), (14.4, 4.6), (21.8, 3), (27.2, 1), (32.3, -1.6), (37, -4.8)]
    shells(m, front, edge, 7, white)
    m.over.append(edge + front[::-1])
    door, far = [(15.7, -56.3), (10.3, -53.5), (4.9, -50.7), (-.8, -49.9), (-6.4, -49.1)], [(7.5, -63.2), (4.6, -61.2), (2.5, -60.2), (-.4, -59.5), (-3.4, -59.6)]
    shells(m, door, far, 6.4, white)
    m.over.append(far + door[::-1])
    return m


def foz_church():
    """The white church of São João Baptista: granite edges, a gable with a bend, and a bell in each of two small towers."""
    m = Model('foz church', (-2710.95, 1535.8), (-2703.3, 1532.3), '#c0b49e')
    g, dim, wall, m.low = m.stone, '#a99d87', '#f3f0e8', -8
    m.gates = [(0, 2), (4, 2)]
    nave, choir, chapel = rectangle(-8.4, 8.4, -31.4, 0), rectangle(-6, 6, -46.3, -31.4), rectangle(-3.6, 3.6, -52.2, -46.3)
    house = [(-25.7, -.7), (-8.4, -.7), (-8.4, -37.8), (-15.2, -37.8), (-15.2, -30.5), (-25.7, -30.5)]
    for o, h in ((nave, 13), (choir, 11), (chapel, 8), (house, 7)):
        m.solid(o, h)
    f, right, back, left = m.sides(nave)
    c, eaves = 8.4, 13
    f.wall(m.low, eaves, wall, [Hole(c, .3, 2.2, 3.9, 'flat', .5, g, .7, '#4a3a30', None, sill=False), Hole(c, 6.3, 1.3, 2.7, 'arch', .4, g, .5, dim, None)]
           + [Hole(c + k * 3.6, 5.6, 1.1, 2.2, 'arch', .35, g, .4, dim, None) for k in (-1, 1)] + [Hole(c + k * 3.6, 9.2, 1.5, 2.3, 'flat', .35, g) for k in (-1, 1)] + [Hole(c, 10.4, 1.6, 1.1, 'flat', .3, g, bars=(1, 0))])
    f.pediment(c - 1.9, c + 1.9, 4.8, .9, .6)
    f.pilasters([c - 1.6, c + 1.6], .2, 4.6, .5, .35)
    for k in (-1, 0, 1):
        crown(m, f, c + k * 3.6, 9.5 if k == 0 else 8.3, 2.1, g, .4)
    m.statue(0, -.2, 6.4, 1.9, '#e6ddc9')
    f.block(0, f.long, m.low, .8, .15)
    f.pilasters([.65, f.long - .65], .8, eaves, 1.3, .25, foot=0)
    for s in (f, right, left):
        s.block(0, s.long, eaves, eaves + .8, .5)
    half = [(4.3, 0), (4.1, 1.2), (3.2, 1.7), (2.9, 3), (2, 3.9), (1, 4.5), (0, 4.7)]
    line = [(c - a, eaves + .8 + b) for a, b in half] + [(c + a, eaves + .8 + b) for a, b in half[-2::-1]]
    for p, q in zip(line, line[1:]):
        for e in (0, -.8):
            f.quad((p[0], eaves + .8, e), (q[0], eaves + .8, e), (*q, e), (*p, e), wall)
        f.quad((p[0], p[1] - .35, .25), (q[0], q[1] - .35, .25), (*q, .25), (*p, .25), g)
        f.quad((*p, .25), (*q, .25), (*q, -.8), (*p, -.8), g)
        f.quad((p[0], p[1] - .35, 0), (q[0], q[1] - .35, 0), (q[0], q[1] - .35, .25), (p[0], p[1] - .35, .25), g)
    m.clock(f, c, eaves + 2.7, .75, .1, dim)
    m.cross(0, -.4, eaves + 5.4, 1.7)
    for k in (-1, 1):   # the two small towers
        t = rectangle(*sorted((k * 8.3, k * 4.3)), -4, -.1)
        for s in m.sides(t):
            h = s.long / 2
            s.wall(eaves + .8, eaves + 5.4, wall, [Hole(h, eaves + 1.7, 1.4, 2.9, 'arch', .3, g, .7, DARK, None, code=UNLIT)])
            s.pilasters([.3, s.long - .3], eaves + .8, eaves + 5.4, .6, .12, foot=0)
        m.cornice(t, eaves + 6, .6, .4)
        m.roof(t, eaves + 6, [(k * 6.3, -2.05)], 1.7, g, .1, None)
        for q in t:
            m.urn(*q, eaves + 6, 1.2)
        m.lathe(k * 6.3, -2.05, [(eaves + 7.4, .4), (eaves + 8, .5), (eaves + 8.9, .05)], 6)
    for s in (right, left):
        s.wall(m.low, eaves, wall, row(s, 4, 8.4, 1.5, 2.6, 5, s.long - 1, rim=.3))
        s.block(0, s.long, m.low, .8, .15)
        s.pilasters([.5, s.long - .5], .8, eaves, .9, .2, foot=0)
    back.wall(m.low, eaves, wall)
    m.gable(-8.4, 8.4, -31.4, -.8, eaves + .8, 4, TILE_ROOF, wall, over=.4)
    for o, high, rise in ((choir, 10.4, 3), (chapel, 7.6, 2)):
        for s in m.sides(o):
            s.wall(m.low, high, wall, row(s, max(1, round(s.long / 5)), high - 4.4, 1.2, 2, rim=.25))
            s.block(0, s.long, m.low, .8, .12)
            s.pilasters([.4, s.long - .4], .8, high, .7, .15, foot=0)
        m.cornice(o, high + .6, .6, .4)
        m.gable(o[0][0], o[1][0], o[2][1], o[0][1], high + .6, rise, TILE_ROOF, wall, over=.35)
    for s in m.sides(house):
        n = max(1, round(s.long / 3.4))
        s.wall(m.low, 6.8, wall, [Hole(t, v, 1.1, h, 'flat', .22, g) for t in between(.6, s.long - .6, n) for v, h in ((-2, 1.8), (3.6, 1.9))] if s.long > 4 else [])
        s.pilasters([.35, s.long - .35], m.low, 6.8, .6, .12, foot=0, head=0)
    m.cornice(house, 7.4, .6, .4)
    m.roof(house, 7.4, [(-17, -9), (-14.5, -26)], 2.6, TILE_ROOF, .3)
    return m


LANDMARKS = [casa_da_musica, monument, cristal, santo_antonio, villa, museum, bessa, glass_building, queijo, fort, pergola, lighthouse, poet,
             bom_sucesso, foz_church]
