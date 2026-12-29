"""Where the player has to stop, a little before the city ends: data/map-limit.json.

Along that line there are blocks across every road, and a fence or a wall everywhere else that a car could get to.
Motorways turn back into the city just before it. The roads carry on behind the line, but nothing connects them."""
import copy, json, math, os
import numpy as np

DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'map-limit.json')
STEP = .5            # between the points where the line looks at what is there
BLOCK = 1.5          # length of a block
HIGH, FOOT, TOP = .9, .3, .11   # its height, and half its thickness at the bottom and at the top
RED, WHITE, POST = '#c9372a', '#f4efe3', '#7d8186'
FENCE_HIGH = 2.2
MEDIAN = 8.0         # blocks also close the gap between two roads that are closer together than this
SCRAP = 2.5          # and one beside a road that is too short for a fence
OVER = 3.4           # there is room for a fence under a bridge higher than this
AMONG_HOUSES = 12    # metres: a wall if a building is this close, else a fence
TURN_NEAR = 30.0     # arrows instead of signs at the end of a road with a turn this close
BOLLARDS = (-4.75, -3.2, 0, 3.2, 4.75)   # across a street with two tracks: trams pass on both sides of the one in the middle, people outside
BELT = (3.5, 13.0)   # trees stand this far behind the line, so that it does not look like the end of the world


class Limit:
    def __init__(self):
        with open(DATA, encoding='utf8') as f:
            data = json.load(f)
        self.line, self.turns, self.links = np.array(data['line'], float), [t['points'] for t in data['turns']], data['links']
        self.closed = [np.array(c['points'], float) for c in data['closed']]
        self.nodes = set()   # new ends of roads
        p, d = [], []        # points along the line, and which way it goes there
        for a, b in zip(self.line, np.roll(self.line, -1, 0)):
            l = math.dist(a, b)
            n = max(1, round(l / STEP))
            p.append(a + (b - a) * (np.arange(n) / n)[:, None]); d.append(np.repeat([(b - a) / l], n, 0))
        self.points, self.along = np.concatenate(p), np.concatenate(d)

    def inside(self, x, z):
        x, z = np.asarray(x, float), np.asarray(z, float)
        odd = np.zeros(x.shape, bool)
        for (ax, az), (bx, bz) in zip(self.line, np.roll(self.line, -1, 0)):
            if az != bz:
                odd ^= ((az > z) != (bz > z)) & (x < ax + (z - az) * (bx - ax) / (bz - az))
        return odd

    def add_turns(self, ways, place):
        """Puts the turns between the two directions of a motorway, and other new links, into the street data."""
        old = list(ways)
        for k, points in enumerate(self.turns + [l['points'] for l in self.links]):
            keys, tags = [f'turn{k}_{i}' for i in range(len(points))], None
            for key, p in ((keys[0], points[0]), (keys[-1], points[-1])):
                least = 3.0, None, 0
                for w in old:
                    for i, (a, b) in enumerate(zip(w['nodes'], w['nodes'][1:])):
                        (ax, az), (bx, bz) = place[str(a)], place[str(b)]
                        if min(ax, bx) - 3 < p[0] < max(ax, bx) + 3 and min(az, bz) - 3 < p[1] < max(az, bz) + 3:
                            l2 = (bx - ax) ** 2 + (bz - az) ** 2 or 1
                            t = max(0, min(1, ((p[0] - ax) * (bx - ax) + (p[1] - az) * (bz - az)) / l2))
                            q = ax + (bx - ax) * t, az + (bz - az) * t
                            if math.dist(p, q) < least[0]:
                                least = math.dist(p, q), w, i + 1, q
                if not least[1]:
                    raise SystemExit(f'data/map-limit.json: turn or link {k} does not begin and end on a road')
                least[1]['nodes'].insert(least[2], key)
                place[key], tags = least[3], least[1]['tags']
            for key, p in zip(keys[1:-1], points[1:-1]):
                place[key] = tuple(p)
            kind = tags['highway'].removesuffix('_link') + '_link' if k < len(self.turns) else self.links[k - len(self.turns)]['kind']
            ways.append({'id': f'turn{k}', 'nodes': keys, 'tags': {'highway': kind, **({'oneway': 'yes'} if kind.endswith('_link') else {}), **{t: tags[t] for t in ('name', 'ref') if t in tags}}})

    def cut(self, nodes, edges):
        """Takes the roads apart where they cross the line, or one of the closed places. nodes: (x, z, height), edges: (a, b, Edge)."""
        at = np.array([n[:2] for n in nodes])
        a, b = (at[[e[k] for e in edges]] for k in (0, 1))
        cuts = {}
        for p, q in [*zip(self.line, np.roll(self.line, -1, 0)), *self.closed]:
            near = np.flatnonzero((np.minimum(a, b) <= np.maximum(p, q)).all(1) & (np.maximum(a, b) >= np.minimum(p, q)).all(1))
            r, u, o = b[near] - a[near], q - p, a[near] - p
            det = u[0] * r[:, 1] - u[1] * r[:, 0]
            with np.errstate(divide='ignore', invalid='ignore'):
                along, t = (o[:, 0] * r[:, 1] - o[:, 1] * r[:, 0]) / det, (o[:, 0] * u[1] - o[:, 1] * u[0]) / det
            for i in np.flatnonzero((along >= 0) & (along < 1) & (t >= 0) & (t <= 1)):
                cuts.setdefault(int(near[i]), []).append(float(np.clip(t[i], .02, .98)))
        nodes, out = list(nodes), []
        for i, (m, n, e) in enumerate(edges):
            since, last = m, 0.0
            for t in sorted(cuts.get(i, ())):
                (x0, z0, h0), (x1, z1, h1) = nodes[m], nodes[n]
                new = len(nodes)
                nodes += [(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, h0 + (h1 - h0) * t)] * 2
                self.nodes |= {new, new + 1}
                out.append((since, new, part(e, last, t)))
                since, last = new + 1, t
            out.append((since, n, part(e, last, 1.0) if last else e))
        return nodes, out

    # ------------------------------------------------------------- what stands there
    def build(self, green, net, terrain, built, wet, tracks):
        """Triangles and solid walls, as green.fences makes them. tracks: where trams run (a Mask)."""
        from greenery import thin   # not above: greenery needs Blender, and the road network does not
        p, d = self.points, self.along
        g = terrain.many(p[:, 0], p[:, 1])
        # no fence in buildings and water, but it ends a little inside them, so that there is no gap
        shut = inner(built.at(p[:, 0], p[:, 1]), 3) | inner(wet.at(p[:, 0], p[:, 1]), 6)
        wide = built.v.copy()
        for axis in (0, 1):   # near a building
            for k in (4, 8):
                wide |= np.roll(wide, k, axis) | np.roll(wide, -k, axis)
        i, j = built.index(p[:, 0], p[:, 1])
        homely = np.convolve(wide[i, j], np.ones(41), 'same') > 20
        self.out, self.solid, self.count = [], [], {'blocks': 0, 'road ends': 0, 'low bridges': 0}
        state, decks = np.where(shut, 'none', 'fence').astype('<U6'), []   # decks: (point, height) of roads above and below the ground
        for i, (x, z) in enumerate(p.tolist()):
            heights = []
            for k in net.near(x, z):
                e = net.edges[k]
                dist, y = net.distance(e, x, z)
                if dist > e.full + .3:
                    continue
                h = y - g[i]
                if e.covered:
                    heights.append(y)
                elif abs(h) < 1.2:
                    state[i] = 'road'
                else:
                    heights.append(y)
                    if h < 0 or not e.open:
                        state[i] = 'none' if state[i] != 'road' else 'road'
                    elif h < OVER and state[i] == 'fence':
                        state[i] = 'under'
            for y in sorted(heights):
                if not decks or decks[-1][0] != i or y - decks[-1][1] > 1.5:
                    decks.append((i, y))
        rails = tracks.at(p[:, 0], p[:, 1]) & (state == 'fence')
        state[rails] = 'tram'
        for i, j in runs(rails):
            self.bar(p[i:j], g[i:j])
        for i, j in list(runs(state == 'fence')):   # no scraps of fence beside or between roads
            sides = [state[k] == 'road' for k in (i - 1, j % len(state))]
            if (j - i) * STEP < (MEDIAN if all(sides) else SCRAP if any(sides) else 0):
                state[i:j] = 'road'
        for i, j in runs(state == 'under'):
            self.count['low bridges'] += 1
            for k in range(i - 1, j):
                q = (k + 1) % len(p)
                self.solid.append((*p[k], *p[q], min(g[k], g[q]) - .5, max(g[k], g[q]) + 1.5))
        for i, j in runs(state == 'road'):
            y = net.surfaces(p[i:j], g[i:j].copy())
            self.close(p[i:j], d[i:j], np.where(np.abs(y - g[i:j]) < 1.3, y, g[i:j]), terrain)
        open_runs = []   # roads at other heights: follow each one across the line
        for i, y in decks:
            for r in open_runs:
                if r[-1][0] == i - 1 and abs(r[-1][1] - y) < 1:
                    r.append((i, y))
                    break
            else:
                open_runs.append([(i, y)])
        for r in open_runs:
            if len(r) > 3:
                k = [i for i, _ in r]
                self.close(p[k], d[k], net.surfaces(p[k], np.array([y for _, y in r])), terrain)
        for i, j in runs(state == 'fence'):   # no short pieces of one kind within the other
            for flag in (True, False):
                for a, b in list(runs(homely[i:j] == flag)):
                    if b - a < min(12, j - i):
                        homely[i + a:i + b] = not flag
        for kind, thick, colour in (('wall', .25, '#d8cdb8'), ('fence', .06, '#4d5f57')):
            for i, j in runs((state == 'fence') & (homely if kind == 'wall' else ~homely)):
                j = min(j + 1, len(p))   # up to where the next piece begins
                green.build(self.out, self.solid, terrain, thin([(tuple(q), False) for q in p[i:j].tolist()]), kind, FENCE_HIGH, thick, colour, 0, 4)
        self.state = state
        for p, q in self.closed:
            self.gate(p, q, net)
        return self.out, self.solid

    def quad(self, a, b, c, d, colour):
        self.out.extend([((a, b, c), colour, 255), ((a, c, d), colour, 255)])

    def close(self, p, d, y, terrain):
        """Red and white blocks across a road, and signs or arrows behind them. They reach down to
        the ground where a slope begins right behind the road, but not from a bridge."""
        if len(p) < 3:
            return
        p, y = np.vstack([p[0] - d[0] * .3, p, p[-1] + d[-1] * .3]), np.r_[y[0], y, y[-1]]
        s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
        def at(t):
            return np.array([np.interp(t, s, p[:, 0]), np.interp(t, s, y), np.interp(t, s, p[:, 1])])
        n = max(1, round(s[-1] / BLOCK))
        ends = np.linspace(0, s[-1], n + 1)
        self.count['road ends'] += 1; self.count['blocks'] += n
        for k in range(n):
            a, b = at(ends[k] + .03), at(ends[k + 1] - .03)
            u = (b - a)[[0, 2]] / math.hypot(*(b - a)[[0, 2]])
            into = np.array([-u[1], 0, u[0]])   # towards the city
            ring = [[c + into * w + np.array([0, h, 0]) for w, h in ((FOOT, -.15), (FOOT, .12), (TOP, HIGH), (-TOP, HIGH), (-FOOT, .12), (-FOOT, -.15))] for c in (a, b)]
            x, z = (np.array([c[m] + into[m] * w for c in (a, b, (a + b) / 2) for w in (-FOOT, FOOT)]) for m in (0, 2))
            low = max(0, min(a[1], b[1]) - .1 - float(terrain.many(x, z).min()))
            low = low if low < 3.5 else 0
            for r in ring:
                for i in (0, 5):
                    r[i][1] -= low
            colour = (RED, WHITE)[k % 2]
            for i in range(5):
                self.quad(*(tuple(v) for v in (ring[0][i], ring[1][i], ring[1][i + 1], ring[0][i + 1])), colour)
            for r in ring:
                self.quad(*(tuple(v) for v in (r[1], r[2], r[3], r[4])), colour)
            a, b = a - np.r_[u[0], 0, u[1]] * .03 + into * FOOT, b + np.r_[u[0], 0, u[1]] * .03 + into * FOOT
            self.solid.append((a[0], a[2], b[0], b[2], min(a[1], b[1]) - .5 - low, max(a[1], b[1]) + 3))
        middle, turn = at(s[-1] / 2), self.turns and min(min(math.dist(at(s[-1] / 2)[[0, 2]], q) for q in t) for t in self.turns) < TURN_NEAR
        m = max(1, round(s[-1] / (3.4 if turn else 9)))
        for k in range(m):
            t = s[-1] * (k + .5) / m
            c, u = at(t), at(min(s[-1], t + .3)) - at(max(0, t - .3))
            u = np.array([u[0], 0, u[2]]) / math.hypot(u[0], u[2])
            into = np.array([-u[2], 0, u[0]])
            (self.arrows if turn else self.sign)(c - into * .5, u, into)

    def box(self, c, u, into, wide, low, high):
        ring = [c + u * a * wide + into * b * wide for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        for a, b in zip(ring, ring[1:] + ring[:1]):
            self.quad((a[0], a[1] + low, a[2]), (b[0], b[1] + low, b[2]), (b[0], b[1] + high, b[2]), (a[0], a[1] + high, a[2]), POST)

    def bar(self, p, g, high=3):
        """Where trams go on, cars do not: a low red and white bar between the rails, and nothing gets past it. high: how far
        up it stops a car. At the edge of the map nothing may fly over it either."""
        self.count['tracks'] = self.count.get('tracks', 0) + 1
        s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
        ends = np.linspace(0, s[-1], max(2, round(s[-1] / .8)) + 1)
        at = lambda t, h: np.array([np.interp(t, s, p[:, 0]), np.interp(t, s, g) + h, np.interp(t, s, p[:, 1])])
        for k, (a, b) in enumerate(zip(ends, ends[1:])):
            u = at(b, 0) - at(a, 0)
            into = np.array([-u[2], 0, u[0]]) / math.hypot(u[0], u[2]) * .12
            ring = [at(a, .13) - into, at(b, .13) - into, at(b, .13) + into, at(a, .13) + into]
            self.quad(*(tuple(v) for v in ring), (RED, WHITE)[k % 2])
            for f in (-into, into):
                self.quad(*(tuple(v) for v in (at(a, -.1) + f, at(b, -.1) + f, at(b, .13) + f, at(a, .13) + f)), (RED, WHITE)[k % 2])
        for q, r, a, b in zip(p, p[1:], g, g[1:]):
            self.solid.append((*q, *r, min(a, b) - .5, max(a, b) + high))

    def gate(self, p, q, net):
        """The end of a street that goes on for trams and people: bollards, with bars between them where the rails are."""
        self.count['closed streets'] = self.count.get('closed streets', 0) + 1
        middle, u = (p + q) / 2, (q - p) / math.dist(p, q)
        into = np.array([-u[1], 0, u[0]])
        g = float(net.surfaces(middle[None], np.array([self.deck(middle, net)]))[0])
        at = lambda o, h=0.0: np.array([middle[0] + u[0] * o, g + h, middle[1] + u[1] * o])
        across = np.array([u[0], 0, u[1]])
        for o in BOLLARDS:
            self.box(at(o), across, into, .09, -.4, .82)
            self.box(at(o), across, into, .13, .82, .95)
            self.solid.append((*at(o - .09)[[0, 2]], *at(o + .09)[[0, 2]], g - .4, g + .95))
        for a, b in zip(BOLLARDS, BOLLARDS[1:]):
            if b - a > 2:   # a tram passes here
                line = np.array([at(o)[[0, 2]] for o in np.linspace(a + .15, b - .15, 9)])
                self.bar(line, np.full(9, g), .85)
        for o in (BOLLARDS[0], BOLLARDS[-1]):
            self.sign(at(o) + into * .2, across, into)

    @staticmethod
    def deck(p, net):
        """Height of the highest street at a point."""
        return max(net.distance(net.edges[k], *p)[1] for k in net.near(*p) if net.distance(net.edges[k], *p)[0] < net.edges[k].half)

    def sign(self, c, u, into):
        """No entry for any vehicle: a white disc with a red rim."""
        self.box(c, u, into, .04, -.2, 2.2)
        for r, front, colour in ((.46, .06, RED), (.33, .08, WHITE)):
            ring = [tuple(c + into * front + u * r * math.cos(v) + np.array([0, 1.95 + r * math.sin(v), 0])) for v in np.arange(12) * math.pi / 6]
            self.out.extend([((ring[0], ring[k], ring[k + 1]), colour, 255) for k in range(1, 11)])

    def arrows(self, c, u, into):
        """A board with arrows to the left, where the road turns back."""
        for side in (-1, 1):
            self.box(c + u * side * 1.1, u, into, .04, -.2, 1.95)
        def face(points, front, colour):
            self.quad(*(tuple(c + into * front + u * x + np.array([0, y, 0])) for x, y in points), colour)
        face(((-1.4, 1.15), (1.4, 1.15), (1.4, 1.95), (-1.4, 1.95)), .06, WHITE)
        for x in (-1.1, -.2, .7):
            for y in (1.2, 1.9):
                face(((x, 1.55), (x + .3, 1.55), (x + .65, y), (x + .35, y)), .08, RED)

    def trees(self, terrain, blocked, wet, area):
        """Trees behind the line, in the format of green.trees."""
        from greenery import BUSH, CYPRESS, PINE, ROUND
        rng = np.random.default_rng(11)
        p, d = self.points[::7], self.along[::7]
        out = np.stack([d[:, 1], -d[:, 0]], 1)
        p = np.concatenate([p + out * rng.uniform(*BELT, (len(p), 1)) + d * rng.uniform(-1.5, 1.5, (len(p), 1)) for _ in range(2)])
        x, z = p.T
        free = ~self.inside(x, z) & (x > area[0]) & (x < area[2]) & (z > area[1]) & (z < area[3])
        for dx, dz in ((0, 0), (1.5, 0), (-1.5, 0), (0, 1.5), (0, -1.5)):
            free &= ~blocked.at(x + dx, z + dz) & ~wet.at(x + dx, z + dz)
        x, z = x[free], z[free]
        sort, size = rng.choice([ROUND, PINE, CYPRESS, BUSH], len(x), p=[.55, .2, .1, .15]), rng.uniform(.35, 1, len(x))
        return np.stack([x, terrain.many(x, z) - .1, z, sort + 4 * (size * 15.99).astype(int).clip(0, 15) + 64 * rng.integers(0, 16, len(x))], 1)


def runs(flags):
    """Where flags are true: pairs of first and one past last."""
    edge = np.flatnonzero(np.diff(np.r_[False, flags, False].astype(int)))
    return zip(edge[::2].tolist(), edge[1::2].tolist())


def inner(flags, steps):
    """Without the first and last few of every run."""
    return np.convolve(~flags, np.ones(2 * steps + 1), 'same') < .5


def part(e, t0, t1):
    """An Edge from t0 to t1 along another one."""
    e = copy.copy(e)
    if e.limit:
        (a, b), (c, d) = e.limit
        e.limit = tuple((a + (c - a) * t, b + (d - b) * t) for t in (t0, t1))
    return e
