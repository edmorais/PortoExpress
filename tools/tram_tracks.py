"""The metro and the old trams where they run above the ground: tracks, platforms, masts and wires.

The tracks come from OpenStreetMap (data/porto-rails.json, see fetch-rails.mjs) and move along with the streets beside
them. They lie on the ground, so streets simply cross them. Only a few places need more: the metro crosses one motorway
on a bridge of its own and dips under another, and at the ends of the long tunnels it goes down in a cutting.

tracks.json tells the game where trams run (src/traffic/trams.ts). A run goes from one end of a line to the other. Trams
have a cab at both ends: at the end of a run they go back on the next one. Nothing here needs Blender.
"""
import heapq, json, math, os
from collections import defaultdict
import numpy as np
from model_kit import FINE, UNLIT

HERE = os.path.dirname(os.path.abspath(__file__))
RAILS, STREETS = (os.path.join(HERE, '..', 'data', f'porto-{n}.json') for n in ('rails', 'roads'))
GAUGE, RAIL = 1.435, .065          # RAIL: half the width of a rail as it is drawn
HALF = {'metro': 1.325, 'old': 1.1}   # half the width of a tram
ROOM = {'metro': 1.95, 'old': 1.6}    # nothing else stands closer to the middle of a track than this
STEP = 3.0                         # between the points of a run
APART = 3.2                        # between two tracks side by side, which are often drawn too close together
REACH = 16.0                       # streets this near take a track along when they are moved
DEEP, HIGH, GRADE, ROUND = 5.4, 5.7, .065, 16.0   # tunnels and bridge, how steep the ways to them are, and how gently those begin
DECK, CLEAR, INSIDE_FAR = .8, 4.6, 14.0           # CLEAR: height of a tunnel. INSIDE_FAR: how far one can look into it
WIRE, LOWEST = 5.3, 3.5            # height of the wire, also under low bridges
MAST_EVERY, POLE_EVERY = 34.0, 30.0
PLATFORM, GAP = .32, .12           # height, and room between platform and tram
OUTSIDE, INSIDE, MARKING, MARKING_INSIDE = 255, 128, 250, 120
CONCRETE, SHADE, STEEL, SHINE, DARK = '#b5aea2', '#8a847a', '#55534f', '#8d9094', '#1d1c1e'
BALLAST, GRASS, STONE, COBBLES = '#948a7c', '#87a052', '#bcb1a0', '#a59d91'
PLATE, EDGE, MAST, WIRE_COLOUR, GLASS, BOARD = '#c9c2b4', '#ece6d8', '#5b6468', '#2c2f33', '#9db4b8', '#d9a83c'

# Tunnels that are left out: only a street passes over them, and in the game the tram crosses it. The others:
MOUTHS = {'casa west': (499, 115), 'casa east': (674, 231), 'lapa': (1843, 718), 'antas': (4637, -41), 'levada': (5217, -1228), 'ipo': (2722, -1553)}
DIP = (-2315, -2423), (-2277, -2459)   # under the motorway to the north
SPAN = (-222, -766)                    # over the ring road
# Where old trams use a street that is above or below the ground beside it, their track must not run on its edge
UPPER_DECK, ON_DECK, POSTS = 'Ponte Luiz I (tabuleiro superior)', 1.65, 4.8   # how far tracks and masts are from the middle of it
GUIDES = {'line 1': [(738, 1983), (755, 1985), (768, 1985.6), (780, 1986.3), (795, 1987), (810, 1986.8), (830, 1985.3), (850, 1984), (870, 1983.3), (890, 1983), (905, 1982.5), (918, 1983.3), (930, 1985.2), (940, 1987.5)],
          'line 22': [(2009, 1614.5), (2000.6, 1612.3), (1993.6, 1609.3), (1984.6, 1606.3), (1974.6, 1603.3), (1963.6, 1599.3), (1953.6, 1596.3), (1944, 1594.6)]}
# What lies between the rails, by where a track is: x0, z0, x1, z1. Elsewhere old trams have cobbles, the metro grass
BEDS = [(BALLAST, (-1800, -3300, 2100, 900)), (STONE, (-4900, -2900, -4350, -1900)), (STONE, (2100, 2100, 2700, 4100))]


def lengths(p):
    return np.r_[0, np.cumsum(np.hypot(*np.diff(np.asarray(p, float), axis=0).T))]


def nearest(line, q):
    """Closest point of a line: how far along it, and the distance to it."""
    a, b = line[:-1], line[1:]
    d = b - a
    l2 = np.maximum((d ** 2).sum(1), 1e-12)
    t = (((q - a) * d).sum(1) / l2).clip(0, 1)
    off = np.hypot(*(q - a - d * t[:, None]).T)
    i = int(off.argmin())
    return lengths(line)[i] + t[i] * math.sqrt(l2[i]), float(off[i])


def clip(line, s0, s1):
    s = lengths(line)
    s0, s1 = max(0, s0), min(s[-1], s1)
    at = lambda v: np.array([[np.interp(v, s, line[:, 0]), np.interp(v, s, line[:, 1])]])
    return np.concatenate([at(s0), line[(s > s0 + .05) & (s < s1 - .05)], at(s1)])


def evenly(line, step):
    """Points at most step apart. Those of the line stay."""
    out = [line[:1]]
    for a, b in zip(line, line[1:]):
        n = max(1, math.ceil(math.dist(a, b) / step))
        out.append(a + (b - a) * (np.arange(1, n + 1) / n)[:, None])
    p = np.concatenate(out)
    return p[np.r_[True, np.hypot(*np.diff(p, axis=0).T) > .02]]


def sides(p):
    """To the right of a line at each of its points, a little longer in bends."""
    d = np.diff(p, axis=0)
    d /= np.hypot(*d.T)[:, None]
    a, b = np.r_[d[:1], d], np.r_[d, d[-1:]]
    n = np.stack([-(a + b)[:, 1], (a + b)[:, 0]], 1)
    return n / np.maximum(.6, 1 + (a * b).sum(1))[:, None]


def band(p, lo, hi, n=None):
    """Strip beside a line, from lo to hi metres to its right: triangles (n,3,2)."""
    n = sides(p) if n is None else n
    l, r = p + n * lo, p + n * hi
    return np.concatenate([np.stack([l[:-1], r[:-1], r[1:]], 1), np.stack([l[:-1], r[1:], l[1:]], 1)])


def runs_of(flags):
    edge = np.flatnonzero(np.diff(np.r_[False, flags, False].astype(int)))
    return list(zip(edge[::2].tolist(), edge[1::2].tolist()))


class Run:
    """name, kind (metro or old), the run that follows, and points. jumps: where a long tunnel is left out."""
    def __init__(self, name, kind, after, parts):
        self.name, self.kind, self.after = name, kind, after
        parts = [evenly(np.asarray(p, float), STEP) for p in parts]
        self.p = np.concatenate(parts)
        self.jumps = np.cumsum([len(p) for p in parts])[:-1].tolist()   # number of the first point behind each
        d = np.hypot(*np.diff(self.p, axis=0).T)
        d[[j - 1 for j in self.jumps]] = 0
        self.s = np.r_[0, np.cumsum(d)]
        self.h = np.zeros(len(self.p))       # above or below the ground
        self.dark = np.zeros(len(self.p), bool)   # in a tunnel
        self.stops, self.fixed = [], {}     # fixed: height of the points on a bridge or below the ground

    def at(self, s):
        return np.array([np.interp(s, self.s, self.p[:, 0]), np.interp(s, self.s, self.p[:, 1])])

    def ahead(self, s):
        """Which way a tram goes there."""
        d = self.at(min(s + 1, self.s[-1])) - self.at(max(s - 1, 0))
        return d / max(1e-9, math.hypot(*d))

    def near(self, q):
        """How far along the run a point is, and its distance to the track."""
        best = 0.0, 1e9
        for i, j in self.pieces(np.ones(len(self.p), bool)):
            s, off = nearest(self.p[i:j], np.asarray(q, float))
            if off < best[1]:
                best = float(self.s[i] + s), off
        return best

    def part(self, s0, s1):
        """Its points between two distances, which must not be on both sides of a jump."""
        s0, s1 = max(0.0, s0), min(float(self.s[-1]), s1)
        return np.concatenate([[self.at(s0)], self.p[(self.s > s0 + .05) & (self.s < s1 - .05)], [self.at(s1)]])

    def pieces(self, flags):
        """Stretches where flags are true, never across a jump."""
        out = []
        for i, j in runs_of(flags):
            cuts = [i] + [k for k in self.jumps if i < k < j] + [j]
            out += [(a, b) for a, b in zip(cuts, cuts[1:]) if b - a > 1]
        return out


def spread(a, b):
    """Two tracks side by side, moved apart where there is not enough room for two trams."""
    out = []
    for p, q in ((a, b), (b, a)):
        p = evenly(p, STEP)
        n, push = sides(p), np.zeros(len(p))
        for i, v in enumerate(p):
            t, off = nearest(q, v)
            if .8 < off < APART:
                k = int(np.searchsorted(lengths(q), t).clip(1, len(q) - 1))
                other = q[k - 1] + (q[k] - q[k - 1]) * ((v - q[k - 1]) @ (q[k] - q[k - 1]) / max(1e-9, ((q[k] - q[k - 1]) ** 2).sum()))
                push[i] = (APART - off) / 2 * min(1, (off - .8) / 1.4) * np.sign((v - other) @ n[i])
        push = np.convolve(np.pad(push, 3, 'edge'), np.ones(7) / 7, 'valid')
        out.append(p + n / np.hypot(*n.T)[:, None] * push[:, None])
    return out


class Work:
    """A bridge, a cutting or a tunnel for two tracks. p: points in their middle, half: half its width, h: above the
    ground, y: height, covered: whether there is ground above."""


class Tracks:
    def __init__(self, project, net, terrain):
        self.net, self.terrain = net, terrain
        with open(RAILS, encoding='utf8') as f:
            data = json.load(f)
        self.place(data, project)
        self.graph(data)
        self.lines(data)
        self.triangles, self.holes, self.feet, self.shade = [], [], [], []
        self.solid = []   # triangles of masts and platforms, which stop a car
        self.works = [self.dip(), self.span(), *(self.mouth(k) for k in MOUTHS)]
        for r in self.runs:
            if r.kind == 'old':
                self.climb(r)
        for w in self.works:
            self.sink(w)
        self.heights()
        for w in self.works:
            self.build(w)
        self.shared()

    # ---------------------------------------------------------------- where the tracks are
    def place(self, data, project):
        """The points of all tracks, moved as far as the streets near them have been moved."""
        with open(STREETS, encoding='utf8') as f:
            ways = json.load(f)['ways']
        was, now = self.net.drawn, self.net.place
        pairs = {(str(a), str(b)) for w in ways for a, b in zip(w['nodes'], w['nodes'][1:])}
        pairs = [k for k in sorted(pairs) if k[0] in was and k[1] in was and k[0] in now and k[1] in now]
        a, b = (np.array([was[k[i]] for k in pairs], float) for i in (0, 1))
        da, db = (np.array([now[k[i]] for k in pairs], float) - v for i, v in ((0, a), (1, b)))
        cells = defaultdict(list)
        for i, (p, q) in enumerate(zip(a.tolist(), b.tolist())):
            n = max(1, int(math.dist(p, q) / 10))
            for c in {(int((p[0] + (q[0] - p[0]) * k / n) // 20), int((p[1] + (q[1] - p[1]) * k / n) // 20)) for k in range(n + 1)}:
                cells[c].append(i)
        def moved(p):
            near = sorted({i for u in (-1, 0, 1) for v in (-1, 0, 1) for i in cells.get((int(p[0] // 20) + u, int(p[1] // 20) + v), ())})
            if not near:
                return p
            d = b[near] - a[near]
            t = (((p - a[near]) * d).sum(1) / np.maximum((d ** 2).sum(1), 1e-9)).clip(0, 1)[:, None]
            off = np.hypot(*(p - a[near] - d * t).T)
            w = np.where(off < REACH, (1 - off / REACH) ** 2 / (off + .5) ** 2, 0)[:, None]
            return p + (w * (da[near] + (db[near] - da[near]) * t)).sum(0) / (w.sum() + .02)
        self.moved = moved
        self.at = {k: moved(np.array(project(*v))) for k, v in data['nodes'].items()}

    def graph(self, data):
        """Which points are joined by a track."""
        self.next, self.ways = defaultdict(dict), {}
        for w in data['ways']:
            if w['tags'].get('railway') in ('light_rail', 'tram'):
                self.ways[w['id']] = w
                for a, b in zip(w['nodes'], w['nodes'][1:]):
                    a, b = str(a), str(b)
                    self.next[a][b] = self.next[b][a] = math.dist(self.at[a], self.at[b])

    def turn(self, a, b, c):
        """How far a tram that comes from a turns at b: 1 not at all, -1 back again."""
        u, v = self.at[b] - self.at[a], self.at[c] - self.at[b]
        return float(u @ v) / max(1e-9, math.hypot(*u) * math.hypot(*v))

    def path(self, start, end):
        """The shortest way along the tracks without turning back."""
        far, came, todo = {(start, None): 0.0}, {}, [(0.0, start, None)]
        while todo:
            d, n, before = heapq.heappop(todo)
            if n == end:
                out = [(n, before)]
                while out[-1] in came:
                    out.append(came[out[-1]])
                return [k for k, _ in reversed(out)]
            for m, l in self.next[n].items():
                if (before is None or self.turn(before, n, m) > .5) and d + l < far.get((m, n), 1e9):
                    far[m, n], came[m, n] = d + l, (n, before)
                    heapq.heappush(todo, (d + l, m, n))
        raise SystemExit(f'no track from {self.at[start]} to {self.at[end]}')

    def route(self, data, number):
        """The points of a route from one end to the other."""
        r = next(r for r in data['routes'] if r['id'] == number)
        line = []
        for t, i, role in r['members']:
            if t != 'w' or i not in self.ways or role.startswith('platform'):
                continue
            n = [str(k) for k in self.ways[i]['nodes']]
            if not line:
                line = n
                continue
            if line[-1] not in (n[0], n[-1]) and line[0] in (n[0], n[-1]):
                line.reverse()
            if n[-1] == line[-1]:
                n.reverse()
            if n[0] != line[-1]:
                raise SystemExit(f'route {number} is not in one piece')
            line += n[1:]
        return line

    def onward(self, line, far):
        """The points where a tram gets to that goes straight on after a line."""
        line, done = list(line), 0
        while done < far:
            a, b = line[-2:]
            c = max((k for k in self.next[b] if k != a), key=lambda k: self.turn(a, b, k), default=None)
            if c is None or self.turn(a, b, c) < .9:
                break
            done += self.next[b][c]
            line.append(c)
        return line

    def back(self, end, line, after):
        """A run that begins where the last one ended and gets to its own track within so many metres."""
        s = lengths([self.at[k] for k in line])
        k = int(np.searchsorted(s, after))
        self.home = line[k]
        return self.path(end, line[k]) + line[k + 1:]

    def guided(self, line, points):
        """A line that goes through these points in between."""
        q = np.array(points, float)
        a, b = nearest(line, q[0])[0], nearest(line, q[-1])[0]
        if a > b:
            a, b, q = b, a, q[::-1]
        p = evenly(np.concatenate([clip(line, a - 24, a), q[1:-1], clip(line, b, b + 24)]), 1.0)
        for _ in range(3):
            p[2:-2] = (p[:-4] + p[1:-3] + p[2:-2] + p[3:-1] + p[4:]) / 5
        return np.concatenate([clip(line, 0, a - 24), p[1:-1], clip(line, b + 24, 1e9)])

    def on_deck(self, one, two):
        """Two tracks in the middle of the upper deck, with a gentle bend to there on both sides of the bridge."""
        edges = [e for e in self.net.edges if self.net.names[e.way] == UPPER_DECK]
        deck = np.array([self.net.pos[e.a] for e in edges] + [self.net.pos[edges[-1].b]], float)
        deck = evenly(clip(deck, 0, lengths(deck)[-1] - 24), 1.0)   # the last stretch turns off to a street in Gaia
        s, n = lengths(deck), sides(deck)
        out = []
        for line in (one, two):
            p = evenly(np.asarray(line, float), 2.0)
            t, on = np.array([nearest(deck, q)[0] for q in p]), lengths(p)
            i, j = (int(v) for v in np.flatnonzero((t > 0) & (t < s[-1]))[[0, -1]])
            foot, aside = (np.stack([np.interp(t, s, v[:, k]) for k in (0, 1)], 1) for v in (deck, n))
            move = foot + aside * np.sign(((p - foot) * aside).sum(1)[i:j + 1].mean()) * ON_DECK - p
            ease = lambda d: (lambda v: v * v * (3 - 2 * v))(np.clip(1 - d / 44, 0, 1))[:, None]
            move[:i], move[j + 1:] = move[i] * ease(on[i] - on[:i]), move[j] * ease(on[j + 1:] - on[j])
            out.append(p + move)
        return out

    def lines(self, data):
        get = lambda line: np.array([self.at[k] for k in line])
        one, two = (self.route(data, k) for k in (2465891, 6064750))       # from the harbour to the east and back
        north, south = (self.route(data, k) for k in (2567504, 6063096))   # Gaia, the upper bridge and the hospital
        river, home = (self.route(data, k) for k in (1649744, 6077696))
        down, up = (self.route(data, k) for k in (15867094, 15867095))
        ring = self.route(data, 2772495)
        two = self.onward(two, 235)   # trams turn back on the track behind the last stop
        one, two, homeward = get(self.back(two[-1], one, 0)), get(two), self.back(north[-1], south, 230)
        north, south = get(north), get(south)
        (one, two), (north, south) = spread(one, two), spread(north, south)
        homeward = get(homeward)   # from the last stop over to the other track, and on along that one
        k = int(np.hypot(*(homeward - self.at[self.home]).T).argmin())
        homeward = np.concatenate([homeward[:k], clip(south, nearest(south, homeward[k])[0], 1e9)])
        at = lambda line, q: nearest(line, np.array(MOUTHS.get(q, q), float))[0]
        end = lambda line: lengths(line)[-1]
        # The metro goes on below the ground north of the upper bridge, but the street above it has to stay open. So these
        # trams stop in front of the bridge, and change over to the other track on their way back
        arrive = clip(north, at(north, (2530, 3690)), at(north, (2177, 2194)))
        leave = clip(south, at(south, (2196, 2292)), at(south, (2526, 3690)))
        arrive, leave = self.on_deck(arrive, leave)
        stand = clip(arrive, at(arrive, (2184.5, 2243)), end(arrive))[::-1]
        leave = np.concatenate([stand, curve(*stand[-2:], *leave[:2]), leave])
        halt = next(i for i, k in enumerate(down) if math.dist(self.at[k], (277, 1720)) < 1.5)
        rise = next(i for i, k in enumerate(up) if math.dist(self.at[k], (276, 1722)) < 1.5)
        upward = get(self.back(down[halt], up[rise:], 170))
        # the ring through the centre: from its end at the funicular back to there
        q = get(ring[:-1] if ring[0] == ring[-1] else ring)
        cusp = next(i for i in range(1, len(q) - 1) if self.turn(ring[i - 1], ring[i], ring[i + 1]) < -.5)
        q = self.guided(np.concatenate([q[cusp:], q[:cusp + 1]]), GUIDES['line 22'])
        out, home_again = (self.guided(get(v), GUIDES['line 1']) for v in (self.back(home[-1], river, 90), home))
        self.runs = [
            Run('east', 'metro', 'west', [clip(one, 0, at(one, 'lapa') + 60), clip(one, at(one, 'antas') - 60, at(one, 'levada') + 60)]),
            Run('west', 'metro', 'east', [clip(two, at(two, 'levada') - 60, at(two, 'antas') + 60), clip(two, at(two, 'lapa') - 60, end(two))]),
            Run('hospital', 'metro', 'hospital back', [clip(north, at(north, 'ipo') - 60, end(north))]),
            Run('hospital back', 'metro', 'hospital', [clip(homeward, 0, at(homeward, 'ipo') + 60)]),
            Run('bridge', 'metro', 'gaia', [arrive]),
            Run('gaia', 'metro', 'bridge', [leave]),
            Run('line 1', 'old', 'line 1 back', [out]),
            Run('line 1 back', 'old', 'line 1', [home_again]),
            Run('line 18', 'old', 'line 18 back', [get(down[:halt + 1])]),
            Run('line 18 back', 'old', 'line 18', [upward]),
            Run('line 22', 'old', 'line 22', [q]),
        ]
        self.run = {r.name: r for r in self.runs}
        # tracks without trams: sidings, and where trams change over
        self.spare = []
        for w in self.ways.values():
            if w['tags'].get('service') in ('siding', 'crossover') and w['tags'].get('tunnel') in (None, 'no') and not w['tags'].get('covered'):
                self.spare.append(('old' if w['tags']['railway'] == 'tram' else 'metro', evenly(np.array([self.at[str(k)] for k in w['nodes']]), STEP)))
        self.signs = [(s['tags'].get('name', ''), self.at[str(s['id'])]) for s in data['stops'] if s['tags'].get('railway') in ('stop', 'tram_stop')]
        self.stands = [np.array([self.at[str(k)] for k in w['nodes']]) for w in data['ways'] if w['tags'].get('railway') == 'platform']

    # ------------------------------------------------------------------ old trams on streets above the ground
    def uneven(self, x, z):
        """Streets at a point that are not level with the ground there: (distance, height)."""
        net, out = self.net, []
        for i in net.near(x, z):
            e = net.edges[i]
            if not (e.covered or e.open) and max(abs(net.h[e.a]), abs(net.h[e.b])) > .03:
                d, y = net.distance(e, x, z)
                if d < e.full:
                    out.append((d, y))
        return out

    def climb(self, r):
        """Old trams run on streets that are above or below the ground beside them. Where a track comes to one from the
        side, it climbs on a low bank of its own."""
        s = np.arange(0, r.s[-1], .5)
        p = np.stack([np.interp(s, r.s, r.p[:, 0]), np.interp(s, r.s, r.p[:, 1])], 1)
        on, high = np.zeros(len(p), bool), self.terrain.many(p[:, 0], p[:, 1])
        ground = high.copy()
        for i, q in enumerate(p.tolist()):
            near = self.uneven(*q)
            if near:
                on[i], high[i] = True, min(near)[1]
        if on.any():
            high[on] = self.net.surfaces(p[on], high[on])
            level = np.where(on, high, -99.0)
            for order in (range(1, len(p)), range(len(p) - 2, -1, -1)):   # no steeper than a tram can climb
                for i in order:
                    if not on[i]:
                        level[i] = max(level[i], level[i - order.step] - .5 * .055)
            high = np.where(on, high, np.maximum(ground, level))
        # thin the points out again
        keep = np.unique(np.r_[np.arange(0, len(p), 5), len(p) - 1])
        r.p, r.s = p[keep], np.r_[0, np.cumsum(np.hypot(*np.diff(p[keep], axis=0).T))]
        r.h, r.dark = np.zeros(len(keep)), np.zeros(len(keep), bool)
        r.fixed = {j: float(high[i]) for j, i in enumerate(keep.tolist()) if abs(high[i] - ground[i]) > .04}
        for i, j in runs_of(~on & (high - ground > .06)):
            i, j = max(0, i - 1), min(len(p) - 1, j)
            if j - i < 3 or any(o.kind == 'bank' and np.hypot(*(o.p - p[(i + j) // 2]).T).min() < 1 for o in self.works):
                continue   # the other direction has made it
            w = Work()
            at = np.unique(np.r_[np.arange(i, j, 6), j])
            w.kind, w.p, w.y, w.g, w.end = 'bank', p[at], high[at], ground[at], None
            w.t, w.half, w.h, w.covered = lengths(w.p), np.full(len(at), ROOM['old'] - .05), np.maximum(w.y - w.g, .001), np.zeros(len(at), bool)
            self.works.append(w)

    # ------------------------------------------------------------------ bridge, cuttings and tunnels
    def middle(self, one, two, a, b):
        """Halfway between two runs, from a to b metres along the first, and how far they are apart."""
        r, o = self.run[one], self.run[two]
        s = np.arange(a, b + .01, 2.5)
        p = np.stack([np.interp(s, r.s, r.p[:, 0]), np.interp(s, r.s, r.p[:, 1])], 1)
        q = np.array([o.at(o.near(v)[0]) for v in p])
        apart = np.hypot(*(p - q).T)
        far = apart > 9
        if far.any():   # the other one has ended
            q[far] = p[far] + sides(p)[far] * -3.4
            apart = np.where(far, 3.4, apart)
        w = Work()
        w.p, w.half = (p + q) / 2, apart / 2 + ROOM['metro'] - .05
        w.t = lengths(w.p)
        return w

    def profile(self, w, first, last, high):
        """Level from first to last, and down or up to the ground on both sides."""
        fine = np.arange(-60, w.t[-1] + 60, .5)
        up = np.clip(abs(high) - GRADE * np.maximum(np.maximum(first - fine, fine - last), 0), 0, None)
        k = int(ROUND / .5)
        up = np.convolve(np.pad(up, k, 'edge'), np.ones(k) / k, 'same')[k:-k]
        h = np.interp(w.t, fine, up)
        h[h < .03] = 0
        w.h = h * np.sign(high)
        g = self.terrain.many(w.p[:, 0], w.p[:, 1])
        soft = np.convolve(np.pad(g, 6, 'edge'), np.ones(13) / 13, 'valid')
        w.g = g + (soft - g) * np.minimum(1, h / 1.5)
        w.y = w.g + w.h

    def dip(self):
        r = self.run['east']
        a, b = (r.near(q)[0] for q in DIP)
        w = self.middle('east', 'west', a - 112, b + 112)
        w.kind, first, last = 'cutting', 110.0, 114.0 + b - a
        self.profile(w, first, last, -DEEP)
        w.covered = (w.t > first) & (w.t < last)
        w.end = None
        return w

    def span(self):
        r = self.run['east']
        s, _ = r.near(SPAN)
        w = self.middle('east', 'west', s - 160, s + 160)
        w.kind = 'bridge'
        over = np.array([any(self.net.edges[i].kind in ('motorway', 'trunk') and self.net.distance(self.net.edges[i], *q)[0] < self.net.edges[i].full + 3
                             for i in self.net.near(*q)) for q in w.p.tolist()])
        at = w.t[over]
        self.profile(w, at.min(), at.max(), HIGH)
        w.covered, w.end = np.zeros(len(w.t), bool), None
        return w

    def mouth(self, name):
        one, two, into = {'casa west': ('east', 'west', 1), 'casa east': ('west', 'east', 1), 'lapa': ('east', 'west', 1), 'antas': ('west', 'east', 1),
                          'levada': ('east', 'west', 1), 'ipo': ('hospital back', 'hospital', 1)}[name]
        s, _ = self.run[one].near(MOUTHS[name])
        w = self.middle(one, two, s - 112, s + 58)
        w.kind = 'cutting'
        self.profile(w, 112, 999, -DEEP)
        w.covered, w.end = w.t > 112, 112 + INSIDE_FAR
        return w

    def sink(self, w):
        """Lets the runs follow a bridge or a cutting."""
        for r in self.runs:
            if r.kind != 'metro' or w.kind == 'bank':
                continue
            for i, q in enumerate(r.p):
                if np.abs(q - w.p).sum(1).min() < 12:
                    t, off = nearest(w.p, q)
                    if off < 4.5 and 0 < t < w.t[-1]:
                        r.h[i] = np.interp(t, w.t, w.h)
                        r.dark[i] |= bool(w.covered[int(np.searchsorted(w.t, t, 'right')) - 1])
                        if r.h[i]:
                            r.fixed[i] = float(np.interp(t, w.t, w.y))

    def heights(self):
        """Height of the rails at every point: the ground, a low ramp, the bridge, or what sink has found."""
        net = self.net
        deck = [e for e in net.edges if net.names[e.way] == UPPER_DECK]
        for r in self.runs:
            g = self.terrain.many(r.p[:, 0], r.p[:, 1])
            y = net.surfaces(r.p, g.copy())
            for i, q in enumerate(r.p.tolist()) if r.name in ('bridge', 'gaia') else ():
                off, high = min(net.distance(e, *q) for e in deck)
                if off < 4 and high > g[i] - 1:
                    y[i] = high
            r.y = np.where(np.abs(y - g) > .04, y, g)
            if r.kind == 'old':
                r.y = g.copy()   # see climb
            for i, v in r.fixed.items():
                r.y[i] = v
            for i, j in self.gaps(r):
                r.y[i:j], r.dark[i:j] = g[i:j] - DEEP, True
            r.raised = r.y - g
            r.wire = self.wires_at(r)

    def gaps(self, r):
        """What the cuttings do not reach: the middle of a tunnel, and the ends of runs in one."""
        ends = [0, *(k for j in r.jumps for k in (j, j)), len(r.p)]
        out = []
        for a, b in zip(ends[::2], ends[1::2]):   # no more than a few points behind the last ones that are known to be in a tunnel
            dark = np.flatnonzero(r.dark[a:b])
            out += [(a, a + int(dark[0]))] if len(dark) and dark[0] < 25 else []
            out += [(a + int(dark[-1]) + 1, b)] if len(dark) and dark[-1] > b - a - 26 else []
        if r.name in ('east', 'west'):
            i, j = sorted(int(np.hypot(*(r.p - MOUTHS[k]).T).argmin()) for k in ('casa west', 'casa east'))
            out += [(i + 1 + a, i + 1 + b) for a, b in runs_of(~r.dark[i + 1:j])]
        return [(i, j) for i, j in out if j > i]

    def wires_at(self, r):
        """Height of the wire above the rails: lower in tunnels and under bridges, and never steep."""
        net, up = self.net, np.full(len(r.p), WIRE)
        up[r.dark] = CLEAR - .35
        for i, (x, z) in enumerate(r.p.tolist()):
            for k in net.near(x, z):
                e = net.edges[k]
                d, y = net.distance(e, x, z)
                if d < e.full + 1.5 and y > r.y[i] + 3:
                    up[i] = min(up[i], max(LOWEST, y - 1.15 - r.y[i]))
        for i in range(1, len(up)):
            up[i] = min(up[i], up[i - 1] + (r.s[i] - r.s[i - 1]) * .06 + (9 if i in r.jumps else 0))
        for i in range(len(up) - 2, -1, -1):
            up[i] = min(up[i], up[i + 1] + (r.s[i + 1] - r.s[i]) * .06 + (9 if i + 1 in r.jumps else 0))
        return up

    def quad(self, a, b, c, d, colour, light=OUTSIDE, solid=False):
        """solid: only a part of a mast or a platform. Everything else that is built stops a car anyway."""
        (self.solid if solid else self.triangles).extend([((a, b, c), colour, light), ((a, c, d), colour, light)])

    def build(self, w):
        """The surface, the sides and what holds them up."""
        n, up = sides(w.p), np.abs(w.h) > 0
        i, j = runs_of(up)[0]
        i, j = max(0, i - 1), min(len(w.t) - 1, j)   # up to the first points on the ground
        if w.end is not None:
            j = min(j, int(np.searchsorted(w.t, w.end)))
        ground = self.terrain.at
        side = lambda k, o: (w.p[k][0] + n[k][0] * o, w.p[k][1] + n[k][1] * o)
        def level(k, o):
            """Height of the surface: at its ends it leans with the ground."""
            f = 1.0 if bank else min(1.0, abs(w.h[k]) / 1.2)
            x, z = side(k, o)
            return (ground(x, z) + w.h[k]) * (1 - f) + w.y[k] * f
        at = lambda k, o, y: (side(k, o)[0], y, side(k, o)[1])
        thick, wall, sunk, bank = .3, .9, w.kind == 'cutting', w.kind == 'bank'
        if bank:
            thick, wall = .2, .34
        for k in range(i, j):
            m = k + 1
            dark = bool(w.covered[k])
            light = INSIDE if dark else OUTSIDE
            a, b = w.half[k], w.half[m]
            self.quad(at(k, -a, level(k, -a)), at(m, -b, level(m, -b)), at(m, b, level(m, b)), at(k, a, level(k, a)), '#6d665c' if dark else COBBLES if bank else BALLAST, light)
            if sunk and not dark:
                ring = [side(k, -a), side(k, a), side(m, b), side(m, -b)]
                self.holes += [(ring[0], ring[1], ring[2]), (ring[0], ring[2], ring[3])]
            for s in (-1, 1):
                p, q, po, qo = s * a, s * b, s * (a + thick), s * (b + thick)
                lk, lm = level(k, p), level(m, q)
                if bank:   # no kerb where another track joins
                    x, z = ((u + v) / 2 for u, v in zip(side(k, p), side(m, q)))
                    wall = .02 if self.passes(x, z, (lk + lm) / 2) else .34
                if dark:
                    self.quad(at(k, p, lk - .1), at(m, q, lm - .1), at(m, q, lm + CLEAR), at(k, p, lk + CLEAR), SHADE, light)
                    continue
                gk, gm = max(ground(*side(k, p)), ground(*side(k, po))), max(ground(*side(m, q)), ground(*side(m, qo)))
                if sunk:
                    tk, tm, fk, fm = gk + wall, gm + wall, gk - .4, gm - .4
                else:
                    tk, tm = lk + wall, lm + wall
                    low = bank or max(w.h[k], w.h[m]) < 2.6
                    gk, gm = (min(ground(*side(c, u)), ground(*side(c, v))) for c, u, v in ((k, p, po), (m, q, qo)))
                    fk, fm = (gk - .4, gm - .4) if low else (lk - DECK, lm - DECK)
                self.quad(at(k, p, lk - .1), at(m, q, lm - .1), at(m, q, tm), at(k, p, tk), CONCRETE)
                self.quad(at(k, p, tk), at(m, q, tm), at(m, qo, tm), at(k, po, tk), CONCRETE)
                self.quad(at(k, po, tk), at(m, qo, tm), at(m, qo, fm), at(k, po, fk), CONCRETE)
                for c, end in ((k, k == i), (m, m == j)):   # the ends of the walls
                    if end:
                        u, v = (p, po) if c == k else (q, qo)
                        t, f = (tk, fk) if c == k else (tm, fm)
                        self.quad(at(c, u, t), at(c, v, t), at(c, v, f), at(c, u, f), CONCRETE)
            if dark:
                self.quad(at(k, -a, level(k, -a) + CLEAR), at(m, -b, level(m, -b) + CLEAR), at(m, b, level(m, b) + CLEAR), at(k, a, level(k, a) + CLEAR), SHADE, light)
            elif not (sunk or bank) and max(w.h[k], w.h[m]) >= 2.6:
                a, b = a + thick, b + thick
                self.quad(at(k, -a, w.y[k] - DECK), at(m, -b, w.y[m] - DECK), at(m, b, w.y[m] - DECK), at(k, a, w.y[k] - DECK), SHADE)
                self.shade += [(side(k, -a), side(k, a), side(m, b)), (side(k, -a), side(m, b), side(m, -b))]
        if sunk:
            for k in range(max(1, i), j + 1):   # above the mouth of the tunnel
                if w.covered[k] != w.covered[k - 1]:
                    c, o = k, -1 if w.covered[k] else 1
                    a = w.half[c] + thick
                    top = max(ground(*side(c, v)) for v in (-a, 0, a)) + wall
                    dx, dz = w.p[c] - w.p[c - 1]
                    l = math.hypot(dx, dz)
                    f = lambda v, back, y: (side(c, v)[0] - dx / l * back * o * thick, y, side(c, v)[1] - dz / l * back * o * thick)
                    low = w.y[c] + CLEAR
                    self.quad(f(-a, 0, low), f(a, 0, low), f(a, 0, top), f(-a, 0, top), CONCRETE)
                    self.quad(f(-a, 0, top), f(a, 0, top), f(a, 1, top), f(-a, 1, top), CONCRETE)
                    self.quad(f(-a, 1, top), f(a, 1, top), f(a, 1, top - wall - .4), f(-a, 1, top - wall - .4), CONCRETE)
                    for v in (-a, a):
                        self.quad(f(v, 0, top), f(v, 1, top), f(v, 1, top - wall - .4), f(v, 0, top - wall - .4), CONCRETE)
            if w.end is not None:
                a = w.half[j]
                self.quad(at(j, -a, w.y[j] - .1), at(j, a, w.y[j] - .1), at(j, a, w.y[j] + CLEAR), at(j, -a, w.y[j] + CLEAR), DARK, INSIDE)
        elif not bank:
            for k in range(i + 1, j):   # where the bank ends and the deck begins
                if (max(w.h[k - 1], w.h[k]) < 2.6) != (max(w.h[k], w.h[k + 1]) < 2.6):
                    a = w.half[k] + thick
                    self.quad(at(k, -a, w.y[k] - .1), at(k, a, w.y[k] - .1), at(k, a, ground(*side(k, a)) - .4), at(k, -a, ground(*side(k, -a)) - .4), CONCRETE)
            self.pillars(w, n)
        w.first, w.last = i, j

    def pillars(self, w, n):
        last = -99
        fine = np.arange(0, w.t[-1], .5)
        for t in fine:
            x, z, h, y = (float(np.interp(t, w.t, v)) for v in (w.p[:, 0], w.p[:, 1], w.h, w.y))
            if h < 3 or t - last < 13:
                continue
            if any(self.net.distance(self.net.edges[i], x, z)[0] < self.net.edges[i].half + 1 for i in self.net.near(x, z)):
                continue
            k = int(np.searchsorted(w.t, t))
            u = n[k] / math.hypot(*n[k])
            v = np.array([-u[1], u[0]])
            ring = [np.array([x, z]) + u * a * 1.5 + v * b * .4 for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            low = min(self.terrain.at(*q) for q in ring) - .4
            for a, b in zip(ring, ring[1:] + ring[:1]):
                self.quad((a[0], low, a[1]), (b[0], low, b[1]), (b[0], y - DECK, b[1]), (a[0], y - DECK, a[1]), CONCRETE)
            self.feet += [tuple(map(tuple, (ring[0], ring[1], ring[2]))), tuple(map(tuple, (ring[0], ring[2], ring[3])))]
            last = t

    def passes(self, x, z, y):
        """Whether a tram goes through a point at about this height: no barrier there."""
        return any(math.dist((x, z), q[:2]) < q[3] - .35 and abs(q[2] - y) < 1.2 for q in self.points_near(x, z))

    def away(self, x, z, low, high):
        """Where the corner of a house moves to that stands too close to a track, or None. low, high: from where to where the house goes up."""
        near = [(math.dist((x, z), q[:2]), q) for q in self.points_near(x, z) if low < q[2] + 3.5 and high > q[2] + .2]
        if not near:
            return None
        d, q = min(near)
        room = q[3] - .2
        return (room - d, (q[0] + (x - q[0]) / d * room, q[1] + (z - q[1]) / d * room)) if .05 < d < room - .01 else None

    def points_near(self, x, z):
        """Points of all tracks outside tunnels in the squares around a place: x, z, height, and the room that they need."""
        if not hasattr(self, 'course'):
            self.course = defaultdict(list)
            for r in self.runs:
                for i, j in r.pieces(~r.dark):
                    q = evenly(r.p[i:j], .6)
                    high = np.interp(lengths(q), lengths(r.p[i:j]), r.y[i:j])
                    for v, h in zip(q.tolist(), high.tolist()):
                        self.course[v[0] // 2, v[1] // 2].append((*v, h, ROOM[r.kind]))
        return [q for u in (-1, 0, 1) for v in (-1, 0, 1) for q in self.course.get((x // 2 + u, z // 2 + v), ())]

    # ------------------------------------------------------------------ on the ground
    def on_street(self, p, y=None):
        """For each point, whether it lies on the asphalt of a street. y: on one at about this height."""
        net, out = self.net, []
        for k, (x, z) in enumerate(p.tolist()):
            near = [net.distance(net.edges[i], x, z) + (net.edges[i].half,) for i in net.near(x, z) if not net.edges[i].covered]
            out.append(any(d < half - .1 and (y is None or abs(h - y[k]) < .8) for d, h, half in near))
        return np.array(out, bool)

    def through(self, pos, tri, label):
        """Buildings that a tram would drive through, such as the halls of stations: their numbers in label."""
        a, b, c = (pos[tri[:, k]][:, [0, 2]].astype(float) for k in range(3))
        high, low = np.maximum(np.maximum(a, b), c), np.minimum(np.minimum(a, b), c)
        top, places, met = np.zeros(label.max() + 1), defaultdict(list), defaultdict(int)
        np.maximum.at(top, label, pos[:, 1])
        for r in self.runs:
            for i, j in r.pieces(~r.dark):
                s = np.arange(r.s[i], r.s[j - 1], .8)
                for x, z, h in np.stack([np.interp(s, r.s, v) for v in (r.p[:, 0], r.p[:, 1], r.raised)], 1).tolist():
                    if h < 1:   # houses below a bridge stay: see under_decks in export_map.py
                        places[int(x // 8), int(z // 8)].append((x, z, h))
        level = np.abs((b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])) > .02
        for i in np.flatnonzero(level).tolist():
            k = int(label[tri[i, 0]])
            for u in range(int(low[i, 0] // 8), int(high[i, 0] // 8) + 1):
                for v in range(int(low[i, 1] // 8), int(high[i, 1] // 8) + 1):
                    for x, z, h in places.get((u, v), ()):
                        side = [(q[i, 0] - p[i, 0]) * (z - p[i, 1]) - (q[i, 1] - p[i, 1]) * (x - p[i, 0]) for p, q in ((a, b), (b, c), (c, a))]
                        met[k] += (min(side) >= 0 or max(side) <= 0) and h + .3 < top[k]
        return sorted(k for k, n in met.items() if n > 4)   # what only touches a track with a corner makes way: see away

    def own(self):
        """Every stretch of track once: (kind, points, heights above the ground, dark)."""
        done, grid = [], defaultdict(list)
        def fresh(p):
            return np.array([not any(abs(q[0] - x) + abs(q[1] - z) < .5 for q in grid.get((x // 4, z // 4), ())) for x, z in p.tolist()], bool)
        everything = [(r.kind, r.p[i:j], r.raised[i:j], r.y[i:j], r.dark[i:j]) for r in self.runs for i, j in r.pieces(np.ones(len(r.p), bool))]
        for kind, p, h, y, dark in everything + [(k, p, np.zeros(len(p)), None, np.zeros(len(p), bool)) for k, p in self.spare]:
            new = fresh(p)
            new |= np.r_[new[1:], False] | np.r_[False, new[:-1]]   # up to the track that it joins
            done += [(kind, p[i:j], h[i:j], None if y is None else y[i:j], dark[i:j]) for i, j in runs_of(new) if j - i > 1]
            for x, z in evenly(p, .8).tolist():
                for c in {((x + a) // 4, (z + b) // 4) for a in (-.5, .5) for b in (-.5, .5)}:
                    grid[c].append((x, z))
        return done

    def beds(self):
        """What lies between the rails: triangles and colour, below the streets."""
        out = []
        for kind, p, h, _, dark in self.stretches():
            wide = {'metro': 1.75, 'old': 1.35}[kind]
            for i, j in runs_of((np.abs(h) < .05) & ~dark):
                if j - i > 1:
                    x, z = p[(i + j) // 2]
                    colour = COBBLES if kind == 'old' else next((c for c, (x0, z0, x1, z1) in BEDS if x0 < x < x1 and z0 < z < z1), GRASS)
                    out.append((band(p[i:j], -wide, wide), colour))
        return out

    def stretches(self):
        if not hasattr(self, 'known'):
            self.known = self.own()
        return self.known

    def rails(self):
        """Painted rails, light on asphalt and dark elsewhere. Those on bridges and in cuttings are drawn on top of them."""
        out = {STEEL: [], SHINE: []}
        for kind, p, h, y, dark in self.stretches():
            n = sides(p)
            flat = (np.abs(h) < .05) & ~dark
            for o in (-GAUGE / 2, GAUGE / 2):
                street = self.on_street(p + n * o, y)
                for on in (True, False):
                    same = street == on
                    both = same[:-1] & flat[:-1] & flat[1:]
                    t = band(p, o - RAIL, o + RAIL, n).reshape(2, -1, 3, 2)
                    out[SHINE if on else STEEL].append(t[:, both].reshape(-1, 3, 2))
                for k in np.flatnonzero(~(flat[:-1] & flat[1:])).tolist():
                    if y is None:
                        continue
                    a, b, c, d = p[k] + n[k] * (o - RAIL), p[k] + n[k] * (o + RAIL), p[k + 1] + n[k + 1] * (o + RAIL), p[k + 1] + n[k + 1] * (o - RAIL)
                    lift = lambda q, m: (q[0], y[m] + .03, q[1])
                    self.quad(lift(a, k), lift(b, k), lift(c, k + 1), lift(d, k + 1), SHINE if street[k] and street[k + 1] and not dark[k] else STEEL, MARKING_INSIDE if dark[k] else MARKING)
        return [(np.concatenate(v), c) for c, v in out.items() if v]

    def corridor(self, more=0.0):
        """The ground that has to stay free: triangles (n,3,2)."""
        out = [band(p[i:j], -ROOM[kind] - more, ROOM[kind] + more) for kind, p, h, _, dark in self.stretches() for i, j in runs_of((h < 4) & ~dark) if j - i > 1]
        for w in self.works:
            i, j = w.first, w.last + 1
            wide = float(w.half.max()) + .6 + more
            open_ = ~w.covered[i:j]
            out += [band(w.p[i:j][a:b], -wide, wide) for a, b in runs_of(open_) if b - a > 1]
        return np.concatenate(out)

    # ------------------------------------------------------------------ stops, masts and wires
    def furnish(self, built):
        """built: where houses stand (a Mask)."""
        self.taken = []   # x, z of masts and signs
        self.platforms(built)
        for one, two in (('east', 'west'), ('hospital', 'hospital back'), ('bridge', 'gaia')):
            self.masts(self.run[one], self.run[two])
        for r in self.runs:
            if r.kind == 'old':
                self.poles(r, built)
        self.wires()

    def lane(self, x, z, y, room, asphalt=True):
        """Whether a point at a height is on a street."""
        net = self.net
        for i in net.near(x, z):
            e = net.edges[i]
            d, h = net.distance(e, x, z)
            if d < (e.half if asphalt else e.full) + room and abs(h - y) < 2.5:
                return True
        return False

    def clear_of(self, x, z, room):
        """Whether a point is far enough from every tram that passes."""
        if not hasattr(self, 'points'):
            self.points = defaultdict(list)
            for r in self.runs:
                for i, j in r.pieces(~r.dark):
                    for q in evenly(r.p[i:j], 1.0).tolist():
                        self.points[q[0] // 5, q[1] // 5].append((*q, HALF[r.kind]))
        near = (math.dist((x, z), q[:2]) - q[2] for u in (-1, 0, 1) for v in (-1, 0, 1) for q in self.points.get((x // 5 + u, z // 5 + v), ()))
        return min(near, default=99) > room

    def post(self, x, z, low, high, wide, colour, solid=True):
        ring = [(x - wide, z - wide), (x + wide, z - wide), (x + wide, z + wide), (x - wide, z + wide)]
        for a, b in zip(ring, ring[1:] + ring[:1]):
            self.quad((a[0], low, a[1]), (b[0], low, b[1]), (b[0], high, b[1]), (a[0], high, a[1]), colour, OUTSIDE, solid)

    def platforms(self, built):
        """A platform along the track wherever there is one in reality, but always as straight and as close as the track is."""
        self.count = {'platforms': 0, 'shelters': 0, 'masts': 0, 'poles': 0}
        metro, used = [r for r in self.runs if r.kind == 'metro'], []
        for ring in self.stands:
            c = ring[:-1].mean(0)
            near = sorted(((r, *r.near(c)) for r in metro), key=lambda v: v[2])[:2]
            built_here = False
            for r, s, off in near:
                k = int(np.searchsorted(r.s, s).clip(0, len(r.p) - 1))
                if off > 6 or r.dark[k] or abs(r.raised[k]) > .3:
                    continue
                s0, window = max(0, s - 70), r.part(s - 70, s + 70)
                n = sides(window)
                t, o = np.array([lateral(window, n, q) for q in evenly(ring, 2.0)]).T
                side, o = (1 if np.median(o) > 0 else -1), np.abs(o)
                inner, outer = HALF['metro'] + GAP, float(o.max())
                if o.min() > 3.4 or outer < inner + 1 or any(n_ == r.name and k_ == side and a < s0 + t.max() and b > s0 + t.min() for n_, k_, a, b in used):
                    continue
                used.append((r.name, side, s0 + t.min(), s0 + t.max()))
                if not built_here:   # one between two tracks belongs to both
                    self.platform(r, side, s0 + t.min(), s0 + t.max(), inner, min(outer, 6.5), built)
                    built_here = True
        # where trams stop: in the middle of the platform, or at the sign
        for r in self.runs:
            for name, q in self.signs:
                s, off = r.near(q)
                if off > (4.5 if r.kind == 'old' else 2.6) or r.dark[int(np.searchsorted(r.s, s).clip(0, len(r.p) - 1))]:
                    continue
                s = next(((a + b) / 2 for n, _, a, b in used if n == r.name and a - 10 < s < b + 10), s)
                if all(abs(s - t) > 60 for t, _ in r.stops):
                    r.stops.append((float(s), name))
            r.stops.sort()

    def platform(self, r, side, s0, s1, inner, outer, built):
        p = r.part(s0, s1)
        p = evenly(p[np.r_[True, np.hypot(*np.diff(p, axis=0).T) > .4]], 4.0)
        n = sides(p) * side
        s = s0 + lengths(p)
        y = np.interp(s, r.s, r.y)
        wide = np.full(len(p), outer)
        for k in range(len(p)):   # not on a street, nor beside the other track
            for w in np.arange(inner + .3, outer + .01, .25):
                q = p[k] + n[k] * w
                if self.lane(*q, y[k], .25) or not self.clear_of(*q, GAP):
                    wide[k] = w - .25
                    break
        good = wide > inner + 1.1
        for i, j in runs_of(good):
            if j - i < 4:
                continue
            self.count['platforms'] += 1
            w = np.minimum(wide[i:j], np.median(wide[i:j]))
            a, b = p[i:j] + n[i:j] * inner, p[i:j] + n[i:j] * w[:, None]
            ya = y[i:j] + PLATFORM
            yb = np.maximum(y[i:j], self.terrain.many(*b.T)) + PLATFORM
            low = np.minimum(self.terrain.many(*a.T), self.terrain.many(*b.T)) - .15
            m = lambda q, k, h: (q[k][0], h, q[k][1])
            line = [p[i:j] + n[i:j] * (inner + o) for o in (.3, .42)]
            for k in range(j - i - 1):
                self.quad(m(a, k, ya[k]), m(a, k + 1, ya[k + 1]), m(b, k + 1, yb[k + 1]), m(b, k, yb[k]), PLATE, OUTSIDE, True)
                self.quad(m(a, k, low[k]), m(a, k + 1, low[k + 1]), m(a, k + 1, ya[k + 1]), m(a, k, ya[k]), CONCRETE, OUTSIDE, True)
                self.quad(m(b, k, low[k]), m(b, k + 1, low[k + 1]), m(b, k + 1, yb[k + 1]), m(b, k, yb[k]), CONCRETE, OUTSIDE, True)
                self.quad(m(line[0], k, ya[k] + .02), m(line[0], k + 1, ya[k + 1] + .02), m(line[1], k + 1, ya[k + 1] + .02), m(line[1], k, ya[k] + .02), EDGE, MARKING, False)
            for k in (0, j - i - 1):
                self.quad(m(a, k, low[k]), m(b, k, low[k]), m(b, k, yb[k]), m(a, k, ya[k]), CONCRETE, OUTSIDE, True)
            # a shelter where the map has none
            mid = (a + b) / 2
            if not built.at(mid[:, 0], mid[:, 1]).any() and w.min() > inner + 1.8:
                self.shelter(p[i:j], n[i:j], w, ya, 7.0)

    def shelter(self, p, n, wide, y, long):
        s = lengths(p)
        t0, t1 = s[-1] / 2 - long / 2, s[-1] / 2 + long / 2
        at = lambda t, o: np.array([np.interp(t, s, p[:, 0]) + np.interp(t, s, n[:, 0]) * o, np.interp(t, s, p[:, 1]) + np.interp(t, s, n[:, 1]) * o])
        back, h = float(np.min(wide)) - .25, float(np.interp((t0 + t1) / 2, s, y))
        self.roof(at(t0, back), at(t1, back), at(t0, back - 1.5) - at(t0, back), h)
        self.count['shelters'] += 1

    def roof(self, a, b, out, h):
        """A shelter: glass at the back from a to b, posts, and a roof that reaches out."""
        v = lambda q, y: (q[0], y, q[1])
        self.quad(v(a, h + .25), v(b, h + .25), v(b, h + 2.1), v(a, h + 2.1), GLASS, OUTSIDE, True)
        for t in (0, .5, 1):
            q = a + (b - a) * t
            self.post(*q, h - .1, h + 2.35, .05, MAST)
        c, d = b + out, a + out
        for y0, y1, colour in ((h + 2.35, h + 2.47, MAST),):
            self.quad(v(a, y1), v(b, y1), v(c, y1), v(d, y1), colour, UNLIT)
            self.quad(v(a, y0), v(b, y0), v(c, y0), v(d, y0), colour, UNLIT)
            for p, q in ((a, b), (b, c), (c, d), (d, a)):
                self.quad(v(p, y0), v(q, y0), v(q, y1), v(p, y1), colour, UNLIT)

    def masts(self, r, o):
        """Between two tracks, with an arm over each."""
        last = -99
        for i, j in r.pieces(~r.dark):
            for t in np.arange(r.s[i] + 6, r.s[j - 1] - 6, 2.0):
                if t - last < MAST_EVERY:
                    continue
                x, z, y, up = (float(np.interp(t, r.s, v)) for v in (r.p[:, 0], r.p[:, 1], r.y, r.wire))
                s, apart = o.near((x, z))
                if not 2.95 < apart < 5.2 or up < WIRE - .6 or o.dark[int(np.searchsorted(o.s, s).clip(0, len(o.p) - 1))]:
                    continue
                q = o.at(s)
                mx, mz = (x + q[0]) / 2, (z + q[1]) / 2
                shared = self.lane(mx, mz, y, .5)   # with cars. On the upper deck the masts stand beside its railings
                if shared and y < self.terrain.at(mx, mz) + 2 or not self.clear_of(mx, mz, .2):
                    continue
                last = t
                ux, uz = (q[0] - x) / apart, (q[1] - z) / apart
                far = POSTS if shared else apart / 2 + .25
                a, b = (mx - ux * far, mz - uz * far), (mx + ux * far, mz + uz * far)
                for post in (a, b) if shared else ((mx, mz),):
                    self.post(*post, y - .2, y + WIRE + .75, .09, MAST)
                self.bar(a, b, y + WIRE + .5, y + WIRE + .5, .05)
                for px, pz in ((x, z), q):   # what holds the wire
                    self.post(px, pz, y + up, y + WIRE + .5, .025, MAST, False)
                self.count['masts'] += 1

    def bar(self, a, b, ya, yb, wide):
        d = math.dist(a, b) or 1
        nx, nz = -(b[1] - a[1]) / d * wide, (b[0] - a[0]) / d * wide
        c = [(a[0] + nx * s, ya + v * wide, a[1] + nz * s) for s, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        e = [(b[0] + nx * s, yb + v * wide, b[1] + nz * s) for s, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        for k in range(4):
            self.quad(c[k], e[k], e[(k + 1) % 4], c[(k + 1) % 4], MAST, UNLIT)

    def spot(self, x, z, y, built, least, most):
        """The nearest place for a post beside a track, or None."""
        for d in np.arange(least, most, .2):
            for u, v in self.ways_out:
                q = x + u * d, z + v * d
                if self.lane(*q, y, .25) or not self.clear_of(*q, .45) or abs(self.terrain.at(*q) - y) > 1.2:
                    continue
                if any(built.at(q[0] + a, q[1] + b) for a in (-.6, .6) for b in (-.6, .6)) or self.terrain.over_river(*q) or any(math.dist(q, t) < 3 for t in self.taken[-60:]):
                    continue
                return q
        return None

    def poles(self, r, built):
        """Beside the old trams, wherever there is room, with an arm that holds the wire."""
        last = -99
        for t in np.arange(8, r.s[-1] - 4, 2.0):
            if t - last < POLE_EVERY:
                continue
            x, z, y, up = (float(np.interp(t, r.s, v)) for v in (r.p[:, 0], r.p[:, 1], r.y, r.wire))
            if any(math.dist((x, z), q) < 12 for q in self.taken):   # the other direction has one here
                last = t - 8
                continue
            u = r.ahead(t)
            self.ways_out = ((-u[1], u[0]), (u[1], -u[0]))
            q = self.spot(x, z, y, built, 1.7, 7.0)
            if q is None or up < WIRE - .3:
                continue
            last = t
            g = self.terrain.at(*q)
            self.taken.append(q)
            self.post(*q, g - .2, y + WIRE + .5, .08, MAST)
            self.bar(q, (x, z), y + WIRE + .3, y + WIRE + .3, .035)
            self.post(x, z, y + up, y + WIRE + .3, .02, MAST, False)
            self.count['poles'] += 1
        for t, _ in r.stops:   # a sign at every stop
            x, z = r.at(t)
            y = float(np.interp(t, r.s, r.y))
            u = r.ahead(t)
            self.ways_out = ((-u[1], u[0]),)
            q = self.spot(x, z, y, built, 1.7, 7.0)
            if q is None:
                self.ways_out = ((u[1], -u[0]),)
                q = self.spot(x, z, y, built, 1.7, 7.0)
            if q is not None:
                g = self.terrain.at(*q)
                self.taken.append(q)
                self.post(*q, g - .2, g + 2.7, .04, MAST)
                a, b = (np.array(q) + np.array([-u[1], u[0]]) * s * .28 for s in (-1, 1))
                for f in (-.05, .05):
                    c, d = a + u * f, b + u * f
                    self.quad((c[0], g + 2.0, c[1]), (d[0], g + 2.0, d[1]), (d[0], g + 2.65, d[1]), (c[0], g + 2.65, c[1]), BOARD, OUTSIDE)

    def wires(self):
        """One over every track, thin as it is: only drawn nearby."""
        seen = set()
        for r in self.runs:
            for i, j in r.pieces(~r.dark):
                keep = [i]
                for k in range(i + 1, j):
                    if k == j - 1 or r.s[k] - r.s[keep[-1]] > 11:
                        keep.append(k)
                for a, b in zip(keep, keep[1:]):
                    mid = (r.p[a] + r.p[b]) / 2
                    key = [(int((mid[0] + u) // 1.5), int((mid[1] + v) // 1.5)) for u in (-.4, .4) for v in (-.4, .4)]
                    if r.kind == 'old' and any(k in seen for k in key):
                        continue
                    seen.update(key)
                    p, q, y, e = r.p[a], r.p[b], r.y[a] + r.wire[a], r.y[b] + r.wire[b]
                    d = (q - p) / max(.01, math.dist(p, q)) * .022
                    self.quad((p[0] - d[1], y, p[1] + d[0]), (q[0] - d[1], e, q[1] + d[0]), (q[0] + d[1], e, q[1] - d[0]), (p[0] + d[1], y, p[1] - d[0]), WIRE_COLOUR, UNLIT + FINE)
                    self.quad((p[0], y - .022, p[1]), (q[0], e - .022, q[1]), (q[0], e + .022, q[1]), (p[0], y + .022, p[1]), WIRE_COLOUR, UNLIT + FINE)

    # ------------------------------------------------------------------ for the game
    def shared(self):
        """Stretches where only one tram can be at a time: single track, and where tracks meet. Per run: (number, from, to)."""
        every, grid = 4.0, defaultdict(list)
        samples = []
        for a, r in enumerate(self.runs):
            s = np.arange(0, r.s[-1], every)
            for t, q in zip(s.tolist(), np.stack([np.interp(s, r.s, r.p[:, 0]), np.interp(s, r.s, r.p[:, 1])], 1).tolist()):
                grid[q[0] // 5, q[1] // 5].append(len(samples)); samples.append((a, t, *q))
        clash = defaultdict(set)
        for i, (a, t, x, z) in enumerate(samples):
            for u in (-1, 0, 1):
                for v in (-1, 0, 1):
                    for k in grid.get((x // 5 + u, z // 5 + v), ()):
                        b, o, p, q = samples[k]
                        if (a != b or abs(t - o) > 60) and math.hypot(p - x, q - z) < 2.5 + (.4 if self.runs[a].kind == 'metro' else 0):
                            clash[i].add(k)
        spans, of = [], {}
        for a, r in enumerate(self.runs):
            own = sorted((samples[i][1], i) for i in clash if samples[i][0] == a)
            for t, i in own:
                if not spans or spans[-1][0] != a or t - spans[-1][2] > 26:
                    spans.append([a, t, t])
                spans[-1][2] = t
                of[i] = len(spans) - 1
        group = list(range(len(spans)))
        def root(k):
            while group[k] != k:
                k = group[k]
            return k
        for i, others in clash.items():
            for k in others:
                group[root(of[i])] = root(of[k])
        names = {}
        for r in self.runs:
            r.blocks = []
        for k, (a, s0, s1) in enumerate(spans):
            r = self.runs[a]
            r.blocks.append((names.setdefault(root(k), len(names)), max(0, s0 - 6), min(float(r.s[-1]), s1 + 6)))

    def write(self, path):
        number, out = {r.name: i for i, r in enumerate(self.runs)}, []
        for r in self.runs:
            out.append({'name': r.name, 'kind': r.kind, 'after': number[r.after], 'points': np.stack([r.p[:, 0], r.y, r.p[:, 1], r.wire], 1).round(2).ravel().tolist(),
                        'jumps': r.jumps, 'dark': [[round(float(r.s[i]), 1), round(float(r.s[j - 1]), 1)] for i, j in runs_of(r.dark)],
                        'stops': [[round(s, 1), n] for s, n in r.stops], 'shared': [[n, round(a, 1), round(b, 1)] for n, a, b in r.blocks]})
        with open(path, 'w', encoding='utf8') as f:
            json.dump({'runs': out, 'spare': [p.round(1).ravel().tolist() for _, p in self.spare]}, f, ensure_ascii=False, separators=(',', ':'))
        return {r.name: round(float(r.s[-1])) for r in self.runs}


def lateral(line, n, q):
    """Where a point is along a line, and how far to the right of it."""
    t, _ = nearest(line, q)
    s = lengths(line)
    base = np.array([np.interp(t, s, line[:, 0]), np.interp(t, s, line[:, 1])])
    side = np.array([np.interp(t, s, n[:, 0]), np.interp(t, s, n[:, 1])])
    return t, float((q - base) @ side) / max(.1, math.hypot(*side))


def curve(a, b, c, d, n=8):
    """Points of a gentle change from the line a-b to the line c-d, between b and c."""
    l = math.dist(b, c)
    u, v = (b - a) / math.dist(a, b) * l, (d - c) / math.dist(c, d) * l
    t = (np.arange(1, n) / n)[:, None]
    return (2 * t ** 3 - 3 * t ** 2 + 1) * b + (t ** 3 - 2 * t ** 2 + t) * u + (-2 * t ** 3 + 3 * t ** 2) * c + (t ** 3 - t ** 2) * v
