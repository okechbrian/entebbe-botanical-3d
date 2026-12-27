"""Bake seamless high-definition Entebbe laterite road, micro-gravel relief, verge turf, and bark textures."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

out = Path(__file__).resolve().parents[1] / 'public' / 'rally'
out.mkdir(exist_ok=True, parents=True)
rng = np.random.default_rng(9328)
N = 1536


def noise(nx, ny, size=N):
    field = rng.standard_normal((ny, nx)).astype('f')
    im = Image.fromarray(np.pad(field, 2, mode='wrap'))
    return np.array(
        im.resize((size, size), Image.Resampling.BICUBIC, box=(2, 2, nx + 2, ny + 2))
    )


def save(name, rgb, quality=92):
    im = Image.fromarray(np.clip(rgb, 0, 255).astype('uint8'))
    im.save(out / f'{name}.webp', quality=quality, method=5)
    return im


def bake_stones(im, count):
    draw = ImageDraw.Draw(im, 'RGBA')
    samples = rng.random((count, 4))
    for sx, sy, sr, tone in samples:
        px = sx * N
        py = sy * N
        # Concentrate coarser loose gravel along the center crown and outer shoulders, finer grit in tyre tracks
        u_norm = abs(sx - 0.5) * 2.0
        in_track = np.exp(-((u_norm - 0.32) / 0.13) ** 2)
        radius = (0.55 + 3.6 * (sr ** 3.6)) * (1.0 - 0.42 * in_track)
        alpha = int(52 + 108 * sr)
        # Embedded dark shadow socket beneath stone
        draw.ellipse(
            (px - radius, py - radius * 0.52, px + radius * 1.05, py + radius * 1.05),
            (48, 25, 13, alpha),
        )
        # Crushed quartz / ironstone mineral body
        if tone > 0.72:
            c = (232, 202, 162, alpha)  # Pale quartz aggregate chip
        elif tone > 0.32:
            c = (196, 128, 84, alpha)   # Warm ochre laterite pebble
        else:
            c = (122, 64, 38, alpha)    # Dark ironstone nodule
        draw.ellipse(
            (px - radius * 0.92, py - radius * 0.78, px + radius * 0.85, py + radius * 0.48),
            c,
        )
    im.save(out / 'laterite.webp', quality=92, method=5)


# Transverse road coordinate [-6.3 .. +6.3 m] & longitudinal seamless wrap [0 .. 2*pi]
x = np.linspace(-6.3, 6.3, N)[None, :].astype('f')
y = np.arange(N)[:, None].astype('f') * (2.0 * np.pi / N)

fine = noise(680, 640)
grain = noise(N, N)
macro = noise(7, 6)
mid = noise(42, 46)
washboard = np.sin(y * 38.0 + 0.35 * mid) * (0.4 + 0.6 * np.clip(0.5 + 0.3 * macro, 0, 1))

warp = x + 0.08 * np.sin(y * 2.0) + 0.035 * noise(12, 4) + 0.012 * mid
# Twin main compacted wheel tracks at ±2.02 m (u = 0.34 / 0.66) + subtle secondary passing lines
track_main = np.exp(-((np.abs(warp) - 2.02) / 0.52) ** 2)
track_inner = 0.35 * np.exp(-((np.abs(warp) - 1.35) / 0.38) ** 2)
wear = np.clip(track_main + track_inner, 0.0, 1.15)
crown = np.exp(-(warp / 0.85) ** 2)

patch = np.clip(0.52 + 0.25 * noise(9, 5), 0.0, 1.0)
furrows = noise(420, 12) * wear * patch
erosion = noise(28, 190) * np.clip((np.abs(x) - 3.2) / 2.2, 0.0, 1.0)

shade = (
    9.5 * macro
    + 5.5 * mid
    + 6.5 * noise(140, 130)
    + 7.5 * fine
    + 8.5 * grain
    + 4.5 * furrows
    + 3.2 * washboard
    + 5.0 * erosion
    + 7.5 * crown
    - wear * (14.0 + 18.0 * patch)
)

# Authentic Ugandan iron-rich red laterite soil + pale crushed-gravel center dust
soil = np.stack(
    [
        178.0 + shade * 1.02 + crown * 8.0,
        99.0 + shade * 0.86 + crown * 7.0,
        58.0 + shade * 0.70 + crown * 5.5,
    ],
    axis=2,
)

# Organic grassy shoulder transition along the outer 1.1 m of the ribbon
edge = np.clip((np.abs(x) - 5.15 + 0.22 * macro + 0.14 * mid + 0.08 * fine + 0.09 * grain) * 1.28, 0.0, 1.0)
herbs = 14.0 * noise(15, 11) + 12.0 * mid + 15.0 * fine + 17.0 * grain
grass = np.stack([88.0 + herbs * 0.85, 108.0 + herbs * 0.95, 46.0 + herbs * 0.55], axis=2)

bake_stones(save('laterite', soil * (1.0 - edge[:, :, None]) + grass * edge[:, :, None]), 21000)
save('verge', grass)

# High-frequency tileable crushed-aggregate & micro-rut bump/relief map (1024x1024)
G = 1024
g_coarse = noise(96, 96, G)
g_pebble = np.maximum(0.0, noise(320, 320, G)) ** 1.45 * 28.0
g_grit = noise(G, G, G) * 14.0
g_rills = noise(48, 220, G) * 9.0
gravel_h = 126.0 + 11.0 * g_coarse + g_pebble + g_grit + g_rills
save(
    'gravel',
    np.stack([gravel_h * 1.04, gravel_h * 0.98, gravel_h * 0.92], axis=2),
    quality=92,
)

bark = 16 * noise(11, 3, 512) + 11 * noise(57, 7, 512) + 14 * noise(134, 32, 512) + 11 * noise(512, 512, 512)
save('bark', np.stack([179 + bark, 158 + bark, 136 + bark], axis=2))
