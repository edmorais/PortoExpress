"""The old centre: Ribeira and the streets around Aliados, as they were built around 1900. In the streets around it many
buildings are just as old, and with every kilometre there are fewer.

facades.py plans doors and windows for the whole city. For old buildings it uses three more styles:

- PLASTER and TILED: narrow town houses with tall windows in granite frames, iron balconies, and walls that are painted
  or covered in glazed tiles
- GRAND: the large stone buildings of Aliados and the banks, stations and palaces, with arches on the ground floor

The game paints the walls (src/city/facades.ts). What sticks out is made here: cornices, balconies, roofs with
dormers and skylights, and domes on street corners.
"""
import math
from collections import defaultdict
import numpy as np
from more_buildings import within

PLASTER, TILED, GRAND = 7, 8, 9   # ways to paint a wall: also in facades.py and src/city/facades.ts

# Metres east and south on the map: from Miragaia up to Carlos Alberto and Trindade, along Santa Catarina
# down to Batalha and Guindais, and back along the middle of the river
ZONE = [(1080, 2010), (1300, 2030), (1470, 1950), (1560, 1700), (1660, 1530), (1800, 1370), (1980, 1230), (2010, 1150), (2330, 1150), (2470, 1290),
        (2660, 1420), (2700, 1780), (2660, 1960), (2640, 2140), (2560, 2300), (2480, 2450), (2300, 2520), (2100, 2580), (1800, 2650), (1500, 2600), (1300, 2480), (1080, 2230)]
BORDER = 70            # metres around the zone where nearly all houses are old
# Further out, a part of them is: this many right outside the border, and FALL metres further on only 37% of that.
# Houses in a row are more often old than those that stand alone, and some blocks (of BLOCK metres) more than others
SHARE, FALL, BLOCK = .62, 1150, 90
AVENUE = (2140, 1420), (2105, 1720)   # Avenida dos Aliados: its corners have domes
# The Blender map has only the tower of the City Hall. This is the outline of the rest of it, counterclockwise from above.
# The step in the front is inside the tower, and makes two walls of it that each get their own windows
CITY_HALL = [(2143.2, 1415.5), (2175.0, 1420.7), (2167.2, 1371.0), (2138.2, 1367.6), (2113.7, 1411.7), (2143.0, 1416.5)]
CITY_HALL_HEIGHT = 21

PAINTED = ['#e3b566', '#b5503a', '#e6b29a', '#a9c6d4', '#f1e4c6', '#f5f0e4', '#b9cba6', '#d98c5f', '#e9cf8e', '#8fb1c4']
GLAZED = ['#6d9cc4', '#5d9a86', '#e8cd84', '#dfe9ee', '#92483d', '#e9eee6', '#4f7fae', '#a7c08a']
STONE = ['#d6ccb8', '#e2d6bd', '#c9c1b1', '#ded0b4', '#d2c8bd']
PARTY = ['#ddd3c0', '#cfc4b2', '#e6dccb']   # side walls above the neighbours
SLATE, ZINC, COPPER, GLASS, GRANITE = '#59616e', '#a3a8a6', '#7ba596', '#a8cbd6', '#bdb3a1'
CLAY = ['#b8583a', '#a94f35', '#c0653f', '#b3603f']
DORMER = 10            # fourth colour value: a window without a balcony


def city_hall(first):
    """Corners and triangles of the City Hall, standing at height 0. first: number of its first corner."""
    n = len(CITY_HALL)
    corners = [(x, y, z) for y in (0, CITY_HALL_HEIGHT) for x, z in CITY_HALL]
    walls = [t for k in range(n) for m in [(k + 1) % n] for t in ((k, m, n + m), (k, n + m, n + k))]
    return corners, [[first + v for v in t] for t in walls + [(n, n + k, n + k + 1) for k in range(1, n - 1)]]


def inside(x, z, shape):
    """Which points are inside a shape, and how far all points are from its edge."""
    hit, near = np.zeros(len(x), bool), np.full(len(x), 1e9)
    for (ax, az), (bx, bz) in zip(shape, shape[1:] + shape[:1]):
        if az != bz:
            hit ^= ((az > z) != (bz > z)) & (x < (bx - ax) * (z - az) / (bz - az) + ax)
        t = (((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)).clip(0, 1)
        near = np.minimum(near, np.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az)))
    return hit, near


def outlines(tris):
    """The outline of a flat roof, counterclockwise from above, then those of its courtyards, clockwise. Without points in
    the middle of a side. None if it touches itself."""
    after = {}
    edges = {(t[k], t[(k + 1) % 3]) for t in tris for k in range(3)}
    for a, b in edges:
        if (b, a) not in edges:
            if a in after:
                return None
            after[a] = b
    loops = []
    while after:
        start = at = next(iter(after))
        loop = []
        while at in after:
            loop.append(at)
            at = after.pop(at)
        if at != start:
            return None
        loops.append(loop)
    size = [sum(a[0] * b[1] - a[1] * b[0] for a, b in zip(l, l[1:] + l[:1])) for l in loops]
    if not loops or min(map(len, loops)) < 3:
        return None
    order = sorted(range(len(loops)), key=lambda i: -abs(size[i]))
    if size[order[0]] > 0:
        loops, size = [l[::-1] for l in loops], [-v for v in size]
    if any(size[i] < 0 for i in order[1:]):
        return None   # more than one roof
    return [straight(loops[i]) for i in order]


def straight(loop):
    """Leaves out points on a straight line, and very short sides."""
    k = 0
    while k < len(loop) and len(loop) > 3:
        (ax, az), (bx, bz), (cx, cz) = loop[k - 1], loop[k], loop[(k + 1) % len(loop)]
        u, v = math.hypot(bx - ax, bz - az), math.hypot(cx - bx, cz - bz)
        if u < .12 or abs((bx - ax) * (cz - bz) - (bz - az) * (cx - bx)) < .035 * u * v:
            loop.pop(k); k = max(0, k - 1)
        else:
            k += 1
    return loop


def joined(loop, holes):
    """An outline with its courtyards as one line, which runs to each courtyard and back. None if there is no way."""
    for h in holes:
        others = [loop, *holes]
        ways = sorted((math.dist(p, q), i, j) for i, p in enumerate(loop) for j, q in enumerate(h))
        for _, i, j in ways[:60]:
            p, q = loop[i], h[j]
            if not any(crosses(p, q, a, b) for l in others for a, b in zip(l, l[1:] + l[:1])):
                loop = loop[:i + 1] + h[j:] + h[:j + 1] + loop[i:]
                break
        else:
            return None
    return loop


def moved(loop, off):
    """The corners of an outline after each side has moved outwards by its own distance. None if that is not possible."""
    n, out = len(loop), []
    normal = []
    for a, b in zip(loop, loop[1:] + loop[:1]):
        d = math.dist(a, b)
        normal.append((-(b[1] - a[1]) / d, (b[0] - a[0]) / d))
    for k in range(n):
        (ax, az), (bx, bz), p, q = normal[k - 1], normal[k], off[k - 1], off[k]
        det = ax * bz - az * bx
        if abs(det) < .15:
            if abs(p - q) > 1e-6:
                return None
            out.append((loop[k][0] + bx * q, loop[k][1] + bz * q))
        else:
            x, z = (p * bz - q * az) / det, (q * ax - p * bx) / det
            if math.hypot(x, z) > 3 * max(abs(p), abs(q)):
                return None   # a very sharp corner
            out.append((loop[k][0] + x, loop[k][1] + z))
    return out


def crosses(a, b, c, d):
    side = lambda p, q, r: (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
    return side(a, b, c) * side(a, b, d) < 0 and side(c, d, a) * side(c, d, b) < 0


def sound(before, after):
    """Whether all sides still run the same way after they moved, and do not cross each other."""
    n = len(before)
    for k in range(n):
        a, b, c, d = before[k], before[(k + 1) % n], after[k], after[(k + 1) % n]
        if (b[0] - a[0]) * (d[0] - c[0]) + (b[1] - a[1]) * (d[1] - c[1]) < .35 * math.dist(a, b):
            return False
    return not any(crosses(after[i], after[(i + 1) % n], after[j], after[(j + 1) % n]) for i in range(n) for j in range(i + 2, n) if (j + 1) % n != i)


def triangles(loop):
    """Cuts a counterclockwise outline into triangles."""
    p, out = list(loop), []
    turn = lambda a, b, c: (b[1] - a[1]) * (c[0] - b[0]) - (b[0] - a[0]) * (c[1] - b[1])   # positive for corners that stick out
    while len(p) > 3:
        for k in range(len(p)):
            a, b, c = p[k - 1], p[k], p[(k + 1) % len(p)]
            if turn(a, b, c) > 1e-9 and not any(q not in (a, b, c) and turn(a, b, q) >= 0 and turn(b, c, q) >= 0 and turn(c, a, q) >= 0 for q in p):
                out.append((a, b, c)); p.pop(k)
                break
        else:
            return None
    return out + [tuple(p)]


class OldTown:
    """The part of Facades (see facades.py) for the old centre."""

    def old_centre(self):
        """Which buildings are old, and which of the styles each has."""
        n = len(self.area)
        self.fate = np.random.default_rng(1896).random((n, 10))
        x, z = self.middle.T
        hit, away = inside(x, z, ZONE)
        some = np.isin(self.kind, ('house', 'block', 'hall')) & (self.area > 1)
        self.centre = (hit | (away < BORDER * (1 - self.fate[:, 0]) * .9)) & some
        # around the centre
        blocks = np.random.default_rng(1909).random((512, 512))[tuple(np.floor(self.middle / BLOCK).astype(int).T % 512)]
        fits = np.where(self.kind == 'house', np.where(self.old, 1.25, .6), np.where((self.kind == 'block') & (self.storeys <= 5), .5, 0))
        chance = SHARE * np.exp(-(away - BORDER).clip(0) / FALL) * fits * (.35 + 1.3 * blocks)
        self.centre |= some & (np.random.default_rng(1911).random(n) < chance)
        _, avenue = inside(x, z, list(AVENUE))
        self.near_avenue = avenue < 120
        wide = np.where(self.front >= 0, (self.end - self.start)[self.front], 0)
        big = (self.kind == 'block') & ((self.area > 300) | (wide > 15)) | (self.kind == 'hall') | (self.area > 420)
        self.grand = self.centre & (big | self.near_avenue & (self.storeys >= 4) & (self.fate[:, 1] < .75))
        high = self.peak - self.floor
        self.tower = self.centre & (hit | (away < BORDER)) & (high > 28) & (high > 2.5 * np.sqrt(self.area)) & (self.area < 400)
        self.grand |= self.tower
        self.glazed = self.centre & ~self.grand & (self.fate[:, 1] < .42)
        away = np.hypot(*(self.middle - np.mean(CITY_HALL, 0)).T)
        self.hall = int(np.argmin(np.where(self.area > 1000, away, 1e9)))
        if away[self.hall] < 15:
            self.fate[self.hall, 5:8] = 0   # with a slate roof and dormers
        away = np.where(self.tower, np.hypot(*(self.middle - np.array(CITY_HALL[0])).T), 1e9)
        self.clock_tower = int(np.argmin(away)) if away.min() < 15 else -1
        house = self.centre & ~self.grand
        self.old[self.centre] = True
        self.kind[house] = 'house'
        near = np.where(self.front >= 0, self.street[self.front], 99)
        busy = np.where(self.grand | self.near_avenue, .75, .42)
        self.shop[self.centre] = ((near < 9) & (self.fate[:, 9] < busy) & (self.storeys >= 2))[self.centre]
        self.shop[self.hall] = False
        # walls and roofs
        pick = lambda which, names, luck: np.array([self.linear(h) for h in names], np.uint8)[(luck[which] * len(names)).astype(int)]
        colour = np.zeros((n, 3), np.uint8)
        colour[self.centre] = pick(self.centre, PAINTED, self.fate[:, 2])
        colour[self.glazed] = pick(self.glazed, GLAZED, self.fate[:, 2])
        colour[self.grand] = pick(self.grand, STONE, self.fate[:, 2])
        own = self.owner[self.tri]
        hit = self.centre[own]
        self.colours[self.tri[hit], :3] = colour[own[hit]]
        clay = np.zeros((n, 3), np.uint8); clay[self.centre] = pick(self.centre, CLAY, self.fate[:, 3])
        hit = np.flatnonzero(~self.is_wall & self.centre[self.owner])
        self.colours[hit, :3] = clay[self.owner[hit]]
        self.colours[~self.is_wall & (self.owner == self.clock_tower), :3] = self.linear(COPPER)
        self.colours[np.isin(self.owner, self.forts), :3] = self.linear(GRANITE)

    def old_style(self, o):
        return GRAND if self.grand[o] else TILED if self.glazed[o] else PLASTER

    def paint_party_walls(self, blank):
        """Side walls without windows are plain, also on houses with tiles or a stone front."""
        own = self.owner[self.tri]
        hit = (self.glazed | self.grand)[own] & (self.grid[self.wall, 3] == blank) & (self.street[self.wall] > 14)
        paint = np.array([self.linear(h) for h in PARTY], np.uint8)
        self.colours[self.tri[hit], :3] = paint[(self.fate[own[hit], 4] * len(PARTY)).astype(int)]

    # -------------------------------------------------------------- shapes
    def tint(self, colour, o, code=None):
        """A colour with the number that every building has, which decides about small things like curtains."""
        return np.append(np.array(self.linear(colour), np.uint8), self.colours[self.wall_colour(o)][3] if code is None else code)

    def facing(self, points, towards, colour, source, code=None):
        """A flat shape that shows on the side of a direction, whatever the order of its points."""
        a, b, c = (np.array(points[k]) for k in (0, 1, 2))
        if np.cross(b - a, c - a) @ np.array(towards) < 0:
            points = points[::-1]
            code = code and (code[0][::-1], *code[1:])
        self.add(points, colour, source, code)

    def ledge(self, loop, off, low, high, colour, source):
        """A band of stone around a building, on the sides that have a distance in off."""
        outer = moved(loop, off)
        if not outer:
            return False
        n = len(loop)
        p = lambda q, y: (q[0], y, q[1])
        for k in range(n):
            if not off[k]:
                continue
            m = (k + 1) % n
            a, b, c, d = loop[k], loop[m], outer[m], outer[k]
            self.add((p(d, low), p(c, low), p(c, high), p(d, high)), colour, source)
            self.add((p(d, low), p(a, low), p(b, low), p(c, low)), colour, source)
            self.add((p(a, high), p(d, high), p(c, high), p(b, high)), colour, source)
            if not off[k - 1]:
                self.add((p(a, low), p(d, low), p(d, high), p(a, high)), colour, source)
            if not off[m]:
                self.add((p(c, low), p(b, low), p(b, high), p(c, high)), colour, source)
        return True

    def slopes(self, loop, closed, y, inset, rise, eaves, colours, source, holes=()):
        """A roof that rises from all free sides and is level in the middle. Sides that touch a neighbour or a courtyard go
        straight up."""
        slope, flat, wall, soffit = colours
        if all(closed):
            return None
        for k in (1, .7, .45):
            inner = moved(loop, [0 if c else -inset * k for c in closed])
            if inner and sound(loop, inner) and all(within(*p, [inner]) for h in holes for p in h):
                break
        else:
            return None
        whole = joined(inner, list(holes)) if holes else inner
        top = whole and triangles(whole)
        outer = moved(loop, [0 if c else eaves for c in closed]) if eaves else loop
        if not top or not outer:
            return None
        rise *= k
        n, high, low = len(loop), y + rise, y - eaves * rise / (inset * k)
        for i in range(n):
            j = (i + 1) % n
            a, b = inner[i], inner[j]
            # a corner between a free side and a closed one lies on the closed one
            c, d = ((outer[i], low), (outer[j], low)) if not closed[i] else ((loop[i], y), (loop[j], y))
            self.add(((c[0][0], c[1], c[0][1]), (d[0][0], d[1], d[0][1]), (b[0], high, b[1]), (a[0], high, a[1])), wall if closed[i] else slope, source)
            if eaves and not closed[i]:
                self.add(((outer[i][0], low, outer[i][1]), (loop[i][0], low, loop[i][1]), (loop[j][0], low, loop[j][1]), (outer[j][0], low, outer[j][1])), soffit, source)
        for t in top:
            self.add([(x, high, z) for x, z in t], flat, source)
        for h in holes:
            for a, b in zip(h, h[1:] + h[:1]):
                self.add(((a[0], y, a[1]), (b[0], y, b[1]), (b[0], high, b[1]), (a[0], high, a[1])), wall, source)
        return inner, high, k

    def dormer(self, corner, along, out, u, front, wide, low, high, back, colours, source):
        """A small window in a roof. u: how far along the side, front: how far behind the wall, back: how far behind the
        wall the roof is as high as a height."""
        wall, roof = colours
        p = lambda s, i, y: (corner[0] + along[0] * s - out[0] * i, y, corner[1] + along[1] * s - out[1] * i)
        a, b, peak = u - wide / 2, u + wide / 2, high + wide * .32
        cells = round(wide / .05)
        code = lambda *us: (us, (cells, 1, 1, 0), (255, 0, 0, 0), (low - .72, high - low + .72, low - 9, low - 9))
        self.add((p(a, front, low), p(b, front, low), p(b, front, high), p(a, front, high)), wall, source, code(0, wide, wide, 0))
        self.add((p(a, front, high), p(b, front, high), p(u, front, peak)), wall, source)
        o = (out[0], 0, out[1]); s = (along[0], 0, along[1])
        self.facing((p(a, front, low), p(a, front, high), p(a, back(high), high)), (-s[0], 0, -s[2]), wall, source)
        self.facing((p(b, front, low), p(b, front, high), p(b, back(high), high)), s, wall, source)
        for e, side in ((a - .12, -1), (b + .12, 1)):
            y = high - .08
            self.facing((p(e, front - .18, y), p(u, front - .18, peak + .02), p(u, back(peak), peak + .02), p(e, back(y), y)), (s[0] * side + o[0] * .01, 1, s[2] * side), roof, source)
        self.counts['dormers'] += 1

    def skylight(self, x, z, u, v, low, high, source, o):
        """A lantern of glass over the stairs, as old houses in Porto have."""
        glass, frame = self.tint(GLASS, o), self.tint('#e9e4d6', o)
        self.pillar((x, z), u, v, low, high, glass, source, top=False)
        c = [(x + a * u[0] * 1.18 + b * v[0] * 1.18, high, z + a * u[1] * 1.18 + b * v[1] * 1.18) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        for a, b in zip(c, c[1:] + c[:1]):
            m = ((a[0] + b[0]) / 2 - x, 1.0, (a[2] + b[2]) / 2 - z)
            self.facing((a, b, (x, high + .55, z)), m, glass, source)
        self.add([(p[0], high, p[2]) for p in (c if u[0] * v[1] - u[1] * v[0] > 0 else c[::-1])], frame, source)
        self.counts['skylights'] += 1

    def dome(self, x, z, turn, radius, y, o, source):
        """A round tower on a street corner, with windows, a dome and a spire."""
        wall, stone = self.colours[self.wall_colour(o)].copy(), self.tint('#e6dcc6', o)
        wall[3] = DORMER
        cover = self.tint(COPPER if self.fate[o, 6] < .55 else SLATE, o)
        tall = 3.0
        rings = [(y - .4, radius, None), (y + tall, radius, wall), (y + tall, radius + .32, stone), (y + tall + .35, radius + .32, stone), (y + tall + .35, radius * .98, stone),
                 (y + tall + radius * .62, radius * .86, cover), (y + tall + radius * 1.05, radius * .52, cover), (y + tall + radius * 1.25, radius * .16, cover), (y + tall + radius * 1.25 + 1.5, .03, cover)]
        at = lambda h, r, k: (x + math.cos(turn + k * math.pi / 4) * r, h, z - math.sin(turn + k * math.pi / 4) * r)
        side = 2 * radius * math.sin(math.pi / 8)
        code = (0, side, side, 0), (round(side / .05), 1, 1, 0), (255, 0, 0, 0), (y - .3, 3.0, y - 9, y - 9)
        for (h0, r0, _), (h1, r1, colour) in zip(rings, rings[1:]):
            for k in range(8):
                self.add((at(h0, r0, k), at(h0, r0, k + 1), at(h1, r1, k + 1), at(h1, r1, k)), colour, source, code if colour is wall else None)
        self.counts['domes'] += 1

    # -------------------------------------------------------------- what every old building gets
    def on_street(self, points, normals):
        """Whether there is a street within 14 m of points (n,2), with nothing in between."""
        x0, z0, _, _ = self.bounds
        found, clear = np.zeros(len(points), bool), np.ones(len(points), bool)
        for s in range(1, 15, 2):
            x, z = (points + normals * s).T
            clear &= found | (self.roofs_at(x, z) <= self.terrain.many(x, z) + 1.5)
            found |= clear & (self.road[(z - z0).astype(int).clip(0, self.road.shape[0] - 1), (x - x0).astype(int).clip(0, self.road.shape[1] - 1)] > 0)
        return found

    def old_roofs(self, of, high, raised):
        """Cornices for all old buildings with a level roof, and roofs for those that facades.py gave none.
        of: the triangles of the roof of every building, high: its height."""
        f, found = self.faces, []
        for o, tris in of.items():
            if not self.centre[o]:
                continue
            loops = outlines([[(round(x, 2), round(z, 2)) for x, _, z in f[i].tolist()] for i in tris])
            if loops and self.area[o] > 18 and high[o] - self.floor[o] > 2.6:
                found.append((o, tris, loops, float(high[o])))
        # which sides touch a neighbour of the same height or higher, and which are on a street
        spots, under, normals, first = [], [], [], [0]
        for _, _, (loop, *_), y in found:
            for a, b in zip(loop, loop[1:] + loop[:1]):
                d = math.dist(a, b)
                nx, nz = -(b[1] - a[1]) / d, (b[0] - a[0]) / d
                spots += [(a[0] + (b[0] - a[0]) * t + nx * .8, a[1] + (b[1] - a[1]) * t + nz * .8, y) for t in (.25, .5, .75)]
                under.append(((a[0] + b[0]) / 2 - nx * .4, (a[1] + b[1]) / 2 - nz * .4, y + .5))
                normals.append((nx, nz))
            first.append(len(spots) // 3)
        q = np.array(spots).reshape(-1, 3)
        taken = ((self.roofs_at(q[:, 0], q[:, 1]) > q[:, 2] - .8).reshape(-1, 3).sum(1) >= 2).tolist()
        q = np.array(under).reshape(-1, 3)
        covered = (self.roofs_at(q[:, 0], q[:, 1]) > q[:, 2]).tolist()   # a part of it is inside a taller building
        normals = np.array(normals).reshape(-1, 2)
        street = self.on_street(q[:, :2] + normals * .4, normals).tolist()
        for (o, tris, loops, y), start in zip(found, first):
            sides = slice(start, start + len(loops[0]))
            if sum(covered[sides]) > (0 if self.area[o] < 400 else .34 * len(loops[0])) and o != self.hall:
                continue
            self.finish(o, tris, loops, taken[sides], street[sides], y, raised(*self.middle[o].tolist()))
        if self.clock_tower >= 0:
            self.clocks(self.clock_tower)

    def clocks(self, o):
        """A clock near the top of each side of a tower, at five to twelve."""
        rim, face, black = (self.tint(c, o) for c in ('#8f8672', '#f6f0dc', '#23262b'))
        for w in np.flatnonzero((self.wall_owner == o) & (self.end - self.start > 6)).tolist():
            tris = self.tri[self.wall == w]
            q, i = self.faces[tris].reshape(-1, 3), int(tris[0])
            (x, _, z), y = ((q.min(0) + q.max(0)) / 2).tolist(), float(q[:, 1].max()) - 4.6
            nx, nz = self.out[w].tolist()
            at = lambda u, v, off: (x + nz * u + nx * off, y + v, z - nx * u + nz * off)   # u to the right, for who looks at it
            ring = lambda r, off: [at(math.cos(a) * r, math.sin(a) * r, off) for a in (k * math.pi / 8 for k in range(16))]
            low, high = ring(2.6, 0), ring(2.6, .35)
            for k in range(16):
                self.add((low[k - 1], low[k], high[k], high[k - 1]), rim, i)
            self.add(high, rim, i)
            self.add(ring(2.2, .45), face, i)
            for turn, long, wide in ((math.pi / 6, 1.75, .13), (math.pi / 72, 1.2, .18)):
                c, s = math.cos(turn), math.sin(turn)
                self.add([at(c * u - s * v, s * u + c * v, .55) for u, v in ((-wide, -.3), (wide, -.3), (wide, long), (-wide, long))], black, i)

    def finish(self, o, tris, loops, closed, street, y, under_road):
        loop, *holes = loops
        n, luck, grand, source = len(loop), self.fate[o], self.grand[o], tris[0]
        length = [math.dist(loop[k], loop[(k + 1) % n]) for k in range(n)]
        along = [((loop[(k + 1) % n][0] - loop[k][0]) / length[k], (loop[(k + 1) % n][1] - loop[k][1]) / length[k]) for k in range(n)]
        out = [(-a[1], a[0]) for a in along]
        street = [street[k] and not closed[k] and length[k] > 2 for k in range(n)]
        storeys = self.storeys[o]
        stone = self.tint('#e6dcc6' if grand else GRANITE, o)
        wall = self.colours[self.wall_colour(o)]
        tiled = not self.kept[tris[0]]   # has a tiled roof with eaves already
        self.detail = True
        # the cornice, thinner where eaves are above it
        deep, top = (.5, 0) if grand and storeys > 2 else (.3, 0) if not tiled else (.22, .2)
        if storeys > 1 and any(street):
            off = [deep if s else 0 for s in street]
            if self.ledge(loop, off, y - top - (.5 if grand else .32), y - top, stone, source):
                self.counts['cornices'] += 1
                if grand and storeys > 2:
                    self.ledge(loop, [.25 if s else 0 for s in street], y - .85, y - .5, stone, source)
        self.detail = False
        if tiled:
            self.roof_windows(o, loop, closed, street, along, out, length, y)
            return
        if under_road or self.area[o] < 26:
            return
        plain = self.colours[tris[0]]
        done = None
        if self.tower[o]:
            self.parapet(loop, closed, y, stone, source)
            self.dome(*np.mean(loop, 0).tolist(), math.atan2(-out[0][1], out[0][0]) + math.pi / 8, min(length) * .33, y, o, source)
            return
        if grand and storeys >= 3 and luck[5] < .7:
            slate = self.tint(SLATE if luck[7] < .6 else '#a04c35', o)
            done = self.slopes(loop, closed, y, 1.25, 2.7, 0, (slate, self.tint(ZINC, o), wall, stone), source, holes)
            if done:
                self.counts['mansards'] += 1
        elif grand:
            self.parapet(loop, closed, y, stone, source)
            for h in holes:
                self.parapet(h, [False] * len(h), y, stone, source)
        else:
            done = self.slopes(loop, closed, y, 2.6, 1.35, .35, (plain, plain, wall, self.tint('#cbbfae', o)), source, holes)
            if done:
                self.counts['hipped roofs'] += 1
        if grand and storeys >= 4 and self.area[o] > 110:
            self.corner_towers(o, loop, street, along, out, length, y, source)
        if not done:
            return
        inner, high, scale = done
        self.kept[tris] = False
        self.detail = True
        if grand:
            pitch = 2.7 / 1.25
            for k in range(n):
                if street[k] and scale > .9:
                    room = length[k] - 3.4
                    count = int(room / 3.6) + 1 if room > 0 else 0
                    for i in range(count):
                        u = length[k] / 2 + (i - (count - 1) / 2) * 3.6
                        colour = wall.copy(); colour[3] = DORMER
                        self.dormer(loop[k], along[k], out[k], u, .2, 1.4, y + .35, y + 1.95, lambda h: (h - y) / pitch, (colour, slate), source)
        elif luck[6] < .4:
            x, z = np.mean(inner, 0).tolist()
            if inside(np.array([x]), np.array([z]), inner)[0][0] and inside(np.array([x]), np.array([z]), inner)[1][0] > 1.1:
                a = along[int(np.argmax(length))]
                self.skylight(x, z, (a[0] * .8, a[1] * .8), (-a[1] * .55, a[0] * .55), high - .1, high + .75, source, o)
        self.detail = False

    def parapet(self, loop, closed, y, stone, source):
        """A low wall around a flat roof."""
        inner = moved(loop, [0 if c else -.35 for c in closed])
        if not inner or not sound(loop, inner):
            return
        n, high = len(loop), y + .8
        for k in range(n):
            if closed[k]:
                continue
            m = (k + 1) % n
            a, b, c, d = loop[k], loop[m], inner[m], inner[k]
            self.add(((a[0], y, a[1]), (b[0], y, b[1]), (b[0], high, b[1]), (a[0], high, a[1])), stone, source)
            self.add(((a[0], high, a[1]), (b[0], high, b[1]), (c[0], high, c[1]), (d[0], high, d[1])), stone, source)
            self.add(((c[0], y, c[1]), (d[0], y, d[1]), (d[0], high, d[1]), (c[0], high, c[1])), stone, source)
            for p, q, s, end in ((a, d, -1, closed[k - 1]), (b, c, 1, closed[m])):
                if end:
                    t = (b[0] - a[0]) * s, 0, (b[1] - a[1]) * s
                    self.facing(((p[0], y, p[1]), (q[0], y, q[1]), (q[0], high, q[1]), (p[0], high, p[1])), t, stone, source)
        self.counts['parapets'] += 1

    def roof_windows(self, o, loop, closed, street, along, out, length, y):
        """A dormer or a skylight on a tiled roof that facades.py made."""
        ridge = self.ridges.get(o)
        if not ridge:
            return
        r1, r2, half, pitch, source = ridge
        luck = self.fate[o]
        self.detail = True
        wall = self.colours[self.wall_colour(o)].copy(); wall[3] = DORMER
        run = (r2[0] - r1[0], r2[2] - r1[2]); long = math.hypot(*run)
        for k, s in enumerate(street):
            # only on the slopes beside the ridge
            if s and luck[5] < .45 and long > .5 and abs(run[0] * along[k][0] + run[1] * along[k][1]) > .97 * long and length[k] > 3.6 and half * pitch > 2.2:
                self.dormer(loop[k], along[k], out[k], length[k] / 2, .55, min(1.7, length[k] * .35), y + .55 * pitch - .08, y + .55 * pitch + 1.3, lambda h: min((h - y) / pitch, half), (wall, self.colours[self.new_roof(o)]), source)
                break
        else:
            if luck[6] < .3 and long > 2:
                x, z = (r1[0] + r2[0]) / 2, (r1[2] + r2[2]) / 2
                a = run[0] / long, run[1] / long
                self.skylight(x, z, (a[0] * .8, a[1] * .8), (-a[1] * .55, a[0] * .55), r1[1] - .5, r1[1] + .65, source, o)
        self.detail = False

    def new_roof(self, o):
        """A triangle with the colour of the roof of a building."""
        return self.ridges[o][4]

    def corner_towers(self, o, loop, street, along, out, length, y, source):
        """Domes where two streets meet, most of them around Aliados."""
        if self.fate[o, 8] > (.85 if self.near_avenue[o] else .3):
            return
        n, best = len(loop), None
        for k in range(n):
            j = k - 1
            turn = lambda a, b: along[a][1] * along[b][0] - along[a][0] * along[b][1]   # positive for corners that stick out
            if street[j] and street[k] and turn(j, k) > .7 and min(length[j], length[k]) > 7:
                r = min(2.6, min(length[j], length[k]) * .24)
                x, z = (loop[k][i] - (out[j][i] + out[k][i]) * (r * .8) for i in (0, 1))
                best = max(best or (0,), (min(length[j], length[k]), x, z, r, out[k]))
            m = (k + 1) % n
            if street[k] and 2.2 < length[k] < 8 and turn(j, k) > .35 and turn(k, m) > .35 and min(length[j], length[m]) > 7 and (street[j] or street[m]):   # a cut corner
                r = max(1.6, min(2.8, length[k] * .5))
                x, z = ((loop[k][i] + loop[m][i]) / 2 - out[k][i] * r * .8 for i in (0, 1))
                best = max(best or (0,), (length[j] + 50, x, z, r, out[k]))
        if best:
            _, x, z, r, normal = best
            self.dome(x, z, math.atan2(-normal[1], normal[0]) + math.pi / 8, r, y, o, source)

    def old_details(self, w, i, at, bars):
        """Balconies on one wall of an old building: long ones with a floor of stone, and railings right in front of windows."""
        cells, n, up, style = self.grid[w].tolist()
        first, rise, left, right = self.lines[w].tolist()
        if not up or w in self.hole or rise < 2.7:
            return
        bay, seed, ground = cells * .05, int(self.colours[i, 3]), max(left, right)
        out, grey = self.out[w], self.tint(GRANITE, self.wall_owner[w])
        for row in range(1, up + 1):
            y = first + (row - 1) * rise
            kind = balcony(style, seed, row, up)
            if not kind or y < ground + 2.4:
                continue
            if kind == 1:   # a railing in front of each window
                for k in range(n):
                    half = min(.72, bay / 2 - .05)
                    a, b = at((k + .5) * bay - half), at((k + .5) * bay + half)
                    off = (out * .14).tolist()
                    bars((a[0] + off[0], a[1] + off[1]), (b[0] + off[0], b[1] + off[1]), y + .05, y + .95)
                    self.counts['railings'] += 1
                continue
            ends = [(.06, n * bay - .06)] if kind == 3 else [((k + .5) * bay - min(.85, bay / 2 - .05), (k + .5) * bay + min(.85, bay / 2 - .05)) for k in range(n)]
            deep = tuple((out * (.75 if kind == 3 else .55)).tolist())
            for u, v in ends:
                a, b = at(u), at(v)
                self.box(a, b, deep, y - .12, y + .04, grey, i, 'flrbt')
                c, d = (b[0] + deep[0], b[1] + deep[1]), (a[0] + deep[0], a[1] + deep[1])
                for p, q in ((a, d), (d, c), (c, b)):
                    bars(p, q, y + .04, y + 1.0)
                self.counts['long balconies' if kind == 3 else 'iron balconies'] += 1


def balcony(style, seed, row, up):
    """What is in front of the windows of a floor: 0 nothing, 1 a railing, 2 a balcony for each window, 3 one long balcony.
    The same as in src/city/facades.ts."""
    if style == GRAND:
        long = seed % 2
        return (3 if long else 2) if row == 1 else (2 if long else 3) if row == up and up > 2 else 0
    kind = seed % 4
    if row == 1:
        return 3 if kind < 2 else 2 if kind == 2 else 1
    return 1 if kind else 0
