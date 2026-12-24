"""Turns roads that lead underground into open cuttings and tunnels: road, walls, ceilings, portals and lamps.

An open cutting is a hole in the ground: export_map.py cuts self.holes out of the terrain and the painted streets.
Points in a tunnel carry a light code as fourth colour value, which structureMaterial in the game reads.
"""
import math
from raised_roads import BARRIER, CONCRETE, KERB, SHADE, RaisedRoads

CEILING = 4.5         # clear height inside
WALL = .3             # thickness of walls and parapets
PARAPET_FROM = .6     # cuttings deeper than this get a parapet
LAMP_EVERY = 14.0
PIECE = 1.0           # walls are left out in pieces of about this length where another road joins
OUTSIDE, INSIDE, LAMP = 255, 128, 0
TILES, SOOT, ROOF, GLOW = '#cfc8b8', '#8f887b', '#5f5a52', '#ffe2ad'


class SunkenRoads(RaisedRoads):
    def __init__(self, net, road_colours):
        self.holes = []       # ((x, z) * 3): openings in the ground
        self.portals = 0
        self.light = OUTSIDE
        super().__init__(net, road_colours)

    def bridges(self):
        return {}   # built once, by RaisedRoads

    def quad(self, a, b, c, d, colour):
        self.triangles += [((a, b, c), colour, self.light), ((a, c, d), colour, self.light)]

    def reaches(self, way, x, z, y):
        """True if the asphalt of another road reaches the point at about this height, or in a deeper cutting."""
        net = self.net
        for i in net.near(x, z):
            f = net.edges[i]
            if f.way != way:
                d, h = net.distance(f, x, z)
                if d < f.half - .1 and (abs(h - y) < 1.6 or (y - 5 < h < y and net.sunken(f))):
                    return True
        return False

    def crossed(self, x, z, y):
        """True if the middle of a road passes through a point at about this height."""
        net = self.net
        return any(d < 1.3 and abs(h - y) < 1.2 for d, h in (net.distance(net.edges[i], x, z) for i in net.near(x, z)))

    def build(self, way, line, info, first):
        net, n = self.net, len(line)
        down = [net.sunken(net.edges[first + i]) for i in range(n - 1)]
        if not any(down):
            return
        kind, link, half, lanes = info[0], info[1], info[2], info[6]
        pos, y, dirs, at = self.frame(line, first)
        wide, walked = net.edges[first + down.index(True)].full, 0.0
        for i in range(n - 1):
            before, walked = walked, walked + math.dist(pos[i], pos[i + 1])
            if not down[i]:
                continue
            covered = net.edges[first + i].covered
            self.light = INSIDE if covered else OUTSIDE
            strips = [-wide, wide] if covered or max(net.h[line[i]], net.h[line[i + 1]]) < -3 else [wide * k / 4 for k in range(-4, 5)]
            for u, v in zip(strips, strips[1:]):   # the ends of a ramp follow the ground, which may slope sideways
                self.quad(at(i, u), at(i + 1, u), at(i + 1, v), at(i, v), self.colours[kind])
            for s in (-1, 1):
                self.side(way, first + i, at(i, s * wide), at(i + 1, s * wide), at(i, s * (wide + WALL)), at(i + 1, s * (wide + WALL)), covered)
            if covered:
                self.ceiling(at, i, wide, before, walked)
            else:
                a, b, c, d = ((p[0], p[2]) for p in (at(i, -wide), at(i + 1, -wide), at(i + 1, wide), at(i, wide)))
                self.holes += [(a, b, c), (a, c, d)]
        self.light = OUTSIDE
        for i, a in enumerate(line):
            here = [net.edges[j] for j in net.links[a]]
            mine = {first + i - 1, first + i} & set(range(first, first + n - 1))
            inside = {net.edges[j].covered for j in mine}
            if i in (0, n - 1) and net.h[a] < -PARAPET_FROM and len(here) == 1:   # a dead end down in a cutting
                self.end(at(i, -wide), at(i, wide), y[i], net.terrain.at(*pos[i]))
            if True in inside and not all(e.covered for e in here):
                self.portal(at(i, -wide - WALL), at(i, wide + WALL), y[i])
        self.light = INSIDE if net.edges[first].covered else OUTSIDE
        self.lines(pos, y, dirs, down, kind, link, lanes, half)
        self.light = OUTSIDE

    def side(self, way, own, a, b, c, d, covered):
        """Wall from a to b, with its outer edge from c to d, left out where another road joins."""
        ground = self.net.terrain.at
        n = max(1, math.ceil(math.dist(a, b) / PIECE))
        mix = lambda p, q, t: tuple(p[k] + (q[k] - p[k]) * t for k in range(3))
        wanted = [not self.reaches(way, *(mix(a, b, (k + .5) / n)[m] for m in (0, 2, 1))) for k in range(n)] + [False]
        start = None
        for k, ok in enumerate(wanted):
            if ok and start is None:
                start = k
            if ok or start is None:
                continue
            p, q, r, s = mix(a, b, start / n), mix(a, b, k / n), mix(c, d, start / n), mix(c, d, k / n)
            start = None
            up = lambda v, h: (v[0], v[1] + h, v[2])
            level = lambda v, h: (v[0], h, v[2])
            if covered:
                for low, high, colour in ((0, .9, SOOT), (.9, 2.6, TILES), (2.6, CEILING, SOOT)):
                    self.quad(up(p, low), up(q, low), up(q, high), up(p, high), colour)
                self.walls.append((p[0], p[2], q[0], q[2], min(p[1], q[1]) - 1, max(p[1], q[1]) + CEILING))
                continue
            gp, gq, gr, gs = (ground(v[0], v[2]) for v in (p, q, r, s))
            deep = max(gp - p[1], gq - q[1])
            rise = BARRIER if deep > PARAPET_FROM and not self.crossed((p[0] + q[0]) / 2, (p[2] + q[2]) / 2, (gp + gq) / 2) else .04
            self.quad(p, q, level(q, gq + rise), level(p, gp + rise), CONCRETE)
            self.quad(level(p, gp + rise), level(q, gq + rise), level(s, gs + rise), level(r, gr + rise), CONCRETE if rise > .1 else KERB)
            self.quad(level(r, gr + rise), level(s, gs + rise), level(s, gs - .4), level(r, gr - .4), CONCRETE)
            if deep > PARAPET_FROM:
                self.walls.append((p[0], p[2], q[0], q[2], min(p[1], q[1]) - 1, max(gp, gq) + rise))

    def ceiling(self, at, i, wide, before, walked):
        a, b, c, d = at(i, -wide, CEILING), at(i + 1, -wide, CEILING), at(i + 1, wide, CEILING), at(i, wide, CEILING)
        self.quad(a, b, c, d, ROOF)
        k = math.ceil(before / LAMP_EVERY)
        while k * LAMP_EVERY < walked:
            t = (k * LAMP_EVERY - before) / (walked - before)
            l = math.dist(a, b)
            t0, t1 = max(0, t - .9 / l), min(1, t + .9 / l)
            mix = lambda p, q, u: tuple(p[m] + (q[m] - p[m]) * u - (.06 if m == 1 else 0) for m in range(3))
            self.light = LAMP
            for side in ((.3, .7) if wide > 4.5 else (.5,)):
                w = .22 / (2 * wide)
                e = [mix(a, b, t0), mix(a, b, t1), mix(d, c, t1), mix(d, c, t0)]
                cross = lambda p, q, u: tuple(p[m] + (q[m] - p[m]) * u for m in range(3))
                self.quad(cross(e[0], e[3], side - w), cross(e[1], e[2], side - w), cross(e[1], e[2], side + w), cross(e[0], e[3], side + w), GLOW)
            self.light = INSIDE
            k += 1

    def portal(self, a, b, y):
        """Wall above a tunnel entrance, from the ceiling up to a parapet on the street above."""
        ground = self.net.terrain.at
        self.portals += 1
        dx, dz = b[0] - a[0], b[2] - a[2]
        l = math.hypot(dx, dz)
        nx, nz = -dz / l * WALL / 2, dx / l * WALL / 2
        n = max(1, math.ceil(l / 2))
        for k in range(n):
            p, q = ((a[0] + dx * t, a[2] + dz * t) for t in (k / n, (k + 1) / n))
            gp, gq = ground(*p), ground(*q)
            free = not self.crossed((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (gp + gq) / 2)
            rise, low = BARRIER if free else .04, y + CEILING - .05
            corner = lambda v, s, h: (v[0] + nx * s, h, v[1] + nz * s)
            for s in (-1, 1):
                self.quad(corner(p, s, low), corner(q, s, low), corner(q, s, gq + rise), corner(p, s, gp + rise), CONCRETE)
            self.quad(corner(p, -1, gp + rise), corner(q, -1, gq + rise), corner(q, 1, gq + rise), corner(p, 1, gp + rise), CONCRETE)
            self.quad(corner(p, -1, low), corner(q, -1, low), corner(q, 1, low), corner(p, 1, low), SHADE)
            if free:
                self.walls.append((*p, *q, max(low, min(gp, gq) - .5), max(gp, gq) + rise))

    def end(self, a, b, y, g):
        self.quad(a, b, (b[0], g + BARRIER, b[2]), (a[0], g + BARRIER, a[2]), CONCRETE)
        self.walls.append((a[0], a[2], b[0], b[2], y - 1, g + BARRIER))
