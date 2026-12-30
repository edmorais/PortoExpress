"""The Silo Auto, the round car park beside Rua das Carvalheiras, with ramps that cars can drive up to the roof.

The outline, the stair tower and the way in from the street above are those of OpenStreetMap. What it looks like follows
photographs: bands of concrete around open storeys, a green strip under the roof, and a ramp on pillars with a yellow rail.
What is inside is made for the game. Two floors wind around each other like the threads of a double screw, so that one
turn climbs two storeys: one begins at the doors in the south, the other opposite. Both end on the roof. The real roof
covers the whole building. Here it only covers the middle, so that there is a view.

Angles are in degrees, from the south over the west, which is the way up. Heights are in metres above the ground floor.
The floors, walls and pillars are shapes like those of bridges: what looks solid is solid. Only the stair tower and thin
details are a landmark, see landmarks.py. Try it without the whole map: python tools/car_park.py file.json
"""
import json, math, os, random
from model_kit import FLOODLIT, GLASS, PANE, UNLIT, Model

X, Z, BASE = 2481.4, 1093.5, 58.9          # its middle, and the ground floor
STOREY, STOREYS, ROOF = 3.5, 7, 24.5
CORE, LANE, EDGE, OUT = 10.0, 19.0, 32.75, 33.0   # radius of the round wall in the middle, of the pillars beside the ramps, and of the parapet
STEP = 5                                   # degrees in one flat piece
FLAT = 40                                  # this far, the first and the last half turn are level, for the way on and off
SLAB, BEAM, RAIL = .3, .6, 1.05            # thickness of a floor, how far the bands hang down, and height of the parapets
DOORS = [(-10, 10), (20, 35)]              # in the ground floor
GATE = (1, 3, 220, 235)                    # where the ramp from the street above comes in: half, storey, from and to
LEFT_OUT = {128828725}                     # that ramp in the street data, which would lie on the ground
NAME = 'Silo Auto'
RAMP = [(2471.6, 1022.4), (2482.7, 1029.7), (2493.2, 1037.0), (2499.6, 1041.5), (2503.8, 1045.2), (2507.1, 1049.5), (2509.4, 1053.8), (2510.5, 1058.0), (2510.4, 1061.5), (2509.5, 1064.7), (2508.3, 1067.4)]
STREETS = [((2482.5, 1126.3), 0), ((2466.3, 1122.9), 30)]   # where the streets of the map end at the doors, and the angle inside
TOWER = [(2450.9, 1106.3), (2455.6, 1114.8), (2460.2, 1118.8), (2452.2, 1125.8), (2444.6, 1123.3), (2443.0, 1118.6)]
STOP, DOOR = (12, 26.5), (340, CORE + .4)  # where packages go: angle and radius of the place to stop, and of the door

OUTSIDE, INSIDE, LAMP, LINE, LINE_INSIDE = 255, 128, 0, 250, 120   # light codes of road_sheets.py
CONCRETE, PALE, FLOOR, CEILING, DECK, STAIN = '#b9b2a4', '#cbc5b8', '#73716e', '#c4beb1', '#8d8982', '#a39c8f'
YELLOW, WHITE, GREEN, BROWN, RUST, GLOW = '#e8b32c', '#e9e5da', '#74b184', '#7d5a48', '#91705c', '#ffe2ad'
COLOURS = '#3a83b8', '#e0922f'             # of the two ramps, on the walls and pillars beside them
DIGITS = {1: 'cf', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc'}


def on(a, r):
    """A place on the map."""
    a = math.radians(a)
    return X - r * math.sin(a), Z + r * math.cos(a)


def rise(j, t):
    """Height of storey j at a part (0 to 1) of its half turn."""
    f, u = FLAT / 180, 0
    def eased(u):   # begins gently
        return 0 if u <= 0 else (u * u / .4 if u < .2 else u - .1) / .9
    if j == 0:
        return STOREY * eased((t - f) / (1 - f))
    if j == STOREYS - 1:
        return ROOF - STOREY * eased((1 - f - t) / (1 - f))
    return STOREY * (j + t)


def level(half, j, a):
    """The same at an angle. half: 0 in the west, 1 in the east. Storeys go through: number j ends where j + 1 begins on the other side."""
    return rise(j, (a - 180 * half) / 180)


class Floor:
    """A ramp or a floor, as a piece of road: like Edge in road_network.py."""
    kind, link, bridge, tunnel, open, covered, limit, many = 'service', False, False, False, False, False, None, 0

    def __init__(self, half, way, roofed):
        self.half, self.full, self.way = half - .6, half, way
        self.traffic = 4, 32 + 64 * roofed   # see Network.traffic


class CarPark:
    """ground: a function with the height of the ground at x, z."""

    def __init__(self, ground):
        self.ground = ground
        self.shapes = []     # three points (x, y, z), colour, light code
        self.feet, self.shade, self.places = [], [], []
        self.nodes, self.edges = [], []   # x, z and height above the ground; two points and half the width
        self.luck = random.Random(NAME)
        self.floors(); self.sides(); self.core(); self.pillars(); self.top(); self.ramp(); self.canopy(); self.parking(); self.streets()
        around = [on(a, OUT + .1) for a in range(0, 360, 10)]
        self.holes = [((X, Z), p, q) for p, q in zip(around, around[1:] + around[:1])]
        for turn in (0, 30, 60):
            a, b, c, d = (on(turn + k, OUT) for k in (0, 90, 180, 270))
            self.feet += [(a, b, c), (a, c, d)]
        self.shade += self.feet + [((X, Z), on(a, OUT + 1), on(a + 15, OUT + 1)) for a in range(0, 360, 15)]

    # ------------------------------------------------------------- pieces
    def quad(self, a, b, c, d, colour, code):
        self.shapes += [((a, b, c), colour, code), ((a, c, d), colour, code)]

    def at(self, a, r, v):
        x, z = on(a, r)
        return x, BASE + v, z

    def sheet(self, a, b, r0, r1, va, vb, colour, code):
        """A piece of floor or ceiling between two angles."""
        self.quad(self.at(a, r0, va), self.at(b, r0, vb), self.at(b, r1, vb), self.at(a, r1, va), colour, code)

    def wall(self, a, b, r, la, lb, ha, hb, colour, code):
        """An upright piece between two angles, from the heights la, lb to ha, hb."""
        if max(ha - la, hb - lb) > .02:
            self.quad(self.at(a, r, la), self.at(b, r, lb), self.at(b, r, hb), self.at(a, r, ha), colour, code)

    def parapet(self, a, b, r0, r1, va, vb, low, high, inner, outer, top, below=None):
        """A band with a thickness. low and high are measured from the floor. inner, outer: light codes. below: the inner side ends there."""
        self.wall(a, b, r0, va + (low if below is None else below), vb + (low if below is None else below), va + high, vb + high, PALE if inner == INSIDE else CONCRETE, inner)
        self.sheet(a, b, r0, r1, va + high, vb + high, PALE, top)
        self.wall(a, b, r1, va + low, vb + low, va + high, vb + high, PALE if outer == INSIDE else CONCRETE, outer)
        self.sheet(a, b, r0, r1, va + low, vb + low, STAIN, outer)

    def across(self, a, r0, r1, low, high, code, thick=.3):
        """A wall from the middle outwards, on both sides of an angle."""
        x, z = on(a, 1)
        ox, oz = (z - Z) * thick / 2, -(x - X) * thick / 2
        (x0, z0), (x1, z1) = on(a, r0), on(a, r1)
        ring = [(x0 - ox, z0 - oz), (x1 - ox, z1 - oz), (x1 + ox, z1 + oz), (x0 + ox, z0 + oz)]
        self.block(ring, low, high, PALE, code)

    def block(self, ring, low, high, colour, code, top=True, bottom=False):
        y = lambda p, v: (p[0], BASE + v, p[1])
        for p, q in zip(ring, ring[1:] + ring[:1]):
            self.quad(y(p, low), y(q, low), y(q, high), y(p, high), colour, code)
        for v in [high] * top + [low] * bottom:
            for p, q in zip(ring[1:], ring[2:]):
                self.shapes.append(((y(ring[0], v), y(p, v), y(q, v)), colour, code))

    def square(self, a, r, wide, deep):
        """Corners of a pillar that faces the middle."""
        x, z = on(a, r)
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
        return [(x + c * u - s * w, z + s * u + c * w) for u, w in ((-wide / 2, -deep / 2), (wide / 2, -deep / 2), (wide / 2, deep / 2), (-wide / 2, deep / 2))]

    # ------------------------------------------------------------- the building
    def floors(self):
        for half in (0, 1):
            for j in range(STOREYS):
                full = 0 < j < STOREYS - 1
                for a in range(180 * half, 180 * half + 180, STEP):
                    b, va, vb = a + STEP, level(half, j, a), level(half, j, a + STEP)
                    self.sheet(a, b, CORE - .05, EDGE if full else LANE, va, vb, FLOOR, INSIDE)
                    if j:
                        self.sheet(a, b, CORE - .05, EDGE if full else LANE, va - SLAB, vb - SLAB, CEILING, INSIDE)
        for a in range(0, 360, STEP):
            door = any((a - d) % 360 < e - d for d, e in DOORS)
            self.sheet(a, a + STEP, LANE, OUT + .5 if door else EDGE + .1, 0, 0, FLOOR, INSIDE)
            self.sheet(a, a + STEP, LANE, EDGE, ROOF, ROOF, DECK, OUTSIDE)
            self.sheet(a, a + STEP, LANE, EDGE, ROOF - SLAB, ROOF - SLAB, CEILING, INSIDE)

    def sides(self):
        """The bands around the storeys, and the walls beside the ramps."""
        for half in (0, 1):
            for j in range(1, STOREYS - 1):
                for a in range(180 * half, 180 * half + 180, STEP):
                    if (half, j) == GATE[:2] and GATE[2] <= a < GATE[3]:
                        va, vb = level(half, j, a), level(half, j, a + STEP)
                        self.wall(a, a + STEP, EDGE, va - BEAM, vb - BEAM, va, vb, CONCRETE, OUTSIDE)
                        continue
                    self.parapet(a, a + STEP, EDGE, OUT, level(half, j, a), level(half, j, a + STEP), -BEAM, RAIL, INSIDE, OUTSIDE, OUTSIDE)
            first = 180 * half
            for a in range(first + FLAT, first + 180, STEP):   # beside the way up from the ground: solid below
                va, vb = level(half, 0, a), level(half, 0, a + STEP)
                self.wall(a, a + STEP, LANE - .25, va - .1, vb - .1, va + .95, vb + .95, PALE, INSIDE)
                self.sheet(a, a + STEP, LANE - .25, LANE, va + .95, vb + .95, WHITE, INSIDE)
                self.wall(a, a + STEP, LANE, -.2, -.2, va + .95, vb + .95, PALE, INSIDE)
            for a in range(first, first + 180 - FLAT, STEP):   # and below the opening in the roof
                self.parapet(a, a + STEP, LANE - .25, LANE, level(half, STOREYS - 1, a), level(half, STOREYS - 1, a + STEP), -BEAM, .95, INSIDE, INSIDE, INSIDE)
                self.parapet(a, a + STEP, LANE, LANE + .25, ROOF, ROOF, -BEAM, 1, INSIDE, OUTSIDE, OUTSIDE)
            self.across(first + 179.6, CORE - .2, LANE, -.2, STOREY - .1, INSIDE)              # where the first storey ends, solid below
            self.across(first + 179.5, CORE - .2, LANE + .25, ROOF - BEAM, ROOF + 1, INSIDE)   # the end of the last one, above the other ramp
            self.across(first + .5, LANE, EDGE + .05, STOREY - BEAM, STOREY + RAIL, INSIDE)    # the outer part of a floor begins and ends in the air
            self.across(first + 179.5, LANE, EDGE + .05, STOREY * 6 - BEAM, STOREY * 6 + RAIL, INSIDE)
        for a in range(0, 360, STEP):
            self.parapet(a, a + STEP, EDGE, OUT, ROOF, ROOF, -BEAM, RAIL, OUTSIDE, OUTSIDE, OUTSIDE)
            if not any((a - d) % 360 < e - d for d, e in DOORS):
                self.foot(a, a + STEP)
        for a, b in DOORS:   # a beam over each door
            for k in range(a, b, STEP):
                self.parapet(k, k + STEP, EDGE, OUT + .12, 0, 0, 3.15, 3.75, INSIDE, OUTSIDE, OUTSIDE)
            for k in (a, b):
                self.block(self.square(k, EDGE + .1, .5, .7), -.3, 3.75, CONCRETE, OUTSIDE)

    def foot(self, a, b):
        """The wall of the ground floor: shop windows, or where the hill is higher a wall that holds it back."""
        earth = [max(self.ground(*on(k, r)) for r in (OUT + .2, OUT + 1.5)) - BASE for k in (a, b)]
        r0, r1 = EDGE + .05, OUT + .12
        if max(earth) < .9 and a >= 180:
            for low, high in ((-.6, .5), (2.75, 3.25)):
                self.parapet(a, b, r0, r1, 0, 0, low, high, INSIDE, OUTSIDE, OUTSIDE)
            self.wall(a, b, OUT, .5, .5, 2.75, 2.75, PANE, GLASS + 2 + (a // STEP * 7) % 9)
            self.block(self.square(a, OUT, .14, .2), .5, 2.75, WHITE, OUTSIDE, False)
            return
        va, vb = (max(1.1, e + .9) for e in earth)
        self.wall(a, b, r0, -.3, -.3, va, vb, STAIN, INSIDE)
        self.sheet(a, b, r0, r1, va, vb, PALE, OUTSIDE)
        self.wall(a, b, r1, -.6, -.6, va, vb, CONCRETE, OUTSIDE)

    def core(self):
        """The round wall in the middle, in the colours of the two ramps, with the number of every storey."""
        for half in (0, 1):
            for j in range(STOREYS):
                colour = COLOURS[(half + j) % 2]
                for a in range(180 * half, 180 * half + 180, 10):
                    b, va, vb = a + 10, level(half, j, a), level(half, j, a + 10)
                    ta, tb = (level(half, j + 1, k) - SLAB if j < STOREYS - 1 else ROOF + 3.9 for k in (a, b))
                    self.wall(a, b, CORE, va - .05, vb - .05, va + 1.25, vb + 1.25, colour, INSIDE)
                    self.wall(a, b, CORE, va + 1.25, vb + 1.25, ta, tb, PALE, INSIDE)
                if j in DIGITS:
                    for a in (45, 135):
                        self.digit(180 * half + a, level(half, j, 180 * half + a) + 1.5, DIGITS[j], colour)
        for a in (160, 340):   # doors on the roof
            for wide, high, colour, r in ((2.3, 2.45, WHITE, .05), (1.9, 2.25, '#3f5f6e', .1)):
                x, z = on(a, CORE + r)
                c, s = math.cos(math.radians(a)) * wide / 2, math.sin(math.radians(a)) * wide / 2
                y = BASE + ROOF
                self.quad((x - c, y, z - s), (x + c, y, z + s), (x + c, y + high, z + s), (x - c, y + high, z - s), colour, INSIDE)

    def digit(self, a, v, parts, colour, high=1.35, wide=.8, thick=.22):
        """A number on the round wall, from up to seven bars."""
        x, z = on(a, CORE + .06)
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
        w, h, t = wide / 2, high / 2, thick
        for p in parts:
            u0, u1, v0, v1 = {'a': (-w, w, high - t, high), 'g': (-w, w, h - t / 2, h + t / 2), 'd': (-w, w, 0, t), 'f': (-w, t - w, h, high), 'b': (w - t, w, h, high),
                              'e': (-w, t - w, 0, h), 'c': (w - t, w, 0, h)}[p if parts != 'cf' else {'c': 'c', 'f': 'b'}[p]]
            y = lambda u, k: (x + c * u, BASE + v + k, z + s * u)
            self.quad(y(u0, v0), y(u1, v0), y(u1, v1), y(u0, v1), colour, INSIDE)

        for first in (0, 180):   # arrows on the walls where the ramps end: this way out
            self.arrow(first + 178.6, 14.6, ROOF + .5, '#e8b32c')
            self.arrow(first + 1.0, 14.6, 1.55, '#e8b32c')

    def arrow(self, a, r, v, colour, long=2.6, high=.42):
        """Points outwards, on a wall that runs from the middle outwards."""
        p = lambda d, k: self.at(a, r + d, v + k)
        self.quad(p(-long / 2, -high * .28), p(long / 2 - high, -high * .28), p(long / 2 - high, high * .28), p(-long / 2, high * .28), colour, INSIDE)
        self.shapes.append(((p(long / 2 - high, -high * .75), p(long / 2, 0), p(long / 2 - high, high * .75)), colour, INSIDE))

    def pillars(self):
        for half in (0, 1):
            for a in (0, FLAT, 90, 180 - FLAT):
                a += 180 * half
                self.block(self.square(a, LANE + .35, .7, .7), -.3, ROOF + 3.95, PALE, INSIDE, False)
                for j in range(STOREYS):   # painted at the height of a car
                    v = level(half, j, a)
                    self.block(self.square(a, LANE + .35, .76, .76), max(v, 0) - .05, v + 1.2, COLOURS[(half + j) % 2], INSIDE)
        for a in range(0, 360, 15):
            low, high = -.3, ROOF - SLAB
            parts = [(low, high)]
            if any(0 < (a - d) % 360 < e - d for d, e in DOORS):
                parts = [(3.4, high)]
            if GATE[2] <= a <= GATE[3]:
                parts = [(low, level(*GATE[:2], a) - SLAB), (level(GATE[0], GATE[1] + 1, a) - BEAM, high)]
            for low, high in parts:
                self.block(self.square(a, EDGE - .3, .45, .5), low, high, CONCRETE, INSIDE, False)

    def top(self):
        """The roof over the middle, on the inner pillars, and lamps below the ceilings."""
        rim, eaves, tip = LANE + 2.6, ROOF + 4.05, ROOF + 7.4
        for a in range(0, 360, 10):
            b = a + 10
            self.shapes.append(((self.at(a, rim, eaves), self.at(b, rim, eaves), (X, BASE + tip, Z)), BROWN if a % 20 else RUST, OUTSIDE))
            self.wall(a, b, rim, eaves - .5, eaves - .5, eaves, eaves, CONCRETE, OUTSIDE)
            self.sheet(a, b, CORE - .05, rim, eaves - .5, eaves - .5, CEILING, INSIDE)
            if a % 20 == 0:
                self.lamp(a, LANE + 1.6, eaves - .5)
        for half in (0, 1):
            for j in range(1, STOREYS):
                for a in range(180 * half + 10, 180 * half + 180, 20):
                    self.lamp(a, 14.5, level(half, j, a) - SLAB)
                    if j < STOREYS - 1:
                        self.lamp(a, 24, level(half, j, a) - SLAB)
        for a in range(10, 360, 20):
            self.lamp(a, 24, ROOF - SLAB)

    def lamp(self, a, r, v):
        for low in (.06,):
            self.quad(*((x, BASE + v - low, z) for x, z in self.square(a, r, 1.5, .28)), GLOW, LAMP)

    # ------------------------------------------------------------- the ramp from the street above
    def way(self):
        """Points of the ramp about every 2 m: x, z, direction, metres from the beginning."""
        end = on((GATE[2] + GATE[3]) / 2, OUT)
        points, out = [*RAMP, end], []
        ghost = [tuple(2 * p - q for p, q in zip(points[0], points[1])), *points, tuple(2 * p - q for p, q in zip(points[-1], points[-2]))]
        for p, a, b, q in zip(ghost, ghost[1:], ghost[2:], ghost[3:]):
            n = max(1, round(math.dist(a, b) / 2))
            for k in range(n):
                t = k / n
                out.append(tuple(.5 * (2 * a[i] + (b[i] - p[i]) * t + (2 * p[i] - 5 * a[i] + 4 * b[i] - q[i]) * t * t + (3 * a[i] - p[i] - 3 * b[i] + q[i]) * t ** 3) for i in (0, 1)))
        out.append(end)
        s, line = 0, []
        for k, p in enumerate(out):
            a, b = out[max(0, k - 1)], out[min(len(out) - 1, k + 1)]
            d = math.dist(a, b)
            s += math.dist(p, out[k - 1]) if k else 0
            line.append((*p, (b[0] - a[0]) / d, (b[1] - a[1]) / d, s))
        return line

    def ramp(self):
        line, high = self.way(), level(*GATE[:2], (GATE[2] + GATE[3]) / 2) + BASE
        long, wide, start, flat = line[-1][4], 2.6, 6.5, 13.0
        self.deck = []   # the middle of the ramp: x, z, height
        rows = []
        for x, z, dx, dz, s in line:
            if s < start:
                continue
            t = max(0, min(1, (s - flat) / (long - flat)))
            climb = t * t * (3 - 2 * t) * .35 + t * .65
            k = max(0, min(1, (s - flat + 4) / 4))
            y = self.ground(x, z) * (1 - climb) * 1.0 + high * climb
            w = wide + 1.7 * max(0, 1 - (long - s) / 7) ** 2
            mouth = 3.2 * max(0, 1 - max(0, s - flat + 1) / 11) ** 1.5   # wider at the foot, where cars from the east turn back sharply
            left, right = (x + dz * w, z - dx * w), (x - dz * (w + mouth), z + dx * (w + mouth))
            ys = [(self.ground(*p) + .02) * (1 - k) + y * k for p in (left, right)]
            if s == long:   # exactly along the edge of the floor
                left, right = on(GATE[2], OUT), on(GATE[3], OUT)
                ys = [BASE + level(*GATE[:2], a) for a in GATE[2:]]
                if (left[0] - x) * dz - (left[1] - z) * dx < 0:
                    left, right, ys = right, left, ys[::-1]
            rows.append((left, right, ys, y, s, [min(self.ground(*p), self.ground(x, z)) for p in (left, right)]))
            self.deck.append((x, z, y))
        self.quad(self.at(GATE[2], EDGE - .05, level(*GATE[:2], GATE[2])), self.at(GATE[3], EDGE - .05, level(*GATE[:2], GATE[3])), *((*on(a, OUT)[:1], BASE + level(*GATE[:2], a), on(a, OUT)[1]) for a in GATE[3:1:-1]), FLOOR, OUTSIDE)
        point = lambda p, y: (p[0], y, p[1])
        was = False
        for i, (l, r, ys, y, s, earth) in enumerate(rows):
            open_ = y - .8 - max(earth) > 1.5
            if i:
                pl, pr, pys, py, ps, pearth = rows[i - 1]
                self.quad(point(pl, pys[0]), point(pr, pys[1]), point(r, ys[1]), point(l, ys[0]), DECK, OUTSIDE)
                self.feet += [(pl, pr, r), (pl, r, l)]
                rail = ps >= flat - 1.5
                for side, p, q in ((0, pl, l), (1, pr, r)):
                    inward = -1 if side else 1
                    n = (q[1] - p[1]), -(q[0] - p[0])
                    d = math.hypot(*n) * inward
                    o = n[0] / d * .22, n[1] / d * .22   # outwards
                    pp, qq = (p[0] + o[0], p[1] + o[1]), (q[0] + o[0], q[1] + o[1])
                    low = [v - .8 if was and open_ else min(v - .8, e - .5) for v, e in ((pys[side], pearth[side]), (ys[side], earth[side]))]
                    up = .9 if rail else 0   # the car runs into what is higher than its bumper, also where the ramp leans
                    self.quad(point(pp, low[0]), point(qq, low[1]), point(qq, ys[side] + up), point(pp, pys[side] + up), CONCRETE, OUTSIDE)
                    if rail:
                        self.quad(point(p, pys[side] - .05), point(q, ys[side] - .05), point(q, ys[side] + up), point(p, pys[side] + up), PALE, OUTSIDE)
                        self.quad(point(p, pys[side] + up), point(q, ys[side] + up), point(qq, ys[side] + up), point(pp, pys[side] + up), PALE, OUTSIDE)
                        if ps < flat + .6:   # its first end
                            self.quad(point(p, pys[side] - .05), point(pp, low[0]), point(pp, pys[side] + up), point(p, pys[side] + up), PALE, OUTSIDE)
                        self.pipe([(p[k] + pp[k]) / 2 for k in (0, 1)], [(q[k] + qq[k]) / 2 for k in (0, 1)], pys[side] + 1.22, ys[side] + 1.22, i % 2)
                    if was and open_:
                        self.quad(point(p, pys[side] - .8), point(q, ys[side] - .8), point(qq, ys[side] - .8), point(pp, pys[side] - .8), STAIN, OUTSIDE)
                if was and open_:
                    self.quad(point(pl, pys[0] - .8), point(pr, pys[1] - .8), point(r, ys[1] - .8), point(l, ys[0] - .8), STAIN, OUTSIDE)
                elif open_:   # the bank ends here
                    self.quad(point(l, earth[0] - .5), point(r, earth[1] - .5), point(r, ys[1] - .75), point(l, ys[0] - .75), CONCRETE, OUTSIDE)
            was = open_
        if was:   # up to the floor of the building
            self.quad(point(l, ys[0] - .8), point(r, ys[1] - .8), point(r, ys[1]), point(l, ys[0]), CONCRETE, OUTSIDE)
        first = next(s for l, r, ys, y, s, e in rows if y - .8 - max(e) > 1.5)
        for want in [first + 5 + k * 11 for k in range(5)]:
            if want < long - 3:
                l, r, ys, y, s, earth = min(rows, key=lambda q: abs(q[4] - want))
                x, z = (l[0] + r[0]) / 2, (l[1] + r[1]) / 2
                ring = lambda w: [(x + w * math.cos(k * math.pi / 4 + .4), z + w * math.sin(k * math.pi / 4 + .4)) for k in range(8)]
                low, top = min(earth) - 1 - BASE, min(ys) - .8 - BASE
                self.block(ring(.55), low, top - .9, CONCRETE, OUTSIDE, False)
                a, b = ring(.55), ring(1.25)
                for k in range(8):   # wider at the top
                    m = (k + 1) % 8
                    self.quad(point(a[k], BASE + top - .9), point(a[m], BASE + top - .9), point(b[m], BASE + top + .02), point(b[k], BASE + top + .02), CONCRETE, OUTSIDE)

    def pipe(self, p, q, yp, yq, post):
        """The yellow rail on top of a parapet."""
        d = math.dist(p, q)
        o = (q[1] - p[1]) / d * .05, -(q[0] - p[0]) / d * .05
        y = lambda s, k, v: (s[0] + o[0] * k, v, s[1] + o[1] * k)
        code = UNLIT + 1
        self.quad(y(p, -1, yp + .1), y(q, -1, yq + .1), y(q, 1, yq + .1), y(p, 1, yp + .1), YELLOW, code)
        for k in (-1, 1):
            self.quad(y(p, k, yp), y(q, k, yq), y(q, k, yq + .1), y(p, k, yp + .1), YELLOW, code)
        if post:
            self.block([(p[0] - .05, p[1] - .05), (p[0] + .05, p[1] - .05), (p[0] + .05, p[1] + .05), (p[0] - .05, p[1] + .05)], yp - .42 - BASE, yp + .05 - BASE, YELLOW, code, False)

    # ------------------------------------------------------------- the petrol station beside the doors
    def canopy(self):
        (cx, cz), d = (2465.6, 1132.8), (.934, .357)
        place = lambda u, w: (cx + d[0] * u - d[1] * w, cz + d[1] * u + d[0] * w)
        box = lambda u, w, a, b: [place(u + i * a, w + j * b) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        ground = self.ground(cx, cz) - BASE
        for grow, low, high, colour in ((0, 4.7, 5.6, WHITE), (.06, 4.95, 5.2, '#5c93b5')):
            self.block(box(0, 0, 10 + grow, 5 + grow), ground + low, ground + high, colour, OUTSIDE, not grow, not grow)
        for u in (-6.6, 6.6):
            self.block(box(u, 0, 1.0, 2.6), ground - .3, ground + .16, PALE, OUTSIDE)
            for w in (-2.1, 2.1):
                self.block(box(u, w, .16, .16), ground, ground + 4.75, WHITE, OUTSIDE, False)
            for w in (-.85, .85):
                self.block(box(u, w, .32, .5), ground + .1, ground + 1.75, '#dfe3e4', OUTSIDE)
                self.block(box(u, w, .34, .34), ground + 1.05, ground + 1.55, '#2f3b46', OUTSIDE, False)
        self.lamps_below = [self.quad(*((x, BASE + ground + 4.66, z) for x, z in box(u, 0, 1.6, .3)), GLOW, LAMP) for u in (-6, 0, 6)]

    # ------------------------------------------------------------- parked cars
    def parking(self):
        """Lines between the places along the parapets, and some of the cars that stand there: x, y, z, direction."""
        def lines(first, last, height, code, free=lambda a: False):
            for a in range(first, last + 1, STEP):
                if not free(a) or not free(a - STEP):
                    self.stripe(a, 28.0, EDGE - .55, height(a), code)
                if a == last or free(a):
                    continue
                self.quad(self.at(a, 27.94, height(a)), self.at(a + STEP, 27.94, height(a + STEP)), self.at(a + STEP, 28.06, height(a + STEP)), self.at(a, 28.06, height(a)), YELLOW, code)
                if self.luck.random() < .42:
                    turned = self.luck.random() < .35
                    m = a + STEP / 2
                    x, z = on(m, 30.15)
                    self.places.append((round(x, 2), round(BASE + (height(a) + height(a + STEP)) / 2, 2), round(z, 2), round(math.atan2(math.sin(math.radians(m)), -math.cos(math.radians(m))) + math.pi * turned, 3)))
        for half in (0, 1):
            for j in range(1, STOREYS - 1):
                near = lambda a: (half, j) == GATE[:2] and GATE[2] - 12 < a < GATE[3] + 10
                lines(180 * half + 5, 180 * half + 175, lambda a: level(half, j, a), LINE_INSIDE, near)
        lines(50, 170, lambda a: 0, LINE_INSIDE)
        lines(190, 335, lambda a: 0, LINE_INSIDE)
        lines(40, 175, lambda a: ROOF, LINE); lines(185, 345, lambda a: ROOF, LINE)
        for half in (0, 1):   # and a broken line in the middle of the ramps
            for j in range(STOREYS):
                for a in range(180 * half, 180 * half + 180, 2 * STEP):
                    va, vb = level(half, j, a), level(half, j, a + STEP)
                    self.quad(self.at(a, 14.44, va), self.at(a + STEP, 14.44, vb), self.at(a + STEP, 14.56, vb), self.at(a, 14.56, va), WHITE, LINE_INSIDE)

    def stripe(self, a, r0, r1, v, code):
        x, z = on(a, 1)
        ox, oz = (z - Z) * .06, -(x - X) * .06
        (x0, z0), (x1, z1), y = on(a, r0), on(a, r1), BASE + v
        self.quad((x0 - ox, y, z0 - oz), (x1 - ox, y, z1 - oz), (x1 + ox, y, z1 + oz), (x0 + ox, y, z0 + oz), WHITE, code)

    # ------------------------------------------------------------- for the way there
    def streets(self):
        """Points and pieces of road for the GPS."""
        def node(x, z, y):
            self.nodes.append((round(x, 2), round(z, 2), y - self.ground(x, z)))
            return len(self.nodes) - 1
        inside = lambda a, r, v: node(*on(a, r), BASE + v)
        def join(points, half):
            self.edges += [(a, b, half) for a, b in zip(points, points[1:])]
        around = lambda v: [inside(a, 23.5, v) for a in range(0, 360, 15)]
        ground, roof = around(0), around(ROOF)
        for ring in (ground, roof):
            join(ring + ring[:1], 4.2)
        def height(way):   # of a ramp after so many degrees
            half, j = way // 180 % 2, way // 180
            return level(half, j, way % 360 if way % 360 or not half else 360)
        self.ways = []
        for turn in (0, 180):
            line = {way: inside(way + turn, 14.5, height(way)) for way in range(45, 1230, 15)}
            self.ways.append(line)
            up = [ground[(1 + turn // 15) % 24], inside(24 + turn, 18.8, 0), inside(36 + turn, 15.3, 0)]
            down = [inside(1224 + turn, 15.3, ROOF), inside(1236 + turn, 18.8, ROOF), roof[(1245 + turn) // 15 % 24]]
            join(up + list(line.values()) + down, 4)
        self.doors = [(at, ground[a // 15]) for at, a in STREETS]   # to be joined to the streets of the map
        half, j, a, b = GATE
        v = lambda k: level(half, j, k)
        gate = inside((a + b) / 2, 27.5, v((a + b) / 2))
        deck = [node(*p) for p in self.deck[::3]] + [node(*self.deck[-1])]
        self.upper = RAMP[0], deck[0]
        join([*deck, gate], 2.5)
        ramp = self.ways[0]   # storeys of the first ramp: even ones in the west, odd ones in the east
        assert (half + j) % 2 == 0
        join([gate, inside(238, 20.5, v(238)), inside(247, 16, v(247)), ramp[540 + 75]], 2.5)
        join([gate, inside(211, 20.5, v(211)), inside(202, 16, v(202)), ramp[540 + 15]], 2.5)

    def join(self, net, nodes, edges):
        """The streets of the map with these added to them."""
        tags = {'highway': 'service', 'car_park': NAME}
        for own, value in ((net.tags, tags), (net.names, NAME), (net.ids, 0), (net.halves, None), (net.wide, None)):
            own.append(value)
        def street(x, z):
            n = min(range(len(nodes)), key=lambda i: math.dist(nodes[i][:2], (x, z)))
            assert math.dist(nodes[n][:2], (x, z)) < 2, (x, z, nodes[n])
            return n
        first = len(nodes)
        def covered(a, b):
            ends = [self.nodes[n] for n in (a, b)]
            r = [math.dist(p[:2], (X, Z)) for p in ends]
            low = min(self.ground(*p[:2]) + p[2] for p in ends) < BASE + ROOF - 2
            return max(r) < OUT and low or max(r) < LANE + .3
        inside = [(a + first, b + first, Floor(half, len(net.tags) - 1, covered(a, b))) for a, b, half in self.edges]
        for at, n, half in [(street(*p), n, 3.5) for p, n in self.doors] + [(street(*self.upper[0]), self.upper[1], 2.5)]:
            inside.append((at, n + first, Floor(half, len(net.tags) - 1, False)))
        return [*nodes, *self.nodes], [*edges, *inside]

    def about(self):
        """For the game: see carPark in src/city/tileFormat.ts."""
        return {'name': NAME, 'x': X, 'z': Z, 'radius': OUT, 'floor': BASE, 'roof': BASE + ROOF, 'places': self.places}

    def stop(self):
        """Where packages go: the place to stop, and the door."""
        (x, z), (u, w) = on(*STOP), on(*DOOR)
        return [round(v, 2) for v in (x, BASE + ROOF, z, u, w)]


def silo():
    """The stair tower: blank concrete, with one row of windows from bottom to top."""
    m = Model('silo auto', (X, Z), (X + 1, Z), '#bdb7aa')
    m.base, m.low, high = BASE, -1.5, 28.0
    turn = sum(a[0] * b[1] - a[1] * b[0] for a, b in zip(TOWER, TOWER[1:] + TOWER[:1]))
    outline = [m.local(*p) for p in (TOWER if turn < 0 else TOWER[::-1])]
    for s in m.sides(outline):
        middle = m.world(*((a + b) / 2 for a, b in zip(s.a, s.b)))
        street = math.dist(middle, (2456.2, 1122.3)) < 1
        s.panel(0, s.long, m.low, high, m.stone)
        for v in range(1, 8):   # joints between the storeys
            s.panel(.1, s.long - .1, v * STOREY - .06, v * STOREY + .06, '#9d978a', .02, FLOODLIT + 1)
        if street:   # beside the round building
            for v in range(8):
                a, b = s.long - 4.9, s.long - .7
                s.block(a - .15, b + .15, v * STOREY + .25, v * STOREY + 3.3, .12, '#d9d5ca')
                s.panel(a, b, v * STOREY + .4, v * STOREY + 1.3, '#8fb0c4', .14)
                s.glazing(a, b, v * STOREY + 1.4, v * STOREY + 3.1, 3, 1, .16, .1)
    m.moulding(outline, [(high - .5, 0), (high - .5, .12), (high + .5, .12), (high + .5, -.3), (high, -.3)], None, False)
    m.cap(outline, high, '#9a958a', UNLIT)
    cu, cw = (sum(p[k] for p in outline) / len(outline) for k in (0, 1))
    m.prism([(cu + (u - cu) * .4, cw + (w - cw) * .4) for u, w in outline], high, high + 2.4)
    # the green strip under the edge of the roof
    ring = [(math.sin(math.radians(a)) * -(OUT - .05), math.cos(math.radians(a)) * (OUT - .05)) for a in range(360, 0, -STEP)]
    for k, s in enumerate(m.sides(ring)):
        s.panel(0, s.long, ROOF - BEAM - 1.5, ROOF - BEAM + .05, GREEN)
        s.panel(-.06, .06, ROOF - BEAM - 1.5, ROOF - BEAM, '#a9c9ad', .04, FLOODLIT + 1)
    m.solid(outline, high)
    m.over = [[m.local(*on(a, OUT)) for a in range(0, 360, 15)]]
    return m


LANDMARKS = [silo]


if __name__ == '__main__':
    import sys
    import numpy as np
    city = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'city')
    with open(os.path.join(city, 'manifest.json'), encoding='utf8') as f:
        about = json.load(f)
    x0, z0, x1, z1 = about['bounds']
    g = about['terrainGrid']
    h = np.fromfile(os.path.join(city, 'terrain.bin'), np.int16).reshape(int((z1 - z0) / g) + 1, -1) * .02
    def ground(x, z):
        u, v = (x - x0) / g, (z - z0) / g
        c, r = int(u), int(v)
        u, v = u - c, v - r
        a, b, d, e = h[r, c], h[r, c + 1], h[r + 1, c + 1], h[r + 1, c]
        return float(a + (b - a) * u + (d - b) * v if u > v else a + (d - e) * u + (e - a) * v)
    p, m = CarPark(ground), silo()
    with open(sys.argv[1], 'w', encoding='utf8') as f:
        json.dump({'shapes': [[[round(v, 3) for q in t for v in q], c, k] for t, c, k in p.shapes] + [[[round(v, 3) for q in t for v in q], c, k] for t, c, k in m.shapes(BASE)],
                   'solid': len(p.shapes), 'holes': p.holes, 'nodes': p.nodes, 'edges': p.edges, 'doors': p.doors, 'upper': p.upper, 'places': p.places, 'stop': p.stop(), 'tower': TOWER, 'shade': p.shade}, f)
    print('triangles', len(p.shapes), len(m.tris), 'nodes', len(p.nodes), 'edges', len(p.edges), 'parked', len(p.places))
