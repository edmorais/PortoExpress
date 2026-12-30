"""Ledges: places where a street climbs as steeply as a bank within a few metres.

The ground has one height every ten metres. Where a street ends below a cliff, or passes close to one, the slope of the cliff
reaches into the street, and a car bumps into it or takes off. Streets that end there end a few metres sooner. Elsewhere the
few points of the ground around such a place move, so that the street carries on as it does before and after it, and
all other streets keep their height.
"""
import math
from collections import defaultdict
import numpy as np
from limits import Limit

STEEP, CREST = .3, .24        # slopes that are mended, along a street and at a dead end ...
LENGTH = 1.5                  # ... over this many metres,
WHEELS = 1.5                  # in the middle, and this far to both sides
ENOUGH, AIM = .27, .16        # this is good enough, and what the ground is asked for
SHORTER, LEFT = 8.0, .5       # a street that ends at a cliff may end this many metres sooner, as long as this much is left of its last piece
LITTLE, WORTH = 2.0, .05      # the ground is tried first, if it moves no more than this many metres. It only moves if a slope gets less steep by at least this
ASIDE, CURVE = 1.0, 6.0       # then a street moves away from the cliff, by up to this many metres, in a curve that begins this far away
SPACING = 1.5        # metres between the places along the streets that are looked at
REACHES = (12, 18, 26, 36, 50)   # metres along the street that may change. The shortest one that is enough is taken
RAMPS = 90.0         # this close to a bridge or a tunnel along the streets, the ramps decide how steep they are
MOUTH, STEEP_MOUTH = 8.0, .4   # except for the last piece of a tunnel, up to this long, where its ramp is nearly out of the ground
SMOOTH, EVEN, FIRM, GENTLE, KEEP = 2.0, .5, 3.0, 2.0, .006   # how much smooth streets, streets level from side to side, other streets, gentle slopes and the old ground count
UPHILL = .11         # above the end of a tunnel the ground rises this steeply into the hill, so that the ramp below it is even
LOW, RAISED = .6, .3   # metres: an end of a street is not raised by less than the first. Next to a road raised by more than the second, it ends sooner
# Corners between a cliff and a house, where only one place is clear of both: where they are, and where they belong
CORNERS = {(2346.9, 2634.1): (2346.8, 2633.9), (2343.2, 2637.3): (2342.8, 2636.9), (2339.3, 2640.4): (2338.7, 2639.95)}   # Rua de Cabo Simão


class Streets:
    def __init__(self, net):
        self.net, self.links = net, defaultdict(list)
        for i, e in enumerate(net.edges):
            self.links[e.a].append(i); self.links[e.b].append(i)
        self.usable = [not (e.bridge or e.tunnel) for e in net.edges]
        busy = {a for e in net.edges if e.bridge or e.tunnel for a in (e.a, e.b)}
        self.ramps = self.around(dict.fromkeys(busy, 0.0), RAMPS)
        self.mouths = {i for i, e in enumerate(net.edges) if e.tunnel and self.length(i) <= MOUTH and any(any(self.usable[j] for j in self.links[a]) for a in (e.a, e.b))}
        self.limit = Limit()

    def length(self, i):
        e = self.net.edges[i]
        return max(.01, math.dist(self.net.pos[e.a], self.net.pos[e.b]))

    def around(self, far, reach):
        """Points within so many metres along the streets, and how far they are. far: where to begin."""
        far, todo = dict(far), list(far)
        while todo:
            a = todo.pop()
            for i in self.links[a]:
                if self.usable[i]:
                    e = self.net.edges[i]
                    b, d = e.b if e.a == a else e.a, far[a] + self.length(i)
                    if d < reach and d < far.get(b, 1e9):
                        far[b] = d
                        todo.append(b)
        return far

    def line(self, i, step):
        """Places along a piece of street: x, z, its direction dx, dz, and how far along they are."""
        e = self.net.edges[i]
        (x0, z0), (x1, z1), d = self.net.pos[e.a], self.net.pos[e.b], self.length(i)
        s = np.linspace(0, d, max(1, math.ceil(d / step)) + 1)
        return x0 + (x1 - x0) * s / d, z0 + (z1 - z0) * s / d, (x1 - x0) / d, (z1 - z0) / d, s

    def slopes(self, terrain, i):
        """The slope along a piece of street over LENGTH metres, at its steepest from side to side, and where."""
        e = self.net.edges[i]
        x, z, dx, dz, s = self.line(i, .5)
        k = max(1, min(len(s) - 1, round(LENGTH / (s[1] - s[0]))))
        g = [np.abs(y[k:] - y[:-k]) / (s[k] - s[0]) for o in (-min(e.half, WHEELS), 0, min(e.half, WHEELS)) for y in (terrain.many(x - dz * o, z + dx * o),)]
        return np.max(g, 0), s[:-k] + s[k] / 2

    def slope(self, terrain, i):
        return float(self.slopes(terrain, i)[0].max())

    def steep(self, terrain):
        """Pieces of street that are too steep, the steepest first: slope, number, place."""
        out = []
        for i, e in enumerate(self.net.edges):
            if e.kind == 'service' or self.length(i) < 1 or not (i in self.mouths or self.usable[i] and not (e.a in self.ramps and e.b in self.ramps)):
                continue
            g, s = self.slopes(terrain, i)
            dead = 1 in (len(self.links[e.a]), len(self.links[e.b]))
            if g.max() > (STEEP_MOUTH if i in self.mouths else CREST if dead else STEEP):
                x, z, dx, dz, _ = self.line(i, 1e9)
                spot = float(x[0] + dx * s[g.argmax()]), float(z[0] + dz * s[g.argmax()])
                if self.limit.inside(*spot):
                    out.append((float(g.max()), i, spot))
        return sorted(out, reverse=True)


def mend(net, terrain):
    """Changes the ends of streets, and the ground. Returns what was done: (place, slope before, slope after, what)."""
    streets, report, placed = Streets(net), [], set()
    for old, new in CORNERS.items():
        near = [a for a in {a for i in net.near(*old) for a in (net.edges[i].a, net.edges[i].b)} if math.dist(net.pos[a], old) < .5]
        for a in near:
            net.pos[a] = new
        placed.update(near)
        report.append((old, 0, 0, 'moved by hand' if near else 'NOT FOUND: see CORNERS in ledges.py'))
    for g, i, spot in streets.steep(terrain):
        if streets.slope(terrain, i) <= CREST or placed & {net.edges[i].a, net.edges[i].b}:
            continue   # mended together with one beside it, or by hand
        cut = shorten(streets, terrain, i)
        if cut:
            report.append((spot, g, streets.slope(terrain, i), f'ends {cut:.1f} m sooner'))
            continue
        done = ease(streets, terrain, i, spot, LITTLE)
        if not done:
            aside = step_aside(streets, terrain, i)
            done = (streets.slope(terrain, i), f'moved {aside:.1f} m aside') if aside else ease(streets, terrain, i, spot)
        report.append((spot, g, *done))
        if i in streets.mouths:
            slide_point(streets, terrain, i)
    return report


def slide_point(streets, terrain, i):
    """Near its end, the floor of a tunnel follows the ground above it, at a depth that changes evenly from one point to the next.
    So the point behind the last piece i moves to where the ground begins to rise, and the floor gets no dip."""
    net, e = streets.net, streets.net.edges[i]
    a = next(a for a in (e.a, e.b) if not any(streets.usable[j] for j in streets.links[a]))
    if len(streets.links[a]) != 2:
        return
    j = next(j for j in streets.links[a] if j != i)
    b = net.edges[j].a + net.edges[j].b - a
    if len(streets.links[b]) != 2 or not net.edges[j].tunnel:
        return
    (x0, z0), (x1, z1), k = net.pos[b], net.pos[a], np.linspace(0, 1, 41)
    y = terrain.many(x0 + (x1 - x0) * k, z0 + (z1 - z0) * k)
    n = np.abs(y - y[0] - (y[-1] - y[0]) * k)[:-4].argmax()   # where the ground is farthest from an even slope
    net.pos[b] = (x0 + (x1 - x0) * float(k[n]), z0 + (z1 - z0) * float(k[n]))


def shorten(streets, terrain, i):
    """Ends a dead end sooner, if that is enough. Returns by how much."""
    net, e = streets.net, streets.net.edges[i]
    for a, b in ((e.a, e.b), (e.b, e.a)):
        if len(streets.links[a]) == 1:
            old, d = net.pos[a], streets.length(i)
            (x0, z0), (x1, z1) = old, net.pos[b]
            for cut in np.arange(.5, min(SHORTER, d - LEFT) + .01, .5):
                net.pos[a] = (x0 + (x1 - x0) * cut / d, z0 + (z1 - z0) * cut / d)
                if streets.slope(terrain, i) <= AIM:
                    return float(cut)
            net.pos[a] = old
    return 0


def step_aside(streets, terrain, i):
    """Moves a piece of street away from a cliff beside it, in a gentle curve, if that is enough. Returns by how much."""
    net, e = streets.net, streets.net.edges[i]
    near = {a: streets.around({a: 0.0}, CURVE) for a in (e.a, e.b)}
    old = {b: net.pos[b] for far in near.values() for b in far}
    for much in np.arange(.5, ASIDE + .01, .25):
        for far in near.values():
            if any(len(streets.links[b]) != 2 for b in far):
                continue   # junctions stay where they are: passages through houses begin there, for example
            pieces = {j for b in far for j in streets.links[b]}
            was = {j: streets.slope(terrain, j) for j in pieces}
            for turn in np.arange(16) * math.pi / 8:
                for b, d in far.items():
                    w = much * (1 + math.cos(math.pi * d / CURVE)) / 2
                    net.pos[b] = (old[b][0] + w * math.cos(turn), old[b][1] + w * math.sin(turn))
                if streets.slope(terrain, i) <= ENOUGH and all(streets.slope(terrain, j) <= max(ENOUGH, was[j] + .01) for j in pieces):
                    return float(much)
                for b in far:
                    net.pos[b] = old[b]
    return 0


def ease(streets, terrain, i, spot, most=None):
    """Moves the points of the ground around a place. Returns the slope there now, and what was done. most: does nothing
    unless that is enough, and moves no point by more than this."""
    net, h, best = streets.net, terrain.h, None
    e, flat = net.edges[i], h.ravel()
    begin = {a: math.dist(net.pos[a], spot) for a in (e.a, e.b)}
    def spread(x, z):   # what each place owes to the points of the ground
        k, w = terrain.corners(np.atleast_1d(x), np.atleast_1d(z))
        return [dict(zip(a.tolist(), b.tolist())) for a, b in zip(k, w)]
    terrace = getattr(terrain, 'terrace', None)
    for reach in REACHES:
        near = streets.around(begin, reach + 30)
        own = {j for a in near for j in streets.links[a] if streets.usable[j] and net.edges[j].a in near and net.edges[j].b in near} | {i}
        rows, slopes, free, joints = [], [], set(), defaultdict(list)
        for j in own:
            f = net.edges[j]
            x, z, dx, dz, s = streets.line(j, SPACING)
            middle, close, step = spread(x, z), np.hypot(x - spot[0], z - spot[1]) < reach, s[1] - s[0]
            for o, much in ((side * o, w) for side in (-1, 1) for o, w in ((f.half * .5, 1), (f.half, 1), (f.half + 1.6, .5))):
                for c, p, m in zip(close, spread(x - dz * o, z + dx * o), middle):
                    rows.append((EVEN * much, ((p, 1), (m, -1)), None))
                    if c:
                        free.update(p, m)
            slopes += [(p, q, step) for p, q in zip(middle, middle[1:])]
            rows += [(SMOOTH, ((p, 1 / step), (q, -2 / step), (r, 1 / step)), None) for p, q, r in zip(middle, middle[1:], middle[2:])]
            joints[f.a].append((middle[0], middle[1], step, (dx, dz))); joints[f.b].append((middle[-1], middle[-2], step, (-dx, -dz)))
        if i in streets.mouths:
            x, z, _, _, s = streets.line(i, SPACING)
            middle, way = spread(x, z), 1 if any(streets.usable[j] for j in streets.links[e.a]) else -1
            rows += [(3 * GENTLE, ((q, way / s[1]), (p, -way / s[1])), UPHILL) for p, q in zip(middle, middle[1:])]
        for ways in joints.values():   # and smoothly from one piece to the next
            for n, (p, q, d, (dx, dz)) in enumerate(ways):
                for _, r, d2, (ex, ez) in ways[:n]:
                    if dx * ex + dz * ez < -.5:
                        rows.append((SMOOTH, ((q, 1 / d), (p, -1 / d - 1 / d2), (r, 1 / d2)), None))
        if terrace is not None:   # the ground there is hidden, and has to stay so
            free = {p for p in free if not np.isfinite(terrace.at(*[[v] for v in (terrain.x0 + p % terrain.cols * terrain.grid, terrain.z0 + p // terrain.cols * terrain.grid)])).any()}
        points = sorted(free)
        px, pz = terrain.x0 + np.array(points) % terrain.cols * terrain.grid, terrain.z0 + np.array(points) // terrain.cols * terrain.grid
        others = {j for x, z in zip(px, pz) for dx in (-15, 0, 15) for dz in (-15, 0, 15) for j in net.near(x + dx, z + dz)} - own
        beside = set()
        for j in others:
            f = net.edges[j]
            x, z, dx, dz, _ = streets.line(j, SPACING)
            for o in (-f.half, 0, f.half):
                for p in spread(x - dz * o, z + dx * o):
                    if not free.isdisjoint(p) and not f.bridge and not f.tunnel:
                        rows.append((FIRM * (.3 if f.kind == 'service' else 1), ((p, 1),), sum(w * flat[k] for k, w in p.items())))
                        beside.add(j)
        place = {p: n for n, p in enumerate(points)}
        def lines(rows):
            A, b = [], []
            for weight, parts, target in rows:
                row, rest = np.zeros(len(points)), target or 0.0
                for p, much in parts:
                    for k, w in p.items():
                        if k in place:
                            row[place[k]] += w * much
                        else:
                            rest -= w * much * flat[k]
                if row.any():
                    A.append(row * weight); b.append(rest * weight)
            return A, b
        A, b = lines(rows)
        A += list(np.eye(len(points)) * KEEP); b += list(flat[points] * KEEP)
        new, more = flat[points], []
        for _ in range(6):   # slopes that are still too steep count more and more
            C, d = lines(more)
            new = np.maximum(np.linalg.lstsq(np.array(A + C), np.array(b + d), rcond=None)[0], 0)
            at = lambda p: sum(w * (new[place[k]] if k in place else flat[k]) for k, w in p.items())
            for p, q, step in slopes:
                g = (at(q) - at(p)) / step
                if abs(g) > AIM + .02 and not (free.isdisjoint(p) and free.isdisjoint(q)):
                    more.append((GENTLE, ((q, 1 / step), (p, -1 / step)), math.copysign(AIM, g)))
        change = h.copy(); change.ravel()[points] = new
        change = (change / .02).round() * .02
        watch = [j for j in own | beside if any(not free.isdisjoint(p) for p in spread(*streets.line(j, SPACING)[:2]))]
        was = {j: streets.slope(terrain, j) for j in watch}
        terrain.use(change, terrain.grid)
        now = {j: streets.slope(terrain, j) for j in watch}
        terrain.use(h, terrain.grid)
        worse = [now[j] for j in watch if now[j] > max(was[j] + .03, ENOUGH)]
        worst, moved = max([now[i]] + worse), float(np.abs(new - flat[points]).max())
        if most and moved > most:
            continue
        if best is None or worst < best[0] - .02:
            best = (worst, reach, moved, change, was[i])
        if worst <= ENOUGH:
            break
    if most and (best is None or best[0] > ENOUGH):
        return None
    worst, reach, moved, change, was = best
    if worst > was - WORTH:
        return was, 'left as it is'
    terrain.use(change, terrain.grid)
    return worst, f'ground moved by up to {moved:.1f} m, within {reach} m'


def settle_ends(net):
    """Once the heights of all roads are known: dead ends are not raised a little for nothing, and those that run into the
    side of a raised road end before it. Returns how many of each."""
    links, low, sooner = defaultdict(list), 0, 0
    for i, e in enumerate(net.edges):
        links[e.a].append(i); links[e.b].append(i)
    for a, own in links.items():
        e = net.edges[own[0]]
        if len(own) > 1 or e.bridge or e.tunnel or e.kind == 'service':
            continue
        b = e.b if e.a == a else e.a
        if 0 < net.h[a] < LOW and net.h[b] == 0:
            net.h[a] = 0.0
            low += 1
        if net.h[a] or net.h[b]:
            continue
        d = math.dist(net.pos[a], net.pos[b])
        (x0, z0), (x1, z1) = net.pos[a], net.pos[b]
        def blocked(cut):
            x, z = x0 + (x1 - x0) * cut / d, z0 + (z1 - z0) * cut / d
            for j in net.near(x, z):
                f = net.edges[j]
                if j not in own and min(net.h[f.a], net.h[f.b]) > RAISED:
                    away, y = net.distance(f, x, z)
                    if away < f.full + .5 * e.half and y - net.terrain.at(x, z) < 2.5:
                        return True
            return False
        if blocked(0):
            cut = next((c for c in np.arange(.5, min(SHORTER, d - .5), .5) if not blocked(c)), d - .5)
            net.pos[a] = (x0 + (x1 - x0) * cut / d, z0 + (z1 - z0) * cut / d)
            net.floor[a] = net.terrain.at(*net.pos[a])
            sooner += 1
    return low, sooner
