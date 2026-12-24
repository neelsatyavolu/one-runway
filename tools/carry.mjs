// A page opened just before a release goes on asking for the scripts it knows. `keep` puts the last build's aside, `lay` puts them beside the new ones, for two weeks.
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync, unlinkSync } from 'node:fs';
const from = 'dist/assets', by = '.carried', DAYS = 14; mkdirSync(by, { recursive: true });
if (process.argv[2] === 'keep') {
  for (const f of existsSync(from) ? readdirSync(from) : []) if (/\.(js|css)$/.test(f) && !existsSync(`${by}/${f}`)) copyFileSync(`${from}/${f}`, `${by}/${f}`);
  for (const f of readdirSync(by)) if (Date.now() - statSync(`${by}/${f}`).mtimeMs > DAYS * 864e5) unlinkSync(`${by}/${f}`);
} else { let n = 0; for (const f of readdirSync(by)) if (!existsSync(`${from}/${f}`)) { copyFileSync(`${by}/${f}`, `${from}/${f}`); n++; } console.log(n, 'scripts of earlier releases kept'); }
