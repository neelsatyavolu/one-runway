import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';

/** A few letters from what is in each file of the airports, and in each other folder as a whole. They go into the address
 *  (src/stamp.ts), so a browser may keep a file for long and still never pairs an old one with a newer game. A single file's size is
 *  in it too: just after a release a server may still hand out the old one under the new address, and that must not be kept. */
function stamps() {
  const all = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => `${f.parentPath}/${f.name}`).sort(), of = (files) => { const h = createHash('sha256'); for (const f of files) h.update(f).update(readFileSync(f)); return h.digest('hex').slice(0, 8); };
  const each = Object.fromEntries(['world', 'world-sfo', 'world-atl'].flatMap((d) => all(`public/${d}`).map((f) => [f.slice('public/'.length), `${of([f])}.${statSync(f).size}`])));
  return { ...each, ...Object.fromEntries(['models', 'liveries', 'sounds', 'music', 'voices', 'voices-sfo', 'voices-atl'].map((d) => [d, of(all(`public/${d}`))])) };
}
const STAMPS = stamps();
/** Node wants to be told that an import is JSON; Vite hands the browser a module, which then may not say so. */
const jsonImports = {
  name: 'json-imports', enforce: 'pre',
  transform: (code, id) => (id.includes('/src/') && code.includes("with: { type: 'json' }") ? code.replaceAll(", { with: { type: 'json' } })", ')') : undefined),
};
/** The page asks for its own airport's data beside the main script; the names are only known once it is built. */
const airportChunks = {
  name: 'airport-chunks', enforce: 'post',
  transformIndexHtml: { order: 'post', handler: (html, { bundle }) => {
    if (!bundle) return html;
    const of = (code) => Object.values(bundle).filter((c) => c.type === 'chunk' && c.facadeModuleId?.includes(`/data/${code}/`)).map((c) => c.fileName);
    return html.replace('{}/* chunks */', JSON.stringify({ world: of('ksan'), 'world-sfo': of('ksfo'), 'world-atl': of('katl') })).replace('{}/* stamps */', JSON.stringify(Object.fromEntries(Object.entries(STAMPS).filter(([k]) => k.includes('/')))));
  } },
};
/** While developing, files are rebuilt under a server that has already read their sizes, so there the sizes stay out. */
const unsized = Object.fromEntries(Object.entries(STAMPS).map(([k, v]) => [k, v.split('.')[0]]));
export default ({ mode }) => ({ define: { __STAMPS__: JSON.stringify(mode === 'development' ? unsized : STAMPS) }, plugins: [jsonImports, airportChunks], build: { target: 'es2022' } });
