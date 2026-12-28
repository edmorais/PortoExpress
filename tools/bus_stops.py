"""Which streets have buses, and where these stop: data/porto-buses.json from OpenStreetMap (see fetch-rails.mjs).

A sign stands at the kerb of every stop. Behind the pavement there is a shelter, if there is one in reality and houses
leave enough room for it. buses.json tells the game where buses stop (src/traffic/buses.ts)."""
import json, math, os
import numpy as np
from model_kit import UNLIT

DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'porto-buses.json')
FAR = 9.0             # metres between a stop on the map and the pavement of its street
KERB = .5             # from the asphalt to the sign
FRONT, BACK, LONG = 1.1, 2.45, 4.0   # the shelter: from the asphalt to its front and back, and its length
OUTSIDE = 255
FRAME, GLASS, SIGN, PLATE, WOOD = '#4a5560', '#9db4b8', '#2f6f9f', '#f1ece0', '#8f6a45'


class BusStops:
    def __init__(self, project):
        with open(DATA, encoding='utf8') as f:
            data = json.load(f)
        self.ways = {i for r in data['routes'] for t, i, _ in r['members'] if t == 'w'}
        self.places = [(project(*data['nodes'][str(s['id'])]), s['tags'].get('shelter') == 'yes') for s in data['stops']]

    def build(self, net, nodes, edges, tracks, built):
        """Finds the street of every stop. nodes and edges: as they are in roads.bin."""
        self.triangles, self.solid, self.taken, self.stops, self.count = [], [], [], [], {'signs': 0, 'shelters': 0}
        self.rooms = []   # the ground that shelters need: triangles
        used = np.array([net.ids[e[2].way] in self.ways and not e[2].covered for e in edges])
        a, b = (np.array([nodes[e[k]] for e in edges], float) for k in (0, 1))
        d = b[:, :2] - a[:, :2]
        long = np.hypot(*d.T)
        used &= (long > .5) & (np.abs(a[:, 2]) < .3) & (np.abs(b[:, 2]) < .3)
        half, full = (np.array([getattr(e[2], k) for e in edges]) for k in ('half', 'full'))
        for (x, z), roof in self.places:
            p = tracks.moved(np.array([x, z]))
            t = (((p - a[:, :2]) * d).sum(1) / np.maximum(long, .01) ** 2).clip(0, 1)
            off = np.hypot(*(p - a[:, :2] - d * t[:, None]).T) - full
            i = int(np.where(used, np.maximum(off, 0) + 1e-3 * np.abs(off), 1e9).argmin())
            if not used[i] or off[i] > FAR:
                continue
            u = d[i] / long[i]
            right = np.array([-u[1], u[0]])
            side = 1 if (p - a[i, :2]) @ right >= 0 else -1
            flow = net.flow(edges[i][2])
            onward = flow == 1 or flow == 0 and side > 0   # from the first point of the piece to the second
            for shift in (0, 3, -3, 6, -6, 9, -9):
                s = t[i] * long[i] + shift
                at = lambda o, l=0.0: a[i, :2] + u * (s + l) + right * side * o
                q = at(half[i] + KERB)
                y = net.terrain.at(*q)
                if tracks.lane(*q, y, .25) or not tracks.clear_of(*q, .4) or built.at(*q) or any(math.dist(q, o) < 12 for o in self.taken):
                    continue
                self.taken.append(tuple(q))
                self.stops.append((i, round(float(np.clip(s, 0, long[i])), 1), int(onward)))
                self.sign(q, y, u)
                if roof:
                    self.shelter(net, tracks, built, at, half[i], u, right * side)
                break

    def quad(self, a, b, c, d, colour, light=OUTSIDE, solid=True):
        (self.solid if solid else self.triangles).extend([((a, b, c), colour, light), ((a, c, d), colour, light)])

    def post(self, x, z, low, high, wide, colour):
        ring = [(x - wide, z - wide), (x + wide, z - wide), (x + wide, z + wide), (x - wide, z + wide)]
        for a, b in zip(ring, ring[1:] + ring[:1]):
            self.quad((a[0], low, a[1]), (b[0], low, b[1]), (b[0], high, b[1]), (a[0], high, a[1]), colour)

    def sign(self, q, y, u):
        """A pole with a blue board and a timetable, across the street so that drivers see it."""
        self.count['signs'] += 1
        self.post(*q, y - .2, y + 2.6, .04, FRAME)
        n = np.array([-u[1], u[0]])
        for low, high, wide, colour in ((2.0, 2.55, .24, SIGN), (1.1, 1.7, .17, PLATE)):
            for f in (-.055, .055):
                a, b = q + n * -wide + u * f, q + n * wide + u * f
                self.quad((a[0], y + low, a[1]), (b[0], y + low, b[1]), (b[0], y + high, b[1]), (a[0], y + high, a[1]), colour, OUTSIDE, False)

    def shelter(self, net, tracks, built, at, half, u, out):
        for away in (-3.6, 3.6, -6, 6):   # beside the sign
            spots = [at(half + o, away + l) for o in (FRONT - .2, 1.8, BACK + .35) for l in (-LONG / 2 - .3, 0, LONG / 2 + .3)]
            ys = [net.terrain.at(*q) for q in spots]
            if max(ys) - min(ys) > .8 or any(built.at(*q) or tracks.lane(*q, y, .2) or not tracks.clear_of(*q, .3) or net.terrain.over_river(*q) for q, y in zip(spots, ys)):
                continue
            a, b = at(half + BACK, away - LONG / 2), at(half + BACK, away + LONG / 2)
            y, front = max(ys), at(half + FRONT, away - LONG / 2) - a
            v = lambda q, h: (q[0], h, q[1])
            self.quad(v(a, y + .2), v(b, y + .2), v(b, y + 2.05), v(a, y + 2.05), GLASS)
            for q in (a, b):
                self.post(*q, min(ys) - .2, y + 2.35, .05, FRAME)
            c, d = b + front, a + front
            for h in (y + 2.33, y + 2.45):
                self.quad(v(a, h), v(b, h), v(c, h), v(d, h), FRAME, UNLIT, False)
            for p, q in ((a, b), (b, c), (c, d), (d, a)):
                self.quad(v(p, y + 2.33), v(q, y + 2.33), v(q, y + 2.45), v(p, y + 2.45), FRAME, UNLIT, False)
            p, q, g, k = a + front * .12, b + front * .12, a + front * .42, b + front * .42   # a bench
            self.quad(v(p, y + .5), v(q, y + .5), v(k, y + .5), v(g, y + .5), WOOD, UNLIT, False)
            self.quad(v(g, y + .42), v(k, y + .42), v(k, y + .5), v(g, y + .5), WOOD, UNLIT, False)
            self.count['shelters'] += 1
            c, d = b + front * 1.3, a + front * 1.3
            a, b = a - front * .3, b - front * .3
            self.rooms += [(tuple(a), tuple(b), tuple(c)), (tuple(a), tuple(c), tuple(d))]
            return

    def write(self, path):
        with open(path, 'w', encoding='utf8') as f:
            json.dump({'stops': [v for s in self.stops for v in s]}, f, separators=(',', ':'))
