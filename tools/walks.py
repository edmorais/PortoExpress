"""Where people walk away from the streets with cars: walks.bin, read by src/people/zones.ts.

Pedestrian streets such as Rua de Santa Catarina and Rua de Cedofeita, squares, and paths and steps in parks. The
pavements of all other streets need no data: src/people/walks.ts finds them.

The file: how many points and pieces (uint32), then x and z of the points in steps of STEP (int16), the numbers of the two
points of every piece (uint32), and their kinds (uint8).
"""
import math, struct
from collections import defaultdict
import numpy as np

STREET, SQUARE, PATH = 0, 1, 2
STEP = .25           # metres
ROW = 6.0            # metres between the lines over a square
LEAST = 250          # square metres of the smallest square
SHORT = 7.0          # shorter lines over a square are left out
HALF = 3.5           # half of what the map paints of a pedestrian street
REACH = 9.0          # houses closer to its middle than this stand right beside it
MARGIN = 1.5         # squares and paths keep this far from pavements, which have people already


def paving(streets, built):
    """Triangles (n,3,2) that fill pedestrian streets up to the houses. built: tells for points (x, z) whether they are inside
    a building."""
    steps, tris = np.arange(HALF, REACH, .5), []
    for l in streets:
        for (ax, az), (bx, bz) in zip(l, l[1:]):
            long = math.dist((ax, az), (bx, bz))
            n = max(1, round(long / 2))
            k = np.arange(n + 1) / n
            p = np.stack([ax + (bx - ax) * k, az + (bz - az) * k], 1)
            for s in (1, -1):
                out = np.array([-(bz - az), bx - ax]) / long * s
                q = p[:, None] + out * steps[:, None]
                hit = built(*q.reshape(-1, 2).T).reshape(len(p), -1).astype(bool)
                wide = np.where(hit.any(1), steps[hit.argmax(1)] + .8, 0)
                for i in np.flatnonzero((wide[1:] > 0) & (wide[:-1] > 0)).tolist():
                    a, b, c, d = p[i], p[i + 1], p[i + 1] + out * wide[i + 1], p[i] + out * wide[i]
                    tris += [(a, b, c), (a, c, d)]
    return np.array(tris, float).reshape(-1, 3, 2)


def near_streets(net):
    """How far a point is beyond the pavement of the nearest open road, up to 15 m."""
    def far(x, z):
        return min((net.distance(e, x, z)[0] - e.full for e in (net.edges[i] for i in net.near(x, z)) if not e.covered), default=15.0)
    return far


def squares(triangles):
    """Triangles (n,3,2) that share corners, as separate squares."""
    corner, back = np.unique(triangles.reshape(-1, 2).round(1), axis=0, return_inverse=True)
    top = np.arange(len(corner))
    def find(a):
        while top[a] != a:
            top[a] = top[top[a]]; a = top[a]
        return a
    for a, b, c in back.reshape(-1, 3).tolist():
        r = find(a); top[find(b)] = r; top[find(c)] = r
    of = defaultdict(list)
    for i, a in enumerate(back.reshape(-1, 3)[:, 0].tolist()):
        of[find(a)].append(i)
    return [triangles[i] for i in of.values()]


def rows(square):
    """Lines along a square, ROW metres apart."""
    p = square.reshape(-1, 2)
    u, v, w = (square[:, k] for k in range(3))
    area = np.abs((v[:, 0] - u[:, 0]) * (w[:, 1] - u[:, 1]) - (w[:, 0] - u[:, 0]) * (v[:, 1] - u[:, 1])) / 2
    middle = (square.mean(1) * area[:, None]).sum(0) / area.sum()
    # the long way: main axis of the area
    d = square.mean(1) - middle
    turn = .5 * math.atan2(2 * (area * d[:, 0] * d[:, 1]).sum(), (area * (d[:, 0] ** 2 - d[:, 1] ** 2)).sum()) if len(square) > 2 else math.atan2(*(p[1] - p[0])[::-1])
    along, across = np.array([math.cos(turn), math.sin(turn)]), np.array([-math.sin(turn), math.cos(turn)])
    s, t = (square - middle) @ along, (square - middle) @ across
    low, high = t.min(), t.max()
    n = max(1, int((high - low) / ROW))
    for k in range(n):
        at = low + (high - low) * (k + .5) / n
        parts = []
        for a, b in zip(s.tolist(), t.tolist()):
            hit = [a[i] + (a[j] - a[i]) * (at - b[i]) / (b[j] - b[i]) for i, j in ((0, 1), (1, 2), (2, 0)) if (b[i] > at) != (b[j] > at)]
            if len(hit) == 2:
                parts.append(sorted(hit))
        parts.sort()
        while parts:
            x0, x1 = parts.pop(0)
            while parts and parts[0][0] < x1 + .3:
                x1 = max(x1, parts.pop(0)[1])
            if x1 - x0 > SHORT + 2:
                yield middle + along * (x0 + 1) + across * at, middle + along * (x1 - 1) + across * at


def collect(net, streets, paths, plazas, built):
    """All pieces: pairs of points and their kind. streets, paths: lines. plazas: triangles (n,3,2). built: tells for points
    (x, z) whether they are inside a building."""
    far, pieces = near_streets(net), []
    for l in streets:
        pieces += [(a, b, STREET) for a, b in zip(l, l[1:])]
    spots = np.array([((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) for a, b, _ in pieces])
    kept = []
    for square in squares(np.asarray(plazas, float)):
        u, v, w = (square[:, k] for k in range(3))
        size = np.abs((v[:, 0] - u[:, 0]) * (w[:, 1] - u[:, 1]) - (w[:, 0] - u[:, 0]) * (v[:, 1] - u[:, 1])).sum() / 2
        rim = square.reshape(-1, 2)
        # yards behind the houses are drawn like squares, but no street leads there
        if size < LEAST or not any(far(*p) < 3 for p in rim[:: max(1, len(rim) // 60)].tolist()) and np.hypot(*(rim[:, None] - spots[None]).transpose(2, 0, 1)).min() > 8:
            continue
        for a, b in rows(square):
            n = max(1, round(math.dist(a, b) / 6))
            p = [tuple((a + (b - a) * k / n).tolist()) for k in range(n + 1)]
            kept += [(q, r, SQUARE) for q, r in zip(p, p[1:]) if min(far(*q), far(*r)) > MARGIN]
    for l in paths:
        kept += [(a, b, PATH) for a, b in zip(l, l[1:]) if min(far(*a), far(*b), far((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) > MARGIN]
    x, z = np.array([((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) for a, b, _ in kept]).T
    return pieces + [k for k, inside in zip(kept, built(x, z).tolist()) if not inside]


def write(path, net, streets, paths, plazas, built):
    """Writes the file, and returns the kilometres of each kind."""
    pieces = collect(net, streets, paths, plazas, built)
    numbers, points, out, kinds, long = {}, [], [], [], [0.0] * 3
    for a, b, kind in pieces:
        ends = []
        for p in (a, b):
            q = round(p[0] / STEP), round(p[1] / STEP)
            if q not in numbers:
                numbers[q] = len(numbers); points += q
            ends.append(numbers[q])
        if ends[0] != ends[1]:
            out += ends; kinds.append(kind)
            long[kind] += math.dist(a, b) / 1000
    with open(path, 'wb') as f:
        f.write(struct.pack('<2I', len(numbers), len(kinds)) + np.array(points, np.int16).tobytes() + np.array(out, np.uint32).tobytes() + bytes(kinds))
    return {k: round(v, 1) for k, v in zip(('streets', 'squares', 'paths'), long)}
