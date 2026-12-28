"""Openings where streets and driveways pass through buildings: the walls are cut open, and the passage gets
its own walls and ceiling. Buildings that are too low for a passage get a gap from top to bottom."""
import math
from collections import defaultdict
import numpy as np

HEAD, HIGH_HEAD = 4.0, 4.6    # height of a passage, and on main streets
LAP = .06                     # its walls reach this far above the ceiling: the game draws level pieces 2.5 cm higher (src/city/materials.ts)
OVER = .6                     # a building keeps its roof if this much is left above the passage
SIDE = .45                    # room beside the asphalt. Less than ROOM in export_map.py, or buildings that were moved aside would be cut
CAR = 1.0                     # walls closer than this to the middle of a road are in the way
ENDS = 3.0                    # room behind the end of a road inside a building
PIECE = 10.0                  # roads are handled in pieces of this length, because they follow the hills
FRAME, OUT = .45, .05         # stone frame around an opening, and how far it stands out
STONE, SHADE = '#c9bda6', '#8d8578'
CELL = 20.0
GAP = .6                      # neighbouring buildings closer than this get one passage, without a slit between them


def turn(a, b, p):
    return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])


class Piece:
    """A box around a stretch of road. y is the level of the road."""

    def __init__(self, a, b, ya, yb, wide, before, after, head, deep, into=()):
        d = math.dist(a, b)
        self.dx, self.dz = (b[0] - a[0]) / d, (b[1] - a[1]) / d
        self.x, self.z, self.start, self.end = a[0], a[1], -before, d + after
        self.wide, self.ya, self.rise, self.head, self.deep = wide, ya, (yb - ya) / d, head, deep
        self.a, self.b, self.into = a, b, into   # into: sides of the ring that lead into a tunnel
        ring = [self.point(s, o) for s, o in ((self.start, -wide), (self.end, -wide), (self.end, wide), (self.start, wide))]
        self.ring = ring
        self.lane = [self.point(s, o) for s, o in ((0, -CAR), (d, -CAR), (d, CAR), (0, CAR))]
        self.box = min(p[0] for p in ring), min(p[1] for p in ring), max(p[0] for p in ring), max(p[1] for p in ring)

    def wider(self, wide):
        d = math.dist(self.a, self.b)
        return Piece(self.a, self.b, self.ya, self.ya + self.rise * d, wide, -self.start, self.end - d, self.head, self.deep, self.into)

    def point(self, s, o):
        return (self.x + self.dx * s - self.dz * o, self.z + self.dz * s + self.dx * o)

    def place(self, x, z):
        x, z = x - self.x, z - self.z
        return x * self.dx + z * self.dz, z * self.dx - x * self.dz

    def level(self, x, z):
        return self.ya + self.rise * self.place(x, z)[0]

    def holds(self, x, z, edge=.02):
        s, o = self.place(x, z)
        return self.start + edge < s < self.end - edge and abs(o) < self.wide - edge

    def sides(self, p):
        """How far a place (x, y, z) is inside each side of the box."""
        s, o = self.place(p[0], p[2])
        y = p[1] - self.ya - self.rise * s
        return s - self.start, self.end - s, self.wide - o, self.wide + o, y + self.deep, self.head - y


def clip(poly, k, box, inside):
    """The part of a polygon on the inside or outside of side k of a box."""
    out, sign = [], 1 if inside else -1
    v = [box.sides(p)[k] * sign for p in poly]
    for i, p in enumerate(poly):
        j = (i + 1) % len(poly)
        q = poly[j]
        if v[i] >= 0:
            out.append(p)
        if v[i] * v[j] < 0:
            t = v[i] / (v[i] - v[j])
            out.append(tuple(p[m] + (q[m] - p[m]) * t for m in range(3)))
    return out


def area(p):
    n = np.zeros(3)
    for i in range(1, len(p) - 1):
        n += np.cross(np.subtract(p[i], p[0]), np.subtract(p[i + 1], p[0]))
    return float(np.linalg.norm(n)) / 2


def carve(face, boxes):
    """What is left of a triangle outside all boxes: None if nothing changes."""
    parts, changed = [face], False
    for box in boxes:
        left = []
        for poly in parts:
            if max(p[0] for p in poly) <= box.box[0] or min(p[0] for p in poly) >= box.box[2] or max(p[2] for p in poly) <= box.box[1] or min(p[2] for p in poly) >= box.box[3]:
                left.append(poly)
                continue
            rest, cut = poly, []
            for k in range(6):
                out = clip(rest, k, box, False)
                if len(out) > 2 and area(out) > 1e-3:
                    cut.append(out)
                rest = clip(rest, k, box, True)
                if len(rest) < 3 or area(rest) < 1e-3:
                    rest = None
                    break
            if rest is None:
                left.append(poly)
            else:
                left += cut
                changed = True
        parts = left
    return parts if changed else None


def meets(c, d, ring):
    """True if the line c-d touches the inside of a box."""
    if all(turn(p, q, c) >= 0 for p, q in zip(ring, ring[1:] + ring[:1])) or all(turn(p, q, c) <= 0 for p, q in zip(ring, ring[1:] + ring[:1])):
        return True
    return any(turn(c, d, u) * turn(c, d, v) < 0 and turn(u, v, c) * turn(u, v, d) < 0 for u, v in zip(ring, ring[1:] + ring[:1]))


class Building:
    def __init__(self, faces, walls):
        """faces: triangles, walls: (x0, z0, x1, z1, low, high)."""
        self.faces, self.walls = faces, walls
        self.box = np.array(faces)[:, :, [0, 2]]
        self.box = np.concatenate([self.box.min(1), self.box.max(1)], 1).T
        self.x0, self.z0 = (min(min(w[k], w[k + 2]) for w in walls) for k in (0, 1))
        self.x1, self.z1 = (max(max(w[k], w[k + 2]) for w in walls) for k in (0, 1))
        self.lines = np.array([w[:4] for w in walls]).T
        self.roofs, self.tops = [], None
        for f in faces:
            n = np.cross(np.subtract(f[1], f[0]), np.subtract(f[2], f[0]))
            if abs(n[1]) > .3 * np.linalg.norm(n) and abs(n[1]) > .02:
                self.roofs.append(f)

    def inside(self, x, z):
        x0, z0, x1, z1 = self.lines
        k = (z0 > z) != (z1 > z)
        return bool(np.count_nonzero(x < x0[k] + (z - z0[k]) / (z1[k] - z0[k]) * (x1[k] - x0[k])) % 2)

    def touches(self, ring):
        if max(p[0] for p in ring) < self.x0 or min(p[0] for p in ring) > self.x1 or max(p[1] for p in ring) < self.z0 or min(p[1] for p in ring) > self.z1:
            return False
        x0, z0, x1, z1 = self.lines
        lx, lz, hx, hz = min(p[0] for p in ring), min(p[1] for p in ring), max(p[0] for p in ring), max(p[1] for p in ring)
        close = np.flatnonzero((np.minimum(x0, x1) <= hx) & (np.maximum(x0, x1) >= lx) & (np.minimum(z0, z1) <= hz) & (np.maximum(z0, z1) >= lz))
        return self.inside(*ring[0]) or any(meets(self.walls[i][:2], self.walls[i][2:4], ring) for i in close.tolist())

    def roof(self, x, z):
        """Height of the roof above a place."""
        if not self.roofs:
            return None
        if self.tops is None:
            self.tops = np.array(self.roofs).transpose(1, 2, 0)
        (ax, ay, az), (bx, by, bz), (cx, cy, cz) = self.tops
        total = (bx - ax) * (cz - az) - (bz - az) * (cx - ax)
        u, v = ((cx - bx) * (z - bz) - (cz - bz) * (x - bx)) / total, ((ax - cx) * (z - cz) - (az - cz) * (x - cx)) / total
        y = (ay * u + by * v + cy * (1 - u - v))[(u > -.01) & (v > -.01) & (u + v < 1.01)]
        return float(y.max()) if len(y) else None

    def hits(self, a, b):
        """Places (0..1) where a line crosses the walls."""
        out = []
        for w in self.walls:
            p, q = w[:2], w[2:4]
            s, t = turn(p, q, a), turn(p, q, b)
            if s * t < 0 and turn(a, b, p) * turn(a, b, q) < 0:
                out.append(s / (s - t))
        return sorted(out)


def spans_outside(a, b, boxes):
    """Parts (from, to, 0..1) of the line a-b that are in none of the boxes."""
    cuts = {0.0, 1.0}
    for box in boxes:
        for p, q in zip(box.ring, box.ring[1:] + box.ring[:1]):
            s, t = turn(p, q, a), turn(p, q, b)
            if s * t < 0:
                cuts.add(s / (s - t))
    cuts, out = sorted(cuts), []
    for s, t in zip(cuts, cuts[1:]):
        m = (s + t) / 2
        x, z = a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m
        if (t - s) * math.dist(a, b) > .03 and not any(box.holds(x, z) for box in boxes):
            if out and out[-1][1] == s:
                out[-1] = (out[-1][0], t)
            else:
                out.append((s, t))
    return out


def spans_inside(a, b, boxes):
    """Parts of the line a-b that are in boxes: (from, to, those boxes)."""
    cuts, out = {0.0, 1.0}, []
    for box in boxes:
        for p, q in zip(box.ring, box.ring[1:] + box.ring[:1]):
            s, t = turn(p, q, a), turn(p, q, b)
            if s * t < 0:
                cuts.add(s / (s - t))
    cuts = sorted(cuts)
    for s, t in zip(cuts, cuts[1:]):
        x, z = a[0] + (b[0] - a[0]) * (s + t) / 2, a[1] + (b[1] - a[1]) * (s + t) / 2
        there = [box for box in boxes if box.holds(x, z, 0)]
        if there and (t - s) * math.dist(a, b) > .02:
            out.append((s, t, there))
    return out


def grown(p, by):
    """A level convex polygon (x, y, z), a little larger on all sides."""
    flat, out = [(x, z) for x, _, z in p], []
    if sum(turn(flat[0], flat[k], flat[k + 1]) for k in range(1, len(flat) - 1)) < 0:
        p, flat = p[::-1], flat[::-1]
    out_of = []
    for a, b in zip(flat, flat[1:] + flat[:1]):
        d = math.dist(a, b)
        out_of.append(((b[1] - a[1]) / d, (a[0] - b[0]) / d) if d > 1e-6 else None)
    if None in out_of:
        return p
    for k, (x, y, z) in enumerate(p):
        (ax, az), (bx, bz) = out_of[k - 1], out_of[k]
        m = by / max(.3, 1 + ax * bx + az * bz)
        out.append((x + (ax + bx) * m, y, z + (az + bz) * m))
    return out


class Passages:
    """faces: triangles (n,3,3) of all buildings, owner: their building, walls: (x0, z0, x1, z1, low, high) and
    wall_owner. nodes, edges: the roads as the game has them. narrow: buildings in which any road that touches
    them makes an opening, even if its middle stays outside."""

    def __init__(self, terrain, faces, owner, walls, wall_owner, nodes, edges, narrow=()):
        self.triangles = []   # as in RoadSheets: they become part of the roads
        self.sides = []       # walls along the road: start, end and a point on the road
        self.kept, self.new, self.source = np.ones(len(faces), bool), [], []
        self.count, self.gaps, self.places = 0, 0, []
        self.walls, self.wall_owner, self.wall_cells = walls, wall_owner, defaultdict(list)
        for i, (x0, z0, x1, z1, *_) in enumerate(walls):
            for cx in range(int(min(x0, x1) // CELL), int(max(x0, x1) // CELL) + 1):
                for cz in range(int(min(z0, z1) // CELL), int(max(z0, z1) // CELL) + 1):
                    self.wall_cells[cx, cz].append(i)
        mine, rows = defaultdict(list), defaultdict(list)
        for i, b in enumerate(wall_owner):
            mine[b].append(i)
        pieces = self.pieces(terrain, nodes, edges)
        near = defaultdict(list)
        for i, p in enumerate(pieces):
            for cx in range(int(p.box[0] // CELL), int(p.box[2] // CELL) + 1):
                for cz in range(int(p.box[1] // CELL), int(p.box[3] // CELL) + 1):
                    near[cx, cz].append(i)
        found = defaultdict(set)
        narrow = set(narrow)
        foot = {}   # the foot of a wall may slope: this is how low it is at each corner
        corners = lambda i: [(wall_owner[i], round(walls[i][k], 1), round(walls[i][k + 1], 1)) for k in (0, 2)]
        for i, w in enumerate(walls):
            for c in corners(i):
                foot[c] = min(foot.get(c, w[4]), w[4])
        for i, (x0, z0, x1, z1, low, high) in enumerate(walls):
            if not any((x // CELL, z // CELL) in near for x in (x0, x1) for z in (z0, z1)) and math.dist((x0, z0), (x1, z1)) < CELL:
                continue
            box = min(x0, x1), min(z0, z1), max(x0, x1), max(z0, z1)
            lowest = min(foot[c] for c in corners(i))
            for cx in range(int(min(x0, x1) // CELL), int(max(x0, x1) // CELL) + 1):
                for cz in range(int(min(z0, z1) // CELL), int(max(z0, z1) // CELL) + 1):
                    for k in near.get((cx, cz), ()):
                        p = pieces[k]
                        # the foot of a tall building must not hang into the headroom. Canopies may
                        if p.box[0] > box[2] or p.box[2] < box[0] or p.box[1] > box[3] or p.box[3] < box[1] or k in found[wall_owner[i]] or (lowest > p.ya + p.head - .3 if high > p.ya + p.head + 3 else low > p.ya + 1.5) or high < p.ya + .3:
                            continue
                        if meets((x0, z0), (x1, z1), p.ring if wall_owner[i] in narrow else p.lane):
                            found[wall_owner[i]].add(k)
        found = {b: v for b, v in found.items() if v}
        chosen = np.isin(owner, list(found))
        for i in np.flatnonzero(chosen).tolist():
            rows[int(owner[i])].append(i)
        self.dropped = set()
        joined = defaultdict(list)
        for k, p in enumerate(pieces):
            joined[p.a].append(k); joined[p.b].append(k)
        for b, ks in found.items():
            building = Building([tuple(map(tuple, f)) for f in faces[rows[b]].tolist()], [walls[i] for i in mine[b]])
            for cx in range(int(building.x0 // CELL), int(building.x1 // CELL) + 1):   # pieces that are wholly inside
                for cz in range(int(building.z0 // CELL), int(building.z1 // CELL) + 1):
                    for k in near.get((cx, cz), ()):
                        if k not in ks and abs(pieces[k].ya - building.walls[0][4]) < 12 and any(building.inside(*q) for q in (pieces[k].a, pieces[k].b)):
                            ks.add(k)
            todo = list(ks)
            while todo:   # roads leave at an angle, so the next pieces may still touch the building
                p = pieces[todo.pop()]
                for k in joined[p.a] + joined[p.b]:
                    if k not in ks and (building.touches(pieces[k].ring)):
                        ks.add(k); todo.append(k)
            self.owner = b
            self.open(building, rows[b], [pieces[k] for k in sorted(ks)])
            self.dropped |= set(mine[b])

    def pieces(self, terrain, nodes, edges):
        links, out = defaultdict(int), []
        for a, b, _ in edges:
            links[a] += 1; links[b] += 1
        mouths = {n for a, b, e in edges if e.covered for n in (a, b)}
        for a, b, e in edges:
            if e.covered:
                continue
            (x0, z0, h0), (x1, z1, h1) = nodes[a], nodes[b]
            d = math.dist((x0, z0), (x1, z1))
            if d < .1:
                continue
            n, wide = max(1, math.ceil(d / PIECE)), e.half + SIDE
            at = [(x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n) for k in range(n + 1)]
            y = [terrain.at(*p) + h0 + (h1 - h0) * k / n for k, p in enumerate(at)]
            head, deep = HIGH_HEAD if e.kind not in ('service', 'residential', 'unclassified') else HEAD, 1.0 if max(h0, h1) > 2 else 4.0
            for k in range(n):
                before = .05 if k else wide * .45 if links[a] > 1 else ENDS
                after = .05 if k < n - 1 else wide * .45 if links[b] > 1 else ENDS
                into = [side for side, end in ((3, a if k == 0 else None), (1, b if k == n - 1 else None)) if end in mouths]
                out.append(Piece(at[k], at[k + 1], y[k], y[k + 1], wide, before, after, head, deep, into))
        return out

    def beyond(self, a, b):
        """How far from b, going on from a, the next building begins. 0 if there is none close by."""
        d = math.dist(a, b)
        end = b[0] + (b[0] - a[0]) / d * GAP, b[1] + (b[1] - a[1]) / d * GAP
        best = GAP
        for c in {(int(x // CELL), int(z // CELL)) for x, z in (b, end)}:
            for i in self.wall_cells.get(c, ()):
                if self.wall_owner[i] != self.owner:
                    p, q = self.walls[i][:2], self.walls[i][2:4]
                    s, t = turn(p, q, b), turn(p, q, end)
                    if s * t < 0 and turn(b, end, p) * turn(b, end, q) <= 0:
                        best = min(best, s / (s - t) * GAP)
        return best + .02 if best < GAP else 0

    def quad(self, a, b, c, d, colour):
        self.triangles += [((a, b, c), colour), ((a, c, d), colour)]

    def open(self, building, rows, boxes):
        self.count += 1
        boxes = self.widened(building, boxes)
        tops = {}
        for box in boxes:   # enough height for a passage?
            mid = [box.point(s, o) for s in np.linspace(box.start, box.end, 5) for o in (-box.wide * .8, 0, box.wide * .8)]
            above = [y - box.level(x, z) for x, z in mid if building.inside(x, z) and (y := building.roof(x, z)) is not None]
            tops[id(box)] = min(above, default=99) >= box.head + OVER
        closed = all(tops.values())   # one low piece opens the whole passage
        if not closed:
            self.gaps += 1
            for box in boxes:
                box.lid, box.head = box.head, 200.0
        x0, z0, x1, z1 = building.box
        close = np.zeros(len(rows), bool)
        for box in boxes:
            close |= (x0 < box.box[2]) & (x1 > box.box[0]) & (z0 < box.box[3]) & (z1 > box.box[1])
        for n in np.flatnonzero(close).tolist():
            i, face = rows[n], building.faces[n]
            parts = carve(face, boxes)
            if parts is None:
                continue
            self.kept[i] = False
            for p in parts:
                for k in range(1, len(p) - 1):
                    if area([p[0], p[k], p[k + 1]]) > 1e-3:
                        self.new.append((p[0], p[k], p[k + 1])); self.source.append(i)
        for n, box in enumerate(boxes):
            others = [o for o in boxes if o is not box and o.box[0] < box.box[2] and o.box[2] > box.box[0] and o.box[1] < box.box[3] and o.box[3] > box.box[1]]
            for k, (a, b) in enumerate(zip(box.ring, box.ring[1:] + box.ring[:1])):
                if k not in box.into:
                    self.side(building, box, others, a, b, closed)
            if closed:
                self.ceiling(building, box, [(o, boxes.index(o) > n) for o in others])
        for w in building.walls:
            a, b = w[:2], w[2:4]
            left = spans_outside(a, b, boxes)
            at = lambda t: (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
            if closed and left != [(0.0, 1.0)]:
                self.frame(w, boxes, left, at)
        for box in boxes:
            if not closed:
                box.head = box.lid

    def widened(self, building, boxes):
        """Openings that would leave a thin piece of wall standing alone, such as a corner, take it with them."""
        boxes = list(boxes)
        for _ in range(3):
            solid, thin = defaultdict(int), []
            key = lambda p: (round(p[0], 1), round(p[1], 1))
            for n, w in enumerate(building.walls):
                a, b = w[:2], w[2:4]
                d = math.dist(a, b)
                for s, t in spans_outside(a, b, boxes):
                    ends = [key(p) for p, at_end in ((a, s < 1e-6), (b, t > 1 - 1e-6)) if at_end]
                    short = (t - s) * d < 1.0 and len(ends) < 2
                    for e in ends:
                        solid[e] += not short
                    if short:
                        thin.append((ends, [(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k) for k in (s, t)]))
            changed = False
            for ends, line in thin:
                if any(solid[e] for e in ends):
                    continue
                reach = lambda box: max(abs(box.place(*p)[1]) for p in line) + .1
                near = [k for k, box in enumerate(boxes) if box.wide < reach(box) < box.wide + 1.2 and all(box.start - .3 < box.place(*p)[0] < box.end + .3 for p in line)]
                if near:
                    k = min(near, key=lambda k: reach(boxes[k]) - boxes[k].wide)
                    boxes[k] = boxes[k].wider(reach(boxes[k]))
                    changed = True
            if not changed:
                break
        return boxes

    @staticmethod
    def behind(building, a, b, t, box):
        """None if a passage needs no wall at a place on the side a-b of its box, because the building was not cut
        there. Otherwise how far to move the wall inwards, so that it is not in the same plane as an outer wall."""
        d, m = math.dist(a, b), (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
        nx, nz = (a[1] - b[1]) / d, (b[0] - a[0]) / d
        c = box.point((box.start + box.end) / 2, 0)
        if (c[0] - m[0]) * nx + (c[1] - m[1]) * nz < 0:
            nx, nz = -nx, -nz
        if not building.inside(*m):
            return None
        thin = not building.inside(m[0] - nx * .06, m[1] - nz * .06) and building.inside(m[0] + nx * .06, m[1] + nz * .06)
        return (nx * .04, nz * .04) if thin else (0, 0)

    def side(self, building, box, others, a, b, closed):
        """Wall of the passage along one side of a box, where that is inside the building."""
        d = math.dist(a, b)
        hits = building.hits(a, b)
        cuts = [0.0, *hits, 1.0]
        for s, t in spans_outside(a, b, others):
            marks = sorted({s, t, *(c for c in cuts if s < c < t)})
            for u, v in zip(marks, marks[1:]):
                if (v - u) * d < .05:
                    continue
                m = (u + v) / 2
                shift = self.behind(building, a, b, m, box)
                if shift is None:
                    continue
                at = lambda t: (a[0] + (b[0] - a[0]) * t + shift[0], a[1] + (b[1] - a[1]) * t + shift[1])
                u, v = u - (self.beyond(at(m), at(u)) / d if u in hits else 0), v + (self.beyond(at(m), at(v)) / d if v in hits else 0)
                steps = 1 if closed else max(1, math.ceil((v - u) * d / 3))
                for k in range(steps):
                    f, g = (u + (v - u) * i / steps for i in (k, k + 1))
                    p, q = at(f), at(g)
                    low, high = [box.level(*r) - .6 for r in (p, q)], [box.level(*r) + box.head + LAP for r in (p, q)]
                    if not closed:   # up to the roof, measured just inside
                        near = lambda r, w: (r[0] + (w[0] - r[0]) * .02, r[1] + (w[1] - r[1]) * .02)
                        roofs = [building.roof(*near(p, q)), building.roof(*near(q, p))]
                        known = [y for y in roofs if y is not None]
                        if not known:
                            continue
                        high = [max(y if y is not None else known[0], l + .6) for y, l in zip(roofs, low)]
                    self.quad((p[0], low[0], p[1]), (q[0], low[1], q[1]), (q[0], high[1], q[1]), (p[0], high[0], p[1]), STONE)
                    self.sides.append((p, q, box.point((box.start + box.end) / 2, 0)))

        if closed:   # where another piece of road has a lower ceiling, the step up to this one
            for s, t, there in spans_inside(a, b, others):
                marks = sorted({s, t, *(c for c in cuts if s < c < t)})
                for u, v in zip(marks, marks[1:]):
                    shift = self.behind(building, a, b, (u + v) / 2, box)
                    if (v - u) * d > .02 and shift:
                        p, q, m = ((a[0] + (b[0] - a[0]) * k + shift[0], a[1] + (b[1] - a[1]) * k + shift[1]) for k in (u, v, (u + v) / 2))
                        other = max(there, key=lambda o: o.level(*m) + o.head)
                        low, high = ([o.level(*r) + o.head for r in (p, q)] for o in (other, box))
                        if high[0] + high[1] > low[0] + low[1] + .02:
                            self.quad((p[0], low[0], p[1]), (q[0], low[1], q[1]), (q[0], high[1], q[1]), (p[0], high[0], p[1]), STONE)

    def ceiling(self, building, box, others):
        """The ceiling of one piece of road, where no other piece has a higher one. others: (piece, comes later)."""
        height = lambda o, p: o.level(p[0], p[2]) + o.head
        for f in building.roofs:
            p = list(f)
            for k in range(4):
                p = clip(p, k, box, True)
                if len(p) < 3:
                    break
            else:
                parts = [[(x, box.level(x, z) + box.head, z) for x, _, z in p]]
                for other, later in others:
                    left = []
                    for q in parts:
                        rest = q
                        for k in range(4):
                            out = clip(rest, k, other, False)
                            if len(out) > 2 and area(out) > 1e-4:
                                left.append(out)
                            rest = clip(rest, k, other, True)
                            if len(rest) < 3:
                                break
                        else:   # under the other one: keep what is higher. The first of two at the same height stays
                            high = [height(box, c) - height(other, c) + (1e-6 if later else -1e-6) for c in rest]
                            keep = []
                            for i, c in enumerate(rest):
                                j = (i + 1) % len(rest)
                                if high[i] >= 0:
                                    keep.append(c)
                                if high[i] * high[j] < 0:
                                    t = high[i] / (high[i] - high[j])
                                    keep.append(tuple(c[a] + (rest[j][a] - c[a]) * t for a in range(3)))
                            if len(keep) > 2 and area(keep) > 1e-4:
                                left.append(keep)
                    parts = left
                for q in parts:
                    q = grown(q, OUT + .01)   # over the hairline gaps between the pieces
                    self.triangles += [((q[0], q[k], q[k + 1]), SHADE) for k in range(1, len(q) - 1)]
        for w in building.walls:   # on to the next building, if that is close
            a, b = w[:2], w[2:4]
            d = math.dist(a, b)
            nx, nz = (b[1] - a[1]) / d, (a[0] - b[0]) / d
            for s, t, _ in spans_inside(a, b, [box]):
                m = a[0] + (b[0] - a[0]) * (s + t) / 2, a[1] + (b[1] - a[1]) * (s + t) / 2
                k = -1 if building.inside(m[0] + nx * .1, m[1] + nz * .1) else 1
                far = self.beyond((m[0] - nx * k, m[1] - nz * k), m)
                if far:
                    c = [(a[0] + (b[0] - a[0]) * u + nx * k * o, a[1] + (b[1] - a[1]) * u + nz * k * o) for u, o in ((s, 0), (t, 0), (t, far), (s, far))]
                    self.quad(*((x, box.level(x, z) + box.head, z) for x, z in c), SHADE)

    def frame(self, wall, boxes, left, at):
        """Stone frame on both sides of a wall, around the opening in it."""
        a, b = wall[:2], wall[2:4]
        d = math.dist(a, b)
        nx, nz = -(b[1] - a[1]) / d * OUT, (b[0] - a[0]) / d * OUT
        marks = [0.0] + [v for s in left for v in s] + [1.0]
        for s, t in zip(marks[::2], marks[1::2]):
            if (t - s) * d < 1.5:
                continue
            m = at((s + t) / 2)
            box = next((q for q in boxes if q.holds(*m, 0)), None)
            if not box or wall[4] > box.level(*m) + box.head - .5:   # a wall that begins higher up needs no frame
                continue
            self.places.append((round(m[0]), round(m[1])))
            y = lambda k: box.level(*at(k))
            g = FRAME / d
            s0, t1 = max(0, s - g), min(1, t + g)
            for k in (-1, 1):
                p = lambda u, h: (at(u)[0] + nx * k, h, at(u)[1] + nz * k)
                self.quad(p(s0, y(s) + box.head), p(t1, y(t) + box.head), p(t1, y(t) + box.head + FRAME), p(s0, y(s) + box.head + FRAME), STONE)
                for u, v, e in ((s0, s, s), (t, t1, t)):
                    if (v - u) * d > .05:
                        self.quad(p(u, y(e) - .5), p(v, y(e) - .5), p(v, y(e) + box.head), p(u, y(e) + box.head), STONE)
            p = lambda u, k, h: (at(u)[0] + nx * k, h, at(u)[1] + nz * k)
            for u, there in ((s, (s - s0) * d > .05), (t, (t1 - t) * d > .05)):   # the thickness of the frame, unless the wall ends here
                if there:
                    self.quad(p(u, -1, y(u) - .5), p(u, 1, y(u) - .5), p(u, 1, y(u) + box.head), p(u, -1, y(u) + box.head), STONE)
            self.quad(p(s, -1, y(s) + box.head), p(s, 1, y(s) + box.head), p(t, 1, y(t) + box.head), p(t, -1, y(t) + box.head), STONE)
