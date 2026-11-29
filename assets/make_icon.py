"""Draws the Orchard app icon (assets/orchard.ico). Run: python assets/make_icon.py"""

from pathlib import Path

from PIL import Image, ImageDraw

S = 1024  # draw large, then scale down for each icon size
OUT = Path(__file__).resolve().parent


def lerp(a, b, t):
    return tuple(round(x + (y - x) * t) for x, y in zip(a, b))


def draw() -> Image.Image:
    top, bottom = (60, 207, 142), (23, 148, 92)
    grad = Image.new("RGBA", (S, S))
    px = grad.load()
    for y in range(S):
        for x in range(S):
            t = (x + y) / (2 * S)
            px[x, y] = (*lerp(top, bottom, t), 255)

    mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(mask).rounded_rectangle((32, 32, S - 32, S - 32), radius=230, fill=255)
    icon = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    icon.paste(grad, (0, 0), mask)

    d = ImageDraw.Draw(icon)
    cx, cy, r, w = S / 2, S * 0.565, S * 0.235, int(S * 0.078)
    d.ellipse((cx - r, cy - r, cx + r, cy + r), outline="white", width=w)
    # stem
    stem_w = int(w * 0.55)
    d.line((cx, cy - r, cx + S * 0.012, cy - r - S * 0.075), fill="white", width=stem_w)
    # leaf: an ellipse drawn flat, tilted, and placed at the top of the stem
    lw, lh = int(S * 0.20), int(S * 0.095)
    leaf = Image.new("RGBA", (lw, lh), (0, 0, 0, 0))
    ImageDraw.Draw(leaf).ellipse((0, 0, lw - 1, lh - 1), fill="white")
    leaf = leaf.rotate(32, expand=True, resample=Image.BICUBIC)
    lx = int(cx + S * 0.005)
    ly = int(cy - r - S * 0.075 - leaf.height + S * 0.03)
    icon.alpha_composite(leaf, (lx, ly))
    return icon


if __name__ == "__main__":
    img = draw()
    sizes = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
    img.save(OUT / "orchard.ico", sizes=sizes)
    img.resize((256, 256), Image.LANCZOS).save(OUT / "orchard.png")
    print("wrote", OUT / "orchard.ico")
