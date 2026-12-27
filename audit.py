"""Reconstruct exported surfaces with exact clipped polygons from reference.py."""
import csv
import json
from pathlib import Path
import sys

from reference import F, TRIANGLES, split, check_number


def require(condition, name):
    if not condition:
        raise ValueError(name)


def read(path):
    def unique(pairs):
        result = dict(pairs)
        require(len(pairs) == len(result), "duplicate key")
        return result
    return json.loads(path.read_text(encoding='utf8'), object_pairs_hook=unique)


def audit(path, job, shift):
    require(read(path/'job.json') == job, "input")
    report = read(path/'report.json')
    require(report['indexBase'] == 0, 'index base')
    selected = report['selected']
    credit = job.get('credit', '')
    require(report['credit'] == credit, "credit")
    require(selected['shift'] == shift and job['range'][0] <= shift <= job['range'][1], "shift")
    area = F(job['dx']*job['dy'], 2_000_000)
    z = job['z']
    cells = [(r, c, mode) for r, line in enumerate(job['mask'])
             for c, mode in enumerate(line) if mode != '.']
    with (path/'cells.csv').open(encoding='utf8', newline='') as f:
        records = list(csv.DictReader(f))
    require(len(records) == len(cells), "count")
    require(len(report['ends']) == 2, "witness count")
    final, scores = [], {}
    for side, label in enumerate(['low', 'high']):
        error = (2*side-1)*job['error']
        y = F(job['yield'][side], 1000)
        end = report['ends'][side]
        require(end['yield'] == y*1000 and end['error'] == error, "assumptions")
        mesh = [list(row) for row in job['mask']]
        cuts, fills = F(0), F(0)
        for row, (r, c, mode) in zip(records, cells):
            require(row['credit'] == credit and row['mode'] == mode, "cell metadata")
            require([int(row[k]) for k in ('row0','col0','shift_mm')] == [r,c,shift], "position")
            heights = [z[i][j]-job['base']-job['east']*j-job['south']*i+error-shift
                       for i, j in ((r,c),(r,c+1),(r+1,c+1),(r+1,c))]
            amounts = {}
            for diag in ('DU' if mode == '?' else mode):
                faces = [split([heights[i] for i in face]) for face in TRIANGLES[diag]]
                cut, fill = [sum(v)*area for v in zip(*faces)]
                amounts[diag] = (cut, fill, y*cut-fill)
            chosen = row[label]
            require(chosen in amounts, "locked diagonal")
            mesh[r][c] = chosen
            cut, fill, net = amounts[chosen]
            values = [v[2] for v in amounts.values()]
            require(net == (max if side else min)(values), "wrong extremum")
            for field, value in zip(['cut','fill','net'], amounts[chosen]):
                check_number(float(row[label+'_'+field+'_m3']), value)
            span = max(values)-min(values)
            check_number(float(row['drop_m3' if side else 'rise_m3']), span)
            if mode == '?':
                scores[r,c] = min(scores.get((r,c),span),span)
                if side:
                    check_number(float(row['gain_m3']), scores[r,c])
            cuts += cut
            fills += fill
        require(end['mask'] == [''.join(line) for line in mesh], "mesh")
        total = y*cuts-fills
        for key, value in [('cut',cuts),('fill',fills),('net',total)]:
            check_number(end[key], value)
        check_number(selected['hi' if side else 'lo'], total)
        final.append(total)
    order = sorted(scores, key=lambda rc: (-scores[rc], rc))
    require([(v['r'],v['c']) for v in report['visits']] == order, "visit order")
    for v, rc in zip(report['visits'], order):
        check_number(v['gain'], scores[rc])
    check_number(selected['loss'], max(map(abs,final)))
    ok = final[0] >= -job['imports'], final[1] <= job['exports']
    require(selected['importOK'] is ok[0] and selected['exportOK'] is ok[1]
            and selected['fits'] is all(ok), "limits")
    return dict(credit=credit, cells=len(cells), ranked=len(scores), shift=shift,
                net=list(map(float, final)), fits=all(ok))


def test():
    import subprocess
    import tempfile
    results = {}
    with tempfile.TemporaryDirectory() as tmp:
        for name, shift in [('swiss',239),('yard',-3),('saddle',0)]:
            file = Path('examples')/(name+'.json')
            path = Path(tmp)/name
            subprocess.run(['node','cli.mjs','export',file,path,str(shift)],
                           check=True, stdout=subprocess.DEVNULL)
            results[name] = audit(path,read(file),shift)
            if name == 'saddle':
                f = path/'report.json'
                v = read(f)
                v['ends'][0]['mask'] = ['D']
                f.write_text(json.dumps(v))
                try:
                    audit(path,read(file),shift)
                except ValueError as err:
                    require(str(err)=='mesh','wrong failure')
                    results['damaged_mesh_rejected'] = True
                else:
                    raise RuntimeError("damaged witness accepted")
    return results


if __name__ == '__main__':
    if sys.argv[1:] == ['--test']:
        result = test()
    elif len(sys.argv) == 4:
        result = audit(Path(sys.argv[3]), read(Path(sys.argv[1])), int(sys.argv[2]))
    else:
        sys.exit('python audit.py INPUT SHIFT EXPORT_DIR | --test')
    print(json.dumps(result, sort_keys=True, ensure_ascii=False))
