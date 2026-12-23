"""Builds the road network from data/porto-roads.json and works out the height of every road.

Needs only numpy, so it can be run on its own for a report: python tools/road_network.py
Game axes: x = east, z = south, height above the ground in metres.
"""
import heapq, json, math, os
from collections import defaultdict
import numpy as np

DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'porto-roads.json')
CLASSES = ['service', 'residential', 'unclassified', 'tertiary', 'secondary', 'primary', 'trunk', 'motorway']
HALF_WIDTH = {'service': 2.0, 'residential': 3.5, 'unclassified': 3.5, 'tertiary': 3.8, 'secondary': 4.2, 'primary': 4.8}
PAVED = {'residential', 'unclassified', 'tertiary', 'secondary', 'primary'}
PAVEMENT = 1.6
SINK_LENGTH = {'motorway': 130.0, 'trunk': 110.0}   # longer means gentler ramps; 70 m for everything else
CLEARANCE = 6.0      # road surface to road surface where one passes over another
STEP = 6.0           # spacing of points on roads that may be raised
FLAT = .05           # lower than this counts as ground level
CELL = 25.0


def projector(lat0, lon0):
    """Spherical transverse Mercator around the map's origin, as used when the Blender map was made."""
    radius, a0 = 6378137.0, math.radians(lat0)
    def project(lat, lon):
        a, o = math.radians(lat), math.radians(lon - lon0)
        b = math.sin(o) * math.cos(a)
        return (.5 * radius * math.log((1 + b) / (1 - b)), -radius * (math.atan(math.tan(a) / math.cos(o)) - a0))
    return project


class Edge:
    __slots__ = ('a', 'b', 'kind', 'link', 'half', 'full', 'layer', 'bridge', 'way', 'lanes', 'open')

    def __init__(self, a, b, way, w):
        self.a, self.b, self.way = a, b, w
        self.kind, self.link, self.half, self.full, self.layer, self.bridge, self.lanes = way
        self.open = self.bridge   # nothing solid underneath


class Network:
    def __init__(self, origin, bounds):
        self.pos, self.h, self.added, self.edges, self.ways, self.names = [], [], [], [], [], []
        self.load(origin, bounds)
        self.links = defaultdict(list)
        for i, e in enumerate(self.edges):
            self.links[e.a].append(i); self.links[e.b].append(i)
        self.index()
        self.find_crossings()
        self.solve()
        self.index()
        self.open_undersides()

    # ------------------------------------------------------------- reading
    def load(self, origin, bounds):
        with open(DATA, encoding='utf8') as f:
            data = json.load(f)
        project = projector(*origin)
        place = {k: project(*v) for k, v in data['nodes'].items()}
        x0, z0, x1, z1 = bounds
        inside = lambda p: x0 < p[0] < x1 and z0 < p[1] < z1
        bridge_cells = set()
        for w in data['ways']:
            if 'bridge' in w['tags']:
                for a, b in zip(w['nodes'], w['nodes'][1:]):
                    p, q = place[str(a)], place[str(b)]
                    n = max(1, int(math.dist(p, q) / 100))
                    for i in range(n + 1):
                        cx, cz = (p[0] + (q[0] - p[0]) * i / n) // 200, (p[1] + (q[1] - p[1]) * i / n) // 200
                        bridge_cells |= {(cx + i, cz + j) for i in (-2, -1, 0, 1, 2) for j in (-2, -1, 0, 1, 2)}
        ids = {}
        def node(key, p):
            if key not in ids:
                ids[key] = len(self.pos); self.pos.append(p); self.h.append(0.0); self.added.append(isinstance(key, tuple))
            return ids[key]
        for w in data['ways']:
            t = w['tags']
            kind = t['highway']
            link = kind.endswith('_link')
            kind = {'living_street': 'residential', 'road': 'service'}.get(kind.replace('_link', ''), kind.replace('_link', ''))
            tunnel = t.get('tunnel') not in (None, 'no', 'building_passage')
            layer = int(float(t.get('layer', 1 if t.get('bridge') not in (None, 'no') else -1 if tunnel else 0)))
            if kind == 'service' and layer < 0:
                continue  # underground car parks
            lanes = int(t['lanes']) if t.get('lanes', '').isdigit() else 1 if link else 2
            if kind in ('motorway', 'trunk') or link:
                half = min(7.5, max(3.0, lanes * 1.75 + (1.2 if link else .8)))
            else:
                half = HALF_WIDTH[kind]
            full = half + (PAVEMENT if kind in PAVED and not link else 0)
            info = (kind, link, half, full, layer, t.get('bridge') not in (None, 'no') and layer > 0, lanes)
            line, wi = [], len(self.ways)
            for a, b in zip(w['nodes'], w['nodes'][1:]):
                p, q = place[str(a)], place[str(b)]
                if not (inside(p) and inside(q)) or p == q:
                    if len(line) > 1:
                        break
                    line = []
                    continue
                if not line:
                    line = [node(a, p)]
                d = math.dist(p, q)
                near = (p[0] // 200, p[1] // 200) in bridge_cells
                n = max(1, math.ceil(d / STEP)) if near else 1
                for i in range(1, n):
                    line.append(node((w['id'], a, b, i), (p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n)))
                line.append(node(b, q))
            if len(line) < 2:
                continue
            first = len(self.edges)
            for a, b in zip(line, line[1:]):
                self.edges.append(Edge(a, b, info, wi))
            self.ways.append((line, info, first))
            self.names.append(t.get('name') or t.get('ref') or t['highway'])

    # ------------------------------------------------------------- queries
    def index(self):
        self.grid = defaultdict(list)
        for i, e in enumerate(self.edges):
            (x0, z0), (x1, z1) = self.pos[e.a], self.pos[e.b]
            r = e.full + 1
            for cx in range(int((min(x0, x1) - r) // CELL), int((max(x0, x1) + r) // CELL) + 1):
                for cz in range(int((min(z0, z1) - r) // CELL), int((max(z0, z1) + r) // CELL) + 1):
                    self.grid[cx, cz].append(i)

    def near(self, x, z):
        return self.grid.get((x // CELL, z // CELL), ())

    def distance(self, e, x, z):
        """Distance from a point to an edge, and the edge's height there."""
        (x0, z0), (x1, z1) = self.pos[e.a], self.pos[e.b]
        dx, dz = x1 - x0, z1 - z0
        t = max(0.0, min(1.0, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz)))
        return math.hypot(x - x0 - dx * t, z - z0 - dz * t), self.h[e.a] + (self.h[e.b] - self.h[e.a]) * t

    def blended(self, x, z, h):
        """Height of the surface near height h where roads overlap. Same formula as Roads.surface in the game."""
        total = weight = 0.0
        for i in self.near(x, z):
            e = self.edges[i]
            if not self.raised(e):
                continue
            (x0, z0), (x1, z1) = self.pos[e.a], self.pos[e.b]
            dx, dz = x1 - x0, z1 - z0
            len2 = dx * dx + dz * dz
            t = ((x - x0) * dx + (z - z0) * dz) / len2
            s = max(0.0, min(1.0, t))
            d, reach = math.hypot(x - x0 - dx * s, z - z0 - dz * s), e.full + .2
            if d > reach:
                continue
            close = abs(t - s) * math.sqrt(len2) < 1.2
            v = self.h[e.a] + (self.h[e.b] - self.h[e.a]) * (t if close else s)
            if abs(v - h) < 1.5:
                w = (1 - d / reach) ** 2 * (1 if close else .02) + 1e-5
                total += v * w; weight += w
        return max(0.0, total / weight) if weight else h

    def direction(self, e):
        (x0, z0), (x1, z1) = self.pos[e.a], self.pos[e.b]
        d = math.hypot(x1 - x0, z1 - z0)
        return (x1 - x0) / d, (z1 - z0) / d

    # ----------------------------------------------------------- crossings
    def find_crossings(self):
        """Pairs (upper edge, lower edge) that cross without meeting."""
        found, pos = set(), self.pos
        side = lambda a, b, p: (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
        for cell in self.grid.values():
            for i, ei in enumerate(cell):
                e = self.edges[ei]
                for fi in cell[i + 1:]:
                    f = self.edges[fi]
                    if e.layer == f.layer or not (e.bridge or f.bridge) or {e.a, e.b} & {f.a, f.b}:
                        continue
                    a, b, c, d = pos[e.a], pos[e.b], pos[f.a], pos[f.b]
                    if side(a, b, c) * side(a, b, d) < 0 and side(c, d, a) * side(c, d, b) < 0:
                        found.add((ei, fi) if e.layer > f.layer else (fi, ei))
        self.crossings = sorted(found)

    # ------------------------------------------------------------- heights
    def couple(self):
        """Neighbouring points on roads that run side by side, such as a slip road leaving a motorway.
        They share a height, so the surfaces join without a step."""
        pairs = []
        candidates = {n for i, e in enumerate(self.edges) if self.reach[e.a] or self.reach[e.b] for n in (e.a, e.b)}
        for n in candidates:
            x, z = self.pos[n]
            own = {self.edges[i].way for i in self.links[n]}
            e0 = self.edges[self.links[n][0]]
            d0 = self.direction(e0)
            best = {}
            for fi in self.near(x, z):
                f = self.edges[fi]
                if f.way in own:
                    continue
                d1 = self.direction(f)
                d, _ = self.distance(f, x, z)
                if abs(d0[0] * d1[0] + d0[1] * d1[1]) < .82:
                    # a side road: level with the road it joins for the first few metres
                    if d < f.full + 3 and (f.way not in best or d < best[f.way][0]) and self.joined(n, f, 18.0):
                        best[f.way] = (d, min((f.a, f.b), key=lambda k: math.dist(self.pos[k], (x, z))))
                    continue
                big = e0.kind == f.kind == 'motorway' and e0.layer == f.layer and not e0.link and not f.link
                overlap = e0.layer == f.layer and d < e0.full + f.full - .3
                if d > e0.full + f.full + .5 or not (big or overlap or self.joined(n, f)):
                    continue
                if f.way not in best or d < best[f.way][0]:
                    m = min((f.a, f.b), key=lambda k: math.dist(self.pos[k], (x, z)))
                    best[f.way] = (d, m)
            pairs += [(n, m) for _, m in best.values()]
        return pairs

    def joined(self, n, f, limit=80.0):
        """True if a short drive along the roads leads from a point to an edge."""
        goal, seen, heap = {f.a, f.b}, {n: 0.0}, [(0.0, n)]
        while heap:
            d, a = heapq.heappop(heap)
            if a in goal:
                return True
            for i in self.links[a]:
                e = self.edges[i]
                b = e.b if e.a == a else e.a
                nd = d + math.dist(self.pos[a], self.pos[b])
                if nd < limit and nd < seen.get(b, 1e9):
                    seen[b] = nd
                    heapq.heappush(heap, (nd, b))
        return False

    def solve(self):
        """Bridges are held at their level and the roads they pass over at theirs. Everything between
        settles like a stretched string, and sinks back to the ground further away."""
        crossing_ways = {self.edges[u].way for u, _ in self.crossings}
        under = defaultdict(set)
        for u, l in self.crossings:
            under[self.edges[u].way].add(self.edges[l].way)
        # a road that is itself coming off a bridge at the crossing stays up at that bridge's level
        lower_way = {}
        for u, l in self.crossings:
            f = self.edges[l]
            lower_way[u, l] = f.way
            if not f.bridge:
                b = self.bridge_nearby(l, self.edges[u].layer)
                if b is not None:
                    lower_way[u, l] = b
                    under[self.edges[u].way].add(b)
        levels = {}
        def level(w):  # a way passes over ways with a lower layer only, so this always ends
            if w not in levels:
                levels[w] = max(int(self.ways[w][1][5]), 1 + max(map(level, under[w])) if w in under else 0)
            return levels[w]
        fixed = {}
        for wi, (line, info, first) in enumerate(self.ways):
            if not info[5]:
                continue
            length = sum(math.dist(self.pos[a], self.pos[b]) for a, b in zip(line, line[1:]))
            if wi in crossing_ways or length > 14:
                for a in line:
                    fixed[a] = max(fixed.get(a, 0.0), CLEARANCE * max(1, level(wi)))
            else:
                for i in range(first, first + len(line) - 1):
                    self.edges[i].open = self.edges[i].bridge = False  # tiny bridge over a stream: keep it flat
        for u, l in self.crossings:
            e, f = self.edges[u], self.edges[l]
            for a in (e.a, e.b):
                fixed[a] = max(fixed.get(a, 0.0), CLEARANCE * level(e.way))
        for u, l in self.crossings:
            f = self.edges[l]
            if not f.bridge:
                for a in (f.a, f.b):
                    fixed[a] = CLEARANCE * level(lower_way[u, l])
        self.pairs = []
        self.h = self.settle(fixed)
        self.reach = [v > FLAT for v in self.h]
        self.pairs = [(a, b) for a, b in self.couple() if a not in fixed or b not in fixed]
        h = self.settle(fixed)
        # ease the last few centimetres into the ground
        self.h = [0.0 if v < .12 else v if v > .5 else (v - .12) * .5 / .38 for v in h]

    def bridge_nearby(self, i, below, limit=50.0):
        """The bridge that a road leads onto within a short distance, if its layer is low enough."""
        e = self.edges[i]
        seen, heap = {e.a: 0.0, e.b: 0.0}, [(0.0, e.a), (0.0, e.b)]
        while heap:
            d, a = heapq.heappop(heap)
            for j in self.links[a]:
                f = self.edges[j]
                if not e.link and (f.kind != e.kind or f.link):
                    continue
                if f.bridge and 0 < f.layer < below:
                    return f.way
                b = f.b if f.a == a else f.a
                nd = d + math.dist(self.pos[a], self.pos[b])
                if nd < limit and nd < seen.get(b, 1e9):
                    seen[b] = nd
                    heapq.heappush(heap, (nd, b))
        return None

    def settle(self, fixed):
        n = len(self.pos)
        p = np.array(self.pos)
        ab = np.array([(e.a, e.b) for e in self.edges])
        length = np.maximum(.5, np.hypot(*(p[ab[:, 0]] - p[ab[:, 1]]).T))
        pull = 1 / length
        sink = np.array([SINK_LENGTH.get(e.kind if not e.link else '', 70.0) for e in self.edges]) ** -2.0 * length / 2
        mass = np.bincount(ab[:, 0], sink, n) + np.bincount(ab[:, 1], sink, n)
        if self.pairs:
            pq = np.array(self.pairs)
            ab, pull = np.concatenate([ab, pq]), np.concatenate([pull, np.full(len(pq), 1.5)])
        a, b = ab.T
        free = np.ones(n, bool)
        h = np.zeros(n)
        for k, v in fixed.items():
            free[k] = False; h[k] = v
        def force(v):
            d = (v[a] - v[b]) * pull
            return np.bincount(a, d, n) - np.bincount(b, d, n) + mass * v
        # conjugate gradients on the free points
        diag = np.bincount(a, pull, n) + np.bincount(b, pull, n) + mass
        r = -force(h) * free
        z = r / diag
        q, rz = z.copy(), r @ z
        for self.rounds in range(3000):
            if rz < 1e-7:
                break
            f = force(q) * free
            t = rz / (q @ f)
            h += t * q; r -= t * f
            z = r / diag
            rz, old = r @ z, rz
            q = z + rz / old * q
        return h.tolist()

    def simplified(self):
        """Points and edges without the extra points that were added on roads that stayed flat."""
        ids, edges = {}, []
        def use(a):
            return ids.setdefault(a, len(ids))
        for line, info, first in self.ways:
            last = 0
            for i in range(1, len(line)):
                a = line[i]
                extra = i < len(line) - 1 and len(self.links[a]) == 2 and self.added[a]
                if extra and not (self.h[a] or self.h[line[i - 1]] or self.h[line[i + 1]]):
                    continue
                edges.append((use(line[last]), use(a), self.edges[first + i - 1]))
                last = i
        return [(*self.pos[a], self.h[a]) for a in ids], edges

    def raised(self, e):
        return self.h[e.a] > 0 or self.h[e.b] > 0

    def open_undersides(self):
        """Raised roads are solid banks unless they are bridges or another road runs beneath them."""
        self.blocked = 0
        for u, _ in self.crossings:
            self.edges[u].open = True
        for e in self.edges:
            for n in (e.a, e.b):
                x, z = self.pos[n]
                for fi in self.near(x, z):
                    f = self.edges[fi]
                    if f.open or not self.raised(f):
                        continue
                    d, hf = self.distance(f, x, z)
                    if d < f.full + e.full and hf - self.h[n] > 1.5:
                        f.open = True
                        self.blocked += 1

    def report(self):
        up = [e for e in self.edges if self.raised(e)]
        length = lambda es: sum(math.dist(self.pos[e.a], self.pos[e.b]) for e in es) / 1000
        grades = sorted((abs(self.h[e.a] - self.h[e.b]) / max(1, math.dist(self.pos[e.a], self.pos[e.b])), i) for i, e in enumerate(self.edges))
        gaps = sorted((min(self.h[self.edges[u].a], self.h[self.edges[u].b]) - max(self.h[self.edges[l].a], self.h[self.edges[l].b]), u, l) for u, l in self.crossings)
        print(f'points {len(self.pos)}, edges {len(self.edges)}, {length(self.edges):.0f} km, raised {length(up):.1f} km, highest {max(self.h):.1f} m')
        print(f'crossings {len(self.crossings)}, rounds {self.rounds}, tied pairs {len(self.pairs)}, banks opened {self.blocked}')
        print('steepest %', [round(100 * g) for g, _ in grades[-8:]], 'over 12%:', sum(g > .12 for g, _ in grades))
        for g, i in grades[-3:]:
            print('   steep', self.names[self.edges[i].way], [round(v) for v in self.pos[self.edges[i].a]])
        print('smallest gaps', [round(g[0], 1) for g in gaps[:8]])
        high = sorted(range(len(self.h)), key=lambda i: -self.h[i])[:1]
        print('highest at', [[round(v) for v in self.pos[i]] + [self.names[self.edges[self.links[i][0]].way]] for i in high])


if __name__ == '__main__':
    import time
    t = time.time()
    net = Network((41.16262626647949, -8.636284828186035), (-6300, -3700, 6450, 3700))
    net.report()
    print(f'{time.time() - t:.1f} s')
    seen = defaultdict(set)
    for u, l in net.crossings:
        nu, nl = (net.names[net.edges[i].way] for i in (u, l))
        if 'Cintura Interna' in nu + nl:
            seen[nu, nl].add(tuple(round(v / 50) * 50 for v in net.pos[net.edges[u].a]))
    print('VCI crossings:')
    for (a, b), p in seen.items():
        print('  ', a, 'OVER', b, sorted(p)[:3])
