"""Range day people: joins Gemini's packed figures into one file with one shared picture.
people.py <folder with rso.json ammo_handler.json shooter_prone.json> <the shared 512 px picture> <fp folder>"""
import base64, json, shutil, sys
src, pic, out = sys.argv[1:]; O = dict(roots=[], nodes=[], meshes=[], mats=None, tex=['tex/people_0.webp']); raw = b''
for name in ('rso', 'ammo_handler', 'shooter_prone'):
    d = json.load(open(f'{src}/{name}.json')); n0, m0, b0 = len(O['nodes']), len(O['meshes']), len(raw)
    if O['mats'] is None: O['mats'] = [{**m, 'map': 0} for m in d['mats']]
    assert [m['name'] for m in d['mats']] == [m['name'] for m in O['mats']]
    for n in d['nodes']:
        n = dict(n)
        if 'g' in n: n['g'] += m0
        if 'c' in n: n['c'] = [c + n0 for c in n['c']]
        O['nodes'].append(n)
    O['roots'] += [r + n0 for r in d['roots']]
    shift = lambda a: [a[0], a[1], a[2] + b0, *a[3:]]
    for ms in d['meshes']: O['meshes'].append([{**p, 'a': {k: shift(v) for k, v in p['a'].items()}, 'i': shift(p['i'])} for p in ms])
    raw += base64.b64decode(d['bin']); raw += b'\0' * (-len(raw) % 4)
O['bin'] = base64.b64encode(raw).decode(); json.dump(O, open(f'{out}/people.json', 'w'), separators=(',', ':')); shutil.copy(pic, f'{out}/tex/people_0.webp'); print(len(O['nodes']), 'nodes', len(raw), 'bytes')
