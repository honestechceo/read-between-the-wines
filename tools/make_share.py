"""Rebuild icons/share.jpg (the link preview) with the app name lettered in gold.
Usage: python3 tools/make_share.py "The Spice Hut"
Needs Pillow and the Lora/Cardo fonts (paths below); edit FONT_* if yours differ."""
import sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter

NAME = sys.argv[1] if len(sys.argv) > 1 else 'The Spice Hut'
CLUB = 'Read Between the Wines Book Club'
LINE = 'Find your next read by trope, spice & mood.'
FONT_ITALIC = '/usr/share/fonts/truetype/google-fonts/Lora-Italic-Variable.ttf'
FONT_CAPS = '/usr/share/fonts/truetype/google-fonts/ofl/cardo/Cardo-Regular.ttf'

base = Image.open('tools/share-base.jpg').convert('RGB').resize((1200, 630), Image.LANCZOS)
W, H = base.size

def gold_text(img, xy, text, font):
    mask = Image.new('L', img.size, 0); d = ImageDraw.Draw(mask); d.text(xy, text, font=font, fill=255)
    img.paste(Image.new('RGB', img.size, (0, 0, 0)), (0, 0), mask.filter(ImageFilter.GaussianBlur(6)).point(lambda v: int(v * .85)))
    grad = Image.new('RGB', img.size); gd = ImageDraw.Draw(grad); bbox = d.textbbox(xy, text, font=font)
    for y in range(H):
        t = min(1, max(0, (y - bbox[1]) / max(1, bbox[3] - bbox[1])))
        c1, c2 = (250, 224, 150), (196, 142, 52)
        gd.line([(0, y), (W, y)], fill=tuple(int(c1[i] + (c2[i] - c1[i]) * t) for i in range(3)))
    img.paste(grad, (0, 0), mask)
    return bbox

img = base.copy(); x0 = 70
size = 96
while True:  # shrink long names so they stay clear of the candle
    title = ImageFont.truetype(FONT_ITALIC, size)
    if ImageDraw.Draw(img).textbbox((x0, 170), NAME, font=title)[2] <= 690 or size <= 56: break
    size -= 4
b1 = gold_text(img, (x0, 170 + (96 - size) // 2), NAME, title)
d = ImageDraw.Draw(img); ry = b1[3] + 26
d.line([(x0 + 4, ry), (x0 + 220, ry)], fill=(224, 176, 74), width=2)
d.line([(x0 + 262, ry), (x0 + 478, ry)], fill=(224, 176, 74), width=2)
cx = x0 + 241
d.polygon([(cx, ry + 9), (cx - 11, ry - 1), (cx - 11, ry - 6), (cx - 6, ry - 10), (cx, ry - 6), (cx + 6, ry - 10), (cx + 11, ry - 6), (cx + 11, ry - 1)], fill=(196, 30, 58), outline=(224, 176, 74))
d.text((x0 + 4, ry + 28), ' '.join('BROUGHT TO YOU BY'), font=ImageFont.truetype(FONT_CAPS, 22), fill=(214, 190, 150))
gold_text(img, (x0, ry + 62), CLUB, ImageFont.truetype(FONT_ITALIC, 30))
d.text((x0 + 4, ry + 128), LINE, font=ImageFont.truetype(FONT_ITALIC, 22), fill=(232, 214, 190))
img.save('icons/share.jpg', quality=86, optimize=True, progressive=True)
print('wrote icons/share.jpg for', NAME)
