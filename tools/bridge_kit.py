"""What the bridges over the Douro are made of: places along a bridge, beams, bars, towers and pillars.
river_bridges.py builds those with roads, rail_bridges.py those for trains."""
import math
import numpy as np

DECK = 1.0            # thickness of a road deck, as in road_sheets.py
OUTSIDE, MARKING = 255, 250   # light codes, also in road_sheets.py
CONCRETE, SHADE, IRON, STONE, RAIL = '#b5aea2', '#8a847a', '#7b8b9a', '#b3a48a', '#77767a'
PALE = '#cbbda3'
LIGHT, DIM = '#d9d3c6', '#aaa498'   # the light concrete of the newer bridges, and its underside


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
        # the middle and half the width of each carriageway, all along the bridge
        lanes = [(*self.place(net.pos[a]), net.edges[net.ways[w][2] + min(k, len(net.ways[w][0]) - 2)].full) for w in ways for k, a in enumerate(net.ways[w][0])]
        centre = np.poly1d(np.polyfit([l[0] for l in lanes], [l[1] for l in lanes], 1))
        self.lanes = [np.array(sorted(l for l in lanes if (l[1] > centre(l[0])) == k)).T for k in (False, True)]

    def place(self, p):
        x, z = p[0] - self.x, p[1] - self.z
        return x * self.dx + z * self.dz, z * self.dx - x * self.dz

    def at(self, s, side, y):
        return (self.x + self.dx * s - self.dz * side, y, self.z + self.dz * s + self.dx * side)

    def deck(self, s):
        """Height of the road."""
        return float(np.interp(s, *self.level))

    def lane(self, k, s):
        """The middle of a carriageway and half its width, with 0 for the left one and 1 for the right one."""
        return tuple(float(np.interp(s, self.lanes[k][0], self.lanes[k][i])) for i in (1, 2))

    def middle(self, s):
        """The middle of the whole deck, and half its width."""
        (a, u), (b, v) = self.lane(0, s), self.lane(1, s)
        return (a - u + b + v) / 2, (b + v - a + u) / 2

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

    def loft(self, rings, colour=CONCRETE, ends=True):
        """A shape through rings of places with the same number of corners. colour: one, or one for each side."""
        n = len(rings[0])
        colours = [colour] * n if isinstance(colour, str) else colour
        for a, b in zip(rings, rings[1:]):
            for k in range(n):
                j = (k + 1) % n
                self.quad(a[k], a[j], b[j], b[k], colours[k])
        for r in (rings[0], rings[-1]) if ends else ():
            for k in range(1, n - 1, 2):
                self.quad(r[0], r[k], r[k + 1], r[min(k + 2, n - 1)], colours[0])

    def box(self, s0, s1, w0, w1, low, high, colour=CONCRETE):
        self.loft([[(s, w, y) for s, w in ((s0, w0), (s1, w0), (s1, w1), (s0, w1))] for y in (low, high)], colour)

    def lattice(self, side, s, t, y0, y1, z0, z1, wide=.2, both=True):
        """One field of a girder: a cross of flat bars, and an upright one."""
        for (p, y), (q, z) in (((s, y0), (t, z1)), ((s, y1), (t, z0)))[:2 if both else 1] + (((s, y0), (s, y1)),):
            d = math.hypot(q - p, z - y)
            u, v = (z - y) / d * wide / 2, -(q - p) / d * wide / 2
            self.quad((p + u, side, y + v), (q + u, side, z + v), (q - u, side, z - v), (p - u, side, y - v), IRON)

    def shaft(self, s, side, levels, colour=CONCRETE, n=8):
        """An upright shape. levels: height, half its length along the bridge and half its width across. n: 4, 8 with cut
        corners, or more for a round one."""
        if n == 4:
            ring = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
        elif n == 8:
            ring = [(-1, -.55), (-.6, -1), (.6, -1), (1, -.55), (1, .55), (.6, 1), (-.6, 1), (-1, .55)]
        else:
            ring = [(math.cos(2 * math.pi * k / n), math.sin(2 * math.pi * k / n)) for k in range(n)]
        self.loft([[(s + a * long, side + b * wide, y) for a, b in ring] for y, long, wide in levels], colour)
        self.foot(s, side, max(l[1] for l in levels), max(l[2] for l in levels))

    def foot(self, s, side, long, wide):
        """Keeps trees, paths and fences away from something that stands on the ground."""
        a, b, c, d = (self.at(s + i * (long + .5), side + j * (wide + .5), 0)[::2] for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1)))
        self.roads.feet += [(a, b, c), (a, c, d)]

    def hangs(self, s, t, side, wide, y):
        """Houses below this part of the bridge have to stay lower than y."""
        a, b, c, d = (self.at(v, side + o, 0)[::2] for v, o in ((s, -wide), (t, -wide), (t, wide), (s, wide)))
        self.roads.hanging += [((a, b, c), y), ((a, c, d), y)]

    def tower(self, s, feet, top, long, wide, floors, clear=-math.inf, colour=IRON, thick=1.0, side=0.0):
        """Four iron legs with crosses between them. long, wide: half its size at the feet and at the top.
        clear: below this height nothing goes across the road."""
        levels = [feet + (top - feet) * k / floors for k in range(floors + 1)]
        leg = lambda a, m, y: (lambda k: (s + a * (long[0] + (long[1] - long[0]) * k), side + m * (wide[0] + (wide[1] - wide[0]) * k), y))((y - feet) / (top - feet))
        bar = lambda p, q, t: self.bar(p, q, t * thick, colour)
        for a in (-1, 1):
            for m in (-1, 1):
                bar(leg(a, m, feet), leg(a, m, top), .55)
        for y, z in zip(levels, levels[1:]):
            for m in (-1, 1):   # along the bridge
                bar(leg(-1, m, y), leg(1, m, z), .24)
                bar(leg(1, m, y), leg(-1, m, z), .24)
                bar(leg(-1, m, z), leg(1, m, z), .35)
                if y > clear:   # across it
                    bar(leg(m, -1, y), leg(m, 1, z), .24)
                    bar(leg(m, 1, y), leg(m, -1, z), .24)
                if z > clear:
                    bar(leg(m, -1, z), leg(m, 1, z), .35)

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
