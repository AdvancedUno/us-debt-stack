// Stack It: the fixed altimeter. Always shows the true height, whatever the zoom.
// Beside the readouts, an instrument tape scrolls past a fixed pointer: powers of ten,
// minor ticks, and a gold dot for each landmark, spaced exactly as the climb is.

import { LANDMARKS, metersToDollars, nextLandmark, progressAt } from './scale.js';
import { formatHeight, formatUSDCompact } from './format.js';

const WINDOW = 0.1; // how much of the climb (in progress units) the tape shows at once

const DECADES = [0.001, 0.01, 0.1, 1, 10, 100, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8];
const GAP_MARKS = [2e8, 3e8]; // the gap chapter is linear, so add a few round marks there
const tapeLabel = (h) => (h < 1 ? formatHeight(h).replace('.0 ', ' ') : formatHeight(h));

export function createAltimeter(root, { chapters }) {
  const field = (name) => root.querySelector(`[data-alt="${name}"]`);
  const fields = { height: field('height'), dollars: field('dollars'), next: field('next'), level: field('level') };
  const tape = root.querySelector('.tape');
  const track = root.querySelector('.tape__track');
  const last = {};
  let pxPerProgress = 0;

  // Build the marks once; positions in "progress" never change
  const marks = [];
  for (const d of DECADES) {
    marks.push({ h: d, cls: 'tape__tick tape__tick--major', label: tapeLabel(d) });
    if (d < 1e8) for (const k of [2, 5]) marks.push({ h: d * k, cls: 'tape__tick' });
  }
  for (const h of GAP_MARKS) marks.push({ h, cls: 'tape__tick tape__tick--major', label: tapeLabel(h) });
  for (const l of LANDMARKS) marks.push({ h: l.height, cls: 'tape__landmark', title: l.name });

  const nodes = marks.map((m) => {
    const node = document.createElement('span');
    node.className = m.cls;
    if (m.label) node.dataset.label = m.label;
    if (m.title) node.title = m.title;
    node._p = progressAt(m.h, chapters);
    return node;
  });
  track.replaceChildren(...nodes);

  function layout() {
    pxPerProgress = tape.clientHeight / WINDOW;
    for (const node of nodes) node.style.transform = `translateY(${(-node._p * pxPerProgress).toFixed(1)}px)`;
  }
  layout();
  window.addEventListener('resize', layout);

  const set = (name, text) => {
    if (last[name] !== text) {
      fields[name].textContent = text;
      last[name] = text;
    }
  };

  root.hidden = false;
  const html = document.documentElement;
  const intro = document.querySelector('.intro');
  const finale = document.querySelector('.finale');

  return function update({ altitude, level, stack, p, vh }) {
    // Shown only during the climb: not on the intro screen, not over the finale.
    const y = window.scrollY;
    html.classList.toggle('is-climbing', y > intro.offsetHeight * 0.4 && y < finale.offsetTop - vh * 0.45);

    set('height', formatHeight(altitude));
    const topDollars = metersToDollars(stack.top, stack.denomination);
    set('dollars', altitude <= stack.top * 1.0001 // standing on the top still counts as on the stack
      ? formatUSDCompact(metersToDollars(altitude, stack.denomination))
      : `Above the top (${formatUSDCompact(topDollars)})`);
    const next = nextLandmark(altitude);
    set('next', next ? `${next.name}, ${formatHeight(next.height - altitude)} up` : 'You reached the Moon');
    set('level', `one ${level.label}`);

    if (!pxPerProgress) layout();
    track.style.transform = `translateY(${(tape.clientHeight / 2 + p * pxPerProgress).toFixed(1)}px)`;
  };
}
