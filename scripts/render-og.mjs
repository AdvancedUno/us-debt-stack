// Render img/og-image.png (the link-preview image) from scripts/og-image.html
// with headless Chrome. Usage: npm run og
// Set CHROME to your browser's path if it isn't in the usual place.

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const candidates = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);
const chrome = candidates.find((p) => existsSync(p));
if (!chrome) {
  console.error('No Chrome or Edge found. Set CHROME=/path/to/chrome and try again.');
  process.exit(1);
}

const source = pathToFileURL(fileURLToPath(new URL('./og-image.html', import.meta.url))).href;
const out = fileURLToPath(new URL('../img/og-image.png', import.meta.url));
execFileSync(chrome, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
  '--window-size=1200,630', '--virtual-time-budget=6000', `--screenshot=${out}`, source,
], { stdio: 'inherit' });
console.log(`Wrote ${out}`);
