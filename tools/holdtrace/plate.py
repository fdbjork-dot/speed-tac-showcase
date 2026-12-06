import cv2, numpy as np, sys
W, H = 2560, 960; UP, DOWN = 22.0, 28.0            # degrees of sky above and ground below the horizon
YAW = (UP + DOWN) * W / H
def plate(name, center, tex, out, flip=False, expo=0.35, warm=(1,1,1), detail=0.55):
    im = cv2.imread(f'{name}.hdr', cv2.IMREAD_UNCHANGED); h, w = im.shape[:2]
    band = im[int(h*0.42):int(h*0.58)]; x = im * (expo / np.median(band.mean(axis=2)))
    x = x / (1 + x) * 1.25; x = np.clip(x, 0, 1) ** (1/2.2)
    ppd = w / 360.0; cw = int(YAW * ppd); x0 = int(center * w - cw / 2); y0 = int(h/2 - UP * ppd); y1 = int(h/2 + DOWN * ppd)
    crop = np.take(x[y0:y1], np.arange(x0, x0 + cw) % w, axis=1)
    if flip: crop = crop[:, ::-1]
    big = cv2.resize(crop, (W, H), interpolation=cv2.INTER_LANCZOS4)
    big = np.clip(big + 0.6 * (big - cv2.GaussianBlur(big, (0, 0), 3)), 0, 1)          # unsharp
    hz = int(H * UP / (UP + DOWN))
    # Ground detail: a real dirt texture laid down in perspective, added as fine detail only.
    t = cv2.imread(tex).astype(np.float32) / 255; tg = cv2.cvtColor(t, cv2.COLOR_BGR2GRAY)
    yy, xx = np.mgrid[hz + 2:H, 0:W].astype(np.float32); d = 140.0 / (yy - hz)             # depth, arbitrary units
    u = ((xx - W/2) * d * 0.9) % tg.shape[1]; v = (d * 420.0) % tg.shape[0]
    lay = np.zeros_like(yy)
    for lvl, (lo, hi) in enumerate([(0, 1.2), (1.2, 3), (3, 8), (8, 1e9)]):                 # blurrier texture further out
        src = tg if lvl == 0 else cv2.GaussianBlur(tg, (0, 0), 2.0 ** lvl, borderType=cv2.BORDER_REFLECT)
        s = cv2.remap(src, u, v, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP); m = (d >= lo) & (d < hi); lay[m] = s[m]
    hp = lay - cv2.GaussianBlur(lay, (0, 0), 9); fade = np.clip((yy - hz) / 60.0, 0, 1)
    big[hz + 2:H] = np.clip(big[hz + 2:H] * (1 + detail * 2.2 * hp * fade)[..., None], 0, 1)
    big = big * np.array(warm[::-1], np.float32)
    g = np.random.default_rng(7).normal(0, 0.012, (H, W, 1)).astype(np.float32); big = np.clip(big + g, 0, 1)
    cv2.imwrite(out, (big * 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 82]); print(out, hz / H)
plate('goegap', 0.36, 'gravelly_sand.jpg', 'plate_midday.jpg')
plate('goegap_road', 0.24, 'dry_ground_01.jpg', 'plate_dusk.jpg', warm=(1.05, 0.98, 0.9))
plate('aarfontein_sunrise', 0.50, 'dry_ground_rocks.jpg', 'plate_dawn.jpg', expo=0.42)
plate('aarfontein_dusk', 0.47, 'dry_ground_rocks.jpg', 'plate_overcast.jpg', expo=0.33)
