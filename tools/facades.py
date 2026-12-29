"""Plans what every building looks like: where its doors, windows, shops and garages go.

The game paints them on the walls (src/city/facades.ts), so they cost no triangles. For that,
every corner of a wall carries the plan of its wall: how far along it is, the grid of windows, the height of the
floors, the ground in front of it, and what the ground floor is for. This file makes those plans:

- a wall that touches a neighbour has no windows, only the part that is free has them
- windows are spread evenly, so corners and roofs never cut through them
- the front door faces the street, at the height of the pavement, and where packages are delivered
- on a slope, a wall on lower ground gets more floors, and beside an opening for a road the rest of the wall is normal
- shops are on busy streets, garages and gates on wider buildings

What sticks out is real: tiled roofs on houses that the map shows with a flat one, chimneys, balconies and awnings.
Cars cannot reach any of it, so it has no part in collisions.

The old centre has styles of its own: see old_town.py.
"""
import math
from collections import defaultdict
import numpy as np
import lodges
from old_town import GRAND, PLASTER, TILED, OldTown

# ways to paint a wall: also in src/city/facades.ts
CLASSIC, MODERN, BALCONY, RIBBON, HALL, BLANK, STRIPES, PLAIN = 0, 1, 2, 3, 4, 5, 6, 255
HOME, SHOP, GARAGE, CLOSED = 0, 1, 2, 3   # the ground floor
NO_DOOR = 255
WIDTH = .05            # step for the width of the window grid
COLUMN = .75           # walls are looked at in columns of about this width
CELL = .5              # size of the squares in the map of roofs
NARROW = 1.25          # walls narrower than this stay empty
STOREY = 3.1
OLD = PLASTER, TILED, GRAND
BAY = {PLASTER: (1.9, 2.4), TILED: (1.9, 2.4), GRAND: (2.8, 3.5), CLASSIC: (2.0, 2.7), MODERN: (2.9, 3.8), BALCONY: (3.5, 4.5), RIBBON: (2.4, 3.2), HALL: (4.6, 6.0)}
CAP = {PLASTER: .5, TILED: .5, GRAND: .9, CLASSIC: .5, MODERN: .4, BALCONY: .4, RIBBON: .5, HALL: .5}
SHOPS = {'residential': .10, 'unclassified': .14, 'tertiary': .42, 'secondary': .5, 'primary': .4}
GRAVEL = ['#b9b2a6', '#a8a49c', '#c4b8a6', '#9f9c97', '#b0a590']   # flat roofs
CHALK = ['#f6f3ea', '#efe9dc', '#e2d8c5', '#f9f7f1', '#d6ccba']      # walls of small buildings that stand alone
LID = ['#dcd7cb', '#d5cebf', '#c9bfac', '#dfdcd2', '#beb4a2']        # and their roofs
FOOT, TOP, BARS = '#000000', '#ffffff', 203   # the code that tells the game to draw bars: also in src/city/tileFormat.ts. Dark corners are at the foot of a railing
EAVES = .35            # how far a tiled roof sticks out
SIGHT = 16             # a street further away than this is not in front of a building


def clusters(order, *steps):
    """Numbers groups of neighbours in a sorted list. steps: pairs of values and the largest step within a group."""
    new = np.zeros(len(order), bool); new[:1] = True
    for v, limit in steps:
        new[1:] |= np.abs(np.diff(v[order])) > limit
    out = np.empty(len(order), int); out[order] = np.cumsum(new) - 1
    return out


def rows(tris, bounds, cell):
    """Triangles (n,3,2) as rows of cells: number of the triangle, row, first and last column."""
    x, z = (tris[:, :, 0] - bounds[0]) / cell - .5, (tris[:, :, 1] - bounds[1]) / cell - .5
    first, last = np.ceil(z.min(1)).astype(int), np.floor(z.max(1)).astype(int)
    n = (last - first + 1).clip(0)
    t = np.repeat(np.arange(len(tris)), n)
    row = first[t] + np.arange(len(t)) - np.repeat(np.cumsum(n) - n, n)
    low, high = np.full(len(t), 1e9), np.full(len(t), -1e9)
    for a, b in ((0, 1), (1, 2), (2, 0)):   # where the row crosses each side of the triangle
        za, zb = z[t, a], z[t, b]
        hit = (np.minimum(za, zb) <= row) & (np.maximum(za, zb) >= row) & (za != zb)
        at = x[t, a] + (x[t, b] - x[t, a]) * (row - za) / np.where(hit, zb - za, 1)
        low, high = np.where(hit, np.minimum(low, at), low), np.where(hit, np.maximum(high, at), high)
    low, high = np.ceil(low).clip(-1e6, 1e6).astype(int), np.floor(high).clip(-1e6, 1e6).astype(int)
    some = (high >= low) & (row >= 0) & (row < int((bounds[3] - bounds[1]) / cell))
    return t[some], row[some], low[some], high[some]


def cells(row, low, high, wide):
    """Numbers of all the cells in these rows, one row after the other."""
    n = high - low + 1
    return np.repeat(row * wide + low - np.cumsum(n) + n, n) + np.arange(n.sum()), n


class Facades(OldTown):
    def __init__(self, bounds, faces, colours, owner, base, whole, terrain, net, stops, linear, forts=(), blocks=(), lodges=(), monuments=()):
        """base: ground floor height per triangle. whole: the triangles after this many are around openings for roads.
        stops: places on walls where packages are delivered (n,2). linear: turns a colour into numbers for the game.
        forts: numbers of buildings without any windows. blocks: those of small ones that stand alone, see small_buildings.py.
        lodges: those of the wine lodges, see lodges.py. monuments: outlines of old landmarks: houses that touch one are old too."""
        self.colours, self.linear, self.forts, self.blocks, self.lodges = colours.copy(), linear, list(forts), list(blocks), list(lodges)
        self.monuments = monuments
        self.bounds, self.faces, self.owner, self.base, self.terrain, self.net = bounds, faces, owner, base, terrain, net
        self.walls(); self.look(); self.streets()
        self.openings(whole)
        self.runs()
        self.choose(stops)
        self.plan()
        self.new = []   # triangle, colour, the triangle it belongs to, and numbers for the paint
        self.rails, self.counts = [], defaultdict(int)
        self.small = []   # whether each new triangle can be left out far away
        self.kept, self.ridges = np.ones(len(faces), bool), {}
        self.roofs(whole)
        self.details()
        self.paint_party_walls(BLANK)
        del self.road

    # -------------------------------------------------------------- which triangles make up one wall
    def walls(self):
        f, own = self.faces, self.owner
        n = np.cross(f[:, 1] - f[:, 0], f[:, 2] - f[:, 0])
        size = np.linalg.norm(n, axis=1)
        self.is_wall = (np.abs(n[:, 1]) < .35 * size) & (size > 1e-4)
        count = own.max() + 1
        some = np.bincount(own, minlength=count).clip(1)
        self.middle = np.stack([np.bincount(own, f[:, :, k].mean(1), count) / some for k in (0, 2)], 1)
        self.area = np.bincount(own, np.where(n[:, 1] > .35 * size, n[:, 1] / 2, 0), count)
        self.peak = np.full(count, -1e9); np.maximum.at(self.peak, own, f[:, :, 1].max(1))
        self.floor = np.zeros(count); self.floor[own] = self.base

        t = self.tri = np.flatnonzero(self.is_wall)
        flat = n[t][:, [0, 2]] / np.linalg.norm(n[t][:, [0, 2]], axis=1)[:, None]
        at = f[t][:, :, [0, 2]] - self.middle[own[t], None]
        angle = np.arctan2(flat[:, 1], flat[:, 0])
        side = clusters(np.lexsort((angle, own[t])), (own[t], 0), (angle, .012))
        depth = (at.mean(1) * flat).sum(1)
        plane = clusters(np.lexsort((depth, side)), (side, 0), (depth, .05))
        # the largest triangle says where a wall faces
        order = np.lexsort((size[t], plane))
        last = order[np.r_[np.flatnonzero(np.diff(plane[order])), len(order) - 1]]
        out, depth = flat[last][plane], depth[last][plane]
        u = at[:, :, 0] * out[:, None, 1] - at[:, :, 1] * out[:, None, 0]   # to the right, seen from outside
        y = f[t][:, :, 1]
        low, high = u.min(1), u.max(1)
        order = np.lexsort((low, plane))
        wall, reach, now = np.empty(len(t), int), -1e9, -1
        before = -1
        part = []
        for i, p, a, b in zip(order.tolist(), plane[order].tolist(), low[order].tolist(), high[order].tolist()):
            if p != before or a > reach - .05:
                now += 1; reach = b; before = p
            elif b > reach:
                reach = b
            part.append(now)
        wall[order] = part
        wall, (start, end, left, right, _) = self.ends(wall, u, y)
        # neighbours in one plane with the same roof line are one wall
        first = np.empty(now + 1, int); first[wall] = np.arange(len(t))
        same = (plane[first[1:]] == plane[first[:-1]]) & (start[1:] - end[:-1] < .05) & (np.abs(right[:-1] - left[1:]) < .2)
        wall = (np.cumsum(np.r_[True, ~same]) - 1)[wall]
        self.wall, (self.start, self.end, left, right, self.bottom) = self.ends(wall, u, y)
        self.top = np.minimum(left, right)   # below the point of a gable
        self.u = u
        m = self.count = len(self.start)
        self.wall_owner, self.out, self.depth = np.empty(m, int), np.empty((m, 2)), np.empty(m)
        self.wall_owner[self.wall], self.out[self.wall], self.depth[self.wall] = own[t], out, depth
        self.right = np.stack([self.out[:, 1], -self.out[:, 0]], 1)

    @staticmethod
    def ends(wall, u, y):
        """Start, end, roof height at both ends and lowest point of every wall."""
        m = wall.max() + 1
        start, end, left, right, bottom = np.full(m, 1e9), np.full(m, -1e9), np.full(m, -1e9), np.full(m, -1e9), np.full(m, 1e9)
        np.minimum.at(start, wall, u.min(1)); np.maximum.at(end, wall, u.max(1)); np.minimum.at(bottom, wall, y.min(1))
        np.maximum.at(left, wall, np.where(u < start[wall, None] + .06, y, -1e9).max(1))
        np.maximum.at(right, wall, np.where(u > end[wall, None] - .06, y, -1e9).max(1))
        return wall, (start, end, left, right, bottom)

    def place(self, wall, u, away=0.0):
        """Position on the map of a place on a wall, or in front of it."""
        p = self.middle[self.wall_owner[wall]] + self.out[wall] * (self.depth[wall] + away)[:, None] + self.right[wall] * u[:, None]
        return p[:, 0], p[:, 1]

    # -------------------------------------------------------------- what is in front of the walls
    def roofs_at(self, x, z):
        """Height of the highest roof at each point."""
        if not hasattr(self, 'rows'):
            f = self.faces[~self.is_wall]
            t, *found = rows(f[:, :, [0, 2]], self.bounds, CELL)
            self.rows = *found, (f[:, :, 1].max(1)[t] / .02).round().astype(np.int16)
        row, low, high, top = self.rows
        x0, z0, x1, z1 = self.bounds
        lines, wide = int((z1 - z0) / CELL), 2000
        c, r = ((x - x0) / CELL).astype(int).clip(0, int((x1 - x0) / CELL) - 1), ((z - z0) / CELL).astype(int).clip(0, lines - 1)
        out = np.full(len(x), -1e9)
        for start in range(0, int((x1 - x0) / CELL), wide):   # a strip of the map at a time, to save memory
            points = np.flatnonzero((c >= start) & (c < start + wide))
            some = (high >= start) & (low < start + wide)
            if not len(points) or not some.any():
                continue
            strip = np.full(lines * wide, -32768, np.int16)
            at, n = cells(row[some], low[some].clip(start) - start, high[some].clip(None, start + wide - 1) - start, wide)
            np.maximum.at(strip, at, np.repeat(top[some], n))
            v = strip[r[points] * wide + c[points] - start]
            out[points] = np.where(v == -32768, -1e9, v * .02)
        return out

    def look(self):
        """The ground and the neighbours in front of every wall, column by column."""
        wide = self.end - self.start
        n = np.ceil(wide / COLUMN).clip(1).astype(int)
        self.first = np.r_[0, np.cumsum(n)]
        w = np.repeat(np.arange(self.count), n)
        k = np.arange(len(w)) - self.first[w]
        self.column_u = self.start[w] + wide[w] * (k + .5) / n[w]
        self.column_wall = w
        self.ground = self.terrain.many(*self.place(w, self.column_u, .3))
        self.beside = self.roofs_at(*self.place(w, self.column_u, .8))

    def streets(self):
        """How far the nearest street in front of every wall is, and what kind of street."""
        net = self.net
        self.kinds = ['', *SHOPS, 'other']
        x0, z0, x1, z1 = self.bounds
        road = np.zeros((int(z1 - z0), int(x1 - x0)), np.uint8)   # squares of one metre
        found = defaultdict(list)
        for e in net.edges:
            p, q = net.pos[e.a], net.pos[e.b]
            d = math.dist(p, q)
            if e.covered or d < .1:
                continue
            nx, nz = (q[1] - p[1]) / d * e.half, (p[0] - q[0]) / d * e.half
            a, b, c, g = (p[0] + nx, p[1] + nz), (p[0] - nx, p[1] - nz), (q[0] - nx, q[1] - nz), (q[0] + nx, q[1] + nz)
            found[self.kinds.index(e.kind) if e.kind in SHOPS else len(SHOPS) + 1] += [(a, b, c), (a, c, g)]
        for kind in (len(SHOPS) + 1, *range(1, len(SHOPS) + 1)):   # the busiest last, except for motorways and driveways
            _, row, low, high = rows(np.array(found[kind]), self.bounds, 1.0)
            road.ravel()[cells(row, low.clip(0), high.clip(None, road.shape[1] - 1), road.shape[1])[0]] = kind
        self.road = road
        w = np.repeat(np.arange(self.count), 3)
        u = (self.start + (self.end - self.start) * np.array([[.2], [.5], [.8]])).T.ravel()
        self.street, self.street_kind = np.full(self.count, 99.0), np.zeros(self.count, int)
        clear = np.ones(len(w), bool)
        steps = np.arange(1, SIGHT + 1, 1.5)
        ground = self.terrain.many(*self.place(w, u, .3))
        roofs = self.roofs_at(*(np.concatenate(v) for v in zip(*(self.place(w, u, s) for s in steps)))).reshape(len(steps), -1)
        for s, roof in zip(steps, roofs):
            clear &= roof < ground + 1.5
            kind = np.where(clear, road[tuple((v - v0).astype(int).clip(0, size - 1) for v, v0, size in zip(self.place(w, u, s)[::-1], (z0, x0), road.shape))], 0)
            hit = np.flatnonzero(kind)
            new = hit[self.street[w[hit]] > s]
            self.street_kind[w[new]] = kind[new]
            self.street[w[new]] = s

    def openings(self, whole):
        """Walls with an opening for a road: how high the opening is, and where."""
        self.hole = {}
        cut = np.zeros(self.owner.max() + 1, bool); cut[self.owner[whole:]] = True
        some = np.flatnonzero(cut[self.owner[self.tri]])
        by_wall = defaultdict(list)
        for i, w in zip(some.tolist(), self.wall[some].tolist()):
            by_wall[w].append(i)
        y = self.faces[self.tri][:, :, 1]
        for w, own in by_wall.items():
            c = slice(self.first[w], self.first[w + 1])
            us, g = self.column_u[c], self.ground[c]
            up = np.arange(.8, 9, .4)
            pu, py = np.repeat(us, len(up)), (g[:, None] + up).ravel()
            covered = np.zeros(len(pu), bool)
            for i in own:
                (ax, bx, cx), (ay, by, cy) = self.u[i].tolist(), y[i].tolist()
                s = [(q - p) * (py - r) - (t - r) * (pu - p) for p, r, q, t in ((ax, ay, bx, by), (bx, by, cx, cy), (cx, cy, ax, ay))]
                covered |= ((s[0] > -1e-6) & (s[1] > -1e-6) & (s[2] > -1e-6)) | ((s[0] < 1e-6) & (s[1] < 1e-6) & (s[2] < 1e-6))
            open_ = ~covered & (py < self.top[w] - .1)
            if open_.any():
                self.hole[w] = float(py[open_].max()) + .5, us[open_.reshape(len(us), -1).any(1)]

    def runs(self):
        """The part of every wall that is free: windows and doors only go there."""
        self.free = np.zeros((self.count, 2)); self.level = np.full(self.count, -1e9)   # nothing below this level
        for w, (high, us) in self.hole.items():
            if len(us) > .45 * (self.first[w + 1] - self.first[w]):   # hardly any wall beside the opening
                self.level[w] = high
        kind = self.kind_of()
        for w in np.flatnonzero(self.end - self.start >= NARROW).tolist():
            a, b = self.first[w], self.first[w + 1]
            taken = (self.beside[a:b] > self.ground[a:b] + 1.2).tolist()
            wide = (self.end[w] - self.start[w]) / (b - a)
            best = (0, 0); since = None
            for i, t in enumerate(taken + [True]):
                if t:
                    if since is not None and i - since > best[1] - best[0]:
                        best = (since, i)
                    since = None
                elif since is None:
                    since = i
            i, j = best
            high = float(self.beside[a:b].max())   # windows above a lower building in front, but not above a neighbouring house
            above = high > -1e8 and self.top[w] - high > 2 * STOREY and high - self.ground[a:b].max() < 9 and kind[self.wall_owner[w]] == 'block'
            beside = (j - i) * wide >= NARROW and (j - i) * wide > .2 * (self.end[w] - self.start[w])
            if beside and not (above and (b - a) * (self.top[w] - high) > 1.5 * (j - i) * (self.top[w] - self.ground[a:b].min())):
                self.free[w] = self.start[w] + i * wide + (.3 if i else 0), self.start[w] + j * wide - (.3 if j < b - a else 0)
                continue
            if above:
                self.free[w] = self.start[w], self.end[w]
                self.level[w] = max(self.level[w], high + .2)

    def kind_of(self):
        """What sort of building it is, from its size alone."""
        if not hasattr(self, 'kind'):
            high = self.peak - self.floor
            self.storeys = np.maximum(1, np.round((high - .5) / STOREY)).astype(int)
            wide = np.zeros(len(self.area)); np.maximum.at(wide, self.wall_owner, self.end - self.start)
            self.kind = np.full(len(self.area), 'house', object)
            self.kind[(self.storeys >= 6) | ((self.area > 420) & (self.storeys >= 3)) | ((wide > 30) & (self.storeys >= 3))] = 'block'
            self.kind[(self.area > 450) & (self.storeys < 3)] = 'hall'
            self.kind[(self.area < 20) | (high < 2.6)] = 'hut'
            self.kind[self.lodges] = 'lodge'
            self.kind[self.blocks] = 'kiosk'
            self.kind[self.forts] = 'fort'
        return self.kind

    # -------------------------------------------------------------- one style per building
    def choose(self, stops):
        n = len(self.area)
        self.luck = np.random.default_rng(1755).random((n, 8))
        length = self.free[:, 1] - self.free[:, 0]
        usable = (length >= NARROW) & (self.level < -1e8)
        # the wall with the front door: a delivery address, or else the nearest street, or else the longest free wall
        score = np.where(usable, np.minimum(self.street, 30) - np.minimum(length, 12) * .35 - np.isin(self.street_kind, range(1, len(SHOPS) + 1)) * 3, 1e9)
        order = np.lexsort((score, self.wall_owner))
        own, at = np.unique(self.wall_owner[order], return_index=True)
        self.front = np.full(n, -1); self.front[own] = np.where(score[order][at] < 1e8, order[at], -1)
        self.address = {}
        grid = defaultdict(list)
        for i, (x, z) in enumerate(zip(*(np.floor(v / 4).astype(int).tolist() for v in self.place(self.column_wall, self.column_u)))):
            grid[x, z].append(i)
        px, pz = self.place(self.column_wall, self.column_u)
        for x, z in stops:
            cx, cz = int(x // 4), int(z // 4)
            near = [i for a in (-1, 0, 1) for b in (-1, 0, 1) for i in grid.get((cx + a, cz + b), ()) if usable[self.column_wall[i]]]
            if not near:
                continue
            i = min(near, key=lambda i: math.hypot(px[i] - x, pz[i] - z))
            w = self.column_wall[i]
            if math.hypot(px[i] - x, pz[i] - z) < 1.5:
                self.address[int(w)] = float((np.array([x, z]) - self.middle[self.wall_owner[w]]) @ self.right[w])
                self.front[self.wall_owner[w]] = w
        kind, luck = self.kind_of(), self.luck
        front = self.front
        # floors start at the ground in front of the building, because on a slope its lowest corner can be much deeper
        for o in np.flatnonzero(front >= 0).tolist():
            w = front[o]
            c = slice(self.first[w], self.first[w + 1])
            inside = (self.column_u[c] > self.free[w][0]) & (self.column_u[c] < self.free[w][1])
            ground = self.ground[c][inside] if inside.any() else self.ground[c]
            self.floor[o] = max(self.floor[o] - 1, min(float(np.quantile(ground, .8)), self.top[w] - 2.6))
        near = np.where(front >= 0, self.street[front], 99)
        chance = np.array([0, *SHOPS.values(), 0])[np.where(front >= 0, self.street_kind[front], 0)]
        self.shop = (near < 9) & (luck[:, 0] < chance * np.where(kind == 'block', 1.5, 1)) & np.isin(kind, ('house', 'block')) & (self.storeys >= 2)
        # houses in a row are old ones
        blocked = np.bincount(self.wall_owner, np.where((length < NARROW) & (self.end - self.start > 4), 1, 0), n)
        self.old = (kind == 'house') & (luck[:, 1] < np.where(blocked > 0, .92, .5))
        self.old_centre()
        lodges.look(self)
        # small ones that stand alone: white or the colour of stone
        own = np.flatnonzero((self.kind == 'kiosk')[self.owner])
        for hit, paint in ((own[self.is_wall[own]], CHALK), (own[~self.is_wall[own]], LID)):
            self.colours[hit, :3] = np.array([self.linear(h) for h in paint], np.uint8)[(luck[self.owner[hit], 6] * len(paint)).astype(int)]

    def style(self, w):
        o = self.wall_owner[w]
        kind, luck = self.kind[o], self.luck[o]
        if kind == 'hut':
            return MODERN if w == self.front[o] else BLANK
        if kind == 'fort':
            return BLANK
        if kind == 'kiosk':   # no windows, and a door only where packages are delivered
            return MODERN if w in self.address else BLANK
        if self.centre[o]:
            return self.old_style(o)
        if kind == 'hall':
            return HALL
        if self.old[o] or kind == 'lodge':
            return CLASSIC
        if kind == 'house':
            return MODERN
        if luck[2] < .14:
            return RIBBON
        return BALCONY if luck[2] < .62 and (w == self.front[o] or self.street[w] < 12 or luck[3] < .3) else MODERN

    # -------------------------------------------------------------- the numbers for the game
    def plan(self):
        m = self.count
        self.origin = self.start.copy()
        self.grid = np.zeros((m, 4), np.uint8); self.door = np.zeros((m, 4), np.uint8); self.lines = np.zeros((m, 4))
        self.door[:, 0] = NO_DOOR
        self.grid[:, 3] = BLANK
        wide = self.end - self.start
        # the ground along a wall as a straight line that is never below the real ground
        for w in range(m):
            o, a, b = self.wall_owner[w], self.first[w], self.first[w + 1]
            style, luck = self.style(w), self.luck[o]
            u0, u1 = self.free[w]
            room = u1 - u0
            floor, shop = self.floor[o], self.shop[o]
            cap = CAP.get(style, .3)
            body = self.top[w] - floor - cap
            storeys = max(1, round(body / STOREY)) if body < 40 else round(body / 3.0)
            if style == HALL:
                storeys = 1 if body < 6.5 else 2
            if style == GRAND:
                storeys = max(1, round((body - 1) / (8 if self.tower[o] else 3.5)))
            first = 4.8 if style == GRAND else 3.9 if shop or style in OLD else 3.3
            first = body if storeys == 1 else min(first, body - (2.9 if style == GRAND else 2.5) * (storeys - 1))
            rise = STOREY if storeys == 1 else (body - first) / (storeys - 1)
            if w in self.hole and self.level[w] < -1e8 and style != HALL:   # a floor starts right above the opening
                above = self.hole[w][0] + .15 - floor - (.08 if style in (CLASSIC, BALCONY, *OLD) else .85)
                rows_above = round((body - above) / STOREY)
                if rows_above > 0:
                    rise = (body - above) / rows_above
                    below = max(0, math.ceil((above - 5.4) / rise))
                    first, storeys = above - below * rise, rows_above + below + 1
            n, bay, origin = 1, min(12.75, max(.5, wide[w])), self.start[w]
            if room >= NARROW and body > 1.9 and style != BLANK:
                low, high = lodges.BAY if self.kind[o] == 'lodge' else BAY[style]
                target = low + (high - low) * luck[4]
                space = room - (.3 if room < 3 else 1.3 if style == GRAND and room > 6 else .85 if style in OLD else .7)   # old houses have stone at both ends
                n = 1 if style == GRAND and self.tower[o] else max(1, int(space / target + .4))
                if n == 1 and w == self.front[o] and space > 3.0 and style in (CLASSIC, MODERN, PLASTER, TILED):
                    n = 2   # the door and a window
                bay = min(space / n, target * (1.6 if style in OLD else 1.3))
                bay = math.floor(bay / WIDTH) * WIDTH
                origin = u0 + (room - n * bay) / 2
            else:
                style = BLANK
            us, g = self.column_u[a:b] - origin, self.ground[a:b]
            inside = (us > -.4) & (us < n * bay + .4)
            if inside.any() and style != BLANK:
                us, g = us[inside], g[inside]
            slope = 0.0
            if len(us) > 1:
                d = us - us.mean()
                slope = float((d * (g - g.mean())).sum() / (d * d).sum())
            at = float((g - slope * us).max())
            left, right = at, at + slope * n * bay
            if style not in (HALL, BLANK) and self.level[w] < -1e8:   # more floors where the ground is lower than at the front door
                more = max(0, int((floor + first - max(left, right) - 2.7) / rise)) if floor > max(left, right) else 0
                first, storeys = first - more * rise, storeys + more
            kind, door, every = HOME, NO_DOOR, 0
            # how far the real ground is below that line at every window
            gaps = []
            for k in range(n):
                here = g[np.abs(us - (k + .5) * bay) < max(.8, bay / 2)]
                gaps.append(left + (right - left) * (k + .5) / n - here.max() if len(here) else 0.0)
            if w in self.hole:
                for u in ((self.hole[w][1] - origin) / bay).tolist():
                    for k in {int(u - .35), int(u + .35)} if u > -.35 else ():
                        if k < n:
                            gaps[k] = 99.0   # an opening for a road
            front = w == self.front[o]
            level = self.level[w]
            if level > -1e8:
                left, right, kind = level, level, CLOSED
            else:
                near = self.street[w]
                if style == BLANK or style == HALL or self.kind[o] in ('hut', 'kiosk'):
                    kind = CLOSED
                elif shop and n > 1 and near < 9 and 2.4 < floor + first - max(left, right) < (6 if style == GRAND else 5) and max(gaps) < .8:
                    kind = SHOP
                elif style not in OLD and self.kind[o] == 'block' and near < 14 and luck[5] < .4 or (style == MODERN and front and n > 2 and luck[5] < .45):
                    kind = GARAGE if floor + first - max(left, right) > 2.5 and max(gaps) < .4 else HOME
                if front or w in self.address or (style in (MODERN, BALCONY, RIBBON, GRAND) and near < 14 and room > 24):
                    door, every = self.entrance(w, n, bay, origin, left, right, luck, gaps)
            self.origin[w] = origin
            self.grid[w] = round(bay / WIDTH), min(n, 255), min(storeys - 1, 60), style
            drop = int(min(max(gaps[door], 0), 3.1) * 10) if door != NO_DOOR and not every else 0   # a door on lower ground, in steps of 10 cm
            colour = (0, 1, 2, 5, 7)[int(luck[6] * 5)] if style in OLD else int(luck[6] * 8)
            self.door[w] = door, every, kind, colour + 8 * drop
            self.lines[w] = floor + first, rise, left, right

    def entrance(self, w, n, bay, origin, left, right, luck, gaps):
        """The window column that has the door instead, and after how many columns there is another door."""
        o = self.wall_owner[w]
        # a single door can be up to 3.1 m below the line of the ground, repeated ones have to be on it
        fits = [k for k in range(n) if gaps[k] < 3.4 and self.top[w] - left - (right - left) * (k + .5) / n > 2.5]
        if not fits:
            return NO_DOOR, 0
        at = None
        if w in self.address:
            at = min(fits, key=lambda k: abs(k - (self.address[w] - origin) / bay + .5))
        elif self.kind[o] == 'house' or n < 4:
            at = fits[0] if luck[7] < .5 else fits[-1]
        if self.kind[o] == 'house' or n < 4:
            return at, 0
        every = max(3, round(22 / bay))
        if n >= every * 1.5:
            for step in range(every, min(n, 255)):   # a longer distance if the usual one leads to places where a door cannot be
                for k in range((step - 1) // 2, step) if at is None else (at % step,):
                    if max(gaps[k::step]) < .4 and (at is not None or len(gaps[k::step]) > 1):
                        return min(k if at is None else at, 254), step
        return (min(fits, key=lambda k: (gaps[k] > .4, abs(k - (n - 1) / 2))) if at is None else at), 0

    # -------------------------------------------------------------- what sticks out of a building
    detail = False   # while balconies, awnings and chimneys are made

    def add(self, points, colour, source, code=None):
        """A flat shape with its corners counterclockwise, seen from the side that shows. code: distances, grid, door and lines."""
        for k in range(1, len(points) - 1):
            t = points[0], points[k], points[k + 1]
            self.small.append(self.detail)
            self.new.append((t, colour, source, code and ([code[0][0], code[0][k], code[0][k + 1]], *code[1:])))

    def box(self, a, b, out, low, high, colour, source, sides='flrb'):
        """A box in front of a wall, from a to b on the map and sticking out: f(ront), l(eft), r(ight), t(op), b(ottom)."""
        c, d = (b[0] + out[0], b[1] + out[1]), (a[0] + out[0], a[1] + out[1])
        p = lambda q, y: (q[0], y, q[1])
        shapes = {'f': (p(d, low), p(c, low), p(c, high), p(d, high)), 'l': (p(a, low), p(d, low), p(d, high), p(a, high)),
                  'r': (p(c, low), p(b, low), p(b, high), p(c, high)), 't': (p(d, high), p(c, high), p(b, high), p(a, high)),
                  'b': (p(a, low), p(b, low), p(c, low), p(d, low)), 'k': (p(b, low), p(a, low), p(a, high), p(b, high))}
        for s in sides:
            self.add(shapes[s], colour, source)

    def roofs(self, whole):
        """Tiled roofs on simple houses. Between two neighbours the ridge runs along the street, as in the old town."""
        f = self.faces
        up = np.flatnonzero(~self.is_wall & (np.arange(len(f)) < whole))
        own = self.owner[up]
        n = len(self.area)
        cut = np.zeros(n, bool); cut[self.owner[whole:]] = True
        low, high = np.full(n, 1e9), np.full(n, -1e9)
        np.minimum.at(low, own, f[up][:, :, 1].min(1)); np.maximum.at(high, own, f[up][:, :, 1].max(1))
        level = high - low < .05
        opened = level & cut   # with an opening for a road
        level &= ~cut
        of = defaultdict(list)
        for i, o in zip(up.tolist(), own.tolist()):
            if level[o]:
                of[o].append(i)
        raised = self.raised()
        found = []
        for o, tris in of.items():
            kind, luck = self.kind[o], self.luck[o]
            if kind not in ('house', 'block') or self.grand[o] or self.storeys[o] > 6 or len(tris) != 2 or not 28 < self.area[o] < 330:
                continue
            if luck[3] > (.94 if self.old[o] else .45 if kind == 'house' else .3):
                continue
            corners = {(round(x, 2), round(z, 2)): (x, z) for i in tris for x, _, z in f[i].tolist()}
            if len(corners) != 4:
                continue
            mx, mz = (sum(v[k] for v in corners.values()) / 4 for k in (0, 1))
            c = sorted(corners.values(), key=lambda v: -math.atan2(v[1] - mz, v[0] - mx))   # counterclockwise from above
            side = [(c[(k + 1) % 4][0] - c[k][0], c[(k + 1) % 4][1] - c[k][1]) for k in range(4)]
            long = [math.hypot(*v) for v in side]
            if min(long) < 3.5 or max(long) > 26:
                continue
            turn = [(side[k - 1][0] * side[k][1] - side[k - 1][1] * side[k][0]) / long[k - 1] / long[k] for k in range(4)]
            if max(turn) > -.8 or raised(mx, mz):   # corners between 53 and 127 degrees
                continue
            found.append((o, tris, c, side, long, float(high[o])))
        # which sides touch a neighbour of the same height or higher
        q = np.array([(c[k][0] + s[k][0] * t - s[k][1] / l[k] * .8, c[k][1] + s[k][1] * t + s[k][0] / l[k] * .8, y)
                      for _, _, c, s, l, y in found for k in range(4) for t in (.25, .5, .75)]).reshape(-1, 3)
        beside = self.roofs_at(q[:, 0], q[:, 1])
        taken = ((beside > q[:, 2] - .8).reshape(-1, 4, 3).sum(2) >= 2).tolist()
        q = np.array([(c[k][0] + s[k][0] * .5 + s[k][1] / l[k] * .4, c[k][1] + s[k][1] * .5 - s[k][0] / l[k] * .4, y + .5) for _, _, c, s, l, y in found for k in range(4)]).reshape(-1, 3)
        covered = (self.roofs_at(q[:, 0], q[:, 1]) > q[:, 2]).reshape(-1, 4).any(1).tolist()   # inside a taller building: eaves would stick out of its walls
        for (o, tris, c, side, long, y), closed, under in zip(found, taken, covered):
            if under:
                continue
            self.roof(o, tris, c, side, long, y, closed)
        for o in np.flatnonzero(self.kind == 'lodge').tolist():
            if o in of and not raised(*self.middle[o].tolist()):
                lodges.roof(self, o, of[o], float(high[o]))
        self.old_roofs(of, high, raised)
        # other flat roofs are not tiled
        plain = ~self.is_wall & np.isin(self.owner, np.flatnonzero(level)) & self.kept
        modern = np.array([k in ('block', 'hall') for k in self.kind]) | ((self.kind == 'house') & ~self.old)
        modern &= ~self.centre
        paint = np.array([self.linear(h) for h in GRAVEL], np.uint8)
        # also on large buildings with an opening for a road
        plain |= ~self.is_wall & (opened & np.isin(self.kind, ('block', 'hall')))[self.owner] & (f[:, :, 1].min(1) > high[self.owner] - .1)
        hit = np.flatnonzero(plain & modern[self.owner])
        self.colours[hit, :3] = paint[(self.luck[self.owner[hit], 6] * len(GRAVEL)).astype(int)]

    def raised(self):
        """Tells whether a road that is not on the ground is close: a new roof could be in its way."""
        near = set()
        for e in self.net.edges:
            for n in (e.a, e.b):
                x, z = self.net.pos[n]
                if not e.covered and self.net.y[n] - self.terrain.at(x, z) > 1:
                    near.add((int(x // 16), int(z // 16)))
        return lambda x, z: any((int(x // 16) + a, int(z // 16) + b) in near for a in (-1, 0, 1) for b in (-1, 0, 1))

    def roof(self, o, tris, c, side, long, y, closed):
        if closed[0] and closed[2] and not (closed[1] and closed[3]):
            e = 0
        elif closed[1] and closed[3] and not (closed[0] and closed[2]):
            e = 1
        else:
            e = 0 if long[0] + long[2] < long[1] + long[3] else 1
        turned = lambda v: [v[(k + e) % 4] for k in range(4)]
        c, side, long, closed = turned(c), turned(side), turned(long), turned(closed)
        half = (long[0] + long[2]) / 4
        pitch = min(.5, 3.4 / half)
        peak = y + half * pitch
        m = [((c[k][0] + c[k + 1][0]) / 2, (c[k][1] + c[k + 1][1]) / 2) for k in (0, 2)]
        d = math.dist(*m)
        ridge = []
        for k, end in enumerate((0, 2)):
            t = 0 if closed[end] else min(half * .85, d / 2 - .05) / d
            ridge.append((m[k][0] + (m[1 - k][0] - m[k][0]) * t, peak, m[k][1] + (m[1 - k][1] - m[k][1]) * t))
        # the corners of the eaves: where the sides meet after moving outwards
        off = [0 if v else EAVES for v in closed]
        eave = []
        for k in range(4):
            (ax, az), (bx, bz) = side[k - 1], side[k]
            la, lb = long[k - 1], long[k]
            a, b = off[k - 1], off[k]
            det = ax / la * bz / lb - az / la * bx / lb   # sine of the corner
            # moved along the other side, each time until the distance is right
            px, pz = c[k][0] - (bx / lb) * a / abs(det) + (ax / la) * b / abs(det), c[k][1] - (bz / lb) * a / abs(det) + (az / la) * b / abs(det)
            eave.append((px, y - max(a, b) * pitch, pz))
        tiles, wall, source = self.colours[tris[0]], self.colours[self.wall_colour(o)], tris[0]
        r1, r2 = ridge
        self.ridges[o] = r1, r2, half, pitch, source
        self.add((eave[1], eave[2], r2, r1), tiles, source)
        self.add((eave[3], eave[0], r1, r2), tiles, source)
        for k, r in ((0, r1), (2, r2)):
            if closed[k]:
                self.add(((c[k][0], y, c[k][1]), (c[k + 1][0], y, c[k + 1][1]), r), wall, source)
            else:
                self.add((eave[k], eave[k + 1], r), tiles, source)
        shade = np.append(np.array(self.linear('#cbbfae'), np.uint8), tiles[3])
        for k in range(4):
            if not closed[k]:
                a, b = eave[k], eave[(k + 1) % 4]
                deep = min(a[1], b[1])
                self.add((a, (c[k][0], deep, c[k][1]), (c[(k + 1) % 4][0], deep, c[(k + 1) % 4][1]), b), shade, source)
        self.kept[tris] = False
        self.counts['roofs'] += 1
        if self.luck[o, 5] < (.7 if self.old[o] else .3):   # a chimney next to the ridge
            t = .12 if closed[0] else .35
            x, z = r1[0] + (r2[0] - r1[0]) * t, r1[2] + (r2[2] - r1[2]) * t
            ux, uz = side[1][0] / long[1] * .35, side[1][1] / long[1] * .35
            vx, vz = -uz * 1.4, ux * 1.4
            x += vx * 1.6; z += vz * 1.6
            self.detail = True
            self.pillar((x, z), (ux, uz), (vx, vz), y, peak + .75, wall, source)
            self.detail = False
            self.counts['chimneys'] += 1

    def pillar(self, middle, u, v, low, high, colour, source, top=True):
        """An upright box, open below."""
        x, z = middle
        c = [(x - u[0] - v[0], z - u[1] - v[1]), (x + u[0] - v[0], z + u[1] - v[1]), (x + u[0] + v[0], z + u[1] + v[1]), (x - u[0] + v[0], z - u[1] + v[1])]
        if u[0] * v[1] - u[1] * v[0] > 0:
            c = c[::-1]
        for a, b in zip(c, c[1:] + c[:1]):
            self.add(((a[0], low, a[1]), (b[0], low, b[1]), (b[0], high, b[1]), (a[0], high, a[1])), colour, source)
        if top:
            self.add([(p[0], high, p[1]) for p in c], colour, source)

    def wall_colour(self, o):
        """A triangle with the colour of the walls of a building."""
        if not hasattr(self, 'a_wall'):
            self.a_wall = np.zeros(len(self.area), int); self.a_wall[self.owner[self.tri]] = self.tri
        return self.a_wall[o]

    def details(self):
        """Balconies and awnings on walls beside a street."""
        self.detail = True
        source = np.empty(self.count, int); source[self.wall] = self.tri
        white, stone = (np.array(self.linear(h), np.uint8) for h in ('#efe9dc', '#b5ada0'))

        def bars(p, q, low, high):
            self.rails.append((((p[0], low, p[1]), (q[0], low, q[1]), (q[0], high, q[1])), (FOOT, FOOT, TOP), BARS))
            self.rails.append((((p[0], low, p[1]), (q[0], high, q[1]), (p[0], high, p[1])), (FOOT, TOP, TOP), BARS))
        for w in np.flatnonzero((self.kind == 'lodge')[self.wall_owner] & (self.grid[:, 3] != BLANK) & (self.level < -1e8)).tolist():
            lodges.gates(self, w, source[w])
        for w in np.flatnonzero((self.street < 14) & (self.street > 2.2) & (self.grid[:, 3] != BLANK) & (self.level < -1e8)).tolist():
            cells, n, up, style = self.grid[w].tolist()
            door, every, kind, _ = self.door[w].tolist()
            first, rise, left, right = self.lines[w].tolist()
            bay, i, o = cells * WIDTH, source[w], self.wall_owner[w]
            seed = int(self.colours[i, 3])
            wall = self.colours[i]
            out, along, origin = self.out[w], self.right[w], self.origin[w]
            zero = self.middle[o] + out * self.depth[w]
            at = lambda u: tuple((zero + along * (origin + u)).tolist())
            grey, light = np.append(stone, wall[3]), np.append(white, wall[3])
            if style == BALCONY and self.street[w] > 3:
                deep = tuple((out * .85).tolist())
                half = min(bay / 2 - .13, bay / 2)
                tint = light if self.luck[o, 7] < .6 else np.append((wall[:3] * .8).astype(np.uint8), wall[3])
                for row in range(1, up + 1):
                    y = first + (row - 1) * rise
                    if y < max(left, right) + 2.4 or (w in self.hole and y < self.hole[w][0]):
                        continue
                    for k in range(n):
                        if (k + seed // 2) % 3:
                            self.box(at((k + .5) * bay - half), at((k + .5) * bay + half), deep, y - .15, y + .95, tint, i)
                            self.counts['balconies'] += 1
            elif style == CLASSIC and seed > 90 and up and first > max(left, right) + 2.4 and rise > 2.7 and w not in self.hole:
                deep = tuple((out * .5).tolist())
                for k in range(n):   # a stone slab with an iron railing on each side
                    a, b = at((k + .5) * bay - min(.72, bay / 2 - .05)), at((k + .5) * bay + min(.72, bay / 2 - .05))
                    self.box(a, b, deep, first - .1, first + .04, grey, i, 'flrbt')
                    c, d = (b[0] + deep[0], b[1] + deep[1]), (a[0] + deep[0], a[1] + deep[1])
                    for p, q in ((a, d), (d, c), (c, b)):
                        bars(p, q, first + .04, first + 1.0)
                    self.counts['iron balconies'] += 1
            elif style in OLD:
                self.old_details(w, i, at, bars)
            if kind == SHOP and self.luck[o, 1] < (.25 if style in OLD else .6) and first - max(left, right) > 3:
                a, b = .1, n * bay - .1
                top, edge, deep = first - .8, first - 1.25, out * 1.1
                p, q = at(a), at(b)
                c, d = (q[0] + deep[0], q[1] + deep[1]), (p[0] + deep[0], p[1] + deep[1])
                code = lambda *u: (u, (cells, n, up, STRIPES), self.door[w].tolist(), (0, 1, 0, 0))
                P, Q, C, D = (p[0], top, p[1]), (q[0], top, q[1]), (c[0], edge, c[1]), (d[0], edge, d[1])
                C2, D2 = (c[0], edge - .25, c[1]), (d[0], edge - .25, d[1])
                self.add((D, C, Q, P), wall, i, code(a, b, b, a))
                self.add((D2, C2, C, D), wall, i, code(a, b, b, a))
                under = [(x, y - .04, z) for x, y, z in (D, P, Q, C)]
                self.add(under, wall, i, code(a, a, b, b))
                self.add((P, D2, D), wall, i, code(a, a, a)); self.add((Q, C, C2), wall, i, code(b, b, b))
                self.counts['awnings'] += 1

    def corners(self):
        """Everything to draw: triangles, colours, the triangle that each belongs to, how far each corner is along its
        wall (n,3), the grid, door and lines (n,4), and whether it is a detail that can be left out far away."""
        n, m = int(self.kept.sum()), len(self.new)
        old = np.flatnonzero(self.kept)
        u, grid, door, lines = np.zeros((len(self.faces), 3)), np.zeros((len(self.faces), 4), np.uint8), np.zeros((len(self.faces), 4), np.uint8), np.zeros((len(self.faces), 4))
        grid[:, 3] = PLAIN
        u[self.tri] = self.u - self.origin[self.wall][:, None]
        grid[self.tri], door[self.tri], lines[self.tri] = self.grid[self.wall], self.door[self.wall], self.lines[self.wall]
        nothing = ((0, 0, 0), (0, 0, 0, PLAIN), (0, 0, 0, 0), (0, 0, 0, 0))
        code = [c or nothing for *_, c in self.new]
        more = [np.array([c[k] for c in code], t).reshape(m, size) for k, (t, size) in enumerate(((float, 3), (np.uint8, 4), (np.uint8, 4), (float, 4)))]
        return (np.concatenate([self.faces[old], np.array([t for t, *_ in self.new], float).reshape(-1, 3, 3)]),
                np.concatenate([self.colours[old], np.array([c for _, c, *_ in self.new], np.uint8).reshape(-1, 4)]),
                np.concatenate([old, np.array([s for _, _, s, _ in self.new], int)]),
                *(np.concatenate([a[old], b]) for a, b in zip((u, grid, door, lines), more)),
                np.concatenate([np.zeros(n, bool), np.array(self.small, bool)]))
