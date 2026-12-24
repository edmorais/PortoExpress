"""The arches of the bridges over the Douro. Simple shapes: the detailed models come later."""
import math
import numpy as np

DECK = 1.0            # thickness of a road deck, as in road_sheets.py
OUTSIDE, MARKING = 255, 250   # light codes, also in road_sheets.py
CONCRETE, SHADE, IRON, STONE, RAIL = '#b5aea2', '#8a847a', '#77828c', '#b3a48a', '#77767a'


class Bridge:
    """A straight bridge. Places on it are given as metres along it from the middle of the river, metres
    to the side, and height."""

    def __init__(self, roads, name):
        net = self.net = roads.net
        self.roads, self.name = roads, name
        ways = [w for w, n in enumerate(net.names) if n == name and net.ways[w][1][5]]
        points = [net.pos[a] for w in ways for a in net.ways[w][0]]
        wet = [p for p in points if net.terrain.over_river(*p)]
        self.found = bool(wet)
        if not wet:
            return
        self.x, self.z = (sum(p[k] for p in wet) / len(wet) for k in (0, 1))
        far = max(points, key=lambda p: math.dist(p, points[0]))
        end = max(points, key=lambda p: math.dist(p, far))
        d = math.dist(far, end)
        self.dx, self.dz = (far[0] - end[0]) / d, (far[1] - end[1]) / d
        self.low, self.high = min(self.place(p)[0] for p in wet), max(self.place(p)[0] for p in wet)
        self.sides = sorted({round(self.place(p)[1]) for p in wet})   # the middle of each carriageway
        level = sorted((self.place(net.pos[a])[0], net.y[a]) for w in ways for a in net.ways[w][0])
        self.level = np.array(level).T

    def place(self, p):
        x, z = p[0] - self.x, p[1] - self.z
        return x * self.dx + z * self.dz, z * self.dx - x * self.dz

    def at(self, s, side, y):
        return (self.x + self.dx * s - self.dz * side, y, self.z + self.dz * s + self.dx * side)

    def deck(self, s):
        """Height of the road."""
        return float(np.interp(s, *self.level))

    def quad(self, a, b, c, d, colour):
        self.roads.quad(self.at(*a), self.at(*b), self.at(*c), self.at(*d), colour)

    def beam(self, s0, s1, side, low0, high0, low1, high1, w0, w1=None, colour=CONCRETE):
        """A beam along the bridge, from heights low0..high0 at s0 to low1..high1 at s1, w wide to each side."""
        w1 = w0 if w1 is None else w1
        self.quad((s0, side - w0, high0), (s1, side - w1, high1), (s1, side + w1, high1), (s0, side + w0, high0), colour)
        self.quad((s0, side - w0, low0), (s1, side - w1, low1), (s1, side + w1, low1), (s0, side + w0, low0), SHADE if colour == CONCRETE else colour)
        for k in (-1, 1):
            self.quad((s0, side + k * w0, low0), (s1, side + k * w1, low1), (s1, side + k * w1, high1), (s0, side + k * w0, high0), colour)

    def column(self, s, side, low, high, long, wide, colour=CONCRETE, spread=0.0):
        """An upright block. spread: how much wider it is at the bottom."""
        ring = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
        top = [(s + a * long, side + b * wide, high) for a, b in ring]
        foot = [(s + a * (long + spread), side + b * (wide + spread), low) for a, b in ring]
        for i in range(4):
            j = (i + 1) % 4
            self.quad(foot[i], foot[j], top[j], top[i], colour)
        self.quad(*top, colour)

    def bar(self, p, q, thick, colour=IRON):
        """A straight iron bar between two places."""
        a, b = np.array(self.at(*p)), np.array(self.at(*q))
        way = (b - a) / np.linalg.norm(b - a)
        u = np.cross(way, (self.dx, 0, self.dz) if abs(way @ (self.dx, 0, self.dz)) < .9 else (0, 1, 0))
        u *= thick / 2 / np.linalg.norm(u)
        v = np.cross(way, u)
        ring = [u + v, v - u, -u - v, u - v]
        for i in range(4):
            c, d = ring[i], ring[(i + 1) % 4]
            self.roads.quad(tuple(a + c), tuple(b + c), tuple(b + d), tuple(a + d), colour)

    def free(self, s, side, long, wide, height, above=-math.inf):
        """True if a block here is clear of all roads that pass lower than a height, and above another one."""
        net = self.net
        for a in np.linspace(-long, long, 5):
            for b in np.linspace(-wide, wide, max(3, round(wide))):
                x, _, z = self.at(s + a, side + b, 0)
                for i in net.near(x, z):
                    d, y = net.distance(net.edges[i], x, z)
                    if above < y < height and d < net.edges[i].full + .8:
                        return False
        return True

    def spot(self, s, side, long, wide, height, reach):
        """The free place for a block nearest to s, or None."""
        return next((t for t in sorted(np.arange(s - reach, s + reach + .5), key=lambda t: abs(t - s)) if self.free(t, side, long, wide, height)), None)

    def ground(self, s, side):
        x, _, z = self.at(s, side, 0)
        return self.net.terrain.bottom(x, z) - 1


def arrabida(b):
    """Two tall ribs of concrete, which carry the road on columns."""
    foot, thick, n = -1.0, 2.2, 32
    def stop(s):   # the arch reaches as far as the roads on the banks allow
        return not b.free(s, 0, 0, 12, 9)
    for _ in range(14):
        b.low -= not stop(b.low - 3)
        b.high += not stop(b.high + 3)
    half, top = (b.high - b.low) / 2, b.deck(0) - DECK - thick
    rib = lambda s: foot + (top - foot) * (1 - ((s - b.low) / half - 1) ** 2)
    for side in {b.sides[0], b.sides[-1]}:
        for k in range(n):
            s, t = (b.low + 2 * half * i / n for i in (k, k + 1))
            b.beam(s, t, side, rib(s), rib(s) + thick, rib(t), rib(t) + thick, 2.6)
        for k in range(1, 12):
            s = b.low + 2 * half * k / 12
            if b.deck(s) - DECK - rib(s) - thick > .8:
                b.column(s, side, rib(s) + thick - .4, b.deck(s) - DECK, .6, 1.8)


def infante(b):
    """A deep, straight deck on a thin and very flat arch made of straight pieces. In the middle the two are one."""
    side, wide = (b.sides[0] + b.sides[-1]) / 2, (b.sides[-1] - b.sides[0]) / 2 + 4.6
    deep, thick, rise = 4.5, 1.5, 20.0
    crown = b.deck(0) - deep - thick
    arch = lambda s: crown - rise * max(0, s * s - 35 ** 2) / (140 ** 2 - 35 ** 2)
    def room(k):   # no road passes close below this piece of the box
        s, low = (k + .5) * 20.5, b.deck((k + .5) * 20.5) - deep
        return b.free(s, side, 10.25, wide, low + deep - 2, low - 4.5)
    box = [k for k in range(-9, 9) if room(k)]
    for k in box:   # the box below the road: narrower at the bottom
        s, t = k * 20.5, (k + 1) * 20.5
        a, c = (b.deck(v) for v in (s, t))
        for end, y, beyond in ((s, a, k - 1), (t, c, k + 1)):
            if beyond not in box:
                b.quad((end, side - wide, y - DECK), (end, side + wide, y - DECK), (end, side + wide - 2, y - deep), (end, side - wide + 2, y - deep), CONCRETE)
        b.quad((s, side - wide + 2, a - deep), (t, side - wide + 2, c - deep), (t, side + wide - 2, c - deep), (s, side + wide - 2, a - deep), SHADE)
        for m in (-1, 1):
            b.quad((s, side + m * wide, a - DECK), (t, side + m * wide, c - DECK), (t, side + m * (wide - 2), c - deep), (s, side + m * (wide - 2), a - deep), CONCRETE)
    spread = lambda s: 5 + 3 * max(0, abs(s) - 35) / 105   # the arch is wider towards its feet
    for k in range(-4, 4):
        s, t = k * 35.0, (k + 1) * 35.0
        b.beam(s, t, side, arch(s), arch(s) + thick, arch(t), arch(t) + thick, spread(s), spread(t))
    for s in (-105, -70, 70, 105):
        b.column(s, side, arch(s) + thick - .3, b.deck(s) - deep, .7, 4.5)
    for m in (-1, 1):   # in reality the arch stands on the cliffs, so its feet are high above the water
        s = b.spot(m * 143, side, 6, 10, 9, 10)
        if s is None:
            s = m * 143
            print('no room for the foot of', b.name, 'at', [round(v) for v in b.at(s, side, 0)])
        b.column(s, side, b.ground(s, side), arch(140) + thick + .8, 5, 9, STONE, 1.5)
    b.low, b.high = -147, 147


def luis(b):
    """An iron lattice arch. The upper road stands on top of it, the lower one hangs from it."""
    half, n = 86.0, 20
    crown = b.deck(0) - DECK - .9
    inner = lambda s: crown - 4.6 - (crown - 3.6) * (s / half) ** 2
    outer = lambda s: crown - (crown - 9) * (s / half) ** 2
    lean = lambda y: 7.2 - .08 * y   # the two sides of the arch lean towards each other
    low_deck = 5.0
    for m in (-1, 1):
        p = lambda s, f: (s, m * lean(f(s)), f(s))
        for k in range(n):
            s, t = (half * (2 * i / n - 1) for i in (k, k + 1))
            b.bar(p(s, inner), p(t, inner), .9)
            b.bar(p(s, outer), p(t, outer), .9)
            b.bar(p(s, inner), p(s, outer), .45)
            b.bar(*((p(s, outer), p(t, inner)) if s < 0 else (p(s, inner), p(t, outer))), .45)
        b.bar(p(half, inner), p(half, outer), .45)
        for k in range(-3, 4):   # hangers
            s = k * half * .2
            b.bar(p(s, inner), (s, m * 6.0, low_deck - DECK), .35)
    for k in range(1, n):   # across, between the two sides, high enough above the lower road
        s, t = (half * (2 * i / n - 1) for i in (k, k + 1))
        for f in (inner, outer):
            if f(s) > low_deck + 6:
                b.bar((s, -lean(f(s)), f(s)), (s, lean(f(s)), f(s)), .4)
                if f(t) > low_deck + 6:
                    b.bar((s, -lean(f(s)), f(s)), (t, lean(f(t)), f(t)), .3)
    def tower(s, foot, long):   # iron legs with crosses between them
        top = b.deck(s) - DECK
        for a in (-1, 1):
            for m in (-1, 1):
                b.bar((s + a * long, m * lean(foot), foot), (s + a * long * .7, m * 4.2, top), .6)
            floors = max(1, round((top - foot) / 7))
            for f in range(floors):
                y0, y1 = (foot + (top - foot) * i / floors for i in (f, f + 1))
                w0, w1 = (lean(foot) + (4.2 - lean(foot)) * i / floors for i in (f, f + 1))
                b.bar((s + a * long * (1 - .3 * f / floors), -w0, y0), (s + a * long * (1 - .3 * (f + 1) / floors), w1, y1), .3)
                b.bar((s + a * long * (1 - .3 * f / floors), w0, y0), (s + a * long * (1 - .3 * (f + 1) / floors), -w1, y1), .3)
                if y1 > low_deck + 6:
                    b.bar((s + a * long * (1 - .3 * (f + 1) / floors), -w1, y1), (s + a * long * (1 - .3 * (f + 1) / floors), w1, y1), .4)
    for m in (-1, 1):
        for k in (.4, .6, .8):
            tower(m * k * half, outer(k * half), 1.0)
        found = [b.spot(m * 91, side, 1.8, 1.4, 9, 14) for side in (-8.6, 8.6)]
        for side, s in zip((-8.6, 8.6), found):   # stone piers on both sides of the lower road
            if s is None:
                print('no room for a pier of', b.name, 'at', [round(v) for v in b.at(m * 91, side, 0)])
            else:
                b.column(s, side, b.ground(s, side), 11.0, 1.8, 1.4, STONE, .3)
        if None not in found:
            s, top = sum(found) / 2, b.deck(m * 91) - DECK
            leg = lambda k, a, y: ((found[k > 0] + a * 1.3) + (s + a * 1.4 - found[k > 0] - a * 1.3) * (y - 11) / (top - 11), k * (8.2 - 4 * (y - 11) / (top - 11)), y)
            floors = [12.5 + (top - 13) * i / 3 for i in range(4)]
            for a in (-1, 1):
                for k in (-1, 1):
                    b.bar(leg(k, a, 11), leg(k, a, top), .6)
                    for y0, y1 in zip(floors, floors[1:]):
                        b.bar(leg(k, a, y0), leg(-k, a, y1), .3)
                for y in floors[1:-1]:
                    b.bar(leg(-1, a, y), leg(1, a, y), .4)
    b.roads.light = MARKING
    for s in range(-190, 200, 15):   # metro rails, drawn like the lines on a road
        for o in (-2.45, -1.0, 1.0, 2.45):
            y0, y1 = b.deck(s) + .03, b.deck(s + 15) + .03
            b.quad((s, o - .04, y0), (s + 15, o - .04, y1), (s + 15, o + .04, y1), (s, o + .04, y0), RAIL)
    b.roads.light = OUTSIDE
    b.low, b.high = -96, 96


def build_bridges(roads):
    """Builds the arches. Returns where each high bridge crosses the river: the middle, the direction, how far
    each way, and whether an arch carries it there, so that it needs no pillars."""
    spans = {}
    for name, shape in (('Ponte da Arrábida', arrabida), ('Ponte Infante Dom Henrique', infante), ('Ponte Luiz I (tabuleiro superior)', luis), ('Ponte do Freixo', None)):
        b = Bridge(roads, name)
        if b.found:
            if shape:
                shape(b)
            spans[name] = (b.x, b.z), (b.dx, b.dz), b.low - 4, b.high + 4, bool(shape)
    if 'Ponte Luiz I (tabuleiro superior)' in spans:   # both roads hang from the same arch
        spans['Ponte Luiz I (tabuleiro inferior)'] = spans['Ponte Luiz I (tabuleiro superior)']
    return spans
