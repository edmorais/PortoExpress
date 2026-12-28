"""Single buildings that are wrong in the Blender map, found by looking: outlines around a whole group of houses that
became one block, and heights that were counted from the wrong side of a slope."""
import numpy as np

NEAR = 1.5   # metres that a corner of the box around a building may be away from the one written down here
# the box around a building: x and z of two corners. Then its height in metres, or None to take it away
MENDED = [
    # The hotel below the Gaia end of the upper deck of the Luís I bridge. Its houses go down the slope to Rua de Cabo Simão: the
    # twelve floors are all of them together, and only the uppermost two look over the deck
    ((2280.4, 2609.8, 2413.1, 2694.2), None),
    ((2303, 2676, 2327, 2692), 12.5),
    ((2299, 2661, 2336, 2682), 13),
]


def mend(pos, tri, label):
    """Changes heights in pos. Returns the numbers of the shapes that go away."""
    n, xz = label.max() + 1, pos[:, [0, 2]]
    low, high, top = np.full((n, 2), 1e9), np.full((n, 2), -1e9), np.zeros(n)
    np.minimum.at(low, label, xz); np.maximum.at(high, label, xz); np.maximum.at(top, label, pos[:, 1])
    gone = []
    for box, height in MENDED:
        found = np.flatnonzero(np.abs(np.concatenate([low, high], 1) - box).max(1) < NEAR).tolist()
        print('mended building', box, 'found', len(found), 'height', [round(float(top[k]), 1) for k in found], '->', height)
        for k in found:
            if height is None:
                gone.append(k)
            else:
                pos[label == k, 1] *= height / top[k]
    return gone
