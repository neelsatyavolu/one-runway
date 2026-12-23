// Lists what has to be recorded, as JSON for tools/voices.py:  node tools/voices.mjs > words.json
import { createServer } from 'vite';
const v = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'silent', optimizeDeps: { noDiscovery: true } }), m = await v.ssrLoadModule('/src/audio/phrases.ts');
process.stdout.write(JSON.stringify({ banks: m.BANKS.map((b) => ({ voice: b.voice, words: [...m.bank(b.side)] })), flights: m.CALLSIGNS.map((id) => [id, m.callsign(id), m.pilotOf(id)]), tower: m.TOWER }));
await v.close(); process.exit(0);
