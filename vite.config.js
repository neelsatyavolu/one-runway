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
    return html.replace('{}/* chunks */', JSON.stringify({ world: of('ksan'), 'world-sfo': of('ksfo') }));
  } },
};
export default { plugins: [jsonImports, airportChunks], build: { target: 'es2022' } };
