// public/world*/town.bin from the JSON files of the maps. Run it after anything that changes one of them: node --experimental-strip-types tools/town.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs'; import { gzipSync } from 'node:zlib';
import { packTown } from '../src/render/townFile.ts';
for (const w of ['world', 'world-sfo', 'world-atl'].filter((w) => existsSync(`public/${w}/things.json`))) {
  const names = ['things', 'homes', 'lots', 'roads', 'streets', 'hedges', 'rails'].filter((n) => existsSync(`public/${w}/${n}.json`)), text = names.map((n) => readFileSync(`public/${w}/${n}.json`));
  const out = gzipSync(packTown(Object.fromEntries(names.map((n, i) => [n, JSON.parse(text[i])]))), { level: 9 }); writeFileSync(`public/${w}/town.bin`, out);
  console.log(w, text.reduce((s, t) => s + gzipSync(t, { level: 9 }).length, 0) / 1000 | 0, '->', out.length / 1000 | 0, 'KB');
}
