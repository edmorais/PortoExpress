"""Turns raised roads into decks, banks, barriers and pillars, plus the walls the car can hit."""
import math
from river_bridges import build_bridges
from road_network import SHOULDER

DECK = 1.0            # thickness of a bridge deck
BARRIER = .85         # height of the side barriers
EDGE_FROM = .6        # roads higher than this get barriers
PILLAR_EVERY = 26.0
LONG_SPAN = 95.0      # distance between the piers of other high bridges in the river
CORNER = 1.0          # extra room between a barrier and a road that turns off
CLEAR = 1.9           # no barrier stands closer than this to the middle of another road
CONCRETE, SHADE, BANK, KERB, DASH = '#b5aea2', '#8a847a', '#a3988a', '#b3a897', '#d9d4c8'


class RaisedRoads:
    def __init__(self, net, road_colours):
        self.net, self.colours = net, road_colours
        self.triangles = []   # ((x, y, z) * 3, colour)
        self.walls = []       # x0, z0, x1, z1, bottom, top
        self.pillars = 0
        self.spans = self.bridges()
        for wi, (line, info, first) in enumerate(net.ways):
            self.build(wi, line, info, first)

    def bridges(self):
        return build_bridges(self)

    def quad(self, a, b, c, d, colour):
        self.triangles += [((a, b, c), colour), ((a, c, d), colour)]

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

    def covered(self, way, x, z, y, along):
        """True if another road surface at about this height reaches the point. Along a road that turns
        off, a little more room is left, so that cars can cut the corner."""
        net = self.net
        for i in net.near(x, z):
            f = net.edges[i]
            if f.way == way:
                continue
            d, hf = net.distance(f, x, z)
            if d < f.full + CORNER and abs(hf - y) < 1.2:
                if d < f.full:
                    return True
                (ax, az), (dx, dz) = net.pos[f.a], net.direction(f)
                t = (x - ax) * dx + (z - az) * dz
                if 0 < t < math.dist(net.pos[f.a], net.pos[f.b]) and abs(dx * along[0] + dz * along[1]) < .95:
                    return True
        return False

    def in_the_way(self, own, a, b, opened):
        """True if a barrier or bank from a to b would block the middle of another road."""
        net = self.net
        for t in (0, .125, .25, .375, .5, .625, .75, .875, 1):
            x, y, z = (a[m] + (b[m] - a[m]) * t for m in range(3))
            for i in net.near(x, z):
                if abs(i - own) < 4 and net.edges[i].way == net.edges[own].way:
                    continue
                d, h = net.distance(net.edges[i], x, z)
                if d < CLEAR and h + .3 < y + BARRIER and h + 1.7 > (y - DECK if opened else net.terrain.at(x, z)):
                    return True
        return False

    def frame(self, line, first):
        """Shape of a way: its points, heights, directions, and a function for points beside it."""
        net, n = self.net, len(line)
        pos, y = [net.pos[a] for a in line], [net.y[a] for a in line]
        dirs = []
        for p, q in zip(pos, pos[1:]):
            d = math.dist(p, q)
            dirs.append(((q[0] - p[0]) / d, (q[1] - p[1]) / d))
        back = self.onward(line[0], first, (-dirs[0][0], -dirs[0][1]))
        ahead = self.onward(line[-1], first + n - 2, dirs[-1])
        side = []   # sideways vector at every point, long enough to keep the width constant in bends
        for i in range(n):
            a = dirs[i - 1] if i else (-back[0], -back[1])
            b = dirs[i] if i < n - 1 else ahead
            mx, mz = -(a[1] + b[1]), a[0] + b[0]
            m = math.hypot(mx, mz)
            own = dirs[min(i, n - 2)]
            if m < .3:
                side.append((-own[1], own[0]))
            else:
                k = min(1.8, 1 / max(.4, (mx * -own[1] + mz * own[0]) / m))
                side.append((mx / m * k, mz / m * k))
        known = {}
        def at(i, off, up=0.0):
            x, z = pos[i][0] + side[i][0] * off, pos[i][1] + side[i][1] * off
            if (i, off) not in known:
                known[i, off] = net.blended(x, z, y[i])
            return (x, known[i, off] + up, z)
        return pos, y, dirs, at

    def build(self, way, line, info, first):
        net, n = self.net, len(line)
        up = [net.raised(net.edges[first + i]) for i in range(n - 1)]
        if not any(up):
            return
        kind, link, half, _, _, _, lanes, _ = info
        full = max(net.edges[first + i].full for i in range(n - 1) if up[i])
        h = [net.h[a] for a in line]   # above the ground
        pos, y, dirs, at = self.frame(line, first)
        i = 0
        while i < n - 1:
            if not up[i]:
                i += 1
                continue
            j = self.stretch(line, pos, h, y, dirs, up, first, i)
            self.surface(at, i, j, kind, half, full)
            for m in (i, j):   # straight out of a cutting: closes the small step between the two surfaces
                if any(net.sunken(net.edges[e]) for e in net.links[line[m]]):
                    self.quad(at(m, -half), at(m, half), at(m, half, -.5), at(m, -half, -.5), self.colours[kind])
            for s in (-1, 1):
                self.edge(way, at, h, y, i, j, s, full, first)
            if net.edges[first + i].open and max(h[i], h[j]) > DECK:
                self.quad(at(i, -full, -DECK), at(j, -full, -DECK), at(j, full, -DECK), at(i, full, -DECK), SHADE)
            i = j
        self.lines(pos, y, dirs, up, kind, link, lanes, half)
        self.supports(pos, h, y, dirs, first, full)

    def stretch(self, line, pos, h, y, dirs, up, first, i):
        """Furthest point that can be joined to point i with one straight, evenly sloping piece."""
        net, j, n = self.net, i + 1, len(line)
        opened = net.edges[first + i].open
        while j < n - 1 and up[j] and net.edges[first + j].open == opened and len(net.links[line[j]]) == 2:
            k = j + 1
            d = math.dist(pos[i], pos[k])
            if d > 26 or dirs[i][0] * dirs[j][0] + dirs[i][1] * dirs[j][1] < .9985:
                break
            if any(abs(y[i] + (y[k] - y[i]) * math.dist(pos[i], pos[m]) / d - y[m]) > .05 for m in range(i + 1, k)):
                break
            if min(h[i:k + 1]) < 3 and len({net.floor[a] for a in line[i:k + 1]}) > 1:
                break   # low ramps lean with the ground, so they need every point
            j = k
        return j

    def surface(self, at, i, j, kind, half, full):
        flat = min(half, full - SHOULDER)
        for a, b in ((-half, -flat), (-flat, flat), (flat, half)):
            if b > a:
                self.quad(at(i, a), at(j, a), at(j, b), at(i, b), self.colours[kind])
        if full > half:
            for a, b in ((-full, -half), (half, full)):
                self.quad(at(i, a, -.02), at(j, a, -.02), at(j, b, -.02), at(i, b, -.02), KERB)

    def edge(self, way, at, h, y, i, j, s, full, first):
        """Barrier and side face along one side, left out where another road joins."""
        opened = self.net.edges[first + i].open
        def wanted(k):
            if max(h[k], h[k + 1]) < EDGE_FROM:
                return False
            net = self.net
            a, b = at(k, s * full), at(k + 1, s * full)
            if self.in_the_way(first + k, a, b, opened):
                return False
            a, b = at(k, s * (full + .3)), at(k + 1, s * (full + .3))
            return not any(self.covered(way, a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t, (a[1] + b[1]) / 2, net.direction(net.edges[first + k])) for t in (.08, .5, .92))
        flags = [wanted(k) for k in range(i, j)] + [False]
        start = None
        def foot(m, off):
            p = at(m, off)
            return (p[0], p[1] - min(DECK, h[m]) if opened else self.net.terrain.bottom(p[0], p[2]) - .3, p[2])
        for k, ok in enumerate(flags, i):
            if ok and start is None:
                start = k
            if not ok and start is not None:
                a, b, start = start, k, None
                inner, outer = s * full, s * (full + .3)
                self.quad(at(a, inner), at(b, inner), at(b, inner, BARRIER), at(a, inner, BARRIER), CONCRETE)
                self.quad(at(a, inner, BARRIER), at(b, inner, BARRIER), at(b, outer, BARRIER), at(a, outer, BARRIER), CONCRETE)
                self.quad(at(a, outer, BARRIER), at(b, outer, BARRIER), foot(b, outer), foot(a, outer), CONCRETE if opened else BANK)
                p, q = at(a, inner), at(b, inner)
                low, high = min(p[1], q[1]), max(p[1], q[1])
                self.walls.append((p[0], p[2], q[0], q[2], low - DECK if opened else self.net.terrain.at(p[0], p[2]) - 2, high + BARRIER))
            elif not ok and not opened and max(h[k:k + 2]) >= .02 and k < j and max(h[k], h[k + 1]) < EDGE_FROM:
                self.quad(at(k, s * full), at(k + 1, s * full), foot(k + 1, s * full), foot(k, s * full), BANK)

    def lines(self, pos, y, dirs, up, kind, link, lanes, half):
        if link or kind in ('service', 'residential', 'unclassified'):
            return
        if kind in ('motorway', 'trunk'):
            offsets = [(i - lanes / 2) * 3.5 for i in range(1, lanes)] if lanes > 1 else []
        else:
            offsets = [0.0]
        walked = 0.0
        for i, (dx, dz) in enumerate(dirs):
            d = math.dist(pos[i], pos[i + 1])
            if up[i]:
                t = -(walked % 9.0)
                while t < d:
                    a, b = max(t, 0), min(t + 3.0, d)
                    if b - a > .4:
                        for o in offsets:
                            def p(s, w):
                                x, z = pos[i][0] + dx * s - dz * (o + w), pos[i][1] + dz * s + dx * (o + w)
                                return (x, self.net.blended(x, z, y[i] + (y[i + 1] - y[i]) * s / d) + .025, z)
                            self.quad(p(a, -.08), p(b, -.08), p(b, .08), p(a, .08), DASH)
                    t += 9.0
            walked += d

    def pier_allowed(self, name, p, q):
        """False where a high bridge has no pillar between points p and q, because it spans the river there."""
        if name not in self.spans:
            return True
        (cx, cz), (dx, dz), low, high, arched = self.spans[name]
        s, t = ((v[0] - cx) * dx + (v[1] - cz) * dz for v in (p, q))
        if not low < s < high:
            return True
        return not arched and math.floor(s / LONG_SPAN + .5) != math.floor(t / LONG_SPAN + .5)

    def supports(self, pos, h, y, dirs, first, full):
        net, since = self.net, PILLAR_EVERY / 2
        name = net.names[net.edges[first].way]
        for i, (dx, dz) in enumerate(dirs):
            since += math.dist(pos[i], pos[i + 1])
            if not net.edges[first + i].open or h[i] < 3.5 or since < PILLAR_EVERY or not self.pier_allowed(name, pos[i], pos[i + 1]):
                continue
            spots = [(pos[i][0] - dz * o, pos[i][1] + dx * o) for o in ((-full * .55, full * .55) if full > 4.5 else (0,))]
            if any(self.blocks_road(x, z, y[i]) for x, z in spots):
                continue   # try again at the next point
            since = 0.0
            for x, z in spots:
                self.pillars += 1
                thick, low = max(.5, h[i] * .035), net.terrain.bottom(x, z) - 1
                c = [(x + (dx * a - dz * b) * thick, z + (dz * a + dx * b) * thick) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
                top = y[i] - DECK
                for p, q in zip(c, c[1:] + c[:1]):
                    self.quad((p[0], low, p[1]), (q[0], low, q[1]), (q[0], top, q[1]), (p[0], top, p[1]), CONCRETE)
                    self.walls.append((*p, *q, low, top))

    def blocks_road(self, x, z, y):
        net = self.net
        for i in net.near(x, z):
            f = net.edges[i]
            d, hf = net.distance(f, x, z)
            if d < f.full + 1.2 and hf < y - 1.5:
                return True
        return False
