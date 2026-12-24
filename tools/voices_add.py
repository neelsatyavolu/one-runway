"""Adds newly recorded words to the voices already there:  python tools/voices_add.py <words.json> <folder of the new files> public/voices ...
words.json.0, .1 and so on beside it are what tools/voices.py wrote. Flights are whole files and are copied by hand."""
import json, subprocess, sys
from glob import glob
import numpy as np
RATE, LATE = 24000, 0.022  # packing the sound again puts this much silence before it
def read(p): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-'], capture_output=True, check=True).stdout, 'f4')
words, fresh, *homes = sys.argv[1:]; new = {k: v for p in glob(words + '.[0-9]*') for k, v in json.load(open(p))['banks'].items()}
for home in homes:
    index = json.load(open(f'{home}/index.json')); worst = 1
    for voice, cuts in new.items():
        old, add, path = read(f'{home}/{voice}.mp3'), read(f'{fresh}/{voice}.mp3'), f'{home}/{voice}.mp3'; at = len(old) / RATE
        if any(w in index['banks'][voice] for w in cuts): sys.exit(f'{home} {voice} has some of these already')
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-b:a', '40k', path], input=np.concatenate([old, add]).tobytes(), check=True)
        was = dict(index['banks'][voice]); index['banks'][voice] = {w: [round(a + LATE, 3), n] for w, (a, n) in {**was, **{w: [at + a, n] for w, (a, n) in cuts.items()}}.items()}; both = read(path)
        for w, (a, n) in list(cuts.items()) + list(was.items())[:40]:
            src, s = (add, a) if w in cuts else (old, a); x = src[int(s * RATE):int((s + n) * RATE)]; t = index['banks'][voice][w][0]; t = int(t * RATE); worst = min(worst, max(np.corrcoef(x, both[t + k:t + k + len(x)])[0, 1] for k in range(-24, 25)))  # within a millisecond
    json.dump(index, open(f'{home}/index.json', 'w'), separators=(',', ':')); print(home, 'worst likeness', round(float(worst), 3))
