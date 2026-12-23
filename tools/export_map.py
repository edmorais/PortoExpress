"""Exports the Porto map to compact game tiles. Run with `npm run map`.

The .blend file is only read, never saved. Game axes: x = east, y = up, z = south.

Tile file (little endian): 16 x uint32/float32 header, then the arrays listed in
write_tile(). Positions are int16 in 2 cm steps relative to the tile centre.
The reader is src/city/tileFormat.ts: change both together.
"""
import bpy, json, math, os, shutil, struct, sys
from collections import defaultdict
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from raised_roads import RaisedRoads
from road_network import CLASSES, Network, PAVEMENT

OUT = sys.argv[-1]
TILE = 500.0
UNIT = 0.02
CELL = 10.0
CELLS = int(TILE / CELL)
MAGIC = 0x32585050  # "PPX2"
BOUNDS = (-6500.0, -4000.0, 6500.0, 4000.0)  # min x, min z, max x, max z
WATER_CELL = 4.0
PREFIX = 'portugal.osm.pbf_'

ROAD_AREA = (-6300.0, -3700.0, 6450.0, 3700.0)  # part of the map that has buildings
ROADS = {'service': '#5d5c60', 'residential': '#55555b', 'unclassified': '#55555b', 'tertiary': '#505057',
         'secondary': '#4c4c54', 'primary': '#484851', 'trunk': '#44444d', 'motorway': '#41414a'}
AREAS = [('vegetation', '#7f9a4f'), ('forest', '#5f7f45'), ('areas_railways', '#8b8078'), ('water', '#3f7f96'),
         ('areas_residential', '#b9ad9a'), ('areas_pedestrian', '#c9b9a0'), ('areas_footway', '#c4b59d'),
         ('areas_steps', '#b8aa96'), ('areas_service', '#5d5c60')]
PATHS = [('paths_footway', 1.0, '#bfae94'), ('paths_steps', 0.9, '#a99b88'), ('paths_cycleway', 1.1, '#b5735c'),
         ('roads_track', 1.5, '#a08f70'), ('railways', 1.3, '#6e625c'), ('roads_pedestrian', 3.5, '#c9b9a0'),
         ('roads_other', 3.5, '#5d5c60')]
KERB = '#b3a897'
DASH = '#d9d4c8'
WALLS = ['#f0e6d2', '#e9d8b4', '#f4efe6', '#e3b98f', '#d99a7c', '#e8c86f', '#a9c3cc', '#c7d3bf', '#d8cfc4', '#c96f55', '#8fb0c0', '#efd9cf']
ROOFS = ['#b8583a', '#a94f35', '#c0653f', '#9c4a34', '#b3603f', '#8d5a4a']


def linear(hexa):
    c = [int(hexa[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(round(255 * (v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4)) for v in c)


def log(*a):
    print('[map]', *a, flush=True)


def obj(name):
    return bpy.data.objects.get(PREFIX + name)


# ---------------------------------------------------------------- buildings
def load_buildings():
    me = obj('buildings').data
    me.calc_loop_triangles()
    nv, nt = len(me.vertices), len(me.loop_triangles)
    co = np.empty(nv * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    mw = np.array(obj('buildings').matrix_world, np.float32)
    co = co @ mw[:3, :3].T + mw[:3, 3]
    pos = np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1)
    tri = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('vertices', tri); tri = tri.reshape(-1, 3)
    mat = np.empty(nt, np.int32); me.loop_triangles.foreach_get('material_index', mat)
    edges = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', edges); edges = edges.reshape(-1, 2)

    # connected pieces: spread the lowest vertex number along edges until nothing changes
    label = np.arange(nv)
    while True:
        low = np.minimum(label[edges[:, 0]], label[edges[:, 1]])
        new = label.copy()
        np.minimum.at(new, edges[:, 0], low); np.minimum.at(new, edges[:, 1], low)
        new = new[new]
        if np.array_equal(new, label):
            break
        label = new
    _, label = np.unique(label, return_inverse=True)
    n = label.max() + 1
    count = np.bincount(label, minlength=n)
    cx = np.bincount(label, pos[:, 0], n) / count
    cz = np.bincount(label, pos[:, 2], n) / count
    seed = ((np.arange(n) * 2654435761) % 4294967296) / 4294967296

    names = [m.name if m else 'wall' for m in me.materials]
    base = np.array([[min(255, max(0, round(c * 255))) for c in (m.diffuse_color[:3] if m else (1, 1, 1))] for m in me.materials], np.uint8)
    col = base[mat]
    s = seed[label[tri[:, 0]]]
    for name, palette in (('wall', WALLS), ('roof', ROOFS)):
        if name in names:
            pal = np.array([linear(h) for h in palette], np.uint8)
            hit = mat == names.index(name)
            col[hit] = pal[(s[hit] * len(pal)).astype(int)]
    rgba = np.concatenate([col, (s * 255).astype(np.uint8)[:, None]], 1)
    log('buildings', n, 'triangles', nt)
    top = np.zeros(n); np.maximum.at(top, label, pos[:, 1])
    return pos, tri, rgba, cx[label[tri[:, 0]]], cz[label[tri[:, 0]]], top[label]


def wall_segments(pos, tri, top):
    """Ground-level edges of near-vertical faces: unique x0, z0, x1, z1, bottom, top."""
    a, b, c = pos[tri[:, 0]], pos[tri[:, 1]], pos[tri[:, 2]]
    n = np.cross(b - a, c - a)
    ln = np.linalg.norm(n, axis=1) + 1e-9
    t = tri[(np.abs(n[:, 1]) / ln < 0.3) & (ln > 1e-4)]
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]])
    e = e[(pos[e[:, 0], 1] < 1.0) & (pos[e[:, 1], 1] < 1.0)]
    s = np.concatenate([pos[e[:, 0]][:, [0, 2]], pos[e[:, 1]][:, [0, 2]], np.zeros((len(e), 1)), top[e[:, 0]][:, None]], 1).round(2)
    s = s[np.hypot(s[:, 0] - s[:, 2], s[:, 1] - s[:, 3]) > 0.05]
    swap = (s[:, 0] > s[:, 2]) | ((s[:, 0] == s[:, 2]) & (s[:, 1] > s[:, 3]))
    s[swap] = s[swap][:, [2, 3, 0, 1, 4, 5]]
    return np.unique(s, axis=0)


# -------------------------------------------------------------------- roads
def lines(name):
    o = obj(name)
    out = []
    if not o:
        return out
    for sp in o.data.splines:
        pts = sp.points if len(sp.points) else sp.bezier_points
        line = []
        for p in pts:
            w = o.matrix_world @ p.co.to_3d()
            q = (round(w.x, 1), round(-w.y, 1))
            if not line or line[-1] != q:
                line.append(q)
        if len(line) > 1:
            out.append(line)
    return out


def ribbon(line, w):
    """Flat strip along a line with mitred bends and rounded ends."""
    n = len(line)
    dirs = []
    for (x0, z0), (x1, z1) in zip(line, line[1:]):
        d = math.hypot(x1 - x0, z1 - z0)
        dirs.append(((x1 - x0) / d, (z1 - z0) / d))
    tris, left, right = [], [], []
    for i, (x, z) in enumerate(line):
        a, b = dirs[max(i - 1, 0)], dirs[min(i, n - 2)]
        mx, mz = -(a[1] + b[1]), a[0] + b[0]
        m = math.hypot(mx, mz)
        if m < 0.2:
            mx, mz, k = -a[1], a[0], 1.0
        else:
            mx, mz = mx / m, mz / m
            k = min(2.0, 1 / max(0.3, mx * -a[1] + mz * a[0]))
        left.append((x + mx * w * k, z + mz * w * k)); right.append((x - mx * w * k, z - mz * w * k))
    for i in range(n - 1):
        tris += [(left[i], right[i], right[i + 1]), (left[i], right[i + 1], left[i + 1])]
    for (x, z), (dx, dz) in ((line[0], (-dirs[0][0], -dirs[0][1])), (line[-1], dirs[-1])):
        t0 = math.atan2(dz, dx)
        arc = [(x + w * math.cos(t0 + a), z + w * math.sin(t0 + a)) for a in np.linspace(-math.pi / 2, math.pi / 2, 6)]
        tris += [((x, z), arc[i], arc[i + 1]) for i in range(5)]
    return tris


def dashes(line, junctions):
    """Centre-line dashes, left out near junctions."""
    near = [p for p in line if p in junctions]
    tris, walked = [], 0.0
    for (x0, z0), (x1, z1) in zip(line, line[1:]):
        d = math.hypot(x1 - x0, z1 - z0)
        dx, dz = (x1 - x0) / d, (z1 - z0) / d
        t = -(walked % 9.0)
        while t < d:
            a, b = max(t, 0), min(t + 3.0, d)
            if b - a > 0.5:
                cx, cz = x0 + dx * (a + b) / 2, z0 + dz * (a + b) / 2
                if all(math.hypot(cx - p[0], cz - p[1]) > 11 for p in near):
                    p = [(x0 + dx * s - dz * o, z0 + dz * s + dx * o) for s, o in ((a, -.08), (a, .08), (b, .08), (b, -.08))]
                    tris += [(p[0], p[1], p[2]), (p[0], p[2], p[3])]
            t += 9.0
        walked += d
    return tris


def area_triangles(name):
    o = obj(name)
    if not o:
        return []
    me = o.data
    me.calc_loop_triangles()
    p = [o.matrix_world @ v.co for v in me.vertices]
    p = [(v.x, -v.y) for v in p]
    return [tuple(p[i] for i in t.vertices) for t in me.loop_triangles]


# ----------------------------------------------------------------- clipping
def clip(poly, axis, limit, keep_less):
    out = []
    for i, p in enumerate(poly):
        q = poly[(i + 1) % len(poly)]
        pin = p[axis] <= limit if keep_less else p[axis] >= limit
        qin = q[axis] <= limit if keep_less else q[axis] >= limit
        if pin:
            out.append(p)
        if pin != qin:
            t = (limit - p[axis]) / (q[axis] - p[axis])
            r = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]
            r[axis] = limit
            out.append(tuple(r))
    return out


def tile_of(v):
    return math.floor(v / TILE)


def split_to_tiles(tris, add):
    x0, z0, x1, z1 = BOUNDS
    for t in tris:
        xs, zs = [p[0] for p in t], [p[1] for p in t]
        lx, hx, lz, hz = max(min(xs), x0), min(max(xs), x1), max(min(zs), z0), min(max(zs), z1)
        if lx >= hx or lz >= hz:
            continue
        ix0, ix1, iz0, iz1 = tile_of(lx), tile_of(hx - 1e-6), tile_of(lz), tile_of(hz - 1e-6)
        inside = lx == min(xs) and hx == max(xs) and lz == min(zs) and hz == max(zs)
        if inside and ix0 == ix1 and iz0 == iz1:
            add((ix0, iz0), t)
            continue
        for ix in range(ix0, ix1 + 1):
            col = clip(clip(list(t), 0, ix * TILE, False), 0, (ix + 1) * TILE, True)
            if len(col) < 3:
                continue
            for iz in range(iz0, iz1 + 1):
                poly = clip(clip(col, 1, iz * TILE, False), 1, (iz + 1) * TILE, True)
                for i in range(1, len(poly) - 1):
                    add((ix, iz), (poly[0], poly[i], poly[i + 1]))


# ------------------------------------------------------------------ writing
def cells_touched(s, grid):
    """Grid cells within reach of a segment (slightly generous)."""
    x0, z0, x1, z1 = s[:4]
    steps = max(1, math.ceil(math.hypot(x1 - x0, z1 - z0) / (grid / 2)))
    seen = set()
    for i in range(steps + 1):
        x, z = x0 + (x1 - x0) * i / steps, z0 + (z1 - z0) * i / steps
        for ox in (-grid / 4, grid / 4):
            for oz in (-grid / 4, grid / 4):
                seen.add((math.floor((x + ox) / grid), math.floor((z + oz) / grid)))
    return seen


def pack_mesh(points, colours, index):
    """Merges identical vertices. points: int16 (n,3), colours: uint8 (n,4)."""
    if len(index) == 0:
        return b'', b'', b'', 0, 0, 0
    raw = np.zeros((len(points), 6), np.int16)
    raw[:, :3] = points
    raw[:, 4:6] = colours.copy().view(np.int16).reshape(-1, 2)
    uniq, inv = np.unique(raw.view(np.dtype((np.void, 12))).ravel(), return_inverse=True)
    rows = uniq.view(np.int16).reshape(-1, 6)
    idx = inv.ravel()[index]
    wide = len(rows) > 65535
    ib = idx.astype(np.uint32 if wide else np.uint16).tobytes()
    return rows[:, :4].tobytes(), rows[:, 4:6].tobytes(), ib + b'\0' * (-len(ib) % 4), len(rows), len(idx), int(wide)


def solid(points, colours, ox, oz):
    """Packed mesh with its centre, radius and height."""
    if not len(points):
        return pack_mesh([], [], []), (0.0, 0.0, 0.0), 0.0
    rel = (points - np.array([ox, 0, oz])) / UNIT
    assert np.abs(rel).max() < 32767, 'object too large for its tile'
    lo, hi = points.min(0), points.max(0)
    return pack_mesh(rel.round().astype(np.int16), colours, np.arange(len(points))), (hi + lo) / 2 - np.array([ox, 0, oz]), float(np.linalg.norm(hi - lo) / 2)


def write_tile(key, bpts, bcol, spts, scol, ground, segs):
    ox, oz = (key[0] + .5) * TILE, (key[1] + .5) * TILE
    b, bctr, brad = solid(bpts, bcol, ox, oz)
    s, sctr, srad = solid(spts, scol, ox, oz)
    if ground:
        ground = ground[::-1]
        g = np.array([p for t, _ in ground for p in t], np.float64)
        pts = np.zeros((len(g), 3), np.int16)
        pts[:, 0] = ((g[:, 0] - ox) / UNIT).round(); pts[:, 2] = ((g[:, 1] - oz) / UNIT).round()
        col = np.repeat(np.array([c for _, c in ground], np.uint8), 3, 0)
        g = pack_mesh(pts, col, np.arange(len(pts)))
    else:
        g = pack_mesh([], [], [])
    grid = [[] for _ in range(CELLS * CELLS)]
    for i, w in enumerate(segs):
        for cx, cz in cells_touched(w, CELL):
            cx -= key[0] * CELLS; cz -= key[1] * CELLS
            if 0 <= cx < CELLS and 0 <= cz < CELLS:
                grid[cz * CELLS + cx].append(i)
    assert len(segs) < 65536
    start = np.cumsum([0] + [len(c) for c in grid]).astype(np.uint32)
    items = np.array([i for c in grid for i in c], np.uint16).tobytes()
    sg = ((np.array(segs, np.float64).reshape(-1, 6) - [ox, oz, ox, oz, 0, 0]) / UNIT).round().clip(-32767, 32767).astype(np.int16)
    head = struct.pack('<12I8f4I', MAGIC, *b[3:], *g[3:], *s[3:], len(segs), int(start[-1]), *map(float, bctr), brad, *map(float, sctr), srad, 0, 0, 0, 0)
    data = head + b[0] + b[1] + g[0] + g[1] + s[0] + s[1] + sg.tobytes() + start.tobytes() + b[2] + g[2] + s[2] + items
    with open(os.path.join(OUT, f'{key[0]}_{key[1]}.bin'), 'wb') as f:
        f.write(data)
    return len(data)


def main():
    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    os.makedirs(OUT)

    # road network
    scene = bpy.context.scene
    x0, z0, x1, z1 = BOUNDS
    net = Network((float(scene['lat']), float(scene['lon'])), ROAD_AREA)
    net.report()
    raised = RaisedRoads(net, ROADS)
    log('raised road triangles', len(raised.triangles), 'walls', len(raised.walls), 'pillars', raised.pillars)
    nodes, edges = net.simplified()
    with open(os.path.join(OUT, 'roads.bin'), 'wb') as f:
        f.write(struct.pack('<2I', len(nodes), len(edges)))
        f.write(np.array(nodes, np.float32).tobytes())
        f.write(np.array([e[:2] for e in edges], np.uint32).tobytes())
        f.write(np.array([CLASSES.index(e[2].kind) for e in edges], np.uint8).tobytes())
        f.write(np.array([round(e[2].half * 10) for e in edges], np.uint8).tobytes())
        f.write(np.array([round(e[2].full * 10) for e in edges], np.uint8).tobytes())
    log('road nodes', len(nodes), 'edges', len(edges))

    # stretches of road that stay on the ground: (points, half width, full width)
    flat = {c: [] for c in CLASSES}
    for line, info, first in net.ways:
        run = [line[0]]
        for a, b in zip(line, line[1:]):
            if net.h[a] == 0 and net.h[b] == 0:
                run.append(b)
            else:
                if len(run) > 1:
                    flat[info[0]].append(([net.pos[n] for n in run], info[2], info[3]))
                run = [b]
        if len(run) > 1:
            flat[info[0]].append(([net.pos[n] for n in run], info[2], info[3]))
    junctions = {net.pos[n] for n, l in net.links.items() if len(l) > 2}

    # ground, bottom layer first. Tiles store it top layer first: see groundMaterial in src/city/materials.ts
    ground = defaultdict(list)
    def paint(tris, colour):
        c = linear(colour) + (255,)
        split_to_tiles(tris, lambda k, t: ground[k].append((t, c)))
    water = area_triangles('water')
    for name, colour in AREAS:
        paint(area_triangles(name), colour)
    for c in CLASSES:
        for l, half, full in flat[c]:
            if full > half:
                paint(ribbon(l, full), KERB)
    for name, w, colour in PATHS:
        for l in lines(name):
            paint(ribbon(l, w), colour)
    for c in CLASSES:
        for l, half, _ in flat[c]:
            paint(ribbon(l, half), ROADS[c])
    for c in ('tertiary', 'secondary', 'primary'):
        for l, _, _ in flat[c]:
            paint(dashes(l, junctions), DASH)
    log('ground triangles', sum(map(len, ground.values())))

    # water mask, one bit per 4 m cell, so the game knows when the car is in the river
    cols, rows = int((x1 - x0) / WATER_CELL), int((z1 - z0) / WATER_CELL)
    mask = np.zeros((rows, cols), bool)
    for t in water:
        p = [((x - x0) / WATER_CELL - .5, (z - z0) / WATER_CELL - .5) for x, z in t]
        cx0, cx1 = max(0, math.ceil(min(v[0] for v in p))), min(cols - 1, math.floor(max(v[0] for v in p)))
        cz0, cz1 = max(0, math.ceil(min(v[1] for v in p))), min(rows - 1, math.floor(max(v[1] for v in p)))
        if cx0 > cx1 or cz0 > cz1:
            continue
        gx, gz = np.meshgrid(np.arange(cx0, cx1 + 1), np.arange(cz0, cz1 + 1))
        s = [(b[0] - a[0]) * (gz - a[1]) - (b[1] - a[1]) * (gx - a[0]) for a, b in zip(p, p[1:] + p[:1])]
        mask[cz0:cz1 + 1, cx0:cx1 + 1] |= ((s[0] >= 0) & (s[1] >= 0) & (s[2] >= 0)) | ((s[0] <= 0) & (s[1] <= 0) & (s[2] <= 0))
    with open(os.path.join(OUT, 'water.bin'), 'wb') as f:
        f.write(np.packbits(mask, axis=None, bitorder='little').tobytes())

    # building walls, opened where a road passes through them
    pos, tri, rgba, tcx, tcz, top = load_buildings()
    segs = [tuple(s) for s in wall_segments(pos, tri, top).tolist()]
    buckets = defaultdict(list)
    for i, s in enumerate(segs):
        for c in cells_touched(s, 20.0):
            buckets[c].append(i)
    side = lambda ax, az, bx, bz, px, pz: (bx - ax) * (pz - az) - (bz - az) * (px - ax)
    opened = set()
    for a, b, _ in edges:
        r = (*nodes[a][:2], *nodes[b][:2])
        for c in cells_touched(r, 20.0):
            for i in buckets.get(c, ()):
                s = segs[i]
                if i not in opened and side(*r, s[0], s[1]) * side(*r, s[2], s[3]) < 0 and side(*s[:4], r[0], r[1]) * side(*s[:4], r[2], r[3]) < 0:
                    opened.add(i)
    log('wall segments', len(segs), 'opened for roads', len(opened))
    walls = defaultdict(list)
    for i, s in enumerate(segs):
        if i not in opened:
            for k in {(cx // CELLS, cz // CELLS) for cx, cz in cells_touched(s, CELL)}:
                walls[k].append(s)
    for s in raised.walls:
        for k in {(cx // CELLS, cz // CELLS) for cx, cz in cells_touched(s, CELL)}:
            walls[k].append(s)
    structure = defaultdict(list)
    for t, colour in raised.triangles:
        structure[tile_of(sum(p[0] for p in t) / 3), tile_of(sum(p[2] for p in t) / 3)].append((t, colour))

    # tiles
    keys = np.stack([np.floor(tcx / TILE), np.floor(tcz / TILE)], 1).astype(int)
    by_tile = defaultdict(list)
    for i, k in enumerate(map(tuple, keys.tolist())):
        by_tile[k].append(i)
    tiles, total = [], 0
    for k in sorted(set(by_tile) | set(ground) | set(structure)):
        t = np.array(by_tile.get(k, []), int)
        size = write_tile(k, pos[tri[t]].reshape(-1, 3), np.repeat(rgba[t], 3, 0),
                          np.array([p for q, _ in structure.get(k, []) for p in q], np.float64).reshape(-1, 3),
                          np.array([linear(c) + (255,) for _, c in structure.get(k, []) for _ in range(3)], np.uint8).reshape(-1, 4),
                          ground.get(k, []), walls.get(k, []))
        tiles.append([k[0], k[1], size]); total += size
    with open(os.path.join(OUT, 'manifest.json'), 'w') as f:
        json.dump({'tileSize': TILE, 'bounds': BOUNDS, 'waterCell': WATER_CELL, 'origin': [float(scene['lat']), float(scene['lon'])],
                   'classes': CLASSES, 'tiles': tiles}, f, separators=(',', ':'))
    log('tiles', len(tiles), 'total MB', round(total / 1e6, 1), 'largest KB', round(max(t[2] for t in tiles) / 1e3))


main()
