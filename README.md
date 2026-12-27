# GradeFold

[Open the explorer](https://loaff123.github.io/gradefold/) · [简体中文](#简体中文)

Lower the freight yard by 8 mm and the largest possible imbalance is 240.91 m³. That still breaks the 230 m³ export cap. Lower it by 3 mm instead and the modeled balance stays between −249.82 and +229.79 m³, inside both haul limits.

GradeFold helps an estimator check how a pad design depends on the diagonals between spot heights, elevation errors and the conversion from excavated soil to compacted fill. It finds the best integer grade shift, all shifts within the limits, and which diagonal decisions would narrow the net volume interval most reliably. Both extreme surfaces are available to inspect.

## Try it

With Node 24, run `node cli.mjs demo` in this directory. No install or network is needed. The default [yard](examples/yard.json) has a feasible window from −3 through +1 mm. The minimax shift and the best feasible shift appear in `solution.shift` and `solution.allowed`.

```sh
node cli.mjs solve examples/yard.json -3
node cli.mjs export examples/swiss.json swiss-out
node cli.mjs check examples/swiss.json swiss-out
python3 -B audit.py examples/swiss.json 239 swiss-out
```

The export directory must be new. Omit the last shift argument on `solve`, `export` or `check` to use the unrestricted minimax shift. For a custom shift, put it after the directory on `export` and `check`. Keep the three files together. The CLI compares bytes. The Python audit independently reconstructs quantities at the specified shift from clipped triangles.

* In the explorer, pick **Best within limits** and switch between **Lower** and **Upper**. Orange means cut and teal means fill. The map is schematic. The diagram uses equal cell dimensions even on non-square grids.
* Choose **Saddle** and set both caps to zero. No shift works. Keeping exports at zero requires an import cap of at least 67 m³ at +334 mm. Try 66 first, then 67. The app only changes limits when you apply them.
* Click a cell, enter its row and column or focus the grid and use arrows. Use `[` and `]` to visit every included cell. D fixes the NW–SE diagonal, U the NE–SW diagonal. **Unknown** allows either. Locking a cell keeps the current shift. Re-select the example to reset. The first ten survey choices fit on the map. The full order is in the report.
* **Edit site** loads local JSON or lets you edit the example. Applying the editor resets the shift to minimax. The page processes data in memory, with no upload or persistence. Save before refreshing or switching sites.

## Input and output

Use the [one-cell file](examples/saddle.json) as a template. Plain UTF-8 JSON up to 128 KiB, integer literals only, unique keys, no backslash escapes or extra fields. Horizontal distances and heights are in **mm**.

| Key | Interpretation |
|---|---|
| `z` | 2–81 rows and 2–81 columns of vertices, ±10,000,000 mm. Row 0 is north, column 0 west. |
| `dx`, `dy` | Eastward and southward spacing, each 100–100,000. |
| `mask` | One string per cell row with one character per cell column. `D`, `U`, `?` or `.` for excluded. Include at least one cell. |
| `base`, `east`, `south` | NW elevation ±10,000,000 and two rises per grid step ±10,000. Design at row r and column c equals base + east × c + south × r + shift. |
| `range`, `error` | Inclusive [min, max] shift within ±100,000 and common absolute vertex error bound 0–5,000. |
| `yield` | [min, max] compacted volume per bank volume in thousandths, from 100 to 2,000. |
| `imports`, `exports` | Each 0–10¹² whole compacted-equivalent m³. Positive net is surplus. |
| `credit` | Keep `©swisstopo` with the Swiss data and derivatives. Omit for your own data. |

`job.json` stores inputs. `report.json` gives the optimum, selected shift, feasibility tests, witness masks, uniform error offsets, yields and survey ranking. `cells.csv` gives each cell's heights contrast (warp), quantities and sensitivity. The UI starts numbering at **1**. Both files start at **0**. Use `fits` for limits because displayed quantities are approximate. A null window means no feasible shift. In this case `alternatives` gives the smallest new total cap for each possible one-sided repair, or null if impossible.

## Evidence and limits

[Report and rerun commands](REPORT.md) · [Acceptance tests](ACCEPTANCE.md) · [Swiss sample and terms](TERRAIN.md)

The [40 × 40 m sample](examples/swiss.json) uses a swissALTI3D elevation model **©swisstopo**. All designs, errors, yields and limits are hypothetical. The synthetic yard, single saddle and 48 generated grids test behavior. These are preliminary volume estimates. The model excludes slopes beyond the pad, drainage, unsuitable materials, transport routing and geotechnical constraints. Validate survey quality, breaklines, material conversion and design independently before any field decision.

Original code and writing © loaff123. All rights reserved. The Swiss heights retain their separate open geodata terms. No third-party runtime libraries or bundled fonts.

## 简体中文

示例堆场下调 8 毫米时，最坏净方量的绝对值最小，但最多需要外运 240.91 立方米，超过 230 的上限。改为下调 3 毫米，净方量落在 −249.82 到 +229.79 立方米之间，运入和运出都符合设定限额。

GradeFold 用规则高程网格估算挖填方。它同时考虑单元对角线、高程误差与材料折算率，给出最优设计面偏移、满足限额的全部整数偏移，以及优先确认哪些对角线能更可靠地缩小净方量区间。

1. 在项目目录运行 `node cli.mjs demo`，需要 Node 24，无需联网。运行 `node cli.mjs solve examples/yard.json -3` 查看限额内方案。上方命令可导出瑞士案例并独立复算。
2. 网页点“简体中文”，选择“限额内最优”，切换上下界。橙色为挖方，青色为填方。地图采用等宽等高的示意网格。输入行列、点击或用方向键定位，按方括号键遍历。D 固定西北至东南的对角线，U 固定东北至西南的对角线。补测排序假设能确定对角线，保持偏移量和其他误差不变。
3. 选择鞍形单元，将两项限额都改成零。保持外运为零时，运入限额设为 66 仍然无解，设为 67 后可上调 334 毫米。软件不会自动放宽限额。
4. 从“编辑数据”导入本机 JSON，参考上表和 `examples/saddle.json`。高程、间距、每格升降及误差用整数毫米，材料折算率用千分数，两项限额用整数压实方。正数表示余方，负数表示缺方。界面行列从 1 开始，文件从 0 开始。判断限额请以 `fits` 为准。刷新或切换案例前请下载文件。

瑞士高程模型来自 swissALTI3D **©swisstopo**。所有设计与材料参数均为假设。估算未覆盖场外边坡、排水、土质和路线，不能直接用作施工依据。原代码和文档保留全部权利，瑞士数据沿用[原开放数据条款](TERRAIN.md)。详见[技术报告和复现步骤](REPORT.md)。
