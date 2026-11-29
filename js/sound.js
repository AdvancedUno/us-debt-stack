// Stack It: optional ambient sound, off by default and only started by a click.
// Everything is generated with Web Audio, no audio files:
//  - wind: looped brown noise through a gusting low-pass filter; it picks up with height,
//    then thins out and goes silent above the atmosphere
//  - space: a low, slow drone that fades in once there's no air left to carry wind

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function createSound(button) {
  let ctx = null;
  let nodes = null;
  let on = false;
  let altitude = 0;
  const label = button.querySelector('.sound__label');

  function build() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    ctx = new Ctx();
    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    // Brown noise: integrated white noise, softer than hiss
    const seconds = 3;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < samples.length; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      samples[i] = last * 3.5;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    filter.Q.value = 0.8;
    // Gusts: a slow oscillator sweeping the filter
    const gust = ctx.createOscillator();
    gust.frequency.value = 0.11;
    const gustDepth = ctx.createGain();
    gustDepth.gain.value = 260;
    gust.connect(gustDepth).connect(filter.frequency);

    const wind = ctx.createGain();
    wind.gain.value = 0;
    noise.connect(filter).connect(wind).connect(master);

    // Space drone: a low fifth with a slow swell
    const drone = ctx.createGain();
    drone.gain.value = 0;
    for (const [freq, level] of [[55, 0.5], [82.41, 0.32], [110, 0.14]]) {
      const osc = ctx.createOscillator();
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = level;
      osc.connect(g).connect(drone);
      osc.start();
    }
    const swell = ctx.createOscillator();
    swell.frequency.value = 0.07;
    const swellDepth = ctx.createGain();
    swellDepth.gain.value = 0.015;
    swell.connect(swellDepth).connect(drone.gain);
    drone.connect(master);

    noise.start();
    gust.start();
    swell.start();
    nodes = { master, wind, filter, drone };
  }

  function apply() {
    if (!nodes) return;
    const now = ctx.currentTime;
    const air = 1 - smooth(25_000, 90_000, altitude); // wind dies out above the atmosphere
    const height = smooth(200, 9_000, altitude); //   and is strongest around the mountains
    nodes.wind.gain.setTargetAtTime(0.22 * air * (0.55 + 0.45 * height), now, 0.4);
    nodes.filter.frequency.setTargetAtTime(380 + 520 * height * air, now, 0.6);
    nodes.drone.gain.setTargetAtTime(0.045 * smooth(60_000, 400_000, altitude), now, 0.8);
  }

  function setOn(next) {
    on = next;
    button.setAttribute('aria-pressed', String(on));
    label.textContent = on ? 'Sound on' : 'Sound off';
    if (on) {
      if (!ctx) build();
      ctx.resume();
      apply();
      nodes.master.gain.setTargetAtTime(0.9, ctx.currentTime, 0.3);
    } else if (ctx) {
      nodes.master.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
      setTimeout(() => { if (!on) ctx.suspend(); }, 600);
    }
  }

  button.addEventListener('click', () => setOn(!on));
  // Don't keep playing in a background tab
  document.addEventListener('visibilitychange', () => {
    if (!ctx || !on) return;
    if (document.hidden) ctx.suspend();
    else ctx.resume();
  });

  let lastApplied = -1;
  return function update({ altitude: a }) {
    altitude = a;
    if (!on) return;
    // Only touch the audio graph when the height has changed meaningfully
    const key = Math.round(Math.log10(a + 1) * 40);
    if (key !== lastApplied) {
      lastApplied = key;
      apply();
    }
  };
}
