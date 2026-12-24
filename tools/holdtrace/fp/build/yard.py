# Range day props: pick meshes out of the parking lot kit, shrink the images and write the same JSON + .webp
# format as pack.py.   Usage: python3 yard.py <repo>/assets/models/az_parking_lot_and_range_pbr_v3.glb OUT_DIR
import sys, io, json, struct, base64, os
import numpy as np
from PIL import Image
PICK = {'SM_AZ_RangePickup4x4': ('truck', 768), 'SM_CS_Gear_EarMuffs_clean': ('muffs', 256), 'SM_CS_Gear_SafetyGlasses_clean': ('glasses', 128), 'SM_CS_Gear_WorkGlovesPair_clean': ('gloves', 256),
        'SM_CS_Gear_CoolBox25L_clean': ('cooler', 256), 'SM_CS_Gear_SiteChest1250_clean': ('chest', 384), 'SM_CS_Gear_SiteOfficeCabin_clean': ('cabin', 512), 'SM_CS_Machines_LightTowerRaised_clean': ('tower', 384),
        'SM_CS_Barriers_JerseyBarrier_dirty': ('barrier', 384), 'SM_CS_Barriers_TrafficCone750_dirty': ('cone', 128), 'SM_CS_Materials_SandBagPile_dirty': ('bags2', 256), 'SM_CS_Ground_SoilHeap_dirty': ('heap', 384),
        'SM_CS_Tools_ToolboxMetal530_clean': ('toolbox', 256), 'SM_CS_Ground_Stones_clean': ('stones', 128)}
CT = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
d = open(sys.argv[1], 'rb').read(); out = sys.argv[2]; os.makedirs(out + '/tex', exist_ok=True); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n]); B = d[28 + n:]; blob = bytearray()
def raw(i): v = j['bufferViews'][i]; return B[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']], v.get('byteStride')
def acc(i, small=None):
    a = j['accessors'][i]; t = CT[a['componentType']]; c = NC[a['type']]; r, st = raw(a['bufferView']); sz = np.dtype(t).itemsize * c
    x = np.lib.stride_tricks.as_strided(np.frombuffer(r, np.uint8, offset=a.get('byteOffset', 0)), (a['count'], sz), (st or sz, 1)).copy().view(t).reshape(a['count'], c); nz = 0
    if small: x = np.clip(np.round(x * 127), -127, 127).astype(np.int8); x = np.concatenate([x, np.zeros((len(x), 1), np.int8)], 1); c = 4; nz = 1; t = np.int8
    while len(blob) % 4: blob.append(0)
    o = [np.dtype(t).name, c, len(blob), a['count'], nz]; blob.extend(x.tobytes()); return o
size = {}
for x in j['nodes']:
    if x.get('name') in PICK:
        for p in j['meshes'][x['mesh']]['primitives']:
            m = j['materials'][p['material']]; q = m.get('pbrMetallicRoughness', {})
            for t in (q.get('baseColorTexture'), q.get('metallicRoughnessTexture'), m.get('normalTexture')):
                if t: s = j['textures'][t['index']]['source']; size[s] = max(size.get(s, 0), PICK[x['name']][1])
tex, at = [], {}
for s, px in size.items():
    im = Image.open(io.BytesIO(raw(j['images'][s]['bufferView'])[0])).convert('RGB'); im.thumbnail((px, px)); f = f'tex/yard_{len(tex)}.webp'; im.save(f'{out}/{f}', quality=78, method=6); at[s] = len(tex); tex.append(f)
src = lambda t: None if t is None else at[j['textures'][t['index']]['source']]
mats, mi, meshes, nodes = [], {}, [], []
for x in j['nodes']:
    if x.get('name') not in PICK: continue
    ps = []
    for p in j['meshes'][x['mesh']]['primitives']:
        if p['material'] not in mi:
            m = j['materials'][p['material']]; q = m.get('pbrMetallicRoughness', {}); nt = m.get('normalTexture'); mi[p['material']] = len(mats)
            mats.append({k: v for k, v in dict(name=m.get('name', ''), color=q.get('baseColorFactor'), metal=q.get('metallicFactor', 1), rough=q.get('roughnessFactor', 1), map=src(q.get('baseColorTexture')), orm=src(q.get('metallicRoughnessTexture')), nrm=src(nt), ns=(nt or {}).get('scale', 1), two=m.get('doubleSided'), blend=m.get('alphaMode') == 'BLEND').items() if v not in (None, False)})
        a = {'position': acc(p['attributes']['POSITION']), 'normal': acc(p['attributes']['NORMAL'], 1)}
        if 'TEXCOORD_0' in p['attributes']: a['uv'] = acc(p['attributes']['TEXCOORD_0'])
        ps.append(dict(a=a, i=acc(p['indices']), m=mi[p['material']]))
    nodes.append(dict(n=PICK[x['name']][0], g=len(meshes))); meshes.append(ps)
json.dump(dict(roots=list(range(len(nodes))), nodes=nodes, meshes=meshes, mats=mats, tex=tex, bin=base64.b64encode(bytes(blob)).decode()), open(f'{out}/yard.json', 'w'), separators=(',', ':'))
print('yard.json', os.path.getsize(f'{out}/yard.json') // 1024, 'KB', len(tex), 'images', sum(os.path.getsize(f'{out}/{f}') for f in tex) // 1024, 'KB')
