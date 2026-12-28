"""Fewer triangles for a mesh, with the points it has: a point slides onto a neighbour where that changes the shape least.
Points on a seam of the picture or on an open edge stay, so nothing tears and every point keeps its colour and its bones."""
import heapq

import numpy as np


def thin(pos, tri, goal, look=None, most=np.inf):
    """pos: N x 3; tri: M x 3 point numbers; look: N x k more numbers that must stay in place, such as the place in the picture, in metres;
    most: how far a surface may move, in the units of pos. Returns the triangles that are left and, for each, its old row."""
    _, same = np.unique(pos.round(5), axis=0, return_inverse=True)
    same = same.ravel()
    faces = {i: list(map(int, t)) for i, t in enumerate(tri) if len(set(same[t])) == 3}
    used = np.unique(tri)
    count = np.bincount(same[used], minlength=same.max() + 1)
    edges = {}
    for t in faces.values():
        for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
            k = tuple(sorted((same[a], same[b])))
            edges[k] = edges.get(k, 0) + 1
    open_edge = {v for k, n in edges.items() if n != 2 for v in k}
    # Distance to the plane of a triangle in all numbers at once (Garland and Heckbert 1998): x'Ax + 2b'x + c.
    x = pos if look is None else np.hstack([pos, look])
    dim = x.shape[1]
    W, near, Q = np.zeros(len(pos)), {}, np.zeros((len(pos), dim + 1, dim + 1))
    for i, t in faces.items():
        a, b, c = pos[t]
        n = np.cross(b - a, c - a)
        size = np.linalg.norm(n)
        p, d1, d2 = x[t[0]], x[t[1]] - x[t[0]], x[t[2]] - x[t[0]]
        e1 = d1 / max(np.linalg.norm(d1), 1e-12)
        e2 = d2 - (d2 @ e1) * e1
        e2 = e2 / max(np.linalg.norm(e2), 1e-12)
        A = np.eye(dim) - np.outer(e1, e1) - np.outer(e2, e2)
        q = np.zeros((dim + 1, dim + 1))
        q[:dim, :dim], q[:dim, dim], q[dim, :dim], q[dim, dim] = A, -A @ p, -A @ p, p @ A @ p
        for v in t:
            near.setdefault(v, set()).add(i)
            Q[v] += q * size
            W[v] += size
    free = {v for v in near if count[same[v]] == 1 and same[v] not in open_edge}
    heap, age = [], dict.fromkeys(near, 0)

    def offer(u):
        if u not in free or not near[u]:
            return
        best = None
        for v in {w for i in near[u] for w in faces[i]} - {u}:
            h = np.append(x[v], 1)
            cost = h @ (Q[u] + Q[v]) @ h + 1e-7 * np.sum((pos[u] - pos[v]) ** 2)
            if cost > most * most * (W[u] + W[v]):
                continue
            if best is None or cost < best[0]:
                best = (cost, v)
        if best:
            heapq.heappush(heap, (best[0], u, best[1], age[u]))

    for u in free:
        offer(u)
    while len(faces) > goal and heap:
        _, u, v, when = heapq.heappop(heap)
        if when != age[u] or not near[u]:
            continue
        ok = True
        for i in near[u]:
            t = faces[i]
            if v in t:
                continue
            old = np.cross(pos[t[1]] - pos[t[0]], pos[t[2]] - pos[t[0]])
            w = [v if y == u else y for y in t]
            new = np.cross(pos[w[1]] - pos[w[0]], pos[w[2]] - pos[w[0]])
            if old @ new < 0.25 * np.linalg.norm(old) * np.linalg.norm(new) or not new.any():
                ok = False
                break
        if not ok:
            continue
        for i in list(near[u]):
            t = faces[i]
            if v in t:
                for y in t:
                    near[y].discard(i)
                del faces[i]
            else:
                faces[i] = [v if y == u else y for y in t]
                near[v].add(i)
        near[u] = set()
        Q[v] += Q[u]
        W[v] += W[u]
        for w in {w for i in near[v] for w in faces[i]}:
            age[w] += 1
            offer(w)
    rows = sorted(faces)
    return np.array([faces[i] for i in rows], int), np.array(rows)
