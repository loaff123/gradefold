"""Rebuild a standalone site or deterministic recovery archive from an allowlist."""
import hashlib
from pathlib import Path
import sys
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parent
WEB = (".nojekyll index.html style.css app.mjs engine.mjs io.mjs map.mjs "
       "samples.mjs").split()
FILES = sorted(WEB + (
    "README.md ACCEPTANCE.md REPORT.md requirements.txt runtime.lock release.py "
    "cli.mjs verify.mjs bridge.mjs benchmark.mjs reference.py browser.py audit.py TERRAIN.md "
    "examples/swiss.json examples/yard.json examples/saddle.json "
    "evidence/demo.json evidence/audit.json evidence/reference.json evidence/benchmark.json "
    "evidence/stress.json").split())


def get(name):
    p = ROOT / name
    if not p.is_file() or p.resolve() != p:
        raise ValueError(name)
    return p.read_bytes()


def stage(dest):
    dest.mkdir()
    for name in WEB:
        (dest / name).write_bytes(get(name))


def archive(dest):
    entries = {name: get(name) for name in FILES}
    entries['MANIFEST.sha256'] = ''.join(
        f"{hashlib.sha256(raw).hexdigest()}  {name}\n" for name, raw in entries.items()).encode()
    with ZipFile(dest, 'x', compression=ZIP_DEFLATED) as z:
        for name, raw in entries.items():
            info = ZipInfo('GradeFold/' + name)
            info.external_attr = 0o100644 << 16
            info.create_system = 3
            z.writestr(info, raw, compress_type=ZIP_DEFLATED, compresslevel=9)
    print(hashlib.sha256(dest.read_bytes()).hexdigest(), dest.name)


if __name__ == '__main__':
    if len(sys.argv) == 3 and sys.argv[1] == '--site':
        stage(Path(sys.argv[2]))
    elif len(sys.argv) == 2:
        archive(Path(sys.argv[1]))
    else:
        sys.exit('python release.py GradeFold.zip | --site NEW_DIRECTORY')
