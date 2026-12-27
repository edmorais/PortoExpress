"""Painted lines on streets: one in the middle of a street with two lanes, and between the lanes of wider ones.

A two-way street with an even number of lanes has a double line in the middle. With an odd number, the lane in the middle
belongs to neither direction. Lines on motorways and slip roads: see lane_lines.py.
"""
import math
from collections import Counter

DASH, EVERY = 3.0, 9.0
THIN = .08            # half the width of a line
DOUBLE = .16          # from the middle of the road to each of the two lines
CLEAR, PAST = 11.0, 5.0   # lines stop this far before the middle of a junction, or this far before the edge of the street there
LEAST = 2.6           # streets that are narrower than twice this have no line in the middle
LONGEST = 12.0        # pieces of a double line


def lanes(net, e):
    """Lanes to paint on an edge, both directions together."""
    if e.many > 2:
        return e.many
    if e.kind not in ('tertiary', 'secondary', 'primary') or e.half < LEAST:
        return 1
    return (net.traffic(e)[0] >> 2) & 7 if net.flow(e) else 2


def paint(net, special):
    """Lines as strips on the ground (triangles from above), and on raised roads (corners x, z, y, and whether they are in
    a tunnel). special: for each edge, whether it is not on the ground."""
    arms = Counter(a for e in net.edges if e.kind != 'service' for a in (e.a, e.b))
    clear = {}
    for e in net.edges:
        for a in (e.a, e.b):
            if arms[a] > 2 and e.kind != 'service':
                clear[a] = max(clear.get(a, CLEAR), e.half + PAST)
    flat, raised = [], []
    for w, (line, info, first) in enumerate(net.ways):
        if net.halves[w] or info[1] or info[0] == 'service':
            continue
        edges = net.edges[first:first + len(line) - 1]
        many = [lanes(net, e) for e in edges]
        if max(many) < 2:
            continue
        pos, y = [net.pos[a] for a in line], [net.y[a] for a in line]
        half = net.wide[w] or [info[2]] * len(line)
        long = [math.dist(p, q) for p, q in zip(pos, pos[1:])]
        along = [0.0]
        for v in long:
            along.append(along[-1] + v)
        dirs = [((q[0] - p[0]) / v, (q[1] - p[1]) / v) for p, q, v in zip(pos, pos[1:], long)]
        side = []   # sideways at every point, a little longer in bends
        for i in range(len(line)):
            a, b = dirs[max(0, i - 1)], dirs[min(i, len(dirs) - 1)]
            k = 1 + a[0] * b[0] + a[1] * b[1]
            side.append((-(a[1] + b[1]) / k, (a[0] + b[0]) / k) if k > .6 else (-b[1], b[0]))
        stops = [(along[i] - clear[a], along[i] + clear[a]) for i, a in enumerate(line) if a in clear]

        def free(s, t):
            """The parts of a stretch that are not near a junction."""
            parts = [(s, t)]
            for lo, hi in stops:
                parts = [p for a, b in parts for p in ((a, min(b, lo)), (max(a, hi), b)) if p[1] - p[0] > 1.2]
            return parts

        for i, (e, n) in enumerate(zip(edges, many)):
            if n < 2 or e.covered and not special[first + i]:
                continue
            split = n if not net.flow(e) and n > 2 and n % 2 == 0 else 0
            for j in range(1, n):
                part = 2 * j / n - 1
                double = split and j * 2 == split
                offs = [(-DOUBLE, -DOUBLE), (DOUBLE, DOUBLE)] if double else [(part * half[i], part * half[i + 1])]
                if any((w, i + k, int(part > 0)) in net.beside_wall and net.beside_wall[w, i + k, int(part > 0)][0] < abs(part) * half[i + k] + .3 for k in (0, 1)):
                    continue   # the road is narrower here
                s, t = along[i], along[i + 1]
                if double:
                    m = max(1, math.ceil((t - s) / LONGEST))
                    pieces = [(s + (t - s) * k / m, s + (t - s) * (k + 1) / m) for k in range(m)]
                else:
                    k = math.floor(s / EVERY)
                    pieces = []
                    while k * EVERY < t:
                        a, b = max(s, k * EVERY), min(t, k * EVERY + DASH)
                        if b - a > .05:
                            pieces.append((a, b))
                        k += 1
                for a, b in (q for p in pieces for q in (free(*p) if stops else [p])):
                    u, v = (a - s) / (t - s), (b - s) / (t - s)
                    for oa, ob in offs:
                        ring = []
                        for f, k in ((u, -1), (v, -1), (v, 1), (u, 1)):
                            o = oa + (ob - oa) * f + k * THIN
                            sx, sz = (side[i][c] + (side[i + 1][c] - side[i][c]) * f for c in (0, 1))
                            ring.append((pos[i][0] + (pos[i + 1][0] - pos[i][0]) * f + sx * o, pos[i][1] + (pos[i + 1][1] - pos[i][1]) * f + sz * o, y[i] + (y[i + 1] - y[i]) * f))
                        if special[first + i]:
                            raised.append((ring, e.covered))
                        else:
                            r = [p[:2] for p in ring]
                            flat.extend([(r[0], r[1], r[2]), (r[0], r[2], r[3])])
    return flat, raised
