"""Puts a filmed section in its window, draws the cursor and writes the clip to ../x.
python3 cut.py sieve <work folder>      needs numpy, Pillow and ffmpeg
cuts:  [from, to, how long, softness]   pieces of the film, in milliseconds. A piece may run backwards. The cursor shows in the last piece only.
tones: [place in the clip, colour]      the slow background"""
import json, math, os, subprocess as sp, sys
import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__)); name, work = sys.argv[1:3]; plan = json.load(open(f'{HERE}/films.json'))[name]
W, H, w, h, X, Y, R, S, FRAME = 1920, 1080, 1600, 1000, 160, 40, 12, 8, 1000 / 60
track = json.load(open(f'{work}/{name}.json'))

order = []                                                    # which picture of the film stands at which place in the clip
for a, b, *more in plan['cuts']:
    count = round((more[0] if more else b - a) / FRAME); soft = more[1] if len(more) > 1 else 1; last = len(order)
    for i in range(count): order.append(min(len(track) - 1, max(0, round((a + (b - a) * (1 - (1 - i / count) ** soft)) / FRAME))))

def tone(p):
    stops = [(at, np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)], float)) for at, c in plan['tones']]
    if p <= stops[0][0]: return stops[0][1]
    for (a, one), (b, two) in zip(stops, stops[1:]):
        if p <= b: q = (p - a) / (b - a); q = q * q * (3 - 2 * q); return (one ** 2.2 * (1 - q) + two ** 2.2 * q) ** (1 / 2.2)
    return stops[-1][1]

quarter = Image.new('L', (R * S, R * S)); ImageDraw.Draw(quarter).pieslice((0, 0, 2 * R * S, 2 * R * S), 180, 270, fill=255); quarter = quarter.resize((R, R), Image.LANCZOS)
corners = [(slice(y, y + R), slice(x, x + R), np.asarray(quarter.rotate(turn), float)[..., None] / 255) for turn, x, y in ((0, 0, 0), (270, w - R, 0), (180, w - R, h - R), (90, 0, h - R))]
ARROW = [(0, 0), (0, 17), (4, 13.2), (6.6, 19.3), (9.1, 18.2), (6.5, 12.2), (12.1, 12.2)]

def cursor(img, x, y, down):
    left, top, size, k = math.floor(x) - 6, math.floor(y) - 6, 48, 1.75 * (.93 if down else 1)
    pts = [((x - left + a * k) * S, (y - top + b * k) * S) for a, b in ARROW]
    edge, body = Image.new('L', (size * S, size * S)), Image.new('L', (size * S, size * S))
    ImageDraw.Draw(edge).line(pts + pts[:2], fill=255, width=round(3.4 * S), joint='curve'); ImageDraw.Draw(body).polygon(pts, fill=255)
    x0, y0, x1, y1 = max(0, left), max(0, top), min(W, left + size), min(H, top + size)
    if x0 >= x1 or y0 >= y1: return
    part = img[y0:y1, x0:x1].astype(float)
    for layer, value in ((edge, 255), (body, 12)):
        a = np.asarray(layer.resize((size, size), Image.BOX), float)[y0 - top:y1 - top, x0 - left:x1 - left, None] / 255; part = part * (1 - a) + value * a
    img[y0:y1, x0:x1] = np.rint(part)

def picture(i, section):
    ground = tone(i / len(order)); img = np.empty((H, W, 3), np.uint8); img[:] = np.rint(ground); window = section.copy()
    for ys, xs, a in corners: window[ys, xs] = np.rint(section[ys, xs] * a + ground * (1 - a))
    img[Y:Y + h, X:X + w] = window
    if i >= last: x, y, down = track[order[i]]; cursor(img, x + X, y + Y, down)
    return img.tobytes()

film = sp.Popen(['ffmpeg', '-loglevel', 'error', '-i', f'{work}/{name}.mkv', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=sp.PIPE, stderr=sp.DEVNULL, bufsize=w * h * 6)
os.makedirs(f'{HERE}/../x', exist_ok=True)
clip = sp.Popen(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', '60', '-i', '-',
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '15', '-aq-mode', '3', '-profile:v', 'high', '-g', '120',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', f'{HERE}/../x/{plan["out"]}.mp4'], stdin=sp.PIPE)
kept, at = {}, -1
for i, want in enumerate(order):
    while at < max(want, max(order[:last], default=-1)):
        at += 1; kept[at] = np.frombuffer(film.stdout.read(w * h * 3), np.uint8).reshape(h, w, 3)
    clip.stdin.write(picture(i, kept[want]))
    if i >= last: kept = {k: v for k, v in kept.items() if k >= want}
clip.stdin.close(); clip.wait(); film.kill()
print(name, f'{len(order) / 60:.2f} seconds, the section starts to run at {last / 60:.2f}')
