"""Landmarks further out, the second round: the church on Praça do Marquês, the old church of Cedofeita, the Palace of
Justice, the hospital of São João, the Burgo tower, the planetarium, the Harmonia mill and the Military Museum.
See landmarks.py.

On the Palace of Justice a field of plain blocks stands in place of the large carving, and a plain figure in front of it.
"""
import math
from model_kit import (DARK, DOOR, FINE, GLASS, IRON, PANE, SLATE, TILE_ROOF, UNLIT, WHITE, WINE, Hole, Lifted, Model, Side, between, crown, grown, rectangle, regular, row)
from landmarks_north import block, loop
from landmarks_town import carving, facing, hip, side_at

GRANITE, WARM, LIME, PALESTONE = '#b9ad97', '#c6b797', '#f1ece0', '#cfc6b4'
JUSTICE, CONCRETE, ROSE, MINT, BRICK = '#dbd2be', '#bcb8ad', '#b7a69c', '#a3c4b8', '#9a5a41'
MILL, ORANGE, SLAB, TINTED = '#c4574c', '#cf6f3f', '#eceae3', '#3d5563'


def conceicao():
    """The church on Praça do Marquês: pale stone, a steep gable between two eight-sided towers, of which the left one is
    very tall and ends in a crown and a green spire. Three doors with lattices above them stand on top of a wide stair."""
    m = Model('marques church', (2572.75, 144.75), (2577.4, 135.7), PALESTONE, '#8f8776')
    m.low, floor, eaves, apex = -3, 2.7, 13.2, 22
    nave = rectangle(-11.3, 11.4, -48, 0)
    front, right, back, left = m.sides(nave)
    for s in (right, left):
        n = 7
        s.wall(m.low, eaves, PALESTONE, row(s, n, 7, 1.5, 4.2, 1.5, s.long - 1.5, top='arch', rim=.3, bars=(1, 3)) + row(s, n, 1.4, 1.2, 2.2, 1.5, s.long - 1.5, top='arch', rim=.25, bars=(1, 2)))
        for k in range(n + 1):
            t = 1.5 + (s.long - 3) * k / n
            s.block(t - .45, t + .45, m.low, eaves - 1, .8)
        s.block(0, s.long, 5, 5.4, .25)
        s.block(0, s.long, eaves - .4, eaves, .4)
    back.panel(0, back.long, m.low, eaves, PALESTONE)
    m.gable(-11.3, 11.4, -48, -1, eaves, 7.2, TILE_ROOF, PALESTONE, over=.4)
    apse = [(p[0], p[1]) for p in regular(-1.4, -48, 7.6, 10)]
    m.prism(apse, m.low, 10.5, PALESTONE)
    m.moulding(apse, [(10.1, 0), (10.1, .35), (10.5, .35), (10.5, 0)], None, False)
    m.roof(apse, 10.5, [(-1.4, -48)], 3.4, TILE_ROOF, .3)
    # the front between the towers
    a, b = -6.9, 7
    f = Lifted(front, 1)
    s0, s1 = a + 11.3, b + 11.3
    c = (s0 + s1) / 2
    doors = [c - 3.9, c, c + 3.9]
    low = [Hole(t, floor, 2.3, 4.5, 'arch', rim=.35, deep=.8, fill=DOOR, bars=None, sill=False) for t in doors]
    f.wall(m.low, 8, PALESTONE, low, s0, s1)
    small = [Hole(t + k, 11.2, .55, 1.6, 'arch', rim=.12, deep=.3, bars=None, smooth=4, code=211) for t in doors for k in (-.85, 0, .85)]
    f.wall(8, 14, PALESTONE, small, s0, s1)
    for t in doors:   # a pointed field of small openings over each door
        f.pediment(t - 1.5, t + 1.5, 7.5, 2.3, .2, None, '#a59c8a', .05, .25)
        for v, wide in ((7.8, 3), (8.35, 2), (8.9, 1)):
            for u in between(t - wide * .36, t + wide * .36, int(wide)):
                f.quad((u, v, .1), (u + .17, v + .2, .1), (u, v + .4, .1), (u - .17, v + .2, .1), DARK, m.light + FINE)
    f.pilasters([s0 + .5, (doors[0] + doors[1]) / 2, (doors[1] + doors[2]) / 2, s1 - .5], floor, 13.4, .65, .35, foot=.6, head=.8)
    f.block(s0, s1, 13.5, 14, .3)
    f.pediment(s0 - .3, s1 + .3, 14, apex - 14, .45, None, None, 0, .55)
    f.wall(14, 14.05, PALESTONE, (), s0, s1)
    for r, d, colour in ((1.75, .12, '#beb4a0'), (1.1, .2, '#a59c8a')):   # a round field in the gable
        u, v = c, 16.9
        for k in range(12):
            p, q = (2 * math.pi * (k + j) / 12 for j in (0, 1))
            f.tri((u, v, d), (u + r * math.sin(q), v + r * math.cos(q), d), (u + r * math.sin(p), v + r * math.cos(p), d), colour)
    m.cross(*f.at(c, 0, -.1)[::2], apex + .4, 2.6)
    m.quad((a, 14, 1), (a, 14, -1), (.05, apex, -1), (.05, apex, 1), PALESTONE); m.quad((b, 14, 1), (b, 14, -1), (.05, apex, -1), (.05, apex, 1), PALESTONE)
    # the tall tower and the small one
    for u, r, body, bell, tall in ((-10.3, 3.8, 27.4, 6.2, True), (10.3, 3.5, 18.6, 3.2, False)):
        e = regular(u, -.6, r, 8)
        for k, s in enumerate(m.sides(e)):
            holes = [Hole(s.long / 2, v, .75, 1.5, 'arch', rim=.18, deep=.25, bars=None, smooth=4) for v in ((4.2, 10.5, 18) if tall else (4.2, 10.5)) if k % 2 == 0]
            s.wall(m.low, body, PALESTONE, holes)
            s.block(-.12, .12, m.low, body, .12, '#beb4a0', 0, False)
        m.moulding(e, [(body - .5, 0), (body, .5), (body + .35, .5), (body + .35, 0)])
        for s in m.sides(e):
            s.wall(body + .35, body + bell, PALESTONE, [Hole(s.long / 2, body + .9, 1.5 if tall else 1.1, bell - 1.6, 'arch', rim=.2, deep=.5, fill=DARK, bars=None, smooth=6)])
        v = body + bell
        m.moulding(e, [(v - .4, 0), (v, .55), (v + .3, .55), (v + .3, 0)])
        if tall:
            for p, q in regular(u, -.6, r, 8):   # a crown of small points
                m.lathe(p, q, [(v + .3, .3), (v + 1.3, .28), (v + 2.3, .02)], 4)
            m.lathe(u, -.6, [(v + .3, 2.5), (v + 2.6, 2.3), (v + 2.7, 2.6), (v + 3, 2.6)], 8)
            m.lathe(u, -.6, [(v + 3, 2.1), (v + 5, 1.35), (v + 9.4, .05)], 8, '#6f8f6c', code=UNLIT)
            m.cross(u, -.6, v + 9.2, 1.9, IRON, .07)
            side = min(m.sides(e), key=lambda s: -(s.a[1] + s.b[1]))
            m.clock(side, side.long / 2, 22.6, .85)
        else:
            m.lathe(u, -.6, [(v + .3, 3.2), (v + 5.4, .05)], 8, PALESTONE, code=UNLIT)
        m.solid(e, body)
    # the stair
    m.stairs(-7.4, 7.4, 2.4, 6.6, 0, floor, 9)
    top = rectangle(-7.4, 7.4, 1, 2.4)
    m.prism(top, m.low, floor)
    for u in (-7.9, 7.4):
        m.prism(rectangle(u, u + .5, 1, 6.8), m.low, 1.1)
        m.quad((u, 1.1, 5), (u + .5, 1.1, 5), (u + .5, floor + 1, 1), (u, floor + 1, 1), PALESTONE)
        for e in (u, u + .5):
            m.tri((e, 1.1, 5), (e, 1.1, 1), (e, floor + 1, 1), PALESTONE)
    m.solid(nave, eaves + 3); m.solid(rectangle(-7, 7.1, 0, 1), 14); m.solid(rectangle(-7.9, 7.9, 1, 6.8), 1.6)
    m.solid(apse, 10)
    m.gates = [(0, 8), (0, 4)]
    return m


# ---------------------------------------------------------------------------------------------------------------------

def recessed(side, s, v, r, high, rings, step, deep, colours, door):
    """A round arch that steps back several times, down to a door. r: the outer radius. high: up to where the arch begins."""
    n = 10
    path = lambda r: [(s + r, v)] + [(s + r * math.cos(math.pi * k / n), v + high + r * math.sin(math.pi * k / n)) for k in range(n + 1)] + [(s - r, v)]
    for k in range(rings):
        outer, inner, d = path(r - k * step), path(r - (k + 1) * step), -k * deep
        for a, b, p, q in zip(outer, outer[1:], inner, inner[1:]):
            side.quad((*p, d), (*a, d), (*b, d), (*q, d), colours[k % len(colours)])
            side.quad((*p, d), (*q, d), (*q, d - deep), (*p, d - deep), colours[(k + 1) % len(colours)])
        if k:   # a column in each corner
            for t in (-1, 1):
                u, _, w = side.at(s + t * (r - k * step - .02), 0, d + .02)
                side.model.lathe(u, w, [(v, .15), (v + .25, .11), (v + high - .3, .11), (v + high, .19)], 5, colours[0])
    last = path(r - rings * step)
    d = -rings * deep
    for a, b in zip(last[1:], last[2:-1]):
        side.tri((s, v + high, d), (*a, d), (*b, d), colours[1])
    side.panel(s - r + rings * step, s + r - rings * step, v, v + high, door, d)


def cedofeita():
    """The oldest church of the city: small and heavy, of plain granite blocks, with a deep round doorway, a narrow window
    above it, and a wall with two bells that stands on one corner."""
    m = Model('cedofeita church', (1212.8, 764.8), (1214.7, 770.2), WARM, '#6d6455')
    m.low, eaves, rise = -2, 8.1, 3
    nave, choir = rectangle(-5.7, 5.7, -18.4, 0), rectangle(-4.2, 4.4, -25.4, -18.4)
    front, right, back, left = m.sides(nave)
    # the wall of the front, around the doorway that stands a little forward
    porch = 2.55, 8.85
    front.wall(m.low, eaves, WARM)
    f = Lifted(front, .75)
    c, r, spring = 5.7, 2.35, 2.6
    n = 10
    for a, b in ((porch[0], c - r), (c + r, porch[1])):
        f.panel(a, b, m.low, 6.1, WARM)
    f.panel(c - r, c + r, m.low, 0, WARM)
    for k in range(n):   # above the arch
        p, q = ((c + r * math.cos(math.pi * (k + j) / n), spring + r * math.sin(math.pi * (k + j) / n)) for j in (0, 1))
        f.quad((*p, 0), (p[0], 6.1, 0), (q[0], 6.1, 0), (*q, 0), WARM)
    recessed(f, c, 0, r, spring, 4, .34, .17, ('#d3c6a8', '#ab9d80'), DOOR)
    for t in porch:
        front.quad((t, m.low, 0), (t, m.low, .75), (t, 6.1, .75), (t, 6.1, 0), WARM)
    front.quad((porch[0] - .1, 6.1, .85), (porch[1] + .1, 6.1, .85), (porch[1] + .1, 6.5, 0), (porch[0] - .1, 6.5, 0), '#a8997d', UNLIT)
    front.pediment(-.15, front.long + .15, eaves, rise, .25, WARM, None, 0, .3)
    for wide, d, colour, code in ((.75, .3, '#d3c6a8', None), (.36, .33, PANE, 207)):   # a narrow window that reaches into the gable
        arch = [(c + wide, 6.9)] + [(c + wide * math.cos(math.pi * k / 6), 8.5 + wide * math.sin(math.pi * k / 6)) for k in range(7)] + [(c - wide, 6.9)]
        front.model.face([front.at(*q, d) for q in arch], colour, code)
        if code is None:
            for q, r_ in zip(arch, arch[1:] + arch[:1]):
                front.quad((*q, d), (*q, 0), (*r_, 0), (*r_, d), colour)
    m.cross(0, -.1, eaves + rise + .25, 1.3)
    for s in (right, left):
        s.wall(m.low, eaves, WARM, row(s, 4, 4.6, .5, 1.9, 1.2, s.long - 1, top='arch', rim=.2, deep=.4, bars=None, smooth=4) +
               ([Hole(s.long * .62, .1, 1.3, 2.9, 'arch', rim=.35, colour='#d3c6a8', deep=.5, fill=DOOR, bars=None, sill=False)] if s is left else []))
        for t in ((1.2, 5.4, 9.6, 13.8, 17.6) if s is right else (4.6, 8.8, 13)):
            s.block(t - .55, t + .55, m.low, 6.6, .85)
        for t in between(0, s.long, 17):   # little supports under the roof
            s.block(t - .14, t + .14, eaves - .55, eaves - .2, .28)
        s.block(0, s.long, eaves - .2, eaves, .35)
    back.panel(0, back.long, m.low, eaves, WARM)
    m.gable(-5.7, 5.7, -18.4, -.3, eaves, rise, TILE_ROOF, WARM, over=.35)
    for k, s in enumerate(m.sides(choir)):
        if k != 0:
            s.wall(m.low, 6.3, WARM, row(s, 1 if k == 2 else 2, 3, .5, 1.8, top='arch', rim=.2, deep=.4, bars=None, smooth=4))
            s.block(0, s.long, 6, 6.3, .3)
            for t in (.5, s.long - .5):
                s.block(t - .5, t + .5, m.low, 5.4, .6)
    m.gable(-4.2, 4.4, -25.4, -18.4, 6.3, 2.4, TILE_ROOF, WARM, over=.3)
    # the bells
    top = 14.6
    tower = rectangle(-6.5, -3.9, -4.4, .15)
    for k, s in enumerate(m.sides(tower)):
        broad = k in (1, 3)
        s.wall(m.low, 10.4, WARM, [Hole(s.long / 2, 7.6, .35, 1, rim=.1, deep=.3, fill=DARK, bars=None)] if broad else [])
        s.wall(10.4, top, WARM, [Hole(s.long / 2 + e, 11.2, .95, 2.4, 'arch', rim=.2, colour='#d3c6a8', deep=.55, fill=DARK, bars=None, smooth=6) for e in (-.85, .85)] if broad else [])
        s.block(-.05, s.long + .05, 10.2, 10.45, .15)
    m.gable(-6.5, -3.9, -4.4, .15, top, 1.2, '#a8997d', WARM, 'u', .15)
    for u in (-6.55, -3.85):   # two bells
        for e in (-.85, .85):
            m.lathe(u, -2.12 + e, [(11.6, .36), (11.9, .3), (12.5, .2), (12.7, .05)], 6, '#6b6240')
    m.solid(nave, eaves); m.solid(choir, 6); m.solid(tower, top)
    m.solid(rectangle(-3.15, 3.15, 0, .75), 6)
    m.gates = [(0, 2)]
    return m


# ---------------------------------------------------------------------------------------------------------------------

def justice():
    """The Palace of Justice: a row of very tall pillars above a stair, a heavy tower without windows, a round hall behind
    more pillars at the southern end, and a plain white wing at the northern one."""
    m = Model('palace of justice', (1562, 1936.1), (1558.8, 1917.3), JUSTICE, '#6f6a5e')
    m.low, floor, under, top = -7, 1.5, 15.2, 17.4
    main = loop(m, (1505.5, 1894.9), (1545.5, 1887.8), (1545.9, 1890.5), (1553.3, 1889.4), (1558.8, 1917.3), (1554.1, 1918.1), (1560.5, 1955.7), (1565.2, 1954.9), (1567.4, 1968), (1537.2, 1976.8), (1520.2, 1980.5), (1517.5, 1964.2),
                (1522.1, 1963.5), (1520.9, 1956.2), (1538.3, 1952.6), (1534.2, 1929.5), (1516.9, 1932.9), (1515.7, 1925.6), (1510.8, 1926.5))
    sides = m.sides(main)
    inner, wing = side_at(m, sides, 1557.3, 1936.9), side_at(m, sides, 1556, 1903.3)
    for s in sides:
        if s is inner:   # behind the pillars: tall doors, and two rows of windows
            doors = [s.long / 2 + k * 3.8 for k in (-1, 0, 1)]
            others = [t for t in between(1, s.long - 1, 9) if min(abs(t - d) for d in doors) > 2.4]
            s.wall(m.low, top - .2, '#c8bea8', [Hole(t, floor + .05, 2.1, 4.6, rim=.3, deep=.4, fill=DARK, bars=(1, 2), sill=False) for t in doors] + [Hole(t, 3, 1.5, 2.6, rim=.2, deep=.25) for t in others] +
                   [Hole(t, 9.2, 1.4, 2.2, rim=.2, deep=.25) for t in between(1, s.long - 1, 10)])
            continue
        s.panel(0, s.long, m.low, top - 1.4, '#ebe5d6')
        if s.long > 6:
            s.block(0, s.long, m.low, 1.2, .15, JUSTICE, 0, False)
            for v in (2.2, 5.6, 9, 12.4):
                s.flat_windows(round(s.long / 3.6), v, 1.4, 1.9, .8, s.long - .8, .16, JUSTICE)
    m.moulding(main, [(top - 1.8, 0), (top - 1.8, .2), (top - 1.4, .2), (top - 1.4, -.3)], JUSTICE, False)
    m.cap(main, top - 1.5, '#b5ab97', UNLIT)
    # the pillars stand on the line of the street front, 4.8 m before that wall
    p, q = m.local(1565.2, 1954.9), m.local(1558.8, 1917.3)
    hall = Side(m, p, q)
    deep, n = 4.78, 10
    roof = [hall.at(0, 0, 0)[::2], hall.at(hall.long, 0, 0)[::2], hall.at(hall.long, 0, -deep)[::2], hall.at(0, 0, -deep)[::2]]
    m.prism(roof, under, top, JUSTICE, '#b5ab97')
    m.cap(roof, under, '#cfc5af')
    m.moulding(roof, [(top - .8, 0), (top - .7, .45), (top, .45), (top, 0)], None, False)
    for t in [1 + (hall.long - 2) * k / (n - 1) for k in range(n)]:
        hall.block(t - .5, t + .5, floor, under, 1.1, None, -1.15, False)
        hall.panel(t - .5, t + .5, floor, under, JUSTICE, -1.15)
    m.prism(roof, m.low, floor, JUSTICE, '#c8bea8')
    n = 6
    for k in range(n):   # the stair before them
        a, b, v, w = 2.4 * (1 - k / n), 2.4 * (1 - (k + 1) / n), floor * k / n, floor * (k + 1) / n
        hall.panel(6, hall.long - 1, v if k else m.low, w, JUSTICE, a)
        hall.quad((6, w, a), (hall.long - 1, w, a), (hall.long - 1, w, b), (6, w, b), '#cbc2ae')
        for t in (6, hall.long - 1):
            hall.quad((t, m.low, a), (t, m.low, b), (t, w, b), (t, w, a), JUSTICE)
    # the tower
    high = 23.6
    tower = loop(m, (1569, 1954.2), (1571.3, 1967.1), (1557.5, 1969.6), (1555.2, 1956.7))
    for s in m.sides(tower):
        s.panel(0, s.long, m.low, high, JUSTICE)
        look = facing(m, s)
        if look[0] > .8:
            s.block(0, s.long, m.low, 1.4, .3, '#c8bea8', 0, False)
            carving(s, 3.4, s.long - 3.4, 3, 18.6, .02, '#c3b89f')
            u, _, w = s.at(s.long / 2, 0, 1.7)
            m.box(u - 1.1, u + 1.1, m.low, 2.2, w - 1.1, w + 1.1, '#b5ab97')
            m.statue(u, w, 2.2, 6.4, '#4b4f4a')
        else:
            for v in (3, 6.6, 10.2, 13.8, 19.4) if look[1] > .8 else (18.6,):
                s.flat_windows(2, v, 1.2, 1.7, s.long - 5.6, s.long - .8, .15) if look[1] > .8 else s.flat_windows(3, v, 1.2, 1.4, 1, s.long - 1, .15)
    m.moulding(tower, [(19.7, 0), (19.7, .35), (20.1, .35), (20.1, 0)], None, False)
    m.moulding(tower, [(high - .5, 0), (high - .4, .5), (high, .5), (high, 0)], None, False)
    m.cap(tower, high, '#b5ab97', UNLIT)
    # the round hall
    u, w = m.local(1550.9, 1973.3)
    big, small, k = regular(u, w, 14.4, 28), regular(u, w, 11.2, 14), 28
    out = lambda s: (lambda x, z: z > 1967 or x < 1540 and z > 1978)(*m.world(*((a + b) / 2 for a, b in zip(s.a, s.b))))
    m.prism(big, m.low, floor, JUSTICE, '#c8bea8')
    m.prism(big, under, top, JUSTICE, '#b5ab97', None)
    m.cap(big, under, '#cfc5af')
    m.moulding(big, [(top - .8, 0), (top - .7, .45), (top, .45), (top, 0)], None, False)
    m.moulding(big, [(floor - .3, 0), (floor - .3, .25), (floor, .25), (floor, 0)], None, False)
    for s in m.sides(small):
        s.panel(0, s.long, floor, under, '#c8bea8')
        if out(s):
            s.glazing(s.long / 2 - .85, s.long / 2 + .85, 5.6, 13.4, 2, 6, .05, .07)
            s.glazing(s.long / 2 - .7, s.long / 2 + .7, 2.4, 4.2, 1, 1, .05, .07)
    for i, s in enumerate(m.sides(big)):
        if i % 2 == 0 and out(s):
            s.block(s.long / 2 - .5, s.long / 2 + .5, floor, under, 1.05, None, -1.2, False)
            s.panel(s.long / 2 - .5, s.long / 2 + .5, floor, under, JUSTICE, -1.2)
    m.solid(main, 16); m.solid(roof, 16); m.solid(tower, high); m.solid(big, 16)
    m.solid([hall.at(t, 0, d)[::2] for t, d in ((6, 2.4), (hall.long - 1, 2.4), (hall.long - 1, 0), (6, 0))], 1.6)
    a = tower and side_at(m, m.sides(tower), 1570.1, 1960.6)
    m.solid([a.at(a.long / 2 + i, 0, d)[::2] for i, d in ((-1.1, 2.8), (1.1, 2.8), (1.1, 0), (-1.1, 0))], 8)
    m.gates = [(12, 4), (0, 4)]
    return m


# ---------------------------------------------------------------------------------------------------------------------

def hospital():
    """The hospital: two very long wings of ten storeys side by side, with smaller ones between and before them, a green
    glass wing for the children, and a low hall with the main entrance at the northern side."""
    m = Model('hospital sao joao', (2957.6, -2105.5), (2947.4, -2109.2), ROSE, '#e2dad0')
    m.base, m.low = 69., -8
    dark, trim = '#8f817a', '#cbbdb2'
    floors = lambda n, first=1.6: [first + 3.35 * k for k in range(n)]
    def wing(points, n, colour=ROSE, every=4.3, skip=(), size=1.75, top=dark, low=0, frame=trim, edge=.9):
        p = loop(m, *points)
        block(m, p, low, 3.35 * n + 1.4, colour, [v for v in floors(n) if v > low], size, every, skip, top, .16, edge, frame)
        m.solid(p, 3.35 * n + 1)
        return p
    # the two long wings
    north = wing(((2890.9, -2106.7), (3008.9, -2064.3), (3004.1, -2050.8), (2886.1, -2093.1)), 10)
    south = wing(((2816.5, -2052.7), (3018, -1979.1), (3022.7, -1992.7), (2821, -2065.3)), 10)
    wing(((3018, -1979.1), (3007.2, -1952), (3022.1, -1946.7), (3036.5, -1987.8), (3022.7, -1992.7)), 8)
    # between them
    wing(((2934.5, -2070.6), (2949.5, -2065.2), (2937, -2027.6), (2922, -2033)), 11, every=4.6)
    wing(((2990.4, -2051.9), (2999.6, -2048.6), (2984.2, -2008.4), (2975, -2011.6)), 10, every=4.6)
    # and on the southern side
    for x, z in ((2888, -2018), (2921, -2004), (2955, -1993), (2987, -1983)):
        dx, dz = .939, .343
        a, b = 6.6, 11.6
        wing([(x + dx * i * a - dz * j * b, z + dz * i * a + dx * j * b) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))], 8, every=4.4)
    # rooms on the roofs
    for p, lift in ((((2925, -2091.4), (2949, -2082.8), (2946.6, -2076.2), (2922.6, -2084.8)), 34.9), (((2880, -2040.6), (2905, -2031.5), (2902.6, -2024.9), (2877.6, -2034)), 34.9), (((2965, -2009.6), (2985, -2002.3), (2982.6, -1995.7), (2962.6, -2003)), 34.9)):
        q = loop(m, *p)
        block(m, q, lift, lift + 3.6, '#a3958d', (), top=dark)
    # the wing for the children, of green glass
    for p, skip in ((((2851.5, -2150.1), (2871, -2143.1), (2861.7, -2117.1), (2891, -2106.7), (2886.1, -2093.1), (2851.8, -2105.3), (2835.7, -2060), (2821, -2065.3)), ()),):
        q = loop(m, *p)
        block(m, q, 0, 21.6, MINT, floors(6), 1.4, 3.1, skip, '#8ea79d', .1, .5, '#6f938a')
        for s in m.sides(q):
            for v in [3.35 * k + .1 for k in range(1, 7)]:
                s.panel(0, s.long, v, v + .22, '#83ab9e', .05)
        m.solid(q, 21)
    # the front of the medical school: a grey block with three tall windows between pale strips
    face = loop(m, (2947.4, -2111.8), (2969, -2104.1), (2961.8, -2084), (2940.3, -2091.7))
    for s in m.sides(face):
        s.panel(0, s.long, m.low, 15.2, '#9fa7ab')
        if facing(m, s)[1] < -.8:
            s.block(3, s.long - 3, 3.8, 4.4, 2.2, trim)
            for k, t in enumerate(between(3.6, s.long - 3.6, 3)):
                s.glazing(t - 1.8, t + 1.8, 5.4, 12.2, 2, 4, .06, .1)
                s.glazing(t - 1.8, t + 1.8, .3, 3.4, 2, 1, .06, .1, code=214)
            s.pilasters([3.6 + (s.long - 7.2) * k / 3 for k in range(4)], .2, 12.8, .8, .35, trim, foot=0, head=0)
            s.block(2.6, s.long - 2.6, 12.6, 13, .5, trim)
        else:
            s.flat_windows(3, 5.6, 1.7, 2, 1, s.long - 1, .16, trim); s.flat_windows(3, 9.6, 1.7, 2, 1, s.long - 1, .16, trim)
    m.moulding(face, [(14.8, 0), (14.8, .3), (15.7, .3), (15.7, -.2), (15.2, -.2)], '#c9ccc9', False)
    m.cap(face, 15.2, '#8d9496', UNLIT)
    m.solid(face, 15)
    # the low halls: emergencies on one side, the entrance on the other
    for p, n in ((((2914.8, -2117.9), (2919.8, -2131.8), (2945.3, -2122.6), (2947.4, -2111.8), (2941.2, -2102.7), (2936.7, -2090.3), (2909, -2100.3)), 0), (((2969, -2104.1), (2970.5, -2111), (2999, -2100.6), (2989, -2071.6), (2962.5, -2081.2)), 1)):
        q = loop(m, *p)
        for s in m.sides(q):
            s.panel(0, s.long, m.low, 5, '#d8cfbd')
            if facing(m, s)[1] < -.6 and s.long > 12:
                s.glazing(3.5, s.long - 2, .2, 3.8, round(s.long / 2.4), 2, .06, .09, '#4c5458', 214)
                s.block(2, s.long - .5, 4, 4.4, 2.6, '#8a9094' if n else WINE)
        m.moulding(q, [(4.8, 0), (4.8, .2), (5.6, .2), (5.6, -.2), (5, -.2)], '#d8cfbd', False)
        m.cap(q, 5, '#9d968a', UNLIT)
        m.solid(q, 5)
    # a flat roof on posts before that front, where cars stop: a road leads through below it
    q = loop(m, (2947.7, -2111.7), (2950.5, -2118.2), (2955.8, -2123), (2958.3, -2121), (2961.7, -2119.3), (2964.9, -2118.5), (2968.8, -2118.3), (2970.1, -2111.4), (2967.7, -2104.6))
    m.prism(q, 4.4, 5, '#8a9094', '#b5b2a8')
    m.cap(q, 4.4, '#d8cfbd', UNLIT)
    m.over.append(q)
    for x, z in ((2956.2, -2122.3), (2961.8, -2118.9), (2968.2, -2117.9), (2949.3, -2113.6)):
        u, w = m.local(x, z)
        post = rectangle(u - .22, u + .22, w - .22, w + .22)
        m.prism(post, m.low, 4.4, '#8a9094')
        m.solid(post, 4.4)
    m.gates = [(0, 6)]
    return m


# ---------------------------------------------------------------------------------------------------------------------

def burgo():
    """The Burgo tower: nineteen storeys, white slabs piled up on two sides and glass behind white strips on the others,
    beside a long low block that is made the same way."""
    m = Model('burgo', (-736.9, 291.2), (-733.8, 277.5), SLAB, '#cfd3d2')
    m.low, step = -5, 3.5
    def body(points, n):
        p, high = loop(m, *points), n * step + .8
        for s in m.sides(p):
            piled = abs(facing(m, s)[1]) > .8
            s.panel(0, s.long, m.low, .5, '#b7b6b0')
            s.panel(0, s.long, .5, high, '#7f8a8f' if piled else TINTED)
            if piled:   # the slabs of each storey are a little shorter on one side, turn by turn
                for k in range(n * 3):
                    v, a = .8 + k * step / 3, .35 if k % 2 else 0
                    s.block(a, s.long - .35 + a, v, v + step / 3 - .2, .3 if k % 3 else .42, SLAB, 0, False)
                continue
            cells = round(s.long / 2.7)
            for k in range(n):
                v = .8 + k * step
                s.block(0, s.long, v - .35, v + .35, .42, SLAB, 0, True)
                for t in between(0, s.long, cells):
                    s.panel(t - 1.2, t + 1.2, v + .5, v + step - .45, PANE, .04, m.window())
            for t in [s.long * k / cells for k in range(cells + 1)]:
                s.block(max(0, t - .14), min(s.long, t + .14), .5, high, .34, SLAB, 0, False)
        m.moulding(p, [(high - .3, 0), (high - .3, .45), (high + .7, .45), (high + .7, -.3), (high, -.3)], None, False)
        m.cap(p, high, '#a9aaa5', UNLIT)
        m.solid(p, high)
        return p, high
    tower, high = body(((-760.8, 271.4), (-766.9, 298.9), (-739.9, 304.9), (-733.8, 277.5)), 19)
    box = grown(tower, -8)
    block(m, box, high, high + 2.6, '#c9c9c4', (), top='#a9aaa5')
    body(((-722.2, 256), (-734.9, 313.8), (-710.9, 318.9), (-698.2, 261.3)), 4)
    m.gates = [m.local(-737, 306), m.local(-733, 290)]
    return m


# ---------------------------------------------------------------------------------------------------------------------

def planetarium():
    """The planetarium: one long low box of red brick without windows. A thin flat roof floats above it over a strip of
    glass, a round field swells out of the wall like a rising moon, and a globe stands before it."""
    m = Model('planetarium', (-217, 1315.6), (-219.8, 1337.3), BRICK, '#3f4a50')
    m.low, top = -5, 7.4
    whole = loop(m, (-219.8, 1337.3), (-214.2, 1294), (-147, 1302.6), (-152.6, 1345.9))
    sides = m.sides(whole)
    for s in sides:
        s.panel(0, s.long, m.low, top, BRICK)
        for k in range(int(s.long * 1.6)):   # some courses of darker and lighter brick
            t, v = m.luck.random() * (s.long - 1.4), .3 * m.luck.randrange(2, int(top / .3))
            s.panel(t, t + 1.3, v, v + .16, m.luck.choice(('#86492f', '#ab6a4e')), .02, UNLIT + FINE)
    west = side_at(m, sides, -217, 1315.6)
    # the round field, near the lower corner
    c, v0, r, rings, n = west.long - 8.5, 3.3, 3, 4, 20
    spot = lambda k, j: (c + r * k / rings * math.cos(2 * math.pi * j / n), v0 + r * k / rings * math.sin(2 * math.pi * j / n), .03 + .75 * math.sqrt(max(0, 1 - (k / rings) ** 2)))
    for k in range(rings):
        for j in range(n):
            a, b, d, e = spot(k + 1, j), spot(k + 1, j + 1), spot(k, j + 1), spot(k, j)
            colour = ('#c79c86', '#bf917a', '#b58470', '#aa745d')[k]
            west.tri(a, b, d, colour)
            if k:
                west.tri(a, d, e, colour)
    inner = grown(whole, -.6)
    for s in m.sides(inner):
        s.glazing(0, s.long, top - .1, top + .95, round(s.long / 3), 1, 0, .06, code=213)
    m.moulding(whole, [(top, 0), (top, -.7)], '#8c5540', False)
    m.moulding(whole, [(top + .95, -.8), (top + .95, .7), (top + 1.3, .7), (top + 1.3, 0)], '#d9d8d0', False)
    m.cap(whole, top + 1.3, '#b9b8b0', UNLIT)
    hall = [((a + b) / 2) for a, b in zip(whole[0], whole[2])]
    m.lathe(*hall, [(top + 1.3, 9), (top + 1.8, 8.8), (top + 2.6, 6.4), (top + 3, 0)], 20, '#c9c8c0', code=UNLIT)
    # the globe
    u, _, w = west.at(west.long - 5.4, 0, 2.5)
    g, high = 1.5, 1.4
    m.lathe(u, w, [(m.low, .5), (.05, .5), (.2, .35)], 8, DARK)
    land = ('............', '..###..####.', '.####.######', '..##..#####.', '..#...##.##.', '..##..##..#.', '...#...#..#.', '............')
    for i in range(8):
        for j in range(12):
            p = [(u + g * math.cos(a) * math.sin(b), high + .2 + g * math.sin(a), w + g * math.cos(a) * math.cos(b)) for a, b in ((math.pi * (.5 - (i + y) / 8), 2 * math.pi * (j + x) / 12) for x, y in ((0, 1), (1, 1), (1, 0), (0, 0)))]
            colour = '#e3b53c' if land[i][j] == '#' else '#2f6fb3'
            if i < 7:
                m.tri(p[0], p[1], p[2], colour)
            if i:
                m.tri(p[0], p[2], p[3], colour)
            elif i == 0:
                m.tri(p[0], p[1], p[2], colour)
    m.solid(whole, 8)
    m.solid(regular(u, w, 1.1, 6), 3)
    m.gates = [(10, 2), (18, 4)]
    return m


# ---------------------------------------------------------------------------------------------------------------------

def harmonia():
    """The Harmonia mill beside the palace of Freixo: tall red gables with granite edges and rows of white windows, two
    lower halls with large round windows towards the river, and a brick chimney."""
    m = Model('harmonia mill', (5190, 2300.2), (5197.7, 2304.5), GRANITE, '#f4efe4')
    m.base, m.low = 9.3, -8
    def gabled(points, eaves, rise, colour, holes, corner=.55):
        """A long house whose first two points are its end towards the river."""
        p = [m.local(*q) for q in points]
        p = p if sum(a[0] * b[1] - a[1] * b[0] for a, b in zip(p, p[1:] + p[:1])) < 0 else [p[1], p[0], p[3], p[2]]
        sides = m.sides(p)
        for k, s in enumerate(sides):
            s.wall(m.low, eaves, colour, holes(k, s))
            for t in (0, s.long - corner):
                s.block(t, t + corner, m.low, eaves, .12, GRANITE, 0, False)
            if k % 2:
                s.block(0, s.long, eaves - .35, eaves, .3, GRANITE)
        a, b, c, d = p
        e, f = ([(x + y) / 2 for x, y in zip(*q)] for q in ((a, b), (d, c)))
        for q in ((a, b, e), (c, d, f)):
            m.tri((q[0][0], eaves, q[0][1]), (q[1][0], eaves, q[1][1]), (q[2][0], eaves + rise, q[2][1]), colour)
        for g, h, i, j in ((b, c, f, e), (d, a, e, f)):
            m.quad((g[0], eaves, g[1]), (h[0], eaves, h[1]), (i[0], eaves + rise, i[1]), (j[0], eaves + rise, j[1]), TILE_ROOF, UNLIT)
        for k in (0, 2):   # a stone edge along the gable
            sides[k].pediment(0, sides[k].long, eaves, rise, .2, GRANITE, colour, .02, .3)
        m.solid(p, eaves + rise / 2)
        return sides
    levels = (-5.4, -2.2, 1, 4.2, 7.4)
    tall = lambda k, s: [Hole(t, v, 1, 1.75, 'arch', rim=.16, colour='#efe6d6', deep=.25, bars=(1, 2), smooth=4) for t in between(1, s.long - 1, 2 if s.long < 12 else round(s.long / 4.4)) for v in levels if k % 2 == 0 or v > -6]
    for ends in (((5168.7, 2260.2), (5176, 2264.2), (5189.8, 2240.1), (5182.6, 2236.1)), ((5176, 2264.2), (5182.2, 2267.9), (5196.1, 2243.6), (5189.8, 2240.1)), ((5182.2, 2267.9), (5188.8, 2271.5), (5202.5, 2247.2), (5196.1, 2243.6))):
        for s in gabled(ends, 10.8, 3, MILL, lambda k, s: tall(k, s) if k % 2 == 0 or s is None or ends[0][0] < 5170 and k == 3 or ends[1][0] > 5188 and k == 1 else [])[::2]:
            s.flat_windows(1, 11.2, .9, 1, rim=.14, colour='#efe6d6')
    big = gabled(((5194.7, 2274.5), (5209.4, 2282.7), (5222.9, 2258.5), (5208.3, 2250.4)), 11, 5.4, MILL, tall)
    for s in big[::2]:
        s.flat_windows(3, 11.4, .95, 1.3, 4, s.long - 4, .14, '#efe6d6')
    link = loop(m, (5193.4, 2263.5), (5199, 2266.8), (5208.3, 2250.4), (5202.5, 2247.2))
    m.prism(link, m.low, 4.4, MILL, '#a3998a')
    m.solid(link, 4)
    # the halls towards the river
    def hall(k, s):
        if k == 0:
            return [Hole(s.long / 2, -3.9, 3.6, 5, 'arch', rim=.35, colour='#d9c7ae', deep=.4, bars=(3, 3))]
        return [Hole(t, -3.4, 1.5, 3.6, 'arch', rim=.25, colour='#d9c7ae', deep=.35, bars=(1, 3), smooth=6) for t in between(1, s.long - 1, 6)] if k % 2 else []
    for ends in (((5182.3, 2296), (5189.8, 2300.1), (5202, 2278.7), (5194.7, 2274.5)), ((5189.8, 2300.1), (5197.7, 2304.5), (5209.4, 2282.7), (5202, 2278.7))):
        gabled(ends, 1.6, 3.2, ORANGE, lambda k, s: hall(k, s) if k == 0 or (k == 3) == (ends[0][0] < 5185) else [])
    # the chimney on its square foot
    u, w = m.local(5184.6, 2277)
    m.box(u - 1.9, u + 1.9, m.low, .2, w - 1.9, w + 1.9, BRICK)
    m.moulding(rectangle(u - 1.9, u + 1.9, w - 1.9, w + 1.9), [(-.2, 0), (0, .35), (.5, .35), (.5, 0)], GRANITE)
    m.lathe(u, w, [(.5, 1.7), (1.6, 1.7), (1.7, 1.45), (24.6, .85), (24.7, 1.15), (25.5, 1.2), (25.6, .95), (26.4, .95)], 12, BRICK)
    m.solid(rectangle(u - 1.9, u + 1.9, w - 1.9, w + 1.9), 20)
    m.gates = [m.local(5196, 2240)]
    return m


# ---------------------------------------------------------------------------------------------------------------------

def military():
    """The Military Museum, in a large old town house: granite and white, tall windows, one long iron balcony, a stone
    railing with chimneys along the edge of the roof, and a plain hall for the cannons behind it."""
    m = Model('military museum', (3437.55, 1852.85), (3429.4, 1854.8), '#c4b9a4', '#f4f0e6')
    m.low, first, eaves = -2, 6.3, 11.4
    whole = loop(m, (3429.4, 1854.8), (3445.7, 1850.9), (3449.5, 1866.9), (3432.8, 1871.1))
    wall = '#d9cfba'
    for s in m.sides(whole):
        look = facing(m, s)
        street = look[1] < -.8 or look[0] < -.8
        n = 5 if look[1] < -.8 else 4
        places = between(.8, s.long - .8, n)
        door = places[1 if look[0] < -.8 else 2]
        s.wall(m.low, first, wall, [Hole(t, .15, 1.5, 4.6, rim=.32, deep=.5, fill='#3b2f28', bars=(1, 2), sill=False) if t == door and street else Hole(t, 1.9, 1.35, 2.9, rim=.3, colour=WHITE, bars=(1, 2)) for t in places])
        s.wall(first, eaves, wall, [Hole(t, first + .35, 1.4, 3.3, rim=.3, colour=WHITE, bars=(1, 3), sill=False) for t in places])
        s.block(0, s.long, m.low, 1.3, .16, None, 0, False)
        s.block(0, s.long, first - .35, first, .25)
        s.pilasters([.45] + [(a + b) / 2 for a, b in zip(places, places[1:])] + [s.long - .45], 1.3, eaves - .5, .6, .14, head=.3, foot=.3)
        if street:
            s.block(places[0] - 1.1, places[-1] + 1.1, first - .05, first + .15, .95)
            s.railing(places[0] - 1, places[-1] + 1, first + .15, 1, .9)
        for t in places:
            crown(m, s, t, 10.35, 2.1, deep=.3)
        s.balustrade(0, s.long, eaves + .25, .95, -.1, 3.6)
    m.cornice(whole, eaves + .25, .8, .6)
    attic = grown(whole, -2.4)
    for s in m.sides(attic):
        s.wall(eaves, eaves + 3.2, LIME, row(s, 3, eaves + 1, 1.2, 1.5, rim=.2))
    m.cornice(attic, eaves + 3.3, .4, .4)
    u, w = (sum(p[k] for p in attic) / 4 for k in (0, 1))
    m.roof(attic, eaves + 3.3, [(u, w)], 1.7, TILE_ROOF, .4)
    for s in m.sides(whole):   # chimneys
        for t in (2.6, s.long - 2.6):
            a, _, b = s.at(t, 0, -1.7)
            m.box(a - .45, a + .45, eaves, eaves + 4.6, b - .45, b + .45)
            m.box(a - .6, a + .6, eaves + 4.6, eaves + 4.9, b - .6, b + .6)
            m.lathe(a, b, [(eaves + 4.9, .3), (eaves + 5.6, .3)], 6, '#a5553c')
    hall = loop(m, (3449.2, 1904.6), (3470.4, 1888.6), (3483.2, 1905.5), (3462.3, 1921.8))
    for s in m.sides(hall):
        s.panel(0, s.long, m.low, 7.2, LIME)
        s.flat_windows(5, 4.2, 2, 1.6, 1, s.long - 1, .18)
        s.block(0, s.long, m.low, .9, .12, None, 0, False)
    m.cornice(hall, 7.3, .4, .4)
    ends = [[(a + b) / 2 for a, b in zip(hall[i], hall[(i + 1) % 4])] for i in (0, 2)]
    m.roof(hall, 7.3, [tuple(x + (y - x) * f for x, y in zip(*ends)) for f in (.3, .7)], 2.6, TILE_ROOF, .4)
    m.solid(whole, eaves); m.solid(hall, 7)
    m.gates = [(0, 2)]
    return m


LANDMARKS = [conceicao, cedofeita, justice, hospital, burgo, planetarium, harmonia, military]
OLD = {'cedofeita church', 'military museum'}
