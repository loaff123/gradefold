# Swiss terrain sample

**Federal Office of Topography swisstopo** · [swissALTI3D](https://www.swisstopo.admin.ch/en/height-model-swissalti3d) · [OGD terms](https://www.swisstopo.admin.ch/en/terms-of-use-free-geodata-and-geoservices). Processing, publication, redistribution and commercial use are permitted with credit. Keep the credit “Federal Office of Topography swisstopo” or “©swisstopo” with the sample and representations derived from it.

The [2019-labelled tile 2594-1119](https://data.geo.admin.ch/ch.swisstopo.swissalti3d/swissalti3d_2019_2594-1119/swissalti3d_2019_2594-1119_2_2056_5728.tif) is a 500 by 500 Float32 GeoTIFF in metres. The horizontal reference is LV95 (EPSG 2056). The filename and [product guide, section 1.7](https://www.swisstopo.admin.ch/dam/de/sd-web/D6hcUzfZuiQc/swissALTI3D-ProdInfo-DE.pdf#page=6) indicate LN02 heights (EPSG 5728). The source is 1,015,745 bytes. Source acquisition dates may differ from the label year.

Take columns 240 through 260 and rows 240 through 260, both zero-based and inclusive. Read original pixel centres without resampling. The first point is E 2,594,481 m, N 1,119,519 m. Move 2 m east per column and 2 m south per row. The last point is E 2,594,521 m, N 1,119,479 m. The 441 centre heights range from 485,467 to 491,201 mm after rounding. None is missing. Treating each centre as a vertex gives 20 by 20 cells over 40 by 40 m, or 1,600 m² in grid coordinates.

The conversion stores heights as integer millimetres for reproducibility. It implies no millimetre survey accuracy. The raster is a terrain model. Any proposed grade, triangulation, uncertainty limits, material yields or quantities are illustrative.

## Reproduction

Tested with GDAL 3.10.3, Python 3.12.14, and the source file below. Run in a new directory. The original file is externally hosted and may change. Verify its checksum before use.

```sh
set -eu
curl -fsSL --max-filesize 4000000 -o source.tif 'https://data.geo.admin.ch/ch.swisstopo.swissalti3d/swissalti3d_2019_2594-1119/swissalti3d_2019_2594-1119_2_2056_5728.tif'
echo '8dae82478a605359bca8da9284ec76a866a9c43da7b59692896ddacad8dab1a2  source.tif' | sha256sum -c -
gdalinfo -json source.tif > tile.json
gdal_translate -q -of XYZ -srcwin 240 240 21 21 source.tif patch.xyz
python3 -I -B - <<'PY'
import json
from pathlib import Path

z = []
for i, line in enumerate(Path("patch.xyz").read_text().splitlines()):
    x, y, h = map(float, line.split())
    assert (x, y) == (2594481 + 2*(i%21), 1119519 - 2*(i//21))
    assert 485 < h < 492
    z.append(round(h*1000))
assert len(z) == 441
grid = [z[i:i+21] for i in range(0, len(z), 21)]
Path("grid.json").write_text(json.dumps(grid, separators=(",", ":"))+"\n")
PY
echo '667e490102168a66d6eae081b03cbbe855cb65c0ff3fae9a64c16f3dae04bd6a  grid.json' | sha256sum -c -
```
