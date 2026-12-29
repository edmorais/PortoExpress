"""Buildings that the Blender map lacks: data/porto-buildings.json, made by tools/fetch-buildings.mjs.

Where OpenStreetMap also describes parts of a building, such as a tower on its roof, the Blender map often has only
those parts. This makes the building itself, as high as OpenStreetMap says, with its courtyards.
"""
import json, math, os
import numpy as np

DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'porto-buildings.json')
STOREY = 3.0   # as in the Blender map, so that the parts stand right on the roof
# storeys of buildings for which nobody has written them down
USUAL = {'apartments': 5, 'residential': 5, 'church': 5, 'industrial': 2, 'service': 1, 'garage': 1, 'garages': 1, 'house': 2}


def load():
    with open(DATA, encoding='utf8') as f:
        return json.load(f)['buildings']


def within(x, y, loops):
    """Whether a point is inside an odd number of loops."""
    hit = False
    for l in loops:
        for (ax, ay), (bx, by) in zip(l, l[1:] + l[:1]):
            if (ay > y) != (by > y) and x < (bx - ax) * (y - ay) / (by - ay) + ax:
                hit = not hit
    return hit


def indoors(ways, nodes):
    """Numbers of the lanes of car parks that are inside one of these buildings."""
    shapes = []
    for b in load():
        loops = b['outer'] + b.get('inner', [])
        points = np.array([p for l in loops for p in l])
        shapes.append((*points.min(0), *points.max(0), loops))
    out = set()
    for w in ways:
        if w['tags'].get('service') != 'parking_aisle':
            continue
        line = [nodes[str(n)] for n in w['nodes']]
        spots = [(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) for a, b in zip(line, line[1:]) for t in (.1, .3, .5, .7, .9)]
        for x0, y0, x1, y1, loops in shapes:
            if x0 < spots[0][0] < x1 and y0 < spots[0][1] < y1 or x0 < spots[-1][0] < x1 and y0 < spots[-1][1] < y1:
                if sum(within(x, y, loops) for x, y in spots) > .6 * len(spots):
                    out.add(w['id'])
    return out


def tidy(loop, solid):
    """Leaves out points on a straight line. Outlines run counterclockwise from above, courtyards the other way."""
    k = 0
    while k < len(loop) and len(loop) > 3:
        (ax, az), (bx, bz), (cx, cz) = loop[k - 1], loop[k], loop[(k + 1) % len(loop)]
        u, v = math.hypot(bx - ax, bz - az), math.hypot(cx - bx, cz - bz)
        if u < .1 or abs((bx - ax) * (cz - bz) - (bz - az) * (cx - bx)) < .02 * u * v:
            loop.pop(k); k = max(0, k - 1)
        else:
            k += 1
    area = sum(a[0] * b[1] - a[1] * b[0] for a, b in zip(loop, loop[1:] + loop[:1]))
    return loop if (area < 0) == solid else loop[::-1]


def shapes(project):
    """The buildings, standing at height 0: corners (n,3), triangles, and for each building its number of corners and kind."""
    from mathutils import Vector
    from mathutils.geometry import delaunay_2d_cdt
    corners, faces, sizes = [], [], []
    for b in load():
        loops = [tidy([project(*p) for p in l], solid) for name, solid in (('outer', True), ('inner', False)) for l in b.get(name, [])]
        loops = [l for l in loops if len(l) > 2]
        high = b.get('height') or (b.get('levels') or b.get('guess') or USUAL.get(b.get('kind'), 3)) * STOREY
        first, flat = len(corners), [p for l in loops for p in l]
        n, edges, start = len(flat), [], 0
        for l in loops:
            edges += [(start + k, start + (k + 1) % len(l)) for k in range(len(l))]
            start += len(l)
        corners += [(x, y, z) for y in (0, high) for x, z in flat]
        for a, c in edges:
            faces += [(first + a, first + c, first + n + c), (first + a, first + n + c, first + n + a)]
        # all lines between corners, so that the roof has no corners of its own
        verts, _, tris, origin, *_ = delaunay_2d_cdt([Vector(p) for p in flat], edges, [], 0, 1e-4)
        if len(verts) != n:
            raise ValueError(f'{b["id"]}: its outline crosses itself')
        name = [o[0] for o in origin]
        for t in tris:
            x, z = (sum(flat[name[v]][k] for v in t) / 3 for k in (0, 1))
            if within(x, z, loops):
                p, q, r = (flat[name[v]] for v in t)
                up = (q[1] - p[1]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[1] - p[1]) > 0
                faces.append(tuple(first + n + name[v] for v in (t if up else t[::-1])))
        sizes.append((2 * n, b.get('kind')))
    return corners, faces, sizes
