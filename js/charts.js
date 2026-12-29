// Small dependency-free SVG charts with hover/tap tooltips.
// Palette checked with a colorblind-safety validator against the white card surface.
export const SERIES = ['#008C7E', '#A8701A'];

const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
};

function niceMax(v) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

function frame(container, height) {
  container.innerHTML = '';
  container.classList.add('chart');
  const width = Math.max(280, container.clientWidth || 320);
  const svg = el('svg', { viewBox: `0 0 ${width} ${height}`, width: '100%', height, role: 'img' });
  const tip = document.createElement('div');
  tip.className = 'chart-tip';
  container.append(svg, tip);
  const show = (x, y, html) => {
    tip.innerHTML = html;
    tip.style.display = 'block';
    const w = tip.offsetWidth;
    tip.style.left = Math.min(Math.max(0, x - w / 2), width - w) + 'px';
    tip.style.top = Math.max(0, y - tip.offsetHeight - 10) + 'px';
  };
  const hide = () => { tip.style.display = 'none'; };
  svg.addEventListener('pointerleave', hide);
  return { svg, width, show, hide };
}

function yAxis(svg, { left, right, top, bottom, max, height, width, fmt }) {
  const ticks = 4;
  for (let i = 0; i <= ticks; i++) {
    const v = (max / ticks) * i;
    const y = height - bottom - ((height - top - bottom) * i) / ticks;
    svg.append(el('line', { x1: left, x2: width - right, y1: y, y2: y, class: 'grid' }));
    const t = el('text', { x: left - 6, y: y + 3.5, class: 'axis', 'text-anchor': 'end' });
    t.textContent = fmt ? fmt(v) : +v.toFixed(1);
    svg.append(t);
  }
}

// data: { labels: [...], series: [{ name, values: [...] }] } — stacked bars
export function barChart(container, data, { height = 170, unit = '' } = {}) {
  const { svg, width, show } = frame(container, height);
  const m = { left: 30, right: 6, top: 10, bottom: 22 };
  const totals = data.labels.map((_, i) => data.series.reduce((t, s) => t + (s.values[i] || 0), 0));
  const max = niceMax(Math.max(...totals, 1));
  yAxis(svg, { ...m, max, height, width, fmt: (v) => (Number.isInteger(v) ? v : '') });
  const plotW = width - m.left - m.right;
  const step = plotW / data.labels.length;
  const bw = Math.min(26, step * 0.62);
  const plotH = height - m.top - m.bottom;
  data.labels.forEach((label, i) => {
    const cx = m.left + step * i + step / 2;
    let base = height - m.bottom;
    data.series.forEach((s, si) => {
      const v = s.values[i] || 0;
      if (!v) return;
      const h = (v / max) * plotH;
      const top = base - h;
      const isTop = data.series.slice(si + 1).every((o) => !(o.values[i] || 0));
      const gap = si > 0 ? 2 : 0;
      const r = isTop ? Math.min(4, bw / 2, h / 2) : 0;
      const hh = Math.max(0, h - gap);
      const x = cx - bw / 2;
      const d = r
        ? `M${x},${base - gap} v${-(hh - r)} q0,${-r} ${r},${-r} h${bw - 2 * r} q${r},0 ${r},${r} v${hh - r} z`
        : `M${x},${base - gap} v${-hh} h${bw} v${hh} z`;
      svg.append(el('path', { d, fill: SERIES[si % SERIES.length] }));
      base = top;
    });
    if (i % Math.ceil(data.labels.length / 6) === 0 || i === data.labels.length - 1) {
      const t = el('text', { x: cx, y: height - 6, class: 'axis', 'text-anchor': 'middle' });
      t.textContent = label;
      svg.append(t);
    }
    const hit = el('rect', { x: cx - step / 2, y: m.top, width: step, height: plotH, fill: 'transparent' });
    hit.addEventListener('pointerenter', () => {
      const rows = data.series.map((s, si) =>
        `<div><i style="background:${SERIES[si % SERIES.length]}"></i>${s.name} <b>${s.values[i] || 0}${unit}</b></div>`).join('');
      show(cx, height - m.bottom - (totals[i] / max) * plotH, `<div class="tip-h">${data.tips ? data.tips[i] : label}</div>${rows}`);
    });
    svg.append(hit);
  });
  if (data.series.length > 1) {
    const legend = document.createElement('div');
    legend.className = 'legend';
    legend.innerHTML = data.series.map((s, si) => `<span><i style="background:${SERIES[si]}"></i>${s.name}</span>`).join('');
    container.prepend(legend);
  }
}

// points: [{ x: 'YYYY-MM-DD', y: number, note? }]
export function lineChart(container, points, { height = 170, unit = '' } = {}) {
  const { svg, width, show } = frame(container, height);
  if (!points.length) { container.innerHTML = '<div class="empty small">Nothing logged yet.</div>'; return; }
  const m = { left: 34, right: 10, top: 12, bottom: 22 };
  const ys = points.map((p) => p.y);
  let lo = Math.min(...ys), hi = Math.max(...ys);
  if (lo === hi) { lo -= 5; hi += 5; }
  const pad = (hi - lo) * 0.15;
  lo = Math.max(0, lo - pad); hi = hi + pad;
  const t0 = new Date(points[0].x).getTime();
  const t1 = Math.max(new Date(points[points.length - 1].x).getTime(), t0 + 86400000);
  const plotW = width - m.left - m.right, plotH = height - m.top - m.bottom;
  const X = (d) => m.left + ((new Date(d).getTime() - t0) / (t1 - t0)) * plotW;
  const Y = (v) => m.top + (1 - (v - lo) / (hi - lo)) * plotH;
  for (let i = 0; i <= 4; i++) {
    const v = lo + ((hi - lo) * i) / 4;
    const y = Y(v);
    svg.append(el('line', { x1: m.left, x2: width - m.right, y1: y, y2: y, class: 'grid' }));
    const t = el('text', { x: m.left - 6, y: y + 3.5, class: 'axis', 'text-anchor': 'end' });
    t.textContent = Math.round(v);
    svg.append(t);
  }
  const fmt = (d) => new Date(d + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  (points.length > 1 ? [points[0], points[points.length - 1]] : [points[0]]).forEach((p, i) => {
    const t = el('text', { x: X(p.x), y: height - 6, class: 'axis', 'text-anchor': i ? 'end' : 'start' });
    t.textContent = fmt(p.x);
    svg.append(t);
  });
  svg.append(el('path', {
    d: points.map((p, i) => `${i ? 'L' : 'M'}${X(p.x)},${Y(p.y)}`).join(' '),
    fill: 'none', stroke: SERIES[0], 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round',
  }));
  const cross = el('line', { y1: m.top, y2: height - m.bottom, class: 'cross', visibility: 'hidden' });
  svg.append(cross);
  points.forEach((p) => svg.append(el('circle', { cx: X(p.x), cy: Y(p.y), r: 4, fill: SERIES[0], stroke: '#fff', 'stroke-width': 2 })));
  const last = points[points.length - 1];
  const nearLeft = X(last.x) < m.left + 60;
  const lbl = el('text', { x: X(last.x) + (nearLeft ? 6 : -6), y: Y(last.y) - 9, class: 'value', 'text-anchor': nearLeft ? 'start' : 'end' });
  lbl.textContent = `${last.y}${unit}`;
  svg.append(lbl);
  const hit = el('rect', { x: m.left, y: 0, width: plotW, height, fill: 'transparent' });
  hit.addEventListener('pointermove', (ev) => {
    const r = svg.getBoundingClientRect();
    const x = ((ev.clientX - r.left) / r.width) * width;
    let best = points[0];
    for (const p of points) if (Math.abs(X(p.x) - x) < Math.abs(X(best.x) - x)) best = p;
    cross.setAttribute('x1', X(best.x)); cross.setAttribute('x2', X(best.x));
    cross.setAttribute('visibility', 'visible');
    show(X(best.x), Y(best.y), `<div class="tip-h">${fmt(best.x)}</div><b>${best.y}${unit}</b>${best.note ? `<div class="tip-n">${best.note}</div>` : ''}`);
  });
  hit.addEventListener('pointerleave', () => cross.setAttribute('visibility', 'hidden'));
  svg.append(hit);
}
