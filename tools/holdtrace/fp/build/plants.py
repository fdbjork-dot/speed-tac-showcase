"""Desert plants for the range day walk: joins Gemini's packed plants into one file with two shared pictures.
plants.py <folder with the four .json files> <atlas 512 px> <creosote sprig picture> <fp folder>"""
import base64, json, shutil, sys
src, atlas, sprig, out = sys.argv[1:]; O = dict(roots=[], nodes=[], meshes=[], mats=[], tex=['tex/plants_0.webp', 'tex/plants_1.webp']); raw = b''
for name in ('creosote_bush', 'brittlebush', 'young_saguaro', 'tumbleweed'):
    d = json.load(open(f'{src}/{name}.json')); n0, m0, k0, b0 = len(O['nodes']), len(O['meshes']), len(O['mats']), len(raw); pick = lambda i: 1 if d['tex'][i].endswith('_2.webp') else 0
    O['mats'] += [{**m, 'map': pick(m['map'])} if m.get('map') is not None else m for m in d['mats']]
    for n in d['nodes']:
        n = dict(n)
        if 'g' in n: n['g'] += m0
        if 'c' in n: n['c'] = [c + n0 for c in n['c']]
        O['nodes'].append(n)
    O['nodes'].append(dict(n='plant_' + name, c=[r + n0 for r in d['roots']])); O['roots'].append(len(O['nodes']) - 1)
    shift = lambda a: [a[0], a[1], a[2] + b0, *a[3:]]
    for ms in d['meshes']: O['meshes'].append([{**p, 'm': p['m'] + k0, 'a': {k: shift(v) for k, v in p['a'].items()}, 'i': shift(p['i'])} for p in ms])
    raw += base64.b64decode(d['bin']); raw += b'\0' * (-len(raw) % 4)
O['bin'] = base64.b64encode(raw).decode(); json.dump(O, open(f'{out}/plants.json', 'w'), separators=(',', ':')); shutil.copy(atlas, f'{out}/tex/plants_0.webp'); shutil.copy(sprig, f'{out}/tex/plants_1.webp'); print(len(raw), 'bytes', [(m['name'], m.get('map'), m.get('blend')) for m in O['mats']])
