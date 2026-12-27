"""A strip of pavement between buildings and the road, wherever a wall stands right beside the asphalt.

Wider streets already have pavements. Narrow lanes and driveways do not, and in the old streets some houses stand on
the pavement of the map. The strip is painted over the asphalt: nothing moves, and cars can still drive on it.
"""
import math
from collections import defaultdict
import numpy as np

WIDE, LEAST = 1.0, .35    # width of the strip, and where there is hardly any room
LANE = 1.1                # so much asphalt is left between the strip and the middle of a road
BEHIND = .12              # how far behind the kerb it ends
STEP = 2.0                # walls are looked at in pieces of this length


def standing(faces, terrain):
    """Bottom edges of walls that stand on the ground, in a fixed order: start, end and the direction
    they face (n,2 each)."""
    n = np.cross(faces[:, 1] - faces[:, 0], faces[:, 2] - faces[:, 0])
    size = np.linalg.norm(n, axis=1)
    steep = (size > 1e-3) & (np.abs(n[:, 1]) < .3 * size)
    f, n = faces[steep], n[steep][:, [0, 2]]
    n /= np.hypot(*n.T)[:, None]
    out = []
    for a, b in ((0, 1), (1, 2), (2, 0)):
        p, q = f[:, a], f[:, b]
        m = (p + q) / 2
        ground = terrain.many(m[:, 0], m[:, 2])
        ok = (m[:, 1] < ground + .3) & (f[:, :, 1].max(1) > ground + 1) & (np.hypot(*(p - q)[:, [0, 2]].T) > .05)
        out.append((p[ok][:, [0, 2]], q[ok][:, [0, 2]], n[ok]))
    p, q, n = (np.concatenate(v) for v in zip(*out))
    back = ((q - p) * np.stack([-n[:, 1], n[:, 0]], 1)).sum(1) < 0
    p[back], q[back] = q[back].copy(), p[back].copy()
    return p, q, n


def lining(sides):
    """The same for walls inside passages. sides: start, end and a point on the road."""
    p, q, middle = (np.array(v, np.float64).reshape(-1, 2) for v in zip(*sides))
    n = np.stack([(q - p)[:, 1], -(q - p)[:, 0]], 1) / np.hypot(*(q - p).T)[:, None]
    back = ((middle - p) * n).sum(1) < 0
    n[back] *= -1
    p[back], q[back] = q[back].copy(), p[back].copy()
    return p, q, n


def width(net, x, z):
    """Width of the strip at a point, so that a car still fits on the road. Where the street has a pavement, the strip ends
    just before its kerb, which is smooth, and the strip is not."""
    near = 99.0
    for i in net.near(x, z):
        e = net.edges[i]
        if e.covered or min(net.h[e.a], net.h[e.b]) > .5:
            continue
        (x0, z0), (x1, z1) = net.pos[e.a], net.pos[e.b]
        dx, dz = x1 - x0, z1 - z0
        t = ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz)
        if t < 0 and len(net.links[e.a]) < 2 or t > 1 and len(net.links[e.b]) < 2:
            continue   # past a dead end
        t = max(0.0, min(1.0, t))
        near = min(near, math.hypot(x - x0 - dx * t, z - z0 - dz * t) - (max(LANE, e.half + BEHIND) if e.full > e.half else LANE))
    return max(LEAST, min(WIDE, near))


FRONT, FRONT_INNER = 3.6, 6.5   # pavements reach the houses if the gap is no wider than this, or this in the inner city,
INNER = (2122, 1568, 2700)      # which is this far around Aliados, as in lots.ts
BRIDGE = 4                # so many steps without a house in between are paved too
EVERY, DEEP = 1.5, 2.2    # looked at in steps of this length. A strip may lie this far under a house


def fronts(net, built):
    """Triangles between the pavement of a street and the houses beside it, so that no bare ground is left there.
    built: a map of where buildings are."""
    tris = []
    for e in net.edges:
        if e.full <= e.half or e.covered or not max(abs(net.h[e.a]), abs(net.h[e.b])) < .3:
            continue
        (x0, z0), (x1, z1), (dx, dz) = net.pos[e.a], net.pos[e.b], net.direction(e)
        long = math.dist((x0, z0), (x1, z1))
        n = max(1, round(long / EVERY))
        front = FRONT_INNER if math.dist((x0, z0), INNER[:2]) < INNER[2] else FRONT
        s, out = (np.arange(n) + .5) * long / n, np.arange(e.full + .1, e.full + front + .1, .25)
        for side in (-1, 1):
            nx, nz = -dz * side, dx * side
            hit = built.at((x0 + dx * s)[:, None] + nx * out, (z0 + dz * s)[:, None] + nz * out)
            gap = np.where(hit.any(1), out[hit.argmax(1)], 0)
            found = np.flatnonzero(gap)
            for p, q in zip(found, found[1:]):   # between two houses
                if 1 < q - p <= BRIDGE + 1:
                    gap[p + 1:q] = min(gap[p], gap[q])
            i = 0
            while i < n:
                if not gap[i]:
                    i += 1
                    continue
                j, near, far = i, gap[i], gap[i]
                while j < n and gap[j] and max(far, gap[j]) - min(near, gap[j]) < DEEP - .5:
                    near, far = min(near, gap[j]), max(far, gap[j])
                    j += 1
                a, b = i * long / n - (.8 if i == 0 else 0), j * long / n + (.8 if j == n else 0)
                if far > e.full + .4:   # the houses stand further back than the edge of the pavement
                    p = [(x0 + dx * t + nx * o, z0 + dz * t + nz * o) for t, o in ((a, e.full - .5), (b, e.full - .5), (b, far + .6), (a, far + .6))]
                    tris += [(p[0], p[1], p[2]), (p[0], p[2], p[3])]
                i = j
    return tris


def strips(walls, net, asphalt):
    """Triangles (n,3,2). walls: from standing(). asphalt: a map of where it is."""
    p, q, n = walls
    long = np.hypot(*(q - p).T)
    count = np.ceil(long / STEP).astype(int).clip(1)
    who = np.repeat(np.arange(len(p)), count)
    at = np.arange(len(who)) - np.repeat(np.cumsum(count) - count, count)
    hit = np.zeros(len(who), bool)   # pieces with asphalt beside them
    for along in (.05, .35, .65, .95):
        t = ((at + along) / count[who])[:, None]
        m = p[who] + (q - p)[who] * t
        for out in (.15, .5, .85, 1.15):
            hit |= asphalt.at(*(m + n[who] * out).T)
    known, tris = {}, []

    def wide(x, z):
        k = round(x, 2), round(z, 2)
        if k not in known:
            known[k] = width(net, x, z)
        return known[k]

    ends = defaultdict(lambda: ([], []))   # walls that end and begin at each corner
    first = np.cumsum(count) - count
    for w in np.unique(who[hit]).tolist():
        a, b, k, (nx, nz) = p[w], q[w], count[w], n[w].tolist()
        mine = hit[first[w]:first[w] + k]
        points = [(a + (b - a) * i / k).tolist() for i in range(k + 1)]
        i = 0
        while i < k:
            if not mine[i]:
                i += 1
                continue
            j = i
            while j < k and mine[j]:
                j += 1
            keep = [(points[s], wide(*points[s])) for s in range(i, j + 1)]
            s = 1
            while s < len(keep) - 1:   # points between two others of the same width are not needed
                if abs(keep[s][1] - keep[s - 1][1]) < .03 and abs(keep[s][1] - keep[s + 1][1]) < .03:
                    del keep[s]
                else:
                    s += 1
            for ((x0, z0), u), ((x1, z1), v) in zip(keep, keep[1:]):
                c, d = (x0 + nx * u, z0 + nz * u), (x1 + nx * v, z1 + nz * v)
                tris += [((x0, z0), (x1, z1), d), ((x0, z0), d, c)]
            i = j
        for point, side, on in ((points[-1], 0, mine[-1]), (points[0], 1, mine[0])):
            if on:
                ends[round(point[0], 2), round(point[1], 2)][side].append((nx, nz))
    for (x, z), (before, after) in ends.items():   # the corners of buildings
        u = wide(x, z)
        for ax, az in set(before):
            for bx, bz in set(after):
                turn, same = ax * bz - az * bx, ax * bx + az * bz
                if turn < .05:
                    continue
                mx, mz = ax + bx, az + bz
                k = min(u / max(.3, math.hypot(mx, mz) / 2), u * 1.8) / math.hypot(mx, mz) if same > -.95 else 0
                tris += [((x, z), (x + ax * u, z + az * u), (x + mx * k, z + mz * k)), ((x, z), (x + mx * k, z + mz * k), (x + bx * u, z + bz * u))]
    return np.array(tris, np.float64).reshape(-1, 3, 2)
