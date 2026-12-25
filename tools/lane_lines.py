"""What makes a motorway look like one: painted lines, the barrier between its two directions, and grass beside it.

Lines are the same on the ground and on raised roads. Where a slip road runs beside the motorway, the edge line of the
motorway becomes a row of short dashes, and the slip road has no lines of its own until it has left.
Between the two directions there is always a barrier: a concrete one where there is little room, or else grass with a
railing on both sides. It is only open where a road crosses, and at the turns at the edge of the map.
"""
import math
from collections import defaultdict
import numpy as np
from motorways import EDGE, EDGE_LINK

LINE, WIDE = .09, .16         # half the width of a line, and of the dashes beside a slip road
STEP = 3.0                    # lines are looked at in pieces of this length
DASH, EVERY = 3.0, 9.0        # lines between lanes
SHORT = 6.0                   # dashes beside a slip road: half of this
NARROW = 1.2                  # less room than this between the directions gets one concrete barrier
GRASS_FROM = 2.0              # strips wider than this are green
HIGH, FOOT, TOP = .85, .3, .11   # a concrete barrier: height, and half its thickness at the bottom and at the top
RAIL_LOW, RAIL_HIGH, RAIL, POST = .42, .74, .05, 4.0   # a railing: height, half its thickness, distance between posts
LAP = .25                     # and the ground between them reaches this far under both roads
OFF = .4                      # distance of a railing from the asphalt
OVER = .6                    # two directions that share more asphalt than this have become one road
DROP = .6                     # cuttings deeper than this have walls
VERGE = 2.4                   # width of the grass beside a motorway
BANK = 14.0, 8.0              # where the land beside it is bare, it is green for this far: motorways, slip roads
OUTSIDE, INSIDE = 255, 128     # how it is lit: also in road_sheets.py
KINDS = {'one': ('one',), 'two': ('two', 'own')}
PARTS = 4                     # railings are looked at in this many pieces between two points
CONCRETE, STEEL, POSTS, GRASS, GRAVEL = '#cfc9bd', '#aeb4b8', '#7d8186', '#7f9a4f', '#b3a897'


class Motorways:
    def __init__(self, net):
        self.net = net
        self.at = []   # for every line: distances along it, points of the network and their ways
        for own in net.on_line:
            own = sorted(set(own))
            self.at.append((np.array([s for s, _, _ in own]), [a for _, a, _ in own], [w for _, _, w in own]))
        self.barrier = self.strip()

    # ------------------------------------------------------- between the directions
    def road(self, line, s):
        """Height of a line at a distance along it, its height above the ground there, and the edge. None outside of the map."""
        at, nodes, _ = self.at[line]
        if len(at) < 2 or not at[0] <= s <= at[-1]:
            return None
        i = int(np.searchsorted(at, s, 'right').clip(1, len(at) - 1))
        while at[i] - at[i - 1] < 1e-6 and i > 1:
            i -= 1
        a, b, t = nodes[i - 1], nodes[i], (s - at[i - 1]) / max(1e-6, at[i] - at[i - 1])
        e = next((self.net.edges[k] for k in self.net.links[a] if b in (self.net.edges[k].a, self.net.edges[k].b)), None)
        if e is None:
            return None
        y, h = self.net.y, self.net.h
        return y[a] + (y[b] - y[a]) * t, h[a] + (h[b] - h[a]) * t, e

    def strip(self):
        """Runs of points between the directions, each one with everything about the roads beside it. What stands there
        can be 'one' barrier, 'two' railings, or 'own': where decks and cuttings have walls of their own."""
        net, out = self.net, []
        fast = {w for _, _, ways in self.at for w in ways}
        for run in net.strips:
            part = []
            for p, q, n, s, m, t in self.mouths(run):
                a, b = self.road(n, s), self.road(m, t)
                state = None
                gap, step = math.dist(p, q), abs(a[0] - b[0]) if a and b else 0
                inside = a and b and (a[2].covered or b[2].covered)   # both directions in one short tunnel
                if a and b and not (inside and (gap > 1.8 or step > .4)):
                    over = gap > OVER and float((q - p) @ (p - self.middle(a[2], p))) < 0   # the two share some asphalt
                    if inside:
                        state = 'open' if over else 'one'
                    elif over:
                        state = 'open'
                    elif self.crossed((p + q) / 2, (a[0] + b[0]) / 2, fast, gap / 2, a[2]):
                        state = 'open'
                    elif gap < NARROW and step < .4:
                        state = 'one'
                    elif min(a[1], b[1]) < -DROP:
                        state = 'own'
                    else:
                        state = 'two'
                    part.append(dict(p=p, q=q, ya=a[0], yb=b[0], ha=a[1], hb=b[1], ea=a[2], eb=b[2], gap=gap, state=state, inside=bool(inside), lines=(n, m)))
                elif part:
                    out.append(part); part = []
            if part:
                out.append(part)
        for run in out:   # it does not change for a few metres only
            for state, other, wide in (('two', 'one', 1.8), ('one', 'two', 9.0)):
                for i, j in stretches([v['state'] == state for v in run]):
                    beside = {run[k]['state'] for k in (i - 1, j) if 0 <= k < len(run)}
                    if j - i < 8 and other in beside and beside <= ({other} if state == 'one' else {other, 'own', 'open'}) and not any(v['inside'] for v in run[i:j]) and max(v['gap'] for v in run[i:j]) < wide and max(abs(v['ya'] - v['yb']) for v in run[i:j]) < .4:
                        for v in run[i:j]:
                            v['state'] = other
            for v in run:   # where a motorway branches off, it begins on the asphalt of the other one
                if self.on_road((v['p'] + v['q']) / 2, (v['ya'] + v['yb']) / 2, v['lines']):
                    v['state'] = 'open'
        return [r for r in out if len(r) > 1]

    def mouths(self, run):
        """The points between the directions, with two more wherever a tunnel begins or ends: one just outside, one just inside."""
        def covered(line, s):
            r = self.road(line, s)
            return bool(r and r[2].covered)
        def mouth(line, s0, s1):   # how far along the tunnel begins or ends
            first, a, b = covered(line, s0), 0.0, 1.0
            if covered(line, s1) == first:
                return None
            while (b - a) * abs(s1 - s0) > .004:
                c = (a + b) / 2
                a, b = (c, b) if covered(line, s0 + (s1 - s0) * c) == first else (a, c)
            return a, b
        for v, w in zip(run, list(run[1:]) + [None]):
            yield v
            if w is None or v[2] != w[2] or v[4] != w[4]:
                continue
            a, b = mouth(v[2], v[3], w[3]), mouth(v[4], v[5], w[5])
            if a or b:
                for k in (0, 1):
                    f, g = (a or b)[k], (b or a)[k]
                    yield v[0] + (w[0] - v[0]) * f, v[1] + (w[1] - v[1]) * g, v[2], v[3] + (w[3] - v[3]) * f, v[4], v[5] + (w[5] - v[5]) * g

    def middle(self, e, p):
        """The point in the middle of a road nearest to p."""
        a, b = (np.array(self.net.pos[k]) for k in (e.a, e.b))
        return a + (b - a) * min(1, max(0, float((p - a) @ (b - a) / ((b - a) @ (b - a)))))

    def on_road(self, c, y, but):
        """Whether a point is in a lane of a fast road. but: the two lines on its sides."""
        for i in self.net.near(*c):
            e = self.net.edges[i]
            halves, k = self.net.halves[e.way], i - self.net.ways[e.way][2]
            if halves and self.net.line_of.get(e.way) not in but:
                d, h = self.net.distance(e, *c)
                if d < min(halves[k], halves[k + 1]) - .1 and abs(h - y) < 1.5:
                    return True
        return False

    def crossed(self, c, y, fast, room, beside):
        """Whether another road at the same height goes through here, from one direction to the other."""
        net = self.net
        u = net.direction(beside)
        for i in net.near(*c):
            e = net.edges[i]
            v = net.direction(e)
            if e.way in fast or abs(u[0] * v[0] + u[1] * v[1]) > .85:
                continue
            d, h = net.distance(e, *c)
            if abs(h - y) < 1.5 and d < e.half + .4 + room * .5:
                return True
        return False

    def between(self):
        """Pieces of road that close the narrow strips on decks, ramps and in cuttings, for RoadSheets."""
        out = []
        for run in self.barrier:
            for a, b in zip(run, run[1:]):
                if a['state'] != 'one' or b['state'] != 'one':
                    continue
                if not any(abs(v[k]) > 0 for v in (a, b) for k in ('ha', 'hb')):
                    continue
                e = max((a['ea'], a['eb'], b['ea'], b['eb']), key=lambda e: (e.open, min(self.net.h[e.a], self.net.h[e.b]) < 0))
                over = lambda v, k, l: tuple((v[k] + (v[k] - v[l]) / v['gap'] * LAP).tolist())   # onto both roads
                ring = [over(a, 'p', 'q'), over(a, 'q', 'p'), over(b, 'q', 'p'), over(b, 'p', 'q')]
                mid = lambda v: tuple(((v['p'] + v['q']) / 2).tolist())
                if area(ring) < 0:
                    ring.reverse()
                # where the strip has hardly any width, its corners can be in the wrong order: then it becomes two triangles
                bent = any(area([ring[k - 1], ring[k], ring[(k + 1) % 4]]) < .01 for k in range(4))
                for piece in ([ring[:3], [ring[0], *ring[2:]]] if bent else [ring]):
                    if area(piece) < 0:
                        piece = piece[::-1]
                    if area(piece) < .02:
                        continue
                    out.append((piece, e.way, mid(a), mid(b), (a['ya'] + a['yb']) / 2, (b['ya'] + b['yb']) / 2, e))
        return out

    def ground(self):
        """What is painted on the ground: (triangles, colour)."""
        green, grey = [], []
        for run in self.barrier:
            for a, b in zip(run, run[1:]):
                if 'open' in (a['state'], b['state']) or max(a['ha'], a['hb'], b['ha'], b['hb']) > (6 if a['gap'] > GRASS_FROM else .5):
                    continue
                p, q, r, s = (tuple(v.tolist()) for v in (a['p'], a['q'], b['q'], b['p']))
                (green if a['gap'] + b['gap'] > 2 * GRASS_FROM else grey).extend([(p, q, r), (p, r, s)])
        return [(green, GRASS), (grey, GRAVEL)]

    def build(self, terrain, guards):
        """Barriers and railings: triangles, and the walls that stop a car. guards: the barriers that raised roads
        already have along their edges, x0, z0, x1, z1, bottom, top."""
        out, solid, length, cells = [], [], defaultdict(float), defaultdict(list)
        for g in guards:
            for cx in range(int((min(g[0], g[2]) - 1) // 8), int((max(g[0], g[2]) + 1) // 8) + 1):
                for cz in range(int((min(g[1], g[3]) - 1) // 8), int((max(g[1], g[3]) + 1) // 8) + 1):
                    cells[cx, cz].append(g)
        def guarded(p, y):
            for x0, z0, x1, z1, low, high in cells.get((p[0] // 8, p[1] // 8), ()):
                dx, dz = x1 - x0, z1 - z0
                t = min(1, max(0, ((p[0] - x0) * dx + (p[1] - z0) * dz) / max(1e-9, dx * dx + dz * dz)))
                if math.hypot(p[0] - x0 - dx * t, p[1] - z0 - dz * t) < .35 and low - .5 < y < high:
                    return True
            return False
        def quad(a, b, c, d, colour, light=255):
            out.extend([((a, b, c), colour, light), ((a, c, d), colour, light)])
        def height(p, y, h):   # the road, or the ground beside a road that lies on it
            return y if h > .02 else terrain.at(*p)
        def low(p, y, h):
            return y if abs(h) > .02 else terrain.at(*p)
        def concrete(points, light):
            points = [p for p, q in zip(points, [None] + points) if q is None or math.dist(p, q) > .05]
            if len(points) < 2:
                return
            points = thin(points, .04, 14.0)
            rings = []
            for i, (x, y, z) in enumerate(points):
                (ax, _, az), (bx, _, bz) = points[max(0, i - 1)], points[min(len(points) - 1, i + 1)]
                l = math.hypot(bx - ax, bz - az)
                nx, nz = -(bz - az) / l, (bx - ax) / l
                rings.append([(x + nx * w, y + h, z + nz * w) for w, h in ((FOOT, -.3), (FOOT, .1), (TOP, HIGH), (-TOP, HIGH), (-FOOT, .1), (-FOOT, -.3))])
            for r, s in zip(rings, rings[1:]):
                for k in range(5):
                    quad(r[k], s[k], s[k + 1], r[k + 1], CONCRETE, light)
                for k, l in ((1, 0), (4, 1)):
                    solid.append((r[k][0], r[k][2], s[k][0], s[k][2], min(r[k][1], s[k][1]) - .6, max(r[k][1], s[k][1]) + 1.6))
            for r, turn in ((rings[0], 1), (rings[-1], -1)):
                quad(*(r[1:5][::turn]), CONCRETE, light)
                solid.append((r[1][0], r[1][2], r[4][0], r[4][2], r[1][1] - .6, r[1][1] + 1.6))
        def railing(points):
            points = thin(points, .05, 12.0)
            walked, since = 0.0, POST / 2
            for (x0, y0, z0), (x1, y1, z1) in zip(points, points[1:]):
                l = math.hypot(x1 - x0, z1 - z0)
                ux, uz = (x1 - x0) / l, (z1 - z0) / l
                ring = [[(x - uz * w, y + h, z + ux * w) for w, h in ((RAIL, RAIL_LOW), (RAIL, RAIL_HIGH), (-RAIL, RAIL_HIGH), (-RAIL, RAIL_LOW))] for x, y, z in ((x0, y0, z0), (x1, y1, z1))]
                for k in range(3):
                    quad(ring[0][k], ring[1][k], ring[1][k + 1], ring[0][k + 1], STEEL)
                solid.append((x0, z0, x1, z1, min(y0, y1) - .6, max(y0, y1) + 1.6))
                while since < l:
                    x, y, z = x0 + ux * since, y0 + (y1 - y0) * since / l, z0 + uz * since
                    for ax, az in ((ux, uz), (-uz, ux)):   # two flat pieces crosswise, seen from both sides
                        a, b = (x - ax * .06, z - az * .06), (x + ax * .06, z + az * .06)
                        for a, b in ((a, b), (b, a)):
                            quad((a[0], y - .3, a[1]), (b[0], y - .3, b[1]), (b[0], y + RAIL_LOW + .05, b[1]), (a[0], y + RAIL_LOW + .05, a[1]), POSTS)
                    since += POST
                since -= l
        for run in self.barrier:
            for state in ('one', 'two'):
                for i, j in stretches([v['state'] in KINDS[state] for v in run]):
                    # the barrier goes on to where the next kind begins
                    if state == 'one':
                        i -= i > 0 and run[i - 1]['state'] in KINDS['two']
                        j += j < len(run) and run[j]['state'] in KINDS['two']
                    some = run[i:j]
                    if len(some) < 2:
                        continue
                    if state == 'one':
                        line = [((v['p'] + v['q'])[0] / 2, low((v['p'] + v['q']) / 2, (v['ya'] + v['yb']) / 2, abs(v['ha']) + abs(v['hb'])), (v['p'] + v['q'])[1] / 2) for v in some]
                        for a, b in stretches([not v['inside'] for v in some]):
                            if b - a > 1:
                                concrete(line[a:b], OUTSIDE)
                        for a, b in stretches([v['inside'] for v in some]):   # it goes on into short tunnels
                            if b - a > 1:
                                concrete(line[a:b], INSIDE)
                        length['concrete'] += sum(map(math.dist, line, line[1:]))
                        continue
                    for near, far, y, h in (('p', 'q', 'ya', 'ha'), ('q', 'p', 'yb', 'hb')):
                        line, free = [], []   # at the edge of a raised road there may already be a barrier
                        for v, w in zip(some, some[1:] + some[-1:]):
                            for k in range(PARTS if w is not v else 1):
                                t = k / PARTS
                                p, q, up, above = (v[m] + (w[m] - v[m]) * t for m in (near, far, y, h))
                                c = p + (q - p) * min(.45, OFF / max(.1, math.dist(p, q)))
                                line.append((c[0], height(c, up, above), c[1]))
                                free.append(not guarded(p, up))
                        for a, b in stretches(free):
                            a, b = max(0, a - 1), min(len(line), b + 1)
                            if b - a > 2:
                                railing(line[a:b])
                                length['railings'] += 5 / PARTS * (b - a - 1)
        return out, solid, dict(length)

    # ------------------------------------------------------------------ lines
    def paint(self, special):
        """Painted lines: strips on the ground (triangles from above), and on raised roads (corners x, z, y, and
        whether they are in a tunnel). special: for each edge, whether it is not on the ground."""
        net, flat, raised = self.net, [], []
        rank = {}   # lines of a more important road go on where two run into each other
        order = sorted(range(len(net.lines)), key=lambda n: (not net.lines[n].main, -net.lines[n].long))
        for r, n in enumerate(order):
            rank[n] = r
        line_of = net.line_of
        def cover(x, z, y, n):
            """What is there besides line n: 2 a more important road or a street, 1 a slip road, 0 nothing."""
            best = 0
            for i in net.near(x, z):
                e = net.edges[i]
                m = line_of.get(e.way)
                if m == n:
                    continue
                d, h = net.distance(e, x, z)
                if d < e.half - .3 and abs(h - y) < 1.5:
                    if m is None:
                        if e.kind == 'service':
                            continue
                        return 2
                    best = max(best, 2 if rank[m] < rank[n] else 1)
            return best
        for w, half in enumerate(net.halves):
            if not half:
                continue
            line, info, first = net.ways[w]
            n, many, pos = line_of[w], net.lanes_at[w], [np.array(net.pos[a]) for a in line]
            room = EDGE_LINK - .25 if info[1] else EDGE
            d = [(b - a) / max(1e-9, math.dist(a, b)) for a, b in zip(pos, pos[1:])]
            aside = []
            for i in range(len(pos)):
                u = self.heading(line[i], n, d[max(0, i - 1)] if i == len(pos) - 1 else d[i], d[i - 1] if i else None)
                aside.append(u)
            walked = 0.0
            for i, u in enumerate(d):
                e, long = net.edges[first + i], math.dist(pos[i], pos[i + 1])
                ya, yb = net.y[line[i]], net.y[line[i + 1]]
                def put(s, t, oa, ob, wide):
                    """A strip from s to t (0 to 1), at offsets oa and ob from the middle at both ends of the edge."""
                    ring = []
                    for v, k in ((s, -1), (t, -1), (t, 1), (s, 1)):
                        o = oa + (ob - oa) * v + k * wide
                        c = pos[i] + (pos[i + 1] - pos[i]) * v + (aside[i] + (aside[i + 1] - aside[i]) * v) * o
                        ring.append((float(c[0]), float(c[1]), ya + (yb - ya) * v))
                    if special[first + i]:
                        raised.append((ring, e.covered))
                    else:
                        r = [q[:2] for q in ring]
                        flat.extend([(r[0], r[1], r[2]), (r[0], r[2], r[3])])
                def spot(t, oa, ob):
                    c = pos[i] + (pos[i + 1] - pos[i]) * t + (aside[i] + (aside[i + 1] - aside[i]) * t) * (oa + (ob - oa) * t)
                    return cover(float(c[0]), float(c[1]), ya + (yb - ya) * t, n)
                parts = max(1, round(long / STEP))
                for side in (-1, 1):
                    oa, ob = side * (half[i] - room), side * (half[i + 1] - room)
                    kinds = [spot((k + .5) / parts, oa, ob) for k in range(parts)]
                    k = 0
                    while k < parts:
                        j = k
                        while j < parts and kinds[j] == kinds[k]:
                            j += 1
                        if kinds[k] == 0:
                            put(k / parts, j / parts, oa, ob, LINE)
                        elif kinds[k] == 1:
                            for s, t in dashes(walked + long * k / parts, walked + long * j / parts, SHORT / 2, SHORT):
                                put((s - walked) / long, (t - walked) / long, oa, ob, WIDE)
                        k = j
                lanes = many[i]
                for k in range(1, lanes):
                    oa, ob = ((k / lanes - .5) * 2 * (half[m] - (EDGE_LINK if info[1] else EDGE)) for m in (i, i + 1))
                    for s, t in dashes(walked, walked + long, DASH, EVERY):
                        s, t = (s - walked) / long, (t - walked) / long
                        if spot((s + t) / 2, oa, ob) < 2:
                            put(s, t, oa, ob, LINE)
                walked += long
        return flat, raised

    def heading(self, node, n, u, before):
        """Sideways vector at a point, so that lines meet without a gap. It also looks at the next way of the line."""
        net = self.net
        if before is None or u is before:
            at, nodes, _ = self.at[n]
            k = [i for i, a in enumerate(nodes) if a == node] if len(nodes) < 40 else np.flatnonzero(self.numbers(n) == node).tolist()
            if k:
                i, j = min(k), max(k)
                a, b = nodes[i - 1] if i > 0 else None, nodes[j + 1] if j + 1 < len(nodes) else None
                p = np.array(net.pos[node])
                if a is not None and b is not None and at[j + 1] - at[i - 1] < 80:
                    va, vb = p - net.pos[a], np.array(net.pos[b]) - p
                    la, lb = math.hypot(*va), math.hypot(*vb)
                    if la > 1e-6 and lb > 1e-6:
                        before, u = va / la, vb / lb
        if before is None:
            before = u
        m = before + u
        l = math.hypot(*m)
        if l < .5:
            m, l = u, 1.0
        m = m / l
        k = min(1.5, 1 / max(.3, float(m @ u)))
        return np.array([-m[1], m[0]]) * k

    def numbers(self, n):
        if not hasattr(self, 'node_numbers'):
            self.node_numbers = {}
        if n not in self.node_numbers:
            self.node_numbers[n] = np.array(self.at[n][1])
        return self.node_numbers[n]


def dashes(a, b, long, every):
    """Parts of a row of dashes between two distances."""
    k = math.floor(a / every)
    while k * every < b:
        s, t = max(a, k * every), min(b, k * every + long)
        if t - s > .3:
            yield s, t
        k += 1


def stretches(flags):
    edge = np.flatnonzero(np.diff(np.r_[False, flags, False].astype(int)))
    return list(zip(edge[::2].tolist(), edge[1::2].tolist()))


def area(ring):
    return sum(a[0] * b[1] - a[1] * b[0] for a, b in zip(ring, ring[1:] + ring[:1])) / 2


def thin(points, sag, longest):
    """Without the points that a straight piece passes this closely."""
    p, out, i = np.array(points, float), [0], 0
    while i < len(p) - 1:
        j = i + 1
        while j < len(p) - 1 and np.hypot(*(p[j + 1] - p[i])[[0, 2]]) <= longest:
            t = np.arange(1, j + 1 - i)[:, None] / (j + 1 - i)
            if np.abs(p[i] + (p[j + 1] - p[i]) * t - p[i + 1:j + 1]).max() > sag:
                break
            j += 1
        out.append(j)
        i = j
    return [tuple(p[k].tolist()) for k in out]
