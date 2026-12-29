"""Landmarks north and east of the centre: the barracks on Praça da República, the metro station of Trindade, the public
library beside the garden of São Lázaro, the tall Edifício Miradouro, and the campus of the Faculty of Engineering.
See landmarks.py.
"""
import math
from model_kit import (DARK, DOOR, FINE, GLASS, IRON, PANE, TILE_ROOF, UNLIT, WHITE, Hole, Lifted, Model, Side, between, crown, dormer, grown, row)

GRANITE, DARKER, LIME = '#bfb39d', '#a89d89', '#f3f0e8'
CLAD, PANEL, GRAVEL, PLANT, CELLS, CREAM = '#b5b1a8', '#e8e5dd', '#9b8174', '#9da0a0', '#33404f', '#efece4'
BRICK, SAND, LAWN = '#8d5f4a', '#e2d3b6', '#83a04f'


def loop(m, *points):
    """An outline from points on the map, in the order that Side needs: to the right for somebody outside."""
    turn = sum(a[0] * b[1] - a[1] * b[0] for a, b in zip(points, points[1:] + points[:1]))
    return [m.local(*p) for p in (points if turn < 0 else points[::-1])]


def block(m, outline, v0, v1, colour, floors=(), size=1.3, every=3.4, skip=(), top=GRAVEL, rim=.12, edge=.3, frame=None):
    """A modern building with a flat roof. floors: heights of the windows. skip: numbers of the sides without any."""
    for k, s in enumerate(m.sides(outline)):
        s.panel(0, s.long, m.low if v0 == 0 else v0, v1, colour)
        n = round((s.long - 1.6) / every)
        if n > 0 and k not in skip:
            for v in floors:
                s.flat_windows(n, v, size, size, .8, s.long - .8, rim, frame or colour)
    m.moulding(outline, [(v1 - .45, 0), (v1 - .45, .12), (v1 + edge, .12), (v1 + edge, -.25), (v1, -.25)], colour, False)
    m.cap(outline, v1, top, UNLIT)
    if v0:
        m.cap(outline, v0, colour)


# ---------------------------------------------------------------------------------------------------------------------

def quartel():
    """The barracks: white walls between granite strips, two tall storeys around a deep yard, and in the middle of the
    front a higher part in rough granite blocks, with a porch of three arches that carries a balcony."""
    m = Model('quartel', (1983.7, 815.7), (1989.4, 815.92), GRANITE, '#5d6a5c')
    m.low, eaves, high = -5, 12.6, 17.2
    whole = loop(m, (1931.5, 813.1), (1972.5, 814.6), (1994.9, 815.4), (2035.5, 816.5), (2036.7, 776), (2039.3, 675.8), (1996.3, 674.6), (1996, 689.9), (2023.8, 690.7),
                 (2020.7, 800.5), (1973, 799.1), (1948.4, 798.3), (1964.3, 691.7), (1949.5, 691.4), (1937.3, 772.8), (1932.6, 797.9))
    def bay(s, near):
        if not near:
            return []
        n = round((s.long - 3) / 4.4)
        return [h for t in between(1.5, s.long - 1.5, n) for h in (Hole(t, 1.9, 1.35, 2.5, rim=.28, bars=(1, 2)), Hole(t, 4.96, 1.35, 1, rim=.28, bars=(1, 0), sill=False), Hole(t, 7.9, 1.35, 2.9, rim=.28, bars=(1, 3)))]
    for s in m.sides(whole):
        x, z = m.world(*((a + b) / 2 for a, b in zip(s.a, s.b)))
        street = abs(s.n[1]) > .8 and z > 810 or x > 2036 or x < 1946 and s.n[0] < 0   # what one sees from the streets
        if s.long < 3 or abs(z - 815) < 1.2 and s.long < 24:
            s.panel(0, s.long, m.low, eaves, LIME)
            continue
        s.wall(m.low, eaves, LIME, bay(s, street))
        if not street:
            for v, h in ((1.9, 2.6), (7.9, 2.6)):
                s.flat_windows(round(s.long / 4.6), v, 1.3, h, 1, s.long - 1)
            continue
        s.block(0, s.long, m.low, 1.05, .14, None, 0, False)
        s.block(0, s.long, 6.5, 7.15, .16)
        for a in (0, s.long - 1.3):
            for k in range(11):   # rough blocks at the corners
                s.block(a - (.05 if k % 2 else 0), a + 1.3 + (.05 if k % 2 else 0), 1.05 + k * .98, 1.05 + (k + .9) * .98, .2, None, 0, False)
    m.cornice(whole, eaves + .2, .8, .6)
    at = lambda *p: loop(m, *p)
    for quad, ridge in ((at((1931.5, 813.1), (1974, 814.6), (1974, 799.1), (1932.6, 797.9)), ((1940, 805.8), (1980, 807))),
                        (at((1993, 815.2), (2035.5, 816.5), (2035.9, 801), (1993, 799.8)), ((1986, 807.5), (2027.5, 808.8))),
                        (at((1932.6, 797.9), (1948.4, 798.3), (1964.3, 691.7), (1949.5, 691.4)), ((1939.6, 806), (1955.8, 699))),
                        (at((2020.7, 800.5), (2035.9, 801), (2039.2, 676), (2024.2, 675.4)), ((2028, 808), (2031.6, 683.5))),
                        (at((1996, 689.9), (2039.2, 691.1), (2039.3, 675.8), (1996.3, 674.6)), ((2004, 682.4), (2031.4, 683.2)))):
        m.roof(quad, eaves + .2, [m.local(*p) for p in ridge], 3.6, TILE_ROOF, .5)
    # the middle
    mid = [(-11.3, .5), (11.2, .5), (11.2, -17), (-11.3, -17)]
    for k, s in enumerate(m.sides(mid)):
        holes = [Hole(t, 13.2, 1.4, 2.1, rim=.3) for t in between(1.5, s.long - 1.5, 5)] if k in (0, 2) else []
        if k == 0:
            holes += [Hole(t, 7.6, 1.6, 3.5, rim=.3, bars=(1, 3), sill=False) for t in between(1.5, s.long - 1.5, 5)]
            holes += [Hole(11.25 + 3.9 * j, .1, 2.3, 4.6, 'arch', rim=.3, fill=DOOR, bars=None, sill=False) for j in (-1, 0, 1)] + [Hole(t, 2.2, 1.4, 2.6, rim=.3) for t in (2.6, 19.9)]
        s.wall(m.low, high, GRANITE, holes)
        for j in range(17):   # rows of rough blocks
            v = .5 + j * .98
            for a, b in ((0, 1.35), (s.long - 1.35, s.long)):
                s.block(a, b, v, v + .86, .22, DARKER if j % 2 else None, 0, False)
        for v in (6.5, 12.1):
            s.block(0, s.long, v, v + .5, .25)
    m.cornice(mid, high + .2, .9, .7)
    m.roof(mid, high + .2, [(-4, -8.2), (4, -8.2)], 3.4, TILE_ROOF, .5)
    for u, w in mid:
        m.urn(u * .97, w + (-.4 if w > 0 else .4), high + .2, 2)
    for x, z in ((1932.3, 812.4), (2034.8, 815.7), (1973, 814), (1994.2, 814.8)):
        m.urn(*m.local(x, z), eaves + .2, 1.8)
    # the porch
    porch = [(-6.2, 3.6), (6.2, 3.6), (6.2, .5), (-6.2, .5)]
    front, right, _, left = m.sides(porch)
    for s in (front, right, left):
        s.panel(0, s.long, m.low, -.3, GRANITE)
        arches = [6.2 + 3.9 * j for j in (-1, 0, 1)] if s is front else [1.55]
        s.wall(-.3, 6.2, GRANITE, [Hole(t, -.2, 2.5 if s is front else 1.7, 4.7, 'arch', rim=.3, deep=.55, fill=DARK, bars=None, sill=False) for t in arches])
        s.block(0, s.long, 5.9, 6.5, .3)
        s.balustrade(0, s.long, 6.5, 1.05, d=-.15, posts=4)
    m.cap(porch, 6.5, DARKER)
    for u in (-9.2, 8.7):   # striped boxes for the guards
        for k in range(6):
            m.box(u, u + 1.1, .4 * k, .4 * k + .4, 1, 2.1, '#4c7a57' if k % 2 else WHITE)
        m.box(u - .1, u + 1.2, 2.4, 2.6, .9, 2.2, '#4c7a57')
    for u in (-7.4, 7.4):   # two poles without flags
        m.lathe(u, 1.6, [(-.3, .09), (high + 3, .05)], 5, '#d9d5c8', code=UNLIT)
    m.solid(at((1931.5, 813.1), (1974, 814.6), (1973.6, 799.1), (1932.6, 797.9)), 13); m.solid(at((1993, 815.2), (2035.5, 816.5), (2035.9, 801), (1993.4, 799.8)), 13)
    m.solid(at((1932.6, 797.9), (1948.4, 798.3), (1964.3, 691.7), (1949.5, 691.4)), 13)
    m.solid(at((2020.7, 800.5), (2035.9, 801), (2039, 691.1), (2023.8, 690.7)), 13); m.solid(at((1996, 689.9), (2039, 691.1), (2039.3, 675.8), (1996.3, 674.6)), 13)
    m.solid(mid, 17); m.solid(porch, 7)
    m.gates = [(0, 5), (-20, 4), (20, 4)]
    return m


# ---------------------------------------------------------------------------------------------------------------------

def trindade_station():
    """The metro station: one long low white box in the slope. A deep band hangs over a glass front with slim columns.
    Where the ground falls away it ends in a plain white wall. On the flat roof there is grass."""
    m = Model('trindade station', (2236.5, 1139), (2240.1, 1150.7), CREAM, '#8b9296')
    m.low, under, top = -4, 6.7, 9.9
    whole = loop(m, (2222.1, 1091.5), (2267.5, 1084.3), (2271.4, 1109.2), (2275, 1108.6), (2282.5, 1155.8), (2285.7, 1177.1), (2250, 1182.7), (2226.7, 1106.6))
    for s in m.sides(whole):
        x, z = m.world(*s.a)
        west, north = s.n[1] > .9 and s.long > 30, s.long > 40 and s.n[0] < -.7
        if west or north:
            shut = s.long - 27 if west else s.long   # from here on a plain wall
            deep = 3.2
            s.panel(0, shut, under, top, CREAM)
            s.quad((0, under, 0), (shut, under, 0), (shut, under, -deep), (0, under, -deep), '#cfcbc0')
            s.glazing(0, shut, -.5, under, round(shut / 2.6), 3, d=-deep)
            s.panel(0, shut, m.low, -.4, DARKER, -deep)
            for t in between(1.4, shut - 1, round(shut / 6.5)):
                s.model.lathe(*(lambda p: (p[0], p[2]))(s.at(t, 0, -.45)), [(m.low, .17), (under, .17)], 6, '#dcd9d0')
            if west:
                s.panel(shut, s.long, m.low, top, CREAM)
                s.quad((shut, m.low, 0), (shut, under, 0), (shut, under, -deep), (shut, m.low, -deep), CREAM)
        else:
            s.panel(0, s.long, m.low, top, CREAM)
            if s.long > 30 and s.n[1] < -.5:
                s.flat_windows(round(s.long / 5), 5.2, 2.6, 1.5, 2, s.long - 2, .1, CREAM)
            elif 30 < s.long < 40:   # the way in at the low end
                s.glazing(9, 24, 0, 3.6, 8, 2, d=.1)
                s.block(8, 25, 3.6, 4, 1.6)
    m.moulding(whole, [(top - .3, 0), (top - .3, .15), (top + .35, .15), (top + .35, -.4), (top, -.4)], CREAM, False)
    m.cap(whole, top, '#cdc6b6', UNLIT)
    for lawn in (((2228, 1096), (2263, 1090.4), (2266.4, 1111), (2234.5, 1116)), ((2236.5, 1121), (2268.4, 1116), (2274.4, 1153), (2247.6, 1157.2))):
        p = loop(m, *lawn)
        m.moulding(p, [(top, 0), (top + .3, 0)], CREAM, False)
        m.cap(p, top + .3, LAWN, UNLIT)
    hut = loop(m, (2278.8, 1156.4), (2288.7, 1155), (2290.9, 1170), (2281, 1171.4))
    block(m, hut, 0, 13, CREAM, (), top='#cdc6b6')
    for s in m.sides(hut):
        s.flat_windows(3, 10.4, 2.2, 1.3, 1, s.long - 1, .1, CREAM)
    m.solid(whole, 10); m.solid(hut, 13)
    m.gates = [(10, 1), (20, 1)]
    return m


# ---------------------------------------------------------------------------------------------------------------------

def biblioteca():
    """The public library in an old convent: white walls with granite corners, barred windows with flat arches below, tall
    ones with little balconies above, a clay roof full of small dormers, and a cloister inside."""
    m = Model('biblioteca', (2888.5, 1838.3), (2889.4, 1850.5), GRANITE, '#efe9dc')
    m.low, eaves = -4, 13
    whole = loop(m, (2886.2, 1807.1), (2890.8, 1869.5), (2936.4, 1866.2), (2933.1, 1820.4), (2905.7, 1822.4), (2904.9, 1811.6), (2916, 1806.2), (2911.1, 1795))
    for s in m.sides(whole):
        x, z = m.world(*((a + b) / 2 for a, b in zip(s.a, s.b)))
        west, south, north = x < 2889.5, z > 1866, z < 1803
        if west or south or north:
            n = round((s.long - 3) / 4.1)
            n += west and n % 2 == 0   # a door in the middle
            holes = []
            for k, t in enumerate(between(1.5, s.long - 1.5, n)):
                door = west and k == n // 2
                holes += [Hole(t, .1, 2.4, 4.3, 'arch', rim=.45, deep=.6, fill=DOOR, bars=None, sill=False) if door else Hole(t, 1.7, 1.9, 2.1, rim=.3, bars=(4, 3)),
                          Hole(t, 6.3, 1.35, 2.9, rim=.28, bars=(1, 3), sill=False), Hole(t, 10.8, 1.05, 1.05, rim=.25, bars=(1, 1))]
                crown(m, s, t, 9.6, 2.3)
                s.block(t - 1.1, t + 1.1, 6, 6.2, .75)
                for a, b, d in ((t - 1.05, t + 1.05, .7),):
                    s.railing(a, b, 6.2, .95, d)
                if not door:   # the flat arch: a keystone and its neighbours stand out
                    s.block(t - .22, t + .22, 3.75, 4.35, .14)
            s.wall(m.low, eaves, LIME, holes)
            s.block(0, s.long, m.low, 1.1, .16, DARKER, 0, False)
            s.block(0, s.long, 5.2, 5.55, .14)
            if west:
                s.pilasters([s.long / 2 - 2.1, s.long / 2 + 2.1], 0, 5.4, .7, .35)
                s.pediment(s.long / 2 - 2.8, s.long / 2 + 2.8, 5.6, .5, .5, thick=.2)
            for a in (.65, s.long - .65):
                s.pilasters([a], 0, eaves - .5, 1.3, .24)
            slope = Lifted(s, .1)
            for t in between(3, s.long - 3, round(s.long / 6.2)):
                dormer(slope, t, eaves + .9, -1.5, 1.25, 1.35, LIME, TILE_ROOF)
        else:
            s.wall(m.low, eaves, LIME)
            for v, h in ((2, 1.8), (6.4, 2.4), (10.7, 1.1)):
                if s.long > 6:
                    s.flat_windows(round(s.long / 4.5), v, 1.2, h, 1, s.long - 1)
    m.cornice(whole, eaves + .2, .7, .65)
    # the roof goes around the cloister
    outer = grown(loop(m, (2887.4, 1822.8), (2890.8, 1869.5), (2936.4, 1866.2), (2933.1, 1820.4)), .6)
    court = loop(m, (2902, 1834.9), (2921, 1833.4), (2922.5, 1852.4), (2903.5, 1853.9))
    near = min(range(4), key=lambda k: math.dist(court[k], outer[0]))
    court = court[near:] + court[:near]
    v = eaves + .2
    for k in range(4):
        j = (k + 1) % 4
        a, b, c, d = outer[k], outer[j], court[j], court[k]
        e, f = (tuple((p + q) / 2 for p, q in zip(*r)) for r in ((a, d), (b, c)))
        m.quad((a[0], v, a[1]), (b[0], v, b[1]), (f[0], v + 3.4, f[1]), (e[0], v + 3.4, e[1]), TILE_ROOF, UNLIT)
        m.quad((e[0], v + 3.4, e[1]), (f[0], v + 3.4, f[1]), (c[0], v, c[1]), (d[0], v, d[1]), TILE_ROOF, UNLIT)
        s = Side(m, c, d)
        s.wall(-1, v, LIME, row(s, 5, 0, 2.6, 4.2, .6, s.long - .6, top='arch', rim=.25, deep=.8, fill='#8f8775', bars=None, sill=False))
        s.flat_windows(5, 6.4, 1.3, 2.4, .6, s.long - .6)
        s.block(0, s.long, 5.2, 5.6, .2)
    m.cap(court, -.4, LAWN, UNLIT)
    # and over the wing to the north, which has a bend
    p = {k: (a, y, b) for k, (x, z, y) in {'a': (2885.5, 1806.7, v), 'b': (2887.4, 1826, v), 'c': (2905.9, 1824.6, v), 'd': (2904.9, 1812, v), 'e': (2916.8, 1806.5, v), 'f': (2911.4, 1794.3, v),
                                            'r': (2896.7, 1827, v + 3.4), 's': (2895.6, 1812.5, v + 3.4), 't': (2908, 1804.6, v + 3.4)}.items() for a, b in [m.local(x, z)]}
    for t in 'brsa', 'rcds', 'afts', 'sted':
        m.quad(*(p[k] for k in t), TILE_ROOF, UNLIT)
    m.tri(p['f'], p['e'], p['t'], TILE_ROOF, UNLIT)
    for x, z in ((2886.6, 1807.5), (2891.1, 1869.1), (2936, 1865.9), (2910.9, 1795.5)):
        u, w = m.local(x, z)
        m.box(u - .5, u + .5, eaves, eaves + 1, w - .5, w + .5)
        m.lathe(u, w, [(eaves + 1, .62), (eaves + 1.25, .62), (eaves + 1.3, .42), (eaves + 3.6, .04)], 4)
    m.solid(whole, 13)
    m.gates = [(0, 1), (-12, 1), (12, 1)]
    return m


# ---------------------------------------------------------------------------------------------------------------------

def miradouro():
    """The tall brown tower on the hill: brick at the corners, pale fields full of small windows between them, and a
    glass storey under a white band at the very top."""
    m = Model('miradouro', (2835.25, 774.4), (2832.2, 783.8), '#cfc4b0', '#d9d3c4')
    m.low, floors, step, first = -5, 13, 3.05, 4.2
    top = first + floors * step
    whole = loop(m, (2843.3, 759.3), (2841.2, 765.9), (2838.3, 765), (2832.2, 783.8), (2849.2, 789.3), (2850.5, 785.4), (2853.5, 786.4), (2860.4, 764.9))
    for s in m.sides(whole):
        s.panel(0, s.long, m.low, top, BRICK)
        if s.long > 15:
            broad = abs(s.n[1]) > .8
            a, b = (2.2, s.long - 2.2) if broad else (s.long / 2 - 3.6, s.long / 2 + 3.6)
            s.panel(a, b, first, top - .3, SAND, .1)
            n = 6 if broad else 2
            for k in range(floors):
                v = first + k * step
                s.block(a, b, v - .14, v + .06, .16, BRICK, 0, False)
                s.flat_windows(n, v + .95, 1.25, 1.35, a + .3, b - .3, .16, '#f4efe2')
            s.glazing(a, b, .1, 3.3, round((b - a) / 2.2), 1, d=.08)   # shops
            s.block(a - .4, b + .4, 3.4, 3.8, .5, '#d9d3c4')
        elif s.long > 5:
            s.flat_windows(1, first + 1, 1, 1.3, rim=.12)
    m.moulding(whole, [(top - .1, 0), (top - .1, .25), (top + .5, .25), (top + .5, -.9), (top + .5, -1.4)], '#cfc4b0', False)
    m.cap(whole, top + .5, '#a89f92', UNLIT)
    upper = grown(whole, -1.5)
    for s in m.sides(upper):
        if s.long > 2:
            s.glazing(0, s.long, top + .5, top + 3.3, max(1, round(s.long / 1.8)), 1, d=0)
        else:
            s.panel(0, s.long, top + .5, top + 3.3, SAND)
    m.moulding(grown(whole, -1), [(top + 3.2, -.5), (top + 3.2, 0), (top + 4.5, 0)], WHITE, False)
    m.cap(grown(whole, -1), top + 4.5, '#b9b2a6', UNLIT)
    u, w = (sum(p[k] for p in whole) / len(whole) for k in (0, 1))
    m.box(u - 4, u + 3.4, top + 4.5, top + 7.2, w - 3, w + 2.6, BRICK)
    m.lathe(u + 1.8, w, [(top + 7.2, .07), (top + 12, .03)], 4, IRON, code=UNLIT)
    m.solid(whole, top)
    m.gates = [(0, 1), (-6, 1), (6, 1)]
    return m


# ---------------------------------------------------------------------------------------------------------------------

def solar(m, outline, v, rows=6):
    """Dark panels in rows on a flat roof with four corners."""
    a, b, c, d = grown(outline, -2.2)
    mix = lambda p, q, t: (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)
    for k in range(rows):
        s, t = (k + .12) / rows, (k + .72) / rows
        p, q, r, e = mix(a, d, s), mix(b, c, s), mix(b, c, t), mix(a, d, t)
        m.quad((p[0], v + .3, p[1]), (q[0], v + .3, q[1]), (r[0], v + 1, r[1]), (e[0], v + 1, e[1]), CELLS, UNLIT)
        m.quad((e[0], v, e[1]), (r[0], v, r[1]), (r[0], v + 1, r[1]), (e[0], v + 1, e[1]), PLANT, UNLIT)


def feup_classrooms():
    """The six grey blocks along the street, with dark panels on their roofs, and the lower wing that joins them behind."""
    m = Model('feup classrooms', (3330, -1656), (3347.4, -1659.9), CLAD, CLAD)
    m.low = -6
    west = loop(m, (3270.3, -1697.6), (3377.7, -1673.4), (3384.6, -1669.7), (3377.7, -1639.4), (3360.1, -1643.4), (3365.3, -1666.4), (3347.9, -1670.3), (3342.7, -1647.3), (3325.6, -1651.2),
                (3330.8, -1674.1), (3313.3, -1678), (3308.3, -1655.7), (3291, -1659.6), (3296.1, -1682.3), (3278.5, -1686.3), (3273.4, -1663.5), (3256, -1667.4), (3262.8, -1697.7))
    east = loop(m, (3392.2, -1634.7), (3409.1, -1628.6), (3417, -1650.6), (3434, -1644.5), (3426, -1622.4), (3442.7, -1616.4), (3453.2, -1645.4), (3409.5, -1661.2), (3402.7, -1663.6))
    back = loop(m, (3270.3, -1697.6), (3384.9, -1671.8), (3386.2, -1676.2), (3271.4, -1702.3)), loop(m, (3384.9, -1671.8), (3447.1, -1650.4), (3449.4, -1653.9), (3386.2, -1676.2))
    for outline, lift in ((west, 0), (east, 2)):
        block(m, outline, 0, 16.6 + lift, CLAD, [1.4 + lift + 4.05 * k for k in range(4)], 1.35, 3.5, top='#a39c90', frame='#8f8b83')
    for p, lift in zip(back, (1, 2)):
        block(m, p, 0, 8 + lift, PANEL, [1.5 + lift, 5 + lift], 1.5, 4, top='#a39c90')
    for x0, z0, x1, z1, lift in ((3256, -1667.4, 3273.4, -1663.5, 0), (3291, -1659.6, 3308.3, -1655.7, 0), (3325.6, -1651.2, 3342.7, -1647.3, 0), (3360.1, -1643.4, 3377.7, -1639.4, 0),
                                 (3392.2, -1634.7, 3409.1, -1628.6, 2), (3426, -1622.4, 3442.7, -1616.4, 2)):
        dx, dz = (x1 - x0) / math.dist((x0, z0), (x1, z1)), (z1 - z0) / math.dist((x0, z0), (x1, z1))
        solar(m, loop(m, (x0, z0), (x1, z1), (x1 + dz * 21, z1 - dx * 21), (x0 + dz * 21, z0 - dx * 21)), 16.6 + lift)
    for p, lift in ((((3271.6, -1689.4), (3303.7, -1682.1), (3305, -1687.8), (3272.9, -1695)), 0), (((3341, -1673.5), (3373, -1666.3), (3374.3, -1672), (3342.3, -1679.2)), 0),
                    (((3410.5, -1654.6), (3441.4, -1643.5), (3443.4, -1648.9), (3412.4, -1660)), 2)):
        block(m, loop(m, *p), 16.6 + lift, 19.8 + lift, PANEL, (), top=PLANT)
    m.solid(west, 17); m.solid(east, 18); m.solid(back[0], 9); m.solid(back[1], 10)
    m.gates = [m.local(3318, -1660)]
    return m


def feup_departments():
    """The white side of the campus: a long wing with an open gallery of square pillars, and behind it five tall blocks
    with small square windows and brown roofs. Glass bridges lead over the inner street to the laboratories."""
    m = Model('feup departments', (3376, -1710.9), (3411.7, -1708.2), PANEL, PANEL)
    m.low = -6
    for (x0, z0), (x1, z1), (x2, z2), (x3, z3), lift in (((3303.4, -1717.1), (3339.5, -1714.1), (3340.8, -1729.9), (3304.3, -1732.9), -1), ((3339.5, -1714.1), (3411.7, -1708.2), (3413, -1724), (3340.8, -1729.9), 0),
                                                         ((3411.7, -1708.2), (3466.4, -1703.8), (3467.7, -1719.6), (3413, -1724), .7), ((3466.4, -1703.8), (3484.6, -1702.4), (3485.9, -1718), (3467.7, -1719.6), 1)):
        p = loop(m, (x0, z0), (x1, z1), (x2, z2), (x3, z3))
        s = next(k for k in m.sides(p) if k.n[1] > .9)
        n, deep = round(s.long / 4.5), 3.2
        for t in [s.long * k / n for k in range(n)] + [s.long - .55]:
            s.block(t, t + .55, m.low, 4.1 + lift, .55, PANEL, -.55, False)
            for e in (t, t + .55):
                s.quad((e, m.low, -.55), (e, 4.1 + lift, -.55), (e, 4.1 + lift, 0), (e, m.low, 0), PANEL)
        s.quad((0, 4.1 + lift, 0), (s.long, 4.1 + lift, 0), (s.long, 4.1 + lift, -deep), (0, 4.1 + lift, -deep), '#c9c5bb')
        s.panel(0, s.long, m.low, 4.1 + lift, '#cbc7bd', -deep)
        for t in between(0, s.long, n):
            s.panel(t - 1.5, t + 1.5, .3 + lift, 3.2 + lift, PANE, -deep + .06, m.window())
        for k in m.sides(p):
            k.panel(0, k.long, 4.1 + lift if k.n[1] > .9 else m.low, 8 + lift, PANEL)
        s.flat_windows(n * 2, 5.4 + lift, 1.3, 1.3, 0, s.long, .12, '#c9c5bb')
        m.moulding(p, [(7.6 + lift, 0), (7.6 + lift, .12), (8.3 + lift, .12), (8.3 + lift, -.25), (8 + lift, -.25)], PANEL, False)
        m.cap(p, 8 + lift, GRAVEL, UNLIT)
        m.solid(p, 8)
    for points, high, lift, box in ((((3284.8, -1718.7), (3303.2, -1718.5), (3304.3, -1732.9), (3297.2, -1733.5), (3300.4, -1773.4), (3282.1, -1774.9), (3278.4, -1729), (3285.6, -1728.4)), 18.2, -1.4, (3289.5, -1735, 3292.6, -1768)),
                                    (((3321.2, -1717.8), (3339.8, -1717.6), (3344, -1769.8), (3325.6, -1771.3)), 18.2, -.6, (3329.6, -1730.8, 3332.5, -1767)),
                                    (((3357.8, -1717.1), (3376.1, -1716.7), (3380.2, -1766.9), (3362, -1768.3)), 18.2, .2, (3365.6, -1727, 3368.8, -1764)),
                                    (((3412.3, -1715.6), (3430.7, -1715.4), (3434.6, -1762.2), (3416.3, -1763.6)), 16, .8, (3424.6, -1728, 3427.1, -1759)),
                                    (((3448.7, -1715), (3467.3, -1714.5), (3470.9, -1759.2), (3452.5, -1760.7)), 16, .8, (3457, -1726, 3459.5, -1756)),
                                    (((3485, -1706.9), (3502.9, -1700.3), (3507.3, -1756.1), (3489, -1757.5)), 18.2, 1.2, (3493, -1717, 3495.9, -1753))):
        p = loop(m, *points)
        block(m, p, 0, high + lift, PANEL, [1.4 + lift + 3.55 * k for k in range(5 if high > 17 else 4)], 1.2, 3, rim=.1, frame='#c9c5bb')
        x0, z0, x1, z1 = box   # the long box with the machines
        block(m, loop(m, (x0 - 2, z0 + .2), (x0 + 2, z0 - .2), (x1 + 2, z1 - .2), (x1 - 2, z1 + .2)), high + lift, high + lift + 2.4, PLANT, (), top='#8c8f8f')
        m.solid(p, high)
    hall = loop(m, (3376.9, -1727), (3395.3, -1725.5), (3397.4, -1753.3), (3401.7, -1753), (3402.4, -1761.4), (3379.8, -1763.3))
    block(m, hall, 0, 5.4, PANEL, [2.2], 1.5, 4)
    m.solid(hall, 5)
    for x, z0, z1, lift in ((3371, -1767, -1777.5, .2), (3426, -1762.5, -1773.2, .8), (3497.5, -1756.5, -1767.2, 1.2)):   # bridges
        p = loop(m, (x - 1.7, z0), (x + 1.7, z0 - .3), (x + 2.5, z1 - .3), (x - .9, z1))
        for s in m.sides(p):
            s.panel(0, s.long, 8 + lift, 11.6 + lift, PANEL)
            if s.long > 5:
                s.glazing(0, s.long, 8.7 + lift, 11 + lift, 5, 1, d=.05)
        m.cap(p, 11.6 + lift, PLANT, UNLIT); m.cap(p, 8 + lift, '#a9a69e')
        m.over.append(p)
    m.gates = [m.local(3376, -1708)]
    return m


def feup_laboratories():
    """The laboratories on the far side of the inner street: broad white halls with a taller strip along the street."""
    m = Model('feup laboratories', (3437, -1770), (3453.6, -1768.7), PANEL, PANEL)
    m.low = -6
    for points, lift, floors, high in ((((3362.9, -1778.1), (3417.7, -1773.7), (3422.2, -1832.6), (3367.7, -1837)), .4, 3, 12.5), (((3471.7, -1769), (3508.3, -1766.1), (3513.1, -1825.7), (3476.6, -1828.7)), 1.4, 3, 12.5)):
        block(m, loop(m, *points), 0, high + lift, PANEL, [1.6 + lift + 3.8 * k for k in range(floors)], 1.4, 4.2, rim=.1, frame='#c9c5bb')
        m.solid(loop(m, *points), high)
        (x0, z0), (x1, z1) = points[:2]
        strip = loop(m, (x0 + .3, z0 - .6), (x1 - .3, z1 - .6), (x1 + .7, z1 - 10.5), (x0 + 1.3, z0 - 10.5))
        block(m, strip, high + lift, high + lift + 4.4, PANEL, [high + lift + 1.5], 1.4, 3.4, rim=.1, frame='#c9c5bb')
    middle = loop(m, (3418, -1773.5), (3453.6, -1770.6), (3454.9, -1787.2), (3419, -1789.2))
    block(m, middle, 0, 16.6, PANEL, [1.6 + 3.8 * k for k in range(4)], 1.4, 3.6, rim=.1, frame='#c9c5bb')
    m.solid(middle, 17)
    voltage = loop(m, (3442.1, -1787.6), (3455, -1786.6), (3456, -1800.2), (3443.2, -1801.2))
    block(m, voltage, 0, 12, PLANT, (), top='#8c8f8f')
    m.solid(voltage, 12)
    # the small ones beside them
    for points, high in ((((3338.7, -1791.9), (3336.4, -1794.3), (3337.6, -1808.5), (3339.2, -1812.9), (3342.6, -1818.8), (3346.5, -1818.4), (3343.8, -1791.5)), 7.2), (((3337.2, -1783.5), (3345.2, -1782.9), (3345.9, -1791.3), (3337.8, -1791.9)), 4.4), (((3326.7, -1784.4), (3332.1, -1784), (3332.7, -1792.3), (3327.3, -1792.8)), 4.4)):
        p = loop(m, *points)
        block(m, p, 0, high, PANEL, [1.6, 4.6] if high > 5 else (), 1.3, 3.6, rim=.1, frame='#c9c5bb')
        m.solid(p, high)
    m.gates = [m.local(3436, -1768)]
    return m


def feup_entrance():
    """The grey stone building at the entrance, with huge framed openings and a row of deep square holes above them. Beside
    it the closed block of the auditorium, under a grid of beams, and the low hall of the bar."""
    m = Model('feup entrance', (3232.9, -1696.8), (3250.6, -1693), CLAD, '#6d7478')
    m.low, high = -5, 13.2
    main = loop(m, (3215.1, -1700.6), (3250.6, -1693), (3252.3, -1706.8), (3240.3, -1709.5), (3249.2, -1736.2), (3237.7, -1740.3), (3239, -1743.8), (3226.4, -1748.2), (3225, -1729.4), (3221.9, -1719.3))
    for s in m.sides(main):
        if s.long > 20:
            n = 3 if s.n[1] > .9 else 2
            wide = (s.long - 2) / n
            holes = [Hole(t, .4, wide - 2.6, 6.6, rim=.5, deep=1.4, bars=(3, 2), colour='#cbc7be', sill=False) for t in between(1, s.long - 1, n)]
            holes += [Hole(t, 9, 1.9, 1.9, rim=.15, deep=1.2, fill=DARK, bars=None, colour='#9a968d') for t in between(1, s.long - 1, round(s.long / 3.1))]
            s.wall(m.low, high, CLAD, holes)
        else:
            s.panel(0, s.long, m.low, high, CLAD)
            if s.long > 9:
                for v in (1.6, 5.4, 9.2):
                    s.flat_windows(round(s.long / 3.6), v, 1.5, 1.5, .8, s.long - .8, .1)
        for v in (3.9, 7.9, 11.6):   # joints between the stones
            s.panel(0, s.long, v - .04, v + .04, '#9a968d', .02, UNLIT + FINE) if s.long <= 20 else None
    m.moulding(main, [(high, .1), (high + .4, .1), (high + .4, -.3), (high, -.3)], CLAD, False)
    m.cap(main, high, '#a39c90', UNLIT)
    front = next(s for s in m.sides(main) if s.n[1] > .9)
    m.solid(main, 13)
    # steps up to the doors
    for k in range(3):
        s0, s1 = 4 - k * .5, front.long - 4 + k * .5
        front.block(s0, s1, m.low, .3 - .28 * k, 1.6 + .7 * k, '#cbc7be', 0, False)
    # the auditorium
    hall = loop(m, (3201.8, -1729.8), (3224.7, -1727.9), (3226.8, -1752.9), (3203.9, -1754.8))
    block(m, hall, 0, 15.6, '#a8a49b', (), top='#8f8b83', edge=0)
    sides = m.sides(hall)
    for s in sides:
        s.flat_windows(3, 1.2, 1.6, 1.6, 2, s.long - 2, .1)
        for v in (4.4, 8.6, 12.8):
            s.panel(0, s.long, v - .05, v + .05, '#8f8b83', .02, UNLIT + FINE)
        s.block(0, s.long, 18.6, 19.8, .5, '#a8a49b', -.5)
        s.panel(0, s.long, 18.6, 19.8, '#a8a49b', -.5)
        for t in between(0, s.long, 5):   # posts that carry the grid
            s.block(t - .25, t + .25, 15.6, 18.6, .5, '#a8a49b', -.5, False)
            s.panel(t - .25, t + .25, 15.6, 18.6, '#a8a49b', -.5)
    a, b, c, d = hall
    mix = lambda p, q, t: (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)
    for k in range(1, 6):
        for p, q in ((mix(a, b, k / 6), mix(d, c, k / 6)), (mix(a, d, k / 6), mix(b, c, k / 6))):
            beam = Side(m, p, q)
            for e in (-.2, .2):
                beam.panel(0, beam.long, 18.8, 19.7, '#a8a49b', e)
            beam.quad((0, 19.7, -.2), (beam.long, 19.7, -.2), (beam.long, 19.7, .2), (0, 19.7, .2), '#a8a49b')
    m.solid(hall, 16)
    bar = loop(m, (3230.2, -1760), (3243.6, -1759), (3244, -1765.1), (3261.8, -1763.7), (3271.1, -1760.3), (3274.1, -1772.2), (3266.6, -1775.5), (3231.6, -1778.2))
    block(m, bar, 0, 11, PANEL, [1.2, 4.6, 8], 1.8, 3.2, frame='#c9c5bb')
    m.solid(bar, 11)
    link = loop(m, (3251.4, -1702.2), (3262.4, -1699.6), (3263.6, -1704.2), (3252.3, -1706.8))
    block(m, link, 0, 4.6, PANEL, [1.4], 1.6, 3, top='#a39c90')
    m.solid(link, 4)
    m.gates = [(0, 3), (8, 3)]
    return m


def feup_library():
    """The library: a tall grey tower with hardly any windows, between two higher slabs. Beside it the computer centre and
    the big lecture hall, both low and plain."""
    m = Model('feup library', (3479.9, -1635.3), (3493.6, -1630.3), CLAD, '#6d7478')
    m.low, high = -5, 29.7
    tower = loop(m, (3466.1, -1640.2), (3493.6, -1630.3), (3503.5, -1657.9), (3476, -1667.8))
    for k, s in enumerate(m.sides(tower)):
        ends = abs(s.n[1]) > .7
        s.wall(m.low, high, CLAD)
        for v in range(4, 29, 4):
            s.panel(0, s.long, v - .05, v + .05, '#98948b', .02, UNLIT + FINE)
        if ends:
            m1, half = s.long / 2, 2.1
            s.glazing(m1 - half, m1 + half, .3, high - .6, 3, 14, d=.06)
            for v in range(5, 29, 4):
                s.flat_windows(2, v, .9, .9, 1.5, 8, .08); s.flat_windows(2, v, .9, .9, s.long - 8, s.long - 1.5, .08)
        else:
            for j, v in enumerate(range(5, 29, 4)):
                s.flat_windows(3 + j % 2, v, .8, .8, 3, s.long - 3, .08)
    m.cap(tower, high, '#a39c90', UNLIT)
    for slab in (((3466.1, -1640.2), (3472.5, -1637.9), (3482.4, -1665.5), (3476, -1667.8)), ((3487.2, -1632.6), (3493.6, -1630.3), (3503.5, -1657.9), (3497.1, -1660.2))):
        block(m, loop(m, *slab), high, 34, CLAD, (), top='#a39c90')
    glass = loop(m, (3479.6, -1646.7), (3487.2, -1644), (3489.9, -1651.5), (3482.4, -1654.2))
    for s in m.sides(glass):
        s.glazing(0, s.long, high, high + 1.6, 4, 1, d=0)
    m.cap(glass, high + 1.6, PANE, GLASS + 4)
    foot = loop(m, (3464.6, -1644.7), (3467.6, -1643.6), (3476.4, -1667.6), (3473.4, -1668.7))
    block(m, foot, 0, 4.2, CLAD, [1.2], 1.4, 3.6, top='#a39c90')
    computers = loop(m, (3460.4, -1676.1), (3470.1, -1703), (3455.2, -1704.2), (3454.5, -1697.8), (3445.3, -1701), (3443.3, -1676.9), (3453.5, -1678.7))
    block(m, computers, 0, 8.4, PANEL, [1.6, 5.2], 1.4, 3.4, frame='#c9c5bb')
    lectures = loop(m, (3386.9, -1699.5), (3389.7, -1675.4), (3405.1, -1669.9), (3421.9, -1675.3), (3415.9, -1688), (3402.8, -1697.7))
    block(m, lectures, 0, 6.6, CLAD, (), top='#a39c90')
    for s in m.sides(lectures):
        if s.long > 12:
            s.flat_windows(round(s.long / 5), 4.2, 2.8, 1, 1, s.long - 1, .1)
    for outline, v in ((tower, 30), (foot, 4), (computers, 8), (lectures, 7)):
        m.solid(outline, v)
    m.gates = [(0, 2), (-8, 2)]
    return m


LANDMARKS = [quartel, trindade_station, biblioteca, miradouro, feup_classrooms, feup_departments, feup_laboratories, feup_entrance, feup_library]
OLD = {'quartel', 'biblioteca'}
