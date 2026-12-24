/** Node wants to be told that an import is JSON; Vite hands the browser a module, which then may not say so. */
const jsonImports = {
  name: 'json-imports', enforce: 'pre',
  transform: (code, id) => (id.includes('/src/') && code.includes("with: { type: 'json' }") ? code.replaceAll(", { with: { type: 'json' } })", ')') : undefined),
};
export default { plugins: [jsonImports], build: { target: 'es2022' } };
