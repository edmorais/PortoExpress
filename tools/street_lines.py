"""Straight streets: the lines of the map were drawn by hand, point by point, so many streets have small zigzags that show
at their kerbs. Here the points move sideways, by less than a metre, until a street only bends where it really does.
Bends themselves get a few more points, so that their kerbs are round.
"""
import math
from collections import defaultdict

KINDS = {'residential', 'living_street', 'unclassified', 'tertiary', 'secondary', 'primary', 'service'}
MOST = .8             # metres that a point may move,
MOST_SERVICE = .5     # or this many on driveways, which often have walls close by,
MOST_TIGHT = .15      # or this many where roads, ramps and their walls share the room: this close to
TIGHT = {'tunnel': 90.0, 'bridge': 35.0, 'passage': 15.0, 'fast': 16.0}   # tunnels with their ramps, bridges, passages and motorways
CORNER = 38.0         # degrees. Sharper turns are real corners and stay
ROUNDS = 24
PULL, PUSH = .5, .52  # of the way to the line between its neighbours, and back again: this way small zigzags go, and long bends stay
ROUND_FROM = 9.0      # degrees. Bends from here to CORNER get round ...
REACH = 7.0           # ... over this many metres before and after the point


def turn(p, q, r):
    ux, uz, vx, vz = q[0] - p[0], q[1] - p[1], r[0] - q[0], r[1] - q[1]
    return math.degrees(math.atan2(ux * vz - uz * vx, ux * vx + uz * vz))


def kind(w):
    k = w['tags']['highway']
    return k if k in KINDS else None


def near_works(ways, place):
    """Tells whether a point is close to a tunnel, a bridge, a passage through a building or a motorway: see TIGHT."""
    near = defaultdict(set)   # squares of 5 m on such roads
    for w in ways:
        t = w['tags']
        what = ('passage' if t.get('tunnel') == 'building_passage' else 'tunnel' if t.get('tunnel') not in (None, 'no') else
                'bridge' if t.get('bridge') not in (None, 'no') else 'fast' if 'halves' in w else None)
        if what:
            for a, b in zip(w['nodes'], w['nodes'][1:]):
                p, q = place[str(a)], place[str(b)]
                n = max(1, math.ceil(math.dist(p, q) / 5))
                near[what] |= {(int((p[0] + (q[0] - p[0]) * k / n) // 5), int((p[1] + (q[1] - p[1]) * k / n) // 5)) for k in range(n + 1)}
    beside = {}
    for what, squares in near.items():
        reach = math.ceil(TIGHT[what] / 5)
        beside[what] = {(i + u, j + v) for i, j in squares for u in range(-reach, reach + 1) for v in range(-reach, reach + 1) if u * u + v * v <= reach * reach}
    return lambda p, kinds=tuple(TIGHT): any((int(p[0] // 5), int(p[1] // 5)) in beside.get(k, ()) for k in kinds)


def tidy(ways, place, fixed, still=()):
    """Moves points in place, and adds some to the ways. fixed: names of streets that have to stay, such as the river bridges.
    still: points that have to stay.
    Returns figures for the log."""
    streets, still = [], set(still)
    for w in ways:
        t = w['tags']
        special = any(t.get(k) not in (None, 'no') for k in ('bridge', 'tunnel')) or t.get('name') in fixed or 'halves' in w
        if special or kind(w) is None:
            still |= {str(n) for n in w['nodes']}
        else:
            streets.append(w)
    # which two neighbours lie before and after a point along the same street
    through, ends = defaultdict(list), defaultdict(list)
    for w in streets:
        n = [str(k) for k in w['nodes']]
        for a, b, c in zip(n, n[1:], n[2:]):
            through[b].append((a, c))
        if n[0] != n[-1] and len(n) > 1:
            ends[n[0]].append((n[1], w)); ends[n[-1]].append((n[-2], w))
    for b, list_ in ends.items():   # and where one way goes on as the next
        while len(list_) > 1:
            best = min(((abs(turn(place[p], place[b], place[q])) + 25 * (v['tags'].get('name') != w['tags'].get('name')), i, j)
                        for i, (p, v) in enumerate(list_) for j, (q, w) in enumerate(list_) if i < j and place[p] != place[b] != place[q]), default=(99, 0, 0))
            if best[0] > CORNER:
                break
            _, i, j = best
            through[b].append((list_[i][0], list_[j][0]))
            del list_[j], list_[i]
    close = near_works(ways, place)
    tight = lambda n: close(place[n])
    limit = {}
    for w in streets:
        most = MOST_SERVICE if kind(w) == 'service' else MOST
        for n in w['nodes']:
            limit[str(n)] = min(limit.get(str(n), 9), most) if kind(w) == 'service' and str(n) not in limit else max(limit.get(str(n), 0), most)
    limit = {n: min(v, MOST_TIGHT) if tight(n) else v for n, v in limit.items()}
    pairs = {b: [(a, c) for a, c in l if a != b != c and a != c and place[a] != place[b] != place[c] and abs(turn(place[a], place[b], place[c])) < CORNER] for b, l in through.items() if b not in still}
    pairs = {b: l for b, l in pairs.items() if l}
    was = {b: place[b] for b in pairs}
    before = zigzags(streets, place)
    for step in range(ROUNDS * 2):
        share, new = PULL if step % 2 == 0 else -PUSH, {}
        for b, l in pairs.items():
            x, z = place[b]
            mx = mz = 0.0
            for a, c in l:
                (ax, az), (cx, cz) = place[a], place[c]
                u, v = math.dist((ax, az), (x, z)), math.dist((cx, cz), (x, z))
                k = u / max(.01, u + v)
                dx, dz = ax + (cx - ax) * k - x, az + (cz - az) * k - z
                lx, lz = cx - ax, cz - az   # only sideways
                s = (dx * lx + dz * lz) / max(1e-6, lx * lx + lz * lz)
                mx += (dx - lx * s) / len(l); mz += (dz - lz * s) / len(l)
            x, z = x + mx * share, z + mz * share
            ox, oz = was[b]
            far = math.dist((x, z), (ox, oz))
            if far > limit[b]:
                x, z = ox + (x - ox) * limit[b] / far, oz + (z - oz) * limit[b] / far
            new[b] = (x, z)
        place.update(new)
    moved = sorted(math.dist(was[b], place[b]) for b in pairs)
    # round bends
    used = defaultdict(int)
    for w in ways:
        for n in w['nodes']:
            used[str(n)] += 1
    added = 0
    for w in streets:
        if kind(w) == 'service':
            continue
        n, out = w['nodes'], [w['nodes'][0]]
        for a, b, c in zip(n, n[1:], n[2:]):
            p, q, r = place[str(a)], place[str(b)], place[str(c)]
            u, v = math.dist(p, q), math.dist(q, r)
            if used[str(b)] > 1 or str(b) in still or tight(str(b)) or min(u, v) < 5 or not ROUND_FROM < abs(turn(p, q, r)) < CORNER + 12:
                out.append(b)
                continue
            s = min(REACH, u * .45, v * .45)
            start, end = [q[k] + (p[k] - q[k]) * s / u for k in (0, 1)], [q[k] + (r[k] - q[k]) * s / v for k in (0, 1)]
            for i, t in enumerate((0, .33, .67, 1)):
                key = f'bend {b} {i}'
                place[key] = tuple(start[k] * (1 - t) ** 2 + 2 * q[k] * t * (1 - t) + end[k] * t * t for k in (0, 1))
                out.append(key)
            added += 1
        out.append(n[-1])
        w['nodes'] = out
    return {'points': len(pairs), 'moved over 10 cm': sum(m > .1 for m in moved), 'as far as allowed': sum(m > MOST - .01 for m in moved), 'zigzags': (before, zigzags(streets, place)), 'round bends': added}


def zigzags(ways, place, least=4.0, near=30.0):
    """Places where a street turns one way and soon back again."""
    count = 0
    for w in ways:
        p = [place[str(k)] for k in w['nodes']]
        p = [q for i, q in enumerate(p) if not i or q != p[i - 1]]
        t = [turn(*v) for v in zip(p, p[1:], p[2:])]
        count += sum(a * b < 0 and least < min(abs(a), abs(b)) < CORNER and math.dist(p[i + 1], p[i + 2]) < near for i, (a, b) in enumerate(zip(t, t[1:])))
    return count
