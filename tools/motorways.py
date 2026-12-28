"""Draws the motorways, other fast roads and their slip roads again, before anything is built from them.

The street data follows the lanes painted on the real road. So its lines have kinks, the number of lanes changes
every few metres, and slip roads start in the middle of the motorway and leave at an angle. Here
- pieces that carry on into each other become one line, which is drawn as a smooth curve;
- the two directions of a motorway run side by side, with an even strip between them;
- the number of lanes only changes where it does so for long, and then the road slowly gets wider or narrower;
- slip roads grow out of the edge of the road and leave it in a gentle curve, and join it in the same way.
Needs only numpy. The ways and places are changed as they are; nodes that other roads use stay in the line.
"""
import copy, math
from collections import defaultdict
import numpy as np

FAST = ('motorway', 'trunk')
GRID = 5.0            # metres between the points of a line while it is worked on
SMOOTH, SMOOTH_LINK = 48.0, 13.0   # bends shorter than about six times this are straightened
STRAY, STRAY_LINK = 4.0, 2.5       # a line may move this far to the side
LANE, EDGE, EDGE_LINK = 3.5, .8, 1.2   # width of a lane, and room beside the lanes
MOST_LANES = 4
LONG_ENOUGH = 900.0   # shorter changes of the number of lanes are left out
TAPER = 90.0          # length over which a road gets one lane wider
BESIDE = 38.0         # the two directions belong together if their middles are closer than this
STRIP = .8            # room for a concrete barrier between the asphalt of the two directions
GRASSY = 2.8          # but if there is more room than this, the strip keeps its width
EVEN = 140.0          # length over which the strip between them gets wider or narrower
APART = .6            # a slip road has left the motorway when this much ground is between them
RAMP, RAMP_LINK = (55.0, 150.0), (28.0, 70.0)   # shortest and longest stretch on which it does so
DOWN = 95.0           # a slip road that comes from a bridge gets this far down beside the motorway
SINKS = 75.0          # and this far before a tunnel it is clear of the road that goes down into it
WALLS = 1.1           # ground needed between the two there
LEAD = 12.0           # and it moves from the middle of the road to its edge on this length before that
SAG = .04             # points are left out where the line stays this close without them
LONGEST = 24.0
CALM = 260.0          # motorways that end on a street are left as they are for this long before it


class Line:
    """Ways that carry on into each other. Its points x are GRID apart along the line in the street data."""
    def __init__(self, ways, place):
        self.ways, self.keys, self.first = ways, [], []   # first: number of each way's first node
        for w in ways:
            self.first.append(max(0, len(self.keys) - 1))
            self.keys += w['nodes'][1 if self.keys else 0:]
        raw = np.array([place[str(k)] for k in self.keys], float)
        step = np.hypot(*np.diff(raw, axis=0).T)
        self.s = np.r_[0, np.cumsum(step)]
        self.long = self.s[-1]
        n = max(2, round(self.long / GRID))
        self.u = np.linspace(0, self.long, n + 1)
        self.x = np.stack([np.interp(self.u, self.s, raw[:, k]) for k in (0, 1)], 1)
        self.extra = []       # (s, key) of new nodes where slip roads join
        self.over = []        # (s, s, tags): stretches that are part of a bridge because the road beside them is
        which = np.searchsorted(self.s[self.first][1:], self.u, 'right')
        self.link = np.array([w['tags']['highway'].endswith('_link') for w in ways])[which]
        self.main = self.link.mean() < .5 and self.long > 100
        self.raw_lanes = np.array([lanes(w) for w in ways], float)[which]
        self.done = False

    def widths(self, wanted):
        """Lanes that only change where they do so for long, and half the width of the asphalt."""
        k = wanted.clip(1, MOST_LANES).round().astype(int)
        least = LONG_ENOUGH if self.main else 130.0
        while True:
            edge = np.r_[0, np.flatnonzero(np.diff(k)) + 1, len(k)]
            size = np.diff(edge) * GRID
            if len(size) < 2 or size.min() >= least:
                break
            i = int(size.argmin())
            a, b = edge[i], edge[i + 1]
            beside = [k[j] for j in (a - 1, b) if 0 <= j < len(k)]
            k[a:b] = min(beside, key=lambda v: (abs(v - k[a]), v))
        self.lanes = k
        half = k * LANE / 2 + np.where(self.main, EDGE, EDGE_LINK)
        m = max(1, int(TAPER / GRID / 2))
        pad = np.r_[np.full(m, half[0]), half, np.full(m, half[-1])]
        self.half = np.convolve(pad, np.ones(2 * m + 1) / (2 * m + 1), 'valid')

    def normal(self):
        """To the right of every point."""
        d = np.gradient(self.x, axis=0)
        d /= np.maximum(1e-9, np.hypot(*d.T))[:, None]
        return np.stack([-d[:, 1], d[:, 0]], 1)

    def at(self, s, v=None):
        v = self.x if v is None else v
        return np.interp(s, self.u, v) if v.ndim == 1 else np.stack([np.interp(s, self.u, v[:, k]) for k in range(v.shape[1])], -1)

    def between(self, a, b):
        """Where the line needs points between two of its points."""
        n = math.ceil((b - a) / GRID)
        s = np.linspace(a, b, n + 1)
        x, h, out, i = self.at(s), self.at(s, self.half), [], 0
        while i < n:
            j = i + 1
            while j < n and s[j + 1] - s[i] <= LONGEST:
                t = ((s[i + 1:j + 1] - s[i]) / (s[j + 1] - s[i]))[:, None]
                off = np.hypot(*(x[i] + (x[j + 1] - x[i]) * t - x[i + 1:j + 1]).T).max()
                if off > SAG or np.abs(h[i] + (h[j + 1] - h[i]) * t[:, 0] - h[i + 1:j + 1]).max() > SAG:
                    break
                j += 1
            if j < n:
                out.append(float(s[j]))
            i = j
        return out

    def tags(self, s):
        """The tags of the way at some distance."""
        i = int(np.searchsorted(self.s[self.first][1:], s, 'right'))
        return self.ways[i]['tags']


def lanes(w):
    t = w['tags']
    return int(t['lanes']) if t.get('lanes', '').isdigit() else 1 if t['highway'].endswith('_link') else 2


def is_fast(w):
    return not str(w['id']).startswith('turn') and w['tags']['highway'].removesuffix('_link') in FAST and w['tags'].get('oneway', 'yes') == 'yes' and w['nodes'][0] != w['nodes'][-1]


def lines(ways, place):
    """Joins ways that carry on into each other."""
    starts, ends = defaultdict(list), defaultdict(list)
    fast = [w for w in ways if is_fast(w)]
    for i, w in enumerate(fast):
        starts[w['nodes'][0]].append(i); ends[w['nodes'][-1]].append(i)
    used = defaultdict(int)
    for w in ways:
        for k in w['nodes']:
            used[k] += 1
    def heading(w, at_end):
        p = np.array([place[str(k)] for k in w['nodes']], float)
        if at_end:
            p = p[::-1]
        d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
        m = min(25.0, d[-1])
        q = np.array([np.interp(m, d, p[:, k]) for k in (0, 1)]) - p[0]
        return (-q if at_end else q) / max(1e-9, math.hypot(*q))
    after, before = {}, {}
    for node in set(starts) & set(ends):
        found = []
        for i in ends[node]:
            for j in starts[node]:
                a, b = fast[i]['tags'], fast[j]['tags']
                straight = float(heading(fast[i], True) @ heading(fast[j], False))
                same = a['highway'].endswith('_link') == b['highway'].endswith('_link')
                both = same and not a['highway'].endswith('_link')
                alone = same and len(ends[node]) == len(starts[node]) == 1 and used[node] == 2   # nothing else is there: a bend
                if straight > (.0 if alone else .8) and i != j:
                    found.append((straight + .5 * same + .5 * both + .1 * (a.get('ref') == b.get('ref')) + .02 * (lanes(fast[i]) + lanes(fast[j])), i, j))
        for _, i, j in sorted(found, reverse=True):
            if i not in after and j not in before:
                after[i], before[j] = j, i
    out, seen = [], set()
    for i in sorted(range(len(fast)), key=lambda i: i in before):
        if i in seen:
            continue
        run = []
        while i is not None and i not in seen:
            seen.add(i); run.append(fast[i]); i = after.get(i)
        out.append(Line(run, place))
    return out


# --------------------------------------------------------------- smooth curves
def relax(x0, starts, weight, stiff, pairs=(), rounds=4000):
    """Points close to x0 in smooth curves. starts: where each line begins, and the end of the last. pairs: numbers i,
    j, parts f and vectors v, so that point i should be at v from a point between j and j + 1."""
    n = len(x0)
    inner = np.ones(n, bool)
    inner[starts[:-1]] = False; inner[np.array(starts[1:]) - 1] = False
    m = np.flatnonzero(inner)
    c = stiff[m][:, None]
    w = weight[:, None]
    if len(pairs):
        i, j, f, v, p = pairs
        f, p = f[:, None], p[:, None]
    bend = np.zeros((n, 1))
    bend[m] = c
    def add(out, at, e):
        for k in (0, 1):
            out[:, k] += np.bincount(at, e[:, k], n)
    def force(y):
        out = w * y
        e = bend[1:-1] * (y[:-2] - 2 * y[1:-1] + y[2:])
        out[:-2] += e; out[1:-1] -= 2 * e; out[2:] += e
        if len(pairs):
            e = p * (y[i] - (1 - f) * y[j] - f * y[j + 1])
            add(out, i, e); add(out, j, -(1 - f) * e); add(out, j + 1, -f * e)
        return out
    size = w.copy()
    np.add.at(size, m - 1, c); np.add.at(size, m, 4 * c); np.add.at(size, m + 1, c)
    goal = w * x0
    if len(pairs):
        np.add.at(size, i, p); np.add.at(size, j, (1 - f) ** 2 * p); np.add.at(size, j + 1, f ** 2 * p)
        e = p * v
        np.add.at(goal, i, e); np.add.at(goal, j, -(1 - f) * e); np.add.at(goal, j + 1, -f * e)
    y = x0.copy()
    r = goal - force(y)
    q = r / size
    was = (r * q).sum()
    for _ in range(rounds):
        if was < 1e-6 * n:
            break
        a = force(q)
        k = was / (q * a).sum()
        y += k * q; r -= k * a
        z = r / size
        now = (r * z).sum()
        q, was = z + now / was * q, now
    return y


def foot(p, line, near=None):
    """Where points are beside a line: distance along it, and how far to the right. near: only look around there.
    Points further away than 100 m may get any place that is at least as far."""
    a, b = line.x[:-1], line.x[1:]
    low, high = np.minimum(a, b), np.maximum(a, b)
    s, off = np.empty(len(p)), np.empty(len(p))
    for k in range(0, len(p), 50):   # points that follow each other are close together
        q = p[k:k + 50]
        some = ((low < q.max(0) + 100) & (high > q.min(0) - 100)).all(1)
        if near is not None:
            some &= (line.u[:-1] > near[k:k + 50].min() - 120) & (line.u[1:] < near[k:k + 50].max() + 120)
        m = np.flatnonzero(some)
        if not len(m):
            s[k:k + 50], off[k:k + 50] = 0, 1e4
            continue
        d = b[m] - a[m]
        rel = q[:, None] - a[m][None]
        t = ((rel * d).sum(2) / np.maximum(1e-9, (d * d).sum(1))).clip(0, 1)
        far = np.hypot(*(rel - d * t[..., None]).transpose(2, 0, 1))
        if near is not None:
            far = far + 1e4 * (np.abs(line.u[m][None] - near[k:k + 50, None]) > 120)
        i, r = far.argmin(1), np.arange(len(q))
        s[k:k + 50] = line.u[m[i]] + t[r, i] * (line.u[m[i] + 1] - line.u[m[i]])
        side = d[i, 0] * rel[r, i, 1] - d[i, 1] * rel[r, i, 0]
        off[k:k + 50] = np.where(side > 0, 1, -1) * far[r, i]
    return s, off


def mean_along(v, length, use=None):
    """Mean over the points around each one, those further away counting less."""
    use = np.ones(len(v)) if use is None else use.astype(float)
    r = int(3 * length / GRID)
    k = np.exp(-.5 * (np.arange(-r, r + 1) * GRID / length) ** 2)
    pad = lambda a: np.convolve(np.pad(a, r), k, 'valid')
    return pad(v * use) / np.maximum(1e-9, pad(use))


def side_by_side(mains, starts, exact=False):
    """Which points of motorways have the other direction beside them on the left, for relax. Also notes at each line
    which one that is, for the strip between them."""
    found = []
    boxes = [(l.x.min(0) - BESIDE, l.x.max(0) + BESIDE) for l in mains]
    for a, line in enumerate(mains):
        best = np.full(len(line.x), BESIDE)
        other, at = np.full(len(line.x), -1), np.zeros(len(line.x))
        d = np.gradient(line.x, axis=0); d /= np.maximum(1e-9, np.hypot(*d.T))[:, None]
        for b, o in enumerate(mains):
            if a == b or (boxes[a][0] > boxes[b][1]).any() or (boxes[b][0] > boxes[a][1]).any():
                continue
            s, off = foot(line.x, o)
            e = np.gradient(o.x, axis=0); e /= np.maximum(1e-9, np.hypot(*e.T))[:, None]
            facing = (d * o.at(s, e)).sum(1)
            ok = (facing < -.94) & (off < 0) & (-off < best) & (s > 1) & (s < o.long - 1)
            best[ok], other[ok], at[ok] = -off[ok], b, s[ok]
        line.other, line.beside, line.gap = other, at, best
    if exact:   # only what is there
        return ()
    for a, line in enumerate(mains):
        for b in set(line.other.tolist()) - {-1}:
            o, use = mains[b], line.other == b
            if use.sum() * GRID < 60:
                line.other[use] = -1
                continue
            both = line.half + o.at(line.beside, o.half)
            strip = mean_along(line.gap, EVEN, use) - both
            gap = both + mean_along(np.where(strip < GRASSY, STRIP, strip), 45.0, use)
            line.gap = np.where(use, gap, line.gap)
            i = np.flatnonzero(use)
            j = (line.beside[i] / o.long * (len(o.u) - 1)).clip(0, len(o.u) - 1.001)
            f = j - j.astype(int)
            e = np.gradient(o.x, axis=0)
            e = o.at(line.beside[i], e); e /= np.hypot(*e.T)[:, None]
            left = np.stack([e[:, 1], -e[:, 0]], 1)   # of the other direction, so towards this one
            # it holds firmly in the middle of a stretch, and loosely at its ends
            firm = mean_along(use.astype(float), 40.0)[i] ** 2
            found.append((starts[a] + i, starts[b] + j.astype(int), f, left * gap[i][:, None], 5.0 * firm * (1 - np.minimum(1, 2 * line.calm[i]))))
    return tuple(np.concatenate(v) for v in zip(*found)) if found else ()


def straighten(mains, held):
    """All motorways together, because the two directions depend on each other."""
    starts = np.r_[0, np.cumsum([len(l.x) for l in mains])]
    for l in mains:   # lanes that are left out were on the right, so the left edge of the road stays
        l.x = l.x - l.normal() * (mean_along(l.raw_lanes.clip(1, 6) - l.lanes, 12.0) * (1 - np.minimum(1, 2 * l.calm)))[:, None] * LANE / 2
    x0 = np.concatenate([l.x for l in mains])
    weight = np.concatenate([1 + 400 * np.minimum(1, 2 * l.calm) ** 2 for l in mains])
    for a, l in enumerate(mains):
        for end, i in ((l.keys[0], 0), (l.keys[-1], -1)):
            if end in held:
                k = (starts[a] if i == 0 else starts[a + 1] - 1)
                weight[k] = 1e4
                x0[k] = held[end]
    stiff = np.concatenate([np.where(l.link, SMOOTH_LINK * 1.6, SMOOTH) for l in mains])
    stiff = (stiff / GRID) ** 4
    y = relax(x0, starts, weight, stiff)
    for _ in range(3):
        for a, l in enumerate(mains):
            l.x = y[starts[a]:starts[a + 1]]
        pairs = side_by_side(mains, starts)
        y = relax(x0, starts, weight, stiff, pairs)
        far = np.hypot(*(y - x0).T)
        weight = np.where(weight < 1e3, weight * np.maximum(1, far / STRAY) ** 2, weight)
    for a, l in enumerate(mains):
        l.x = y[starts[a]:starts[a + 1]]
        l.done = True
    for _ in range(4):   # and where they are still too close for a barrier, both give way
        side_by_side(mains, starts, exact=True)
        push = []
        for l in mains:
            short = np.where(l.other >= 0, sum(np.where(l.other == b, o.at(l.beside, o.half), 0) for b, o in enumerate(mains)) + l.half + STRIP + .02 - l.gap, 0).clip(0)
            wide = np.lib.stride_tricks.sliding_window_view(np.pad(short, 8), 17).max(1)
            push.append(mean_along(wide, 14.0) * .5)
        for l, v in zip(mains, push):
            l.x = l.x + l.normal() * (v * (1 - np.minimum(1, 2 * l.calm)))[:, None]
    return np.hypot(*(y - x0).T)


# ------------------------------------------------------------------ slip roads
def turned(l):
    """The same line in the other direction."""
    o = copy.copy(l)
    o.x, o.half = l.x[::-1], l.half[::-1]
    return o


def leave(line, base, s_join, closed, tunnels=()):
    """The new beginning of a road that leaves another one near s_join, seen in the direction of traffic. Returns the
    number of the point where it takes up its old line, where it leaves the middle of the other road, and distances
    along that road, points and half widths in between. None if the two do not come apart."""
    look = min(len(line.x), int(650 / GRID))
    s, off = foot(line.x[:look], base, np.minimum(s_join + line.u[:look], base.long))
    room = base.at(s, base.half) + line.half[:look] + APART
    down = min((a for a, _ in tunnels if a > s_join + 30), default=None)
    if down is not None:
        clear = max(down - SINKS, s_join + RAMP_LINK[0] + LEAD)
        beside = (s > clear - 10) & (s < down) & (np.abs(off) < 30)
        if beside.any():
            side = np.sign(np.median(off[beside]))
            firm = np.minimum(np.clip((s - clear + 60) / 60, 0, 1), np.clip(1 - (s - down) / 40, 0, 1))
            push = np.maximum(0, room - APART + WALLS - side * off) * firm * (np.abs(off) < 30)
            if push.max() < 9:
                off = off + side * push
                line.x[:look] = line.x[:look] + base.at(s, base.normal()) * (side * push)[:, None]
    for less in (0, .8, 1.6):   # some never get quite clear before the other road itself joins a motorway
        out = np.flatnonzero((np.abs(off) > room - less) & (s > s_join - 20) & (s < base.long - 1))
        if len(out):
            break
    if not len(out) or out[0] < 1 or out[0] > look - 3:
        return None
    g = int(out[0])
    side = 1.0 if off[g] > 0 else -1.0
    if g > 12 and (-side * off[:g]).max() > 4:   # it runs beside the road on one side, and then crosses to the other
        last = int(np.flatnonzero(-side * off[:g] > .9 * (-side * off[:g]).max())[-1])
        t = np.clip((np.arange(g) - last) / (g - last), 0, 1)
        off[:g] = -side * (room[:g] + .3) * (1 - t) + off[g] * t
        line.x[:g] = base.at(s[:g]) + base.at(s[:g], base.normal()) * off[:g, None]
        g, side = max(3, last - round(DOWN / GRID)), -side
    ds = s[g + 2] - s[g - 1]
    if ds < 1:
        return None
    slope = max(.02, side * (off[g + 2] - off[g - 1]) / ds)
    short, long = RAMP if base.main else RAMP_LINK
    start = max(0.0, float(base.at(s[g], base.half) - line.half[g]))
    rise = side * off[g] - start
    length = min(long, max(short, 2.2 * rise / slope))
    first = 1.0
    for a, b in closed:   # not from inside a tunnel or on a river bridge
        if a < s_join < b:
            return None
        if b <= s_join:
            first = max(first, b)
    length = min(length, s[g] - first - LEAD)
    if length < 12:
        return None
    s0 = s[g] - length
    at = np.linspace(s0, s[g], max(3, round(length / GRID)) + 1)[:-1]
    u = (at - s0) / length
    if slope * length <= 2 * rise:   # a cubic curve from along the road to the direction in which it leaves
        grow = u * u * (3 - 2 * u) * rise + (u ** 3 - u * u) * slope * length
    else:
        grow = rise * u ** (slope * length / rise)
    half = line.half[g] + (min(line.half[g], base.at(s0, base.half)) - line.half[g]) * np.maximum(0, 1 - 2 * u)
    d = np.maximum(0, base.at(at, base.half) - half) * (1 - u) + start * u + grow
    p = base.at(at) + base.at(at, base.normal()) * side * d[:, None]
    return g, s0 - LEAD, at, p, half


def bring(l, at_end, p):
    """Moves the beginning or the end of a line to a point. The rest of it follows less and less, and its other end stays."""
    shift = p - l.x[-1 if at_end else 0]
    left = np.maximum(0, 1 - (l.long - l.u if at_end else l.u) / min(l.long, max(40.0, 6 * math.hypot(*shift))))[:, None]
    l.x = l.x + shift * left * left * (3 - 2 * left)


def meet(all_lines):
    """Makes lines begin and end exactly on the roads they belong to. These may have moved after a line was joined to them,
    and if both put the same node into different places, the road folds back on itself there."""
    on = defaultdict(list)
    for l in all_lines:
        for s, k in [*zip(l.s[1:-1], l.keys[1:-1]), *l.extra]:
            on[k].append((l, float(s)))
    for l in sorted(all_lines, key=lambda l: (not l.main, -l.long)):
        for at_end in (False, True):
            there = [(o.main, o.long, o.at(s)) for o, s in on[l.keys[-1 if at_end else 0]] if o is not l]
            if there:
                bring(l, at_end, max(there, key=lambda t: t[:2])[2])


def rebuild(l, base, at_end, g, s_node, at, p, half, node):
    """Replaces the beginning of a line, or its end, by points beside another one."""
    o, b = (turned(l), turned(base)) if at_end else (l, base)
    old = o.u[g]
    x = np.concatenate([b.at(np.array([s_node])), p, o.x[g:]])
    h, lanes_ = np.r_[half[0], half, o.half[g:]], np.r_[np.full(len(p) + 1, o.lanes[::-1][g] if at_end else o.lanes[g]), o.lanes[::-1][g:] if at_end else o.lanes[g:]]
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(x, axis=0).T))]
    new, end = s[len(p) + 1], s[-1]
    def move(v):   # distances along the old line on the new one
        v = np.asarray(v, float)
        return np.where(v < old, v / old * new, np.interp(v, o.u[g:], s[len(p) + 1:]))
    flip = (lambda v, long: long - v) if at_end else (lambda v, long: v)
    long = l.long
    l.s = flip(move(flip(l.s, long)), end)
    l.extra = [(float(flip(move(flip(v, long)), end)), k) for v, k in l.extra]
    l.over = [tuple(sorted(float(flip(move(flip(v, long)), end)) for v in (p_, q_))) + (t,) for p_, q_, t in l.over]
    # there it is as high above the ground as the road beside it
    marks = [0.0]
    spots = np.r_[s_node, at, at[-1] + GRID]
    tags = [base.tags(base.long - v if at_end else v) for v in spots]
    kind = [(t.get('bridge'), t.get('layer')) for t in tags]
    cut = [0] + [i for i in range(1, len(kind) - 1) if kind[i] != kind[i - 1]] + [len(kind) - 1]
    for i, j in zip(cut, cut[1:]):
        l.over.append(tuple(sorted(float(flip(s[k], end)) for k in (i, j))) + ({'bridge': kind[i][0], 'layer': kind[i][1]},))
    n = max(2, round(end / GRID))
    u = np.linspace(0, end, n + 1)
    x = np.stack([np.interp(u, s, x[:, k]) for k in (0, 1)], 1)
    h, k = np.interp(u, s, h), lanes_[np.searchsorted(s, u).clip(0, len(s) - 1)]
    weight = np.ones(n + 1)
    weight[u < s[2] + 1] = 1e4; weight[-2:] = 1e4
    x = relax(x, np.array([0, n + 1]), weight, np.full(n + 1, ((SMOOTH_LINK if not l.main else 25.0) / GRID) ** 4))
    l.u, l.long = u, float(end)
    l.x, l.half, l.lanes = (v[::-1] for v in (x, h, k)) if at_end else (x, h, k)
    l.keys[-1 if at_end else 0] = node


def tidy(ways, place, river_bridges=()):
    """Changes ways and place. Every fast way gets 'halves' and 'lanes_at': half its width, and how many lanes it has,
    at each of its nodes. Returns the lines."""
    before = dict(place)
    all_lines = lines(ways, place)
    mains = [l for l in all_lines if l.main]
    for l in all_lines:
        l.widths(l.raw_lanes)
    side_by_side(mains, (), exact=True)
    wanted = [np.where(l.other >= 0, (l.raw_lanes + sum(np.where(l.other == b, o.at(l.beside, o.raw_lanes), 0) for b, o in enumerate(mains))) / 2, l.raw_lanes) for l in mains]
    for l, v in zip(mains, wanted):   # as many lanes in both directions
        l.widths(mean_along(v, 250.0) - .1)
    used = defaultdict(set)
    for w in ways:
        for k in w['nodes']:
            used[k].add(id(w))
    inside = {}   # node: (line, its number there), for nodes that are not at its ends
    for l in all_lines:
        for i, k in enumerate(l.keys[1:-1], 1):
            inside.setdefault(k, (l, i))
    ends = defaultdict(list)
    for l in all_lines:
        ends[l.keys[0]].append(l); ends[l.keys[-1]].append(l)
    mine = {id(w) for l in all_lines for w in l.ways}
    held = {k: np.array(place[str(k)]) for k in ends if k not in inside and (used[k] - mine or len(ends[k]) > 1)}   # they end on a street
    def closed(l, bridges):
        """Where a line is in a tunnel, or on a bridge over the river."""
        return [(float(l.s[a]), float(l.s[a + len(w['nodes']) - 1])) for w, a in zip(l.ways, l.first)
                if 'tunnel' in w['tags'] or bridges and w['tags'].get('name') in river_bridges]
    for l in mains:
        l.calm = np.zeros(len(l.x))   # 1 where it ends on a street, 0 further away
        for key, d in ((l.keys[0], l.u), (l.keys[-1], l.long - l.u)):
            if key in held and used[key] - mine:
                l.calm = np.maximum(l.calm, 1 - d / CALM)
        raw = mean_along(l.raw_lanes, 20.0) * LANE / 2 + EDGE
        l.half = l.half + (np.minimum(l.half, raw) - l.half) * np.minimum(1, 2 * l.calm)
    moved = straighten(mains, held)
    report = {'lines': len(all_lines), 'motorways': len(mains), 'moved': round(float(moved.max()), 1), 'joined': 0, 'as they were': []}

    def smooth(l):
        x0, weight = l.x, np.ones(len(l.x))
        for i, k in ((0, l.keys[0]), (-1, l.keys[-1])):
            if k in held or k in inside:
                weight[i] = 1e4
        for _ in range(3):
            y = relax(x0, np.array([0, len(x0)]), weight, np.full(len(x0), (SMOOTH_LINK / GRID) ** 4))
            weight = np.where(weight < 1e3, weight * np.maximum(1, np.hypot(*(y - x0).T) / STRAY_LINK) ** 2, weight)
        l.x = y

    def attach(l, at_end):
        """Gives a line a new beginning or end along the road it belongs to."""
        key = l.keys[-1 if at_end else 0]
        if key not in inside or inside[key][0] is l or not inside[key][0].done:
            return
        base, i = inside[key]
        s_join, shut, under = float(base.s[i]), closed(base, True), [] if closed(l, False) else closed(base, False)
        if at_end:
            got = leave(turned(l), turned(base), base.long - s_join, *([(base.long - q, base.long - p) for p, q in v] for v in (shut, under)))
        else:
            got = leave(l, base, s_join, shut, under)
        if not got:   # it still ends in the middle of the road, which may have moved
            report['as they were'].append(tuple(round(v) for v in place[str(key)]))
            bring(l, at_end, base.at(s_join))
            return
        report['joined'] += 1
        s_real = base.long - got[1] if at_end else got[1]
        near = [(abs(s - s_real), k) for s, k in list(zip(base.s.tolist(), base.keys))[1:-1] + base.extra if abs(s - s_real) < 2.5]
        node = min(near)[1] if near else f'join{len(place)}'
        if not near:
            base.extra.append((s_real, node))
            place[node] = tuple(base.at(s_real))
        needed.add(node)
        rebuild(l, base, at_end, *got, node)

    needed = set()
    for l in mains:   # motorways that split
        for at_end in (False, True):
            attach(l, at_end)
    todo = [l for l in all_lines if not l.main]
    for l in todo:
        smooth(l)
    while todo:
        ready = [l for l in todo if all(k not in inside or inside[k][0].done or inside[k][0] is l for k in (l.keys[0], l.keys[-1]))]
        for l in ready or [max(todo, key=lambda l: l.long)]:
            for at_end in (False, True):
                attach(l, at_end)
            l.done = True
            todo.remove(l)
    meet(all_lines)
    write(all_lines, ways, place, needed)
    for w in ways:   # the turns between the two directions at the edge of the map come along
        if str(w['id']).startswith('turn'):
            p = np.array([before[str(k)] for k in w['nodes']])
            t = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
            t = (t / t[-1])[:, None]
            a, b = (np.array(place[str(w['nodes'][i])]) - p[i] for i in (0, -1))
            for k, q in zip(w['nodes'][1:-1], (p + a * (1 - t) + b * t)[1:-1]):
                place[str(k)] = tuple(q)
    return all_lines, report


def write(all_lines, ways, place, needed):
    """Puts the lines back into the street data."""
    mine = {id(w) for l in all_lines for w in l.ways}
    needed = needed | {k for w in ways if id(w) not in mine for k in w['nodes']} | {k for l in all_lines for k in (l.keys[0], l.keys[-1])}
    fresh, count = [], 0
    for number, l in enumerate(all_lines):
        # stretches with the same tags
        marks = {0.0, l.long} | {float(l.s[i]) for i in l.first} | {v for a, b, _ in l.over for v in (a, b)}
        marks = sorted(marks)
        spans = []
        for a, b in zip(marks, marks[1:]):
            m = (a + b) / 2
            i = int(np.searchsorted(l.s[l.first][1:], m, 'right'))
            over = next((t for p, q, t in reversed(l.over) if p <= m <= q), None)
            if spans and (b - a < 1.5 or spans[-1][2:] == (i, over)):
                spans[-1] = (spans[-1][0], b, *spans[-1][2:])
            elif spans and spans[-1][1] - spans[-1][0] < 1.5:
                spans[-1] = (spans[-1][0], b, i, over)
            else:
                spans.append((a, b, i, over))
        fixed = sorted([(float(s), k) for s, k in zip(l.s, l.keys) if k in needed] + l.extra)
        for s, k in fixed:
            place[str(k)] = tuple(l.at(s).tolist())
        names = {round(s, 3): k for s, k in fixed}
        def name(s):
            nonlocal count
            near = [k for v, k in fixed if abs(v - s) < .8]
            if near:
                return near[0]
            if round(s, 3) not in names:
                count += 1
                names[round(s, 3)] = k = f'way{count}'
                place[k] = tuple(l.at(s).tolist())
            return names[round(s, 3)]
        reused = set()
        for a, b, i, over in spans:
            w = l.ways[i]
            if i in reused:
                w = {**w}
            else:
                reused.add(i)
            fresh.append(w)
            w['line'] = number
            stops = [(a, name(a))] + [(s, k) for s, k in fixed if a + .8 <= s <= b - .8] + [(b, name(b))]
            nodes, at = [], []
            for (p, k), (q, _) in zip(stops, stops[1:]):
                nodes.append(k); at.append(p)
                for s in l.between(p, q):
                    count += 1
                    nodes.append(f'way{count}'); at.append(s)
                    place[nodes[-1]] = tuple(l.at(s).tolist())
            nodes.append(stops[-1][1]); at.append(b)
            at = np.array(at)
            w['along'] = at.tolist()
            w['nodes'], w['halves'] = nodes, l.at(at, l.half).round(2).tolist()
            w['lanes_at'] = l.lanes[np.round(at / l.long * (len(l.u) - 1)).astype(int)].tolist()
            w['tags'] = {**w['tags'], 'lanes': str(max(w['lanes_at']))}
            if over is not None:
                w['tags'] = {k: v for k, v in {**w['tags'], **over}.items() if v is not None}
    ways[:] = [w for w in ways if id(w) not in mine] + fresh


# ------------------------------------------------------------ between the directions
def strips(all_lines):
    """The ground between the two directions of every motorway: runs of (point on the left edge of one, on that of
    the other, number of the first line and distance along it, the same for the second)."""
    mains = [(n, l) for n, l in enumerate(all_lines) if l.main]
    side_by_side([l for _, l in mains], (), exact=True)
    out = []
    for a, (n, l) in enumerate(mains):
        for b in sorted(set(l.other.tolist()) - {-1}):
            m, o = mains[b]
            if b < a and (o.other == a).sum() > 12:
                continue   # already there from the other side
            p = l.x - l.normal() * l.half[:, None]
            q = o.at(l.beside) - o.at(l.beside, o.normal()) * o.at(l.beside, o.half)[:, None]
            edge = np.flatnonzero(np.diff(np.r_[False, l.other == b, False].astype(int)))
            for i, j in zip(edge[::2], edge[1::2]):
                if j - i > 3:
                    out.append([(p[k], q[k], n, float(l.u[k]), m, float(l.beside[k])) for k in range(i, j)])
    return out
