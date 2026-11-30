// Stack It: scenery that moves with the climb but isn't data. The sun, layered hills
// and a distant skyline on the horizon, clouds with parallax, then stars, the Milky
// Way and Earth falling away below you in space.

import { HILLS_FAR, HILLS_MID, SKYLINE, cloudMarkup } from './art.js';

// [altitude m, x position (% of width), scale, depth, layer, shape]
// depth < 1 drifts slower (far away); depth > 1 drifts faster and sits in front of the stack.
const CLOUDS = [
  [420, 8, 0.8, 0.7, 'back'], [700, 70, 1.1, 0.85, 'back'], [1_100, 30, 0.9, 1.25, 'front'],
  [1_600, 84, 1.3, 0.9, 'back'], [2_300, 14, 1.0, 0.75, 'back'], [3_000, 58, 1.4, 1.3, 'front'],
  [3_900, 92, 0.9, 0.8, 'back'], [5_000, 40, 1.1, 0.95, 'back'], [6_200, 6, 1.5, 1.35, 'front'],
  [7_400, 74, 1.0, 0.8, 'back'], [9_800, 22, 1.2, 0.9, 'back', 2], [11_500, 66, 1.4, 0.85, 'back', 2],
  [13_000, 36, 1.0, 1.2, 'front', 2],
];

// The horizon drops more slowly than the ground under you as you rise: far hills lag most.
const LAND = [
  { cls: 'land land--far', markup: HILLS_FAR + SKYLINE, depth: 0.35 },
  { cls: 'land land--mid', markup: HILLS_MID, depth: 0.62 },
];

const EARTH_RADIUS_M = 6_371_000;
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const el = (cls, html = '') => {
  const node = document.createElement('div');
  node.className = cls;
  node.innerHTML = html;
  return node;
};

export function createScenery(stage) {
  const back = stage.querySelector('.scenery--back');
  const front = stage.querySelector('.scenery--front');

  const dawn = el('dawn'); // pre-dawn sky, faded out by the sunrise on arrival
  back.append(dawn);
  const milkyway = el('milkyway');
  const stars = el('stars');
  stars.style.boxShadow = starField(220, 7, 0);
  const bright = el('stars stars--bright');
  bright.style.boxShadow = starField(36, 91, 1);
  const sun = el('sun', '<div class="sun__glow"></div><div class="sun__core"></div>');
  const earth = el('earth', '<div class="earth__lights"></div>'); // city lights on the night side
  back.append(milkyway, stars, bright, sun, earth);

  const clouds = CLOUDS.map(([h, x, scale, depth, layer, shape], i) => {
    const node = el('cloud-wrap', cloudMarkup(shape ?? i % 2));
    node.style.left = `${x}%`;
    node.style.setProperty('--scale', scale);
    (layer === 'front' ? front : back).append(node);
    return { h, depth, el: node, shown: false };
  });

  // Hills go after the back clouds, so low clouds sit behind them on the horizon
  const land = LAND.map((l) => {
    const node = el(l.cls, l.markup);
    back.append(node);
    return { ...l, el: node };
  });

  return function update({ altitude, yAt, groundY, eye, vh, vw, visibleY }) {
    for (const l of land) {
      const y = eye + (groundY - eye) * l.depth;
      const shown = y < vh + 40;
      l.el.style.visibility = shown ? 'visible' : 'hidden';
      if (shown) l.el.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
    }

    for (const c of clouds) {
      const y = yAt(c.h, c.depth);
      const shown = visibleY(y, 200);
      if (shown) c.el.style.transform = `translate3d(-50%, ${y.toFixed(1)}px, 0) scale(var(--scale))`;
      if (shown !== c.shown) {
        c.el.style.visibility = shown ? 'visible' : 'hidden';
        c.shown = shown;
      }
    }

    // The sun: a warm, wide glow in the air; a small white disc with a hard glare in space.
    // These only change over part of the climb, so write them only when they change.
    setIfChanged(sun, '--space', smooth(15_000, 120_000, altitude).toFixed(2));

    // Stars fade in between 25 and 120 km; the Milky Way a little later
    const starAlpha = smooth(25_000, 120_000, altitude).toFixed(2);
    setIfChanged(stars, 'opacity', starAlpha);
    setIfChanged(bright, 'opacity', starAlpha);
    setIfChanged(milkyway, 'opacity', (smooth(60_000, 400_000, altitude) * 0.9).toFixed(2));

    // Earth: its apparent size shrinks with distance. Angular radius = asin(R / (R + h)).
    const earthAlpha = smooth(20_000, 80_000, altitude);
    earth.style.opacity = earthAlpha.toFixed(3);
    if (earthAlpha > 0) {
      const theta = Math.asin(EARTH_RADIUS_M / (EARTH_RADIUS_M + altitude));
      const diameter = Math.min(40_000, Math.max(90, vh * 1.1 * Math.tan(theta)));
      const horizon = vh * (0.86 - 0.1 * smooth(5e6, 4e7, altitude)); // top edge of the disc
      earth.style.width = `${diameter.toFixed(0)}px`;
      earth.style.height = `${diameter.toFixed(0)}px`;
      earth.style.transform = `translate3d(${(vw * 0.5 - diameter / 2).toFixed(0)}px, ${horizon.toFixed(0)}px, 0)`;
    }
  };
}

const lastValues = new WeakMap();
/** Write a style property only when its value changes (saves a style recalc per frame). */
function setIfChanged(node, prop, value) {
  let seen = lastValues.get(node);
  if (!seen) lastValues.set(node, (seen = {}));
  if (seen[prop] === value) return;
  seen[prop] = value;
  node.style.setProperty(prop, value);
}

// Deterministic star positions so every visit sees the same sky.
function starField(count, seed0, size) {
  let seed = seed0;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const shadows = [];
  for (let i = 0; i < count; i++) {
    const x = (rand() * 100).toFixed(2);
    const y = (rand() * 100).toFixed(2);
    const a = (0.35 + rand() * 0.65).toFixed(2);
    const s = size || (rand() > 0.92 ? 1 : 0);
    shadows.push(`${x}vw ${y}vh 0 ${s}px rgb(255 255 255 / ${a})`);
  }
  return shadows.join(',');
}
