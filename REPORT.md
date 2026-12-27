# GradeFold technical report

## Decision and scope

A crew can agree on all four corner elevations and still disagree on the material balance. A 10 m square has opposite corners at +1 m and the other two at −1 m relative to grade. The four-corner mean gives zero. Joining the high corners gives 41⅔ m³ cut and 8⅓ m³ fill. Joining the low corners swaps them. With unit yield this moves the net by 66⅔ m³.

[Earthwork balancing](https://help.autodesk.com/cloudhelp/2024/ENG/Civil3D-UserGuide/files/GUID-C0C22FF0-09D3-459B-87D3-DA471402F346.htm) and [changing triangulation](https://help.autodesk.com/cloudhelp/2026/ENG/Civil3D-UserGuide/files/GUID-DB197ACD-0CAE-42BC-97B6-D97603ACAD7D.htm) are established grading operations in Civil 3D. GradeFold asks what a choice of height guarantees across many possible meshes before a final surface is available. The benchmark compares modeling choices. It cannot establish speed or accuracy relative to commercial CAD.

Assume a horizontal grid, vertical differences, a planar design, and no work beyond included cells. Each independent diagonal represents an admissible interpolation. Vertex errors lie in a box and adjacent cells use the same vertex. A single positive yield y applies to all usable bank cut. Net N = y × cut − fill, in compacted-equivalent cubic metres. Negative means imported material is needed. A cap applies to net volume on one side. There is no model of rehandling, stockpile timing or simultaneous two-way haul.

## Algorithm and checks

1. Subtract the grade at each vertex. For a triangle with one positive depth t and two nonpositive depths u and v, the positive region occupies the area fraction t² / ((t−u)(t−v)) by similarity. Its mean depth is t/3. Multiply these by the horizontal triangle area to get cut volume. For one negative corner use the same rule on negated depths to find fill. Recover the other quantity from signed volume, area times the mean of all three depths. Uniform signs and exact zeros are direct cases.
2. For fixed vertices, both triangulations agree on the edges. Their difference is affine on each of the four triangles meeting at the centre. At the centre D minus U is (NW + SE − NE − SW)/2. This orders the two interpolants everywhere. Choosing the lower one in every unresolved cell attains the lower net simultaneously. The pointwise function y max(h,0) − max(−h,0) increases in h and is nondecreasing in y. For a fixed mesh barycentric coefficients are nonnegative. Thus the lowest error at every shared vertex and the lower yield attain the site minimum. Reverse all choices for the maximum. The bounds are sharp. The interval may contain unattainable intermediate values.
3. Both extrema L(s), H(s) strictly decrease with shift s. The loss max(−L,H) switches branches at the first integer with L+H ≤ 0. Compare this shift to its predecessor, or use a range endpoint. Prefer the lower shift on equality. Binary searches give the first export-safe and last import-safe shifts. Intersect them and clamp the minimax shift to this window. If empty, use the first export-safe shift to compute the least whole import cap. The last import-safe shift gives the dual repair. A missing endpoint or a required cap above 10¹² gives null. The alternatives are independent.
4. At fixed shift, resolving a cell to its higher interpolation raises L by `rise`. Resolving it to the lower interpolation drops H by `drop`. These are calculated at different errors and yields. Each decision affects only that cell and both outcomes are allowed. The least width reduction for any set of observations is the sum of min(rise, drop) over the set. Sorting this score in descending order, then row and column, is optimal for each equal-cost visit budget. This assumes an observation can identify a diagonal with certainty. A tie adds no information. There is no guarantee of reducing cost or even worst absolute net after reoptimising.

`engine.mjs` uses BigInt numerators with a common unit conversion and triangle-specific denominators. It encloses each division with a truncation error below one unit at scale 2⁴⁸. If this enclosure touches a decision boundary, it groups equal denominators and sums rational pairs in a balanced tree. Ranking uses exact cross-products. A near-zero net also takes the rational path for display. Reported quantities are floating approximations. Component sums can lose digits through cancellation. Capacity flags and optimizer decisions use the exact comparisons.

The ordinary path visits O(cells × log(number of shifts + 1)) triangles plus O(unknowns × log(unknowns + 1)) ranking work and bounded integer cap searches. Exact fallbacks can grow large denominators. Four measured trials cannot bound this cost on all grids. `io.mjs` builds the same three files for the CLI and browser. `map.mjs` clips for display only. The on-screen diagram uses equal grid steps so it should never be scaled for setting out. The browser solves synchronously. Large changes may briefly block interaction.

## Measurements

[Cases and results](evidence/benchmark.json) · [generator](benchmark.mjs) · seed 976213. The 51 cases include 48 generated 10 × 10 grids with rough heights, masks and varying uncertainty, the yard, the saddle and a [Swiss terrain model](TERRAIN.md) **©swisstopo**. The last uses measured-source gridded heights with hypothetical design assumptions. None of the volumes are observed field outcomes.

Every method selects one integer shift on the same site and range, with no time cutoff. D and U preserve locked cells, resolve all unknowns alike, set elevation error to zero and use midpoint yield. They optimise their respective nominal balances with the same search. Corner mean rounds the equal-area mean signed depth to the nearest allowed shift, using unit yield and preferring lower ties. All choices are scored under the original uncertainty. Regret is extra worst absolute net above the unrestricted optimum. Strict differences exceed 10⁻⁷ m³.

| Choice | Strictly worse / 51 | Mean regret m³ | Max regret m³ | Cap violations |
|---|---:|---:|---:|---:|
| Minimax | 0 | 0 | 0 | 28 |
| D nominal | 51 | 34.82 | 72.32 | 29 |
| U nominal | 50 | 36.09 | 82.10 | 27 |
| Corner mean | 50 | 68.60 | 117.60 | 28 |

These counts reflect an objective the solver optimises by design. U has one fewer cap violation than minimax. On the saddle the corner mean chooses the same shift while concealing the uncertainty. Of the 28 violations, 15 can be fixed by choosing the constrained optimum, 13 have no feasible shift. An initial run using the yard caps on every generated case had 49 minimax violations. Varying just the generated caps exercised more feasible windows without changing the minimax or baseline loss results. To reproduce the initial variant replace the two generated cap expressions by 260 and 230.

With at most five visits per site, scoring by guaranteed reduction beat largest absolute diagonal contrast on 41 sites, tied on ten and gained 90.31 m³ in aggregate across the suite. Both methods work at the same minimax shift. The yard improves from 39.84 to 41.28 m³, the Swiss example from 3.61 to 3.70 m³. Example terrain **©swisstopo**. Findings apply only to these inputs.

| Acceptance check | Evidence |
|---|---|
| Signed integrals, minimax, both caps, alternatives | [Exact Python reference](evidence/reference.json) with independent polygon clipping, 668 triangles, 132 small jobs, 985 shifts, 10,665 net evaluations and 1,136 shared-vertex error assignments. Nine altered answers rejected. |
| Inspection optimality | [Node tests](verify.mjs) enumerate all subsets and outcomes on 36 four-cell grids, every budget from zero to four. Also includes exact zero, near-cancellation, a cap exceeding the input domain and same-size file corruptions. |
| End-to-end reconstruction | [Independent audit](evidence/audit.json) checks both surfaces, per-cell quantities and visit ordering for 491 cells across three exports. A changed saddle witness is rejected. This audit checks the selected shift. Small exhaustive cases separately test optimality. |
| Full grid | [Single-core trial](evidence/stress.json) on Linux x86-64, AMD EPYC 9V74, Node 24.22.3. Four 80 × 80 solves including witnesses and ranking took 274–516 ms each, peak process RSS 117.14 MiB. Inputs exercise reflected cancellation, shallow mixed heights, checkerboard and rough full-range heights. Measurements exclude startup, file parsing, export and rendering. |
| Product review | [Browser checks](browser.py) on 1366, 390, 320 and 768 px Chromium viewports under /gradefold/ cover both languages, labels, keyboard travel, 66 vs 67 m³ repairs, no overflow, reload, malformed data, attribution, offline edits, console and resource requests, all three downloads vs CLI. The 320 px test also selects row 80 column 80. These are emulated widths, without physical devices or full screen reader certification. |

Review caught cancellation from subtracting rounded cut and fill, and a tiny sign reversal in fixed-point display. Regression inputs are retained. A failed upload could leave stale text, and a newly imported Swiss file could lose its credit while editing. The browser test now exercises both paths. Keep attribution with any derivatives. The loader cannot infer provenance for arbitrary external data.

## Reproduction

Use a fresh directory. Node and the Python standard library cover everything except browser tests. The tested software versions are in [runtime.lock](runtime.lock). Run from this directory on Linux with CPU 0 available, or substitute another permitted CPU and record the change.

```sh
set -eu
out=$(mktemp -d)
node --test verify.mjs
node cli.mjs demo > "$out/demo"
cmp "$out/demo" evidence/demo.json
python3 -I -B reference.py > "$out/ref"
cmp "$out/ref" evidence/reference.json
python3 -B audit.py --test > "$out/audit"
cmp "$out/audit" evidence/audit.json
taskset -c 0 node --max-old-space-size=192 benchmark.mjs > "$out/bench"
cmp "$out/bench" evidence/benchmark.json
taskset -c 0 node --max-old-space-size=192 benchmark.mjs --stress
python3 -I -B release.py "$out/GradeFold.zip"
python3 -I -B -m zipfile -e "$out/GradeFold.zip" "$out/restore"
(cd "$out/restore/GradeFold" && sha256sum -c MANIFEST.sha256)
python3 -I -B "$out/restore/GradeFold/release.py" "$out/rebuilt.zip"
cmp "$out/GradeFold.zip" "$out/rebuilt.zip"
```

Use Chromium on PATH as `chromium`. Browser checks run a temporary loopback server. Dependency installation needs a package source. The tests can then run offline.

```sh
python3 -m venv "$out/venv"
"$out/venv/bin/python" -m pip install -r requirements.txt
"$out/venv/bin/python" -B browser.py "$out/shots"
mkdir "$out/www"
python3 -I -B release.py --site "$out/www/gradefold"
python3 -m http.server 8000 --bind 127.0.0.1 --directory "$out/www"
```

Open `http://127.0.0.1:8000/gradefold/`. For a deployed copy, add `--live` to the browser command and use a different output directory. That mode requires a network. Browser test dependencies are separate from the distributed application. Playwright uses Apache-2.0, greenlet uses MIT and PSF terms, pyee uses MIT and typing_extensions uses PSF terms. See [terrain provenance](TERRAIN.md) for optional raw extraction and data rights.
