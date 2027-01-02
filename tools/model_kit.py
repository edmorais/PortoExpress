"""Shapes for the landmarks: walls with windows, cornices, columns, balustrades, roofs and domes.

A model has its own directions, seen by somebody in the street who looks at its front: u metres to the right, v metres
up, and w metres towards that person. Walls have theirs too, seen from outside: s metres to the right from the left end,
v up, and d out of the wall. landmarks.py builds with these, and the bridge of river_bridges.py borrows the light codes.

Windows are real openings with glass behind them, not pictures, so that light and ink lines treat them like everything
else. This file needs nothing from Blender.
"""
import math, random

# Fourth colour value, for the game: how a surface looks at night. See `landmark` in src/city/materials.ts
GLASS = 205        # up to 215: windows. The higher, the later in the evening the light goes on
GILDED, UNLIT, FLOODLIT, CLOCK = 220, 225, 230, 235   # GILDED: iron in golden light
FINE = 1           # added to one of these: small details, which the game leaves out further away
RAILING = 203      # thin iron bars, also in facades.py
PANE, DARK = '#4f6e7d', '#2b2f36'
WHITE, TILE_ROOF, SLATE, ZINC, COPPER, DOOR, WINE = '#f1ece0', '#c25a38', '#5a6270', '#a9b0b0', '#7db09c', '#3c5a45', '#7c2f35'
IRON = '#39424c'


def unit(a, b):
    d = math.dist(a, b)
    return (b[0] - a[0]) / d, (b[1] - a[1]) / d


def between(a, b, n):
    """The middles of n equal parts."""
    return [a + (b - a) * (k + .5) / n for k in range(n)]


def mirrored(half):
    """A whole outline from its right half, which runs from the front to the back."""
    return [(-u, w) for u, w in half[::-1] if u] + list(half)


def rectangle(u0, u1, w0, w1):
    """w0: the back, w1: the front."""
    return [(u0, w1), (u1, w1), (u1, w0), (u0, w0)]


def regular(u, w, r, n, turn=.5):
    """Corners of an even shape with n sides. turn .5: with a side to the front."""
    return [(u - r * math.sin(a), w + r * math.cos(a)) for a in (2 * math.pi * (turn - k) / n for k in range(n))]


def grown(outline, d):
    """An outline with every side moved out by d metres."""
    out = []
    for k, p in enumerate(outline):
        a, b = unit(outline[k - 1], p), unit(p, outline[(k + 1) % len(outline)])
        m, n = (-a[1], a[0]), (-b[1], b[0])
        f = d / max(.3, 1 + m[0] * n[0] + m[1] * n[1])
        out.append((p[0] + (m[0] + n[0]) * f, p[1] + (m[1] + n[1]) * f))
    return out


class Hole:
    """An opening in a wall: a window, a door, or a deep arch.

    s: its middle. v: its lower edge. top: flat, arch or round. rim: width of the frame around it. deep: how far back the glass is.
    fill: colour of what is behind it, with None for glass. bars: how many upright and level bars the glass has."""

    def __init__(self, s, v, wide, high, top='flat', rim=.25, colour=None, deep=.3, fill=None, bars=(1, 2), smooth=8, sill=True, code=None):
        self.s, self.v, self.half, self.high, self.top = s, v, wide / 2, wide if top == 'round' else high, top
        self.rim, self.colour, self.deep, self.fill, self.bars, self.smooth, self.code = rim, colour, deep, fill, bars, smooth, code
        self.sill = rim if sill else 0
        out = self.half + rim
        self.cell = s - out, s + out, v - (rim if top == 'round' else self.sill), v + self.high + rim

    def curve(self, r):
        """Points on the round part, from the right over the top to the left, and those on the straight edges around it."""
        turn, n = (2, 2 * self.smooth) if self.top == 'round' else (1, self.smooth)
        middle = self.v + self.high - self.half
        for k in range(n + 1):
            c, s = math.cos(math.pi * turn * k / n), math.sin(math.pi * turn * k / n)
            far = max(abs(c), abs(s))
            yield (self.s + r * c, middle + r * s), (self.s + r * c / far, middle + r * s / far)


class Side:
    """A straight wall of a model, from a to b (each u, w), with a on the left for somebody outside."""

    def __init__(self, model, a, b):
        self.model, self.a, self.b = model, a, b
        self.long, self.t = math.dist(a, b), unit(a, b)
        self.n = -self.t[1], self.t[0]

    def at(self, s, v, d=0.):
        return self.a[0] + self.t[0] * s + self.n[0] * d, v, self.a[1] + self.t[1] * s + self.n[1] * d

    def quad(self, p, q, r, s, colour, code=None):
        self.model.quad(self.at(*p), self.at(*q), self.at(*r), self.at(*s), colour, code)

    def tri(self, p, q, r, colour, code=None):
        self.model.tri(self.at(*p), self.at(*q), self.at(*r), colour, code)

    def panel(self, s0, s1, v0, v1, colour, d=0., code=None):
        if s1 - s0 > .004 and v1 - v0 > .004:
            self.quad((s0, v0, d), (s1, v0, d), (s1, v1, d), (s0, v1, d), colour, code)

    def wall(self, v0, v1, colour, holes=(), s0=0., s1=None, d=0.):
        """A wall between two heights, with openings."""
        s1 = self.long if s1 is None else s1
        holes = [h for h in holes if h]
        levels = sorted({v0, v1} | {min(v1, max(v0, h.cell[k])) for h in holes for k in (2, 3)})
        for a, b in zip(levels, levels[1:]):
            if b - a < .004:
                continue
            at = s0
            for h in sorted((h for h in holes if h.cell[2] < (a + b) / 2 < h.cell[3]), key=lambda h: h.s):
                self.panel(at, h.cell[0], a, b, colour, d)
                at = h.cell[1]
            self.panel(at, s1, a, b, colour, d)
        # thin strips behind the seams, which would show as dots nearby
        fine = self.model.light + FINE
        for v in levels[1:-1] if holes else ():
            at = s0
            for h in sorted((h for h in holes if h.cell[2] < v - .01 and h.cell[3] > v + .01), key=lambda h: h.s):
                self.panel(at, h.cell[0], v - .05, v + .05, colour, d - .03, fine)
                at = max(at, h.cell[1])
            self.panel(at, s1, v - .05, v + .05, colour, d - .03, fine)
        for h in holes:
            for s in h.cell[:2]:
                self.panel(s - .05, s + .05, max(v0, h.cell[2]), min(v1, h.cell[3]), colour, d - .03, fine)
            self.hole(h, colour, d)
        if holes:   # behind everything, so that rounding never leaves a gap to look through
            self.panel(s0, s1, v0, v1, colour, d - max(h.deep for h in holes) - .1)

    def hole(self, h, wall, d=0.):
        rim, s0, s1 = h.colour or self.model.stone, h.s - h.half, h.s + h.half
        code = h.code or (None if h.fill else self.model.window())
        fill, back, top = h.fill or PANE, d - h.deep, h.v + h.high
        straight = h.v if h.top == 'round' else top - (h.half if h.top == 'arch' else 0)
        edge = []   # the inner edge, which gets a reveal
        if h.top != 'round':
            for a, b in ((s0 - h.rim, s0), (s1, s1 + h.rim)):
                self.panel(a, b, h.v, straight, rim, d)
            self.panel(s0 - h.rim, s1 + h.rim, h.v - h.sill, h.v, rim, d)
            self.panel(s0, s1, h.v, straight, fill, back, code)
            edge = [(s0, straight), (s0, h.v), (s1, h.v), (s1, straight)]
        if h.top == 'flat':
            for a, b in ((s0 - h.rim, s0), (s0, s1), (s1, s1 + h.rim)):   # corners in the same places as those below, or gaps show from the street
                self.panel(a, b, top, top + h.rim, rim, d)
            edge.append(edge[0])
        else:
            inner, outer = list(h.curve(h.half)), list(h.curve(h.half + h.rim))
            middle = h.s, top - h.half
            for (p, _), (q, _), (a, e), (b, f) in zip(inner, inner[1:], outer, outer[1:]):
                if h.rim:
                    self.quad((*p, d), (*a, d), (*b, d), (*q, d), rim)
                self.quad((*a, d), (*e, d), (*f, d), (*b, d), wall)
                self.tri((*middle, back), (*p, back), (*q, back), fill, code)
            edge += [p for p, _ in inner][1 if edge else 0:]
        for p, q in zip(edge, edge[1:]):
            self.quad((*p, d), (*q, d), (*q, back), (*p, back), rim)
        if h.bars and h.top != 'round':
            wide, high = h.bars
            for s in (s0 + (s1 - s0) * k / (wide + 1) for k in range(1, wide + 1)):
                reach = math.sqrt(max(0, h.half ** 2 - (s - h.s) ** 2)) if h.top == 'arch' else 0
                self.panel(s - .05, s + .05, h.v, straight + reach, self.model.frame, back + .06, UNLIT + FINE)
            for v in (h.v + (straight - h.v) * k / (high + (h.top == 'flat')) for k in range(1, high + 1)):
                self.panel(s0, s1, v - .05, v + .05, self.model.frame, back + .06, UNLIT + FINE)

    def block(self, s0, s1, v0, v1, deep, colour=None, d=0., under=True, code=None):
        """Something that sticks out of the wall."""
        c, e = colour or self.model.stone, d + deep
        self.panel(s0, s1, v0, v1, c, e, code)
        for s in (s0, s1):
            self.quad((s, v0, d), (s, v0, e), (s, v1, e), (s, v1, d), c, code)
        self.quad((s0, v1, d), (s1, v1, d), (s1, v1, e), (s0, v1, e), c, code)
        if under:
            self.quad((s0, v0, d), (s1, v0, d), (s1, v0, e), (s0, v0, e), c, code)

    def pilasters(self, places, v0, v1, wide=.8, deep=.22, colour=None, d=0., foot=.5, head=.45):
        """Flat columns with a foot and a head."""
        for s in places:
            a, b = s - wide / 2, s + wide / 2
            self.block(a, b, v0, v1, deep, colour, d, False)
            if foot:
                self.block(a - .1, b + .1, v0, v0 + foot, deep + .1, colour, d, False)
            if head:
                self.block(a - .12, b + .12, v1 - head, v1, deep + .12, colour, d)

    def columns(self, places, v0, v1, r=.4, d=.6, colour=None, n=8):
        """Round columns in front of the wall."""
        for s in places:
            u, _, w = self.at(s, 0, d)
            t = v1 - v0
            self.model.lathe(u, w, [(v0, r * 1.35), (v0 + .04 * t, r * 1.35), (v0 + .06 * t, r), (v1 - .09 * t, r * .86), (v1 - .05 * t, r * 1.3), (v1, r * 1.35)], n, colour)

    def glazing(self, s0, s1, v0, v1, n, k, d=.1, gap=.14, frame=None, code=None):
        """A large window in front of the wall: n panes beside each other, k on top of each other. code: one light for all."""
        self.panel(s0, s1, v0, v1, frame or self.model.frame, d)
        for i in range(n):
            for j in range(k):
                a, b = s0 + (s1 - s0) * i / n, v0 + (v1 - v0) * j / k
                self.panel(a + gap, a + (s1 - s0) / n - gap, b + gap, b + (v1 - v0) / k - gap, PANE, d + .08, code or self.model.window())

    def flat_windows(self, n, v, wide, high, a=0., b=None, rim=.22, colour=None):
        """n equal windows without any depth, for walls that nobody sees from nearby."""
        for s in between(a, self.long if b is None else b, n):
            self.panel(s - wide / 2 - rim, s + wide / 2 + rim, v - rim, v + high + rim, colour or self.model.stone, .08)
            self.panel(s - wide / 2, s + wide / 2, v, v + high, PANE, .16, self.model.window())

    def pediment(self, s0, s1, v, rise, deep=.35, colour=None, field=None, d=0., thick=.35):
        """A gable: a triangle with a rim that sticks out."""
        c, m = colour or self.model.stone, (s0 + s1) / 2
        self.tri((s0, v, d), (s1, v, d), (m, v + rise, d), field or c)
        e = d + deep
        for a in (s0, s1):
            self.quad((a, v, d), (a, v, e), (m, v + rise, e), (m, v + rise, d), c)
            self.quad((a, v, e), (a, v + thick, e), (m, v + rise + thick, e), (m, v + rise, e), c)
            self.quad((a, v + thick, e), (a, v + thick, d - .3), (m, v + rise + thick, d - .3), (m, v + rise + thick, e), c)
        self.block(s0, s1, v - thick * .6, v, deep, c, d)

    def balustrade(self, s0, s1, v, high=1.05, d=0., posts=3.2, colour=None, thick=.3, gap=.55):
        """A stone railing. The small columns are flat, which nobody sees from the street."""
        n, half = max(1, round((s1 - s0) / posts)), thick / 2
        def bar(a, b, low, top, half):
            for e in (d - half, d + half):
                self.panel(a, b, low, top, colour or self.model.stone, e)
            self.quad((a, top, d - half), (b, top, d - half), (b, top, d + half), (a, top, d + half), colour or self.model.stone)
        bar(s0, s1, v, v + .16 * high, half)
        bar(s0, s1, v + .82 * high, v + high, half + .04)
        for k in range(n + 1):
            s = s0 + (s1 - s0) * k / n
            a, b = max(s0, s - .22), min(s1, s + .22)
            self.block(a, b, v, v + high * 1.08, thick + .16, colour, d - half - .08, False)
            self.panel(a, b, v, v + high * 1.08, colour or self.model.stone, d - half - .08)
            if k < n:
                m = max(1, round((s1 - s0) / n / gap) - 1)
                for t in between(s + .22, s + (s1 - s0) / n - .22, m):
                    self.panel(t - .11, t + .11, v + .16 * high, v + .82 * high, colour or self.model.stone, d, self.model.light + FINE)

    def railing(self, s0, s1, v, high=1., d=0.):
        """Thin iron bars. The game draws the bars, and needs to know how high each corner is."""
        p = [(s0, v, d), (s1, v, d), (s1, v + high, d), (s0, v + high, d)]
        for t in ((0, 1, 2), (0, 2, 3)):
            self.model.tri(*(self.at(*p[k]) for k in t), tuple('#ffffff' if k > 1 else '#000000' for k in t), RAILING)


class Slope(Side):
    """A wall that leans out by `lean` metres for each metre above the height v0."""

    def __init__(self, model, a, b, v0, lean):
        super().__init__(model, a, b)
        self.v0, self.lean = v0, lean

    def at(self, s, v, d=0.):
        return super().at(s, v, d + (v - self.v0) * self.lean)


class Model:
    """A landmark. front: the middle of its front on the map (x, z). right: another point further to the right."""

    def __init__(self, name, front, right, stone='#cdbfa6', frame='#e9e4d6'):
        self.name, self.x, self.z = name, *front
        self.r = unit(front, right)
        self.f = -self.r[1], self.r[0]
        self.stone, self.frame = stone, frame
        self.tris = []      # three points (u, v, w), colour or three colours, light code
        self.solids = []    # outline (u, w), height above the base: walls for cars, room for pavements
        self.over = []      # outlines of what hangs over the ground. Cars pass below, but nothing else may stand there
        self.yards = []     # outlines of paved ground around it. Without one, an open yard counts as a vacant lot and gets a fence
        self.gates = []     # places on the ground (u, w) that give the height of the base: usually the front door
        self.base = None    # or that height itself
        self.low = -6.      # as deep as the walls have to go
        self.light = FLOODLIT
        self.luck = random.Random(name)

    def local(self, x, z):
        a, b = x - self.x, z - self.z
        return a * self.r[0] + b * self.r[1], a * self.f[0] + b * self.f[1]

    def world(self, u, w):
        return self.x + self.r[0] * u + self.f[0] * w, self.z + self.r[1] * u + self.f[1] * w

    def window(self):
        """Light code of the next window."""
        return GLASS + self.luck.randrange(11)

    def tri(self, a, b, c, colour, code=None):
        self.tris.append(((a, b, c), colour, code or self.light))

    def quad(self, a, b, c, d, colour, code=None):
        self.tri(a, b, c, colour, code)
        self.tri(a, c, d, colour, code)

    def face(self, points, colour, code=None):
        """A flat surface with any number of corners (u, v, w), all of which its first corner can see."""
        for b, c in zip(points[1:], points[2:]):
            self.tri(points[0], b, c, colour, code)

    def sides(self, outline):
        return [Side(self, a, b) for a, b in zip(outline, outline[1:] + outline[:1])]

    def solid(self, outline, height):
        self.solids.append((outline, height))

    def cap(self, outline, v, colour, code=None):
        """A level surface."""
        for t in cut_up(outline):
            self.tri(*((u, v, w) for u, w in t), colour, code)

    def moulding(self, outline, steps, colour=None, top=True, code=None):
        """A ledge all around: each step is a height and how far it sticks out there. top: closes it back to the wall."""
        rings = [[(u, v, w) for u, w in grown(outline, d)] for v, d in list(steps) + ([(steps[-1][0], 0.)] if top else [])]
        for a, b in zip(rings, rings[1:]):
            for k in range(len(outline)):
                j = (k + 1) % len(outline)
                self.quad(a[k], a[j], b[j], b[k], colour or self.stone, code)

    def cornice(self, outline, v, high=.8, deep=.6, colour=None):
        self.moulding(outline, [(v - high, 0.), (v - high * .8, deep * .3), (v - high * .45, deep * .4), (v - high * .3, deep), (v, deep)], colour)

    def plinth(self, outline, v, deep=.15, colour=None):
        """The foot of the walls, down into the ground."""
        self.moulding(outline, [(self.low, deep), (v, deep)], colour)

    def prism(self, outline, v0, v1, colour=None, top=None, code=None):
        for s in self.sides(outline):
            s.panel(0, s.long, v0, v1, colour or self.stone, 0, code)
        self.cap(outline, v1, top or colour or self.stone, code)

    def box(self, u0, u1, v0, v1, w0, w1, colour=None, code=None):
        self.prism(rectangle(u0, u1, w0, w1), v0, v1, colour, None, code)

    def lathe(self, u, w, profile, n=8, colour=None, turn=.5, code=None):
        """A round shape: heights and radii from the bottom up."""
        rings = [[(a, v, b) for a, b in regular(u, w, max(r, .004), n, turn)] for v, r in profile]
        for a, b, (_, r), (_, q) in zip(rings, rings[1:], profile, profile[1:]):
            for k in range(n):
                j = (k + 1) % n
                if q < .01:
                    self.tri(a[k], a[j], b[k], colour or self.stone, code)
                elif r < .01:
                    self.tri(a[k], b[j], b[k], colour or self.stone, code)
                else:
                    self.quad(a[k], a[j], b[j], b[k], colour or self.stone, code)
        if profile[-1][1] > .01:
            for k in range(1, n - 1):
                self.tri(rings[-1][0], rings[-1][k], rings[-1][k + 1], colour or self.stone, code)

    def dome(self, u, w, r, v, high, n=8, colour=None, code=UNLIT, rings=4, turn=.5):
        self.lathe(u, w, [(v + high * math.sin(math.pi / 2 * k / rings), r * math.cos(math.pi / 2 * k / rings)) for k in range(rings + 1)], n, colour, turn, code)

    def roof(self, outline, v, ridge, rise, colour, over=0., code=UNLIT):
        """A roof that leans from every side to a ridge, given by one or more points (u, w), highest there."""
        edge = grown(outline, over) if over else outline
        near = [min(ridge, key=lambda r: math.dist(r, p)) for p in edge]
        for k, (p, a) in enumerate(zip(edge, near)):
            q, b = edge[(k + 1) % len(edge)], near[(k + 1) % len(edge)]
            low, high = [(p[0], v, p[1]), (q[0], v, q[1])], [(b[0], v + rise, b[1]), (a[0], v + rise, a[1])]
            if a == b:
                self.tri(*low, high[0], colour, code)
            else:
                self.quad(*low, *high, colour, code)

    def gable(self, u0, u1, w0, w1, v, rise, colour, wall, along='w', over=.3, code=UNLIT):
        """A roof with two slopes. along: the direction of its ridge."""
        corner = (lambda s, t: (s, t)) if along == 'w' else (lambda s, t: (t, s))
        a0, a1, b0, b1 = (u0, u1, w0, w1) if along == 'w' else (w0, w1, u0, u1)
        m, sink = (a0 + a1) / 2, over * rise / ((a1 - a0) / 2)
        p = lambda a, y, b: (lambda c: (c[0], y, c[1]))(corner(a, b))
        for a, k in ((a0, -1), (a1, 1)):
            self.quad(p(a + k * over, v - sink, b0), p(a + k * over, v - sink, b1), p(m, v + rise, b1), p(m, v + rise, b0), colour, code)
        for b in (b0, b1):
            self.tri(p(a0, v, b), p(a1, v, b), p(m, v + rise, b), wall)

    def battlements(self, a, b, v, high=1.1, wide=.8, thick=.5, colour=None):
        """Teeth on top of a wall from a to b."""
        s = Side(self, a, b)
        n = max(2, round(s.long / (2 * wide)))
        s.block(0, s.long, v, v + high * .45, thick, colour, -thick, False)
        for m in between(0, s.long, n):
            s.block(m - wide / 2, m + wide / 2, v + high * .45, v + high, thick, colour, -thick, False)
            s.panel(m - wide / 2, m + wide / 2, v + high * .45, v + high, colour or self.stone, -thick)
        s.panel(0, s.long, v, v + high * .45, colour or self.stone, -thick)

    def statue(self, u, w, v, high=2., colour=None):
        self.lathe(u, w, [(v + a * high, r * high) for a, r in ((0, .2), (.14, .19), (.5, .12), (.74, .16), (.81, .06), (.86, .085), (.94, .08), (1, .01))], 6, colour)

    def urn(self, u, w, v, high=1.4, colour=None):
        self.lathe(u, w, [(v + a * high, r * high) for a, r in ((0, .2), (.12, .2), (.2, .07), (.42, .21), (.58, .22), (.7, .08), (1, .01))], 6, colour)

    def cross(self, u, w, v, high=1.6, colour=None, thick=.12):
        self.box(u - thick, u + thick, v, v + high, w - thick, w + thick, colour)
        self.box(u - high * .3, u + high * .3, v + high * .58, v + high * .58 + 2 * thick, w - thick, w + thick, colour)

    def clock(self, side, s, v, r, d=.1, ring=None, hour=10.15):
        """A clock face on a wall, with two hands."""
        at = lambda a, k, e: (s + k * r * math.sin(a), v + k * r * math.cos(a), e)
        n = 16
        for k in range(n):
            a, b = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
            side.tri((s, v, d), at(a, 1, d), at(b, 1, d), '#f4f0e2', CLOCK)
            side.quad(at(a, 1, d), at(b, 1, d), at(b, 1.16, d), at(a, 1.16, d), ring or DARK)
            side.quad(at(a, 1.16, d), at(b, 1.16, d), at(b, 1.16, 0), at(a, 1.16, 0), ring or DARK)
        for turn, long, wide in ((hour / 12, .55, .09), (hour % 1, .85, .06)):
            a = 2 * math.pi * turn
            c, e = math.cos(a) * wide * r, math.sin(a) * wide * r
            x, y, _ = at(a, long, d)
            side.quad((s - c, v + e, d + .06), (s + c, v - e, d + .06), (x + c, y - e, d + .06), (x - c, y + e, d + .06), DARK, UNLIT)

    def stairs(self, u0, u1, w0, w1, v0, v1, steps=None, colour=None):
        """Steps from height v0 at w1, towards the street, up to v1 at w0. They stand on the ground."""
        n = steps or max(1, round((v1 - v0) / .32))
        for k in range(n):
            a, b = (w1 + (w0 - w1) * (k + i) / n for i in (0, 1))
            low, top = v0 + (v1 - v0) * k / n, v0 + (v1 - v0) * (k + 1) / n
            self.quad((u0, low, a), (u1, low, a), (u1, top, a), (u0, top, a), colour or self.stone)
            self.quad((u0, top, a), (u1, top, a), (u1, top, b), (u0, top, b), colour or self.stone)
            for u in (u0, u1):
                self.quad((u, self.low, a), (u, self.low, b), (u, top, b), (u, top, a), colour or self.stone)

    def shapes(self, base):
        """Triangles for the game: points on the map, colour, and light code."""
        for t, colour, code in self.tris:
            yield tuple((lambda x, z: (x, base + v, z))(*self.world(u, w)) for u, v, w in t), colour, code


def row(side, n, v, wide, high, a=0., b=None, **how):
    """n equal windows side by side."""
    return [Hole(s, v, wide, high, **how) for s in between(a, side.long if b is None else b, n)]


def crown(m, side, s, v, wide, colour=None, deep=.35):
    """A small gable above a window."""
    side.pediment(s - wide / 2, s + wide / 2, v, wide * .22, deep, colour, thick=.2)


class Lifted(Side):
    """The same wall, d metres further out."""

    def __init__(self, side, d):
        super().__init__(side.model, *(tuple(p[k] + side.n[k] * d for k in (0, 1)) for p in (side.a, side.b)))


def dormer(side, s, v, d, wide=1.3, high=1.7, colour=None, roof=SLATE):
    """A window that stands out of a sloping roof."""
    a, b, back = s - wide / 2, s + wide / 2, d - 1.8
    side.wall(v, v + high, colour or side.model.stone, [Hole(s, v + .3, wide - .5, high - .6, rim=.12, deep=.15)], a, b, d)
    for e in (a, b):
        side.quad((e, v, d), (e, v, back), (e, v + high, back), (e, v + high, d), colour or side.model.stone)
    for e, k in ((a, -.15), (b, .15)):
        side.quad((e + k, v + high - .1, d + .2), (s, v + high + .5, d + .2), (s, v + high + .5, back), (e + k, v + high - .1, back), roof, UNLIT)
    side.tri((a, v + high, d), (b, v + high, d), (s, v + high + .45, d), colour or side.model.stone)


def spokes(side, s, v, r, d, colour):
    """The stone wheel in a rose window."""
    for k in range(8):
        x, y = math.cos(math.pi * k / 4), math.sin(math.pi * k / 4)
        side.quad(*((s + a * x - b * y, v + a * y + b * x, d) for a, b in ((.4, .09), (.4, -.09), (r, -.09), (r, .09))), colour)
    side.quad(*((s + .55 * x, v + .55 * y, d + .02) for x, y in ((-1, 0), (0, -1), (1, 0), (0, 1))), colour)


def cut_up(outline):
    """Triangles that fill an outline."""
    p, out = list(outline), []
    turn = lambda a, b, c: (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])
    way = 1 if sum(a[0] * b[1] - a[1] * b[0] for a, b in zip(p, p[1:] + p[:1])) > 0 else -1
    while len(p) > 3:
        for k in range(len(p)):
            a, b, c = p[k - 1], p[k], p[(k + 1) % len(p)]
            if way * turn(a, b, c) > 1e-9 and not any(q not in (a, b, c) and min(way * turn(*e, q) for e in ((a, b), (b, c), (c, a))) >= 0 for q in p):
                out.append((a, b, c)); p.pop(k)
                break
        else:   # what is left lies on a line
            return out
    return out + [tuple(p)]
