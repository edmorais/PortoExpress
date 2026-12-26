"""The landmarks of the historic centre: Clérigos, City Hall, São Bento, the cathedral, Bolhão, Santo Ildefonso and the
Teatro São João. See landmarks.py.
"""
import math
from model_kit import (COPPER, DARK, DOOR, FLOODLIT, IRON, SLATE, TILE_ROOF, UNLIT, WHITE, WINE, ZINC, Hole, Lifted, Model,
                       Side, between, crown, dormer, grown, mirrored, rectangle, regular, row, spokes)


# ---------------------------------------------------------------------------------------------------------------------

def clerigos():
    """A baroque church on a hill: the front looks down the street, behind it an oval nave, a long house, and the tower."""
    m = Model('clerigos', (1881.43, 1865.02), (1881.08, 1864.08), '#cdbda1')
    g, roof = m.stone, TILE_ROOF
    m.gates = [(0, 1), (-6, 1), (6, 1)]
    nave = [(7.2, -2.3), (7.2, -6.7), (8, -8.2), (9, -9.9), (9.75, -12.3), (10, -13.7), (10, -20.5), (9.7, -21.8), (8.9, -24.3), (7.8, -25.8), (7.6, -27.7), (7.5, -35.1)]
    house = [(7.5, -35.1), (7.9, -51.2), (8, -56), (4.6, -66.4)]
    top = 17.5
    m.solid(mirrored([(7.6, -.6)] + nave[1:] + house[1:] + [(4.2, -66.5), (4.2, -74.2)]), 20)
    m.solid(rectangle(-6.6, 6.6, -.6, 3.6), 3)

    # the front: two storeys of granite and a curved gable
    m.box(-7.6, 7.6, m.low, 2.5, -2.4, 0, '#b8a88d')
    f = Side(m, (-7.2, -.6), (7.2, -.6))
    c = f.long / 2
    door = Hole(c, 2.5, 2.3, 4.3, 'arch', .4, g, .9, DOOR, None, sill=False)
    f.wall(2.5, 10.4, g, [door, Hole(c - 4.6, 3.6, 1.3, 2.6, 'arch', .25, None, .6, '#8f8069', None), Hole(c + 4.6, 3.6, 1.3, 2.6, 'arch', .25, None, .6, '#8f8069', None),
                          Hole(c - 4.6, 7.3, 1.4, 2, 'flat', .3), Hole(c + 4.6, 7.3, 1.4, 2, 'flat', .3), Hole(c, 7.9, 1.6, 1.6, 'round', .3)])
    f.pediment(c - 1.9, c + 1.9, 7.3, .5, .5, thick=.25)
    big = Hole(c, 12, 3.1, 4.6, 'arch', .45, g, .5, bars=(3, 3), smooth=10)
    f.wall(11.2, top, g, [big, Hole(c - 4.6, 12.4, 1.6, 3.2, 'arch', .3), Hole(c + 4.6, 12.4, 1.6, 3.2, 'arch', .3)])
    for s in (c - 6.7, c - 2.75, c + 2.75, c + 6.7):
        f.pilasters([s], 2.5, 10.4, .95, .45)
        f.pilasters([s], 11.2, top, .85, .4)
    for s in (c - 4.6, c + 4.6):
        crown(m, f, s, 9.75, 2.4)
        crown(m, f, s, 16.1, 2.6)
        u, _, w = f.at(s, 0, -.3)
        m.statue(u, w, 3.7, 2)
    whole = rectangle(-7.2, 7.2, -2.4, -.6)
    m.cornice(whole, 11.2, .9, .8)
    m.cornice(whole, top + .9, .9, .85)
    # the gable, with a wave on each side
    wave = [(-7, 0), (-6.6, .9), (-5.2, 1.1), (-4.1, 1.9), (-3.4, 3.1), (-2.2, 3.7), (-1.7, 4.7), (0, 5.5)]
    wave += [(-u, v) for u, v in wave[-2::-1]]
    for (a, p), (b, q) in zip(wave, wave[1:]):
        for w in (-.8, -1.8):
            m.quad((a, top + .9, w), (b, top + .9, w), (b, top + .9 + q, w), (a, top + .9 + p, w), g)
        m.quad((a, top + .9 + p, -.4), (b, top + .9 + q, -.4), (b, top + .9 + q, -1.9), (a, top + .9 + p, -1.9), '#ddcfb5')
        m.quad((a, top + .6 + p, -.4), (b, top + .6 + q, -.4), (b, top + .9 + q, -.4), (a, top + .9 + p, -.4), '#ddcfb5')
    e = Side(m, (-7.2, -.8), (7.2, -.8))
    for r, colour in ((1.15, '#ddcfb5'), (.8, '#a8977b')):   # a round ornament in the gable
        for p, q in zip(*(lambda k: (k, k[1:] + k[:1]))(regular(c, 20.9, r, 12))):
            e.tri((c, 20.9, 1.35 - r / 2), (*p, 1.35 - r / 2), (*q, 1.35 - r / 2), colour)
    m.cross(0, -1.2, top + 6.4, 2.1)
    for u in (-6.7, 6.7):
        m.urn(u, -1.2, top + 1.7, 2.3)
    for u in (-3, 3):
        m.urn(u, -1.2, top + 4.2, 1.7)
    # the stairs: up from both sides to a landing in front of the door
    m.box(-2.2, 2.2, m.low, 2.4, -.6, 3.4, '#b8a88d')
    p = Side(m, (-2.2, 3.4), (2.2, 3.4))
    p.wall(0, 2.4, '#b8a88d', [Hole(2.2, 0, 1.3, 1.9, 'arch', .2, None, .4, DOOR, None, sill=False)], d=.02)
    p.balustrade(.1, 4.3, 2.4, 1, -.2, 2)
    for k in (-1, 1):
        n = 9
        for i in range(n):
            a, b, v = 2.2 + 4.4 * i / n, 2.2 + 4.4 * (i + 1) / n, 2.4 * (n - i - .5) / n
            m.box(min(k * a, k * b), max(k * a, k * b), m.low, v, .1, 3.2, '#b8a88d')
        q = [(k * 2.2, 2.4), (k * 6.6, .1)]
        for w in (3.05, 3.3):   # sloping parapet
            m.quad((q[0][0], m.low, w), (q[1][0], m.low, w), (q[1][0], q[1][1] + 1, w), (q[0][0], q[0][1] + 1, w), g)
        m.quad((q[0][0], q[0][1] + 1, 2.95), (q[1][0], q[1][1] + 1, 2.95), (q[1][0], q[1][1] + 1, 3.4), (q[0][0], q[0][1] + 1, 3.4), g)
        m.box(k * 6.6 - .3, k * 6.6 + .3, m.low, 1.5, 2.9, 3.5)
        m.urn(k * 6.6, 3.2, 1.5, 1)

    # the nave: white walls between granite columns, and a higher part inside
    line = mirrored(nave)
    for s in m.sides(line)[:-1]:
        if s.long > 6.5 and abs(s.t[1]) > .9 and s.a[1] > -36:
            low = [Hole(s.long / 2, 1.5, 1.8, 3.6, 'flat', .4, g, .5, DOOR, None, sill=False)] if -22 < min(s.a[1], s.b[1]) < -19 else []
            s.wall(m.low, top, WHITE, low + row(s, 2, 9.6, 1.5, 3.4, rim=.35))
        else:
            s.wall(m.low, top, WHITE)
        if s.long > 1:
            s.block(0, s.long, m.low, 2.3, .15)
        s.pilasters([.35], 2.3, top, .7, .2)
    m.cornice(line, top + .4, .8, .55)
    for s in m.sides(line)[:-1]:
        if s.long > 2:
            s.balustrade(.2, s.long - .2, top + .4, .9, .2, 3.4)
    for u in (-10, 10):
        for w in (-13.7, -20.5):
            m.urn(u, w, top + 1.4, 1.7)
    m.cap(line, top + .1, ZINC, UNLIT)
    oval = mirrored([(5.1, -4), (7.1, -9.6), (7.9, -12.4), (7.9, -20.5), (7.2, -22.9), (4.95, -26.3)])
    for s in m.sides(oval):
        s.wall(top, 22.4, WHITE, row(s, 2 if s.long > 6 else 1, top + 1.6, 1.3, 2, rim=.25) if 2.5 < s.long < 9 and s.a[1] < -5 else [])
    m.cornice(oval, 22.8, .7, .5)
    m.roof(grown(oval, .5), 22.8, [(0, -13), (0, -20)], 4.6, roof)
    choir = rectangle(-4.95, 4.95, -35.1, -26.3)
    for s in m.sides(choir)[1::2]:
        s.wall(top, 20.4, WHITE)
    m.gable(-4.95, 4.95, -35.1, -26, 20.4, 2.5, roof, WHITE)

    # the house of the brotherhood, on higher ground
    line = mirrored(house)
    for s in m.sides(line):
        if s.long < 6 or abs(s.t[1]) < .5:
            continue
        n = round(s.long / 2.7)
        s.wall(m.low, top, WHITE, [h for v, high in ((2.6, 2.3), (6.6, 2.3), (10.4, 2.2), (14, 1.9)) for h in row(s, n, v, 1.2, high, rim=.22)])
        s.block(0, s.long, m.low, 2, .15)
        s.block(0, s.long, 9.4, 9.7, .12)
        s.pilasters([.4, s.long - .4], 2, top, .8, .2)
    m.cornice(line, top + .3, .7, .55)
    m.roof(grown(line, .5), top + .3, [(0, -37), (0, -58)], 4.8, roof)

    # the tower, 75 metres of granite
    b, mid = 3.5, -70.3    # the ground there is higher
    r = 3.95
    square = lambda r, cut: mirrored([(r - cut, mid + r), (r, mid + r - cut), (r, mid - r + cut), (r - cut, mid - r)])
    body = square(r, .9)
    floors = [(b - 0, 13), (14, 26), (27, 39.6)]
    for (low, high), hole in zip(floors, ((5, 1.7, 2.9, 'flat'), (16.6, 2.0, 5.2, 'arch'), (29, 2.3, 7.6, 'arch'))):
        for s in m.sides(body):
            wide = s.long > 3
            v, w, h, kind = hole
            s.wall(low if low > 4 else m.low, high, g, [Hole(s.long / 2, v, w, h, kind, .4, '#ddcfb5', .7, None if high < 30 else DARK, (1, 3) if high < 30 else None, code=None if high < 30 else UNLIT)] if wide else [])
            if wide:
                s.pilasters([.45, s.long - .45], max(low, 5), high, .7, .35)
                crown(m, s, s.long / 2, v + h + .8, w + 1.5)
                if high > 30:
                    s.balustrade(s.long / 2 - 1.5, s.long / 2 + 1.5, v - .4, 1.1, .5, 3)
                    s.block(s.long / 2 - 1.7, s.long / 2 + 1.7, v - .9, v - .4, .8)
        m.cornice(body, high + 1, 1.1, .8 if high < 30 else 1.1)
    m.cap(grown(body, 1), 40.6, g)
    for s in m.sides(square(r + .75, 1.2)):
        s.balustrade(.1, s.long - .1, 40.6, 1.3, 0, 2.4)
    for u in (-1, 1):
        for w in (-1, 1):
            m.urn(u * (r + .15), mid + w * (r + .15), 41.9, 2.6)
    upper = square(3.1, .9)
    for s in m.sides(upper):
        wide = s.long > 3
        s.wall(40.6, 51, g, [Hole(s.long / 2, 42.4, 1.7, 6, 'arch', .4, '#ddcfb5', .8, DARK, None, code=UNLIT)] if wide else [])
        if wide:
            s.pilasters([.4, s.long - .4], 41, 51, .55, .35)
            crown(m, s, s.long / 2, 49.3, 3)
    m.cornice(upper, 52, 1.1, .9)
    m.cap(grown(upper, .8), 52, g)
    for s in m.sides(square(3.6, 1.1)):
        s.balustrade(.05, s.long - .05, 52, 1.1, 0, 2)
    for u in (-1, 1):
        for w in (-1, 1):
            m.urn(u * 3.1, mid + w * 3.1, 53, 2.2)
    eight = regular(0, mid, 2.75, 8)
    for i, s in enumerate(m.sides(eight)):
        s.wall(52, 61, g, [] if i % 2 else [Hole(s.long / 2, 53.6, .95, 4, 'arch', .3, '#ddcfb5', .5, DARK, None, code=UNLIT)])
        s.pilasters([0], 52, 61, .5, .3)
        if i % 2 == 0:
            m.clock(s, s.long / 2, 59.4, .72, .25)
    m.cornice(eight, 62, 1, .75)
    m.cap(grown(eight, .7), 62, g)
    for u, w in regular(0, mid, 2.9, 8):
        m.urn(u, w, 62, 1.7)
    slim = regular(0, mid, 1.9, 8)
    for i, s in enumerate(m.sides(slim)):
        s.wall(62, 69, g, [] if i % 2 else [Hole(s.long / 2, 63.4, .7, 4, 'arch', .2, '#ddcfb5', .4, DARK, None, code=UNLIT)])
    m.cornice(slim, 69.7, .8, .55)
    m.lathe(0, mid, [(69.7, 2.1), (70.6, 2), (71.8, 1.45), (72.6, .8), (73.2, .65), (74.6, .6), (74.9, .8), (75.4, .55), (76.3, .15), (76.6, .35), (76.9, .1)], 8)
    m.cross(0, mid, 76.8, 1.9, IRON, .06)
    return m


# ---------------------------------------------------------------------------------------------------------------------

def city_hall():
    """The Câmara at the top of Aliados: six storeys of granite around two courtyards, and a tower with a clock."""
    m = Model('city hall', (2143.2, 1422.4), (2144.188, 1422.5537), '#d5cbb9')
    g, dim = m.stone, '#b9ae9b'
    m.gates = [(0, 1), (-20, 1), (20, 1)]
    p = lambda x, z: tuple(round(v, 1) for v in m.local(x, z))
    outline = [p(*q) for q in ((2118.9, 1419.0), (2168.0, 1426.3), (2169.0, 1422.6), (2174.6, 1421.4), (2172.6, 1413.5), (2167.6, 1388.2), (2164.9, 1375.2), (2158.7, 1375.8), (2137.0, 1372.4), (2121.8, 1399.6), (2114.4, 1412.6), (2119.6, 1415.6))]
    outline = [(-24.6, 0), (24.6, 0)] + outline[2:]
    m.solid(outline, 25)
    m.solid(rectangle(-6, 6, 0, 1.9), 2.5)
    walls, roofline = m.sides(outline), 24.6
    m.plinth(outline, 1.2, .25, dim)
    for i, s in enumerate(walls):
        if s.long < 4:   # corners
            s.wall(m.low, roofline, g)
            continue
        front = i == 0
        parts = [(0, 8.2), (8.2, 18.2), (18.2, 31), (31, 41), (41, s.long)] if front else [(0, s.long)]
        for a, b in parts:
            n = max(1, round((b - a) / 3.3))
            middle, out = front and a > 18 and b < 32, .9 if front and (a == 0 or b == s.long) else 0
            if out:
                for t in (a, b):
                    s.quad((t, m.low, 0), (t, m.low, out), (t, roofline, out), (t, roofline, 0), g)
            holes = row(s, n, 1.5, 1.9, 4.3, a, b, top='arch', rim=.3, fill=None if (not middle) else DOOR, sill=False, deep=.5)
            s.wall(m.low, 7, dim, holes, a, b, out)
            holes = row(s, n, 8.5, 1.5, 3, a, b, rim=.28) + row(s, n, 13.2, 1.4, 2.4, a, b, rim=.25)
            s.wall(7, 17, g, holes, a, b, out)
            for t in between(a, b, n):
                crown(m, Lifted(s, out), t, 11.9, 2.3)
                if front:
                    s.balustrade(t - 1.15, t + 1.15, 7.6, .95, out + .6, 9, gap=.4)
                    s.block(t - 1.25, t + 1.25, 7.2, 7.6, .85, d=out)
            # the top floor lies behind a row of columns
            s.wall(17.8, 23.2, dim, row(s, n, 18.3, 1.5, 3.4, a, b, rim=.2), a, b, out - .9 if front else out)
            if front:
                s.quad((a, 17.8, out - .95), (b, 17.8, out - .95), (b, 17.8, out), (a, 17.8, out), g)
                for t in [a + .35] + [a + (b - a) * k / n for k in range(1, n)] + [b - .35]:
                    s.columns([t], 17.8, 23.2, .34, out - .1)
            else:
                s.pilasters([a + (b - a) * k / n for k in range(1, n)], 17.8, 23.2, .55, .2)
            s.pilasters([a + .5, b - .5], 7.4, 17, .8, .25, d=out)
            s.block(a, b, 6.7, 7.3, .3, d=out)
            s.block(a, b, 17, 17.8, .4, d=out)
            s.block(a, b, 23.2, roofline, .35, d=out)
            s.balustrade(a + .1, b - .1, roofline + .5, 1.3, out + .2, 3.3)
    m.cornice(outline, roofline + .5, .8, .75)
    for k in (-1, 1):
        for w in (.9, .1):
            for u in (24.3, 16.7):
                m.statue(k * u, w - .3, roofline + 1.8, 2.8)
    # the roof goes around the courtyards
    m.moulding(grown(outline, -.3), [(roofline + .5, 0), (roofline + 4.6, -2.6)], SLATE, False, UNLIT)
    yards = [[p(*q) for q in l] for l in (((2137.6, 1390.0), (2140.4, 1390.4), (2138.5, 1402), (2131.4, 1401)), ((2155.6, 1392.6), (2158.4, 1393.0), (2161.4, 1404.2), (2153.8, 1403.2)))]
    m.cap(grown(outline, -2.9), roofline + 4.6, ZINC, UNLIT)
    for y in yards:   # seen from above only: dark wells
        y = y if sum(a[0] * b[1] - a[1] * b[0] for a, b in zip(y, y[1:] + y[:1])) < 0 else y[::-1]
        m.moulding(y, [(roofline + 4.7, 0), (roofline + 5.4, 0), (roofline + 5.4, -.8)], ZINC, False, UNLIT)
        m.cap(grown(y, -.8), roofline + 4.8, DARK, UNLIT)
    for s in walls:
        if s.long > 10:
            for t in between(0, s.long, round(s.long / 6)):   # windows in the slate
                if not (s is walls[0] and abs(t - s.long / 2) < 8):
                    dormer(s, t, roofline + 1.2, -1.2)
    # the steps in front of the doors
    m.stairs(-6, 6, 0, 1.9, 0, 1.4, 4, dim)

    # the tower
    r, back = 5.7, -11.2
    base = rectangle(-r, r, back, .6)
    for s in m.sides(base):
        s.wall(roofline, 33, g, row(s, 3, 28.4, 1.2, 3, 1, s.long - 1, rim=.25))
        s.pilasters([.7, s.long - .7], roofline, 33, 1, .3)
    m.cornice(base, 34, 1, .7)
    m.cap(grown(base, .6), 34, g)
    c = (back + .6) / 2
    shaft = rectangle(-4.6, 4.6, c - 4.6, c + 4.6)
    for u in (-1, 1):
        for w in (-1, 1):
            m.statue(u * 5.2, c + w * 5.3, 34, 3.4)
    for s in m.sides(shaft):
        s.wall(34, 47, g, row(s, 3, 36, 1.1, 8.6, 1.3, s.long - 1.3, top='arch', rim=.25, deep=.5, bars=(1, 5)))
        s.pilasters([.6, s.long - .6], 34, 47, 1.1, .3)
        s.wall(47.8, 54, g)
        m.clock(s, s.long / 2, 50.8, 1.9, .3)
        s.pilasters([.8, 2, s.long - 2, s.long - .8], 47.8, 54, .7, .3)
        s.balustrade(-.5, s.long + .5, 54.8, 1.2, .5, 2.6)
    m.cornice(shaft, 47.8, .9, .6)
    m.cornice(shaft, 54.8, 1, .95)
    m.cap(grown(shaft, .9), 54.8, g)
    for u in (-1, 1):
        for w in (-1, 1):
            m.urn(u * 5, c + w * 5, 56.1, 2.2)
    open_ = regular(0, c, 3.7, 8)
    for s in m.sides(open_):
        s.wall(54.8, 61.4, g, [Hole(s.long / 2, 56, 1.5, 4.4, 'arch', .3, None, .7, DARK, None, code=UNLIT)])
        s.columns([0], 55.6, 61.2, .28, .25)
    m.cornice(open_, 62.2, .9, .7)
    m.lathe(0, c, [(62.2, 3.8), (62.9, 3.7), (64.4, 2.9), (65.4, 1.7), (65.6, 1.5)], 8, COPPER)
    m.lathe(0, c, [(65.6, 1.3), (68, 1.2), (68.2, 1.6), (69, 1.2), (70, .3), (70.4, .4), (70.8, .12), (73.5, .03)], 8, COPPER)
    return m


# ---------------------------------------------------------------------------------------------------------------------

def sao_bento():
    """The railway station: two pavilions with steep slate roofs, a lower part with arched windows between them, and the hall for the trains."""
    m = Model('sao bento', (2152.7, 1898.5), (2152.6015, 1899.4951), '#c9b99c')
    g, dim = m.stone, '#b3a386'
    m.gates = [(0, 1), (-28, 0), (28, 0)]
    ends = [rectangle(-36.6, -20.7, -11, -1.9), rectangle(20.7, 36.4, -11, -1.9)]
    m.solid([(-36.6, -1.9), (-20.7, -1.9), (-20.7, 0), (20.7, 0), (20.7, -1.9), (36.4, -1.9), (36.4, -41), (22.5, -41), (22.5, -181), (-17.6, -181), (-17.6, -44), (-36.6, -44)], 13)
    # the pavilions
    for k, line in enumerate(ends):
        for i, s in enumerate(m.sides(line)):
            if i == 2:
                s.wall(17, 18.4, g)
                continue
            n = 3 if i == 0 else 2
            wide = [Hole(t, .2 if j == n // 2 and i == 0 else 1.6, 1.9, 4.6 if j == n // 2 and i == 0 else 3.2, 'arch', .35, g, .5, DOOR if j == n // 2 and i == 0 else None, None if j == n // 2 and i == 0 else (1, 2), sill=False)
                    for j, t in enumerate(between(1.2, s.long - 1.2, n))]
            s.wall(m.low, 6.6, dim, wide)
            for v in (1.5, 2.6, 3.7, 4.8, 5.9):   # rough blocks of stone at the corners
                for t in (.6, s.long - .6):
                    s.block(t - .6, t + .6, v - .42, v + .42, .14, g)
            s.wall(7.2, 13, g, row(s, n, 8.5, 1.7, 3.4, 1.2, s.long - 1.2, top='arch', rim=.35))
            s.wall(13.4, 18.4, g, row(s, n, 14.4, 1.5, 2.5, 1.2, s.long - 1.2, rim=.3))
            s.block(0, s.long, 6.6, 7.2, .35)
            s.block(0, s.long, 13, 13.4, .25)
            s.pilasters([.5] + [1.2 + (s.long - 2.4) * j / n for j in range(1, n)] + [s.long - .5], 7.2, 18.4, .8, .3)
            for t in between(1.2, s.long - 1.2, n):
                crown(m, s, t, 12.3, 2.6)
                if i == 0:
                    s.balustrade(t - 1.2, t + 1.2, 7.5, .9, .7, 9, gap=.4)
                    s.block(t - 1.3, t + 1.3, 7.1, 7.5, .95)
        m.cornice(line, 19.4, 1, .8)
        for s in m.sides(line):
            s.balustrade(.3, s.long - .3, 19.4, .9, .2, 3)
        a, b = line[0][0], line[1][0]
        foot = grown(line, -.4)
        m.moulding(foot, [(19.4, 0), (22.5, -.9), (25.4, -2.5), (25.6, -2.5)], SLATE, False, UNLIT)
        m.cap(grown(foot, -2.5), 25.6, ZINC, UNLIT)
        for s in m.sides(grown(foot, -2.4)):
            s.railing(0, s.long, 25.6, .9)
        for u in (a + 2.9, b - 2.9):
            for w in (-4.9, -8):
                m.lathe(u, w, [(25.6, .25), (27, .2), (27.2, .35), (28, .02)], 6, ZINC, code=UNLIT)
        # a gable with a round clock in front of the roof
        e = Side(m, (a, -1.9), (b, -1.9))
        s = e.long / 2
        e.block(s - 2.5, s + 2.5, 19.4, 23.2, .1, d=-.5)
        e.quad((s - 2.5, 23.2, -.4), (s + 2.5, 23.2, -.4), (s + 2.5, 23.2, -3), (s - 2.5, 23.2, -3), g)
        for t in (s - 2.5, s + 2.5):
            e.quad((t, 19.4, -.4), (t, 23.2, -.4), (t, 23.2, -3), (t, 19.4, -3), g)
        e.pilasters([s - 2.1, s + 2.1], 19.4, 23.2, .7, .3, d=-.4)
        e.pediment(s - 3, s + 3, 23.5, 1.5, .7, d=-.5)
        m.clock(e, s, 21.5, 1.25, -.1, hour=10.15 if k else 10.15)
        u, _, w = e.at(s, 0, -.6)
        m.urn(u, w, 25.2, 1.6)
        for t in (.8, e.long - .8):
            u, _, w = e.at(t, 0, -.2)
            m.urn(u, w, 20.4, 1.8)
    # between them: a hall with large arches, and a rough ground floor with doors
    f = Side(m, (-20.7, 0), (20.7, 0))
    n = 9
    f.wall(m.low, 6, dim, [Hole(s, .1, 2.2, 4.6, 'arch', .3, g, .7, DOOR if j % 2 else '#4a3b30', None, sill=False) for j, s in enumerate(between(.6, f.long - .6, n))])
    f.wall(6.6, 13.6, g, row(f, n, 7.8, 2.6, 4.9, .6, f.long - .6, top='arch', rim=.35, bars=(2, 2), deep=.4))
    f.pilasters([.6 + (f.long - 1.2) * j / n for j in range(n + 1)], 6.6, 13.6, .8, .35)
    f.block(0, f.long, 6, 6.6, .4)
    for v in (1.4, 2.8, 4.2):
        for j in range(n + 1):
            t = .6 + (f.long - 1.2) * j / n
            f.block(max(0, t - .75), min(f.long, t + .75), v - .55, v + .55, .15, g)
    hall = rectangle(-20.7, 20.7, -15.5, 0)
    for s in m.sides(hall)[1::2]:
        s.wall(m.low, 13.6, g)
    m.cornice(hall, 14.6, 1, .8)
    f.balustrade(.2, f.long - .2, 14.6, 1, .1, 4.5)
    for j in (3, 6):
        u, _, w = f.at(.6 + (f.long - 1.2) * j / n, 0, 0)
        m.urn(u, w, 15.6, 1.5)
    m.roof(grown(hall, -.6), 14.7, [(-13, -7.8), (13, -7.8)], 5, SLATE)
    f.block(7.7, f.long - 7.7, 19.65, 20.1, .1, ZINC, -7.8, code=UNLIT)
    for t in between(4, f.long - 4, 5):
        dormer(f, t, 15.4, -1.6, 1.2, 1.4)
    # the wings, with three floors around the yard of the trains
    for a, b, back in ((-36.6, -22.3, -44), (22.5, 36.4, -41)):
        line = rectangle(a, b, back, -11)
        for i, s in enumerate(m.sides(line)):
            if i == 0:
                continue
            n = max(1, round(s.long / 3.4))
            s.wall(m.low, 6.6, dim, row(s, n, 1.8, 1.7, 3.2, top='arch', rim=.25))
            s.wall(6.6, 16, g, row(s, n, 8, 1.4, 2.8, rim=.25) + row(s, n, 12.4, 1.3, 2.2, rim=.25))
            s.block(0, s.long, 6.4, 6.9, .25)
            s.pilasters([.5, s.long - .5], 6.9, 16, .8, .2)
        m.cornice(line, 16.8, .8, .6)
        m.roof(grown(line, .5), 16.8, [((a + b) / 2, -17), ((a + b) / 2, back + 6)], 4, TILE_ROOF)
    # the hall over the platforms: iron and glass
    line = rectangle(-17.6, 22.5, -118, -15.5)
    for i, s in enumerate(m.sides(line)):
        if i:
            s.wall(m.low, 11.5, '#cfc6b4', row(s, round(s.long / 5.5), 3, 2.6, 6, top='arch', rim=.3, bars=(2, 2)) if i % 2 else ())
    m.cornice(line, 12, .5, .3)
    u0, u1 = -6.6, 11.4
    m.quad((-17.8, 12, -118.2), (-17.8, 12, -15.5), (u0, 13.4, -15.5), (u0, 13.4, -118.2), ZINC, UNLIT)
    m.quad((22.7, 12, -118.2), (22.7, 12, -15.5), (u1, 13.4, -15.5), (u1, 13.4, -118.2), ZINC, UNLIT)
    middle = (u0 + u1) / 2
    for u in (u0, u1):
        m.quad((u, 13.4, -118.2), (u, 13.4, -15.5), (u, 15, -15.5), (u, 15, -118.2), IRON, UNLIT)
    n = 19
    for j in range(n):   # panes between iron ribs
        a, b = -118.2 + 102.7 * j / n, -118.2 + 102.7 * (j + 1) / n
        for u in (u0, u1):
            m.quad((u, 15, a + .2), (u, 15, b - .2), (middle, 19.2, b - .2), (middle, 19.2, a + .2), '#a9c8d2', UNLIT)
            m.quad((u, 15.06, b - .2), (u, 15.06, b + .2), (middle, 19.26, b + .2), (middle, 19.26, b - .2), IRON, UNLIT)
    for w in (-118.2, -15.5):
        m.quad((u0, 13.4, w), (u1, 13.4, w), (u1, 15, w), (u0, 15, w), IRON, UNLIT)
        m.tri((u0, 15, w), (u1, 15, w), (middle, 19.2, w), '#a9c8d2', UNLIT)
    m.box(middle - 1, middle + 1, 18.6, 19.9, -116, -18, IRON, UNLIT)
    # a lower roof over the rest of the platforms, up to the hill
    for s in m.sides(rectangle(-17.6, 22.5, -181, -118))[1:]:
        s.wall(m.low, 10.6, '#cfc6b4')
    for u in (-17.8, 22.7):
        m.quad((u, 10.6, -181.2), (u, 10.6, -118), (middle, 12.6, -118), (middle, 12.6, -181.2), ZINC, UNLIT)
    m.tri((-17.8, 10.6, -181.1), (22.7, 10.6, -181.1), (middle, 12.6, -181.1), '#cfc6b4', UNLIT)
    return m


# ---------------------------------------------------------------------------------------------------------------------

def cathedral():
    """The Sé: a fortress of granite from the twelfth century, with baroque additions, on top of its hill."""
    m = Model('cathedral', (2074.7, 2210.0), (2074.7235, 2210.9997), '#c1b299')
    g, dim, light = m.stone, '#a89a82', '#d3c5ab'
    m.gates = [(0, 5), (0, 8)]
    m.solid([(-13, 6), (13.6, 5.8), (13.6, -4.6), (35.6, -4.7), (35.6, -31), (33.6, -41.1), (7.5, -41.5), (7.5, -62), (-9.2, -62), (-9.2, -45.5), (-12, -46.7), (-16, -44.5), (-18.4, -41.6), (-18.5, -31.3), (-16.7, -30), (-16.7, -3), (-13, -2.1)], 20)
    m.solid(rectangle(-6, 6.6, 5, 8.6), 2.4)

    # two towers at the front, with stepped corners
    for a, b, flip in ((-13, -4.4, -1), (3, 13.6, 1)):
        line = rectangle(a, b, -4.5, 5)
        u, w = (a + b) / 2, .25
        for i, s in enumerate(m.sides(line)):
            inner = i == (1 if flip < 0 else 3)
            c = s.long / 2
            low = [Hole(c, 6.5, .7, 2.4, 'arch', .25, light), Hole(c, 13.5, .8, 2.6, 'arch', .25, light)] if i in (0, 1 if flip > 0 else 3) else []
            s.wall(m.low, 21.4, g, low)
            s.wall(22, 29.6, g, row(s, 2, 23.6, 1.5, 4.4, 1.6, s.long - 1.6, top='arch', rim=.35, colour=light, deep=1, fill=DARK, bars=None, code=UNLIT))
            for t in ((.8, s.long - .8) if not inner else (.8 if flip > 0 else s.long - .8,)):   # buttresses, thinner with every step
                for v, deep in ((9, 1.1), (16, .8), (21.4, .45)):
                    s.block(t - .8, t + .8, m.low, v - .5, deep)
                    s.quad((t - .8, v - .5, deep), (t + .8, v - .5, deep), (t + .8, v + .2, 0), (t - .8, v + .2, 0), light)
        m.moulding(line, [(21.4, 0), (21.5, .4), (22, .4)], light)
        m.cornice(line, 30.6, 1, .7, light)
        m.cap(line, 30.6, g)
        for s in m.sides(line):
            s.balustrade(.2, s.long - .2, 30.6, 1.3, .3, 2.6, light)
        for p in grown(line, .1):
            m.urn(*p, 31.9, 2.6, light)
        r = 3.2
        m.lathe(u, w, [(30.6, r), (32.4, r), (32.6, r + .3), (32.9, r + .3)], 8, light)
        m.dome(u, w, r, 32.9, 2.9, 8, '#d9cfbb', FLOODLIT)
        m.lathe(u, w, [(35.6, .9), (37.4, .85), (37.6, 1.15), (38, .9), (38.6, .3), (39, .35), (39.4, .05)], 8, light)
        m.cross(u, w, 39.2, 1.3, IRON, .06)
    # between them a deep arch with the rose window, and a baroque door below
    f = Side(m, (-4.4, 3.4), (3, 3.4))
    c = f.long / 2
    f.wall(m.low, 20.4, g, [Hole(c, 1.6, 5.6, 16.6, 'arch', .45, light, 1.5, dim, None, 12, sill=False)])
    m.battlements((-4.4, 3.4), (3, 3.4), 20.4, 1.5, .9, .7)
    b = Lifted(f, -1.45)
    m.quad((-4.4, 20.4, 3.4), (3, 20.4, 3.4), (3, 20.4, -4.5), (-4.4, 20.4, -4.5), dim)
    b.wall(9.4, 15.2, dim, [Hole(c, 10.2, 4.2, 4.2, 'round', .4, light, .3)], .9, f.long - .9, .05)
    spokes(b, c, 12.3, 2.1, 0, light)
    d = Lifted(f, -.75)
    d.wall(m.low, 6.8, light, [Hole(c, 1.6, 2.1, 3.8, 'flat', .35, light, .6, '#6b3b2c', None, sill=False)], .9, f.long - .9)
    d.columns([c - 2.4, c - 1.75, c + 1.75, c + 2.4], 2.2, 6.2, .24, .45, light)
    d.block(c - 2.8, c + 2.8, 1.5, 2.2, .8, light)
    d.block(c - 2.8, c + 2.8, 6.2, 6.9, .85, light)
    d.pediment(c - 2, c + 2, 7.1, 1.6, .6, light, d=.1)
    for s in (c - 2.5, c + 2.5):
        u, _, w = d.at(s, 0, .5)
        m.urn(u, w, 6.9, 1.4, light)
    # steps
    n = 5
    for i in range(n):
        m.box(-5.8 + .35 * i, 6.4 - .35 * i, m.low, 1.5 * (i + 1) / n, 3.4, 8.5 - .6 * i, light)

    # nave and aisles
    m.gable(-5.4, 3.9, -32.5, -4.5, 20.2, 1.7, '#a8553a', g, over=.1)
    for a, side in ((-5.4, -1), (3.9, 1)):
        s = Side(m, (a, -4.5), (a, -32.5)) if side > 0 else Side(m, (a, -32.5), (a, -4.5))
        s.wall(15, 20.2, g, row(s, 5, 17, .9, 2.1, top='arch', rim=.2))
        m.battlements(s.a, s.b, 20.2, 1.2, .8, .4)
    for a, b, side in ((-10.2, -5.4, -1), (3.9, 8.7, 1)):
        out = a if side < 0 else b
        s = Side(m, (out, -31.3), (out, -4.5)) if side < 0 else Side(m, (out, -4.5), (out, -31.3))
        s.wall(m.low, 15.4, g, row(s, 5, 9.6 if side < 0 else 11, 1.1, 3.4, top='arch', rim=.25, colour=light))
        m.battlements(s.a, s.b, 15.4, 1.1, .8, .4)
        m.quad((out, 15.4, -31.3), (out, 15.4, -4.5), (a + b - out, 16.6, -4.5), (a + b - out, 16.6, -31.3), '#a8553a', UNLIT)
        for w in (-7.9, -13.7, -19.5, -25.3):   # flying buttresses
            inner = a + b - out
            for t in (-.45, .45):
                m.quad((out, 13, w + t), (inner, 17.6, w + t), (inner, 19.2, w + t), (out, 16.6, w + t), g)
            m.quad((out, 16.6, w - .45), (out, 16.6, w + .45), (inner, 19.2, w + .45), (inner, 19.2, w - .45), light)
            m.box(min(out, out + side * .5), max(out, out + side * .5), m.low, 16.6, w - .5, w + .5)
            m.lathe(out, w, [(16.6, .5), (18, .02)], 4, light)
    # transept, crossing, chancel and the round chapel
    for a, b, w0, w1, side in ((-17.7, -4.4, -41.5, -31.3, -1), (2.5, 16.3, -41.3, -30.6, 1)):
        for i, s in enumerate(m.sides(rectangle(a, b, w0, w1))):
            end = i == (3 if side < 0 else 1)
            holes = [Hole(s.long / 2, 10.5, 3.6, 3.6, 'round', .35, light, .5)] if end else [Hole(s.long / 2, 12, 1.1, 3.4, 'arch', .25, light)]
            s.wall(m.low, 19.4, g, holes)
            for t in (.7, s.long - .7):
                if end:
                    s.block(t - .7, t + .7, m.low, 18, .7)
                    s.quad((t - .7, 18, .7), (t + .7, 18, .7), (t + .7, 18.7, 0), (t - .7, 18.7, 0), light)
            if end:
                spokes(s, s.long / 2, 12.3, 1.8, -.4, light)
            m.battlements(s.a, s.b, 19.4, 1.3, .8, .4)
        m.gable(a + .5, b - .5, w0 + .5, w1 - .5, 19.4, 1.5, '#a8553a', g, 'u', 0)
    crossing = rectangle(-4.6, 2.7, -40.3, -32.3)
    for s in m.sides(crossing):
        s.wall(19, 24.6, g, row(s, 2, 21.4, .9, 2, top='arch', rim=.2, colour=light))
        m.battlements(s.a, s.b, 24.6, 1.2, .7, .4)
    m.roof(crossing, 24.6, [(-.95, -36.3)], 1.6, '#a8553a')
    choir = rectangle(-9.2, 7.5, -62, -41.4)
    for i, s in enumerate(m.sides(choir)):
        if i:
            n = 4 if i % 2 else 3
            s.wall(m.low, 19, g, row(s, n, 11.4, 1.6, 4, rim=.35, colour=light) + (row(s, n, 4.5, 1.2, 1.8, rim=.25, colour=light) if i == 2 else []))
            s.pilasters([.6] + [s.long * j / n for j in range(1, n)] + [s.long - .6], m.low, 19, .9, .3, light, foot=0)
            for t in between(0, s.long, n):
                crown(m, s, t, 16, 2.4, light)
    m.cornice(choir, 20, 1, .7, light)
    for i, s in enumerate(m.sides(choir)):
        if i:
            s.balustrade(.2, s.long - .2, 20, 1.1, .2, 3.4, light)
    m.gable(-8.8, 7.1, -61.6, -41.4, 20, 3, '#a8553a', g, over=0)
    for w in (-61.6, -41.6):
        for u in (-9, 7.3):
            m.urn(u, w, 21, 2.2, light)
    chapel = regular(-12.6, -42.6, 4.1, 12)
    for s in m.sides(chapel):
        s.wall(m.low, 11.4, g, [Hole(s.long / 2, 5.5, .8, 2.2, 'arch', .2, light)] if s.a[1] < -43 else [])
    m.cornice(chapel, 12, .6, .4, light)
    m.roof(grown(chapel, .4), 12, [(-12.6, -42.6)], 2, '#a8553a')

    # the gallery on the north side: five arches, eighteenth century
    s = Side(m, (-16.6, -30), (-16.6, -3))
    n = 5
    s.wall(m.low, 7.6, light, [Hole(t, .1, 3.5, 6, 'arch', .3, light, 3.6, '#6f7f96', None, 10, sill=False, code=UNLIT) for t in between(.6, s.long - .6, n)])
    s.pilasters([.6 + (s.long - 1.2) * j / n for j in range(n + 1)], 0, 7.6, .9, .3, light)
    gallery = rectangle(-16.6, -10.2, -30, -3)
    for e in m.sides(gallery)[::2]:
        e.wall(m.low, 7.6, light, [Hole(3.2, .1, 3, 5.6, 'arch', .3, light, 2, '#6f7f96', None, 10, sill=False, code=UNLIT)])
    m.cornice(gallery, 8.5, .9, .6, light)
    m.cap(gallery, 8.5, dim, UNLIT)
    s.balustrade(.2, s.long - .2, 8.5, 1.1, .2, 5.2, light)
    for j in range(n + 1):
        u, _, w = s.at(.6 + (s.long - 1.2) * j / n, 0, .2)
        m.urn(u, w, 9.6, 1.4, light)

    # the cloister and the sacristy, on the higher side of the hill
    line = [(13.6, -4.6), (35.6, -4.7), (35.6, -31), (16.3, -31), (16.3, -30.6), (8.7, -30.6), (8.7, -4.6)]
    for s in m.sides(line):
        if s.long > 15 and s.a[0] > 13:
            s.wall(m.low, 12.4, g, row(s, round(s.long / 4.4), 7.4, 1.5, 2.8, rim=.25, colour=light))
            m.battlements(s.a, s.b, 12.4, 1.2, .8, .4)
    yard = [(14.4, -25.8), (30.3, -25.8), (30.3, -9.4), (14.4, -9.4)]
    for s in m.sides([yard[k] for k in (1, 0, 3, 2)]):
        s.wall(m.low, 12.2, g, row(s, 4, 4.2, 2.5, 4.6, top='arch', rim=.3, colour=light, deep=1.5, fill=DARK, bars=None, code=UNLIT))
    m.cap(rectangle(14.4, 30.3, -25.8, -9.4), 3.4, '#8a9a5a', UNLIT)
    for a, b, w0, w1 in ((8.7, 14.4, -30.6, -4.6), (30.3, 35.6, -31, -4.7), (14.4, 30.3, -31, -25.8), (14.4, 30.3, -9.4, -4.7)):
        m.cap(rectangle(a, b, w0, w1), 12.4, '#a8553a', UNLIT)
    line = rectangle(16.3, 33.6, -41.2, -31)
    for s in m.sides(line):
        s.wall(m.low, 15.4, g, row(s, round(s.long / 4.3), 9, 1.3, 2.6, rim=.25, colour=light))
    m.cornice(line, 16, .7, .5, light)
    m.roof(grown(line, .4), 16, [(21, -36.1), (29, -36.1)], 2.2, '#a8553a')
    return m


# ---------------------------------------------------------------------------------------------------------------------

def bolhao():
    """The market hall: a whole block around two courtyards, with round corners under domes, and arches at the entrances."""
    m = Model('bolhao', (2418.6, 1543.4), (2419.533, 1543.761), '#ddd0b2')
    g, dim = m.stone, '#c7b795'
    m.gates = [(0, 1), (-15, 1), (15, 1)]
    p = lambda x, z: tuple(round(v, 1) for v in m.local(x, z))
    r = 4.6
    west, east = Side(m, p(2443.6, 1407.2), p(2396.3, 1531.6)), Side(m, p(2445.2, 1545.8), p(2493.2, 1421.2))
    a, b, c, d = west.a, west.b, east.a, east.b
    arc = lambda q, s, t: [(q[0] + r * math.cos(math.radians(v)), q[1] + r * math.sin(math.radians(v))) for v in (s + (t - s) * k / 5 for k in range(6))]
    sw, se = (b[0] + r + .1, -r - .2), (c[0] - r - .1, -r - .2)
    round_w, round_e = arc(sw, 175, 95), arc(se, 85, 5)
    outline = [a, *round_w, *round_e, d]
    m.solid([(q[0], q[1]) for q in outline], 14)
    top, floor = 15.4, 8.4
    m.plinth(outline, .8, .2, dim)
    def level(side, s):   # the streets on both sides go up towards the north
        return max(0, min(5.4, (side.at(s, 0)[2] * -1 - 8) / 125 * 5.4))
    for side in m.sides(outline):
        if side.long < 3:   # the round corners
            side.wall(m.low, floor - .6, dim, [Hole(side.long / 2, 1, .9, 4.4, 'arch', .15, g, .3)])
            side.wall(floor, top - 1, g, [Hole(side.long / 2, floor + 1.4, .95, 3, 'flat', .2)])
            side.pilasters([0, side.long], .8, top - 1, .4, .2)
            continue
        south = abs(side.t[1]) < .3 and side.a[1] > -10
        gate = side.long / 2
        half = 5 if south else 6.5
        if side.long > 100:
            gate = side.long * (.47 if side.t[1] > 0 else .5)
        parts = [(0, gate - half), (gate + half, side.long)]
        for a0, b0 in parts:
            n = max(1, round((b0 - a0) / 4.5))
            low = []
            for t in between(a0, b0, n):
                v = level(side, t) + .5
                low.append(Hole(t, v, 3.1, min(5.2, floor - 1.6 - v), 'flat', .3, g, .35, bars=(2, 1)))
                if floor - 1.6 - v > 6.3:
                    low.append(Hole(t, v + 5.9, 3.1, floor - 7.7 - v, 'flat', .1, g, .35, bars=(2, 0)))
            side.wall(m.low, floor - .6, dim, low, a0, b0)
            side.wall(floor, top - 1, g, [h for t in between(a0, b0, n) for h in (Hole(t - .85, floor + 1.4, 1.15, 3, 'flat', .2), Hole(t + .85, floor + 1.4, 1.15, 3, 'flat', .2))], a0, b0)
            edges = [a0 + (b0 - a0) * k / n for k in range(n + 1)]
            side.pilasters([min(b0 - .4, max(a0 + .4, t)) for t in edges], max(.8, level(side, a0)), floor - .6, .75, .3, g)
            side.pilasters([min(b0 - .4, max(a0 + .4, t)) for t in edges], floor, top - 1, .7, .3)
            for t in between(a0, b0, n):   # awnings, in the colours of the stalls
                v = min(level(side, t) + 4.1, floor - 1.2)
                if v - level(side, t) > 2.4:
                    side.quad((t - 1.7, v, 1.5), (t + 1.7, v, 1.5), (t + 1.7, v + .8, .05), (t - 1.7, v + .8, .05), side_colour(m, t), UNLIT)
        # the entrance: a large arch between double columns, higher than the rest
        v = level(side, gate)
        tall = top + (2.4 if south else 1.6)
        lift = Lifted(side, .6)
        lift.wall(m.low, tall, g, [Hole(gate, v + .05, 5 if south else 6.4, min(9.4, top - 3.4 - v), 'arch', .6, dim, 2.5, DARK, None, 12, sill=False, code=UNLIT)], gate - half, gate + half)
        for t in (gate - half, gate + half):
            side.quad((t, m.low, 0), (t, m.low, .6), (t, tall, .6), (t, tall, 0), g)
        side.quad((gate - half, tall, .6), (gate + half, tall, .6), (gate + half, tall, -2.5), (gate - half, tall, -2.5), g)
        side.quad((gate - half, m.low, -2.5), (gate + half, m.low, -2.5), (gate + half, tall, -2.5), (gate - half, tall, -2.5), g)
        for t in (gate - half, gate + half):
            side.quad((t, top - 1, 0), (t, top - 1, -2.5), (t, tall, -2.5), (t, tall, 0), g)
        lift.pilasters([gate - half + .6, gate - half + 1.6, gate + half - 1.6, gate + half - .6] if south else [gate - half + .7, gate + half - .7], v + .6, tall - .8, .7, .3)
        lift.block(gate - half - .2, gate + half + .2, tall - .8, tall, .6)
        lift.pediment(gate - half * .7, gate + half * .7, tall + .1, 1.6, .5, d=-.3)
        if south:
            for t in (gate - half * .62, gate, gate + half * .62):   # figures above the arch
                u, _, w = lift.at(t, 0, .3)
                m.statue(u, w, tall + (1.7 if t == gate else .3), 2.5)
    m.moulding(outline, [(floor - .7, 0), (floor - .6, .35), (floor, .35)])
    m.cornice(outline, top, 1, .75)
    for side in m.sides(outline):
        if side.long > 3:
            side.balustrade(.3, side.long - .3, top, .9, .1, 4.5, gap=.8)
    # domes on the round corners
    for u, w in (sw, se):
        m.lathe(u, w, [(top, r - .2), (top + 1.6, r - .2), (top + 1.8, r + .1), (top + 2.1, r + .1)], 12, g)
        m.dome(u, w, r - .1, top + 2.1, 4.4, 12, SLATE)
        m.lathe(u, w, [(top + 6.2, .9), (top + 7.9, .8), (top + 8.1, 1.1), (top + 9, .5), (top + 10.6, .03)], 8, ZINC, code=UNLIT)
    # roofs around the courtyards
    yards = [[p(*q) for q in l] for l in (((2434.5, 1468.9), (2458.4, 1478.1), (2474.7, 1433.0), (2451.3, 1424.2)), ((2413.1, 1525.8), (2436.3, 1534.9), (2455.2, 1484.4), (2432, 1475.3)))]
    deep = 9.
    for s in (Side(m, a, round_w[0]), Side(m, round_e[-1], d), Side(m, round_w[-1], round_e[0]), Side(m, d, a)):
        s.quad((0, top + .3, -.8), (s.long, top + .3, -.8), (s.long - deep / 2, top + 3.3, -deep / 2), (deep / 2, top + 3.3, -deep / 2), SLATE, UNLIT)
        s.quad((deep * .9, top + .3, -deep), (s.long - deep * .9, top + .3, -deep), (s.long - deep / 2, top + 3.3, -deep / 2), (deep / 2, top + 3.3, -deep / 2), SLATE, UNLIT)
    for y in yards:
        way = sum(q[0] * k[1] - q[1] * k[0] for q, k in zip(y, y[1:] + y[:1]))
        y = y if way > 0 else y[::-1]   # seen from inside
        for s in m.sides(y):
            n = round(s.long / 4.6)
            s.wall(m.low, 9.6, g, row(s, n, 1.4, 3, 6, top='arch', rim=.3, deep=1.2, bars=(1, 1)))
            s.wall(9.6, top + .3, g, row(s, n, 10.4, 2.2, 3, rim=.25))
            s.block(0, s.long, 8.9, 9.4, 1.4, dim)
            s.railing(0, s.long, 9.4, 1, 1.4)
        s, e = (Side(m, y[0], y[1]), Side(m, y[1], y[2]))
        if s.long > e.long:
            s, e = e, Side(m, y[2], y[3])
        # grey roofs over the stalls
        n = 3
        lane = Side(m, s.a, s.b)
        for k in range(n):
            q0, q1 = 2.6 + (lane.long - 5.2) * k / n + .3, 2.6 + (lane.long - 5.2) * (k + 1) / n - .3
            mid = (q0 + q1) / 2
            for q in (q0, q1):
                lane.quad((q, 7.6, 3), (q, 7.6, e.long - 3), (mid, 9, e.long - 3), (mid, 9, 3), ZINC, UNLIT)
        m.cap(y, 3.4, '#b9ad98', UNLIT)
    # the flat part between and behind the roofs
    a, b = yards
    m.cap([a[0], a[1], b[2], b[3]], top + .3, ZINC, UNLIT)
    return m


def side_colour(m, t):
    return m.luck.choice(('#b5473a', '#e9e2cf', '#3f7f6a', '#d9a441', '#4a78a8'))


# ---------------------------------------------------------------------------------------------------------------------

def santo_ildefonso():
    """A small church above Batalha: two bell towers, and a front covered in blue and white tiles."""
    m = Model('santo ildefonso', (2481.2, 1839.2), (2481.9814, 1839.8238), '#cbbca2')
    g, blue = m.stone, '#7fa6d2'
    m.gates = [(0, 4), (-6, 4), (6, 4)]
    m.solid([(-7.9, 0), (7.9, 0), (7.9, -24.8), (6, -25.2), (4.2, -29), (4.2, -40.5), (-4.4, -40.5), (-4.4, -28.8), (-6, -25.2), (-7.9, -24.8)], 14)
    m.solid(rectangle(-6.5, 6.5, 0, 5), 2.4)
    up = 1.6
    m.plinth([(-7.9, 0), (-3.7, 0), (-3.7, .7), (3.7, .7), (3.7, 0), (7.9, 0), (7.9, -4.6), (-7.9, -4.6)], up, .12)
    # the front between the towers
    f = Side(m, (-3.7, .7), (3.7, .7))
    c = f.long / 2
    f.wall(m.low, 11.6, blue, [Hole(c, up, 2.3, 4, 'flat', .45, g, .7, '#7a2c2a', None, sill=False), Hole(c, 7.6, 1.9, 2.9, 'arch', .4, g, bars=(2, 3))])
    tiles(m, f, .75, f.long - .75, up + 1, 11.3, [(c, up, 2.6, 5.5), (c, 7.2, 2.6, 4.2)])
    for e in (Side(m, (-3.7, -.4), (-3.7, .7)), Side(m, (3.7, .7), (3.7, -.4))):
        e.wall(m.low, 12.4, g)
    f.pilasters([.4, f.long - .4], up, 11.6, .8, .25)
    f.pediment(c - 1.9, c + 1.9, 6.3, .75, .5)
    m.moulding(rectangle(-3.7, 3.7, -1, .7), [(11.6, 0), (11.8, .5), (12.3, .55)])
    g2 = Side(m, (-3.7, .55), (3.7, .55))
    g2.pediment(0, f.long, 12.5, 3.4, .45, field=blue, thick=.45)
    m.quad((-3.7, 12.3, .3), (3.7, 12.3, .3), (3.7, 12.3, -2), (-3.7, 12.3, -2), g)
    for r, d, colour in ((.85, .08, g), (.55, .14, DARK)):   # a niche in the gable
        for q, k in zip(*(lambda l: (l, l[1:] + l[:1]))(regular(c, 13.9, r, 10))):
            g2.tri((c, 13.9, d), (*q, d), (*k, d), colour)
    m.cross(0, .7, 16.2, 1.8)
    # the towers
    for k in (-1, 1):
        a, b = sorted((k * 3.7, k * 7.9))
        line = rectangle(a, b, -4.6, 0)
        for i, s in enumerate(m.sides(line)):
            t = s.long / 2
            outside = i in (0, 1 if k > 0 else 3)
            s.wall(m.low, 12.4, blue if outside else WHITE, [Hole(t, 4, 1, 1.9, 'flat', .3, g), Hole(t, 8.3, 1, 2, 'arch', .3, g)] if outside else [])
            if outside:
                tiles(m, s, .75, s.long - .75, up + 1, 12.2, [(t, 3.6, 1.7, 2.8), (t, 7.9, 1.7, 2.8)])
                s.pilasters([.35, s.long - .35], up, 12.4, .7, .2)
            s.wall(13.2, 18.2, g, [Hole(t, 14, 1.5, 3.2, 'arch', .3, '#ddd0b8', .7, DARK, None, code=UNLIT)])
            s.pilasters([.3, s.long - .3], 13.2, 18.2, .6, .2)
        m.cornice(line, 13.2, .8, .5)
        m.cornice(line, 19, .8, .6)
        m.cap(line, 19, g)
        u, w = (a + b) / 2, -2.3
        for q in grown(line, .1):
            m.urn(*q, 19, 1.9)
        m.lathe(u, w, [(19, 1.8), (20, 1.75), (20.2, 1.95), (21.2, 1.5), (22, .8), (22.3, .5), (23.2, .45), (23.4, .65), (24.2, .1), (24.4, .3), (24.7, .05)], 8, '#ddd0b8')
        m.cross(u, w, 24.5, 1.3, IRON, .05)
    # nave and chancel
    nave = [(7.9, -4.6), (7.9, -24.8), (4.2, -28.9), (4.2, -40.5)]
    for s in m.sides(mirrored(nave)):
        if abs(s.t[1]) < .1 and s.a[1] > -10:
            continue
        high = 12.4 if s.a[1] > -26 and s.b[1] > -30 and s.long > 4 else 10.6
        s.wall(m.low, high, WHITE, row(s, max(1, round(s.long / 5)), 7, 1.4, 2.6, rim=.3) if s.long > 3 else [])
        s.block(0, s.long, m.low, 2.2, .15)
        s.pilasters([.4, s.long - .4], 2.2, high, .7, .2)
    front = [(-7.9, -4.6), (7.9, -4.6), (7.9, -24.8), (4.2, -28.9), (-4.2, -28.9), (-7.9, -24.8)]
    m.cornice(front, 13, .7, .5)
    m.roof(grown(front, .4), 13, [(0, -4.6), (0, -21)], 4.2, TILE_ROOF)
    back = rectangle(-4.2, 4.2, -40.5, -26)
    m.cornice(back, 11.2, .7, .45)
    m.roof(grown(back, .4), 11.2, [(0, -26), (0, -37)], 2.6, TILE_ROOF)
    # wide steps up from the square
    n = 5
    for i in range(n):
        m.box(-6.4 + .3 * i, 6.4 - .3 * i, m.low, up * (i + 1) / n, 0, 4.9 - .75 * i, '#bfb097')
    return m


def tiles(m, side, a, b, v0, v1, free, size=1.05):
    """Pictures on tiles: darker blue figures between white, where no window is. free: middle, lower edge, width and height."""
    n, k = max(1, round((b - a) / size)), max(1, round((v1 - v0) / size))
    for i, s in enumerate(between(a, b, n)):
        for j, v in enumerate(between(v0, v1, k)):
            if any(abs(s - t) < w / 2 + size * .3 and low - size * .3 < v < low + h + size * .3 for t, low, w, h in free):
                continue
            r = size * (.36 if (i + j) % 2 else .26)
            side.quad((s, v - r, .03), (s + r, v, .03), (s, v + r, .03), (s - r, v, .03), '#e9eff4' if (i + j) % 2 else '#3f69a8')


# ---------------------------------------------------------------------------------------------------------------------

def teatro():
    """The national theatre in Batalha: tall windows between columns, and wine-red panels on its long sides."""
    m = Model('teatro', (2423.2, 1982.8), (2422.282, 1982.404), '#d8c7a4')
    g, dim = m.stone, '#c4b28d'
    m.gates = [(0, 1), (-9, 1), (9, 1)]
    half, back_ = 11.3, -60
    line = rectangle(-half, half, back_, 0)
    m.solid(line, 18)
    m.plinth(line, .9, .2, dim)
    top = 17
    f, left, back, right = (m.sides(line)[k] for k in (0, 1, 2, 3))
    c = f.long / 2
    # the front: a rough ground floor with doors, three tall windows between pairs of columns
    f.wall(m.low, 5.6, dim, [Hole(c + k * 4.5, .2, 2.2, 4.2, 'arch', .35, g, .7, WINE, None, sill=False) for k in (-1, 0, 1)] + [Hole(t, 1.4, 1.5, 2.8, 'flat', .3, g) for t in (2.3, f.long - 2.3)])
    for v in (1.6, 2.8, 4):
        for t in (.7, c - 7, c - 2.2, c + 2.2, c + 7, f.long - .7):
            f.block(t - .7, t + .7, v - .48, v + .48, .15, g)
    f.wall(6.3, 14, g, [Hole(c + k * 4.5, 7, 2.4, 5.8, 'arch', .3, '#e6d9bd', .5, bars=(2, 4)) for k in (-1, 0, 1)] + [Hole(t, 7.4, 1.5, 3.6, 'flat', .3) for t in (2.3, f.long - 2.3)])
    f.columns([c + s for s in (-7, -6.2, -2.65, -1.85, 1.85, 2.65, 6.2, 7)], 6.6, 13.6, .32, .55, '#e6d9bd')
    f.block(c - 7.6, c + 7.6, 13.5, 14.4, 1.1)
    f.pilasters([.6, f.long - .6], 6.3, 14, .9, .3)
    for k in (-1, 0, 1):
        f.balustrade(c + k * 4.5 - 1.5, c + k * 4.5 + 1.5, 6.4, 1, .75, 9, gap=.4)
    for t in (2.3, f.long - 2.3):
        crown(m, f, t, 11.6, 2.4)
        f.block(t - .8, t + .8, 12.7, 13.4, .2, '#e6d9bd')
    f.wall(14.4, top, g, [Hole(c + k * 4.5, 15, 1.8, 1.2, 'flat', .2) for k in (-1, 0, 1)])
    f.block(0, f.long, 5.6, 6.3, .45)
    # the long sides
    for s in (left, right, back):
        n = round(s.long / 4.4)
        s.wall(m.low, 5.6, dim, row(s, n, 1.5, 1.4, 2.6, rim=.3))
        s.block(0, s.long, 5.6, 6.2, .35)
        s.wall(6.2, 14, WINE, row(s, n, 7.6, 1.5, 3.4, rim=.35))
        s.wall(14, top, g, row(s, n, 14.8, 1.3, 1.1, rim=.2))
        s.pilasters([.5] + [s.long * k / n for k in range(1, n)] + [s.long - .5], 6.2, 14, .9, .3)
        for t in between(0, s.long, n):
            crown(m, s, t, 11.7, 2.4)
    m.cornice(line, 14.4, .6, .5)
    m.cornice(line, top + 1, 1.1, .95)
    for s in (f, left, right):
        s.balustrade(.3, s.long - .3, top + 1, 1.2, .1, 4.4)
    # above the front: a block with a group of figures
    f.block(c - 5, c + 5, top + 1, top + 3, .1, d=0)
    f.quad((c - 5, top + 3, 0), (c + 5, top + 3, 0), (c + 5, top + 3, -3), (c - 5, top + 3, -3), g)
    for t in (c - 5, c + 5):
        f.quad((t, top + 1, 0), (t, top + 1, -3), (t, top + 3, -3), (t, top + 3, 0), g)
    f.pediment(c - 3.2, c + 3.2, top + 3, 1.4, .3, d=-.1)
    for t, high in ((c - 4.3, 2.4), (c, 3), (c + 4.3, 2.4)):
        u, _, w = f.at(t, 0, -.8)
        m.statue(u, w, top + (4.4 if t == c else 3), high)
    # roofs: over the audience, and the higher stage house behind it
    m.roof(grown(rectangle(-half, half, -36, 0), -.5), top + 1.1, [(0, -8), (0, -28)], 4, ZINC)
    stage = rectangle(1 - half, half - 1, back_ + 2, -35)
    for s in m.sides(stage):
        s.wall(top, 24.4, g)
        s.pilasters(between(0, s.long, 5), top + 1, 24.4, .8, .2)
    m.cornice(stage, 25.2, .8, .6)
    m.roof(grown(stage, .5), 25.2, [(0, -42), (0, -51)], 3, ZINC)
    m.cap(rectangle(-half, half, back_, back_ + 4), top + .9, ZINC, UNLIT)
    return m


LANDMARKS = [clerigos, city_hall, sao_bento, cathedral, bolhao, santo_ildefonso, teatro]
