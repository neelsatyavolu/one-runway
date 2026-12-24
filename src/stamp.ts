// The address of a file beside the script, with a mark that changes when what is in it does (vite.config.js).
declare const __STAMPS__: Readonly<Record<string, string>> | undefined;
const STAMPS = typeof __STAMPS__ === 'undefined' ? {} : __STAMPS__;
export function stamped(url: string): string { const path = url.replace(/^\//, ''), v = STAMPS[path] ?? STAMPS[path.split('/')[0]!]; return v ? `${url}?v=${v}` : url; }
