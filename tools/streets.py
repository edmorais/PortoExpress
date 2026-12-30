"""Street names for every piece of road, and addresses where packages can be collected and delivered.

OpenStreetMap has few house numbers for Porto, so these are invented: about one per metre from the start of the
street, even on one side and odd on the other."""
import json, math, re
from collections import defaultdict
import numpy as np

KINDS = ('residential', 'unclassified', 'tertiary', 'secondary')
APART = 70.0       # between addresses on the same side of a street
CORNER = 9.0       # no address closer than this to a junction
DOOR = 12.0        # how far behind the pavement a building can be
REACH = 5.5        # addresses are no further than this from the middle of the road, so that a car can get close in every lane
BRANDS = re.compile(r'futebol|sport|estádio', re.I)   # the game shows no clubs


def street_name(tags):
    if 'car_park' in tags:
        return tags['car_park']
    name = tags.get('name') or (tags.get('ref', '').split(';')[0] if tags['highway'].startswith(('motorway', 'trunk', 'primary')) else '')
    return '' if BRANDS.search(name) or len(name) < 3 or ' acesso a ' in name or (tags['highway'] == 'service' and not re.match(r'(Rua|Avenida|Largo|Praça|Travessa|Cais|Calçada|Alameda|Beco)\b', name)) else name


def pieces(nodes, edges, names):
    """Connected parts of streets with one name: lists of edge numbers."""
    at = defaultdict(list)
    for i, (a, b, e) in enumerate(edges):
        if names[e.way]:
            at[a, names[e.way]].append(i); at[b, names[e.way]].append(i)
    seen, out = set(), []
    for i, (_, _, e) in enumerate(edges):
        if i in seen or not names[e.way]:
            continue
        seen.add(i)
        todo, part = [i], []
        while todo:
            k = todo.pop(); part.append(k)
            for n in edges[k][:2]:
                for m in at[n, names[e.way]]:
                    if m not in seen:
                        seen.add(m); todo.append(m)
        out.append(part)
    return out


def door(x, z, nx, nz, y, near, far, segs, buckets):
    """The first wall sideways from the road, between two distances."""
    best = far
    for cx in {(x + nx * d) // 20 for d in (near, (near + far) / 2, far)}:
        for cz in {(z + nz * d) // 20 for d in (near, (near + far) / 2, far)}:
            for i in buckets.get((cx, cz), ()):
                x0, z0, x1, z1, low, high = segs[i]
                if low > y + 1 or high < y + 2:
                    continue
                ex, ez = x1 - x0, z1 - z0
                det = nx * ez - nz * ex
                if abs(det) < 1e-6:
                    continue
                t, s = ((x0 - x) * ez - (z0 - z) * ex) / det, ((x0 - x) * nz - (z0 - z) * nx) / det
                if 0 <= s <= 1 and 0 < t < best:
                    best = t
    return best if near < best < far else None


def write(path, net, nodes, edges, segs, buckets, terrain, limit, above):
    """above: landmarks where cars drive up to the door, see car_park.py."""
    names = [street_name(t) for t in net.tags]
    table = sorted(set(names) | {''})
    number = {n: i for i, n in enumerate(table)}
    runs = []   # name and how many edges in a row have it
    for _, _, e in edges:
        n = number[names[e.way]]
        if runs and runs[-2] == n:
            runs[-1] += 1
        else:
            runs += [n, 1]
    links = defaultdict(int)
    for a, b, _ in edges:
        links[a] += 1; links[b] += 1
    inside = limit.inside(*np.array([[(nodes[a][k] + nodes[b][k]) / 2 for a, b, _ in edges] for k in (0, 1)]))
    stops, used = [], set()
    for part in pieces(nodes, edges, names):
        points = [nodes[n] for i in part for n in edges[i][:2]]
        xs, zs = [p[0] for p in points], [p[1] for p in points]
        north = max(zs) - min(zs) > max(xs) - min(xs)
        along = (lambda x, z: max(zs) - z) if north else (lambda x, z: max(xs) - x)
        taken = {1: [], -1: []}
        for i in part:
            a, b, e = edges[i]
            if not inside[i] or e.kind not in KINDS or e.link or e.covered or nodes[a][2] or nodes[b][2]:
                continue
            (x0, z0, _), (x1, z1, _) = nodes[a], nodes[b]
            d = math.dist((x0, z0), (x1, z1))
            first, last = (CORNER if links[n] != 2 else 0 for n in (a, b))
            if d - first - last < 2:
                continue
            dx, dz = (x1 - x0) / d, (z1 - z0) / d
            steps = max(1, int((d - first - last) // 12))
            for k in range(steps):
                s = first + (d - first - last) * (k + .5) / steps
                x, z = x0 + dx * s, z0 + dz * s
                for side in (1, -1):
                    if any(math.dist((x, z), p) < APART for p in taken[side]):
                        continue
                    nx, nz = -dz * side, dx * side
                    t = door(x, z, nx, nz, terrain.at(x, z), e.half + .5, e.full + DOOR, segs, buckets)
                    if t is None:
                        continue
                    taken[side].append((x, z))
                    kerb = min(REACH, max(0, e.half - 1.3))
                    left = (nx < 0) if north else (nz > 0)
                    house = 2 * int(along(x, z) // 2) + (1 if left else 2)
                    while (names[e.way], house) in used:
                        house += 2
                    used.add((names[e.way], house))
                    stops.append([round(v * 10) for v in (x + nx * kerb, z + nz * kerb, x + nx * t, z + nz * t)] + [number[names[e.way]], house])
    with open(path, 'w', encoding='utf8') as f:
        json.dump({'names': table, 'edges': runs, 'stops': [v for s in stops for v in s], 'above': above}, f, ensure_ascii=False, separators=(',', ':'))
    return len(table) - 1, len(stops)
