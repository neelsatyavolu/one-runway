"""Reads the FAA airport diagram (public domain) as shapes in page points.

usage: python3 tools/parse_diagram.py diagram.svg   (made by: pdftocairo -svg in.pdf diagram.svg)
"""
import re, sys
import xml.etree.ElementTree as ET

NUM = re.compile(r'[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?')


def flatten(d, steps=6):
    """Path data (M L H V C Z, absolute, as cairo writes it) to a list of point lists."""
    out, cur, pos = [], [], (0.0, 0.0)
    for cmd, args in re.findall(r'([MLHVCZ])([^MLHVCZ]*)', d):
        n = [float(v) for v in NUM.findall(args)]
        if cmd == 'M':
            if len(cur) > 1: out.append(cur)
            pos = (n[0], n[1]); cur = [pos]
        elif cmd == 'L':
            for i in range(0, len(n), 2): pos = (n[i], n[i + 1]); cur.append(pos)
        elif cmd == 'H': pos = (n[-1], pos[1]); cur.append(pos)
        elif cmd == 'V': pos = (pos[0], n[-1]); cur.append(pos)
        elif cmd == 'C':
            for i in range(0, len(n), 6):
                a, b, c, e = pos, (n[i], n[i+1]), (n[i+2], n[i+3]), (n[i+4], n[i+5])
                for s in range(1, steps + 1):
                    t = s / steps; u = 1 - t
                    cur.append(tuple(u**3*a[k] + 3*u*u*t*b[k] + 3*u*t*t*c[k] + t**3*e[k] for k in (0, 1)))
                pos = e
        elif cmd == 'Z':
            if len(cur) > 1: out.append(cur)
            cur = []
    if len(cur) > 1: out.append(cur)
    return out


def matrix(t):
    if not t: return (1, 0, 0, 1, 0, 0)
    return tuple(float(v) for v in NUM.findall(t))


def shapes(path):
    """(fill, stroke, width, rings) for every drawn path, in page points."""
    result = []
    def walk(node, m):
        tag = node.tag.split('}')[-1]
        if tag in ('defs', 'clipPath', 'symbol'): return
        a, b, c, d, e, f = matrix(node.get('transform'))
        p = (m[0]*a + m[2]*b, m[1]*a + m[3]*b, m[0]*c + m[2]*d, m[1]*c + m[3]*d,
             m[0]*e + m[2]*f + m[4], m[1]*e + m[3]*f + m[5])
        if tag == 'path':
            rings = [[(p[0]*x + p[2]*y + p[4], p[1]*x + p[3]*y + p[5]) for x, y in r] for r in flatten(node.get('d', ''))]
            if rings: result.append((node.get('fill'), node.get('stroke'), node.get('stroke-width'), rings))
        for child in node: walk(child, p)
    walk(ET.parse(path).getroot(), (1, 0, 0, 1, 0, 0))
    return result


def area(r):
    return abs(sum(r[i-1][0]*r[i][1] - r[i][0]*r[i-1][1] for i in range(len(r)))) / 2


if __name__ == '__main__':
    found = shapes(sys.argv[1])
    print(len(found), 'paths')
    rows = []
    for i, (fill, stroke, width, rings) in enumerate(found):
        xs = [x for r in rings for x, _ in r]; ys = [y for r in rings for _, y in r]
        rows.append((sum(map(area, rings)) if fill != 'none' else 0, i, fill, stroke, width, len(rings), sum(map(len, rings)),
                     tuple(round(v, 1) for v in (min(xs), min(ys), max(xs), max(ys)))))
    print('largest fills')
    for r in sorted(rows, reverse=True)[:34]: print(r)
    print('long lines')
    for r in rows:
        x0, y0, x1, y1 = r[7]
        if r[2] == 'none' and max(x1-x0, y1-y0) > 120: print(r[1:])
