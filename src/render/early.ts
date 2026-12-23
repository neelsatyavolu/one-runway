/** The largest files are asked for by a line in index.html, before this script has even arrived. Each is handed over once. */
const early = (globalThis as { early?: Record<string, Promise<Response>> }).early ?? {};
export function get(url: string): Promise<Response> { const begun = early[url]; delete early[url]; return begun ? begun.catch(() => fetch(url)) : fetch(url); }
