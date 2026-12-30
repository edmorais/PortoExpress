"""Trees, parks, gardens, walls, fences and hedges from OpenStreetMap (data/porto-green.json, see fetch-green.mjs).

Parks become painted ground, trees a list of points for the game to draw, and walls and fences solid shapes.
"""
import json, math, os
from collections import Counter, defaultdict
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt
from road_network import projector
import landmarks_slope, terraces

DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'porto-green.json')
ROUND, PINE, CYPRESS, BUSH = range(4)
# what grows there: ground colour, metres between trees (0 for none), kinds of tree with their share, size from and to (0 to 1)
MIXED, WOODS = ((ROUND, .8), (PINE, .1), (BUSH, .1)), ((ROUND, .5), (PINE, .4), (BUSH, .1))
GROWS = {
    'farmland': ('#93934f', 0, (), 0, 0), 'meadow': ('#8ea05a', 45, MIXED, .2, .8), 'grassland': ('#8ea05a', 40, MIXED, .2, .7),
    'grass': ('#86a052', 24, MIXED, .2, .7), 'village_green': ('#86a052', 18, MIXED, .3, .8), 'recreation_ground': ('#86a052', 22, MIXED, .3, .8),
    'heath': ('#8b8f56', 13, ((BUSH, 1),), .2, .8), 'scrub': ('#77894c', 9, ((BUSH, .8), (ROUND, .2)), .1, .7),
    'allotments': ('#8f8d50', 16, ((BUSH, .7), (ROUND, .3)), 0, .3), 'orchard': ('#8a9a4e', 8, ((ROUND, 1),), 0, .15), 'vineyard': ('#8a9a4e', 0, (), 0, 0),
    'golf_course': ('#7fa650', 34, ((ROUND, .4), (PINE, .6)), .4, 1), 'nature_reserve': ('#869a58', 40, WOODS, .2, .8),
    'sports_centre': (None, 0, (), 0, 0), 'stadium': (None, 0, (), 0, 0),
    'cemetery': ('#a5a68b', 17, ((CYPRESS, .8), (ROUND, .2)), .2, .9), 'park': ('#83a04f', 13, MIXED, .4, 1),
    'garden': ('#83a04f', 11, ((ROUND, .5), (BUSH, .35), (CYPRESS, .1), (PINE, .05)), 0, .6), 'flowerbed': ('#9a8f52', 0, (), 0, 0),
    'forest': ('#66824a', 7.5, WOODS, .4, 1), 'wood': ('#66824a', 7.5, WOODS, .4, 1),
    'beach': ('#dccba2', 0, (), 0, 0), 'sand': ('#dccba2', 0, (), 0, 0),
    'track': ('#b5654a', 0, (), 0, 0), 'pitch': ('#6f9e4f', 0, (), 0, 0), 'playground': ('#c9a36a', 0, (), 0, 0),
}
HARD = {'tennis': '#b5654a', 'padel': '#4f7f9e', 'basketball': '#a8705a', 'skateboard': '#a9a59c', 'multi': '#a8705a'}   # pitches without grass
BARRIERS = {'wall': (1.5, .22, '#cfc6b4'), 'retaining_wall': (1.0, .3, '#a89f8f'), 'city_wall': (4.5, 1.2, '#a1937d'), 'fence': (1.4, .05, '#5b6660'), 'hedge': (1.3, .8, '#56733c')}
FENCE = 204           # fourth colour value of the bars of a fence, which structure materials draw with gaps
CAP = '#e3dccd'
SPACE = .3            # between a pavement and a wall
PUSH = 2.6            # walls that stand on a road are moved aside by this much at most
GAP = 1.1             # half the opening where a path crosses
LEAST, ALONE = 1.5, 4.0   # shorter ones are left out, and what a road leaves of a longer one if it stands by itself


class Mask:
    """A raster of the map: which cells are covered by some shapes."""

    def __init__(self, bounds, cell, kind=bool):
        self.x0, self.z0, self.cell = bounds[0], bounds[1], cell
        self.v = np.zeros((int((bounds[3] - bounds[1]) / cell), int((bounds[2] - bounds[0]) / cell)), kind)

    def index(self, x, z):
        return (((z - self.z0) / self.cell).astype(int).clip(0, self.v.shape[0] - 1), ((x - self.x0) / self.cell).astype(int).clip(0, self.v.shape[1] - 1))

    def fill(self, tris, value=True):
        """Marks the cells under triangles (n,3,2)."""
        tris = np.asarray(tris, np.float64).reshape(-1, 3, 2)
        if not len(tris):
            return
        sides = np.stack([np.hypot(*(tris[:, (k + 1) % 3] - tris[:, k]).T) for k in range(3)], 1)
        turn = (np.argmax(sides, 1)[:, None] + np.arange(3)) % 3   # the longest side first, so that thin ones need few points
        a, b, c = np.moveaxis(np.take_along_axis(tris, turn[:, :, None], 1), 1, 0)
        long, (ux, uz), (vx, vz) = sides.max(1), (b - a).T, (c - a).T
        high = np.abs(ux * vz - uz * vx) / np.maximum(long, 1e-9)
        n, m = (np.ceil(v / (self.cell * .4)).clip(1).astype(int) for v in (long, high))
        n, m = (np.where(v > 4, 2 ** np.ceil(np.log2(v)).astype(int), v) for v in (n, m))
        order = np.lexsort((m, n))
        for group in np.split(order, np.flatnonzero((np.diff(n[order]) != 0) | (np.diff(m[order]) != 0)) + 1):
            u, v = (w.ravel() for w in np.meshgrid(np.arange(n[group[0]] + 1) / n[group[0]], np.arange(m[group[0]] + 1) / m[group[0]]))
            u = u * (1 - v)
            for part in np.array_split(group, len(group) * len(u) // 2_000_000 + 1):
                p = [(a[part, k, None] + (b - a)[part, k, None] * u + (c - a)[part, k, None] * v).ravel() for k in (0, 1)]
                self.v[self.index(*p)] = value

    def at(self, x, z):
        return self.v[self.index(np.asarray(x, float), np.asarray(z, float))]


class Fronts:
    """The walls of houses near the ground, from upright() in export_map.py. A garden wall needs no piece where one stands."""

    def __init__(self, walls, reach=.6, cell=4):
        self.reach, self.cell, self.cells = reach, cell, defaultdict(list)
        for w in walls.tolist():
            if math.dist(w[:2], w[2:4]) > .3:
                (x0, x1), (z0, z1) = (sorted((w[i], w[i + 2])) for i in (0, 1))
                for i in range(int((x0 - reach) // cell), int((x1 + reach) // cell) + 1):
                    for j in range(int((z0 - reach) // cell), int((z1 + reach) // cell) + 1):
                        self.cells[i, j].append(w)

    def along(self, x, z, way, y):
        """The nearest point of one that runs right beside a point in this direction, or None. y: the height of the ground."""
        best, to = self.reach, None
        for x0, z0, x1, z1, bottom, top in self.cells.get((int(x // self.cell), int(z // self.cell)), ()):
            l = math.hypot(x1 - x0, z1 - z0)
            dx, dz = (x1 - x0) / l, (z1 - z0) / l
            s = (x - x0) * dx + (z - z0) * dz
            off = abs((x - x0) * dz - (z - z0) * dx)
            if -.05 < s < l + .05 and off < best and abs(dx * way[0] + dz * way[1]) > .985 and bottom < y + .8 and top > y + 1:
                best, to = off, (x0 + dx * s, z0 + dz * s)
        return to


def rings(lines):
    """Joins open lines end to end into closed rings."""
    out, rest = [], [l for l in lines if len(l) > 1]
    while rest:
        line = rest.pop()
        while line[0] != line[-1]:
            k = next((k for k, l in enumerate(rest) if line[-1] in (l[0], l[-1])), None)
            if k is None:
                break
            l = rest.pop(k)
            line = line + (l[1:] if l[0] == line[-1] else l[-2::-1])
        if len(line) > 3 and line[0] == line[-1]:
            out.append(line[:-1])
    return out


def triangles(outer, inner):
    """Triangles (n,3,2) of an area with holes."""
    loops = [list(dict.fromkeys(l)) for l in outer + inner]
    loops = [l for l in loops if len(l) > 2]
    points = [Vector(p) for l in loops for p in l]
    if not points:
        return np.zeros((0, 3, 2))
    edges, n = [], 0
    for l in loops:
        edges += [(n + i, n + (i + 1) % len(l)) for i in range(len(l))]
        n += len(l)
    verts, _, faces, *_ = delaunay_2d_cdt(points, edges, [], 0, 1e-3)
    tris = np.array([[verts[i] for i in f] for f in faces if len(f) == 3], np.float64).reshape(-1, 3, 2)
    mid, inside = tris.mean(1), np.zeros(len(tris), bool)
    for l in loops:   # inside an odd number of loops
        a = np.array(l); b = np.roll(a, -1, 0)
        for k in range(0, len(a), 500):
            p, q = a[k:k + 500], b[k:k + 500]
            over = (p[None, :, 1] > mid[:, None, 1]) != (q[None, :, 1] > mid[:, None, 1])
            with np.errstate(divide='ignore', invalid='ignore'):
                x = p[None, :, 0] + (mid[:, None, 1] - p[None, :, 1]) * (q - p)[None, :, 0] / (q - p)[None, :, 1]
            inside ^= (np.where(over, x > mid[:, None, 0], False).sum(1) % 2).astype(bool)
    return tris[inside]


class Greenery:
    def __init__(self, origin, bounds, area):
        """bounds: of the map. area: the part with streets, outside which nothing is added."""
        with open(DATA, encoding='utf8') as f:
            data = json.load(f)
        project = projector(*origin)
        self.bounds, self.area = bounds, area
        inside = lambda p: area[0] < p[0] < area[2] and area[1] < p[1] < area[3]
        flat = lambda l: [tuple(round(float(v), 2) for v in project(*p)) for p in l]
        self.points = [p for p in flat(data['trees']) if inside(p)]
        self.rows, self.barriers, areas = [], [], []
        for t in data['things']:
            tags, outer = t['tags'], [flat(l) for l in t['outer']]
            outer = [l for l in outer if any(map(inside, l))]
            if not outer:
                continue
            if tags.get('natural') == 'tree_row':
                self.rows += outer
            elif tags.get('barrier') in BARRIERS and t.get('id') not in terraces.BARRIERS | landmarks_slope.BARRIERS:
                self.barriers += [(tags['barrier'], tags, l) for l in outer]
            kind = next((tags[k] for k in ('leisure', 'natural', 'landuse') if tags.get(k) in GROWS), None)
            if kind:
                shape = triangles(rings(outer), rings([flat(l) for l in t['inner']]))
                if len(shape):
                    a, b = shape[:, 1] - shape[:, 0], shape[:, 2] - shape[:, 0]
                    size = np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]).sum() / 2
                    areas.append((kind, tags, shape, size))
        order = list(GROWS)
        flatten = {'pitch', 'track', 'playground', 'flowerbed'}
        self.areas = sorted(areas, key=lambda a: (a[0] in flatten, -a[3], order.index(a[0])))   # large ones first, so that small ones show

    def painted(self, already):
        """Ground colours: (triangles, colour) from bottom to top. already: triangles that are green without this."""
        green = Mask(self.bounds, 4.0)
        green.fill(already)
        out, skipped = [], 0
        for kind, tags, shape, size in self.areas:
            colour = GROWS[kind][0]
            if kind == 'pitch':
                colour = HARD.get(tags.get('sport', '').split(';')[0], colour)
            if not colour or size < 12:
                continue
            mid = shape.mean(1)
            if kind in ('meadow', 'grassland', 'grass', 'farmland', 'heath') and green.at(mid[:, 0], mid[:, 1]).mean() > .9:
                skipped += 1
                continue
            out.append((shape, colour))
        return out, skipped

    def trees(self, terrain, blocked, water):
        """Trees as (x, y, z, code). blocked: Mask of everything they may not stand on. tools/planting.ts gives them their form
        later and adds more, and src/city/treeForms.ts explains the code."""
        rng = np.random.default_rng(7)
        kinds, names = Mask(self.bounds, 2.0, np.uint8), list(GROWS)
        for kind, _, shape, _ in self.areas:
            kinds.fill(shape, names.index(kind) + 1)
        x, z, sort, size = [], [], [], []
        def add(px, pz, s, v):
            x.append(np.asarray(px, float)); z.append(np.asarray(pz, float)); sort.append(np.broadcast_to(s, len(px))); size.append(np.asarray(v, float))
        own = np.array(self.points).reshape(-1, 2)
        for line in self.rows:
            d = np.r_[0, np.cumsum([math.dist(a, b) for a, b in zip(line, line[1:])])]
            at = np.linspace(0, d[-1], max(2, round(d[-1] / 8) + 1))
            p = np.array(line)
            own = np.r_[own, np.stack([np.interp(at, d, p[:, 0]), np.interp(at, d, p[:, 1])], 1)]
        coast = own[:, 0] < -3600
        add(own[:, 0], own[:, 1], np.where(rng.random(len(own)) < np.where(coast, .4, .06), PINE, ROUND), .3 + .6 * rng.random(len(own)))
        taken = Mask(self.bounds, 6.0)   # planted trees keep the space around them
        for dx in (-5, 0, 5):
            for dz in (-5, 0, 5):
                taken.v[taken.index(own[:, 0] + dx, own[:, 1] + dz)] = True
        x0, z0, x1, z1 = self.area
        for kind, (_, gap, mix, small, large) in GROWS.items():
            if not gap:
                continue
            gx, gz = np.meshgrid(np.arange(x0, x1, gap), np.arange(z0, z1, gap))
            gx, gz = ((g + rng.random(g.shape) * gap * .85).ravel() for g in (gx, gz))
            keep = (kinds.at(gx, gz) == names.index(kind) + 1) & ~taken.at(gx, gz)
            gx, gz = gx[keep], gz[keep]
            pick = np.searchsorted(np.cumsum([p for _, p in mix]) - 1e-9, rng.random(len(gx))).clip(0, len(mix) - 1)
            add(gx, gz, np.array([k for k, _ in mix])[pick], small + (large - small) * rng.random(len(gx)))
        x, z, sort, size = (np.concatenate(v) for v in (x, z, sort, size))
        free = np.ones(len(x), bool)
        for dx, dz in ((0, 0), (1.2, 0), (-1.2, 0), (0, 1.2), (0, -1.2)):
            free &= ~blocked.at(x + dx, z + dz)
        free &= ~water.at(x, z) & (x > x0) & (x < x1) & (z > z0) & (z < z1)
        x, z, sort, size = x[free], z[free], sort[free], size[free]
        code = sort + 4 * (size * 15.99).astype(int).clip(0, 15) + 64 * rng.integers(0, 16, len(x))
        return np.stack([x, terrain.many(x, z) - .1, z, code], 1)

    def fences(self, net, terrain, roads, buildings, fronts, paths, water):
        """Triangles (as in RoadSheets, with a light code) and solid walls of everything that encloses land."""
        out, solid, self.length = [], [], defaultdict(float)
        cross = defaultdict(list)
        for line in paths:
            for a, b in zip(line, line[1:]):
                for k in {(int(min(a[0], b[0]) // 20) + i, int(min(a[1], b[1]) // 20) + j) for i in range(int(abs(a[0] - b[0]) // 20) + 2) for j in range(int(abs(a[1] - b[1]) // 20) + 2)}:
                    cross[k].append((a, b))
        meet = Counter((round(x, 1), round(z, 1)) for _, _, line in self.barriers for x, z in (line[0], line[-1]))
        for kind, tags, line in self.barriers:
            high, thick, colour = BARRIERS[kind]
            try:
                high = min(4.0, max(.5, float(tags['height'].split()[0].replace(',', '.'))))
            except (KeyError, ValueError):
                pass
            spots = []
            for a, b in zip(line, line[1:]):
                n = max(1, math.ceil(math.dist(a, b) / 2))
                spots += [((a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n), k == 0) for k in range(n)]
            spots.append((line[-1], True))
            p = np.array([s[0] for s in spots])
            near, hidden = roads.at(p[:, 0], p[:, 1]), buildings.at(p[:, 0], p[:, 1]) | water.at(p[:, 0], p[:, 1])
            wet, inside = water.at(p[:, 0], p[:, 1]), buildings.at(p[:, 0], p[:, 1])
            ways, place, house = [], [], []
            for i, (q, _) in enumerate(spots):   # where each spot ends up, and whether that is along the front of a house
                a, b = spots[max(0, i - 1)][0], spots[min(len(spots) - 1, i + 1)][0]
                l = math.dist(a, b) or 1
                ways.append(((b[0] - a[0]) / l, (b[1] - a[1]) / l))
                to = q if hidden[i] or not near[i] else self.aside(net, *q, ways[i])
                place.append(None if to and self.rails.at(*to) else to)
                house.append(thick < .5 and bool(place[i]) and not wet[i] and bool(fronts.along(*place[i], ways[i], terrain.at(*place[i]))))
                if place[i] and place[i] != q and buildings.at([place[i][0]], [place[i][1]])[0]:
                    inside[i] = True
            hidden = hidden | inside | np.array(house)
            def to_house(q, j):
                """The end of a piece that stops at a house: q is its last point, and spot j is behind the house wall or beside it."""
                if not 0 <= j < len(spots) or not hidden[j] or wet[j] or not place[j] or near[j] and not house[j]:
                    return []
                r = place[j]
                if not house[j]:
                    return [(r, True)] if math.dist(q, r) > .1 else []
                l = math.dist(q, r) or 1
                way, y, lo, hi, front = ((r[0] - q[0]) / l, (r[1] - q[1]) / l), terrain.at(*r), 0, 1, None
                if abs(way[0] * ways[j][0] + way[1] * ways[j][1]) < .985:
                    way = ways[j]
                for _ in range(6):
                    m = (lo + hi) / 2
                    f = fronts.along(q[0] + (r[0] - q[0]) * m, q[1] + (r[1] - q[1]) * m, way, y)
                    lo, hi, front = (lo, m, f) if f else (m, hi, front)
                front, r = front or fronts.along(*r, way, y), (q[0] + (r[0] - q[0]) * hi, q[1] + (r[1] - q[1]) * hi)
                end = [(r, True)] if math.dist(q, r) > .1 else []
                return end + [(front, True)] if front and math.dist(end[0][0] if end else q, front) > .1 else end   # round the corner, up to the house
            corners = [meet[round(x, 1), round(z, 1)] > 1 for x, z in (line[0], line[-1])]   # another one begins there
            run, since = [], 0
            for i, (q, corner) in enumerate(spots):
                spot = None if hidden[i] else place[i]
                if spot and self.gate(cross, *spot, ways[i]):
                    spot = None
                if spot:
                    since = since if run else i
                    run.append((spot, corner))
                if run and (not spot or i == len(spots) - 1):
                    until = since + len(run)
                    ends = [corners[0] if since == 0 else hidden[since - 1], corners[1] if until == len(spots) else hidden[until]]
                    whole = since == 0 and until == len(spots)
                    run = to_house(run[0][0], since - 1)[::-1] + run + to_house(run[-1][0], until)
                    self.build(out, solid, terrain, thin(run), kind, high, thick, colour, LEAST if whole or any(ends) else ALONE, joined=ends)
                    run = []
        return out, solid

    def aside(self, net, x, z, along):
        """The nearest place beside the roads for a point of a wall, or None where the wall has to make way."""
        x1, z1 = x, z
        for _ in range(3):
            worst = 0
            for i in net.near(x1, z1):
                e = net.edges[i]
                if e.covered or min(net.h[e.a], net.h[e.b]) > 3 and e.open:
                    continue
                d = net.distance(e, x1, z1)[0]
                push = e.full + SPACE - d
                if push > worst + 1e-3:
                    dx, dz = net.direction(e)
                    if d < 1.2 or abs(dx * along[0] + dz * along[1]) < .8:
                        return None
                    (x0, z0) = net.pos[e.a]
                    s = 1 if (x1 - x0) * -dz + (z1 - z0) * dx > 0 else -1
                    worst, to = push, (x1 - dz * s * push, z1 + dx * s * push)
            if not worst:
                return x1, z1
            x1, z1 = to
            if math.hypot(x1 - x, z1 - z) > PUSH:
                return None
        return None

    def gate(self, cross, x, z, along):
        """Whether a path crosses here."""
        for (ax, az), (bx, bz) in cross.get((int(x // 20), int(z // 20)), ()):
            dx, dz = bx - ax, bz - az
            l2 = dx * dx + dz * dz
            t = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / l2))
            if math.hypot(x - ax - dx * t, z - az - dz * t) < GAP and abs(dx * along[0] + dz * along[1]) < .7 * math.sqrt(l2):
                return True
        return False

    def build(self, out, solid, terrain, line, kind, high, thick, colour, least=LEAST, guard=0, joined=(False, False)):
        """guard: it is also at least a metre higher than the ground this far away, so that no car can jump over from a bank.
        joined: whether something else is at its ends. Then it goes on for half its thickness, which closes the corner."""
        if len(line) < 2 or sum(math.dist(a, b) for a, b in zip(line, line[1:])) < least:
            return
        r = thick / 2
        line = [tuple(p) for p in line]
        for (i, j), more in zip(((0, 1), (-1, -2)), joined):
            if more and kind != 'fence':
                l = math.dist(line[i], line[j]) or 1
                line[i] = tuple(p + (p - q) / l * r for p, q in zip(line[i], line[j]))
        points = [line[0]]
        for a, b in zip(line, line[1:]):   # short enough to follow the ground
            n = max(1, math.ceil(math.dist(a, b) / 7))
            points += [(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in range(1, n + 1)]
        points = [p for p, q in zip(points, [None] + points) if q is None or math.dist(p, q) > .05]
        if len(points) < 2:
            return
        p = np.array(points)
        d = np.diff(p, axis=0)
        n = np.stack([-d[:, 1], d[:, 0]], 1) / np.hypot(*d.T)[:, None]
        n0, n1 = np.vstack([n[:1], n]), np.vstack([n, n[-1:]])
        side = ((n0 + n1) / np.maximum(.3, 1 + (n0 * n1).sum(1))[:, None] * r).tolist()   # pieces that meet share their corners
        g = terrain.stand(p[:, 0], p[:, 1])
        more = np.zeros(len(p))
        for v in np.arange(8) * math.pi / 4 if guard else ():
            more = np.maximum(more, terrain.many(p[:, 0] + guard * math.cos(v), p[:, 1] + guard * math.sin(v)) + 1 - g - high)
        g, more = g.tolist(), more.round(2).tolist()
        def quad(a, b, c, d, colour, light=255):
            out.extend([((a, b, c), colour, light), ((a, c, d), colour, light)])
        for i in range(len(points) - 1):
            self.length[kind] += math.dist(points[i], points[i + 1])
            at = lambda k, s, h: (points[i + k][0] + side[i + k][0] * s, g[i + k] + h + (more[i + k] if h > 1 else 0), points[i + k][1] + side[i + k][1] * s)
            if kind == 'fence':
                quad(at(0, 0, -.2), at(1, 0, -.2), at(1, 0, high - .09), at(0, 0, high - .09), colour, FENCE)
                quad(at(0, 0, high - .09), at(1, 0, high - .09), at(1, 0, high), at(0, 0, high), colour)   # top rail
            else:
                for s in (-1, 1):
                    quad(at(0, s, -.4), at(1, s, -.4), at(1, s, high), at(0, s, high), colour)
            quad(at(0, -1, high), at(1, -1, high), at(1, 1, high), at(0, 1, high), CAP if kind == 'wall' else colour)
            low, top = min(g[i], g[i + 1]) - .5, max(g[i] + more[i], g[i + 1] + more[i + 1]) + high
            for s in (-1, 1) if thick > .5 else (0,):   # thick ones stop the car at both faces, not in the middle
                (ax, _, az), (bx, _, bz) = at(0, s, 0), at(1, s, 0)
                solid.append((ax, az, bx, bz, low, top))
        if kind != 'fence':
            for k, (x, z), (u, v) in ((0, points[0], points[1]), (-1, points[-1], points[-2])):   # the two ends
                l = math.dist((x, z), (u, v)) or 1
                low, top = g[k] - .5, g[k] + high + more[k]
                nx, nz = -(v - z) / l * r, (u - x) / l * r
                quad((x - nx, g[k] - .4, z - nz), (x + nx, g[k] - .4, z + nz), (x + nx, top, z + nz), (x - nx, top, z - nz), colour)
                if thick > .5:
                    solid.append((x - nx, z - nz, x + nx, z + nz, low, top))


def thin(run):
    """Leaves out points that hardly change the line."""
    line = [q for q, _ in run]
    keep, todo = {0, len(line) - 1}, [(0, len(line) - 1)]
    while todo:
        i, j = todo.pop()
        if j - i < 2:
            continue
        (ax, az), (bx, bz) = line[i], line[j]
        l = math.dist(line[i], line[j])
        far = [abs((bx - ax) * (z - az) - (bz - az) * (x - ax)) / l if l > .01 else math.dist((x, z), (ax, az)) for x, z in line[i + 1:j]]
        k = max(range(len(far)), key=far.__getitem__)
        if far[k] > .1:
            keep.add(i + 1 + k); todo += [(i, i + 1 + k), (i + 1 + k, j)]
    return [line[k] for k in sorted(keep)]
