// Refresh data/snapshot.json from the live APIs.
// Usage: npm run snapshot   (or: node scripts/refresh-snapshot.mjs)
//
// Each piece is updated if its live request succeeds; a piece whose request fails keeps
// its previous saved value, so one slow or rate-limited API never wipes the snapshot.

import { readFile, writeFile } from 'node:fs/promises';
import { DATA_KEYS, fetchLive } from '../js/api.js';

const target = new URL('../data/snapshot.json', import.meta.url);

let previous = { data: {} };
try {
  previous = JSON.parse(await readFile(target, 'utf8'));
} catch {
  // first run: nothing saved yet
}

// Send an Origin like a browser would, so the World Bank's CDN never caches a copy
// without CORS headers (which would then break the site for browsers).
const { data, errors } = await fetchLive({ timeoutMs: 20_000, headers: { Origin: 'https://example.org' } });

const updated = Object.keys(data);
if (!updated.length) {
  for (const [key, err] of Object.entries(errors)) console.error(`${key}: ${err.message}`);
  console.error('Every request failed; snapshot not updated.');
  process.exit(1);
}
for (const [key, err] of Object.entries(errors)) {
  console.warn(`${key}: ${err.message} (keeping the saved value${previous.data[key] ? '' : ', none yet'})`);
}

const snapshot = {
  savedAt: new Date().toLocaleDateString('en-CA'), // local YYYY-MM-DD
  note: 'Fallback data for Stack It. Regenerate with `npm run snapshot`.',
  // Keep only the pieces the site still uses
  data: Object.fromEntries(DATA_KEYS.filter((k) => k in previous.data || k in data).map((k) => [k, data[k] ?? previous.data[k]])),
};
await writeFile(target, `${JSON.stringify(snapshot, null, 2)}\n`);
console.log(`Saved snapshot. Updated: ${updated.join(', ')}.${data.debt ? ` Debt ${data.debt.total} on ${data.debt.date}.` : ''}`);
