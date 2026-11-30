// Stack It: "Year by year". Three views of where the stack's growth comes from, from
// Treasury data: how much each year added, money in and out (receipts vs. spending),
// and the average interest rate. One axis per view, a crosshair tooltip, arrow keys,
// and a table for every view.

import { dollarsToMeters } from './scale.js';
import { formatHeight, formatPercent, formatUSDCompact } from './format.js';
import { EVENTS } from './events.js';

const NS = 'http://www.w3.org/2000/svg';
function svgEl(name, attrs = {}, parent = null) {
  const node = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  parent?.append(node);
  return node;
}
const linear = (d0, d1, r0, r1) => (x) => r0 + ((x - d0) / (d1 - d0)) * (r1 - r0);

/** A "nice" tick step (1, 2, 2.5 or 5 times a power of ten) for about `count` ticks. */
export function niceStep(span, count = 5) {
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  return (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
}

/** Year-over-year change in the debt, from the yearly history. */
export function yearlyAdditions(history) {
  const out = [];
  for (let i = 1; i < history.length; i++) {
    const a = history[i - 1];
    const b = history[i];
    if (b.year - a.year === 1) out.push({ year: b.year, added: b.total - a.total, total: b.total });
  }
  return out;
}

const eventFor = (year) => EVENTS.find((e) => year >= e.year && year <= e.end);
const signedUSD = (v) => `${v < 0 ? '−' : '+'}${formatUSDCompact(Math.abs(v))}`;

export function createYearly(root) {
  const figure = root.querySelector('.yearly__chart');
  const svg = root.querySelector('.yearly__svg');
  const tip = root.querySelector('.yearly__tip');
  const live = root.querySelector('.yearly__live');
  const caption = root.querySelector('.yearly__caption');
  const legend = root.querySelector('.yearly__legend');
  const unitPick = root.querySelector('.yearly__units');
  const thead = root.querySelector('.yearly__table thead tr');
  const tbody = root.querySelector('.yearly__table tbody');

  let view = 'added';
  let units = 'dollars';
  let data = null;
  let model = null; // the current view's points, scales and tooltip text
  let focus = -1;

  // ---- Views ---------------------------------------------------------------------------
  const VIEWS = {
    added() {
      const gdpByYear = new Map(data.gdp.map((g) => [g.year, g.value]));
      const all = yearlyAdditions(data.history);
      const share = units === 'gdp';
      const points = (share ? all.filter((d) => gdpByYear.has(d.year)) : all.filter((d) => d.year >= 1930))
        .map((d) => ({ ...d, x: d.year, y: share ? d.added / gdpByYear.get(d.year) : d.added }));
      return {
        kind: 'bars',
        points,
        format: share ? (v) => formatPercent(v, 1) : (v) => formatUSDCompact(v),
        caption: share
          ? 'How much the debt grew each fiscal year, as a share of that year’s GDP (from 1961). Bars below the line are years it shrank.'
          : 'How much the debt grew each fiscal year since 1930, in nominal dollars. Bars below the line are years it shrank.',
        tip: (p) => [
          `FY ${p.year}`,
          share ? `${p.y >= 0 ? '+' : '−'}${formatPercent(Math.abs(p.y), 1)} of GDP` : signedUSD(p.added),
          `${p.added >= 0 ? 'Stack grew' : 'Stack shrank'} ${formatHeight(Math.abs(dollarsToMeters(p.added)))}`,
          eventFor(p.year)?.short,
        ],
        table: { head: ['Year', 'Change', 'As stack height', 'Debt at year end'],
          row: (p) => [`FY ${p.year}`, share ? formatPercent(p.y, 1) : signedUSD(p.added), formatHeight(dollarsToMeters(Math.abs(p.added))), formatUSDCompact(p.total)] },
        units: true,
      };
    },
    budget() {
      const points = (data.budget ?? []).map((d) => ({ ...d, x: d.year }));
      return {
        kind: 'pair',
        points,
        format: (v) => formatUSDCompact(v),
        caption: 'Federal receipts and spending by fiscal year, from the Monthly Treasury Statement. The shaded gap is each year’s deficit, most of what the stack grows by.',
        tip: (p) => [
          `FY ${p.year}`,
          `Spending ${formatUSDCompact(p.outlays)}`,
          `Receipts ${formatUSDCompact(p.receipts)}`,
          `Gap ${formatUSDCompact(p.deficit)} (stack +${formatHeight(dollarsToMeters(p.deficit))})`,
        ],
        table: { head: ['Year', 'Receipts', 'Spending', 'Deficit'],
          row: (p) => [`FY ${p.year}`, formatUSDCompact(p.receipts), formatUSDCompact(p.outlays), formatUSDCompact(p.deficit)] },
        series: [
          { key: 'outlays', label: 'Spending', cls: 'yearly__line--out' },
          { key: 'receipts', label: 'Receipts', cls: 'yearly__line--in' },
        ],
      };
    },
    rate() {
      const points = (data.rates ?? []).map((r) => {
        const [y, m] = r.date.split('-').map(Number);
        return { ...r, x: y + (m - 0.5) / 12, y: r.percent / 100 };
      });
      const monthYear = new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
      return {
        kind: 'line',
        points,
        format: (v) => formatPercent(v, 1),
        caption: 'The average interest rate on all interest-bearing Treasury debt, every month since 2001. A lower rate means each dollar of debt costs less to carry.',
        tip: (p) => [monthYear.format(new Date(`${p.date}T00:00:00Z`)), `${p.percent.toFixed(2)}% average rate`],
        table: { head: ['Month', 'Average rate'], row: (p) => [p.date.slice(0, 7), `${p.percent.toFixed(2)}%`],
          filter: (p) => p.date.endsWith('-12-31') || p === points.at(-1) },
      };
    },
  };

  // ---- Drawing ----------------------------------------------------------------------------
  function render() {
    if (!data) return;
    model = VIEWS[view]();
    unitPick.hidden = !model.units;
    caption.textContent = model.caption;
    renderLegend();
    renderTable();
    const pts = model.points;
    svg.replaceChildren();
    if (!pts.length) {
      caption.textContent = 'This data isn’t available right now.';
      return;
    }

    const width = Math.max(300, figure.clientWidth);
    const height = Math.round(Math.min(380, Math.max(240, width * 0.42)));
    const m = { l: 62, r: model.kind === 'pair' ? 76 : 16, t: 16, b: 30 };
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('width', width);
    svg.setAttribute('height', height);

    const values = model.kind === 'pair' ? pts.flatMap((p) => [p.receipts, p.outlays]) : pts.map((p) => p.y);
    let lo = Math.min(0, ...values);
    let hi = Math.max(...values);
    if (model.kind === 'pair') lo = 0;
    const step = niceStep(hi - lo);
    lo = Math.floor(lo / step) * step;
    hi = Math.ceil(hi / step) * step;
    const half = model.kind === 'bars' ? 0.5 : 0;
    const x = linear(pts[0].x - half, pts.at(-1).x + half, m.l, width - m.r);
    const y = linear(lo, hi, height - m.b, m.t);

    // Grid and labels (recessive)
    const grid = svgEl('g', { class: 'chart__grid' }, svg);
    for (let v = lo; v <= hi + step / 2; v += step) {
      svgEl('line', { x1: m.l, x2: width - m.r, y1: y(v), y2: y(v), class: Math.abs(v) < step / 1e6 ? 'yearly__zero' : '' }, grid);
      svgEl('text', { x: m.l - 8, y: y(v) + 4, 'text-anchor': 'end', class: 'chart__ylabel' }, grid).textContent = model.format(v);
    }
    const span = pts.at(-1).x - pts[0].x;
    const xStep = span > 60 ? 20 : span > 20 ? 5 : 2;
    for (let yr = Math.ceil(pts[0].x / xStep) * xStep; yr <= pts.at(-1).x; yr += xStep) {
      svgEl('text', { x: x(yr), y: height - m.b + 18, 'text-anchor': 'middle', class: 'chart__xlabel' }, grid).textContent = String(yr);
    }

    if (model.kind === 'bars') {
      const bw = Math.max(1, (x(pts[0].x + 1) - x(pts[0].x)) - 2); // 2px gap between bars
      const g = svgEl('g', {}, svg);
      for (const p of pts) {
        const y0 = y(0);
        const y1 = y(p.y);
        svgEl('rect', {
          x: x(p.x) - bw / 2, width: bw, y: Math.min(y0, y1), height: Math.max(1, Math.abs(y1 - y0)), rx: Math.min(2, bw / 2),
          class: p.y >= 0 ? 'yearly__bar' : 'yearly__bar yearly__bar--down',
        }, g);
      }
    } else if (model.kind === 'pair') {
      const path = (key) => pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.x).toFixed(1)} ${y(p[key]).toFixed(1)}`).join('');
      // The gap between spending and receipts: the deficit
      const top = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.x).toFixed(1)} ${y(p.outlays).toFixed(1)}`).join('');
      const back = [...pts].reverse().map((p) => `L${x(p.x).toFixed(1)} ${y(p.receipts).toFixed(1)}`).join('');
      svgEl('path', { d: `${top}${back}Z`, class: 'yearly__gap' }, svg);
      const lastP = pts.at(-1);
      svgEl('text', { x: x(lastP.x) - 6, y: (y(lastP.outlays) + y(lastP.receipts)) / 2 + 4, 'text-anchor': 'end', class: 'yearly__gap-label' }, svg).textContent = 'Deficit';
      for (const s of model.series) {
        svgEl('path', { d: path(s.key), class: `yearly__line ${s.cls}` }, svg);
        // Direct label at the end of each line
        svgEl('text', { x: x(lastP.x) + 8, y: y(lastP[s.key]) + 4, class: `yearly__end-label ${s.cls}` }, svg).textContent = s.label;
      }
    } else {
      const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.x).toFixed(1)} ${y(p.y).toFixed(1)}`).join('');
      svgEl('path', { d: `${d}L${x(pts.at(-1).x)} ${y(lo)}L${x(pts[0].x)} ${y(lo)}Z`, class: 'chart__area' }, svg);
      svgEl('path', { d, class: 'chart__line' }, svg);
    }

    svgEl('line', { class: 'chart__cross', y1: m.t, y2: height - m.b, visibility: 'hidden' }, svg);
    model.scales = { x, y, width };
    if (focus >= 0) show(Math.min(focus, pts.length - 1), false);
  }

  function renderLegend() {
    legend.replaceChildren();
    legend.hidden = !model.series;
    for (const s of model.series ?? []) {
      const item = document.createElement('span');
      item.className = 'yearly__legend-item';
      const sw = document.createElement('i');
      sw.className = `yearly__swatch ${s.cls}`;
      item.append(sw, s.label);
      legend.append(item);
    }
  }

  function renderTable() {
    thead.replaceChildren(...model.table.head.map((h) => {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = h;
      return th;
    }));
    const rows = model.table.filter ? model.points.filter(model.table.filter) : model.points;
    tbody.replaceChildren(...[...rows].reverse().map((p) => {
      const tr = document.createElement('tr');
      for (const text of model.table.row(p)) {
        const td = document.createElement('td');
        td.textContent = text;
        tr.append(td);
      }
      return tr;
    }));
  }

  // ---- Hover, focus, keys ---------------------------------------------------------------------
  function show(i, announce = true) {
    if (!model?.scales) return;
    const pts = model.points;
    focus = Math.max(0, Math.min(pts.length - 1, i));
    const p = pts[focus];
    const { x, width } = model.scales;
    const cx = x(p.x);
    const cross = svg.querySelector('.chart__cross');
    cross.setAttribute('x1', cx);
    cross.setAttribute('x2', cx);
    cross.setAttribute('visibility', 'visible');
    svg.querySelectorAll('.is-focus').forEach((n) => n.classList.remove('is-focus'));
    if (model.kind === 'bars') svg.querySelectorAll('.yearly__bar')[focus]?.classList.add('is-focus');

    const lines = model.tip(p).filter(Boolean);
    tip.replaceChildren(...lines.map((text, j) => {
      const s = document.createElement('span');
      s.className = j === 0 ? 'chart__tip-year' : j === 1 ? 'chart__tip-value' : 'chart__tip-row';
      s.textContent = text;
      return s;
    }));
    tip.hidden = false;
    const tw = tip.offsetWidth;
    tip.style.transform = `translate(${cx + 14 + tw > width ? cx - 14 - tw : cx + 14}px, 8px)`;
    if (announce) live.textContent = lines.join(', ');
  }

  function hide() {
    tip.hidden = true;
    svg.querySelector('.chart__cross')?.setAttribute('visibility', 'hidden');
    svg.querySelectorAll('.is-focus').forEach((n) => n.classList.remove('is-focus'));
  }

  function nearest(clientX) {
    const r = svg.getBoundingClientRect();
    const px = clientX - r.left;
    const pts = model.points;
    let best = 0;
    pts.forEach((p, i) => {
      if (Math.abs(model.scales.x(p.x) - px) < Math.abs(model.scales.x(pts[best].x) - px)) best = i;
    });
    return best;
  }

  svg.addEventListener('pointermove', (e) => model?.scales && show(nearest(e.clientX), false));
  svg.addEventListener('pointerleave', () => {
    if (document.activeElement !== figure) hide();
  });
  figure.addEventListener('focus', () => show(focus >= 0 ? focus : model.points.length - 1));
  figure.addEventListener('blur', hide);
  figure.addEventListener('keydown', (e) => {
    const jump = { ArrowLeft: -1, ArrowRight: 1, PageDown: -10, PageUp: 10 }[e.key];
    if (jump) {
      e.preventDefault();
      show(focus + jump);
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      show(e.key === 'Home' ? 0 : model.points.length - 1);
    }
  });

  root.querySelectorAll('[name="yearly-view"]').forEach((input) => input.addEventListener('change', () => {
    view = input.value;
    focus = -1;
    hide();
    render();
  }));
  root.querySelectorAll('[name="yearly-units"]').forEach((input) => input.addEventListener('change', () => {
    units = input.value;
    focus = -1;
    hide();
    render();
  }));
  new ResizeObserver(() => render()).observe(figure);

  return {
    setData(next) {
      data = next;
      render();
    },
  };
}
