"""The two railway bridges over the Douro. The game has no trains and no other railways, so nobody can get onto them, but
the river would not be the same without them. Where they run is from OpenStreetMap, what they look like from photographs."""
import math
import numpy as np
from bridge_kit import CONCRETE, DIM, IRON, LIGHT, MARKING, OUTSIDE, SHADE, STONE, Bridge
from model_kit import FINE, FLOODLIT, RAILING, UNLIT

SLEEPERS, BALLAST, TRACK = '#6f675f', '#857d73', '#4c4a49'


class RailBridge(Bridge):
    """A bridge that follows a line of points. Places are metres along that line, metres to the side, and height."""

    def __init__(self, roads, name, line):
        """line: x, z and the height of the rails."""
        self.roads, self.net, self.name, self.found = roads, roads.net, name, True
        self.line, self.heights = np.array(line, float)[:, :2], [p[2] for p in line]
        steps = np.diff(self.line, axis=0)
        long = np.hypot(*steps.T)
        self.along = np.concatenate([[0], np.cumsum(long)])
        self.long = float(self.along[-1])
        self.dx, self.dz = (self.line[-1] - self.line[0]) / math.dist(self.line[0], self.line[-1])
        way = steps / long[:, None]   # turns slowly from one piece to the next
        self.ways = np.concatenate([way[:1], (way[:-1] + way[1:]) / 2, way[-1:]])

    def at(self, s, side, y):
        k = min(max(int(np.searchsorted(self.along, s)) - 1, 0), len(self.line) - 2)
        t = (s - self.along[k]) / (self.along[k + 1] - self.along[k])
        (x, z), (dx, dz) = self.line[k] + (self.line[k + 1] - self.line[k]) * t, self.ways[k] + (self.ways[k + 1] - self.ways[k]) * min(1, max(0, t))
        d = math.hypot(dx, dz)
        return float(x - dz / d * side), y, float(z + dx / d * side)

    def deck(self, s):
        return float(np.interp(s, self.along, self.heights))

    def railing(self, s, t, side, up=0.0, high=1.1):
        """Thin iron bars. The game draws them, and needs to know how high each corner is."""
        (a, d), (b, c) = ([self.at(v, side, self.deck(v) + up + h) for h in (0, high)] for v in (s, t))
        self.roads.triangles += [((a, b, c), ('#000000', '#000000', '#ffffff'), RAILING), ((a, c, d), ('#000000', '#ffffff', '#ffffff'), RAILING)]

    def track(self, s0, s1, side, up):
        """Two rails, drawn like the lines on a road."""
        before, self.roads.light = self.roads.light, MARKING
        n = max(1, round((s1 - s0) / 25))
        for k in range(n):
            s, t = (s0 + (s1 - s0) * i / n for i in (k, k + 1))
            for o in (side - .83, side + .83):
                y, z = self.deck(s) + up, self.deck(t) + up
                self.quad((s, o - .06, y), (t, o - .06, z), (t, o + .06, z), (s, o + .06, y), TRACK)
        self.roads.light = before

    def hill(self, places):
        """The highest ground at some places. self.ground is for what stands on it, and lies a little deeper."""
        return max(float(self.net.terrain.at(*self.at(s, o, 0)[::2])) for s, o in places)

    def guard(self, s0, s1, side, thick, up, colour, only=False):
        """A low wall beside the rails, always higher than the hill next to it, so that no car rolls onto them.
        only: just where the railing is not enough."""
        n, out = math.ceil((s1 - s0) / 3), math.copysign(1, side)
        for k in range(n):
            s, t = (s0 + (s1 - s0) * i / n for i in (k, k + 1))
            hill = self.hill([(v, side + out * o) for v in (s, (s + t) / 2, t) for o in (0, 1.5, 3)])
            y = max(self.deck(s), self.deck(t))
            if not only or hill > y - .6:
                self.box(s, t, side - thick, side + thick, min(self.deck(s), self.deck(t)) - .1, max(y + up, hill + 1.1), colour)

    def end(self, s, out, wide, low, colour):
        """The wall across the end of the rails. out: -1 at the first end, 1 at the last one."""
        hill = self.hill([(s + out * i, o * wide) for i in (0, 1, 2, 3.5) for o in (-1, -.5, 0, .5, 1)])
        self.box(s - .4, s + .4, -wide, wide, self.deck(s) - low, max(self.deck(s), hill) + 1.4, colour)

    def low_roof(self, s0, s1, wide):
        """Keeps trees from growing through a low part."""
        a, b, c, d = (self.at(s, o, 0)[::2] for s, o in ((s0, -wide), (s1, -wide), (s1, wide), (s0, wide)))
        self.roads.shade += [(a, b, c), (a, c, d)]


def maria_pia(roads):
    """The old railway bridge from 1877: an arch of iron like a crescent moon, on two hinges, below a long straight girder."""
    b = RailBridge(roads, 'Ponte de Dona Maria Pia', [(x, z, 36.6) for x, z in ((3090, 2685), (3131, 2654), (3428, 2438), (3441, 2430.5))])
    start = b.along[1]
    at = lambda s: s + start   # metres from the abutment in the south
    end = b.along[2] - start
    girder, half, south, north = 3.2, 2.1, 122.0, 270.0   # the hinges, a little closer together than the real 160 m: there are roads behind them
    top = b.deck(0)
    low = top - girder
    centre, reach = (south + north) / 2, (north - south) / 2
    outer = lambda s: low - .3 - (low - 4.5) * ((s - centre) / reach) ** 2
    inner = lambda s: low - 7.5 - (low - 10.7) * ((s - centre) / reach) ** 2
    lean = lambda y: 2.0 + (low - y) * .185   # the two sides stand further apart at the bottom
    b.roads.light = FLOODLIT
    n = 20
    p = lambda m, s, f: (at(s), m * lean(f(s)), f(s))
    nodes = [centre + reach * (2 * i / n - 1) for i in range(n + 1)]
    for k, s in enumerate(nodes):
        t = nodes[k + 1] if k < n else None
        for m in (-1, 1):
            if t:
                b.bar(p(m, s, inner), p(m, t, inner), .85)
                b.bar(p(m, s, outer), p(m, t, outer), .85)
                b.bar(p(m, s, outer), p(m, t, inner), .32)
                b.bar(p(m, s, inner), p(m, t, outer), .32)
                for f in (inner, outer):   # across, between the two sides
                    b.bar(p(-m, s, f), p(m, t, f), .24)
            if 0 < k < n:
                b.bar(p(m, s, inner), p(m, s, outer), .42)
        for f in (inner, outer):
            b.bar(p(-1, s, f), p(1, s, f), .4)
    # the feet of the arch and of the tall towers behind them share a base of stone
    for hinge, foot, m in ((south, south - 7.5, -1), (north, north + 7.5, 1)):
        a, c = sorted((hinge - m * 2.2, foot + m * 4.2))
        mid, long = (a + c) / 2, (c - a) / 2
        t = b.free(at(mid), 0, long, 9.5, 12)
        if not t:
            print('a road runs into the foot of', b.name, 'at', [round(v) for v in b.at(at(mid), 0, 0)])
        ground = min(b.ground(at(mid + i * long), o) for i in (-1, 0, 1) for o in (-9, 0, 9))
        b.shaft(at(mid), 0, [(ground, long + .5, 10), (2.9, long, 9.4)], STONE, 4)
        b.box(at(mid - long - .25), at(mid + long + .25), -9.7, 9.7, 2.9, 3.5, LIGHT)
        b.tower(at(foot), 3.4, low, (3, 1.3), (7.2, half), 4)
        s = centre + m * reach * .56   # a short one stands on the arch
        b.tower(at(s), outer(s), low, (1.9, 1.2), (lean(outer(s)), half), 1)
    for s in (75, 37, 322):   # and others on the banks
        s = b.spot(at(s), 0, 3, 5, low - 3, 8)
        if s is None:
            continue
        feet = [b.ground(s + i * 2.4, o) + 1 for i in (-1, 1) for o in (-4.6, 4.6)]
        base = max(feet) + 1
        b.shaft(s, 0, [(min(feet) - 1, 3.4, 5.6), (base, 3.2, 5.3)], STONE, 4)
        if low - base > 3:
            b.tower(s, base - .1, low, (2.4, 1.2), (4.4, half), 2 if low - base > 13 else 1)
        else:
            b.shaft(s, 0, [(base - .1, 2, 2.6), (low, 2, 2.6)], STONE, 4)
    # the girder
    fields, step = round(end / 3.6), end / round(end / 3.6)
    for k in range(fields):
        s, t = at(k * step), at((k + 1) * step)
        for side in (-half, half):
            b.roads.light = FLOODLIT
            b.beam(s, t, side, low, low + .4, low, low + .4, .3, colour=IRON)
            b.beam(s, t, side, top - .5, top - .05, top - .5, top - .05, .3, colour=IRON)
            b.roads.light = FLOODLIT + FINE
            b.lattice(side, s, t, low + .35, top - .45, low + .35, top - .45, .26)
        b.hangs(s, t, 0, half + .5, low)
        if not k % 2:
            b.bar((s, -half, low + .2), (s, half, low + .2), .25)
    b.roads.light = UNLIT
    first, last = 0.0, b.long
    cuts = [first, at(0), at(end / 4), at(end / 2), at(end * 3 / 4), at(end), last]
    for s, t in zip(cuts, cuts[1:]):
        b.quad((s, -2.7, top), (t, -2.7, top), (t, 2.7, top), (s, 2.7, top), SLEEPERS)
        b.quad((s, -2.7, top - .06), (t, -2.7, top - .06), (t, 2.7, top - .06), (s, 2.7, top - .06), SHADE)
    b.track(first, last, 0, .04)
    for k in range(8):
        for side in (-2.65, 2.65):
            b.railing(at(end * k / 8), at(end * (k + 1) / 8), side)
    # walls of stone from the girder to where the hill is as high as the rails
    b.roads.light = OUTSIDE
    for a, c, out in ((first, at(3.5), -1), (at(end - 9), last, 1)):
        ground = min(b.ground(s, o) for s in np.linspace(a, c, 6) for o in (-3, 3))
        b.box(a, c, -3.1, 3.1, ground, top - .1, STONE)
        for side in (-2.95, 2.95):
            b.guard(a, c, side, .25, 1, STONE)
        b.end(a if out < 0 else c, out, 3.2, .1, STONE)
        b.foot((a + c) / 2, 0, (c - a) / 2, 3.2)
    b.low_roof(first, at(40), 4)
    b.low_roof(at(end - 35), last, 4)


def sao_joao(roads):
    """The railway bridge from 1991: one long box of light concrete that gets deeper towards two tall pillars in the river."""
    # a little higher than it should be next to the lowered hills, so that there is room for the streets below its southern end
    line = [(2858, 3116, 42.5), (2897, 3095, 42.5), (2922, 3074.5, 42.5), (3016.5, 3001.5, 42.5), (3150, 2887.5, 42.5), (3238.5, 2811.5, 42.5), (3343, 2721.5, 42.5),
            (3522, 2563.5, 42.5), (3615.5, 2476.5, 42.5), (3703, 2392, 41.9), (3781.5, 2316, 40.7), (3800, 2299, 40.4)]
    b = RailBridge(roads, 'Ponte de São João', line)
    main = 626, 865
    others = [124, 198, 256, 335, 410, 488, 993, 1052, 1114, 1172]   # as near to the real places as streets and houses allow
    a, c = main[0] - 137, main[1] + 128      # where the deep part begins and ends
    plain = lambda s: float(np.interp(s, [115, 200], [1.7, 4.2]))
    def deep(s):
        """How far the box reaches below the rails."""
        if main[0] <= s <= main[1]:
            return 5 + 5.5 * abs(2 * (s - main[0]) / (main[1] - main[0]) - 1) ** 2.2
        k = (s - a) / (main[0] - a) if s < main[0] else (c - s) / (c - main[1])
        return plain(s) + (10.5 - plain(s)) * max(0, k) ** 2.2
    b.roads.light = OUTSIDE
    for s in others:
        ground, under = min(b.ground(s + i, o) for i in (-1.5, 1.5) for o in (-3, 3)), b.deck(s) - deep(s) + .1
        if not b.free(s, 0, 1.4, 3.3, under):
            print('a pillar of', b.name, 'stands on a road at', [round(v) for v in b.at(s, 0, 0)])
        if under - ground > 1.5:
            b.shaft(s, 0, [(ground, 1.4, 3.3), (under, 1.4, 3)], LIGHT, 4)
    for s in main:   # wide at the foot, narrow in the middle, and spreading out again into the box
        ground, top = b.ground(s, 0), b.deck(s) - deep(s)
        b.shaft(s, 0, [(ground, 6.2, 9), (-.8, 6.2, 9)], SHADE)
        b.shaft(s, 0, [(-1, 4.7, 7.4), (9, 3.9, 6), (18, 3.6, 4.9), (top - 4.5, 3.9, 4.3), (top - 1.8, 4.8, 4), (top + .6, 7, 3.8)], LIGHT)
    cuts = sorted({*b.along.tolist(), *np.linspace(0, a, 9).tolist(), *np.linspace(a, main[0], 11).tolist(), *np.linspace(*main, 21).tolist(), *np.linspace(main[1], c, 11).tolist()})
    cuts = [s for s, t in zip(cuts, cuts[1:]) if t - s > 2] + cuts[-1:]
    ring = lambda s: [(s, e * v, b.deck(s) - d) for e, v, d in ((-1, 6, .1), (1, 6, .1), (1, 6, .8), (1, 3.9, 1.5), (1, 3.3, deep(s)), (-1, 3.3, deep(s)), (-1, 3.9, 1.5), (-1, 6, .8))]
    b.loft([ring(s) for s in cuts], (BALLAST, LIGHT, DIM, LIGHT, DIM, LIGHT, DIM, LIGHT))
    for side in (-2.2, 2.2):
        b.track(0, b.long, side, 0)
    for s, t in zip(cuts, cuts[1:]):
        y, z = b.deck(s), b.deck(t)
        b.hangs(s, t, 0, 6.3, min(y - deep(s), z - deep(t)))
        for side in (-5.8, 5.8):
            b.beam(s, t, side, y - .12, y + .35, z - .12, z + .35, .2, colour=LIGHT)
            b.railing(s, t, side, .35, .9)
    b.roads.light = UNLIT + FINE   # the poles of the wires
    for k, s in enumerate(np.arange(40, b.long - 20, 52)):
        side, y = 5.3 if k % 2 else -5.3, b.deck(s)
        b.bar((s, side, y), (s, side, y + 6.8), .22, CONCRETE)
        b.bar((s, side, y + 6.2), (s, side * .25, y + 6.5), .12, CONCRETE)
    b.roads.light = OUTSIDE
    for s, out in ((0, -1), (b.long, 1)):
        b.end(s, out, 6.1, 5, LIGHT)
    for side in (-5.8, 5.8):
        b.guard(0, 130, side, .25, .35, LIGHT, only=True)
        b.guard(b.long - 60, b.long, side, .25, .35, LIGHT, only=True)
    b.foot(35, 0, 36, 6.2)
    b.foot(b.long - 12, 0, 14, 6.2)
    b.low_roof(0, 420, 7)
    b.low_roof(1040, b.long, 7)
