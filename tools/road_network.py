"""Builds the road network from data/porto-roads.json and works out the height of every road.

Needs only numpy, so it can be run on its own for a report: python tools/road_network.py
Game axes: x = east, z = south. h is the height above the ground, y the height above the river.
"""
import heapq, json, math, os, zlib
from collections import defaultdict
import numpy as np
import car_park, ledges, limits, more_buildings, motorways, street_lines, street_room, terraces
from street_widths import fitting
from terrain import ROUND, STEEPEST

DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'porto-roads.json')
CLASSES = ['service', 'residential', 'unclassified', 'tertiary', 'secondary', 'primary', 'trunk', 'motorway']
HALF_WIDTH = {'service': 2.0, 'residential': 3.5, 'unclassified': 3.5, 'tertiary': 3.8, 'secondary': 4.2, 'primary': 4.8}
PAVED = {'residential', 'unclassified', 'tertiary', 'secondary', 'primary'}
PAVEMENT = 1.6
SHORT_LANE = 25.0    # nor one that ends again after fewer metres than this
SHOULDERS, LEVEL_SHOULDERS = (1.6, 3.1), .6   # the ground is level with the road up to this many metres outside its edge: how much that counts
SINK_LENGTH = {'motorway': 130.0, 'trunk': 110.0}   # longer means gentler ramps; 70 m for everything else
CLEARANCE = 5.0      # road surface to road surface where one passes over another
HEADROOM = 4.6       # at least this much is left after rounding off the ramps
DEPTH = 5.5          # tunnel road below the surface, or below the road it passes under
CUT = .3             # an open cutting is this much wider than the asphalt, on each side
RAMP = {'motorway': .07, 'trunk': .08}   # steepest way down into a tunnel, on level ground; .13 for everything else
PLUNGE = .14         # motorways that would go down more steeply than this from a hill get a longer viaduct. Slip roads at .3
LONG_TUNNEL = 60.0   # shorter tunnels only go underground if a road passes over them at ground level
PASSAGE = 14.0       # and those shorter than this never do
ONE_LANE = 2.5       # half width of tunnels with a single lane
MARGIN = 90.0        # nor those so close to the edge of the map that their ramps would be cut off
SHOULDER = 1.2       # width of the sloping sides of low ramps without pavements
# Road level of the high river bridges above the river, in the middle and at the ends. About 60% of the real
# height, like the hills.
DECKS = {'Ponte da Arrábida': (42.0, 40.5), 'Ponte Infante Dom Henrique': (42.5, 41.0), 'Ponte do Freixo': (20.0, 18.5),
         'Ponte Luiz I (tabuleiro superior)': (37.5, 36.5), 'Ponte Luiz I (tabuleiro inferior)': (5.2, 5.0)}
# Streets that carry on level from a bridge. Elsewhere it is the road of the same class.
ONWARD = {'Ponte Luiz I (tabuleiro superior)': {'Avenida da República', 'Avenida de Vímara Peres'}}
# The street data leaves out the upper deck of Luís I and the avenue before it, which only the metro and
# pedestrians use. Its line comes from the Blender map. The numbers are points of the streets at both ends.
EXTRA_POINTS = {'v1': (2182, 2200), 'v2': (2190, 2255), 'l1': (2198, 2304), 'l2': (2292, 2703)}
EXTRA_WAYS = [
    {'id': 'vimara', 'nodes': [5051610943, 'v1', 'v2', 'l1'], 'tags': {'highway': 'residential', 'name': 'Avenida de Vímara Peres'}},
    {'id': 'luis', 'nodes': ['l1', 'l2', 3398946034], 'tags': {'highway': 'residential', 'name': 'Ponte Luiz I (tabuleiro superior)', 'bridge': 'yes', 'layer': '2'}},
]
# A private road that ends behind its own bridge over the ring road, right where the bridge of the metro has to be
LEFT_OUT = {430528863, 430528866, 430528904}
VERGE = .4           # raised roads without pavements have this much room between asphalt and barrier
VIADUCT = 6.0        # roads higher than this stand on pillars, not on a bank
APART = .25          # roads side by side that differ more in height than this are kept apart by a wall
NARROWEST = 2.05     # room that is always left between the middle of a road and that wall
STEP = 6.0           # spacing of points on roads that may be raised
FLAT = .05           # lower than this counts as ground level
CELL = 25.0
FLYOVER = 90.0       # a street that passes below a bridge and meets its end within this distance stays level
DESCENT = .11        # slope of a bridge that comes down to such a street
GENTLE = .07         # other bridges come down to the ground at their ends if that takes no steeper slope than this


def projector(lat0, lon0):
    """Spherical transverse Mercator around the map's origin, as used when the Blender map was made."""
    radius, a0 = 6378137.0, math.radians(lat0)
    def project(lat, lon):
        a, o = math.radians(lat), math.radians(lon - lon0)
        b = math.sin(o) * math.cos(a)
        return (.5 * radius * math.log((1 + b) / (1 - b)), -radius * (math.atan(math.tan(a) / math.cos(o)) - a0))
    return project


def class_of(t):
    kind = t['highway'].replace('_link', '')
    return {'living_street': 'residential', 'road': 'service'}.get(kind, kind)


def in_tunnel(t):
    return t.get('tunnel') not in (None, 'no', 'building_passage')


def usual_half(t):
    """Half the usual width of a road, from its class and its lanes."""
    kind, link = class_of(t), t['highway'].endswith('_link')
    lanes = int(t['lanes']) if t.get('lanes', '').isdigit() else 1 if link else 2
    if kind in ('motorway', 'trunk') or link:
        return min(7.5, max(3.0, lanes * 1.75 + (1.2 if link else .8)))
    if t.get('oneway') == 'yes' and (in_tunnel(t) or t.get('name', '').startswith('Túnel')) and t.get('lanes', '1') == '1':
        return ONE_LANE
    return HALF_WIDTH[kind]


class Level:
    """Flat ground, for trying things out without a terrain."""
    def at(self, x, z): return 0.0
    def over_river(self, x, z): return False
    def bottom(self, x, z): return 0.0
    def wet(self, x, z): return False


class Edge:
    __slots__ = ('a', 'b', 'kind', 'link', 'half', 'full', 'layer', 'bridge', 'way', 'lanes', 'open', 'tunnel', 'covered', 'filled', 'limit', 'many')

    def __init__(self, a, b, way, w):
        self.a, self.b, self.way = a, b, w
        self.kind, self.link, self.half, self.full, self.layer, self.bridge, self.lanes, self.tunnel = way
        self.covered = False      # underground, with the surface intact above it
        self.open = self.bridge   # nothing solid underneath
        self.filled = False       # was a bridge, now ordinary ground
        self.many = 0             # lanes of a street, in both directions together, if known
        self.limit = None         # narrowed beside another road: widths at a (left, right) and at b (left, right)


class Network:
    def __init__(self, origin, bounds, terrain=None, houses=None, buses=()):
        self.terrain, self.bounds, self.buses = terrain or Level(), bounds, buses   # buses: ways that bus lines use
        self.pos, self.h, self.added, self.edges, self.ways, self.names, self.tags, self.ledges = [], [], [], [], [], [], [], []
        self.load(origin, bounds, houses)
        self.index()
        self.find_crossings()
        self.drop_idle_bridges()
        self.even_out()
        self.links = defaultdict(list)
        for i, e in enumerate(self.edges):
            self.links[e.a].append(i); self.links[e.b].append(i)
        self.index()
        self.find_crossings()
        self.floor = [self.terrain.at(*p) for p in self.pos]
        self.y = self.floor
        self.solve()
        self.dig()
        for i in self.ramp():
            for a in (self.edges[i].a, self.edges[i].b):
                if math.dist(self.pos[a], terraces.FOOT) > 3:
                    self.h[a] = round(float(terraces.height(self.pos[a][1])) - self.floor[a], 3)
        self.y = [a + b for a, b in zip(self.floor, self.h)]
        self.ends = ledges.settle_ends(self)
        self.y = [a + b for a, b in zip(self.floor, self.h)]
        # how level the road is at each point: 0 leans with the ground, 1 is as level as a bridge
        high = self.h.copy()
        for e in self.edges:
            high[e.a], high[e.b] = max(high[e.a], self.h[e.b]), max(high[e.b], self.h[e.a])
        self.firm = [(k := max(0.0, min(1.0, v / 3))) * k * (3 - 2 * k) for v in high]
        for line, info, first in self.ways:
            own = self.edges[first:first + len(line) - 1]
            if info[2] == info[3] and not info[1] and not self.halves[self.edges[first].way] and any(map(self.raised, own)):
                for e in own:
                    e.full = max(e.full, e.half + VERGE)
        self.index()
        self.keep_apart()
        self.open_undersides()

    def keep_apart(self):
        """Where two roads run side by side at different heights, and their asphalt would overlap, each one ends
        at a line between them. self.beside_wall: (way, point on it, side) -> (width, height of the other road, whether
        that one is in a cutting). Side 0 is left, 1 is right, seen along the way."""
        self.beside_wall, self.tight = {}, 0
        for w, (line, info, first) in enumerate(self.ways):
            if not any(self.h[a] for a in line):
                continue
            found, close = {}, {}
            for i, a in enumerate(line):
                around = [self.edges[first + j] for j in (i - 1, i) if 0 <= j < len(line) - 1]
                if not any(self.h[e.a] or self.h[e.b] for e in around):
                    continue
                e = around[-1]
                own, (x, z), (dx, dz) = {self.edges[j].way for j in self.links[a]}, self.pos[a], self.direction(e)
                r = max(o.full for o in around)
                for j in {j for k in (-1, 0, 1) for j in self.near(x - dz * r * k, z + dx * r * k)}:
                    f = self.edges[j]
                    if f.way in own or f.covered != e.covered:
                        continue
                    (x0, z0), (x1, z1), (fx, fz) = self.pos[f.a], self.pos[f.b], self.direction(f)
                    t = ((x - x0) * (x1 - x0) + (z - z0) * (z1 - z0)) / ((x1 - x0) ** 2 + (z1 - z0) ** 2)
                    d, y = self.distance(f, x, z)
                    if not -.02 <= t <= 1.02 or abs(dx * fx + dz * fz) < .85 or d >= r + f.full or abs(y - self.y[a]) >= CLEARANCE - .8 and (f if y > self.y[a] else e).open:
                        continue
                    apart = abs(y - self.y[a]) > APART
                    if d < 2 * NARROWEST:
                        self.tight += apart
                        continue
                    split = min(max(d * e.half / (e.half + f.half), NARROWEST), d - NARROWEST) - .15
                    side = int(-dz * (x0 + (x1 - x0) * t - x) + dx * (z0 + (z1 - z0) * t - z) > 0)
                    into = found if apart else close
                    if split < min(r, into.get((i, side), (99,))[0]):
                        into[i, side] = (split, y, self.sunken(f))
            for i in range(1, len(line) - 1):   # no single gaps
                for s in (0, 1):
                    p, q = found.get((i - 1, s)), found.get((i + 1, s))
                    if p and q and (i, s) not in found:
                        found[i, s] = ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, p[2])
            for i, s in list(found):   # the wall starts gently, one point earlier
                for k in (i - 1, i + 1):
                    if (k, s) in close:
                        found.setdefault((k, s), close[k, s])
            for (i, s), v in found.items():
                self.beside_wall[w, i, s] = v
            for i in range(len(line) - 1):
                e = self.edges[first + i]
                if any((k, s) in found for k in (i, i + 1) for s in (0, 1)):
                    e.limit = tuple(tuple(min(e.full, found.get((k, s), (99,))[0]) for s in (0, 1)) for k in (i, i + 1))

    def drop_idle_bridges(self):
        """The game has no railways. Bridges with only tracks, a path or a stream below them become ordinary
        streets, and so do short underpasses that no road crosses."""
        used, at = {self.edges[i].way for pair in self.crossings for i in pair}, defaultdict(list)
        ways = [w for w, (_, info, _) in enumerate(self.ways) if info[5]]
        for w in ways:
            for a in self.ways[w][0]:
                at[a].append(w)
        seen, self.dropped = set(), []
        for w in ways:
            group, todo = [], [w]
            while todo:   # the parts of one long bridge stay or go together
                v = todo.pop()
                if v not in seen:
                    seen.add(v)
                    group.append(v)
                    todo += [o for a in self.ways[v][0] for o in at[a]]
            if group and not any(v in used or self.names[v] in DECKS or any(self.terrain.wet(*self.pos[a]) for a in self.ways[v][0]) for v in group):
                self.dropped += group
        crossed = {self.edges[i].way for pair in self.crossings + self.tunnels for i in pair}
        under = [w for w, (line, info, _) in enumerate(self.ways) if info[7] and w not in crossed
                 and sum(math.dist(self.pos[a], self.pos[b]) for a, b in zip(line, line[1:])) <= LONG_TUNNEL]
        ends = defaultdict(set)
        for w, (line, info, _) in enumerate(self.ways):
            if info[7]:
                for a in line:
                    ends[a].add(w)
        under = [w for w in under if not any(ends[a] - {w} for a in self.ways[w][0])]   # not parts of a longer tunnel
        for w in self.dropped + under:
            line, info, first = self.ways[w]
            info = (*info[:4], 0, False, info[6], False)
            self.ways[w] = (line, info, first)
            for e in self.edges[first:first + len(line) - 1]:
                e.layer, e.bridge, e.open, e.tunnel, e.filled = 0, False, False, False, True
        self.dropped += under

    def even_out(self):
        """Changes the ground so that roads do not lean sideways, and keep their own smooth height even beside a cliff."""
        if not hasattr(self.terrain, 'level'):
            return
        self.terrain.forget_decks([(self.pos[e.a], self.pos[e.b], e.full + (40 if self.names[e.way] in DECKS else 22)) for e in self.edges if e.bridge])
        left, right, weight, height, hold, level = [], [], [], [], [], self.street_heights()
        streets = {a for e in self.edges if not e.bridge for a in (e.a, e.b)}
        ends = [self.pos[a] for e in self.edges if e.bridge and self.names[e.way] in DECKS for a in (e.a, e.b)]
        cliffs = [self.pos[a] for e in self.edges if e.bridge and DECKS.get(self.names[e.way], (0, 0))[1] > 30 for a in (e.a, e.b) if a in streets]
        near = {(x // 20 + i, z // 20 + j) for x, z in ends for i in (-1, 0, 1) for j in (-1, 0, 1)}
        ramp = set(self.ramp())
        for i, e in enumerate(self.edges):
            # the ground stays level for the first metres of a high bridge, so that no cliff begins right at its end
            if e.tunnel or i in ramp or e.bridge and not (self.names[e.way] in DECKS and any(math.dist(self.pos[a], p) < 25 for a in (e.a, e.b) for p in cliffs)):
                continue
            (x0, z0), (x1, z1), (dx, dz) = self.pos[e.a], self.pos[e.b], self.direction(e)
            d = math.dist((x0, z0), (x1, z1))
            n, w = max(1, round(d / 5)), .4 if e.kind == 'service' else 1
            for k in range(n):
                x, z = (p + (q - p) * (k + .5) / n for p, q in ((x0, x1), (z0, z1)))
                left.append((x - dz * e.half, z + dx * e.half)); right.append((x + dz * e.half, z - dx * e.half))
                weight.append(w * d / n)
                height.append(level(i, (k + .5) / n))
                hold.append(20 if (x // 20, z // 20) in near and e.kind != 'service' else 1)   # firmly, where a river bridge begins
        left, right, weight, height = (np.array(v) for v in (left, right, weight, height))
        self.terrain.level(left, right, weight, height, np.array(hold), self.terrain.shoulders(left, right, height, weight, SHOULDERS, LEVEL_SHOULDERS))
        if ramp:
            line = sorted({self.pos[a] for i in ramp for a in (self.edges[i].a, self.edges[i].b)}, key=lambda p: p[1])
            self.terrain.terrace = terraces.Terrace(line, self.edges[min(ramp)].half)
            self.terrain.terrace.shape(self.terrain)
        self.ledges = ledges.mend(self, self.terrain)
        self.terrain.simplify([(self.pos[e.a], self.pos[e.b], e.full + 7) for e in self.edges if e.kind != 'service'])

    def ramp(self):
        """Numbers of the edges of the ramp to the terrace of Serra do Pilar: see terraces.py."""
        return [i for i, e in enumerate(self.edges) if self.ids[e.way] == terraces.RAMP]

    def street_heights(self):
        """Smooth heights along the streets, from the survey: a function of the edge and how far along it (0 to 1).
        Bridges and tunnels only connect the streets at their ends."""
        n, x, z = len(self.pos), [p[0] for p in self.pos], [p[1] for p in self.pos]
        a, b, length, solid, chains = [], [], [], [], []
        for e in self.edges:   # points at most 8 m apart
            (x0, z0), (x1, z1) = self.pos[e.a], self.pos[e.b]
            d = math.dist((x0, z0), (x1, z1))
            k = max(1, math.ceil(d / 8))
            chain = [e.a, *range(len(x), len(x) + k - 1), e.b]
            x += [x0 + (x1 - x0) * i / k for i in range(1, k)]; z += [z0 + (z1 - z0) * i / k for i in range(1, k)]
            a += chain[:-1]; b += chain[1:]; length += [max(.5, d / k)] * k; solid += [not (e.bridge or e.tunnel or e.filled or self.ids[e.way] == terraces.RAMP)] * k
            chains.append(chain)
        n, a, b, length = len(x), np.array(a), np.array(b), np.array(length)
        calm = np.repeat([2.5 if self.halves[e.way] else 1.0 for e in self.edges], [len(c) - 1 for c in chains])   # fast roads are smoother
        j, j0, j1, t1, room = self.opposite   # and both directions of a motorway are equally high
        firm = .6 * ((9 - room) / 4).clip(0, 1)
        own = np.array(solid) * length / 2
        weight = np.bincount(a, own, n) + np.bincount(b, own, n)
        target = self.terrain.surveyed(np.array(x), np.array(z))
        for e in self.edges:   # the streets meet the river bridges at their level
            if e.bridge and self.names[e.way] in DECKS:
                for i in (e.a, e.b):
                    if weight[i]:
                        target[i], weight[i] = DECKS[self.names[e.way]][1], 200
        def smooth(t, over):
            pull, base, tie = over * over / length * calm, weight + 1e-4, over * over * firm
            size = base + np.bincount(a, pull, n) + np.bincount(b, pull, n) + np.bincount(j, tie, n) + np.bincount(j0, tie * (1 - t1) ** 2, n) + np.bincount(j1, tie * t1 ** 2, n)
            def force(v):
                f, o = (v[a] - v[b]) * pull, (v[j] - v[j0] * (1 - t1) - v[j1] * t1) * tie
                return base * v + np.bincount(a, f, n) - np.bincount(b, f, n) + np.bincount(j, o, n) - np.bincount(j0, o * (1 - t1), n) - np.bincount(j1, o * t1, n)
            y = t.copy()
            rest = weight * t + 1e-4 * y - force(y)
            q = rest / size
            was = rest @ q
            for _ in range(400):
                if was < 1e-4:
                    break
                f = force(q)
                k = was / (q @ f)
                y += k * q; rest -= k * f
                now = rest @ (rest / size)
                q, was = rest / size + now / was * q, now
            return y
        y = smooth(target, ROUND)
        y += smooth(target - y, ROUND)   # once more with what was lost, so that hilltops and dips keep their height
        def limit(y, sign):
            """Moves points down (or up) until no street is too steep."""
            y = y * sign
            while True:
                low = y.copy()
                np.minimum.at(low, a, y[b] + STEEPEST * length)
                np.minimum.at(low, b, y[a] + STEEPEST * length)
                if (y - low).max() < .01:
                    return low * sign
                y = low
        y = smooth((limit(y, 1) + limit(y, -1)) / 2, ROUND / 3)   # half way between filling the dips and cutting the hills
        def at(edge, t):
            chain = chains[edge]
            k = min(int(t * (len(chain) - 1)), len(chain) - 2)
            t = t * (len(chain) - 1) - k
            return y[chain[k]] * (1 - t) + y[chain[k + 1]] * t
        return at

    # ------------------------------------------------------------- reading
    def load(self, origin, bounds, houses):
        with open(DATA, encoding='utf8') as f:
            data = json.load(f)
        project = projector(*origin)
        place = {k: project(*v) for k, v in data['nodes'].items()} | EXTRA_POINTS
        self.drawn, self.place = place.copy(), place   # where the points of the streets are in OpenStreetMap, and where they are moved to
        data['ways'] = [w for w in data['ways'] if w['id'] not in LEFT_OUT | terraces.LEFT_OUT | car_park.LEFT_OUT] + EXTRA_WAYS
        indoors = more_buildings.indoors(data['ways'], data['nodes'])
        limits.Limit().add_turns(data['ways'], place)
        self.lines, self.tidied = motorways.tidy(data['ways'], place, DECKS)
        self.straightened = street_lines.tidy(data['ways'], place, DECKS, {str(k) for k in EXTRA_POINTS})
        self.moved_houses, self.no_houses = {}, []
        if houses:
            wet = self.terrain.wet_many if getattr(self.terrain, 'water', None) is not None else None
            half_of = lambda w, k: w['halves'][k] if 'halves' in w else usual_half(w['tags'])
            self.moved_houses, self.no_houses, _ = street_room.fit(data['ways'], place, houses, lambda w: usual_half(w['tags']), half_of, DECKS, wet)
        self.halves, self.lanes_at, self.on_line = [], [], [[] for _ in self.lines]   # per way: half widths and lanes at its points, or None
        self.wide = []   # the same for streets: half widths at the points, or None where it is the same everywhere
        x0, z0, x1, z1 = bounds
        inside = lambda p: x0 < p[0] < x1 and z0 < p[1] < z1
        bridge_cells = set()
        for w in data['ways']:
            if 'bridge' in w['tags'] or 'tunnel' in w['tags']:
                for a, b in zip(w['nodes'], w['nodes'][1:]):
                    p, q = place[str(a)], place[str(b)]
                    n = max(1, int(math.dist(p, q) / 100))
                    for i in range(n + 1):
                        cx, cz = (p[0] + (q[0] - p[0]) * i / n) // 200, (p[1] + (q[1] - p[1]) * i / n) // 200
                        bridge_cells |= {(cx + i, cz + j) for i in (-2, -1, 0, 1, 2) for j in (-2, -1, 0, 1, 2)}
        self.ids = []   # of the ways in OpenStreetMap
        ids, self.turns = {}, []   # where motorways turn back at the edge of the map
        def node(key, p):
            if key not in ids:
                ids[key] = len(self.pos); self.pos.append(p); self.h.append(0.0); self.added.append(isinstance(key, tuple))
            return ids[key]
        for w in data['ways']:
            t = w['tags']
            kind, link, tunnel = class_of(t), t['highway'].endswith('_link'), in_tunnel(t)
            layer = int(float(t.get('layer', 1 if t.get('bridge') not in (None, 'no') else -1 if tunnel else 0)))
            if kind == 'service' and layer < 0 or w['id'] in indoors:
                continue  # car parks underground and in buildings
            lanes = int(t['lanes']) if t.get('lanes', '').isdigit() else 1 if link else 2
            fast, widths = w.get('halves'), w.get('halves') or w.get('wide')   # roads slowly get wider or narrower
            wide, many, far, middle, lanes_on = [], [], [], [], []
            half = max(widths) if widths else usual_half(t)
            full = half + (PAVEMENT if kind in PAVED and not link else 0)
            info = (kind, link, half, full, layer, t.get('bridge') not in (None, 'no') and layer > 0, lanes, tunnel and layer < 0)
            line, wi = [], len(self.ways)
            def also(k, t):
                if widths:
                    wide.append(widths[k] + (widths[k + 1] - widths[k]) * t if t else widths[k])
                if fast:
                    many.append(w['lanes_at'][k]); far.append(w['along'][k] + (w['along'][k + 1] - w['along'][k]) * t if t else w['along'][k])
            for k, (a, b) in enumerate(zip(w['nodes'], w['nodes'][1:])):
                p, q = place[str(a)], place[str(b)]
                if not (inside(p) and inside(q)) or p == q:
                    if len(line) > 1:
                        break
                    line, wide, many, far, middle, lanes_on = [], [], [], [], [], []
                    continue
                if not line:
                    line = [node(a, p)]
                    also(k, 0)
                d = math.dist(p, q)
                near = (p[0] // 200, p[1] // 200) in bridge_cells
                n = max(1, math.ceil(d / STEP)) if near else 1
                for i in range(1, n):
                    line.append(node((w['id'], a, b, i), (p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n)))
                    also(k, i / n)
                line.append(node(b, q))
                also(k + 1, 0)
                if widths:
                    middle += [(widths[k] + widths[k + 1]) / 2] * n
                if 'many' in w:
                    lanes_on += [w['many'][k]] * n
            if len(line) < 2:
                continue
            first = len(self.edges)
            for k, (a, b) in enumerate(zip(line, line[1:])):
                e = Edge(a, b, info, wi)
                if fast:
                    e.half = e.full = max(wide[k:k + 2])
                elif widths:
                    e.half, e.full = middle[k], middle[k] + full - half
                self.edges.append(e)
            self.halves.append(wide if fast else None)
            self.wide.append(wide if widths and not fast and max(wide) - min(wide) > .02 else None)
            self.lanes_at.append(many if fast else None)
            if lanes_on:
                self.share(line, self.edges[first:], lanes_on)
            if fast:
                self.on_line[w['line']] += [(s, a, wi) for s, a in zip(far, line)]
            self.ways.append((line, info, first))
            if str(w['id']).startswith('turn') and link:
                self.turns.append(line)
            self.ids.append(w['id'])
            self.tags.append(t)
            self.names.append(t.get('name') or t.get('ref') or t['highway'])

        self.line_of = {w: n for n, own in enumerate(self.on_line) for _, _, w in own}
        self.strips = motorways.strips(self.lines)
        self.opposite = self.facing()

    def share(self, line, edges, many):
        """Gives every piece of a street its lanes, or as many of them as fit."""
        runs = []   # lanes, metres and pieces
        for a, b, e, n in zip(line, line[1:], edges, many):
            n = min(n, max(2, int(fitting(e.half + .01))))
            if not runs or runs[-1][0] != n:
                runs.append([n, 0.0, []])
            runs[-1][1] += math.dist(self.pos[a], self.pos[b]); runs[-1][2].append(e)
        while True:
            short = [i for i in range(1, len(runs) - 1) if runs[i][1] < SHORT_LANE and runs[i][0] > max(runs[i - 1][0], runs[i + 1][0])]
            if not short:
                break
            i = min(short, key=lambda i: runs[i][1])
            j = i - 1 if runs[i - 1][0] >= runs[i + 1][0] else i + 1
            runs[j][1] += runs[i][1]; runs[j][2] += runs[i][2]
            del runs[i]
        for n, _, own in runs:
            for e in own:
                e.many = n

    def flow(self, e):
        """Direction of the traffic on an edge: 1 only from a to b, 2 only from b to a, 0 both."""
        t = self.tags[e.way]
        way = t.get('oneway')
        ring, fast = t.get('junction') in ('roundabout', 'circular'), e.kind in ('motorway', 'trunk')
        return 2 if way == '-1' else 1 if way in ('yes', '1', 'true') or ring or fast and way != 'no' else 0

    def traffic(self, e):
        """Two bytes for the traffic on an edge. The first: direction (1 only from a to b, 2 only from b to a, 0 both),
        4 x the lanes in each direction, 32 for roundabouts, 64 for slip roads and 128 for a lane in the middle of a
        two-way street that belongs to neither direction. The second: parked cars
        (1 on the left, 2 on the right, seen from a to b), 4 x how full those rows are, from 0 to 3, and 16 for streets
        that buses use."""
        t = self.tags[e.way]
        ring, flow, middle = t.get('junction') in ('roundabout', 'circular'), self.flow(e), False
        if e.many > 2:
            lanes, middle = (e.many, False) if flow else (e.many // 2, e.many % 2 == 1)
        elif self.halves[e.way]:
            lanes = round((2 * e.half - 1.6) / 3.5)
        elif flow:
            lanes = e.many or (int(t['lanes']) if t.get('lanes', '').isdigit() else 2 if e.kind in ('secondary', 'primary') and not e.link else 1)
            lanes = min(lanes, int(2 * e.half / 2.9))
        else:
            lanes = 1
        lanes = max(1, min(5, lanes))
        rows, chance = 0, zlib.crc32(f'{self.names[e.way]} {e.way}'.encode())
        often = {'residential': 75, 'unclassified': 45, 'tertiary': 45, 'secondary': 20}.get(e.kind, 0)
        if t['highway'] == 'living_street':
            often = 35
        if chance % 100 < often and lanes == 1 and e.many < 3 and not (e.link or ring or e.bridge or e.tunnel):
            side = 1 + (chance >> 8) % 2
            rows = (3 if flow and (chance >> 10) % 5 < 2 else side) + 4 * ((chance >> 14) % 4)
        rows += 16 * (self.ids[e.way] in self.buses)
        return flow + 4 * lanes + 32 * ring + 64 * e.link + 128 * middle, rows

    def facing(self, widest=9.0):
        """Points of a motorway beside its other direction, as arrays: the point, the two points around the place on
        the other side, how far that is from the first of them to the second (0 to 1), and the room between both roads."""
        out, lines = [], []
        for own in self.on_line:
            own = sorted({(s, a) for s, a, _ in own})
            lines.append((np.array([s for s, _ in own]), [a for _, a in own]))
        for run in self.strips:
            s, t, gap = (np.array(v) for v in zip(*((r[3], r[5], math.dist(r[0], r[1])) for r in run)))
            n, m = run[0][2], run[0][4]
            for here, there, u, v, g in ((n, m, s, t, gap), (m, n, np.maximum.accumulate(t[::-1]), s[::-1], gap[::-1])):
                (at, nodes), (to, others) = lines[here], lines[there]
                if len(at) < 2 or len(to) < 2:
                    continue
                for i in range(*np.searchsorted(at, [u[0], u[-1]]).tolist()):
                    w, room = float(np.interp(at[i], u, v)), float(np.interp(at[i], u, g))
                    k = int(np.searchsorted(to, w).clip(1, len(to) - 1))
                    if room < widest and to[k - 1] <= w <= to[k] and .01 < to[k] - to[k - 1] < 30:
                        out.append((nodes[i], others[k - 1], others[k], (w - to[k - 1]) / (to[k] - to[k - 1]), room))
        j, a, b, f, room = zip(*out) if out else ((),) * 5
        return np.array(j, int), np.array(a, int), np.array(b, int), np.array(f, float), np.array(room, float)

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
        """Distance from a point to an edge, and the edge's y there."""
        (x0, z0), (x1, z1) = self.pos[e.a], self.pos[e.b]
        dx, dz = x1 - x0, z1 - z0
        t = max(0.0, min(1.0, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz)))
        return math.hypot(x - x0 - dx * t, z - z0 - dz * t), self.y[e.a] + (self.y[e.b] - self.y[e.a]) * t

    def blended(self, x, z, y):
        """Height y of the surface near height y where roads overlap. Same formula as Roads.surface in the game."""
        total = weight = 0.0
        g = self.terrain.at(x, z)
        for i in self.near(x, z):
            e = self.edges[i]
            if not (self.h[e.a] or self.h[e.b]):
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
            if close:
                s = t
            if e.limit:
                off = ((z - z0) * dx - (x - x0) * dz) / math.sqrt(len2)
                p, q = (v[int(off > 0)] for v in e.limit)
                if abs(off) > p + (q - p) * max(0.0, min(1.0, t)) + .02:
                    continue
            r, low, high = self.h[e.a] + (self.h[e.b] - self.h[e.a]) * s, min(self.h[e.a], self.h[e.b]), max(self.h[e.a], self.h[e.b])
            if r < 0 if low >= 0 else high <= 0 < r:
                r = 0.0   # just past its end, a ramp does not go on through the ground
            # low ramps lean with the ground, high decks and tunnels are level, and so are pieces that begin low and end high
            if r > 0:
                k = max(0.0, min(1.0, self.firm[e.a] + (self.firm[e.b] - self.firm[e.a]) * s))
            else:
                k = min(1.0, -r / 3)
                k *= k * (3 - 2 * k)
            if r > 0:
                r *= k + (1 - k) * min(1.0, (reach - d) / (reach - min(e.half, e.full - SHOULDER)))   # and slope down to it at the sides
            v = g + r + k * (self.y[e.a] + (self.y[e.b] - self.y[e.a]) * s - g - r)
            v = max(g, v) if r > 0 else min(g, v)
            if abs(v - y) < 1.5:
                w = (1 - d / reach) ** 2 * (1 if close else .02) + 1e-5
                total += v * w; weight += w
        return total / weight if weight else y

    def surfaces(self, points, y):
        """The same as blended, for many points at once: an array of x, z and one of heights."""
        if not hasattr(self, 'near_raised'):
            self.near_raised = {k: np.array([i for i in v if self.h[self.edges[i].a] or self.h[self.edges[i].b]], int) for k, v in self.grid.items()}
            es, pick = self.edges, lambda f: np.array([f(e) for e in self.edges], float)
            self.flat = {'a': np.array([self.pos[e.a] for e in es]), 'b': np.array([self.pos[e.b] for e in es]), 'full': pick(lambda e: e.full), 'half': pick(lambda e: e.half),
                         'ha': pick(lambda e: self.h[e.a]), 'hb': pick(lambda e: self.h[e.b]), 'ya': pick(lambda e: self.y[e.a]), 'yb': pick(lambda e: self.y[e.b]),
                         'fa': pick(lambda e: self.firm[e.a]), 'fb': pick(lambda e: self.firm[e.b]),
                         'limit': np.array([[v for p in e.limit for v in p] if e.limit else [99.0] * 4 for e in es])}
        none = np.zeros(0, int)
        near = [self.near_raised.get(k, none) for k in zip((points[:, 0] // CELL).tolist(), (points[:, 1] // CELL).tolist())]
        n = np.array([len(v) for v in near])
        at, e = np.repeat(np.arange(len(points)), n), np.concatenate(near) if len(near) else none
        f, p, g = self.flat, points[at], self.terrain.many(points[:, 0], points[:, 1])[at]
        d = f['b'][e] - f['a'][e]
        length = np.hypot(d[:, 0], d[:, 1])
        rel = p - f['a'][e]
        t = (rel * d).sum(1) / length ** 2
        s = t.clip(0, 1)
        dist, reach = np.hypot(*(rel - d * s[:, None]).T), f['full'][e] + .2
        close = np.abs(t - s) * length < 1.2
        off = (rel[:, 1] * d[:, 0] - rel[:, 0] * d[:, 1]) / length
        side, w = (off > 0).astype(int), f['limit'][e]
        i = np.arange(len(e))
        lp, lq = w[i, side], w[i, 2 + side]
        ok = (dist <= reach) & (np.abs(off) <= lp + (lq - lp) * s + .02)
        s = np.where(close, t, s)
        ha, hb = f['ha'][e], f['hb'][e]
        low, high, r = np.minimum(ha, hb), np.maximum(ha, hb), ha + (hb - ha) * s
        r = np.where(np.where(low >= 0, r < 0, (high <= 0) & (r > 0)), 0, r)
        k = np.where(r > 0, (f['fa'][e] + (f['fb'][e] - f['fa'][e]) * s).clip(0, 1), (-r / 3).clip(0, 1))
        k = np.where(r > 0, k, k * k * (3 - 2 * k))
        up = r * (k + (1 - k) * np.minimum(1, (reach - dist) / (reach - np.minimum(f['half'][e], f['full'][e] - SHOULDER))))
        r = np.where(r > 0, up, r)
        v = g + r + k * (f['ya'][e] + (f['yb'][e] - f['ya'][e]) * s - g - r)
        v = np.where(r > 0, np.maximum(g, v), np.minimum(g, v))
        ok &= np.abs(v - y[at]) < 1.5
        weight = np.where(ok, (1 - dist / reach) ** 2 * np.where(close, 1, .02) + 1e-5, 0)
        total = np.bincount(at, weight, len(points))
        return np.where(total > 0, np.bincount(at, weight * v, len(points)) / np.maximum(total, 1e-12), y)

    def direction(self, e):
        (x0, z0), (x1, z1) = self.pos[e.a], self.pos[e.b]
        d = math.hypot(x1 - x0, z1 - z0)
        return (x1 - x0) / d, (z1 - z0) / d

    # ----------------------------------------------------------- crossings
    def find_crossings(self):
        """Pairs (upper edge, lower edge) that cross without meeting: at bridges, and over tunnels."""
        found, tunnels, pos = set(), set(), self.pos
        side = lambda a, b, p: (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
        for cell in self.grid.values():
            for i, ei in enumerate(cell):
                e = self.edges[ei]
                for fi in cell[i + 1:]:
                    f = self.edges[fi]
                    if e.layer == f.layer or {e.a, e.b} & {f.a, f.b}:
                        continue
                    a, b, c, d = pos[e.a], pos[e.b], pos[f.a], pos[f.b]
                    if side(a, b, c) * side(a, b, d) < 0 and side(c, d, a) * side(c, d, b) < 0:
                        (found if e.bridge or f.bridge else tunnels).add((ei, fi) if e.layer > f.layer else (fi, ei))
        self.crossings, self.tunnels = sorted(found), sorted(tunnels)

    # ------------------------------------------------------------- heights
    def couple(self):
        """Neighbouring points on roads that run side by side, such as a slip road leaving a motorway.
        They share a height, so the surfaces join without a step."""
        pairs = []
        same = lambda way: ('line', self.line_of[way]) if way in self.line_of else way
        passing = defaultdict(list)   # where one of two roads passes over the other they do not share a height
        for u, l in self.crossings:
            u, l = self.edges[u], self.edges[l]
            passing[frozenset((same(u.way), same(l.way)))].append(self.pos[u.a])
        side = defaultdict(dict)   # and of streets near a crossing, one leads over it and the other one under it
        for c, (u, l) in enumerate(self.crossings):
            u, l = self.edges[u], self.edges[l]
            if not self.halves[u.way] and not self.halves[l.way]:
                over, under = (self.within([e.a, e.b], 60.0) for e in (u, l))
                for n in over.keys() | under.keys():
                    side[n][c] = over.get(n, 99) < under.get(n, 99)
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
                if any(math.dist(p, (x, z)) < 60 for p in passing.get(frozenset((same(e0.way), same(f.way))), ())):
                    continue
                d1 = self.direction(f)
                d, _ = self.distance(f, x, z)
                if abs(d0[0] * d1[0] + d0[1] * d1[1]) < .82:
                    # a side road: level with the road it joins for the first few metres
                    if d < f.full + 3 and (f.way not in best or d < best[f.way][0]) and self.joined(n, f, 18.0):
                        best[f.way] = (d, min((f.a, f.b), key=lambda k: math.dist(self.pos[k], (x, z))))
                    continue
                street = bool(self.halves[e0.way]) != bool(self.halves[f.way])   # beside a fast road: only where they meet
                big = e0.kind == f.kind == 'motorway' and e0.layer == f.layer and not e0.link and not f.link
                overlap = e0.layer == f.layer and d < e0.full + f.full - .3
                if d > e0.full + f.full + .5 or not (d < e0.half + f.half - 1 and e0.layer == f.layer or self.joined(n, f, 35.0) if street else big or overlap or self.joined(n, f, 170.0 if self.halves[e0.way] and self.halves[f.way] else 15.0 if {e0.way, f.way} & self.down else 80.0)):
                    continue
                if f.way not in best or d < best[f.way][0]:
                    m = min((f.a, f.b), key=lambda k: math.dist(self.pos[k], (x, z)))
                    best[f.way] = (d, m)
            pairs += [(n, m) for _, m in best.values() if not any(side[m].get(c, up) != up for c, up in side.get(n, {}).items()) or self.joined(n, self.edges[self.links[m][0]], 18.0)]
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
        fixed, atleast = {}, {}
        river = self.river_bridges()
        for wi, (line, info, first) in enumerate(self.ways):
            if not info[5] or self.names[wi] in DECKS:   # those have their own level: see lift()
                continue
            length = sum(math.dist(self.pos[a], self.pos[b]) for a, b in zip(line, line[1:]))
            if wi in crossing_ways or length > 14:
                hold = atleast if wi in river else fixed
                for a in line:
                    hold[a] = max(hold.get(a, 0.0), CLEARANCE * max(1, level(wi)))
            else:
                for i in range(first, first + len(line) - 1):
                    self.edges[i].open = self.edges[i].bridge = False  # tiny bridge over a stream: keep it flat
        for u, l in self.crossings:
            e, f = self.edges[u], self.edges[l]
            if self.names[e.way] in DECKS:
                continue
            hold = atleast if e.way in river else fixed
            for a in (e.a, e.b):
                hold[a] = max(hold.get(a, 0.0), CLEARANCE * level(e.way))
        for u, l in self.crossings:
            f = self.edges[l]
            if not f.bridge and self.names[self.edges[u].way] not in ONWARD:   # that one is high enough for anything
                for a in (f.a, f.b):
                    fixed[a] = CLEARANCE * level(lower_way[u, l])
        self.come_down(fixed, river)
        self.pairs = []
        for _ in range(4):   # river bridges hang freely between their ends, unless that is too low
            self.h = self.settle(fixed)
            low = {a: v for a, v in atleast.items() if a not in fixed and self.h[a] < v - .05}
            if not low:
                break
            fixed.update(low)
        # a road above a tunnel gets proper room if it is well off the ground there. Tunnels under
        # roads at ground level go underground: see dig()
        high = []
        self.sunk = self.underground()
        for u, l in self.tunnels:
            if self.edges[l].way in self.sunk:
                continue
            e, f = self.edges[u], self.edges[l]
            up = max(self.h[e.a], self.h[e.b])
            if max(up, self.h[f.a], self.h[f.b]) <= FLAT:
                continue
            for a in (f.a, f.b):
                fixed[a] = 0.0
            for a in (e.a, e.b):
                fixed[a] = max(fixed.get(a, 0), CLEARANCE) if up > 1 else 0.0
            if up > 1:
                high.append((u, l))
        self.crossings = sorted(self.crossings + high)
        self.h = self.settle(fixed)
        self.reach = [v > FLAT for v in self.h]
        self.pairs = [(a, b) for a, b in self.couple() if a not in fixed or b not in fixed]
        h = self.settle(fixed)
        # ease the last few centimetres into the ground
        self.h = [0.0 if v < .12 else v if v > .5 else (v - .12) * .5 / .38 for v in h]
        self.lift()
        self.round_off()

    def come_down(self, fixed, river):
        """Bridges only need their height where they pass over something. A bridge that is long enough comes down to the ground
        at its ends, and the streets there stay level. Others hang freely from the crossing to the streets, which rise to meet them.
        Where a street passes below a bridge and also leads to its end, it would climb and dip on its way: there the bridge may be steeper."""
        at, below, held = defaultdict(set), set(), {}
        for w, (line, info, first) in enumerate(self.ways):
            if self.edges[first].bridge:
                for a in line:
                    at[a].add(w)
        for u, l in self.crossings:
            e, f = self.edges[u], self.edges[l]
            for i in self.links[e.a] + self.links[e.b]:   # over the whole width of the street
                for a in (self.edges[i].a, self.edges[i].b):
                    if self.edges[i].bridge and (a in (e.a, e.b) or self.distance(f, *self.pos[a])[0] < e.full + f.full):
                        held[a] = fixed.get(a, 0)
            for a in (f.a, f.b):
                if f.bridge:
                    held[a] = fixed.get(a, 0)
                elif not fixed.get(a, 1):
                    below.add(a)
        def along(starts, limit, bridge):
            seen, heap = dict.fromkeys(starts, 0.0), [(0.0, a) for a in starts]
            while heap:
                d, a = heapq.heappop(heap)
                for i in self.links[a]:
                    e = self.edges[i]
                    b, nd = e.b if e.a == a else e.a, d + math.dist(self.pos[e.a], self.pos[e.b])
                    if e.bridge == bridge and nd < limit and nd < seen.get(b, 1e9):
                        seen[b] = nd
                        heapq.heappush(heap, (nd, b))
            return seen
        near, seen, self.down = along(below, FLYOVER, False), set(), set()
        for w in {w for ways in at.values() for w in ways}:
            group, todo = [], [w]
            while todo:
                v = todo.pop()
                if v not in seen:
                    seen.add(v)
                    group.append(v)
                    todo += [o for a in self.ways[v][0] for o in at[a]]
            if any(v in river or self.names[v] in DECKS or self.ways[v][1][0] in SINK_LENGTH for v in group):
                continue
            points = {a for v in group for a in self.ways[v][0]}
            room = along([a for a in points if a in held], 1e9, True)
            ends = [a for a in points if a not in held and any(not self.edges[i].bridge for i in self.links[a])
                    and room.get(a, 0) * DESCENT > fixed.get(a, 0)]
            if not any(a in near for a in ends):
                ends = []
                for a in points - held.keys():
                    if any(not self.edges[i].bridge for i in self.links[a]):
                        climb = [(self.floor[k] + fixed[k] - self.floor[a]) / max(d, 1) for k, d in along([a], 1e9, True).items() if k in held and fixed.get(k)]
                        if climb and max(climb) < GENTLE:
                            ends.append(a)
            for a in points - held.keys():
                fixed.pop(a, None)
            if ends:
                fixed.update(dict.fromkeys(ends, 0.0))
                self.down |= set(group)

    def lift(self):
        """Raises the high river bridges to their level, and the roads that lead to them. The road that
        crosses the bridge stays nearly level until it meets the hill. Others climb to it."""
        y, floor, start = [f + h for f, h in zip(self.floor, self.h)], self.floor, {}
        same = {}   # road class that carries on from each bridge
        for name, (middle, end) in DECKS.items():
            ways = [w for w, n in enumerate(self.names) if n == name and self.ways[w][1][5]]
            points = [a for w in ways for a in self.ways[w][0]]
            if not points:
                continue
            p = np.array([self.pos[a] for a in points])
            far = p[np.argmax(((p - p[0]) ** 2).sum(1))]
            axis = p[np.argmax(((p - far) ** 2).sum(1))] - far
            t = (p - far) @ axis / (axis @ axis)
            for a, s in zip(points, t.tolist()):
                start[a], same[a] = middle - (middle - end) * (2 * s - 1) ** 2, ONWARD.get(name, self.ways[ways[0]][1][0])
        for u, l in self.crossings:   # with room for the roads below
            for a in (self.edges[u].a, self.edges[u].b):
                if a in start:
                    start[a] = max(start[a], CLEARANCE + max(y[self.edges[l].a], y[self.edges[l].b]))
        over = defaultdict(set)
        for u, l in self.crossings:
            for a in (self.edges[l].a, self.edges[l].b):
                over[a] |= {self.edges[u].a, self.edges[u].b}
        before = list(y)
        for _ in range(3):   # roads that are lifted may turn out to touch others
            beside = defaultdict(set)
            for a, b in self.pairs:
                beside[a].add(b); beside[b].add(a)
            y, main, heap = list(before), dict(same), []
            def reach(b, v, kind):
                if v > y[b] + .05:
                    if v > floor[b] + 80:
                        raise RuntimeError(f'roads push each other up at {self.pos[b]}, {self.names[self.edges[self.links[b][0]].way]}')
                    y[b] = v
                    if kind:
                        main[b] = kind
                    heapq.heappush(heap, (-v, b))
            for a, v in start.items():
                reach(a, v, same[a])
            for e in self.edges:   # motorways do not plunge from a hill onto a viaduct: they stay up for longer
                if e.kind in ('motorway', 'trunk') and max(self.h[e.a], self.h[e.b]) > FLAT and abs(y[e.a] - y[e.b]) > (.3 if e.link else PLUNGE) * math.dist(self.pos[e.a], self.pos[e.b]):
                    a = max(e.a, e.b, key=y.__getitem__)
                    main.setdefault(a, 'down')
                    heapq.heappush(heap, (-y[a], a))
            across = defaultdict(list)   # both directions of a motorway are as high as the higher one
            for j, j0, j1, t, k in zip(*(v.tolist() for v in self.tied())):
                if k > .75:
                    across[j0].append((j, j0, j1, t)); across[j1].append((j, j0, j1, t))
                    v = y[j0] * (1 - t) + y[j1] * t
                    if v > y[j] + .05:
                        main.setdefault(j, 'down')
                        reach(j, v, None)
            while heap:
                v, a = heapq.heappop(heap)
                if -v < y[a]:
                    continue
                for j, j0, j1, t in across[a]:
                    reach(j, y[j0] * (1 - t) + y[j1] * t - .01, None)
                for i in self.links[a]:
                    e = self.edges[i]
                    on = not e.link and (self.names[e.way] in main[a] if isinstance(main.get(a), set) else e.kind == main.get(a))
                    down = main.get(a) == 'down'
                    steep = .02 if on else .11 if down else .07 if e.link or e.kind in ('motorway', 'trunk') else .08 if e.kind == 'primary' else .12
                    reach(e.b if e.a == a else e.a, -v - steep * math.dist(self.pos[e.a], self.pos[e.b]), main.get(a) if on or down else None)
                for b in beside[a]:
                    reach(b, -v - .05, None)
                for b in over[a]:
                    reach(b, -v + CLEARANCE, None)
            self.h = [v - f if v > b + .05 else h for v, f, b, h in zip(y, floor, before, self.h)]
            self.reach = [r or v > b + .05 for r, v, b in zip(self.reach, y, before)]
            self.pairs = self.couple()
        self.lifted = [v - b for v, b in zip(y, before)]

    def underground(self):
        """Ways of the tunnels that go below the ground: those with a street above them, and long ones."""
        ways = [w for w, (_, info, _) in enumerate(self.ways) if info[7]]
        at, over = defaultdict(list), defaultdict(list)
        for w in ways:
            for a in self.ways[w][0]:
                at[a].append(w)
        for u, l in self.tunnels:
            e = self.edges[u]
            over[self.edges[l].way].append(max(self.h[e.a], self.h[e.b]))
        sunk, seen, self.groups = set(), set(), []
        for w in ways:
            group, todo = [], [w]
            while todo:
                v = todo.pop()
                if v not in seen:
                    seen.add(v)
                    group.append(v)
                    todo += [o for a in self.ways[v][0] for o in at[a]]
            above = [h for v in group for h in over[v]]
            x0, z0, x1, z1 = self.bounds
            if any(min(x - x0, x1 - x, z - z0, z1 - z) < MARGIN for v in group for x, z in (self.pos[a] for a in self.ways[v][0])):
                continue
            length = sum(math.dist(self.pos[a], self.pos[b]) for v in group for a, b in zip(self.ways[v][0], self.ways[v][0][1:]))
            if (length > PASSAGE and any(h <= 1 for h in above)) or (length > LONG_TUNNEL and not above):
                sunk |= set(group)
                self.groups.append((group, length))
        return sunk

    def dig(self):
        """Lowers tunnels below the ground, and the roads that lead to them into open cuttings."""
        self.spread()
        n, p, up = len(self.pos), np.array(self.pos), np.array(self.h)
        ground = np.array(self.floor) + up
        cap, within = ground.copy(), np.zeros(n, bool)   # highest allowed level, and points inside tunnels
        for w in self.sunk:
            line, _, first = self.ways[w]
            for i, a in enumerate(line):
                cap[a], within[a] = self.floor[a] - DEPTH, True
                if i < len(line) - 1:
                    self.edges[first + i].covered = True
        inside = np.array([e.covered for e in self.edges])
        self.through = []
        for group, _ in self.groups:
            self.go_through(group, ground, cap)
        ab = np.array([(e.a, e.b) for e in self.edges])
        length = np.maximum(.5, np.hypot(*(p[ab[:, 0]] - p[ab[:, 1]]).T))
        beside = defaultdict(list)   # roads so close together that they need the same height
        for a, b in self.beside():
            beside[a].append(b); beside[b].append(a)
        def smooth(y, chosen, cap, which, rounds):
            a, b = ab[chosen].T
            w = 1 / length[chosen]
            total = np.maximum(np.bincount(a, w, n) + np.bincount(b, w, n), 1e-9)
            for _ in range(rounds):
                mean = (np.bincount(a, w * y[b], n) + np.bincount(b, w * y[a], n)) / total
                y = np.where(which, np.minimum(cap, (y + mean) / 2), y)
            return y
        # ramps are back at ground level where they cross a street that is not on a bridge
        flat = {a for u, l in self.tunnels if self.edges[l].way not in self.sunk and self.edges[u].way not in self.sunk
                for e in (self.edges[u], self.edges[l]) for a in (e.a, e.b) if max(up[e.a], up[e.b]) < .5}
        shallow = {a: max(0, d - 9) * .18 for a, d in self.within(flat, 40.0).items() if not within[a]}
        for _ in range(4):
            y = smooth(cap, inside, cap, within, 150)   # tunnels do not follow every bump of the hill above
            depth, heap = {}, []
            for a in np.flatnonzero(within).tolist():
                depth[a] = ground[a] - y[a]
                heap.append((-depth[a], a))
            heapq.heapify(heap)
            while heap:   # everything that leads out climbs as steeply as is comfortable
                d, a = heapq.heappop(heap)
                if -d < depth[a]:
                    continue
                def reach(b, rest):
                    rest = min(rest, shallow.get(b, rest))
                    if rest > .1 and rest > depth.get(b, 0):
                        depth[b] = rest
                        heapq.heappush(heap, (-rest, b))
                for i in self.links[a]:
                    e = self.edges[i]
                    b = e.b if e.a == a else e.a
                    steep = RAMP.get(e.kind, .13) if not e.link else .1
                    hill = (ground[b] - ground[a]) / length[i]
                    # where the ground falls away, the road just carries on until it is out
                    reach(b, -d - length[i] * max(steep * .5, steep - (.6 if hill > 0 else 1) * hill))
                for b in beside[a]:
                    reach(b, -d)
            y = ground.copy()
            for a, d in depth.items():
                y[a] = ground[a] - d
            changed = False   # a tunnel below another one goes deeper still
            for u, l in self.tunnels:
                e, f = self.edges[u], self.edges[l]
                if f.way not in self.sunk or min(y[e.a] - ground[e.a], y[e.b] - ground[e.b]) > -.1:
                    continue
                here = self.pos[e.a]
                for a in self.ways[f.way][0]:   # over the whole width of the upper road, not just its middle
                    if math.dist(self.pos[a], here) > 60:
                        continue
                    for i in self.near(*self.pos[a]):
                        if self.edges[i].way == e.way and self.distance(self.edges[i], *self.pos[a])[0] < e.half + f.half + 2:
                            need = min(y[self.edges[i].a], y[self.edges[i].b]) - DEPTH
                            if need < cap[a] - .1:
                                cap[a], changed = need, True
            if not changed:
                break
        # round off the corners at the top and bottom of the ramps
        ties = [(a, b) for a in beside for b in beside[a] if a < b]   # neighbours stay level with each other
        if ties:
            ab, length = np.r_[ab, ties], np.r_[length, np.full(len(ties), 1.5)]
        moving = y < ground
        for _ in range(2):
            moving = moving | (np.bincount(ab[:, 0], moving[ab[:, 1]], n) + np.bincount(ab[:, 1], moving[ab[:, 0]], n) > 0)
        moving[list(flat)] = False
        y = smooth(y, np.ones(len(ab), bool), cap, moving, 14)
        self.h = [round(float(v), 3) if v < u - .02 else float(u) for v, u in zip(y - np.array(self.floor), up)]
        for _ in range(4):   # shallow cuttings lean with the hillside, so where two overlap they need the same depth
            for a, b in ties:
                if -.8 < min(self.h[a], self.h[b]) < 0 and max(self.h[a], self.h[b]) <= 0:
                    self.h[a] = self.h[b] = round((self.h[a] + self.h[b]) / 2, 3)
        self.flush()
        for e in self.edges:
            if self.sunken(e):
                e.full = e.half + CUT

    def flush(self, fade=45.0):
        """Slip roads get exactly the height of the road they leave, for as long as their asphalt touches."""
        self.y = y = [a + b for a, b in zip(self.floor, self.h)]
        line = lambda e: self.line_of.get(e.way, -1)
        together = {frozenset((line(self.edges[self.links[a][0]]), line(self.edges[self.links[b][0]]))) for a, b in self.pairs}
        covered = {n for e in self.edges if e.covered for n in (e.a, e.b)}
        slip = {n for w, (nodes, _, _) in enumerate(self.ways) if self.halves[w] and not self.lines[self.line_of[w]].main for n in nodes}
        rank = lambda k: (not self.lines[k].main, -self.lines[k].long)
        self.flushed = 0
        order = sorted((n for n in slip if n not in covered and all(self.halves[self.edges[i].way] for i in self.links[n])),
                       key=lambda n: min(rank(line(self.edges[i])) for i in self.links[n]))
        moved = {}
        for n, first in [(n, True) for n in order] + [(n, False) for n in order]:   # first beside motorways, then beside each other
            if n in moved:
                continue
            (x, z), own = self.pos[n], {line(self.edges[i]) for i in self.links[n]}
            e = min((self.edges[i] for i in self.links[n]), key=lambda e: rank(line(e)))
            if self.lines[line(e)].main:
                moved[n] = 0.0
                continue
            u, best = self.direction(e), None
            for i in self.near(x, z):
                f = self.edges[i]
                if not self.halves[f.way] or line(f) in own or frozenset((line(e), line(f))) not in together or f.covered:
                    continue
                if not self.lines[line(f)].main and (first or rank(line(f)) >= rank(line(e)) and not (f.a in moved and f.b in moved)):
                    continue
                v = self.direction(f)
                d, there = self.distance(f, x, z)
                if abs(u[0] * v[0] + u[1] * v[1]) > .82 and d < e.half + f.half + .4 and abs(there - y[n]) < 1.3 and (best is None or (rank(line(f)), d) < best[:2]):
                    best = rank(line(f)), d, there
            if best:
                moved[n] = best[2] - y[n]
                y[n] = best[2]
                self.flushed += abs(moved[n]) > .02
        heap = [(0.0, n, d) for n, d in moved.items()]   # further on, the difference fades away
        heapq.heapify(heap)
        done = {}
        while heap:
            s, n, d = heapq.heappop(heap)
            if n in done:
                continue
            done[n] = d * (1 - s / fade)
            for i in self.links[n]:
                e = self.edges[i]
                b = e.b if e.a == n else e.a
                t = s + math.dist(self.pos[n], self.pos[b])
                if b in slip and b not in moved and b not in covered and b not in done and t < fade and all(self.halves[self.edges[k].way] for k in self.links[b]):
                    heapq.heappush(heap, (t, b, d))
        for n, d in done.items():
            if abs(d) > .005:
                self.h[n] = round(self.h[n] + d, 3)
                if abs(self.h[n]) < .02:
                    self.h[n] = 0

    def go_through(self, group, ground, cap):
        """A tunnel through a hill runs straight from the street at one end to the street at the other.
        It begins where the hill is high enough above it. Others have to dive under the streets they cross."""
        own = {first + i for w in group for line, _, first in [self.ways[w]] for i in range(len(line) - 1)}
        points = {a for i in own for a in (self.edges[i].a, self.edges[i].b)}
        ends = [a for a in points if sum(i in own for i in self.links[a]) == 1]
        if len(ends) != 2 or any(sum(i in own for i in self.links[a]) > 2 for a in points):
            return
        path, edges, along = [ends[0]], [], [0.0]
        while path[-1] != ends[1]:
            i = next(i for i in self.links[path[-1]] if i in own and i not in edges[-1:])
            e = self.edges[i]
            edges.append(i); path.append(e.b if e.a == path[-1] else e.a)
            along.append(along[-1] + math.dist(self.pos[path[-2]], self.pos[path[-1]]))
        path, along = np.array(path), np.array(along)
        line = ground[path[0]] + (ground[path[-1]] - ground[path[0]]) * along / along[-1]
        deep = np.flatnonzero(ground[path] - line >= DEPTH)
        if not len(deep) or along[deep[-1]] - along[deep[0]] < along[-1] / 2:
            return
        first, last = int(deep[0]), int(deep[-1])
        while first > 0 and self.blocks(path[first], path[first + 1], own):
            first -= 1
        while last < len(path) - 1 and self.blocks(path[last], path[last - 1], own):
            last += 1
        cap[path] = np.minimum(line, ground[path])
        middle = path[first:last + 1]
        cap[middle] = np.minimum(cap[middle], ground[middle] - DEPTH)
        for k, i in enumerate(edges):
            self.edges[i].covered = first <= k < last
        self.through.append(self.names[group[0]])

    def blocks(self, a, b, own):
        """Whether the wall above a tunnel mouth at a, with the tunnel going on to b, would stand on a street."""
        (x, z), (u, v) = self.pos[a], self.pos[b]
        l = math.hypot(u - x, v - z)
        wide = next(self.edges[i].full for i in self.links[a] if i in own) + .5
        for t in np.linspace(-wide, wide, 7):
            px, pz = x - (v - z) / l * t, z + (u - x) / l * t
            for i in self.near(px, pz):
                e = self.edges[i]
                if i not in own and a not in (e.a, e.b) and max(self.h[e.a], self.h[e.b]) < .5 and self.distance(e, px, pz)[0] < e.half + .4:
                    return True
        return False

    def within(self, starts, limit):
        """Points within some distance along the roads, with that distance."""
        seen, heap = dict.fromkeys(starts, 0.0), [(0.0, a) for a in starts]
        while heap:
            d, a = heapq.heappop(heap)
            for i in self.links[a]:
                e = self.edges[i]
                b = e.b if e.a == a else e.a
                nd = d + math.dist(self.pos[a], self.pos[b])
                if nd < limit and nd < seen.get(b, 1e9):
                    seen[b] = nd
                    heapq.heappush(heap, (nd, b))
        return seen

    def forks(self):
        """Junctions inside tunnels."""
        return {a for w in self.sunk for a in self.ways[w][0] if sum(self.edges[i].way in self.sunk for i in self.links[a]) > 1 and len(self.links[a]) > 2}

    def spread(self):
        """Moves ramps a little to the side where they run too close to the tunnel they leave."""
        self.moved = 0
        for n, away in sorted(self.within(self.forks(), 130).items()):
            own = {self.edges[i].way for i in self.links[n]}
            e, (x, z) = self.edges[self.links[n][0]], self.pos[n]
            if away == 0 or len(self.links[n]) != 2:
                continue
            best = 0
            for i in self.near(x, z):
                f = self.edges[i]
                if f.way in own or f.way not in self.sunk or f.layer >= e.layer:
                    continue
                d = self.distance(f, x, z)[0]
                push = min(1, away / 25) * (e.half + f.half + 2 * CUT + .1 - d)
                if push > best and d > .5:
                    (x0, z0), (dx, dz) = self.pos[f.a], self.direction(f)
                    s = 1 if (x - x0) * -dz + (z - z0) * dx > 0 else -1
                    best, to = push, (x - dz * s * push, z + dx * s * push)
            if best:
                self.pos[n] = to
                self.floor[n] = self.terrain.at(*to)
                self.moved += 1
        self.index()

    def beside(self):
        """Neighbouring points of roads on the same layer whose asphalt overlaps, and of ramps
        that branch off inside a tunnel."""
        ends = {a for w in self.sunk for a in (self.ways[w][0][0], self.ways[w][0][-1])}
        branches = {a for a in self.within(self.forks(), 130) if not any(self.edges[i].covered for i in self.links[a])}
        for n in self.within(ends, 220):
            x, z = self.pos[n]
            own = {self.edges[i].way for i in self.links[n]}
            e = self.edges[self.links[n][0]]
            for i in self.near(x, z):
                f = self.edges[i]
                branch = n in branches and f.covered
                if f.way in own or not (branch or (f.layer == e.layer and not e.tunnel and not f.tunnel)):
                    continue
                if self.distance(f, x, z)[0] < e.half + f.half + (2 * CUT if branch else -1) and self.joined(n, f, 220.0 if branch else 80.0):
                    yield n, min((f.a, f.b), key=lambda k: math.dist(self.pos[k], (x, z)))

    def sunken(self, e):
        return min(self.h[e.a], self.h[e.b]) < 0

    def round_off(self, rounds=14):
        """Rounds the corners where ramps meet bridges, so cars do not jump there."""
        n, p, g, h = len(self.pos), np.array(self.pos), np.array(self.floor), np.array(self.h)
        ab = np.array([(e.a, e.b) for e in self.edges] + self.pairs)
        w = np.r_[1 / np.maximum(.5, np.hypot(*(p[ab[:len(self.edges), 0]] - p[ab[:len(self.edges), 1]]).T)), np.full(len(self.pairs), .05)]
        a, b = ab.T
        total, up, y = np.bincount(a, w, n) + np.bincount(b, w, n), h > 0, g + h
        top, low = (np.array([(self.edges[c[k]].a, self.edges[c[k]].b) for c in self.crossings]) for k in (0, 1))
        gap = lambda: y[top].mean(1) - y[low].mean(1)
        room = np.minimum(gap(), HEADROOM)
        j, j0, j1, t, half = self.tied()
        half = np.minimum(.5, half)
        for _ in range(3):   # the foot of a ramp may rise a little too
            up = up | (np.bincount(a, up[b], n) + np.bincount(b, up[a], n) > 0)
        for _ in range(rounds):
            mean = (np.bincount(a, w * y[b], n) + np.bincount(b, w * y[a], n)) / np.maximum(total, 1e-9)
            y = np.where(up, np.maximum(g, (y + mean) / 2), y)
            y[j] = np.maximum(g[j], y[j] + (y[j0] * (1 - t) + y[j1] * t - y[j]) * half)
            missing = np.maximum(0, room - gap())[:, None] * .6   # keep enough height where roads cross
            np.maximum.at(y, top, y[top] + missing)
            np.minimum.at(y, low, np.maximum(g[low], y[low] - missing))
        self.h = np.where(y - g > .02, y - g, 0).tolist()

    def river_bridges(self):
        """Ways that belong to a bridge over the river."""
        ways = [w for w, (_, info, _) in enumerate(self.ways) if info[5]]
        at = defaultdict(list)
        for w in ways:
            for a in self.ways[w][0]:
                at[a].append(w)
        found, todo = set(), [w for w in ways if any(self.terrain.over_river(*self.pos[a]) for a in self.ways[w][0])]
        while todo:
            w = todo.pop()
            if w not in found:
                found.add(w)
                todo += [v for a in self.ways[w][0] for v in at[a]]
        return found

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
        # bridges run straight whatever the ground does; other roads keep their height above it
        level = np.array([e.bridge for e in self.edges], float)
        sink *= 1 - level
        mass = np.bincount(ab[:, 0], sink, n) + np.bincount(ab[:, 1], sink, n)
        if self.pairs:
            pq = np.array(self.pairs)
            ab, pull = np.concatenate([ab, pq]), np.concatenate([pull, np.full(len(pq), 1.5)])
            level = np.concatenate([level, [float(max(self.h[p], self.h[q]) > 3) for p, q in self.pairs]])
        a, b = ab.T
        g = np.array(self.floor)
        lean = (g[a] - g[b]) * pull * level
        push = np.bincount(b, lean, n) - np.bincount(a, lean, n)
        free = np.ones(n, bool)
        h = np.zeros(n)
        for k, v in fixed.items():
            free[k] = False; h[k] = v
        # both directions of a motorway are equally high
        j, j0, j1, t1, tie = self.tied()
        o = (g[j] - g[j0] * (1 - t1) - g[j1] * t1) * tie
        push -= np.bincount(j, o, n) - np.bincount(j0, o * (1 - t1), n) - np.bincount(j1, o * t1, n)
        every, back = np.r_[a, b, j, j0, j1], 1 - t1
        def force(v):
            d = (v[a] - v[b]) * pull
            o = (v[j] - v[j0] * back - v[j1] * t1) * tie
            return np.bincount(every, np.concatenate([d, -d, o, -o * back, -o * t1]), n) + mass * v
        # conjugate gradients on the free points
        diag = np.bincount(a, pull, n) + np.bincount(b, pull, n) + mass + np.bincount(j, tie, n) + np.bincount(j0, tie * (1 - t1) ** 2, n) + np.bincount(j1, tie * t1 ** 2, n)
        r = (push - force(h)) * free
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

    def tied(self):
        """The part of self.opposite where a road is raised, with how firmly the two directions hold each other."""
        j, j0, j1, t, room = self.opposite
        h = np.array(self.h)
        use = np.maximum(h[j], np.maximum(h[j0], h[j1])) > FLAT if len(j) else np.zeros(0, bool)
        return j[use], j0[use], j1[use], t[use], 1.5 * ((6 - room[use]) / 3).clip(0, 1)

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
        return max(self.h[e.a], self.h[e.b]) > 0 and not self.sunken(e)

    def open_undersides(self):
        """Raised roads are solid banks unless they are bridges or another road runs beneath them."""
        self.blocked = 0
        for u, _ in self.crossings:
            self.edges[u].open = True
        for e in self.edges:
            if min(self.h[e.a], self.h[e.b]) > VIADUCT and self.ids[e.way] != terraces.RAMP:
                e.open = True
        for e in self.edges:
            for n in (e.a, e.b):
                x, z = self.pos[n]
                for fi in self.near(x, z):
                    f = self.edges[fi]
                    if f.open or not self.raised(f):
                        continue
                    d, hf = self.distance(f, x, z)
                    if d < f.full + e.full and hf - self.y[n] > 1.5:
                        f.open = True
                        self.blocked += 1

    def report(self):
        down = [e for e in self.edges if self.sunken(e)]
        km = lambda es: sum(math.dist(self.pos[e.a], self.pos[e.b]) for e in es) / 1000
        print(f'tunnels {len(self.groups)}, points moved {self.moved}, covered {km([e for e in down if e.covered]):.1f} km, open cuttings {km([e for e in down if not e.covered]):.1f} km, deepest {-min(self.h):.1f} m')
        up = [e for e in self.edges if self.raised(e)]
        length = lambda es: sum(math.dist(self.pos[e.a], self.pos[e.b]) for e in es) / 1000
        grades = sorted((abs(self.y[e.a] - self.y[e.b]) / max(1, math.dist(self.pos[e.a], self.pos[e.b])), i) for i, e in enumerate(self.edges))
        gaps = sorted(((self.y[self.edges[u].a] + self.y[self.edges[u].b] - self.y[self.edges[l].a] - self.y[self.edges[l].b]) / 2, u, l) for u, l in self.crossings)
        print(f'points {len(self.pos)}, edges {len(self.edges)}, {length(self.edges):.0f} km, raised {length(up):.1f} km, highest {max(self.h):.1f} m')
        print(f'crossings {len(self.crossings)} ({sum((c in set(self.tunnels)) for c in self.crossings)} over tunnels), rounds {self.rounds}, tied pairs {len(self.pairs)}, banks opened {self.blocked}, points kept apart {len(self.beside_wall)}, too tight for that {self.tight}')
        print('steepest %', [round(100 * g) for g, _ in grades[-8:]], 'over 12%:', sum(g > .12 for g, _ in grades))
        for g, i in grades[-6:]:
            print('   steep', self.names[self.edges[i].way], [round(v) for v in self.pos[self.edges[i].a]])
        for name in DECKS:
            deck = [self.y[a] for w, n in enumerate(self.names) if n == name and self.ways[w][1][5] for a in self.ways[w][0]]
            if deck:
                print(f'{name}: {min(deck):.1f} to {max(deck):.1f} m above the river')
        print('ledges mended', len(self.ledges), 'dead ends no longer raised', self.ends[0], 'and that end before a raised road', self.ends[1])
        for (x, z), before, after, what in self.ledges:
            print(f'   {x:.0f},{z:.0f} from {before:.0%} to {after:.0%}: {what}')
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
