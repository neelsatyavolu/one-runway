"""Records the radio voices with Kokoro (Apache-2.0), an open speech model that runs on this computer.

  python tools/voices.py words.json <folder with the model> public/voices [part/of]

words.json comes from tools/voices.mjs. Needs kokoro-onnx, numpy and ffmpeg. Split over processes with part/of; join the parts with
--join.
"""
import json, subprocess, sys
from pathlib import Path
import numpy as np, onnxruntime as ort
from kokoro_onnx import Kokoro
if sys.argv[-1] == '--join':
    all_ = [json.load(open(p)) for p in sorted(Path(sys.argv[1]).parent.glob(Path(sys.argv[1]).name + '.*'))]
    json.dump({k: {a: b for p in all_ for a, b in p[k].items()} for k in ('banks', 'flights')}, open(Path(sys.argv[3]) / 'index.json', 'w'), separators=(',', ':')); sys.exit()
RATE, GAP, PACE = 24000, 0.12, 1.2
words, model, out = json.load(open(sys.argv[1])), Path(sys.argv[2]), Path(sys.argv[3])
part, of = map(int, (sys.argv[4] if len(sys.argv) > 4 else '0/1').split('/'))
o = ort.SessionOptions(); o.intra_op_num_threads = 3; o.log_severity_level = 3
k = Kokoro.from_session(ort.InferenceSession(str(model / 'm.onnx'), o, providers=['CPUExecutionProvider']), str(model / 'v.bin'))
def take(text, voice):
    s, _ = k.create(text, voice=voice, speed=PACE, lang='en-gb' if voice[0] == 'b' else 'en-us')
    loud = np.flatnonzero(np.abs(s) > 0.012); s = s[max(0, loud[0] - 480):loud[-1] + 960]
    rms = np.sqrt(np.mean(s ** 2)); s = s * min(0.09 / rms, 0.95 / np.abs(s).max())
    n = 160; s[:n] *= np.linspace(0, 1, n); s[-n:] *= np.linspace(1, 0, n); return s
def write(path, takes):
    path.parent.mkdir(parents=True, exist_ok=True); quiet = np.zeros(int(RATE * GAP), 'f4'); at, cuts, all_ = GAP, [], [quiet]
    for s in takes: cuts.append([round(at, 3), round(len(s) / RATE, 3)]); all_ += [s, quiet]; at += len(s) / RATE + GAP
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-b:a', '40k', str(path)], input=np.concatenate(all_).astype('f4').tobytes(), check=True)
    return cuts
cuts = {'banks': {}, 'flights': {}}
for i, b in enumerate(words['banks']):
    if i % of == part: cuts['banks'][b['voice']] = dict(zip([w[0] for w in b['words']], write(out / f"{b['voice']}.mp3", [take(w[1], b['voice']) for w in b['words']])))
for i, (id_, name, pilot) in enumerate(words['flights']):
    if i % of == part: cuts['flights'][id_] = write(out / f'flights/{id_}.mp3', [take(f'{name},', words['tower']), take(f'{name},', pilot), take(f'{name}.', pilot)])
json.dump(cuts, open(f'{sys.argv[1]}.{part}', 'w'), separators=(',', ':'))
