"""Raised roads, cuttings and tunnels, built as closed surfaces.

All pieces of road that touch are cut into one mesh in which neighbours share their corner points. Every
triangle belongs to the roads that cover it, once per level. An edge with road on only one side is an outer
edge, and gets what belongs there: a barrier and the side of a deck, a retaining wall, or the wall of a tunnel.
So nothing can be left open where roads join, fork or run side by side.

An open cutting is a hole in the ground: export_map.py cuts self.holes out of the terrain and the painted streets.
Everything carries a light code as fourth colour value, which structureMaterial in the game reads.
"""
import math
from collections import defaultdict
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt
from river_bridges import build_bridges
from road_network import SHOULDER

DECK = 1.0            # thickness of a bridge deck
BARRIER = .85         # height of side barriers and parapets
THICK = .3            # and their thickness
EDGE_FROM = .6        # a drop deeper than this gets a barrier
SOLID_FROM = .4       # and so does a step between two roads side by side that is higher than this
SLIT = .5             # a hole in a road that is narrower than this on average is closed
CLEAR = 1.9           # no barrier stands closer than this to the middle of another road
CORNER = 1.0          # extra room between a barrier and a road that turns off
CEILING = 4.5         # clear height of a tunnel
LAP = .06             # walls reach this far above the ceiling: the game draws level pieces 2.5 cm higher (src/city/materials.ts)
LAMP_EVERY = 14.0
PILLAR_EVERY = 26.0
LEVEL = .5            # the foot of a ramp is this low. Its pavement ends where the asphalt of a street beside it begins
SAME = 1.5            # surfaces closer together in height than this are one road
WELD = .3             # and closer than this, one point
SNAP = .05            # corners closer together than this, seen from above, become one
THIN = .05            # a piece of pavement narrower than this is a rounding error, and becomes asphalt if it touches some
PATCH = 2.5           # and so does one of up to this many square metres that has asphalt almost all around it
FILL = [   # strips of ground left open between a road and the tunnel mouth beside it, closed by hand with pavement
    [(135.13, 2435.65), (138.13, 2434.45), (138.13, 2435.33), (138.0, 2435.6), (135.1, 2436.6), (134.87, 2436.44)]]   # Rua de Camilo Castelo Branco
OUTSIDE, INSIDE, LAMP = 255, 128, 0
MARKING, MARKING_INSIDE = 250, 120   # painted lines, which are drawn over the road. Also in src/city/tileFormat.ts
TUNNEL_WALL = 132     # lit like INSIDE, but only drawn on the side of its own tunnel: another one can be right behind it
CONCRETE, SHADE, BANK, KERB, DASH = '#b5aea2', '#8a847a', '#a3988a', '#b3a897', '#d9d4c8'
TILES, SOOT, ROOF, GLOW = '#cfc8b8', '#8f887b', '#5f5a52', '#ffe2ad'
FULL, ASPHALT = range(2)
RANK = ['service', 'residential', 'unclassified', 'tertiary', 'secondary', 'primary', 'trunk', 'motorway']


class Shape:
    """A piece of road seen from above. ring: its corners, anticlockwise in x and z."""
    __slots__ = ('ring', 'kind', 'way', 'p', 'q', 'yp', 'yq', 'covered', 'open', 'sunken', 'low', 'rank')


class Cell:
    """One level of road in one triangle."""
    __slots__ = ('tri', 'h', 'covered', 'cut', 'open', 'over', 'ways', 'colour', 'top', 'partner')


class RoadSheets:
    def __init__(self, net, road_colours, between=()):
        self.net, self.colours = net, road_colours
        self.triangles = []   # ((x, y, z) * 3, colour, light)
        self.holes = []       # ((x, z) * 3): openings in the ground
        self.light = OUTSIDE
        self.pillars = self.portals = self.steps = self.blocked = self.slits = self.flush = 0
        self.feet, self.shade = [], []   # ((x, z) * 3): where bridges stand on the ground, and where they are too low for trees
        self.hanging = []     # ((x, z) * 3, y): the undersides of bridges, for houses below them
        self.spans = build_bridges(self)
        self.special = [net.raised(e) or net.sunken(e) for e in net.edges]
        self.shapes, self.creases, self.lines, self.butt = [], [], [], set()
        self.twisted = []  # shapes left out because their outline crosses itself
        self.guards = []   # barriers along the edges of roads, from above
        for w in range(len(net.ways)):
            self.outline(w)
        self.knots()
        self.fill()
        for ring, way, p, q, yp, yq, edge in between:   # narrow strips between the directions of a motorway
            self.add(ring, FULL, way, p, q, yp, yq, edge, True)
        for group in self.clusters():
            self.sheet(group)
        self.light = OUTSIDE

    def quad(self, a, b, c, d, colour):
        self.triangles += [((a, b, c), colour, self.light), ((a, c, d), colour, self.light)]

    # ------------------------------------------------------ roads from above
    def onward(self, node, edge, towards):
        """Direction of the road that best continues from the end of a way, so the pieces join neatly."""
        net, best, found = self.net, .7, towards
        for i in net.links[node]:
            if i == edge:
                continue
            e = net.edges[i]
            b = e.b if e.a == node else e.a
            dx, dz = net.pos[b][0] - net.pos[node][0], net.pos[b][1] - net.pos[node][1]
            d = math.hypot(dx, dz)
            dot = (dx * towards[0] + dz * towards[1]) / d
            if dot > best:
                best, found = dot, (dx / d, dz / d)
        return found

    def width(self, way, i, off):
        """An offset from the middle of a way at point i, brought in where another road is in the way."""
        v = self.net.beside_wall.get((way, i, int(off > 0)))
        return max(-v[0], min(v[0], off)) if v else off

    def add(self, ring, kind, way, p, q, yp, yq, edge, low):
        s = Shape()
        s.ring, s.kind, s.way, s.p, s.q, s.yp, s.yq = ring, kind, way, p, q, yp, yq
        s.covered, s.open, s.sunken, s.low, s.rank = edge.covered, edge.open, self.net.sunken(edge), low, RANK.index(edge.kind)
        self.shapes.append(s)

    def outline(self, way):
        """The raised and sunken pieces of one way: full width and asphalt. Lines: see lane_lines.py and street_marks.py."""
        net, (line, info, first) = self.net, self.net.ways[way]
        n, up = len(line), self.special[first:first + len(line) - 1]
        if not any(up):
            return
        half = net.halves[way] or net.wide[way] or [info[2]] * n   # at every point
        pieces = net.edges[first:first + n - 1]
        def beside(cut):   # room beside the asphalt: streets have no pavement where they run in a cutting
            return max((e.full - e.half for e, k in zip(pieces, up) if k and (net.halves[way] or net.sunken(e) == cut)), default=0)
        extra = {cut: beside(cut) for cut in (False, True)}
        pos, y, h = [net.pos[a] for a in line], [net.y[a] for a in line], [net.h[a] for a in line]
        dirs = [((q[0] - p[0]) / math.dist(p, q), (q[1] - p[1]) / math.dist(p, q)) for p, q in zip(pos, pos[1:])]
        back = self.onward(line[0], first, (-dirs[0][0], -dirs[0][1]))
        ahead = self.onward(line[-1], first + n - 2, dirs[-1])
        if line[0] == line[-1]:   # a loop can end at a sharp angle to its beginning
            self.butt.add(line[0])
        side = []   # sideways vector at every point, long enough to keep the width constant in bends
        for i in range(n):
            a, b = dirs[i - 1] if i else (-back[0], -back[1]), dirs[i] if i < n - 1 else ahead
            mx, mz = -(a[1] + b[1]), a[0] + b[0]
            m, own = math.hypot(mx, mz), dirs[min(i, n - 2)]
            k = 1 / max(.01, (mx * -own[1] + mz * own[0]) / m) if m > .3 else 9
            side.append((mx / m * k, mz / m * k) if k < 1.6 else None)
        def at(i, off, d):
            sx, sz = side[i] or (-d[1], d[0])
            return pos[i][0] + sx * off, pos[i][1] + sz * off
        i = 0
        while i < n - 1:
            if not up[i]:
                i += 1
                continue
            j, e, d = self.stretch(way, line, pos, h, y, dirs, up, first, i), net.edges[first + i], dirs[i]
            more = extra[net.sunken(e)]
            full = [v + more for v in half]
            flat = [min(v, v + more - SHOULDER) for v in half]
            w = lambda k, off: self.width(way, k, off)
            low = min(abs(h[i]), abs(h[j])) < 3.5
            def ring(o):
                while True:
                    r = [at(i, w(i, -o[i]), d), at(j, w(j, -o[j]), d), at(j, w(j, o[j]), d), at(i, w(i, o[i]), d)]
                    if all((b[0] - a[0]) * d[0] + (b[1] - a[1]) * d[1] > .05 for a, b in ((r[0], r[1]), (r[3], r[2]))) or not (side[i] or side[j]):
                        return r
                    side[i] = side[j] = None   # the bend is too sharp for such a short piece
            wide = ring(full)
            for k in (i, j):
                if not side[k]:
                    self.butt.add(line[k])
            if low and max(abs(h[i]), abs(h[j])) > SOLID_FROM and math.dist(pos[i], pos[j]) > 4:   # so that a barrier can end where a road joins
                m = lambda a, b: ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
                wide = [wide[0], m(*wide[:2]), wide[1], wide[2], m(*wide[2:]), wide[3]]
            ends = pos[i], pos[j], y[i], y[j], e, low
            self.add(wide, FULL, way, *ends)
            self.add(ring(half) if more > .01 else wide, ASPHALT, way, *ends)
            if low and flat[i] < half[i] - .05:
                r = ring(flat)
                self.creases += [(r[0], r[1]), (r[3], r[2])]
            i = j

    def stretch(self, way, line, pos, h, y, dirs, up, first, i):
        """Furthest point that can be joined to point i with one straight, evenly sloping piece."""
        net, j, n = self.net, i + 1, len(line)
        e = net.edges[first + i]
        while j < n - 1 and up[j] and net.edges[first + j].open == e.open and net.edges[first + j].covered == e.covered and len(net.links[line[j]]) == 2:
            k = j + 1
            d = math.dist(pos[i], pos[k])
            if any((way, m, s) in net.beside_wall for m in range(i, k + 1) for s in (0, 1)) or min(map(abs, h[i:k + 1])) < 3:
                break
            if d > 26 or dirs[i][0] * dirs[j][0] + dirs[i][1] * dirs[j][1] < .9985:
                break
            if any(abs(v[i] + (v[k] - v[i]) * math.dist(pos[i], pos[m]) / d - v[m]) > .05 for v in (y, net.halves[way] or net.wide[way] or y) for m in range(i + 1, k)):
                break
            j = k
        return j

    def knots(self):
        """Round pieces at junctions, which close the notches between roads that leave at an angle."""
        net = self.net
        around = defaultdict(list)
        for i, e in enumerate(net.edges):
            if self.special[i]:
                around[e.a].append(e); around[e.b].append(e)
        for a, own in around.items():
            on = [net.line_of.get(e.way) for e in own]   # fast roads carry on without one, also where slip roads join
            if None not in on and max(map(on.count, on)) > 1 and a not in self.butt:
                continue
            if len({e.covered for e in own}) > 1:   # the mouth of a tunnel, which only needs one in a sharp bend
                (ax, az), (bx, bz) = ((k * (1 if e.a == a else -1) for k in net.direction(e)) for e in own[:2])
                if len(own) > 2 or ax * bx + az * bz < -.7 and a not in self.butt:
                    continue
            elif not (a in self.butt or len(own) > 2 or len({(e.way, net.halves[e.way] and e.full) for e in own}) > 1):
                continue
            room = [v for e in own if e.limit for v in e.limit[e.b == a]]
            x, z = net.pos[a]
            for kind, r in ((FULL, min(e.full for e in own)), (ASPHALT, min(e.half for e in own))):
                r = min([r - .01, *(v - .01 for v in room)])
                ring = [(x + r * math.cos(k * math.pi / 6), z + r * math.sin(k * math.pi / 6)) for k in range(12)]
                self.add(ring, kind, own[0].way, (x, z), (x + .01, z), net.y[a], net.y[a], max(own, key=lambda e: (e.covered, e.open)), abs(net.h[a]) < 3.5)
                self.shapes[-1].rank = min(RANK.index(e.kind) for e in own)   # it shows least in the colour of the smallest road

    def fill(self):
        """Pavement in the strips of FILL, as a part of the raised road nearest to each."""
        net = self.net
        for ring in FILL:
            x, z = (sum(p[k] for p in ring) / len(ring) for k in (0, 1))
            near = [(net.distance(net.edges[i], x, z)[0], i) for i in net.near(x, z) if net.raised(net.edges[i]) and not net.edges[i].covered]
            if near:
                e = net.edges[min(near)[1]]
                self.add(ring, FULL, e.way, net.pos[e.a], net.pos[e.b], net.y[e.a], net.y[e.b], e, True)

    def clusters(self):
        """Shapes that may touch, together with the streets on the ground around them."""
        parent = list(range(len(self.shapes)))
        def find(i):
            while parent[i] != i:
                parent[i] = parent[parent[i]]
                i = parent[i]
            return i
        self.squares, first = [], {}
        for i, s in enumerate(self.shapes):
            xs, zs = [p[0] for p in s.ring], [p[1] for p in s.ring]
            own = [(a, b) for a in range(int((min(xs) - .5) // 8), int((max(xs) + .5) // 8) + 1) for b in range(int((min(zs) - .5) // 8), int((max(zs) + .5) // 8) + 1)]
            for k in own:
                parent[find(i)] = find(first.setdefault(k, i))
        groups = defaultdict(list)
        for i in range(len(self.shapes)):
            groups[find(i)].append(self.shapes[i])
        return groups.values()

    # ------------------------------------------------------------- one mesh
    def sheet(self, shapes):
        net, ground = self.net, self.net.terrain
        points, ids, faces, lines = [], {}, [], set()
        cx, cz = map(round, shapes[0].ring[0])   # small numbers are more exact
        def point(p):
            k = round(p[0] * 100), round(p[1] * 100)
            if k not in ids:
                ids[k] = len(points); points.append(Vector((k[0] / 100 - cx, k[1] / 100 - cz)))
            return ids[k]
        def loop(ring):
            r = [point(p) for p in ring]
            return [a for a, b in zip(r, r[-1:] + r[:-1]) if a != b]
        kept = []
        for s in shapes:
            r = loop(s.ring)
            if twisted([points[k] for k in r]):   # it would cover everything around it instead
                self.twisted.append(s.ring[0])
            elif len(set(r)) == len(r) > 2:
                kept.append(s); faces.append(r)
        shapes = kept
        own = {(int(x // 25), int(z // 25)) for s in shapes for x, z in s.ring}
        level_with = {}   # asphalt of streets on the ground, where no pavement of a raised road may lie: face -> rank
        for i in {i for k in own for i in net.grid.get(k, ()) if not self.special[i]}:   # these also end barriers where they join
            e = net.edges[i]
            (dx, dz), f = net.direction(e), e.full
            faces.append(loop([(p[0] - dz * o, p[1] + dx * o) for p, o in ((net.pos[e.a], -f), (net.pos[e.b], -f), (net.pos[e.b], f), (net.pos[e.a], f))]))
            if not e.covered:
                f = e.half
                p, q = ((net.pos[n][0] + dx * s, net.pos[n][1] + dz * s) for n, s in ((e.a, -.5 * (len(net.links[e.a]) > 1)), (e.b, .5 * (len(net.links[e.b]) > 1))))   # no gaps in bends
                r = loop([(c[0] - dz * o, c[1] + dx * o) for c, o in ((p, -f), (q, -f), (q, f), (p, f))])
                if len(set(r)) == 4:
                    level_with[len(faces)] = RANK.index(e.kind)
                    faces.append(r)
        g, x0, z0 = getattr(ground, 'grid', 10.0), getattr(ground, 'x0', 0.0), getattr(ground, 'z0', 0.0)
        for s in shapes:   # near the ground, the road has the same folds as the ground
            if s.kind == FULL and s.low and not s.covered:
                xs, zs = [p[0] for p in s.ring], [p[1] for p in s.ring]
                for i in range(int((min(xs) - x0) // g), int((max(xs) - x0) // g) + 1):
                    for j in range(int((min(zs) - z0) // g), int((max(zs) - z0) // g) + 1):
                        a, b, c, d = (point((x0 + (i + u) * g, z0 + (j + v) * g)) for u, v in ((0, 0), (1, 0), (0, 1), (1, 1)))
                        lines |= {(a, b), (a, c), (a, d), (b, d), (c, d)}
        lines = [l for l in lines | {(point(a), point(b)) for a, b in self.creases_in(shapes)} if l[0] != l[1]]
        v, _, tris, _, _, source = delaunay_2d_cdt(points, lines, faces, 0, 1e-3)
        v = np.array([(p.x, p.y) for p in v], np.float64) + [cx, cz]
        tris = np.array([t[:3] for t in tris], int)
        if doubled(v, tris).sum() < 0:   # all of them the same way round, also those without any area
            tris = tris[:, ::-1]
        tris, kept = collapse(v, tris)
        beside = [max((level_with[f] for f in source[t] if f in level_with), default=-1) for t in kept.tolist()]
        source = [[f for f in source[t] if f < len(shapes)] for t in kept.tolist()]
        area = np.abs(doubled(v, tris))
        mend(v, tris, area, source, [s.kind == FULL for s in shapes])
        middle = v[tris].mean(1)
        under = ground.many(middle[:, 0], middle[:, 1]) if hasattr(ground, 'many') else np.zeros(len(middle))
        # which road pieces cover each triangle, and how high they are at its middle and corners
        who, what = [], []
        for t, o in enumerate(source):
            for f in o:
                who.append(t); what.append(f)
        extra = self.between([t for t in range(len(tris)) if area[t] > 1e-5 and not source[t]], middle, shapes)
        for t, f in extra:
            who.append(t); what.append(f)
        filled = {t for t, _ in extra}
        who, what = np.array(who, int), np.array(what, int)
        p, q = np.array([s.p for s in shapes]), np.array([s.q for s in shapes])
        yp, yq = np.array([s.yp for s in shapes]), np.array([s.yq for s in shapes])
        def level(xz):
            d = q[what] - p[what]
            t = np.clip(((xz - p[what]) * d).sum(1) / (d * d).sum(1), 0, 1)
            return yp[what] + (yq[what] - yp[what]) * t
        at = [level(middle[who])] + [level(v[tris[who, k]]) for k in range(3)]
        order = np.lexsort((at[0], who))
        if not len(order):
            return
        # pieces at about the same height in a triangle form one level of road
        who, what, middle_y, corner = who[order], what[order], at[0][order], np.stack(at[1:], 1)[order]
        first = np.flatnonzero(np.r_[True, (who[1:] != who[:-1]) | (middle_y[1:] - middle_y[:-1] >= SAME)])
        kind, rank = (np.array([getattr(s, k) for s in shapes])[what] for k in ('kind', 'rank'))
        covered, opened, sunken = (np.array([getattr(s, k) for s in shapes], bool)[what] for k in ('covered', 'open', 'sunken'))
        some = lambda v: np.logical_or.reduceat(v, first)
        is_road, all_covered = some(kind == FULL), ~some(~covered)
        is_open, is_cut = some(opened & (kind == FULL)) & ~all_covered, some(sunken) & ~all_covered
        best = np.maximum.reduceat(np.where(kind == ASPHALT, rank, -1), first)
        wanted = np.add.reduceat(corner, first) / np.diff(np.r_[first, len(who)])[:, None]
        way_of, seen = np.array([s.way for s in shapes])[what].tolist(), {}
        ends, cells, last = np.r_[first[1:], len(who)].tolist(), [], -1
        up = middle_y[first] - under[who[first]]
        lists = (x.tolist() for x in (first, tris[who[first]], who[first], is_road, all_covered, is_open, is_cut, best, up))
        for (i, tri, t, road, inside, above, below, r, up), j in zip(zip(*lists), ends):
            if road:
                if r < 0 and not inside and not below and abs(up) < LEVEL:
                    r = beside[t]
                c, w = Cell(), frozenset(way_of[i:j])
                c.tri, c.ways, c.partner, c.covered, c.cut = tri, seen.setdefault(w, w), [None] * 3, inside, below
                c.over = t == last and not cells[-1].covered   # another road passes below
                c.open, last = above or c.over, t
                c.colour = CONCRETE if t in filled else self.colours[RANK[r]] if r >= 0 else KERB
                cells.append(c)
        if not cells:
            return
        wanted, corners = wanted[is_road], tris[who[first]][is_road]
        key, back = np.unique(corners.ravel().astype(np.int64) * 100000 + (wanted.ravel() * 4).round().astype(np.int64) + 5000, return_inverse=True)
        heights = net.surfaces(v[key // 100000], (key % 100000 - 5000) / 4)[back].reshape(-1, 3)
        floor = ground.many(v[:, 0], v[:, 1]) if hasattr(ground, 'many') else np.zeros(len(v))
        self.v, self.g = [tuple(q) for q in v.tolist()], floor.tolist()
        self.weld(cells, corners, heights)
        self.connect(cells)
        self.recolour(cells)
        self.close(cells, tris)
        self.emit(cells)

    def creases_in(self, shapes):
        """Creases of the ways in this group, each used once."""
        if not hasattr(self, 'crease_at'):
            self.crease_at = defaultdict(list)
            for a, b in self.creases:
                self.crease_at[int(a[0] // 25), int(a[1] // 25)].append((a, b))
        return [l for k in {(int(x // 25), int(z // 25)) for s in shapes if s.low for x, z in s.ring} for l in self.crease_at.pop(k, ())]

    def between(self, loose, middle, shapes):
        """Slivers between two roads that end at a line between them. They go to the lower road."""
        net, out = self.net, []
        by_edge = defaultdict(list)
        for f, s in enumerate(shapes):
            if s.kind == FULL:
                by_edge[s.way].append(f)
        for t in loose:
            x, z = middle[t].tolist()
            found = []
            for i in net.near(x, z):
                e = net.edges[i]
                if not e.limit or not self.special[i]:
                    continue
                (ax, az), (dx, dz) = net.pos[e.a], net.direction(e)
                s, off, l = (x - ax) * dx + (z - az) * dz, (z - az) * dx - (x - ax) * dz, math.dist(net.pos[e.a], net.pos[e.b])
                if -.1 <= s <= l + .1:
                    p, q = (v[int(off > 0)] for v in e.limit)
                    beyond = abs(off) - p - (q - p) * max(0, min(1, s / l))
                    if min(p, q) < e.full and 0 < beyond < .45:
                        found.append((net.y[e.a] + (net.y[e.b] - net.y[e.a]) * s / l, i, e.way))
            if len({w for _, _, w in found}) > 1:
                y, i, w = min(found)
                near = [f for f in by_edge[w] if abs(shapes[f].yp - y) < 3 and math.dist(shapes[f].p, (x, z)) < 40]
                if near:
                    out.append((t, min(near, key=lambda f: segment_distance(x, z, *shapes[f].p, *shapes[f].q))))
        return out

    def weld(self, cells, corners, heights):
        """Gives cells that meet at a point the same height there, unless there is a real step."""
        order = np.lexsort((heights.ravel(), corners.ravel()))
        h, at = heights.ravel()[order], corners.ravel()[order]
        new = np.r_[True, (at[1:] != at[:-1]) | (h[1:] - h[:-1] > WELD)]
        group = np.cumsum(new) - 1
        mean = (np.bincount(group, h) / np.bincount(group))[group]
        ground = np.array(self.g)[at]
        mean = np.where(np.abs(mean - ground) < .02, ground, mean)
        out = np.empty(len(h)); out[order] = mean
        for c, q in zip(cells, out.reshape(-1, 3).tolist()):
            c.h = q
            g = [self.g[a] for a in c.tri]
            c.cut = c.cut and any(p < b - .005 for p, b in zip(q, g))
            c.top = [max(p + 2.8, min(p + CEILING, b - .1)) for p, b in zip(q, g)] if c.covered else None
        for c, d in zip(cells, cells[1:]):   # levels of one triangle follow each other from low to high
            if c.covered and c.tri == d.tri:
                c.top = [max(p + 2.2, min(t, u - .35)) for p, t, u in zip(c.h, c.top, d.h)]

    def connect(self, cells):
        """Finds the neighbour of every cell across each of its edges, and which other levels are there."""
        self.sides = sides = defaultdict(lambda: ([], []))
        for c in cells:
            for k in range(3):
                a, b = c.tri[k], c.tri[(k + 1) % 3]
                sides[min(a, b), max(a, b)][a > b].append((c, k))
        for left, right in sides.values():
            self.pair(left, right)

    def recolour(self, cells):
        """At the end of a ramp, the pavement and the asphalt end on the same line. Where rounding leaves a sliver of pavement
        beyond the asphalt, its edge would show as a light line across the road."""
        for c in cells:
            if c.colour != KERB:
                continue
            p = [self.v[k] for k in c.tri]
            sides = [math.dist(p[k], p[(k + 1) % 3]) for k in range(3)]
            across = abs((p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0])) / (max(sides) or 1)
            road = [(l, o[0].colour) for l, o in zip(sides, c.partner) if o and o[0].colour not in (KERB, CONCRETE)]
            if across < THIN and road:
                c.colour = max(road)[1]
        driven = []   # pavement across the mouth of a street, where cars drive over it
        for c in cells:
            if c.colour == KERB and not c.open:
                for k, o in enumerate(c.partner):
                    colour = None if o else self.lies_across(self.v[c.tri[k]], self.v[c.tri[(k + 1) % 3]], (c.h[k] + c.h[(k + 1) % 3]) / 2)
                    if colour:
                        c.colour = colour; driven.append(c)
                        break
        for c in driven:   # and the other half of each strip
            for o in c.partner:
                if o and o[0].colour == KERB and sum(bool(q) and q[0].colour not in (KERB, CONCRETE) for q in o[0].partner) > 1:
                    o[0].colour = c.colour; driven.append(o[0])
        seen = set()
        for first in cells:   # patches where two pieces of road meet
            if first.colour != KERB or id(first) in seen:
                continue
            seen.add(id(first))
            patch, around, colour, area = [first], [0.0, 0.0], None, 0.0
            for c in patch:   # grows
                p = [self.v[k] for k in c.tri]
                area += abs((p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0])) / 2
                for k, o in enumerate(c.partner):
                    a, b = p[k], p[(k + 1) % 3]
                    if o and o[0].colour == KERB:
                        if id(o[0]) not in seen:
                            seen.add(id(o[0])); patch.append(o[0])
                        continue
                    here = o[0].colour if o and o[0].colour != CONCRETE else None if o else self.street((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (c.h[k] + c.h[(k + 1) % 3]) / 2)
                    around[here is None] += math.dist(a, b)
                    colour = colour or here
            if area <= PATCH and around[1] < .1 * around[0]:
                for c in patch:
                    c.colour = colour

    def street(self, x, z, y):
        """The colour of the street on the ground at a point, if there is one."""
        net = self.net
        for i in net.near(x, z):
            e = net.edges[i]
            if not self.special[i] and not e.covered:
                d, h = net.distance(e, x, z)
                if d < e.half and abs(h - y) < LEVEL:
                    return self.colours[e.kind]

    def lies_across(self, p, q, y):
        """Whether an outer edge crosses a road from side to side, where cars drive on to a street on the ground. Returns the
        colour of that street."""
        net, x, z, l = self.net, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, math.dist(p, q) or 1
        beyond = self.street(x + (q[1] - p[1]) / l * .4, z - (q[0] - p[0]) / l * .4, y)
        for i in net.near(x, z) if beyond else ():
            e = net.edges[i]
            (dx, dz), (d, h) = net.direction(e), net.distance(e, x, z)
            if d < e.half - .3 and abs(h - y) < LEVEL and abs((q[0] - p[0]) * dx + (q[1] - p[1]) * dz) / l < .8 and not e.covered:
                return beyond

    def pair(self, left, right):
        """Joins the cells on both sides of an edge, those closest in height first."""
        pairs = []
        for c, k in left:
            for d, m in right:
                gap = max(abs(c.h[k] - d.h[(m + 1) % 3]), abs(c.h[(k + 1) % 3] - d.h[m]))
                if gap <= SOLID_FROM or gap < 1.2 and c.ways & d.ways:
                    pairs.append((gap, id(c), c, k, d, m))
        for gap, _, c, k, d, m in sorted(pairs, key=lambda p: p[:2]):
            if c.partner[k] is None and d.partner[m] is None:
                c.partner[k], d.partner[m] = (d, m), (c, k)

    def close(self, cells, tris):
        """Closes slits: narrow holes with road all round them at one height, left where two outlines nearly meet.
        A slit would get a barrier on both sides, in the middle of the road."""
        v, sides = self.v, self.sides
        across = {(t[k], t[(k + 1) % 3]): t for t in map(tuple, tris.tolist()) for k in range(3)}
        levels, tried, new, touched = defaultdict(list), set(), [], set()
        for c in cells:
            levels[tuple(c.tri)].append(c)
        def hole(c, k):
            """The triangles of the hole beside an edge, and the heights of the road round it, or None."""
            a, b = c.tri[k], c.tri[(k + 1) % 3]
            found, heights, todo, area, round_ = {}, defaultdict(list), [((b, a), (c.h[k] + c.h[(k + 1) % 3]) / 2)], 0, 0
            while todo:
                edge, y = todo.pop()
                t = across.get(edge)
                if t is None:
                    return None
                if t in found:
                    continue
                if len(found) > 60 or any(abs(sum(d.h) / 3 - y) < 1.2 for d in levels[t]):
                    return None
                found[t] = y
                p, q, o = (v[i] for i in t)
                area += abs((q[0] - p[0]) * (o[1] - p[1]) - (q[1] - p[1]) * (o[0] - p[0])) / 2
                if area > 8:
                    return None
                for m in range(3):
                    p, q = t[m], t[(m + 1) % 3]
                    beside = [(abs(d.h[n] - y) + abs(d.h[(n + 1) % 3] - y), id(d), d, n) for d, n in sides[min(p, q), max(p, q)][q > p] if d.partner[n] is None and d.covered == c.covered] if (min(p, q), max(p, q)) in sides else []
                    beside = min(beside, default=None)
                    if beside and beside[0] < 1.6:
                        d, n = beside[2:]
                        heights[q].append((d.h[n], d.top and d.top[n])); heights[p].append((d.h[(n + 1) % 3], d.top and d.top[(n + 1) % 3]))
                        round_ += math.dist(v[p], v[q])
                    else:
                        todo.append(((q, p), y))
            if area > SLIT * round_ / 2 or any(i not in heights for t in found for i in t):
                return None
            if any(max(h)[0] - min(h)[0] > SOLID_FROM for h in heights.values()):
                return None
            return found, heights
        for c in cells:
            for k in range(3):
                if c.partner[k]:
                    continue
                result = hole(c, k)
                if not result or any((t, round(y)) in tried for t, y in result[0].items()):
                    continue
                tried |= {(t, round(y) + i) for t, y in result[0].items() for i in (-1, 0, 1)}
                mean = lambda i, j: sum(h[j] for h in result[1][i]) / len(result[1][i])
                for t in result[0]:
                    d = Cell()
                    d.tri, d.ways, d.partner, d.covered, d.cut, d.over, d.open, d.colour = list(t), c.ways, [None] * 3, c.covered, c.cut, c.over, c.open, c.colour
                    d.h, d.top = [mean(i, 0) for i in t], [mean(i, 1) for i in t] if c.covered else None
                    new.append(d)
        for d in new:
            for k in range(3):
                a, b = d.tri[k], d.tri[(k + 1) % 3]
                sides[min(a, b), max(a, b)][a > b].append((d, k)); touched.add((min(a, b), max(a, b)))
        for key in touched:
            for d, k in sides[key][0] + sides[key][1]:
                d.partner[k] = None
            self.pair(*sides[key])
        cells += new
        self.slits += len(new)

    # ------------------------------------------------------ what goes where
    def emit(self, cells):
        v, g, net, bottom, sides = self.v, self.g, self.net, self.net.terrain.bottom, self.sides
        self.rims = []   # barriers, parapets and portals: see extrude
        point = lambda a, y: (v[a][0], y, v[a][1])
        for c in cells:
            a, b, d = c.tri
            self.light = INSIDE if c.covered else OUTSIDE
            self.triangles.append(((point(a, c.h[0]), point(b, c.h[1]), point(d, c.h[2])), c.colour, self.light))
            if c.covered:
                self.triangles.append(((point(a, c.top[0]), point(d, c.top[2]), point(b, c.top[1])), ROOF, INSIDE))
            elif c.cut:
                self.holes.append((v[a], v[b], v[d]))
            under = [y - DECK if c.over else max(y - DECK, g[q] - .3) for q, y in zip(c.tri, c.h)] if c.open else None
            if c.over or c.open and any(y - DECK > g[q] for q, y in zip(c.tri, c.h)):
                self.triangles.append(((point(a, under[0]), point(d, under[2]), point(b, under[1])), SHADE, OUTSIDE))
            for k in range(3):
                m = (k + 1) % 3
                p, q, hp, hq = c.tri[k], c.tri[m], c.h[k], c.h[m]
                wall = lambda y0, y1, y2, y3, colour: self.quad(point(p, y0), point(q, y1), point(q, y2), point(p, y3), colour)
                if c.partner[k]:
                    d_, n = c.partner[k]
                    dp, dq = d_.h[(n + 1) % 3], d_.h[n]
                    if p < q and max(abs(hp - dp), abs(hq - dq)) > .005:   # a step in the road
                        self.steps += max(abs(hp - dp), abs(hq - dq)) > .25
                        wall(hp, hq, dq, dp, CONCRETE)
                    if c.covered and d_.covered and p < q:
                        tp, tq, sp, sq = c.top[k], c.top[m], d_.top[(n + 1) % 3], d_.top[n]
                        if max(abs(tp - sp), abs(tq - sq)) > .005:
                            wall(tp + LAP * (tp > sp), tq + LAP * (tq > sq), sq + LAP * (sq > tq), sp + LAP * (sp > tp), SOOT)
                    elif c.covered and not d_.covered:   # the mouth of a tunnel
                        self.portals += 1
                        self.mouth(c, k, m, p, q)
                    elif c.open and not d_.open and not d_.covered and (c.over or not d_.cut and max(under[k] - g[p], under[m] - g[q]) > 0):   # where a deck leaves its bank
                        mid = (v[p][0] + v[q][0]) / 2, (v[p][1] + v[q][1]) / 2
                        left, right = sides[min(p, q), max(p, q)]
                        below = [(e.h[i], e.h[(i + 1) % 3], e.partner[i]) for e, i in (right if p > q else left) if e is not c and not e.covered and (e.h[i] + e.h[(i + 1) % 3]) / 2 < (hp + hq) / 2 - 1]
                        if any(b[2] for b in below) or self.passes(*mid, bottom(*mid), (hp + hq) / 2 - DECK, c.ways):
                            self.blocked += 1
                        else:
                            low = [min((b[j] for b in below), default=min(bottom(*v[i]), hp) - .3) for j, i in enumerate((p, q))]
                            wall(under[k], under[m], low[1], low[0], CONCRETE)
                    continue
                self.outer(c, k, m, p, q, hp, hq, wall)
        self.light = OUTSIDE
        self.extrude()

    def mouth(self, c, k, m, p, q):
        """The wall over the mouth of a tunnel, up to the ground or to a road that passes over it."""
        v, g, tp, tq = self.v, self.g, c.top[k], c.top[m]
        above = [(d.h[n], d.h[(n + 1) % 3]) if d.tri[n] == p else (d.h[(n + 1) % 3], d.h[n]) for side in self.sides[min(p, q), max(p, q)] for d, n in side if not d.covered]
        above = min((y for y in above if min(y[0] - tp, y[1] - tq) > .1 and min(y[0] - g[p], y[1] - g[q]) < 1), default=None)
        if above:
            self.rims.append((p, q, tp, tq, above[0] - .05, above[1] - .05, (tp, tq), -1, CONCRETE, CONCRETE))
        else:
            rise = .04 if self.crossed((v[p][0] + v[q][0]) / 2, (v[p][1] + v[q][1]) / 2, (g[p] + g[q]) / 2) else BARRIER
            self.rims.append((p, q, tp, tq, max(g[p], tp) + rise, max(g[q], tq) + rise, None, -1, CONCRETE, CONCRETE))

    def outer(self, c, k, m, p, q, hp, hq, wall):
        """An edge with nothing beyond it at this height."""
        v, g, bottom = self.v, self.g, self.net.terrain.bottom
        if c.covered:
            self.light = TUNNEL_WALL
            for low, high, colour in ((0, .9, SOOT), (.9, 2.6, TILES)):
                wall(hp + low, hq + low, hq + high, hp + high, colour)
            wall(hp + 2.6, hq + 2.6, c.top[m] + LAP, c.top[k] + LAP, SOOT)
            self.light = INSIDE
            return
        left, right = self.sides[min(p, q), max(p, q)]
        others = [(d, (d.h[n] + d.h[(n + 1) % 3]) / 2, d.h[(n + 1) % 3], d.h[n]) for d, n in (left if p > q else right) if not d.covered]
        level = (hp + hq) / 2
        if any(y > level + SOLID_FROM and y < level + 6 and not d.open for d, y, _, _ in others):
            return   # the side of the higher road closes this
        lower = [(yp, yq) for d, y, yp, yq in others if y < level]
        mid = (v[p][0] + v[q][0]) / 2, (v[p][1] + v[q][1]) / 2
        gp, gq = g[p], g[q]
        deep = max(gp - hp, gq - hq)
        if c.cut and deep > .02 and not (lower and max(hp - lower[0][0], hq - lower[0][1]) > SOLID_FROM):
            rise = BARRIER if deep > EDGE_FROM and not self.crossed(*mid, (gp + gq) / 2) else .04
            colours = CONCRETE, CONCRETE if rise > .1 else KERB
            asphalt = rise < .1 and self.lies_across(v[p], v[q], level)
            if asphalt:   # no kerb where cars drive
                rise, colours = 0, (asphalt, asphalt)
                self.flush += 1
            self.rims.append((p, q, hp, hq, max(gp, hp) + rise, max(gq, hq) + rise, None, 1, *colours))
            return
        low = [bottom(*v[p]) - .3, bottom(*v[q]) - .3]
        if lower:
            low = [min(low[0], *(y[0] - .3 for y in lower)), min(low[1], *(y[1] - .3 for y in lower))]
        drop = max(hp - low[0], hq - low[1]) - .3
        if drop < .03:   # level with the street: a little asphalt under its edge hides the seam
            x, z = v[q][0] - v[p][0], v[q][1] - v[p][1]
            l = math.hypot(x, z) or 1
            ox, oz = z / l * .4, -x / l * .4
            self.quad((v[p][0], hp, v[p][1]), (v[q][0], hq, v[q][1]), (v[q][0] + ox, hq - .1, v[q][1] + oz), (v[p][0] + ox, hp - .1, v[p][1] + oz), c.colour)
            return
        if c.open:
            low = [max(low[0], hp - DECK), max(low[1], hq - DECK)]
        colour = CONCRETE if c.open or lower else BANK
        if drop > (SOLID_FROM if lower else EDGE_FROM) and not self.joined(c.ways, *mid, level, (v[q][0] - v[p][0], v[q][1] - v[p][1])) and not self.passes(*mid, level - 1.4, level + .6, c.ways):
            self.rims.append((p, q, hp, hq, hp + BARRIER, hq + BARRIER, low, 1, CONCRETE, CONCRETE))
        else:
            wall(hp, hq, low[1], low[0], colour)

    def extrude(self):
        """Barriers with a thickness: an inner side, a top and an outer side. Those that meet share their corners.
        Each one is: two points, heights of the bottom inside and of the top, of the bottom outside (None: the
        ground), 1 to grow outwards or -1 inwards, colours of the sides and of the top."""
        v, ground = self.v, self.net.terrain.at
        starts, ends, normal = defaultdict(list), defaultdict(list), []
        for i, (p, q, _, _, tp, tq, _, way, _, _) in enumerate(self.rims):
            dx, dz = v[q][0] - v[p][0], v[q][1] - v[p][1]
            l = math.hypot(dx, dz) or 1
            normal.append((dz / l * way, -dx / l * way))
            starts[p].append((i, tp)); ends[q].append((i, tq))
        def joint(i, a, top, others):
            """Where the outer corner at point a goes, and whether the barrier carries on there."""
            n = normal[i]
            same = [j for j, t in others if abs(t - top) < .35 and self.rims[j][7] == self.rims[i][7]]
            if len(same) == 1:
                o = normal[same[0]]
                m = n[0] + o[0], n[1] + o[1]
                k = 1 + n[0] * o[0] + n[1] * o[1]
                if k > .35:
                    return (v[a][0] + m[0] / k * THICK, v[a][1] + m[1] / k * THICK), same[0]
            return (v[a][0] + n[0] * THICK, v[a][1] + n[1] * THICK), None
        joints = [(joint(i, r[0], r[4], ends[r[0]]), joint(i, r[1], r[5], starts[r[1]])) for i, r in enumerate(self.rims)]
        lows = [r[6] or [min(ground(*o), ground(*v[a])) - .4 for a, (o, _) in zip(r, j)] for r, j in zip(self.rims, joints)]
        for i, (p, q, bp, bq, tp, tq, low, way, colour, cap) in enumerate(self.rims):
            if min(tp - bp, tq - bq) > .5:
                self.guards.append((*v[p], *v[q], min(bp, bq), max(tp, tq)))
            (pp, on_p), (qq, on_q) = joints[i]
            lp, lq = lows[i]
            a, b, c, d = (v[p][0], v[p][1]), (v[q][0], v[q][1]), qq, pp
            y = lambda s, h: (s[0], h, s[1])
            self.quad(y(a, bp), y(b, bq), y(b, tq), y(a, tp), colour)
            self.quad(y(a, tp), y(b, tq), y(c, tq), y(d, tp), cap)
            self.quad(y(d, tp), y(c, tq), y(c, lq), y(d, lp), colour)
            if low and max(bp - lp, bq - lq) < DECK + .05:   # a deck is seen from below, a bank stands on the ground
                self.quad(y(a, lp), y(b, lq), y(c, lq), y(d, lp), colour)
            for on, s, o, t, l, end in ((on_p, a, d, tp, lp, 1), (on_q, b, c, tq, lq, 0)):
                t = t if on is None else lows[on][end]   # where the next one is not as deep, the rest of this one's end shows
                if t > l + .02:
                    self.quad(y(s, t), y(o, t), y(o, l), y(s, l), colour)

    # ---------------------------------------------------- roads that are near
    def crossed(self, x, z, y):
        """True if the middle of a road passes through a point at about this height."""
        net = self.net
        return net.trams.passes(x, z, y) or any(d < 1.3 and abs(h - y) < 1.2 for d, h in (net.distance(net.edges[i], x, z) for i in net.near(x, z)))

    def passes(self, x, z, low, high, own):
        """True if the middle of another road passes a point between two heights."""
        net = self.net
        for i in net.near(x, z):
            if net.edges[i].way not in own:
                d, h = net.distance(net.edges[i], x, z)
                if d < CLEAR and low < h < high:
                    return True
        return False

    def joined(self, own, x, z, y, along):
        """True if a street on the ground reaches the point at about this height. Along a road that turns off, a
        little more room is left, so that cars can cut the corner."""
        net, l = self.net, math.hypot(*along) or 1
        if net.trams.passes(x, z, y):
            return True
        for i in net.near(x, z):
            f = net.edges[i]
            if self.special[i] and f.way in own:
                continue
            d, h = net.distance(f, x, z)
            if d < f.full + CORNER and abs(h - y) < 1.2 and not (f.limit and self.special[i]):
                if d < f.full - .05:
                    return True
                (ax, az), (dx, dz) = net.pos[f.a], net.direction(f)
                t = (x - ax) * dx + (z - az) * dz
                if 0 < t < math.dist(net.pos[f.a], net.pos[f.b]) and abs(dx * along[0] + dz * along[1]) / l < .95:
                    return True
        return False

    # ------------------------------------------------------ pillars and lamps
    def furnish(self):
        """Pillars under the decks, lamps in the tunnels and lines on the roads."""
        net = self.net
        at = np.array([p for ring, _ in self.lines for p in ring])
        y = net.surfaces(at[:, [0, 1]], at[:, 2]) + .015
        for i, (ring, covered) in enumerate(self.lines):
            self.light = MARKING_INSIDE if covered else MARKING
            self.quad(*((x, h, z) for (x, z, _), h in zip(ring, y[i * 4:i * 4 + 4].tolist())), DASH)
        self.light = OUTSIDE
        for line, _, first in net.ways:
            own = net.edges[first:first + len(line) - 1]
            if any(e.open and net.raised(e) for e in own):
                self.supports(line, first, max(e.full for e in own))
            walked = 0.0
            for e in own:
                d = math.dist(net.pos[e.a], net.pos[e.b])
                if e.covered:
                    self.lamps(e, walked, d)
                walked += d

    def lamps(self, e, before, d):
        net, (dx, dz) = self.net, self.net.direction(e)
        self.light = LAMP
        for k in range(math.ceil(before / LAMP_EVERY), math.ceil((before + d) / LAMP_EVERY)):
            s = k * LAMP_EVERY - before
            for o in ((-.4 * e.full, .4 * e.full) if e.full > 4.5 else (0,)):
                p = []
                for t, w in ((s - .9, -.22), (s + .9, -.22), (s + .9, .22), (s - .9, .22)):
                    x, z = net.pos[e.a][0] + dx * t - dz * (o + w), net.pos[e.a][1] + dz * t + dx * (o + w)
                    y = net.blended(x, z, net.y[e.a] + (net.y[e.b] - net.y[e.a]) * min(1, max(0, t / d)))
                    p.append((x, min(y + CEILING, net.terrain.at(x, z) - .1) - .1, z))
                self.quad(*p, GLOW)
        self.light = OUTSIDE

    def pier_allowed(self, name, p):
        """False where a bridge over the river has its own pillars or an arch (see river_bridges.py)."""
        if name not in self.spans:
            return True
        (cx, cz), (dx, dz), low, high = self.spans[name]
        return not low < (p[0] - cx) * dx + (p[1] - cz) * dz < high

    def supports(self, line, first, full):
        net, since, name = self.net, PILLAR_EVERY / 2, self.net.names[self.net.edges[first].way]
        for i in range(len(line) - 1):
            e, p, q, y, h = net.edges[first + i], net.pos[line[i]], net.pos[line[i + 1]], net.y[line[i]], net.h[line[i]]
            dx, dz = net.direction(e)
            since += math.dist(p, q)
            if not e.open or h < 3.5 or since < PILLAR_EVERY or not self.pier_allowed(name, p):
                continue
            spots = [(p[0] - dz * o, p[1] + dx * o) for o in ((-full * .55, full * .55) if full > 4.5 else (0,))]
            if any(self.blocks_road(x, z, y) for x, z in spots):
                continue   # try again at the next point
            since = 0.0
            for x, z in spots:
                self.pillars += 1
                thick, low, top = max(.5, h * .035), net.terrain.bottom(x, z) - 1, net.blended(x, z, y) - DECK + .05
                c = [(x + (dx * a - dz * b) * thick, z + (dz * a + dx * b) * thick) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
                for a, b in zip(c, c[1:] + c[:1]):
                    self.quad((a[0], low, a[1]), (b[0], low, b[1]), (b[0], top, b[1]), (a[0], top, a[1]), CONCRETE)

    def blocks_road(self, x, z, y):
        net = self.net
        for i in net.near(x, z):
            f = net.edges[i]
            d, hf = net.distance(f, x, z)
            if d < f.full + 1.2 and hf < y - 1.5:
                return True
        return not net.trams.clear_of(x, z, 1.3)


def twisted(ring):
    """True if the outline of a shape crosses itself, or goes round the wrong way."""
    turn = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    n = len(ring)
    if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1])) < 0:
        return True
    sides = list(zip(ring, ring[1:] + ring[:1]))
    return any(turn(a, b, c) * turn(a, b, d) < 0 and turn(c, d, a) * turn(c, d, b) < 0
               for i, (a, b) in enumerate(sides) for c, d in sides[i + 2:n - (i == 0)])


def doubled(v, tris):
    """Twice the area of triangles, seen from above."""
    a, b, c = (v[tris[:, k]] for k in range(3))
    return (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])


def collapse(v, tris):
    """Joins corners that are very close together, unless that would turn a triangle over.
    Returns the triangles that are left, and which ones they were."""
    kept = np.arange(len(tris))
    for _ in range(4):
        sides = np.unique(np.sort(np.concatenate([tris[:, k] for k in ([0, 1], [1, 2], [2, 0])]), 1), axis=0)
        size = np.hypot(*(v[sides[:, 0]] - v[sides[:, 1]]).T)
        short = np.flatnonzero(size < SNAP)
        to, used = np.arange(len(v)), set()
        for a, b in sides[short[np.argsort(size[short])]].tolist():
            if a not in used and b not in used:
                used |= {a, b}
                to[b] = a   # the first corners are those of the roads, the others are crossings
        if not used:
            break
        before = doubled(v, tris)
        while True:
            new = to[tris]
            gone = (new[:, 0] == new[:, 1]) | (new[:, 1] == new[:, 2]) | (new[:, 2] == new[:, 0])
            bad = ~gone & (before > 1e-6) & (doubled(v, new) <= 1e-6)
            stay = np.unique(tris[bad])
            stay = stay[to[stay] != stay]
            if not len(stay):
                break
            to[stay] = stay
        tris, kept = new[~gone], kept[~gone]
    return tris, kept


def mend(v, tris, area, source, wide):
    """Hairline gaps between two pieces of road become part of them. wide: which pieces have the full width."""
    road = [any(wide[f] for f in s) for s in source]
    sides = [np.hypot(*(v[tris[:, k]] - v[tris[:, (k + 1) % 3]]).T) for k in range(3)]
    thin = np.flatnonzero(area < 2 * SNAP * np.maximum(1e-6, np.max(sides, 0)) / 2)
    loose = [t for t in thin.tolist() if not road[t]]
    if not loose:
        return
    beside, order = defaultdict(list), np.argsort(-np.array(sides).T, 1)
    for t, tri in enumerate(tris.tolist()):
        for k in range(3):
            a, b = tri[k], tri[(k + 1) % 3]
            beside[min(a, b), max(a, b)].append(t)
    for _ in range(4):
        found = []
        for t in loose:
            next_to = []
            for k in order[t, :2].tolist():   # across its two long sides
                a, b = int(tris[t, k]), int(tris[t, (k + 1) % 3])
                next_to += [u for u in beside[min(a, b), max(a, b)] if u != t]
            if len(next_to) == 2 and all(road[u] for u in next_to):
                found.append((t, source[next_to[0]]))
        for t, own in found:
            source[t], road[t] = own, True
        loose = [t for t in loose if not road[t]]
        if not found:
            break


def segment_distance(x, z, x0, z0, x1, z1):
    dx, dz = x1 - x0, z1 - z0
    t = max(0.0, min(1.0, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz or 1)))
    return math.hypot(x - x0 - dx * t, z - z0 - dz * t)
