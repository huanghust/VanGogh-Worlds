"""Paint the nest map's four sky spreads — dawn / day / dusk / night — using the
same equirect brush-dash technique as the game's src/scene/skyPainter.ts.
Night matches the approved Café Terrace reference exactly (sampled indigo).

Output: tests/nest-sky-{dawn,day,dusk,night}.png (2048x1024 equirect strips).
"""
from pathlib import Path
import math
import random
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
W, H = 2048, 1024
SKY_FRAC = 0.62

MOODS = {
    # Aviary nighttime: royal blue, moonlit pale clouds, warm diamond stars
    "night": dict(
        stops=[(0.00, (7, 35, 126)), (0.50, (3, 38, 120)), (0.85, (20, 45, 110)), (1.00, (49, 78, 157))],
        fleck=(40, 70, 150), stars=150, heroes=14, clouds=6, cloud_tint=0.55,
        sun=None,
    ),
    # Aviary sunrise: a luminous WHITE morning — misty cream light, not pink
    "dawn": dict(
        stops=[(0.00, (234, 240, 246)), (0.25, (232, 236, 242)), (0.60, (226, 232, 236)), (0.85, (236, 234, 226)), (1.00, (242, 236, 222))],
        fleck=(250, 246, 238), stars=0, heroes=0, clouds=10, cloud_tint=0.92, mist=26,
        sun=(0.58, 0.22, (255, 252, 246), 130),
    ),
    # Aviary daytime: confident azure with big bright white clouds
    "day": dict(
        stops=[(0.00, (110, 170, 215)), (0.50, (103, 167, 199)), (0.85, (190, 215, 232)), (1.00, (235, 231, 223))],
        fleck=(140, 185, 225), stars=0, heroes=0, clouds=30, cloud_tint=0.95,
        sun=None,
    ),
    # Aviary sunset: the whole sky molten orange, white-hot sun low
    "dusk": dict(
        stops=[(0.00, (233, 196, 170)), (0.45, (240, 208, 175)), (0.75, (244, 166, 110)), (0.92, (243, 116, 71)), (1.00, (247, 140, 80))],
        fleck=(255, 190, 130), stars=30, heroes=4, clouds=14, cloud_tint=0.5,
        sun=(0.70, 0.88, (255, 244, 224), 130),
    ),
}


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def render(mood, cfg):
    rng = random.Random(20261121 + hash(mood) % 1000)
    stops = cfg["stops"]

    def sky_color(v):
        # below the horizon: fade the horizon color into dark haze, no flat slab
        if v > 1:
            horizon = stops[-1][1]
            dark = tuple(int(c * 0.3) for c in horizon)
            return lerp(horizon, dark, min(1, (v - 1) * 2.2))
        v = max(0, v)
        for i in range(len(stops) - 1):
            t0, c0 = stops[i]
            t1, c1 = stops[i + 1]
            if t0 <= v <= t1:
                return lerp(c0, c1, (v - t0) / (t1 - t0))
        return stops[-1][1]

    def jitter(c, amt=10):
        return tuple(max(0, min(255, ch + rng.randint(-amt, amt))) for ch in c)

    img = Image.new("RGB", (W, H))
    dr = ImageDraw.Draw(img, "RGBA")
    for y in range(H):
        dr.line([(0, y), (W, y)], fill=sky_color(y / (H * SKY_FRAC)))

    # painterly dashes — calm horizontal strokes with a gentle long-wave flow
    for _ in range(11000):
        x = rng.uniform(-40, W + 40)
        y = rng.uniform(0, H * SKY_FRAC)
        base = sky_color(y / (H * SKY_FRAC))
        col = jitter(base)
        if rng.random() < 0.15:
            col = lerp(col, cfg["fleck"], 0.3)
        alpha = rng.randint(18, 46)
        length = rng.uniform(24, 90)
        width = rng.uniform(1.5, 4.5)
        ang = math.sin(x * 0.0018 + (y / H) * 6.0) * 0.16 + rng.uniform(-0.1, 0.1)
        dx, dy = math.cos(ang) * length, math.sin(ang) * length
        dr.line([(x, y), (x + dx, y + dy)], fill=col + (alpha,), width=int(width))
        r = width / 2
        dr.ellipse([x - r, y - r, x + r, y + r], fill=col + (alpha,))
        dr.ellipse([x + dx - r, y + dy - r, x + dx + r, y + dy + r], fill=col + (alpha,))

    # dab clouds (day/dawn/dusk): loose clusters of soft strokes
    for _ in range(cfg["clouds"]):
        cx = rng.uniform(80, W - 80)
        cy = rng.uniform(H * 0.1, H * SKY_FRAC * 0.75)
        base = sky_color(cy / (H * SKY_FRAC))
        cloud_col = lerp(base, (255, 252, 246), cfg["cloud_tint"])
        for _ in range(rng.randint(24, 48)):
            x = cx + rng.gauss(0, 34)
            y = cy + rng.gauss(0, 9)
            ln = rng.uniform(14, 42)
            dr.line([(x, y), (x + ln, y + rng.uniform(-2, 2))],
                    fill=jitter(cloud_col, 8) + (rng.randint(30, 70),), width=int(rng.uniform(2, 5)))

    # mist banks: long soft horizontal streaks, layered like Aviary's foggy dawn
    for _ in range(cfg.get("mist", 0)):
        x = rng.uniform(-100, W + 100)
        y = rng.uniform(H * 0.12, H * SKY_FRAC * 0.95)
        ln = rng.uniform(300, 900)
        wdt = rng.uniform(6, 22)
        mist_col = (215 + rng.randint(0, 20), 226 + rng.randint(0, 16), 234 + rng.randint(0, 14))
        dr.line([(x, y), (x + ln, y + rng.uniform(-8, 8))], fill=mist_col + (rng.randint(22, 50),), width=int(wdt))

    # low sun bloom (sunrise / sunset): layered warm radial glow
    if cfg["sun"]:
        su, sv, scol, srad = cfg["sun"]
        sx, sy = su * W, sv * H * SKY_FRAC
        for rr, aa in ((srad, 26), (srad * 0.62, 48), (srad * 0.34, 90), (srad * 0.16, 160)):
            dr.ellipse([sx - rr, sy - rr, sx + rr, sy + rr], fill=scol + (aa,))

    # stars
    def star(cx, cy, s, core, glow):
        if glow:
            rr = s * 2.1
            dr.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=core + (glow,))
        dr.polygon([(cx, cy - s), (cx + s * 0.45, cy - s * 0.45), (cx + s, cy),
                    (cx + s * 0.45, cy + s * 0.45), (cx, cy + s),
                    (cx - s * 0.45, cy + s * 0.45), (cx - s, cy),
                    (cx - s * 0.45, cy - s * 0.45)], fill=core)

    STAR_COLORS = [(255, 248, 224), (255, 233, 176), (235, 240, 255)]
    for _ in range(cfg["stars"]):
        x = rng.uniform(10, W - 10)
        y = H * SKY_FRAC * (rng.random() ** 1.25) * 0.92
        s = rng.uniform(1.2, 3.2) * (1.6 if rng.random() < 0.08 else 1)
        star(x, y, s, rng.choice(STAR_COLORS), 0)
    for _ in range(cfg["heroes"]):
        x = rng.uniform(60, W - 60)
        y = rng.uniform(20, H * SKY_FRAC * 0.6)
        core = rng.choice(STAR_COLORS)
        s = rng.uniform(3.5, 5.5)
        star(x, y, s, core, 42)
        arm = s * 2.2
        dr.line([(x - arm, y), (x + arm, y)], fill=core + (120,), width=1)
        dr.line([(x, y - arm), (x, y + arm)], fill=core + (120,), width=1)

    img.save(ROOT / "tests" / f"nest-sky-{mood}.png")
    print(f"nest-sky-{mood}.png")


for mood, cfg in MOODS.items():
    render(mood, cfg)
