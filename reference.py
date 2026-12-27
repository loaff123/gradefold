"""Independent exact small cases. No third-party libraries or Node imports."""

from fractions import Fraction as F
from itertools import permutations, product
from math import isfinite
from pathlib import Path
import json
import random
import subprocess

SEED = 803774
TRIANGLES = {
    "D": [(0, 1, 2), (0, 2, 3)],  # clockwise corners NW, NE, SE, SW
    "U": [(0, 1, 3), (1, 2, 3)],
}


def wedge(depths):
    """Clip a reference triangle to positive heights and integrate the fan."""
    vertices = [(0, 0, depths[0]), (1, 0, depths[1]), (0, 1, depths[2])]
    polygon = []
    for i, b in enumerate(vertices):
        a = vertices[i-1]
        if (a[2] > 0) != (b[2] > 0):
            t = F(a[2], a[2]-b[2])
            polygon.append((a[0]+t*(b[0]-a[0]), a[1]+t*(b[1]-a[1]), 0))
        if b[2] > 0:
            polygon.append(b)
    volume = F(0)
    for i in range(2, len(polygon)):
        a, b, c = polygon[0], polygon[i-1], polygon[i]
        # Determinant is the area fraction of the original triangle.
        det = (b[0]-a[0])*(c[1]-a[1]) - (b[1]-a[1])*(c[0]-a[0])
        volume += abs(det)*F(a[2]+b[2]+c[2], 3000)
    return volume


def split(depths):
    cut, fill = wedge(depths), wedge([-v for v in depths])
    if cut-fill != F(sum(depths), 3000):
        raise ArithmeticError("clipping did not preserve signed volume")
    return cut, fill


def net_values(job, shift, errors):
    """All meshes and both yield endpoints at a specified error field."""
    stride = len(job["z"][0])
    depth = [z - job["base"] - c*job["east"] - r*job["south"] - shift + errors[r*stride+c]
             for r, row in enumerate(job["z"]) for c, z in enumerate(row)]
    area = F(job["dx"]*job["dy"], 2_000_000)
    cells = []
    for r, row in enumerate(job["mask"]):
        for c, kind in enumerate(row):
            if kind == ".":
                continue
            p = r*stride+c
            heights = [depth[k] for k in (p, p+1, p+stride+1, p+stride)]
            choices = []
            for name in ("DU" if kind == "?" else kind):
                parts = [split([heights[i] for i in tri]) for tri in TRIANGLES[name]]
                choices.append(tuple(area*sum(v) for v in zip(*parts)))
            cells.append(choices)
    for mesh in product(*cells):
        cut, fill = map(sum, zip(*mesh))
        for y in sorted(set(job["yield"])):
            yield F(y, 1000)*cut-fill


def scan(j, stats, corners=False):
    n = len(j["z"])*len(j["z"][0])
    a, b = j["range"]
    errors = sorted({-j["error"], j["error"]})
    values, feasible = {}, []
    for k in range(a, b+1):
        nets = [x for e in errors for x in net_values(j, k, [e]*n)]
        stats["net_checks"] += len(nets)
        lo, hi = min(nets), max(nets)
        if corners and k == (a+b)//2 and len(errors) == 2:
            # Validate shared-vertex monotonicity without assuming it here.
            variants = [x for field in product(errors, repeat=n)
                        for x in net_values(j, k, field)]
            if (lo, hi) != (min(variants), max(variants)):
                raise ArithmeticError("vertex extremes")
            stats["independent_error_fields"] += 2**n
        values[k] = (lo, hi, max(abs(lo), abs(hi)))
        if -lo <= j["imports"] and hi <= j["exports"]:
            feasible.append(k)
    if feasible and feasible != list(range(feasible[0], feasible[-1]+1)):
        raise ArithmeticError("noncontiguous interval")
    stats["shifts"] += len(values)
    stats["empty"] += int(not feasible)
    stats["partial"] += int(0 < len(feasible) < len(values))
    optimum = min(x[2] for x in values.values())
    stats["ties"] += int(sum(x[2] == optimum for x in values.values()) > 1)
    window = [feasible[0], feasible[-1]] if feasible else None
    allowed = min(feasible, key=lambda s: (values[s][2], s)) if feasible else None
    stats["constrained_moves"] += int(allowed is not None and values[allowed][2] > optimum)
    alternatives = {}
    if not feasible:
        for name in ['imports','exports']:
            candidates = []
            for s, (lo, hi, _) in values.items():
                if name == 'imports' and hi <= j['exports']:
                    candidates.append((-lo, s))
                if name == 'exports' and -lo <= j['imports']:
                    candidates.append((hi, s))
            alternatives[name] = None
            if candidates:
                value, shift = min(candidates)
                cap = -(-value.numerator//value.denominator)
                if cap <= 10**12:
                    alternatives[name] = dict(cap=cap, shift=shift)
    return values, optimum, window, allowed, alternatives


def sites(rng):
    # Flat unit and exact capacity boundaries. The first site ties at 0 and 1.
    for heights, mask, caps, bounds in (
        ([[0, 1], [0, 1]], "?", [1, 1], [-1, 2]),
        ([[0, 0], [0, 0]], "D", [0, 0], [-5, 5]),
        ([[10, 10], [10, 10]], "U", [0, 1], [-4, 3]),
        ([[1, -3], [-3, 1]], "?", [0, 0], [0, 0]),
    ):
        yield dict(dx=10000, dy=10000, z=heights, mask=[mask], base=0,
                   east=0, south=0, error=0, imports=caps[0], exports=caps[1],
                   **{"yield": [1000, 1000], "range": bounds})
    for i in range(128):
        h, w = ((2, 2), (2, 3), (3, 2), (3, 3))[i % 4]
        masks = ["".join(rng.choices("??DU.", k=w-1)) for _ in range(h-1)]
        if set("".join(masks)) == {"."}:
            masks[0] = "?"*(w-1)
        limits = [rng.randint(-6, -1), rng.randint(1, 6)]
        if i % 11 == 0:
            limits = [1, 4]
        elif i % 13 == 0:
            limits = [-5, -2]
        yield dict(dx=rng.randint(2500, 12500), dy=rng.randint(2500, 12500),
                   z=[[50000+rng.randint(-150, 150) for _ in range(w)] for _ in range(h)],
                   mask=masks, base=50000, east=rng.randint(-15, 15),
                   south=rng.randint(-15, 15), error=rng.randint(0, 20),
                   imports=rng.randint(0, 18), exports=rng.randint(0, 18),
                   **{"yield": sorted([rng.randint(720, 1150), rng.randint(720, 1150)]),
                      "range": limits})


def triangles(rng):
    for edge in ((0, 0, 0), (0, -1, 1), (0, 0, 1), (-1, -1, 1),
                 (-100000, 1, 2), (99999, 100000, -1), (-1, 100000, -1)):
        yield from sorted(set(permutations(edge)))
    for _ in range(640):
        yield tuple(rng.randint(-100000, 100000) for _ in range(3))


def check_number(got, exact):
    expected = float(exact)
    if (type(got) not in (float, int) or not isfinite(got)
            or abs(expected-got) > 1e-7+1e-11*abs(expected)):
        raise ValueError((got, expected))


def check_site(got, reference):
    values, optimum, window, allowed, alternatives = reference
    if got["alternatives"] != alternatives:
        raise ValueError(("replacement limits", got["alternatives"], alternatives))
    if got["allowed"] != allowed or type(got["allowed"]) is not type(allowed):
        raise ValueError(("best feasible shift", got["allowed"], allowed))
    if type(got["shift"]) is not int or got["shift"] not in values:
        raise ValueError("out-of-range shift")
    best = min(k for k, v in values.items() if v[2] == optimum)
    if got["shift"] != best:
        raise ValueError(("minimum or lower tie", got["shift"], best))
    lo, hi, loss = values[got["shift"]]
    for key, exact in (("lo", lo), ("hi", hi), ("loss", loss), ("loss", optimum)):
        check_number(got[key], exact)
    if got["window"] != window or (window and any(type(x) is not int for x in got["window"])):
        raise ValueError((got["window"], window))


def main():
    rng = random.Random(SEED)
    tri = list(triangles(rng))
    jobs = list(sites(rng))
    queries = [{"tri": x} for x in tri] + [{"job": j} for j in jobs]
    raw = subprocess.check_output(["node", "bridge.mjs"], input=json.dumps(queries),
                                  cwd=Path(__file__).resolve().parent, text=True)
    answers = json.loads(raw)
    if not isinstance(answers, list) or len(answers) != len(queries):
        raise ValueError("incomplete bridge response")
    for i, depths in enumerate(tri):
        cut, fill = split(depths)
        check_number(answers[i]["cut"], cut)
        check_number(answers[i]["fill"], fill)
    stats = dict(constrained_moves=0, seed=SEED, triangles=len(tri), jobs=len(jobs), shifts=0, ties=0,
                 independent_error_fields=0, net_checks=0, empty=0, partial=0, rejected=0)
    for i, j in enumerate(jobs):
        corners = i < 36 and len(j["z"])*len(j["z"][0]) <= 6
        ref = scan(j, stats, corners)
        result = answers[len(tri)+i]
        try:
            check_site(result, ref)
        except ValueError as exc:
            raise ValueError((i, j, result)) from exc
        if i == 3:
            import copy
            bad = copy.deepcopy(result)
            bad["alternatives"]["imports"]["cap"] -= 1
            try:
                check_site(bad, ref)
            except ValueError:
                stats["rejected"] += 1
            else:
                raise RuntimeError("accepted understated limit")
        if i == 0:
            for key, replacement in (("loss", 0), ("window", None), ("shift", 2), ("shift", 1),
                                     ("shift", 10), ("lo", 1), ("hi", 1), ("allowed", 1)):
                try:
                    check_site({**result, key: replacement}, ref)
                except ValueError:
                    stats["rejected"] += 1
                else:
                    raise RuntimeError("accepted damaged result for "+key)
    print(json.dumps(stats, sort_keys=True))


if __name__ == "__main__":
    main()
