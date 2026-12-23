# Holdtrace first-person gloves: original geometry, sculpted here as signed distance fields and meshed.
# Every pose is placed in rifle space (meters; +z muzzle, +y up, +x the shooter's left; the origin is the
# bolt face) so it fits fp/rifle.glb. Left-hand and right-hand poses are drawn once; the page mirrors them
# for a left-handed shooter.   Usage: python3 hands.py OUT.glb   (numpy, scikit-image)
import sys, json, struct
import numpy as np
from skimage.measure import marching_cubes
V = lambda *a: np.array(a, float)
unit = lambda a: a / np.linalg.norm(a)
LEN = {'index': (.045, .027, .021), 'middle': (.049, .031, .022), 'ring': (.045, .029, .021), 'pinky': (.035, .021, .019)}
RAD = {'index': (.0112, .0102, .0094), 'middle': (.0114, .0104, .0095), 'ring': (.0110, .0100, .0092), 'pinky': (.0100, .0091, .0084)}
BASE = {'index': (.0, .033), 'middle': (.005, .0112), 'ring': (.0, -.0106), 'pinky': (-.010, -.0305)}

def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def cap(P, a, b, ra, rb):
    ab = b - a; t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1); return np.linalg.norm(P - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)
def ell(P, c, R, r): q = ((P - c) @ R.T) / r; n = np.linalg.norm(q, axis=-1); return (n - 1) * min(r)

class Hand:
    def __init__(s, O, F, S, curls, thumb, arm, left=True, points=None):
        s.F = unit(F); s.S = unit(S - (S @ s.F) * s.F); s.N = np.cross(s.F, s.S) * (1 if left else -1); s.O = O; s.arm = unit(arm)
        s.L = lambda u, v, w=0.: s.O + u * s.F + v * s.S + w * s.N
        s.chains = {}
        for f in LEN:
            if points and f in points: s.chains[f] = [s.L(*BASE[f])] + points[f]; continue
            p = s.L(*BASE[f]); c = [p]; a = 0
            for l, d in zip(LEN[f], curls[f]): a += np.radians(d); p = p + l * (np.cos(a) * s.F + np.sin(a) * s.N); c.append(p)
            s.chains[f] = c
        s.thumb = [s.L(-.070, .020, .006)] + thumb
        s.wrist = s.L(-.096, -.002, .002)
    def fingers(s, P):
        out = None
        for f, c in s.chains.items():
            r = RAD[f]; d = smin(smin(cap(P, c[0], c[1], r[0] + .0008, r[1] + .0006), cap(P, c[1], c[2], r[1] + .0006, r[2] + .0004), .004), cap(P, c[2], c[3], r[2] + .0004, r[2] - .0010), .004)
            for j in (1, 2):    # a soft fold on each joint
                ax = unit(c[j + 1] - c[j - 1]); h = np.abs((P - c[j]) @ ax); d = d + .0007 * np.exp(-(h / .0016) ** 2)
            tip = np.abs((P - c[3]) @ unit(c[3] - c[2]) + .006); d = d + .0006 * np.exp(-(tip / .0009) ** 2)     # fingertip seam
            out = d if out is None else smin(out, d, .0016)
        return out
    def palm(s, P):
        L = s.L; d = None
        for f, (u, v) in BASE.items():
            e = cap(P, L(u - .002, v, -.001), L(-.082, v * .62, .001), .0128, .0150); d = e if d is None else smin(d, e, .010)
        d = smin(d, cap(P, L(-.030, .026, .006), L(-.076, .018, .009), .0125, .0165), .012)          # base of the thumb
        return smin(d, cap(P, L(-.030, -.030, .005), L(-.078, -.020, .007), .0115, .0140), .012)       # heel
    def thumbd(s, P):
        t = s.thumb; return smin(smin(cap(P, t[0], t[1], .0170, .0130), cap(P, t[1], t[2], .0128, .0114), .006), cap(P, t[2], t[3], .0114, .0098), .005)
    def guard(s, P):    # molded knuckle guard on the back of the hand
        R = np.stack([s.F, s.S, s.N]); d = None
        for f, (u, v) in BASE.items():
            e = ell(P, s.L(u - .004, v, -.0118), R, V(.0135, .0098, .0052)); d = e if d is None else smin(d, e, .0025)
        return d
    def cuff(s, P):
        a = s.wrist + s.arm * -.012; b = s.wrist + s.arm * .038; d = cap(P, a, b, .0275, .0305); h = (P - s.wrist) @ s.arm
        return np.maximum(d, np.maximum(-h - .010, h - .036)), h
    def sdf(s, P):
        d = smin(s.palm(P), s.fingers(P), .0065); d = smin(d, s.thumbd(P), .009)
        h = (P - s.wrist) @ s.arm; c, _ = s.cuff(P); w = cap(P, s.L(-.080, 0, .002), s.wrist + s.arm * .02, .0225, .0265); d = smin(d, w, .014); d = np.minimum(d, c + .0012 * np.exp(-((h - .013) / .0018) ** 2))
        return smin(d, s.guard(P), .0012)
    def sleeve(s, P):
        a = s.wrist + s.arm * .022; b = a + s.arm * .34; q = P - a; h = q @ s.arm; r = q - h[..., None] * s.arm
        x = unit(np.cross(s.arm, V(.1, 1, .2))); y = np.cross(s.arm, x); th = np.arctan2(r @ y, r @ x)
        n = np.sin(h * 150 + 1.7 * np.sin(th * 2 + 1) + .8 * np.sin(h * 47)) * .5 + np.sin(h * 88 - 2.1 * np.sin(th + h * 22) + 2) * .7 + .4 * np.sin(th * 3 + h * 60)
        R = .0365 + .052 * np.clip(h / .34, 0, 1) + .0021 * n * np.clip(h / .03, .25, 1)
        d = np.linalg.norm(r, axis=-1) - R; d = np.maximum(np.maximum(d, -(d + .0032)), np.maximum(-h, h - .33))      # a hollow cloth tube with an open cuff
        return d + .0010 * np.exp(-((h - .020) / .0012) ** 2)                                                 # hem stitch

def mesh(fn, lo, hi, step):
    n = [int(np.ceil((b - a) / step)) + 1 for a, b in zip(lo, hi)]; ax = [lo[i] + step * np.arange(n[i]) for i in range(3)]
    vol = np.empty(n, np.float32)
    for i, x in enumerate(ax[0]): Y, Z = np.meshgrid(ax[1], ax[2], indexing='ij'); vol[i] = fn(np.stack([np.full_like(Y, x), Y, Z], -1))
    v, f, _, _ = marching_cubes(vol, 0, spacing=(step,) * 3); return v + lo, f[:, ::-1]
def grad(fn, v, e=.0006): return np.stack([fn(v + e * np.eye(3)[i]) - fn(v - e * np.eye(3)[i]) for i in range(3)], -1)
def noise(P, s, seed):
    r = np.random.default_rng(seed); o = 0
    for k in range(7): d = r.normal(size=3); d /= np.linalg.norm(d); o = o + np.sin((P @ d) * s * (1 + .25 * k) + r.uniform(0, 6.28))
    return o / 2.6
hexc = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]) ** 2.2
C = {k: hexc(v) for k, v in dict(back='#75654f', palm='#302c26', guard='#3a362f', strap='#2c2924', a='#6f6b50', b='#53513b', c='#877d62', d='#3b352a').items()}

def build(h):
    pts = np.array([p for c in h.chains.values() for p in c] + h.thumb + [h.wrist + h.arm * .045, h.wrist]); lo, hi = pts.min(0) - .036, pts.max(0) + .036
    v, f = mesh(h.sdf, lo, hi, .00165); n = grad(h.sdf, v); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
    ao = np.clip(.25 + .75 * np.clip(h.sdf(v + n * .007) / .007, 0, 1), 0, 1)
    ph = (n @ h.N)
    for c in list(h.chains.values()) + [h.thumb]:           # inner faces of the fingers are the grippy side
        for j in range(3):
            t = unit(c[j + 1] - c[j]); near = np.abs(cap(v, c[j], c[j + 1], .0105, .0100)) < .004; side = np.cross(h.S, t) * (1 if np.cross(h.S, t) @ h.N >= 0 else -1) if c is not h.thumb else h.N; ph[near] = (n[near] @ side)
    col = np.where((ph > .28)[:, None], C['palm'], C['back']); seam = np.exp(-((ph - .28) / .05) ** 2); col = col * (1 - .45 * seam[:, None])
    g = h.guard(v); col[g < .0009] = C['guard']; cd, ch = h.cuff(v); m = (cd < .0010) & (ch > -.009); col[m] = np.where((np.abs(ch[m] - .013) < .010)[:, None], C['strap'], C['back'] * .8)
    col = col * (.86 + .14 * noise(v, 260, 1)[:, None] * .5 + .07) * (.35 + .65 * ao[:, None])
    glove = (v, f, n, np.clip(col, 0, 1))
    a = h.wrist + h.arm * .022; b = a + h.arm * .34; lo, hi = np.minimum(a, b) - .10, np.maximum(a, b) + .10
    v, f = mesh(h.sleeve, lo, hi, .0032); n = grad(h.sleeve, v, .0012); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
    q = noise(v, 62, 5); q2 = noise(v, 95, 9); col = np.where((q > .35)[:, None], C['a'], C['b']); col = np.where((q2 > .85)[:, None], C['c'], col); col = np.where((q2 < -.95)[:, None], C['d'], col)
    ao = np.clip(h.sleeve(v + n * .010) / .010, 0, 1); inner = ((v - a) @ h.arm < .02) & (np.linalg.norm((v - a) - ((v - a) @ h.arm)[:, None] * h.arm, axis=1) < .0345)
    col = col * (.4 + .6 * ao[:, None]); col[inner] *= .4
    return [('glove', *glove), ('sleeve', v, f, n, np.clip(col, 0, 1))]

wrap = dict(index=(8, 88, 62), middle=(6, 92, 62), ring=(8, 92, 60), pinky=(14, 88, 55))
grip = dict(index=(0, 0, 0), middle=(24, 82, 52), ring=(26, 84, 52), pinky=(32, 80, 50))
HANDS = {
  # Support (left) hand around the magazine body, ready to drive it home.
  'mag':   Hand(V(.0305, -.137, -.032), V(-.03, .30, .95), V(0, .95, -.30), wrap, [V(.043, -.110, -.088), V(.034, -.083, -.078), V(.026, -.062, -.062)], V(.30, -.62, -.72)),
  # Support hand on the magazine well, thumb on the bolt catch.
  'catch': Hand(V(.0370, -.078, -.022), V(-.03, .30, .95), V(0, .95, -.30), wrap, [V(.050, -.052, -.090), V(.043, -.026, -.092), V(.030, -.005, -.080)], V(.34, -.62, -.70)),
  # Support hand hooked on the charging handle latch.
  'rack':  Hand(V(.070, .024, -.150), V(-1, .10, .10), V(.10, 1, 0), dict(index=(24, 52, 34), middle=(28, 56, 36), ring=(40, 74, 44), pinky=(48, 78, 46)), [V(.088, .054, -.190), V(.060, .050, -.205), V(.034, .036, -.200)], V(.62, -.48, -.62)),
  # Firing (right) hand on the pistol grip, finger straight along the receiver.
  'grip':  Hand(V(-.0315, -.101, -.186), V(.26, -.36, .89), V(0, .92, .38), grip, [V(-.012, -.062, -.232), V(.014, -.056, -.212), V(.030, -.063, -.184)], V(-.30, -.42, -.86), left=False,
                points={'index': [V(-.0330, -.066, -.140), V(-.0315, -.054, -.114), V(-.0290, -.048, -.093)]}),
  # Firing hand on the grip, trigger finger reaching up to the bolt catch (left-handed shooters).
  'reach': Hand(V(-.0315, -.101, -.186), V(.26, -.36, .89), V(0, .92, .38), grip, [V(-.012, -.062, -.232), V(.014, -.056, -.212), V(.030, -.063, -.184)], V(-.30, -.42, -.86), left=False,
                points={'index': [V(-.0420, -.050, -.138), V(-.0420, -.026, -.108), V(-.0290, -.006, -.082)]}),
}
# A knee in the same cloth with a molded pad, for looking down while kneeling (y up, -z forward, knee cap at the origin).
def knee():
    def body(P):
        th, sh = cap(P, V(.03, .035, .42), V(0, 0, .02), .088, .066), cap(P, V(0, 0, .02), V(-.01, -.46, .06), .064, .056); q = P[..., 2] * 40 + P[..., 1] * 26
        return smin(th, sh, .03) - .0035 * np.sin(q + 1.5 * np.sin(P[..., 0] * 40)) - .002 * np.sin(P[..., 1] * 95 + P[..., 0] * 60)
    def pad(P): return np.maximum(smin(ell(P, V(0, .006, -.022), np.eye(3), V(.070, .082, .058)), ell(P, V(0, .012, -.046), np.eye(3), V(.046, .054, .044)), .01), -body(P) - .004)
    out = []
    for name, fn, lo, hi, st in [('sleeve', body, V(-.13, -.52, -.09), V(.15, .16, .46), .006), ('glove', pad, V(-.10, -.11, -.11), V(.10, .12, .06), .003)]:
        v, f = mesh(fn, lo, hi, st); n = grad(fn, v, .001); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
        if name == 'glove': col = np.tile(C['guard'] * .8, (len(v), 1))
        else: q = noise(v, 40, 5); q2 = noise(v, 60, 9); col = np.where((q > .35)[:, None], C['a'], C['b']); col = np.where((q2 > .85)[:, None], C['c'], col); col = np.where((q2 < -.95)[:, None], C['d'], col)
        out.append((name, v, f, n, np.clip(col, 0, 1)))
    return out[::-1]      # pad first, so materials line up with the gloves
nodes, meshes, acc, views, blob = [], [], [], [], b''
def put(a, comp, typ, target, norm=False):
    global blob
    blob += b'\0' * (-len(blob) % 4); views.append(dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes, target=target)); d = dict(bufferView=len(views) - 1, componentType=comp, count=len(a) if typ != 'SCALAR' else a.size, type=typ)
    if norm: d['normalized'] = True
    if typ == 'VEC3' and comp == 5126 and target == 34962: d['min'], d['max'] = a.min(0).tolist(), a.max(0).tolist()
    blob += a.tobytes(); acc.append(d); return len(acc) - 1
for name, h in [*HANDS.items(), ('knee', None)]:
    prims = []
    for k, (part, v, f, n, c) in enumerate(build(h) if h else knee()):
        # The page adds the cloth weave, so the mesh carries shape and color only.
        vc = np.concatenate([(c * 65535).astype(np.uint16), np.full((len(c), 1), 65535, np.uint16)], 1)
        prims.append(dict(attributes=dict(POSITION=put(v.astype(np.float32), 5126, 'VEC3', 34962), NORMAL=put(n.astype(np.float32), 5126, 'VEC3', 34962), COLOR_0=put(vc, 5123, 'VEC4', 34962, True)), indices=put(f.astype(np.uint32).ravel(), 5125, 'SCALAR', 34963), material=k)); print(name, part, len(f))
    meshes.append(dict(name=name, primitives=prims)); nodes.append(dict(name=name, mesh=len(meshes) - 1))
mat = lambda n, r: dict(name=n, pbrMetallicRoughness=dict(baseColorFactor=[1, 1, 1, 1], metallicFactor=0, roughnessFactor=r))
j = json.dumps(dict(asset=dict(version='2.0', generator='build_hands.py'), scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes, materials=[mat('Glove', .82), mat('Sleeve', .94)], accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(blob) + (-len(blob) % 4))])).encode()
j += b' ' * (-len(j) % 4); blob += b'\0' * (-len(blob) % 4)
open(sys.argv[1], 'wb').write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(j) + 8 + len(blob)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
