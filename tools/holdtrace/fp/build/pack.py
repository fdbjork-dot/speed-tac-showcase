# Pack slim .glb files into plain JSON (geometry as base64) and ordinary .webp images, so any web host serves
# them to anyone and the page needs no model loader.   Usage: python3 pack.py OUT_DIR a.glb b.glb ...
import sys, json, struct, base64, os
import numpy as np
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
out = sys.argv[1]; os.makedirs(out + '/tex', exist_ok=True)
for path in sys.argv[2:]:
    name = os.path.basename(path)[:-4]; d = open(path, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n]); B = d[28 + n:]; blob = bytearray()
    def view(i): v = j['bufferViews'][i]; return B[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']], v.get('byteStride')
    def acc(i):
        a = j['accessors'][i]; t = CT[a['componentType']]; c = NC[a['type']]; raw, st = view(a['bufferView']); o = a.get('byteOffset', 0); sz = np.dtype(t).itemsize * c; st = st or sz
        arr = np.lib.stride_tricks.as_strided(np.frombuffer(raw, np.uint8, offset=o), (a['count'], sz), (st, 1)).copy() if a['count'] else np.zeros((0, sz), np.uint8)
        while len(blob) % 4: blob.append(0)
        r = [np.dtype(t).name, c, len(blob), a['count'], 1 if a.get('normalized') else 0]; blob.extend(arr.tobytes()); return r
    tex = []
    for k, im in enumerate(j.get('images', [])): f = f'tex/{name}_{k}.webp'; assert im['mimeType'] == 'image/webp'; open(f'{out}/{f}', 'wb').write(view(im['bufferView'])[0]); tex.append(f)
    src = lambda t: None if t is None else (lambda q: q['extensions']['EXT_texture_webp']['source'] if 'extensions' in q else q['source'])(j['textures'][t['index']])
    mats = []
    for m in j['materials']:
        p = m.get('pbrMetallicRoughness', {}); nt = m.get('normalTexture'); mats.append({k: v for k, v in dict(name=m['name'], color=p.get('baseColorFactor'), metal=p.get('metallicFactor', 1), rough=p.get('roughnessFactor', 1), map=src(p.get('baseColorTexture')), orm=src(p.get('metallicRoughnessTexture')), nrm=src(nt), ns=(nt or {}).get('scale', 1), emissive=m.get('emissiveFactor'), two=m.get('doubleSided'), blend=m.get('alphaMode') == 'BLEND').items() if v not in (None, False)})
    KEY = dict(POSITION='position', NORMAL='normal', TEXCOORD_0='uv', COLOR_0='color')
    meshes = [[dict(a={KEY[k]: acc(v) for k, v in p['attributes'].items() if k in KEY}, i=acc(p['indices']), m=p['material']) for p in m['primitives']] for m in j['meshes']]
    nodes = [{k: v for k, v in dict(n=x.get('name', ''), t=x.get('translation'), r=x.get('rotation'), s=x.get('scale'), g=x.get('mesh'), c=x.get('children')).items() if v is not None} for x in j['nodes']]
    json.dump(dict(roots=j['scenes'][0]['nodes'], nodes=nodes, meshes=meshes, mats=mats, tex=tex, bin=base64.b64encode(bytes(blob)).decode()), open(f'{out}/{name}.json', 'w'), separators=(',', ':')); print(name, os.path.getsize(f'{out}/{name}.json'), len(tex))
