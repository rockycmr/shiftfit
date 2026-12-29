// Weight over time: one line, a labeled goal line, and a list of the numbers.
import { shortDay } from './core.js';

const W = 360;
const H = 210;
const M = { top: 14, right: 16, bottom: 28, left: 40 };

function niceStep(range) {
  for (const s of [1, 2, 5, 10, 20, 50]) if (range / s <= 4.5) return s;
  return 100;
}

export function weightChart(weighIns, { start, goal }) {
  const byDay = new Map();
  if (start.lb) byDay.set(start.day, start.lb);
  for (const w of weighIns) byDay.set(w.day, w.lb);
  const pts = [...byDay].map(([day, lb]) => ({ day, lb })).sort((a, b) => a.day - b.day);
  if (pts.length < 2) {
    return '<p class="note">Your line starts with your second weigh-in on a later day.</p>';
  }
  const values = pts.map((p) => p.lb).concat(goal ? [goal] : []);
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  const step = niceStep(Math.max(4, hi - lo));
  lo = Math.floor((lo - step * 0.2) / step) * step;
  hi = Math.ceil((hi + step * 0.2) / step) * step;
  const first = pts[0].day;
  const last = pts.at(-1).day;
  const x = (d) => M.left + ((d - first) / Math.max(1, last - first)) * (W - M.left - M.right);
  const y = (v) => M.top + ((hi - v) / (hi - lo)) * (H - M.top - M.bottom);

  let grid = '';
  for (let v = lo; v <= hi + 0.001; v += step) {
    grid += `<path class="c-grid" d="M${M.left} ${y(v)}H${W - M.right}"/><text class="c-text" x="${M.left - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  }
  const goalLine = goal ? `<path class="c-goal" d="M${M.left} ${y(goal)}H${W - M.right}"/><text class="c-text strong" x="${M.left + 4}" y="${y(goal) - 6}">Goal ${goal} lb</text>` : '';
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.day).toFixed(1)} ${y(p.lb).toFixed(1)}`).join('');
  const dots = pts.length <= 20 ? pts : [pts.at(-1)];
  const end = pts.at(-1);
  const endY = y(end.lb) < M.top + 20 ? y(end.lb) + 22 : y(end.lb) - 12;
  const data = JSON.stringify(pts.map((p) => [+x(p.day).toFixed(1), +y(p.lb).toFixed(1), `${shortDay(p.day)}: ${p.lb} lb`])).replace(/"/g, '&quot;');
  return `<div class="chart" data-points="${data}">
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Weight from ${pts[0].lb} to ${end.lb} pounds between ${shortDay(first)} and ${shortDay(last)}">
      ${grid}${goalLine}
      <path class="c-line" d="${line}"/>
      ${dots.map((p) => `<circle class="c-dot" cx="${x(p.day)}" cy="${y(p.lb)}" r="4"/>`).join('')}
      <text class="c-text strong" x="${Math.min(x(end.day), W - 4)}" y="${endY}" text-anchor="end">${end.lb} lb</text>
      <text class="c-text" x="${M.left}" y="${H - 8}">${shortDay(first)}</text>
      <text class="c-text" x="${W - M.right}" y="${H - 8}" text-anchor="end">${shortDay(last)}</text>
      <g class="c-hover" hidden><path class="c-cross"/><circle class="c-dot" r="5"/></g>
    </svg>
    <div class="c-tip" hidden></div>
    <details><summary class="link small">See the numbers</summary><ul class="rows">${[...pts].reverse().map((p) => `<li><span>${shortDay(p.day)}</span><span class="side">${p.lb} lb</span></li>`).join('')}</ul></details>
  </div>`;
}

function point(e) {
  const box = e.target.closest?.('.chart');
  const svg = box?.querySelector('svg');
  if (!svg || !svg.contains(e.target)) return;
  const r = svg.getBoundingClientRect();
  const at = ((e.clientX - r.left) / r.width) * W;
  const list = JSON.parse(box.dataset.points);
  const p = list.reduce((a, b) => (Math.abs(b[0] - at) < Math.abs(a[0] - at) ? b : a));
  const g = svg.querySelector('.c-hover');
  g.removeAttribute('hidden');
  g.querySelector('path').setAttribute('d', `M${p[0]} ${M.top}V${H - M.bottom}`);
  g.querySelector('circle').setAttribute('cx', p[0]);
  g.querySelector('circle').setAttribute('cy', p[1]);
  const tip = box.querySelector('.c-tip');
  tip.hidden = false;
  tip.textContent = p[2];
  tip.style.left = `${Math.min(78, Math.max(22, (p[0] / W) * 100))}%`;
}
document.addEventListener('pointermove', point);
document.addEventListener('pointerdown', point);
document.addEventListener('pointerout', (e) => {
  const box = e.target.closest?.('.chart');
  if (!box || box.contains(e.relatedTarget)) return;
  box.querySelector('.c-hover').setAttribute('hidden', '');
  box.querySelector('.c-tip').hidden = true;
});
