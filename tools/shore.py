"""The river and the sea lie below the land. This works out where the water ends, and builds the quays and beaches there."""
import math
from collections import defaultdict
import numpy as np
from terrain import WATER

QUAY, SAND = '#a1978a', '#b09c80'   # sand has the colour of bare ground, so that beaches run on into the water
BATTER, BEACH = .25, 9.0            # how far quay walls and beaches reach into the water
CELL = 20.0


class Shore:
    def __init__(self, water, ocean, bounds, terrain):
        """water: triangles (n,3,2) without the land in them. ocean: which of them are sea."""
        self.water, self.bounds = np.round(np.asarray(water, np.float64), 2), bounds
        self.terrain = terrain
        self.cells = defaultdict(list)
        for i, (lo, hi) in enumerate(zip((self.water.min(1) // CELL).astype(int).tolist(), (self.water.max(1) // CELL).astype(int).tolist())):
            for cx in range(lo[0], hi[0] + 1):
                for cz in range(lo[1], hi[1] + 1):
                    self.cells[cx, cz].append(i)
        self.list, self.triangles = self.water.tolist(), []
        self.length = 0.0
        self.build(ocean)

    def wet(self, x, z):
        for i in self.cells.get((x // CELL, z // CELL), ()):
            a, b, c = self.list[i]
            s = [(q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0]) for p, q in ((a, b), (b, c), (c, a))]
            if min(s) >= -1e-3 or max(s) <= 1e-3:
                return True
        return False

    def edges(self):
        """Edges of the water: sides of triangles with no water on the other side."""
        points = defaultdict(set)
        for t in self.list:
            for p in t:
                points[p[0] // CELL, p[1] // CELL].add(tuple(p))
        for i, t in enumerate(self.list):
            mx, mz = (sum(p[k] for p in t) / 3 for k in (0, 1))
            for a, b in zip(t, t[1:] + t[:1]):
                d = math.dist(a, b)
                if d < .02 or all(abs(p[k] - e) < .1 for p in (a, b) for k, e in [self.border(a, b)]):
                    continue
                dx, dz = (b[0] - a[0]) / d, (b[1] - a[1]) / d
                nx, nz = -dz, dx   # points out of the triangle
                if (mx - a[0]) * nx + (mz - a[1]) * nz > 0:
                    nx, nz = -nx, -nz
                cuts, steps = {0.0, d}, math.ceil(d / (CELL / 2))
                for cx, cz in {((a[0] + dx * d * s / steps + ox) // CELL, (a[1] + dz * d * s / steps + oz) // CELL) for s in range(steps + 1) for ox in (-1, 1) for oz in (-1, 1)}:
                    for p in points.get((cx, cz), ()):
                        s = (p[0] - a[0]) * dx + (p[1] - a[1]) * dz
                        if .02 < s < d - .02 and abs((p[0] - a[0]) * nx + (p[1] - a[1]) * nz) < .03:
                            cuts.add(s)
                cuts = sorted(cuts)
                for s, e in zip(cuts, cuts[1:]):
                    m = (s + e) / 2
                    if e - s > .02 and not self.wet(a[0] + dx * m + nx * .06, a[1] + dz * m + nz * .06):
                        yield i, (a[0] + dx * s, a[1] + dz * s), (a[0] + dx * e, a[1] + dz * e), (nx, nz)

    def border(self, a, b):
        """The side of the map that an edge lies on, if any."""
        x0, z0, x1, z1 = self.bounds
        return next(((k, e) for k, e in ((0, x0), (0, x1), (1, z0), (1, z1)) if abs(a[k] - e) < .1 and abs(b[k] - e) < .1), (0, 1e9))

    def build(self, ocean):
        found, corner = list(self.edges()), defaultdict(lambda: [0.0, 0.0, False])
        key = lambda p: (round(p[0], 1), round(p[1], 1))
        for i, a, b, n in found:
            for p in (a, b):
                c = corner[key(p)]
                c[0] -= n[0]; c[1] -= n[1]; c[2] = c[2] or bool(ocean[i])
        def foot(p, beach):   # neighbouring stretches share their corners, so no gaps open between them
            x, z, sea = corner[key(p)]
            k = (BEACH if sea else BATTER) / max(math.hypot(x, z), .3)
            return (p[0] + x * k, WATER - .6, p[1] + z * k)
        for i, a, b, out in found:
            self.length += math.dist(a, b)
            c, d = foot(a, ocean[i]), foot(b, ocean[i])
            colour = SAND if ocean[i] else QUAY
            n = math.ceil(math.dist(a, b) / 10)   # short pieces, to follow the ground
            mix = lambda u, v, k: tuple(e + (f - e) * k / n for e, f in zip(u, v))
            top = [(x, self.terrain.at(x, z) - .01, z) for x, z in (mix(a, b, k) for k in range(n + 1))]
            inland = []   # a strip under the edge of the ground, so that no gap shows
            for x, y, z in top:
                x, z = x + out[0] * .4, z + out[1] * .4
                inland.append((x, min(y, self.terrain.at(x, z)) - .04, z))
            for k in range(n):
                p, q, e, f = top[k], top[k + 1], mix(c, d, k), mix(c, d, k + 1)
                self.triangles += [((p, q, f), colour), ((p, f, e), colour), ((inland[k], inland[k + 1], q), colour), ((inland[k], q, p), colour)]
