"""Contact sheet of the viewpoints. sheet.py <out.jpg> <columns> <pictures...>"""
import sys
from PIL import Image, ImageDraw
out, cols, files = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
w = 1920 // cols; ims = [Image.open(f).convert('RGB') for f in files]; h = max(round(i.height * w / i.width) for i in ims)
s = Image.new('RGB', (w * cols, h * -(-len(ims) // cols)))
for k, (f, i) in enumerate(zip(files, ims)):
    i = i.resize((w, round(i.height * w / i.width)), Image.LANCZOS); s.paste(i, (k % cols * w, k // cols * h)); ImageDraw.Draw(s).text((k % cols * w + 8, k // cols * h + 6), f.split('/')[-1][:-4], fill='yellow')
s.save(out, quality=88)
