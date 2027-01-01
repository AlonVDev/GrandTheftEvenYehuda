"""What moves in a face, for every point of a White City person: how far an eyelid goes, how much a point belongs to the lower jaw, and where the mouth is."""
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

# The longest way of an eyelid, metres: a signed byte holds a part of it.
LID = 0.016


def mouth(pos, nrm, tri, eye):
    """Height, depth and half the width of the line between the lips, from where the lips touch: there two skins look at each other."""
    used = np.unique(tri)
    p, n = pos[used], nrm[used]
    near = (abs(p[:, 0]) < 0.035) & (p[:, 1] < eye[1] - 0.045) & (p[:, 1] > eye[1] - 0.1) & (p[:, 2] > eye[2] - 0.012)
    up, down = p[near & (n[:, 1] > 0.35)], p[near & (n[:, 1] < -0.35)]
    d, k = cKDTree(down).query(up, distance_upper_bound=0.0022)
    ok = np.isfinite(d)
    touch = (up[ok] + down[k[ok]]) / 2
    mid = touch[abs(touch[:, 0]) < 0.008]
    y = np.median(mid[:, 1])
    touch = touch[abs(touch[:, 1] - y) < 0.007]
    wide = min(0.030, max(0.019, np.percentile(abs(touch[:, 0]), 97)))
    return float(y), float(mid[abs(mid[:, 1] - y) < 0.004][:, 2].max()), float(wide), touch


def jaw(pos, nrm, tri, eye):
    """0 for what belongs to the skull, 1 for the chin, the lower lip, the tongue and the lower teeth; and the mouth."""
    y, z, wide, touch = mouth(pos, nrm, tri, eye)
    out, used = np.zeros(len(pos)), np.unique(tri)
    # The line between the lips bends a little: its height across the mouth.
    fit = np.polyfit(abs(touch[:, 0]), touch[:, 1], 2) if len(touch) > 12 else np.array([0, 0, y])
    p, n = pos[used], nrm[used]
    line = np.polyval(fit, np.minimum(abs(p[:, 0]), wide))
    under = line - p[:, 1]
    soft = np.clip((abs(p[:, 0]) - wide) / 0.02, 0, 1) * 0.012 + 1e-4
    w = np.clip(under / soft * 0.5 + 0.5, 0, 1)
    # Where the lips touch, the side a skin looks to says which lip it is.
    close = (abs(under) < 0.0035) & (abs(p[:, 0]) < wide) & (p[:, 2] > z - 0.02)
    w[close] = np.where(n[close, 1] > 0.05, 1, np.where(n[close, 1] < -0.05, 0, w[close]))
    # A mouth opens like an almond: most in the middle, hardly at its corners.
    side = np.clip(abs(p[:, 0]) / wide, 0, 1.25) ** 2
    w *= 1 - np.clip(0.72 * side, 0, 0.8) * np.exp(-((under / 0.016) ** 2)) * (p[:, 2] > z - 0.03)
    # The neck and the back of the head stay.
    w *= np.clip((p[:, 1] - (y - 0.075)) / 0.03, 0, 1) * np.clip((p[:, 2] - (eye[2] - 0.095)) / 0.045, 0, 1) * (p[:, 1] < eye[1] - 0.02)
    out[used] = w
    # Teeth and tongue are parts of their own, each as a whole above or below.
    _, same = np.unique(pos.round(5), axis=0, return_inverse=True)
    same = same.ravel()
    t = same[tri]
    N = same.max() + 1
    _, part = connected_components(coo_matrix((np.ones(len(t) * 2), (np.r_[t[:, 0], t[:, 1]], np.r_[t[:, 1], t[:, 2]])), (N, N)), directed=False)
    mine = part[same]
    for k in np.unique(mine[used]):
        v = used[mine[used] == k]
        lo, hi = pos[v].min(0), pos[v].max(0)
        if hi[1] < eye[1] - 0.03 and lo[1] > eye[1] - 0.13 and abs(pos[v]).max(0)[0] < 0.035:
            # One piece with both rows of teeth and the gums is cut at the line; a single tooth goes as a whole.
            out[v] = (pos[v][:, 1] < y) if hi[1] - lo[1] > 0.016 else float((lo[1] + hi[1]) / 2 < y)
    return out, {"y": round(y, 4), "z": round(z, 4), "wide": round(wide, 4)}


def _front(p, mouth):
    """The lips as one sees them, not the teeth behind."""
    near = (abs(p[:, 0]) < 0.006) & (abs(p[:, 1] - mouth["y"]) < 0.012)
    return p[:, 2] > p[near][:, 2].max() - 0.02


def under_cloth(pos, nrm, skin, cloth, top, arm, trunk, deep=0.009, past=0.03, seen=0.05):
    """What clothes cover goes in, so that it doesn't come through them in a step: `skin` under `cloth`, and it gets as full as it was only
    `past` metres beyond the edge of a sleeve or a hem. Nothing above `top` metres moves. Changes pos, and says which points nobody can ever see: further than `seen` metres in, and well below a neckline.
    Cloth hangs up to ten centimetres off a belly, but what is that near to a hand (`arm`: points of arms, `trunk`: of hips to chest) is only the trousers beside it."""
    gone = np.zeros(len(pos), bool)
    v, c = np.unique(skin), pos[np.unique(cloth)]
    if not len(v) or not len(c):
        return gone
    d, k = cKDTree(c).query(pos[v], k=5, distance_upper_bound=0.1)
    k[~np.isfinite(d)] = 0
    way = c[k] - pos[v][:, None]
    out = np.einsum("ijk,ik->ij", way, nrm[v])
    covered = (np.where(d < 0.035, out > 0.0005, np.isfinite(d) & (out > 0.55 * d) & ~arm[v][:, None])).sum(1) >= 4
    c = np.unique(cloth)
    covered |= trunk[v] & inside(pos, v, c[trunk[c]])
    covered = covered[cKDTree(pos[v]).query(pos[v], k=12)[1]].mean(1) > 0.5
    if not covered.any() or covered.all():
        return gone
    gone[v] = covered & (cKDTree(pos[v][~covered]).query(pos[v])[0] > seen) & (pos[v][:, 1] < top - 0.32)
    far = cKDTree(pos[v][covered]).query(pos[v])[0]
    share = np.clip(1 - far / past, 0, 1) * np.clip((top - pos[v][:, 1]) / 0.03, 0, 1)
    # On a trunk towards its middle: the inner side of a waistband looks the other way.
    way = nrm[v].copy()
    if trunk[v].any():
        flat = pos[v] - pos[v][trunk[v]].mean(0)
        flat[:, 1] = 0
        way[trunk[v]] = (flat / np.maximum(np.linalg.norm(flat, axis=1, keepdims=True), 0.01))[trunk[v]]
    pos[v] -= way * (deep * share * share * (3 - 2 * share))[:, None]
    return gone


def inside(pos, points, cloth):
    """Which points of a trunk have cloth further out at the same height and in the same direction, however loosely it hangs."""
    mid = pos[cloth][:, [0, 2]].mean(0)

    def place(p):
        flat = p[:, [0, 2]] - mid
        return np.hypot(*flat.T), np.floor(np.arctan2(*flat.T) / np.pi * 16).astype(int) + 16, np.floor(p[:, 1] / 0.025).astype(int) + 2

    far, turn, high = place(pos[cloth])
    most = np.zeros((34, max(high.max() + 3, 120)))
    np.maximum.at(most, (turn, high), far)
    far, turn, high = place(pos[points])
    return most[turn, np.minimum(high, most.shape[1] - 1)] > far - 0.012


def hang_on(pos, skin, weight, shirt, trousers, soft=0.004, near_by=0.06):
    """The hem of a shirt goes with the legs it hangs on, or a thigh would come through it in every step; a dress (`soft`) is
    shared by both legs. Changes skin and weight."""
    s, t = np.unique(shirt), np.unique(trousers)
    if not len(s) or not len(t):
        return
    full = np.zeros((len(pos), 256), np.float32)
    for i in range(4):
        np.add.at(full, (np.arange(len(pos)), skin[:, i]), weight[:, i] / 255.0)
    d, k = cKDTree(pos[t]).query(pos[s], k=6 if soft < 0.01 else 40, distance_upper_bound=near_by)
    near = np.where(np.isfinite(d), 1 / (d + soft), 0)
    # A cuff that hangs beside the thigh stays with its arm.
    some = (near.sum(1) > 0) & (full[s][:, 4:10].sum(1) < 0.1)
    s, k, near = s[some], np.where(np.isfinite(d), k, 0)[some], near[some] / near[some].sum(1, keepdims=True)
    legs = np.einsum("ij,ijk->ik", near, full[t][k])
    share = np.clip(legs[:, [10, 11, 13, 14]].sum(1) * 3, 0, 1)[:, None]
    mixed = full[s] * (1 - share) + legs * share
    four = np.argsort(-mixed, 1)[:, :4]
    w = np.take_along_axis(mixed, four, 1)
    w = np.round(w / w.sum(1, keepdims=True) * 255).astype(int)
    w[:, 0] += 255 - w.sum(1)
    skin[s], weight[s] = four, w


def calm_lips(pos, mouth, part, flat=0.0042, thin=0.68):
    """Lips that pout less: back towards the teeth and lower, about the line between them. Changes pos."""
    v = np.unique(part)
    p = pos[v]
    k = np.exp(-(((p[:, 1] - mouth["y"]) / 0.011) ** 2) - (p[:, 0] / (mouth["wide"] * 0.85)) ** 4) * _front(p, mouth)
    pos[v, 1] = mouth["y"] + (p[:, 1] - mouth["y"]) * (1 - (1 - thin) * k)
    pos[v, 2] -= flat * k


def fine_face(pos, mouth, eye, part, woman):
    """Finer features, still somebody made up: a slimmer jaw and nose, higher cheekbones and, for women, fuller lips. Changes pos."""
    v = np.unique(part)
    p = pos[v].copy()
    x, y, z = abs(p[:, 0]), p[:, 1] - eye[1], p[:, 2] - eye[2]
    ahead = np.clip((z + 0.075) / 0.05, 0, 1)
    jaw = np.exp(-(((y + 0.098) / 0.034) ** 2)) * ahead
    nose = np.exp(-(((y + 0.036) / 0.016) ** 2) - (x / 0.02) ** 4) * (z > 0.005)
    bone = np.exp(-(((y + 0.03) / 0.018) ** 2) - ((x - 0.05) / 0.016) ** 2) * ahead
    pos[v, 0] *= 1 - (0.075 if woman else 0.03) * jaw - (0.15 if woman else 0.09) * nose + 0.02 * bone
    if woman:
        lips = np.exp(-(((p[:, 1] - mouth["y"]) / 0.0085) ** 2) - (x / (mouth["wide"] * 0.8)) ** 4) * _front(p, mouth)
        pos[v, 1] += (p[:, 1] - mouth["y"]) * 0.16 * lips
