"""Builds the sharing images of the homepage, the blog page and article BG-105 (1200 x 630).

Run from anywhere: python scripts/og_image_generator.py
Social networks cache an image by its address, so a new design needs a new file
name here and in the og:image and twitter:image tags of the page.
"""
import os
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB = os.path.join(ROOT, "brandgeo", "web")
OUT = os.path.join(WEB, "images", "og-home-2026-12.png")

# Page cards: file name in images/og, label, white line, violet line, text, footer
CARDS = [
    ("og-blog.png", "BRANDGEO RESEARCH", "How AI engines", "talk about brands",
     "Original data and analysis on AI visibility and GEO.", "Research and articles"),
    ("og-bg-105.png", "BG-105 \u00b7 METHOD", "The Brand Fact Error Rate:", "method before data",
     "Is what AI engines say about a brand true? The protocol is on record.", "DOI 10.5281/zenodo.22279050"),
]

W, H = 1200, 630
PAD = 72
BG = (11, 10, 18)
WHITE = (245, 244, 250)
GRAY = (176, 172, 196)
VIOLET_A = (129, 132, 248)
VIOLET_B = (167, 115, 250)
LINE = (46, 42, 66)

FONTS = {
    "bold": ["C:/Windows/Fonts/segoeuib.ttf", "/usr/share/fonts/truetype/liberation2/LiberationSans-Bold.ttf"],
    "semi": ["C:/Windows/Fonts/seguisb.ttf", "/usr/share/fonts/truetype/liberation2/LiberationSans-Bold.ttf"],
    "regular": ["C:/Windows/Fonts/segoeui.ttf", "/usr/share/fonts/truetype/liberation2/LiberationSans-Regular.ttf"],
}
ENGINES = ["ChatGPT", "Google AI", "Gemini", "Perplexity", "Claude", "Grok"]


def font(size, weight="regular"):
    for path in FONTS[weight]:
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    raise SystemExit("No font found for " + weight)


def gradient_text(img, xy, text, fnt):
    mask = Image.new("L", img.size, 0)
    md = ImageDraw.Draw(mask)
    md.text(xy, text, font=fnt, fill=255)
    x0, _, x1, _ = md.textbbox(xy, text, font=fnt)
    grad = Image.new("RGB", img.size, VIOLET_A)
    gd = ImageDraw.Draw(grad)
    for x in range(x0, x1 + 1):
        t = (x - x0) / max(1, x1 - x0)
        gd.line([(x, 0), (x, H)], fill=tuple(int(a + (b - a) * t) for a, b in zip(VIOLET_A, VIOLET_B)))
    img.paste(grad, (0, 0), mask)


def canvas():
    img = Image.new("RGB", (W, H), BG)
    glow = Image.new("RGB", (W, H), BG)
    ImageDraw.Draw(glow).ellipse([W - 520, -260, W + 260, 420], fill=(62, 34, 120))
    img = Image.blend(img, glow.filter(ImageFilter.GaussianBlur(150)), 0.9)
    d = ImageDraw.Draw(img)

    # The mark and the name
    logo = Image.open(os.path.join(WEB, "logo.png")).convert("RGBA")
    lh = 64
    lw = round(logo.width * lh / logo.height)
    logo = logo.resize((lw, lh), Image.LANCZOS)
    img.paste(logo, (PAD, 60), logo)
    d.text((PAD + lw + 20, 92), "BrandGEO", font=font(44, "semi"), fill=WHITE, anchor="lm")
    d.text((W - PAD, 92), "getbrandgeo.com", font=font(28), fill=GRAY, anchor="rm")
    return img, d


def save(img, out):
    img.save(out, "PNG", optimize=True)
    print("saved", os.path.relpath(out, ROOT), os.path.getsize(out) // 1024, "KB")


def home():
    img, d = canvas()

    # The question the product answers
    big = font(75, "bold")
    d.text((PAD, 186), "Are AI models recommending", font=big, fill=WHITE)
    gradient_text(img, (PAD, 278), "your brand?", big)
    d.text((PAD, 412), "See which AI engines name you, and who they name instead.",
           font=font(32), fill=GRAY)

    # The engines
    d.line([(PAD, 500), (W - PAD, 500)], fill=LINE, width=2)
    fnt = font(28, "semi")
    widths = [d.textlength(name, font=fnt) for name in ENGINES]
    gap = (W - 2 * PAD - sum(widths)) / (len(ENGINES) - 1)
    x = PAD
    for name, width in zip(ENGINES, widths):
        d.text((x, 546), name, font=fnt, fill=WHITE, anchor="lm")
        x += width + gap

    save(img, OUT)


def card(name, label, line1, line2, text, footer):
    img, d = canvas()
    big = font(75, "bold")
    body = font(32)
    for value, fnt in ((line1, big), (line2, big), (text, body)):
        if d.textlength(value, font=fnt) > W - 2 * PAD:
            raise SystemExit("Too wide for the card: " + value)
    d.text((PAD, 172), label, font=font(26, "semi"), fill=VIOLET_B)
    d.text((PAD, 214), line1, font=big, fill=WHITE)
    gradient_text(img, (PAD, 306), line2, big)
    d.text((PAD, 428), text, font=body, fill=GRAY)
    d.line([(PAD, 510), (W - PAD, 510)], fill=LINE, width=2)
    d.text((PAD, 553), footer, font=font(28, "semi"), fill=WHITE, anchor="lm")
    save(img, os.path.join(WEB, "images", "og", name))


if __name__ == "__main__":
    home()
    for args in CARDS:
        card(*args)
