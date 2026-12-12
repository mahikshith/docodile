# Builds the hard-case OCR set: three known pages (letter, invoice, receipt)
# drawn at 200 dpi, then damaged the ways scans and phone photos are damaged.
# Writes <out>/<page>-<case>.(png|jpg) and <out>/truth.json.
import sys, json, math, io
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

out = sys.argv[1]
rng = np.random.default_rng(7)
F = '/usr/share/fonts/truetype/'
font = lambda name, size: ImageFont.truetype(F + name, size)
DPI = 200
pt = lambda v: int(round(v * DPI / 72))

LETTER = [
    ('h', 'Northgate Housing Association'),
    ('p', '14 Calder Row, Leeds LS2 7EQ. Telephone 0113 496 0182.'),
    ('p', ''),
    ('p', 'Ref: NH/2026/04417'),
    ('p', '9 March 2026'),
    ('p', ''),
    ('p', 'Dear Ms Okonkwo,'),
    ('p', ''),
    ('w', 'Thank you for your letter of 27 February about the heating in flat 12B. Our engineer visited on 3 March and found that the pump on the boiler had failed. A replacement part was ordered the same day and is due to arrive within five working days.'),
    ('p', ''),
    ('w', 'Until the repair is finished we will lend you two electric heaters at no cost. We will also credit £46.50 to your rent account to cover the extra electricity, which is our standard rate of £3.10 a day for fifteen days. If the work takes longer, the credit will be extended without you having to ask.'),
    ('p', ''),
    ('w', 'If the engineer cannot reach you on 07700 900461 to arrange a visit, please ring the repairs desk between 8:30 and 17:00, Monday to Friday, and quote the reference above. You do not need to be at home if you are happy for the caretaker to let us in.'),
    ('p', ''),
    ('w', 'We are sorry for the trouble this has caused, and for the eleven days it took us to answer your first report.'),
    ('p', ''),
    ('p', 'Yours sincerely,'),
    ('p', ''),
    ('p', 'Daniel Hartley'),
    ('p', 'Repairs Manager'),
]

INVOICE_HEAD = ['Brightwater Tools Ltd', 'Unit 7, Kiln Lane, Sheffield S3 8GG', 'VAT No. GB 284 7716 02']
INVOICE_META = [('Invoice No.', 'INV-20931'), ('Date', '14/03/2026'), ('Due', '13/04/2026'), ('Customer', 'Marlow & Finch Joinery')]
INVOICE_ROWS = [
    ('Description', 'Qty', 'Unit price', 'Amount'),
    ('Cordless drill 18V, twin battery', '4', '129.00', '516.00'),
    ('Masonry bit set, 8 piece', '12', '14.75', '177.00'),
    ('Oak dowel 10 mm x 1000 mm', '250', '0.86', '215.00'),
    ('Site delivery, zone B', '1', '38.50', '38.50'),
    ('Returned pallet, credit', '1', '-22.00', '-22.00'),
]
INVOICE_SUMS = [('Subtotal', '924.50'), ('VAT 20%', '184.90'), ('Total due', '£1,109.40')]
INVOICE_FOOT = ['Pay by bank transfer to sort code 40-17-62, account 51873094.', 'Please quote INV-20931. Thank you for your business.']

RECEIPT = [
    'GREENFIELD MARKET', '221 Station Road', 'Tel 020 7946 0321', '',
    '14/03/2026 18:42  Till 04', 'Receipt 0048217', '',
    'Semi skimmed milk 2L      1.65',
    'Sourdough loaf            3.20',
    'Free range eggs x12       2.95',
    'Bananas 0.84 kg           1.01',
    'Olive oil 500ml           6.49',
    'Washing up liquid         1.80',
    'Dark chocolate 85%        2.25',
    'Carrier bag               0.10', '',
    'SUBTOTAL                 19.45',
    'VAT INCLUDED              1.42',
    'TOTAL                   £19.45',
    'CARD ************4417',
    'AUTH CODE 093317', '',
    'Thank you for shopping with us',
]


def wrap(draw, text, fnt, width):
    lines, line = [], ''
    for word in text.split():
        test = (line + ' ' + word).strip()
        if draw.textlength(test, font=fnt) <= width: line = test
        else: lines.append(line); line = word
    if line: lines.append(line)
    return lines


def letter():
    W, H = pt(595), pt(842)
    im = Image.new('RGB', (W, H), 'white'); d = ImageDraw.Draw(im)
    body = font('liberation/LiberationSerif-Regular.ttf', pt(11)); head = font('liberation/LiberationSans-Bold.ttf', pt(18))
    x, y, truth = pt(72), pt(72), []
    for kind, text in LETTER:
        if kind == 'h': d.text((x, y), text, font=head, fill='black'); truth.append(text); y += pt(26)
        elif kind == 'w':
            for line in wrap(d, text, body, W - 2 * x): d.text((x, y), line, font=body, fill='black'); truth.append(line); y += pt(15)
        else:
            if text: d.text((x, y), text, font=body, fill='black'); truth.append(text)
            y += pt(15)
    return im, truth


def invoice():
    W, H = pt(595), pt(842)
    im = Image.new('RGB', (W, H), 'white'); d = ImageDraw.Draw(im)
    f = font('liberation/LiberationSans-Regular.ttf', pt(10)); b = font('liberation/LiberationSans-Bold.ttf', pt(10)); big = font('liberation/LiberationSans-Bold.ttf', pt(22))
    truth, x, y = [], pt(50), pt(50)
    d.text((x, y), 'INVOICE', font=big, fill=(30, 60, 120)); truth.append('INVOICE'); y += pt(36)
    for line in INVOICE_HEAD: d.text((x, y), line, font=f, fill='black'); truth.append(line); y += pt(14)
    y += pt(10)
    for label, value in INVOICE_META:
        d.text((x, y), label, font=b, fill='black'); d.text((x + pt(90), y), value, font=f, fill='black'); truth.append(label + ' ' + value); y += pt(14)
    y += pt(16)
    cols = [x, pt(330), pt(400), pt(545)]
    for i, row in enumerate(INVOICE_ROWS):
        if i == 0: d.rectangle([x - pt(4), y - pt(3), W - pt(46), y + pt(14)], fill=(225, 232, 244))
        fnt = b if i == 0 else f
        d.text((cols[0], y), row[0], font=fnt, fill='black')
        for k in (1, 2, 3):
            w = d.textlength(row[k], font=fnt); right = cols[k] if k == 3 else cols[k] + pt(50)
            d.text((right - w, y), row[k], font=fnt, fill='black')
        truth.append(' '.join(row)); y += pt(18)
        d.line([x - pt(4), y - pt(3), W - pt(46), y - pt(3)], fill=(170, 170, 170), width=1)
    y += pt(10)
    for label, value in INVOICE_SUMS:
        fnt = b if label.startswith('Total') else f
        d.text((pt(400), y), label, font=fnt, fill='black'); w = d.textlength(value, font=fnt); d.text((cols[3] - w, y), value, font=fnt, fill='black')
        truth.append(label + ' ' + value); y += pt(16)
    y += pt(24)
    small = font('liberation/LiberationSans-Regular.ttf', pt(8))
    for line in INVOICE_FOOT: d.text((x, y), line, font=small, fill=(60, 60, 60)); truth.append(line); y += pt(11)
    return im, truth


def receipt():
    W = pt(220); f = font('liberation/LiberationMono-Regular.ttf', pt(9))
    H = pt(30) + pt(12) * len(RECEIPT) + pt(30)
    im = Image.new('RGB', (W, H), 'white'); d = ImageDraw.Draw(im)
    y, truth = pt(24), []
    for line in RECEIPT:
        if line:
            w = d.textlength(line, font=f); x = (W - w) / 2 if len(line) < 26 and '  ' not in line else pt(14)
            d.text((x, y), line, font=f, fill=(20, 20, 20)); truth.append(' '.join(line.split()))
        y += pt(12)
    return im, truth


TWOCOL_LEFT = 'Rainwater harvesting is the practice of collecting rain that falls on a roof and storing it for later use. A typical house in a temperate climate sheds more water in a year than its garden needs. The simplest system is a barrel under a downpipe; larger systems use a buried tank, a pump and a filter. Stored rainwater is soft, which suits plants and washing machines, but it is not safe to drink without treatment. Before fitting a tank, check the area of the roof, the yearly rainfall and how much water the household would actually use.'
TWOCOL_RIGHT = 'A first-flush diverter throws away the first few litres of each shower, which carry dust, leaves and bird droppings from the roof. After that the water passes a mesh filter and enters the tank through a calmed inlet so that the sediment on the bottom is not stirred up. An overflow pipe takes the excess to a soakaway. In winter the pump should be protected from frost. Maintenance is light: clean the gutters twice a year, rinse the filter every month and inspect the tank once a year for cracks.'


def twocol():
    W, H = pt(595), pt(842)
    im = Image.new('RGB', (W, H), 'white'); d = ImageDraw.Draw(im)
    body = font('liberation/LiberationSerif-Regular.ttf', pt(10)); head = font('liberation/LiberationSerif-Bold.ttf', pt(16))
    truth, x, y = [], pt(56), pt(60)
    d.text((x, y), 'Collecting rainwater at home', font=head, fill='black'); truth.append('Collecting rainwater at home'); y += pt(34)
    colw = (W - 2 * x - pt(24)) // 2
    for k, text in enumerate((TWOCOL_LEFT + ' ' + TWOCOL_RIGHT, TWOCOL_RIGHT + ' ' + TWOCOL_LEFT)):
        yy = y
        for line in wrap(d, text, body, colw): d.text((x + k * (colw + pt(24)), yy), line, font=body, fill='black'); truth.append(line); yy += pt(13.5)
    return im, truth


# ---------- damage ----------

arr = lambda im: np.asarray(im).astype(np.float32)
img = lambda a: Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def noise(im, sigma=18, specks=0.004):
    a = arr(im); a += rng.normal(0, sigma, a.shape)
    mask = rng.random(a.shape[:2]); a[mask < specks] = 0; a[mask > 1 - specks] = 255
    return img(a)


def rotate(im, deg, fill=(255, 255, 255)): return im.rotate(deg, resample=Image.BICUBIC, expand=True, fillcolor=fill)


def light(im, lo=0.45, angle=35):
    a = arr(im); h, w = a.shape[:2]; yy, xx = np.mgrid[0:h, 0:w]
    t = (xx * math.cos(math.radians(angle)) + yy * math.sin(math.radians(angle))); t = (t - t.min()) / (t.max() - t.min())
    return img(a * (1 - (1 - lo) * t)[..., None])


def shadow(im, strength=0.5):
    # A soft-edged dark band across the page, the shape a phone or an arm throws.
    a = arr(im); h, w = a.shape[:2]; m = Image.new('L', (w, h), 255); d = ImageDraw.Draw(m)
    d.polygon([(w * 0.35, 0), (w, 0), (w, h * 0.55), (w * 0.2, h * 0.9), (0, h * 0.6)], fill=int(255 * strength))
    m = np.asarray(m.filter(ImageFilter.GaussianBlur(w / 28))).astype(np.float32) / 255
    return img(a * m[..., None])


def contrast(im, lo=120, hi=205):
    a = arr(im); return img(lo + a / 255 * (hi - lo))


def tint(im, paper=(238, 222, 170), ink=(70, 60, 110)):
    a = arr(im).mean(axis=2, keepdims=True) / 255; return img(a * np.array(paper) + (1 - a) * np.array(ink))


def invert(im): return img(255 - arr(im) * 0.92)


def find_coeffs(dst, src):
    m = []
    for (x, y), (u, v) in zip(dst, src): m += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]
    return np.linalg.solve(np.array(m, dtype=np.float64), np.array(src, dtype=np.float64).reshape(8))


def desk(w, h):
    # A wood-ish desk: brown with streaks.
    base = np.array([112, 84, 60], dtype=np.float32) + rng.normal(0, 6, (h, 1, 1)) + rng.normal(0, 4, (h, w, 1))
    return img(np.broadcast_to(base, (h, w, 3)).copy())


def photo(im, tilt=0.12, turn=4, scale=0.8):
    # The page lying on a desk, shot from an angle: far edge narrower, slight turn.
    w, h = im.size; W, H = int(w * scale * 1.35), int(h * scale * 1.3)
    pw, ph = w * scale, h * scale; ox, oy = (W - pw) / 2, (H - ph) / 2
    corners = [(ox + pw * tilt, oy + ph * 0.04), (ox + pw * (1 - tilt * 0.6), oy), (ox + pw * 1.04, oy + ph), (ox - pw * 0.03, oy + ph * 0.97)]
    c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn)); cx, cy = W / 2, H / 2
    corners = [(cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c) for x, y in corners]
    coeffs = find_coeffs(corners, [(0, 0), (w, 0), (w, h), (0, h)])
    page = im.convert('RGBA').transform((W, H), Image.PERSPECTIVE, coeffs, Image.BICUBIC)
    back = desk(W, H).convert('RGBA'); back.alpha_composite(page)
    return back.convert('RGB')


def jpeg(im, q):
    buf = io.BytesIO(); im.save(buf, 'JPEG', quality=q); return buf.getvalue()


def shrink(im, dpi): return im.resize((int(im.width * dpi / DPI), int(im.height * dpi / DPI)), Image.LANCZOS)


def fold(im):
    # Two fold lines and a coffee-ring style stain.
    a = arr(im); h, w = a.shape[:2]
    for y in (h // 3, 2 * h // 3): a[y - 2:y + 2] *= 0.78; a[y + 2:y + 9] *= 0.93
    yy, xx = np.mgrid[0:h, 0:w]; r = np.hypot(xx - w * 0.62, yy - h * 0.4); ring = np.exp(-((r - w * 0.11) / (w * 0.012)) ** 2)
    a -= ring[..., None] * np.array([40, 70, 110]); return img(a)


def fade(im):
    # Thermal paper losing its print: ink goes pale, unevenly from left to right.
    a = arr(im); h, w = a.shape[:2]; t = np.linspace(0.75, 0.3, w)[None, :, None]
    return img(255 - (255 - a) * t)


CASES = {
    'clean':      lambda im: im,
    'dpi100':     lambda im: shrink(im, 100),
    'dpi72':      lambda im: shrink(im, 72),
    'blur':       lambda im: im.filter(ImageFilter.GaussianBlur(2.2)),
    'noise':      lambda im: noise(im),
    'jpeg12':     lambda im: jpeg(shrink(im, 130), 12),
    'tilt2':      lambda im: rotate(im, 2),
    'tilt7':      lambda im: rotate(im, -7),
    'turn90':     lambda im: im.transpose(Image.ROTATE_90),
    'turn180':    lambda im: im.transpose(Image.ROTATE_180),
    'light':      lambda im: light(im),
    'shadow':     lambda im: shadow(im),
    'faint':      lambda im: contrast(im),
    'tint':       lambda im: tint(im),
    'dark':       lambda im: invert(im),
    'fold':       lambda im: fold(im),
    'photo':      lambda im: photo(im),
    'phone':      lambda im: jpeg(noise(shadow(photo(im, tilt=0.16, turn=-6)).filter(ImageFilter.GaussianBlur(0.8)), sigma=7, specks=0), 55),
    'phonedim':   lambda im: jpeg(noise(light(photo(im, tilt=0.1, turn=9, scale=0.6), lo=0.35, angle=70).filter(ImageFilter.GaussianBlur(1.1)), sigma=11, specks=0), 40),
    'chat':       lambda im: jpeg(noise(shadow(photo(im, tilt=0.14, turn=5, scale=0.42)), sigma=5, specks=0), 60),
}
ONLY = {'receipt': {'fade': fade, 'crumple': lambda im: rotate(fade(light(im, lo=0.6)), 3, fill=(200, 200, 200))}}

truth = {}
for name, make in (('letter', letter), ('invoice', invoice), ('receipt', receipt), ('twocol', twocol)):
    page, lines = make()
    for case, fn in {**({k: CASES[k] for k in ('clean', 'dpi100', 'tilt7', 'shadow', 'turn90', 'phone')} if name == 'twocol' else CASES), **ONLY.get(name, {})}.items():
        res = fn(page); key = f'{name}-{case}'
        if isinstance(res, bytes): path = key + '.jpg'; open(f'{out}/{path}', 'wb').write(res)
        else: path = key + '.png'; res.save(f'{out}/{path}')
        truth[path] = lines
json.dump(truth, open(f'{out}/truth.json', 'w'), ensure_ascii=False, indent=0)
print(len(truth), 'images')
