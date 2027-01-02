"""The ground: heights from the DGT laser survey, softened into gentle hills.

data/dgt holds the original 2 m files (EPSG:3763, not in the repository). `python tools/terrain.py`
turns them into data/porto-heights.npz, the small grid that the map export uses.
Heights: © Direção-Geral do Território, CC BY 4.0.
"""
import glob, math, os, struct, sys, zlib
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
FILES = os.path.join(HERE, '..', 'data', 'dgt', '*.tif')
GRID_FILE = os.path.join(HERE, '..', 'data', 'porto-heights.npz')


# -------------------------------------------------------------- reading GeoTIFF
def lzw(data):
    """TIFF flavour of LZW: codes stored high bit first, growing one code early."""
    out, table, prev = bytearray(), None, None
    bits = held = 0
    width = 9
    for byte in data:
        bits = (bits << 8) | byte
        held += 8
        if held < width:
            continue
        held -= width
        code = bits >> held
        bits &= (1 << held) - 1
        if code == 257:
            break
        if code == 256:
            table, width, prev = [bytes([i]) for i in range(256)] + [b'', b''], 9, None
            continue
        if prev is None:
            entry = table[code]
        else:
            entry = table[code] if code < len(table) else prev + prev[:1]
            table.append(prev + entry[:1])
            n = len(table)
            width = 9 if n < 511 else 10 if n < 1023 else 11 if n < 2047 else 12
        out += entry
        prev = entry
    return bytes(out)


def read_tiff(path):
    """Heights as float32 with NaN where there is no data, and the outer corner (west, north)."""
    with open(path, 'rb') as f:
        b = f.read()
    size = {1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 12: 8, 16: 8}
    code = {1: 'B', 3: 'H', 4: 'I', 12: 'd', 16: 'Q'}
    at = struct.unpack_from('<I', b, 4)[0]
    t = {}
    for i in range(struct.unpack_from('<H', b, at)[0]):
        tag, kind, n, v = struct.unpack_from('<HHII', b, at + 2 + 12 * i)
        o = v if size.get(kind, 1) * n > 4 else at + 10 + 12 * i
        t[tag] = b[o:o + n] if kind == 2 else struct.unpack_from(f'<{n}{code[kind]}', b, o) if kind in code else None
    w, h, packing, predictor = t[256][0], t[257][0], t[259][0], t.get(317, (1,))[0]
    assert t[258] == (32,) and t[339] == (3,) and packing in (1, 5, 8) and predictor == 1 and t[33550][:2] == (2.0, 2.0), path
    tiled = 324 in t
    bw, bh = (t[322][0], t[323][0]) if tiled else (w, t[278][0])
    starts, sizes = (t[324], t[325]) if tiled else (t[273], t[279])
    out = np.full((h, w), np.nan, np.float32)
    across = math.ceil(w / bw)
    for i, (o, n) in enumerate(zip(starts, sizes)):
        x, y = i % across * bw, i // across * bh
        rows = bh if tiled else min(bh, h - y)
        raw = b[o:o + n]
        raw = lzw(raw) if packing == 5 else zlib.decompress(raw) if packing == 8 else raw
        block = np.frombuffer(raw, '<f4', bw * rows).reshape(rows, bw)
        out[y:y + rows, x:x + bw] = block[:h - y, :w - x]
    out[out < -100] = np.nan
    i, j, _, west, north, _ = t[33922]
    return out, west - 2 * i, north + 2 * j


# --------------------------------------------------------- the survey in map axes
ORIGIN = (41.16262626647949, -8.636284828186035)
BOUNDS = (-6500.0, -4000.0, 6500.0, 4000.0)   # as in export_map.py
RAW = 10.0           # spacing of the stored survey heights


def to_survey(x, z):
    """Map position to ETRS89 / Portugal TM06 (EPSG:3763), the survey's coordinates."""
    radius, lat0, lon0 = 6378137.0, math.radians(ORIGIN[0]), math.radians(ORIGIN[1])
    d = -z / radius + lat0
    lat = np.arcsin(np.sin(d) / np.cosh(x / radius))
    lon = lon0 + np.arctan2(np.sinh(x / radius), np.cos(d))
    # transverse Mercator on the GRS80 ellipsoid
    a, f = 6378137.0, 1 / 298.257222101
    p0, l0 = math.radians(39.6682583333333), math.radians(-8.13310833333333)
    e2 = f * (2 - f); ep = e2 / (1 - e2)
    def arc(p):
        return a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * p - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * np.sin(2 * p)
                    + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * np.sin(4 * p) - 35 * e2 ** 3 / 3072 * np.sin(6 * p))
    n = a / np.sqrt(1 - e2 * np.sin(lat) ** 2)
    t, c, k = np.tan(lat) ** 2, ep * np.cos(lat) ** 2, (lon - l0) * np.cos(lat)
    east = n * (k + (1 - t + c) * k ** 3 / 6 + (5 - 18 * t + t * t + 72 * c - 58 * ep) * k ** 5 / 120)
    north = arc(lat) - arc(p0) + n * np.tan(lat) * (k * k / 2 + (5 - t + 9 * c + 4 * c * c) * k ** 4 / 24)
    return east, north


def convert():
    """Original files to one 10 m grid in map axes, in decimetres. Empty places (the sea) become 0."""
    from concurrent.futures import ProcessPoolExecutor
    files = sorted(glob.glob(FILES))
    assert files, 'no survey files in data/dgt: see DEVELOPING.md'
    with ProcessPoolExecutor(6) as pool:
        tiles = list(pool.map(read_tiff, files, chunksize=4))
    west, north = min(t[1] for t in tiles), max(t[2] for t in tiles)
    east, south = max(t[1] + 2 * t[0].shape[1] for t in tiles), min(t[2] - 2 * t[0].shape[0] for t in tiles)
    whole = np.full((round((north - south) / 2), round((east - west) / 2)), np.nan, np.float32)
    for v, w, n in tiles:
        r, c = round((north - n) / 2), round((w - west) / 2)
        part = whole[r:r + v.shape[0], c:c + v.shape[1]]
        np.copyto(part, v, where=~np.isnan(v))
    print(len(files), 'files, empty', round(float(np.isnan(whole).mean()), 3))
    x0, z0, x1, z1 = BOUNDS
    nx, nz, k = int((x1 - x0) / RAW) + 1, int((z1 - z0) / RAW) + 1, 4
    total, count = np.zeros((nz, nx)), np.zeros((nz, nx))
    for i in range(k):
        for j in range(k):   # average of 16 samples around every point
            gx, gz = np.meshgrid(x0 + (np.arange(nx) + (i + .5) / k - .5) * RAW, z0 + (np.arange(nz) + (j + .5) / k - .5) * RAW)
            e, n = to_survey(gx, gz)
            c, r = ((e - west) / 2).astype(int), ((north - n) / 2).astype(int)
            ok = (c >= 0) & (r >= 0) & (c < whole.shape[1]) & (r < whole.shape[0])
            v = np.full(gx.shape, np.nan)
            v[ok] = whole[r[ok], c[ok]]
            good = ~np.isnan(v)
            total[good] += v[good]; count[good] += 1
    heights = np.where(count > 0, total / np.maximum(count, 1), 0)
    np.savez_compressed(GRID_FILE, heights=(heights * 10).round().astype(np.int16))
    print('saved', heights.shape, round(os.path.getsize(GRID_FILE) / 1e6, 2), 'MB, range', heights.min().round(1), heights.max().round(1))


# ------------------------------------------------------------------ gentle hills
GRID = 10.0          # spacing of the ground in the game
DISTANT = 20.0       # and of the ground in the distance
SCALE = 0.6          # share of the real height that is kept
BLUR = 12.0          # metres over which the ground is smoothed. Streets are smoothed much more, along their length
QUAY = 5.0            # real height of the quays above the river. The game's heights start there ...
SHORE = (10.0, 120.0)  # ... close to the river, and at the real river level further away than this
STEEPEST = 0.13       # slopes of streets are kept to about this. Cliffs without streets stay steep
ROUND = 30.0          # metres over which the heights of streets are smoothed
PIN = .05             # how much streets keeping their own height counts, against EVEN and SMOOTH below
FAR = 5               # distant tiles use every fifth point of that,
ROUGH = 2.5           # or every point where that would be further off than this many metres
CLOSE = .04           # the ground uses its full detail where it would be further off than this many metres near a street,
LOOSE = .3            # or this many elsewhere. Other squares of two by two are flat, which keeps the map small
UNIT = 0.02           # heights are stored in 2 cm steps, as in the tiles
WATER = -2.0          # level of the river and the sea. The quays are at 0. Also in src/city/tileFormat.ts
TIDE = 4.0            # water where the survey is lower than this is the river or the sea. The rest are ponds and streams, which are only painted
ROUNDS = 200          # enough for the solver to settle
EVEN = 1000.0         # how much roads being level from side to side counts,
EASY = 2000.0         # and changing their slope slowly, against ...
SMOOTH = .004         # ... the ground keeping its shape,
KEEP = .0025          # and its height


def blur(v, sigma):
    r = int(3 * sigma)
    k = np.exp(-.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    for axis in (0, 1):
        pad = [(0, 0), (0, 0)]; pad[axis] = (r, r)
        w = np.pad(v, pad, mode='edge')
        v = sum(k[i] * (w[i:i + v.shape[0]] if axis == 0 else w[:, i:i + v.shape[1]]) for i in range(2 * r + 1))
    return v


def distance_from(mask, limit):
    """Distance in cells to the nearest True cell, up to a limit."""
    d = np.where(mask, 0.0, float(limit))
    for _ in range(int(limit) + 1):
        p = np.pad(d, 1, mode='edge')
        for i in (0, 1, 2):
            for j in (0, 1, 2):
                if i != 1 or j != 1:
                    d = np.minimum(d, p[i:i + d.shape[0], j:j + d.shape[1]] + math.hypot(i - 1, j - 1))
    return d


def survey():
    """The stored heights in metres. The survey stops just short of the northern edge, so its last row is repeated."""
    raw = np.load(GRID_FILE)['heights'] / 10.0
    first = int(np.argmax((raw != 0).mean(1) > .5))
    raw[:first] = raw[first]
    return raw


SEA = 1.3            # the coastline is where the ground is this high, in real metres
SOLID = 2.5          # low ground is only a beach if ground this high is near. Otherwise it is a wave
BEACH = 15           # how near, in survey points


def sea(water):
    """Triangles ((x, z) * 3) covering the sea: low ground that is connected to the western edge of the map.
    water: True where the map already has water, one value per survey point."""
    f = blur(survey(), 1) - SEA
    def grow(m):
        p = np.pad(m, 1)
        return m | p[2:, 1:-1] | p[:-2, 1:-1] | p[1:-1, 2:] | p[1:-1, :-2]
    land = f >= SOLID - SEA
    for _ in range(BEACH):
        land = grow(land) & (f >= 0)
    f = np.where(land, f, np.minimum(f, -.5))
    open_, found = (f < 0) & ~water, np.zeros(f.shape, bool)
    found[:, 0] = open_[:, 0]
    while True:
        more = grow(found) & open_
        if (more == found).all():
            break
        found = more
    near = grow(grow(found))
    f = np.where(near & water, -1.0, np.where(grow(found), f, 1.0))   # overlaps the river and docks a little
    out = []
    def place(r, c):
        return (BOUNDS[0] + c * RAW, BOUNDS[1] + r * RAW)
    def fill(r, c, sizes):
        n = sizes[0]
        part = f[r:r + n + 1, c:c + n + 1]
        if (part >= 0).all():
            return
        if (part < 0).all():
            ring = [(r, c), (r, c + n), (r + n, c + n), (r + n, c)]
        elif n > 1:
            for i in range(r, r + n, sizes[1]):
                for j in range(c, c + n, sizes[1]):
                    fill(i, j, sizes[1:])
            return
        else:   # the coastline crosses this square
            ring, corners = [], [(r, c), (r, c + 1), (r + 1, c + 1), (r + 1, c)]
            for a, b in zip(corners, corners[1:] + corners[:1]):
                if f[a] < 0:
                    ring.append(a)
                if (f[a] < 0) != (f[b] < 0):
                    t = f[a] / (f[a] - f[b])
                    ring.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
        p = [place(*q) for q in ring]
        out.extend((p[0], p[i], p[i + 1]) for i in range(1, len(p) - 1))
    for r in range(0, f.shape[0] - 1, 50):   # blocks as large as a tile where possible
        for c in range(0, f.shape[1] - 1, 50):
            fill(r, c, (50, 25, 5, 1))
    return out


class Terrain:
    """Height of the ground. Between grid points it is made of flat triangles, exactly as in src/city/terrain.ts."""

    def __init__(self, water):
        """water: True where there is water, one value per survey point."""
        raw = survey()
        river = water & (raw < 4)
        step = int(GRID / RAW)
        self.river = river[::step, ::step]
        t = np.clip((distance_from(river, math.ceil(SHORE[1] / RAW)) * RAW - SHORE[0]) / (SHORE[1] - SHORE[0]), 0, 1)
        real = np.where(river, 0, np.maximum(raw - QUAY * (1 - t * t * (3 - 2 * t)), 0)) * SCALE
        self.measured = real
        self.soften()
        low = np.pad(raw, 2, mode='edge')
        self.low = np.min([low[i:i + raw.shape[0], j:j + raw.shape[1]] for i in range(5) for j in range(5)], 0) < TIDE

    def soften(self):
        step = int(GRID / RAW)
        self.real = blur(self.measured, .8)
        h = np.where(self.river, 0, blur(self.measured, BLUR / RAW)[::step, ::step])
        self.use((h / UNIT).round() * UNIT, GRID)

    def forget_decks(self, bridges):
        """The survey caught parts of some bridges. The ground under a bridge is no higher than beside it.
        bridges: ((x, z), (x, z), distance from the middle to where the ground is surely free)."""
        v, was = self.measured, self.measured.copy()
        rows, cols = v.shape
        def ground(x, z):
            u, w = np.clip((x - BOUNDS[0]) / RAW, 0, cols - 1.001), np.clip((z - BOUNDS[1]) / RAW, 0, rows - 1.001)
            i, j = u.astype(int), w.astype(int)
            u, w = u - i, w - j
            return (was[j, i] * (1 - u) + was[j, i + 1] * u) * (1 - w) + (was[j + 1, i] * (1 - u) + was[j + 1, i + 1] * u) * w
        for (x0, z0), (x1, z1), clear in bridges:
            d = math.hypot(x1 - x0, z1 - z0)
            if d < .1:
                continue
            dx, dz = (x1 - x0) / d, (z1 - z0) / d
            c0, c1 = (int(f((v - BOUNDS[0]) / RAW)) for f, v in ((math.floor, min(x0, x1) - clear), (math.ceil, max(x0, x1) + clear)))
            r0, r1 = (int(f((v - BOUNDS[1]) / RAW)) for f, v in ((math.floor, min(z0, z1) - clear), (math.ceil, max(z0, z1) + clear)))
            r, c = np.mgrid[max(r0, 0):min(r1 + 1, rows), max(c0, 0):min(c1 + 1, cols)]
            x, z = BOUNDS[0] + c * RAW - x0, BOUNDS[1] + r * RAW - z0
            along, aside = x * dx + z * dz, z * dx - x * dz
            under = (along > -5) & (along < d + 5) & (np.abs(aside) < clear - 10)
            r, c, s, o = r[under], c[under], along[under], aside[under]
            a, b = (ground(x0 + dx * s - dz * k, z0 + dz * s + dx * k) for k in (-clear, clear))
            v[r, c] = np.minimum(v[r, c], a + (b - a) * (o + clear) / (2 * clear))
        self.soften()

    def tidal(self, x, z):
        """Whether water at these places belongs to the river or the sea."""
        i, j = (((np.asarray(v) - o) / RAW).round().astype(int).clip(0, n - 1) for v, o, n in ((x, BOUNDS[0], self.low.shape[1]), (z, BOUNDS[1], self.low.shape[0])))
        return self.low[j, i]

    def surveyed(self, x, z):
        """The real heights, only lowered."""
        u, v = np.clip((x - self.x0) / RAW, 0, self.real.shape[1] - 1.001), np.clip((z - self.z0) / RAW, 0, self.real.shape[0] - 1.001)
        i, j = u.astype(int), v.astype(int)
        u, v, r = u - i, v - j, self.real
        return (r[j, i] * (1 - u) + r[j, i + 1] * u) * (1 - v) + (r[j + 1, i] * (1 - u) + r[j + 1, i + 1] * u) * v

    def corners(self, x, z):
        """The three grid points around each place, and how much each counts."""
        u, v = np.clip((x - self.x0) / self.grid, 0, self.cols - 1.001), np.clip((z - self.z0) / self.grid, 0, self.rows - 1.001)
        i, j = u.astype(int), v.astype(int)
        u, v, k, up = u - i, v - j, j * self.cols + i, (u - i > v - j)
        return (np.stack([k, np.where(up, k + 1, k + self.cols), k + self.cols + 1], 1),
                np.where(up[:, None], np.stack([1 - u, u - v, v], 1), np.stack([1 - v, v - u, u], 1)))

    def level(self, left, right, weight, height, hold, beside):
        """Changes the ground as little as possible so that roads are level from side to side, at their own height.
        left, right: points (n,2) on the two edges of a road, weight: how much each pair counts, height: of the road there,
        hold: how firmly it has to keep that height. beside: more points (n,2) next to the road, on the pavement and behind
        it, with how much they count and the number of their pair above. They should be as high as the middle of the road."""
        h, n, wide = self.h.ravel(), self.h.size, np.hypot(*(left - right).T)   # also under the river, so that its quays are level with the road beside them
        (a, wa), (b, wb) = self.corners(*left.T), self.corners(*right.T)
        points, share = np.hstack([a, b]), np.hstack([wa, -wb]) / wide[:, None]
        middle, part = self.corners(*((left + right) / 2).T)
        # and flat between the two sides, without a crease or a bulge
        points, share = np.vstack([np.hstack([points, middle]), np.hstack([a, b, middle])]), np.vstack([
            np.hstack([share, 0 * part]), np.hstack([wa, wb, -2 * part]) / wide[:, None]])
        spots, count, pair = beside
        c, wc = self.corners(*spots.T)
        points = np.vstack([points, np.hstack([c, middle[pair], middle[pair]])])
        share = np.vstack([share, np.hstack([wc, -part[pair], 0 * part[pair]]) / wide[pair, None]])
        weight, pin, both = weight * EVEN, weight * PIN * hold, np.r_[weight, weight, count] * EVEN
        def bend(v):
            p = np.pad(v.reshape(self.h.shape), 1, mode='edge')
            return (4 * p[1:-1, 1:-1] - p[2:, 1:-1] - p[:-2, 1:-1] - p[1:-1, 2:] - p[1:-1, :-2]).ravel()
        def across(v):
            return np.bincount(points.ravel(), (share * (both * (share * v[points]).sum(1))[:, None]).ravel(), n)
        # places where the road carries on almost straight: there its slope should change slowly
        centre = (left + right) / 2
        ahead = np.diff(centre, axis=0); far = np.hypot(*ahead.T); ahead /= np.maximum(far, .01)[:, None]
        run = np.flatnonzero((far[:-1] < 9) & (far[1:] < 9) & (far[:-1] > 1) & (far[1:] > 1) & ((ahead[:-1] * ahead[1:]).sum(1) > .8)) + 1
        before, after, stiff = 1 / far[run - 1], 1 / far[run], weight[run] / EVEN * EASY
        def held(v, target=0):   # v: heights along the roads
            kink = stiff * ((v[run + 1] - v[run]) * after - (v[run] - v[run - 1]) * before)
            f = pin * (v - target)
            f[run + 1] += kink * after; f[run - 1] += kink * before; f[run] -= kink * (after + before)
            return np.bincount(middle.ravel(), (part * f[:, None]).ravel(), n)
        firm = pin.copy()
        firm[run + 1] += stiff * after ** 2; firm[run - 1] += stiff * before ** 2; firm[run] += stiff * (after + before) ** 2
        size = np.bincount(points.ravel(), (share ** 2 * both[:, None]).ravel(), n) + np.bincount(middle.ravel(), (part ** 2 * firm[:, None]).ravel(), n) + KEEP + 20 * SMOOTH
        # least squares, solved with conjugate gradients
        move, rest = np.zeros(n), -(held((part * h[middle]).sum(1), height) + across(h))
        z = rest / size
        q, was = z.copy(), rest @ z
        for _ in range(ROUNDS):
            f = across(q) + held((part * q[middle]).sum(1)) + KEEP * q + SMOOTH * bend(bend(q))
            k = was / (q @ f)
            move += k * q; rest -= k * f
            z = rest / size
            now = rest @ z
            q, was = z + now / was * q, now
        self.use((np.maximum(h + move, 0).reshape(self.h.shape) / UNIT).round() * UNIT, self.grid)

    def shoulders(self, left, right, height, weight, steps, much):
        """Places beside the roads for level(): so many metres outside both edges, except where a cliff or a road at
        another height begins there."""
        cell, tall = 3.0, 2.5
        cols, rows = int((BOUNDS[2] - BOUNDS[0]) / cell) + 1, int((BOUNDS[3] - BOUNDS[1]) / cell) + 1
        low, high = np.full(rows * cols, 1e9), np.full(rows * cols, -1e9)
        def square(p):
            return ((p[:, 1] - BOUNDS[1]) / cell).astype(int).clip(0, rows - 1) * cols + ((p[:, 0] - BOUNDS[0]) / cell).astype(int).clip(0, cols - 1)
        for t in np.linspace(0, 1, 5):   # heights of all roads, on a map
            k = square(left + (right - left) * t)
            np.minimum.at(low, k, height); np.maximum.at(high, k, height)
        out = (left - right) / np.hypot(*(left - right).T)[:, None]
        spots = np.concatenate([p for s in steps for p in (left + out * s, right - out * s)])
        pair = np.tile(np.arange(len(left)), 2 * len(steps))
        k, h = square(spots), height[pair]
        free = (np.abs(self.many(*spots.T) - h) < tall) & (low[k] > h - .4) & (high[k] < h + .4)
        return spots[free], (weight[pair] * much)[free], pair[free]

    def simplify(self, streets):
        """Flattens squares of 2 x 2 where that hardly shows. streets: ((x, z), (x, z), distance from the middle to keep exact).
        rough: which squares keep their detail."""
        h, near = self.h, np.zeros(self.h.shape, bool)
        for (x0, z0), (x1, z1), r in streets:
            n = max(1, int(math.dist((x0, z0), (x1, z1)) / 5))
            for k in range(n + 1):
                x, z = x0 + (x1 - x0) * k / n - self.x0, z0 + (z1 - z0) * k / n - self.z0
                near[max(0, math.ceil((z - r) / self.grid)):int((z + r) / self.grid) + 1, max(0, math.ceil((x - r) / self.grid)):int((x + r) / self.grid) + 1] = True
        big, flat = h[::2, ::2], h.copy()
        flat[::2, 1::2] = (big[:, 1:] + big[:, :-1]) / 2
        flat[1::2, ::2] = (big[1:] + big[:-1]) / 2
        flat[1::2, 1::2] = (big[:-1, :-1] + big[1:, 1:]) / 2
        keep = np.abs(h - flat) > np.where(near, CLOSE, LOOSE)
        self.rough = np.any([keep[i:i + h.shape[0] - 2 or None:2, j:j + h.shape[1] - 2 or None:2] for i in range(3) for j in range(3)], 0)
        self.wide = self.grid * 2
        self.use((np.where(keep, h, flat) / UNIT).round() * UNIT, self.grid)

    def use(self, h, grid):
        self.h, self.grid = h, grid
        self.x0, self.z0 = BOUNDS[:2]
        self.rows, self.cols = h.shape
        self.list = self.h.tolist()
        self.slope_z, self.slope_x = np.gradient(self.h, grid)

    def coarse(self):
        """The ground for tiles in the distance. Only every FARth point counts, except in the squares between
        them where that would be more than ROUGH off, such as cliffs. rough: which squares those are."""
        skip = round(DISTANT / self.grid)
        t, h = Terrain.__new__(Terrain), self.h[::skip, ::skip].copy()
        rows, cols = h.shape
        if self.water is not None:
            r, c = (np.minimum((np.arange(n) * DISTANT / self.water_cell).astype(int), m - 1) for n, m in zip(h.shape, self.water.shape))
            wet = np.pad(self.water[np.ix_(r, c)], 1, mode='edge')
            beside = np.any([wet[i:i + h.shape[0], j:j + h.shape[1]] for i in range(3) for j in range(3)], 0)
            h = np.where(wet[1:-1, 1:-1], WATER, np.where(beside, np.minimum(h, 0), h))   # so that the river is not painted up its banks
        t.use(h[::FAR, ::FAR], DISTANT * FAR)
        x, z = np.meshgrid(self.x0 + np.arange(cols) * DISTANT, self.z0 + np.arange(rows) * DISTANT)
        level = t.many(x, z)
        off = np.abs(level - h)
        squares = [off[i:rows - FAR + i:FAR, j:cols - FAR + j:FAR] for i in range(FAR + 1) for j in range(FAR + 1)]
        t.rough = np.max(squares, 0) > ROUGH
        around = np.pad(t.rough, 1, mode='edge')   # points on the edge of a level square stay level, so no gaps open
        r, c = np.arange(rows), np.arange(cols)
        own = np.all([around[np.ix_(a, b)] for a in (r // FAR + 1, (r - 1) // FAR + 1) for b in (c // FAR + 1, (c - 1) // FAR + 1)], 0)
        t.use(np.where(own, h, level), DISTANT)
        t.wide = DISTANT * FAR
        return t

    def at(self, x, z):
        u, v = (x - self.x0) / self.grid, (z - self.z0) / self.grid
        i, j = min(max(int(u), 0), self.cols - 2), min(max(int(v), 0), self.rows - 2)
        u -= i; v -= j
        a, b = self.list[j], self.list[j + 1]
        if u > v:
            return a[i] + u * (a[i + 1] - a[i]) + v * (b[i + 1] - a[i + 1])
        return a[i] + v * (b[i] - a[i]) + u * (b[i + 1] - b[i])

    terrace = None   # what lies on top of the ground at Serra do Pilar: see terraces.py

    def stand(self, x, z):
        """Where something stands: on the ground, or on the terrace above it."""
        g = self.many(x, z)
        return g if self.terrace is None else np.maximum(g, self.terrace.at(x, z))

    water, water_cell = None, 1.0   # True where the river and the sea are, set by export_map.py

    def wet(self, x, z):
        if self.water is None:
            return self.over_river(x, z)
        i, j = int((z - self.z0) / self.water_cell), int((x - self.x0) / self.water_cell)
        return 0 <= i < self.water.shape[0] and 0 <= j < self.water.shape[1] and bool(self.water[i, j])

    def wet_many(self, p):
        """The same for points (n,2)."""
        i, j = (((p[:, k] - (self.x0, self.z0)[k]) / self.water_cell).astype(int) for k in (1, 0))
        there = (i >= 0) & (j >= 0) & (i < self.water.shape[0]) & (j < self.water.shape[1])
        there[there] = self.water[i[there], j[there]]
        return there

    def bottom(self, x, z):
        """Where something that stands here has to reach down to: the ground, or below the water."""
        if self.wet(x, z):
            return WATER - .5
        return self.at(x, z) if self.terrace is None else max(self.at(x, z), float(self.terrace.at(x, z)))

    def over_river(self, x, z):
        return bool(self.river[min(max(round((z - self.z0) / self.grid), 0), self.rows - 1), min(max(round((x - self.x0) / self.grid), 0), self.cols - 1)])

    def many(self, x, z):
        u, v = (np.asarray(x) - self.x0) / self.grid, (np.asarray(z) - self.z0) / self.grid
        i, j = np.clip(u.astype(int), 0, self.cols - 2), np.clip(v.astype(int), 0, self.rows - 2)
        u, v = u - i, v - j
        a, b, c, d = self.h[j, i], self.h[j, i + 1], self.h[j + 1, i], self.h[j + 1, i + 1]
        return np.where(u > v, a + u * (b - a) + v * (d - b), a + v * (c - a) + u * (d - c))


    def leaning(self, x, z):
        """Smoothed slope at each point, packed into one int16 for the lighting. Unpacked in materials.ts."""
        u, v = np.clip((x - self.x0) / self.grid, 0, self.cols - 1.001), np.clip((z - self.z0) / self.grid, 0, self.rows - 1.001)
        i, j = u.astype(int), v.astype(int)
        u, v = u - i, v - j
        a, b = ((s[j, i] * (1 - u) + s[j, i + 1] * u) * (1 - v) + (s[j + 1, i] * (1 - u) + s[j + 1, i + 1] * u) * v for s in (self.slope_x, self.slope_z))
        return ((a * 200).round().clip(-127, 127) * 256 + (b * 200).round().clip(-127, 127)).astype(np.int16)


if __name__ == '__main__':
    convert()
