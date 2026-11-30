// Stack It: the sky by altitude, as a real atmosphere: a deeper color overhead (zenith)
// fading to a lighter, warmer haze at the horizon. Morning blue at the ground, a dusk
// glow at airliner height, indigo at the edge of space, near-black in orbit.
// Stops are interpolated on a log scale of altitude.

// [altitude m, zenith rgb, horizon rgb]
const STOPS = [
  [0, [104, 168, 222], [238, 230, 214]],
  [150, [96, 160, 220], [232, 228, 218]],
  [2_000, [84, 138, 208], [246, 218, 184]],
  [9_000, [74, 98, 172], [242, 186, 146]],
  [20_000, [44, 46, 116], [172, 118, 138]],
  [60_000, [22, 20, 70], [86, 60, 124]],
  [150_000, [12, 11, 42], [40, 32, 86]],
  [1_000_000, [7, 7, 22], [18, 16, 44]],
  [10_000_000, [4, 4, 12], [8, 8, 22]],
];

const DARK_FROM = 15_000; // marker text switches to light ink above this

const t = (h) => Math.log10(Math.max(h, 0) + 1);
const mix = (a, b, k) => a.map((v, j) => Math.round(v + (b[j] - v) * k));
const rgb = (c) => `rgb(${c.join(' ')})`;

export function skyAt(altitude) {
  const x = t(altitude);
  let zenith = STOPS.at(-1)[1];
  let horizon = STOPS.at(-1)[2];
  for (let i = 0; i < STOPS.length - 1; i++) {
    const [h0, z0, r0] = STOPS[i];
    const [h1, z1, r1] = STOPS[i + 1];
    if (altitude <= h1) {
      const k = (x - t(h0)) / (t(h1) - t(h0));
      zenith = mix(z0, z1, k);
      horizon = mix(r0, r1, k);
      break;
    }
  }
  return {
    top: rgb(zenith),
    bottom: rgb(horizon),
    color: rgb(mix(zenith, horizon, 0.6)),
    cloud: rgb(mix([255, 255, 255], horizon, 0.18)), // clouds pick up the light around them
    dark: altitude >= DARK_FROM,
  };
}
