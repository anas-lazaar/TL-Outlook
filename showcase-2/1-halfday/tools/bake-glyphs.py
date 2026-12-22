"""Turns Archivo (wide, heavy) into flat outlines for the blocks.

    pip install fonttools brotli skia-pathops
    python3 tools/bake-glyphs.py fonts/archivo-latin-wdth-normal.woff2 glyphs.js

Every glyph is stretched to the full height of its cell: y runs 0 (foot) to 1 (top),
x is in units of cap height. The carving needs ink in every row, so only A-Z and 0-9.
"""
import sys, json, string
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
import pathops

src, out = sys.argv[1:3]
f = instantiateVariableFont(TTFont(src), {"wght": 820, "wdth": 118})
gs, cmap = f.getGlyphSet(), f.getBestCmap()
cap = f["OS/2"].sCapHeight
STEPS = 9

def flatten(ch):
    g = gs[cmap[ord(ch)]]
    path = pathops.Path()
    g.draw(path.getPen(glyphSet=gs))
    path.simplify(fix_winding=True)
    polys, cur = [], []
    for verb, pts in path.segments:
        if verb == "moveTo": cur = [pts[0]]
        elif verb == "lineTo": cur.append(pts[0])
        elif verb == "qCurveTo":
            # expand implied on-curve points
            off, end = list(pts[:-1]), pts[-1]
            p0 = cur[-1]
            for i, c in enumerate(off):
                p2 = end if i == len(off)-1 else ((c[0]+off[i+1][0])/2, (c[1]+off[i+1][1])/2)
                for s in range(1, STEPS+1):
                    t = s/STEPS
                    cur.append(tuple((1-t)**2*p0[k]+2*t*(1-t)*c[k]+t*t*p2[k] for k in (0,1)))
                p0 = p2
        elif verb == "curveTo":
            p0, (a, b, e) = cur[-1], pts
            for s in range(1, STEPS+1):
                t = s/STEPS
                cur.append(tuple((1-t)**3*p0[k]+3*t*(1-t)**2*a[k]+3*t*t*(1-t)*b[k]+t**3*e[k] for k in (0,1)))
        elif verb in ("closePath", "endPath"):
            polys.append(cur); cur = []
    return polys

def thin(p, tol=.0011):
    # Ramer-Douglas-Peucker on a closed outline: drops points a pixel would never show
    def rdp(a):
        if len(a) < 3: return a
        (x0, y0), (x1, y1) = a[0], a[-1]
        l = ((x1-x0)**2 + (y1-y0)**2)**.5 or 1e-9
        d = [abs((x1-x0)*(y0-y) - (x0-x)*(y1-y0))/l for x, y in a[1:-1]]
        m = max(d)
        if m < tol: return [a[0], a[-1]]
        i = d.index(m)+1
        return rdp(a[:i+1])[:-1] + rdp(a[i:])
    far = max(range(len(p)), key=lambda i: (p[i][0]-p[0][0])**2 + (p[i][1]-p[0][1])**2)
    return rdp(p[:far+1])[:-1] + rdp(p[far:]+[p[0]])[:-1]

res = {}
for ch in string.ascii_uppercase + string.digits:
    polys = flatten(ch)
    if ch == "Q":  # trim the tail to the baseline so the bowl keeps its size
        polys = [[(x, max(y, -8)) for x, y in p] for p in polys]
    xs = [x for p in polys for x, _ in p]; ys = [y for p in polys for _, y in p]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    clean = []
    for p in polys:
        q = []
        for x, y in p:
            v = (round((x-x0)/cap, 4), round((y-y0)/(y1-y0), 4))
            if v[1] < .004: v = (v[0], 0)      # snap feet and tops flat
            if v[1] > .996: v = (v[0], 1)
            if not q or q[-1] != v: q.append(v)
        if q[0] == q[-1]: q.pop()
        clean.append([c for v in thin(q) for c in v])
    res[ch] = [round((x1-x0)/cap, 4), clean]
with open(out, "w") as fh:
    fh.write("// Baked by tools/bake-glyphs.py from Archivo (OFL). [width, [x,y,x,y,...] per contour], height is 1.\n")
    fh.write("export default " + json.dumps(res, separators=(",", ":")) + ";\n")
print({k: v[0] for k, v in res.items()}, sum(len(p)//2 for v in res.values() for p in v[1]))
