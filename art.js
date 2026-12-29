// Every picture in the app except the exercises: the sky on the Today screen,
// the food, the badges and the weight trail. All drawn in code, so it is tiny
// and works offline.
import { DAY, clock, dayOf, toDate } from './core.js';

// ------------------------------------------------------------------- sky

/** Rough sunrise and sunset for the middle of the US, by date. */
export function sunTimes(day) {
  const noonDate = toDate(day * DAY + 720);
  const year = noonDate.getFullYear();
  const n = (noonDate - new Date(year, 0, 1)) / 864e5;
  const length = (12 - 2.9 * Math.cos((2 * Math.PI * (n + 10)) / 365)) * 60;
  const summer = new Date(year, 0, 1).getTimezoneOffset() - noonDate.getTimezoneOffset();
  const noon = 728 + summer;
  return { rise: noon - length / 2, set: noon + length / 2 };
}

// top, middle, horizon, far ridge, middle ridge, front ridge
const NIGHT = ['#050f22', '#0f2748', '#2f5574', '#1d3a58', '#132a45', '#0c1c32'];
const LOOKS = {
  night: NIGHT,
  first: ['#10244a', '#4d5a86', '#e08e6a', '#44557c', '#25385a', '#132340'],
  dawn: ['#28508c', '#d5827a', '#ffc27d', '#8a7391', '#4a5479', '#223252'],
  morning: ['#1c62ab', '#6fb1df', '#fde3b8', '#86aac0', '#4c7f86', '#27545a'],
  noon: ['#155fae', '#5ba8e2', '#d3ecfb', '#83b1cc', '#468577', '#235a4a'],
  late: ['#2560a3', '#8db4d6', '#ffd59b', '#90a0b4', '#53787a', '#2b4f52'],
  dusk: ['#25407c', '#c9676a', '#ffa860', '#83607d', '#483f63', '#231f3d'],
  after: ['#0d1f42', '#3a4777', '#c4726c', '#3b4469', '#212c4b', '#101a31'],
};

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const blend = (a, b, k) => `#${hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;

export function skyAt(t) {
  const { rise, set } = sunTimes(dayOf(t));
  const m = clock(t);
  const stops = [
    [-200, 'night', 1], [rise - 75, 'night', 1], [rise - 28, 'first', 0.5], [rise + 12, 'dawn', 0], [rise + 95, 'morning', 0],
    [(rise + set) / 2, 'noon', 0], [set - 70, 'late', 0], [set + 2, 'dusk', 0], [set + 45, 'after', 0.5], [set + 90, 'night', 1], [1700, 'night', 1],
  ];
  const i = stops.findIndex(([at]) => at > m);
  const [a, b] = [stops[i - 1], stops[i]];
  const k = (m - a[0]) / (b[0] - a[0]);
  return {
    colors: LOOKS[a[1]].map((c, n) => blend(c, LOOKS[b[1]][n], k)),
    dark: a[2] + (b[2] - a[2]) * k,
    rise,
    set,
  };
}

/** Share of the moon that is lit, and whether it is growing. */
function moonPhase(t) {
  const days = toDate(t).getTime() / 864e5 - 10962.76; // new moon, Jan 6 2000
  const p = (((days / 29.530588) % 1) + 1) % 1;
  return { lit: (1 - Math.cos(2 * Math.PI * p)) / 2, growing: p < 0.5 };
}
function moon(x, y, r, t) {
  const { lit, growing } = moonPhase(t);
  const bulge = r * Math.abs(1 - 2 * lit);
  const side = growing ? 1 : 0;
  const inner = lit > 0.5 ? side : 1 - side;
  return `<circle cx="${x}" cy="${y}" r="${r * 2.6}" fill="url(#glow)"/><circle cx="${x}" cy="${y}" r="${r}" fill="#29466a" opacity=".55"/>
    <path d="M${x} ${y - r}A${r} ${r} 0 0 ${side} ${x} ${y + r}A${bulge} ${r} 0 0 ${inner} ${x} ${y - r}Z" fill="#fff4d8"/>
    <g fill="#d9c9a0" opacity=".5"><circle cx="${x - 5}" cy="${y - 7}" r="4"/><circle cx="${x + 6}" cy="${y + 6}" r="5.5"/><circle cx="${x - 8}" cy="${y + 9}" r="2.6"/></g>`;
}

/** The same stars every time. */
const STARS = (() => {
  let s = 7;
  const roll = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  return Array.from({ length: 58 }, (_, i) => ({ x: roll() * 402, y: 8 + roll() * roll() * 270, r: 0.6 + roll() * 1.1, slow: i % 5 === 0, wait: roll() * 5 }));
})();

const pine = (x, y, h, c) => `<path d="M${x} ${y - h}l${h * 0.3} ${h * 0.5}h-${h * 0.13}l${h * 0.24} ${h * 0.5}h-${h * 0.82}l${h * 0.24} -${h * 0.5}h-${h * 0.13}z" fill="${c}"/>`;

/** A live landscape for the current minute. `busy` lights the dispatch windows. */
export function scene(t, busy) {
  const sky = skyAt(t);
  const [top, mid, low, far, middle, front] = sky.colors;
  const m = clock(t);
  const day = m > sky.rise - 6 && m < sky.set + 6;
  const night = DAY - (sky.set - sky.rise);
  const p = day ? (m - sky.rise) / (sky.set - sky.rise) : ((m - sky.set + DAY) % DAY) / night;
  const x = 46 + p * 310;
  // Low on the left so it never sits behind the words, higher once it is past them.
  const lift = Math.sin(Math.PI * Math.min(1, Math.max(0, p)));
  const y = 246 + 44 * (1 - lift) ** 2 - 96 * lift * Math.min(1, Math.max(0, (x - 180) / 110));
  const lights = busy ? 1 : sky.dark;
  const town = [[20, 338], [34, 343], [52, 339], [66, 345], [88, 341], [104, 347], [126, 344], [143, 349], [168, 346], [188, 350], [205, 346], [226, 349]];
  const orb = day
    ? `<circle cx="${x}" cy="${y}" r="78" fill="url(#glow)"/><circle cx="${x}" cy="${y}" r="24" fill="#fff3cf"/>`
    : moon(x, y, 22, t);
  return `<div class="scene" aria-hidden="true" style="background:linear-gradient(${top},${mid} 52%,${low} 82%)">
    <svg class="far-out" viewBox="0 0 402 460" preserveAspectRatio="xMidYMax slice">
      <defs><radialGradient id="glow"><stop offset="0" stop-color="#ffe9b8" stop-opacity="${day ? 0.75 : 0.38}"/><stop offset="1" stop-color="#ffe9b8" stop-opacity="0"/></radialGradient></defs>
      <g opacity="${sky.dark.toFixed(2)}" fill="#fff">${STARS.map((s) => `<circle cx="${s.x.toFixed(1)}" cy="${s.y.toFixed(1)}" r="${s.r.toFixed(2)}" ${s.slow ? `class="twinkle" style="animation-delay:${s.wait.toFixed(1)}s"` : 'opacity=".8"'}/>`).join('')}</g>
      <g class="orb">${orb}</g>
    </svg>
    <svg class="ridge r1" viewBox="0 30 402 460" preserveAspectRatio="xMidYMax slice"><path fill="${far}" d="M-20 312C30 286 74 300 118 286S196 262 246 276 336 262 422 236V480H-20Z"/></svg>
    <svg class="ridge r2" viewBox="0 46 402 460" preserveAspectRatio="xMidYMax slice">
      <g stroke="${middle}" stroke-width="2.4" fill="none"><path d="M318 322L326 214L334 322M320.4 292h11.2M321.8 270h8.4M323.4 248h5.2M320 300l12-14M332 300l-12-14M322 276l8-12M330 276l-8-12"/></g>
      <path d="M326 215v-14" stroke="${middle}" stroke-width="1.6"/>
      <circle class="beacon" cx="326" cy="200" r="3.2" fill="#ff5a4d"/><circle class="beacon halo" cx="326" cy="200" r="11" fill="#ff5a4d"/>
      <path fill="${middle}" d="M-20 336C24 322 60 334 112 324S214 330 262 316 352 312 422 298V480H-20Z"/>
      ${[[14, 334], [26, 332], [40, 333], [232, 326], [246, 323], [258, 320], [382, 308], [394, 306]].map(([a, b], i) => pine(a, b + 3, 20 + (i % 3) * 5, middle)).join('')}
      <path fill="${front}" d="M340 316h40v-15h-40zM352 301v-6h12v6z"/>
      <g fill="#ffd27a" opacity="${lights.toFixed(2)}"><path d="M344 305h5v5h-5zM352 305h5v5h-5zM360 305h5v5h-5zM368 305h5v5h-5z"/>${town.map(([a, b], i) => `<circle cx="${a}" cy="${b + 6}" r="${1.1 + (i % 3) * 0.45}"/>`).join('')}</g>
    </svg>
    <svg class="ridge r3" viewBox="0 52 402 460" preserveAspectRatio="xMidYMax slice">
      ${[[8, 378], [24, 374], [44, 377], [64, 371], [300, 384], [318, 379], [338, 381], [360, 374], [384, 371]].map(([a, b], i) => pine(a, b + 4, 30 + (i % 4) * 7, front)).join('')}
      <path fill="${front}" d="M-20 376C40 360 92 378 150 384S262 394 310 382 380 368 422 364V480H-20Z"/>
    </svg>
  </div>`;
}

// ------------------------------------------------------------------ food

const svg = (inner, cls = '') => `<svg class="art ${cls}" viewBox="0 0 120 120" aria-hidden="true">${inner}</svg>`;
const shade = '<ellipse cx="60" cy="106" rx="44" ry="7" fill="#000" opacity=".22"/>';
const blob = (x, y, r, c, hi) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/><circle cx="${x - r * 0.3}" cy="${y - r * 0.35}" r="${r * 0.36}" fill="${hi}" opacity=".75"/>`;
const glass = (fill, topping = '') => svg(`${shade}<path d="M36 26h48l-6 72a7 7 0 01-7 6H49a7 7 0 01-7-6z" fill="#e8f1fa" opacity=".9"/><path d="M39 42h42l-5 54a5 5 0 01-5 4H49a5 5 0 01-5-4z" fill="${fill}"/><path d="M45 46l4 48" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".45"/>${topping}`);

const PICTURES = {
  workout: () => svg(`${shade}<g transform="rotate(-24 60 64)"><rect x="26" y="59" width="68" height="10" rx="5" fill="#dfe7f1"/><rect x="26" y="60" width="68" height="4" rx="2" fill="#fff"/>${[[12, 40, 12, 48, '#26324a'], [24, 32, 13, 64, '#3a4a6b'], [83, 32, 13, 64, '#3a4a6b'], [96, 40, 12, 48, '#26324a']].map(([x, y, w, h, c]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="${c}"/><rect x="${x + 2.5}" y="${y + 4}" width="3.4" height="${h - 8}" rx="1.7" fill="#8fa3c9" opacity=".7"/>`).join('')}</g>`),
  walk: () => svg(`${shade}<path d="M46 104c4-18 24-22 14-36s6-16 6-22l10 0c0 10-8 12 0 24s2 22 0 34z" fill="#f0d59c"/>${pine(30, 100, 66, '#2f8f57')}${pine(94, 98, 78, '#247a49')}${pine(16, 104, 40, '#46a66b')}<circle cx="60" cy="26" r="13" fill="#ffd25e"/>`),
  sleep: () => svg(`${shade}<path d="M74 16a34 34 0 1022 52A29 29 0 0174 16z" fill="#ffe9ad"/><path d="M50 32c-10 8-13 20-9 32" stroke="#fff8df" stroke-width="5" stroke-linecap="round" fill="none"/><g fill="#fff"><path d="M94 22l2.4 6 6 2.4-6 2.4-2.4 6-2.4-6-6-2.4 6-2.4z"/><path d="M80 44l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5z"/></g><path d="M14 88c0-10 9-13 20-11 14 2 38 2 52 0 11-2 20 1 20 11s-9 15-20 13c-14-2-38-2-52 0-11 2-20-3-20-13z" fill="#dfe8ff"/><path d="M24 86c14-4 58-4 72 0" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none"/>`),
  commute: () => svg(`${shade}<path d="M12 76c0-10 6-14 16-15l11-19c3-5 7-7 13-7h20c7 0 11 3 15 8l12 18c7 1 11 5 11 13v14a6 6 0 01-6 6H18a6 6 0 01-6-6z" fill="#e2503f"/><path d="M42 60l8-14c1-2 3-3 5-3h5v17zM66 60V43h7c3 0 5 1 7 4l9 13z" fill="#d6ecff"/><path d="M16 74h88" stroke="#ff9886" stroke-width="4" stroke-linecap="round"/><path d="M99 72h8c3 5 1 9-3 9h-5z" fill="#ffe08e"/>${[34, 86].map((x) => `<circle cx="${x}" cy="94" r="12" fill="#1c2538"/><circle cx="${x}" cy="94" r="5" fill="#aebbd0"/>`).join('')}`),
  shift: () => svg(`${shade}<path d="M22 66V58a38 38 0 0176 0v8" stroke="#dfe8f4" stroke-width="9" fill="none" stroke-linecap="round"/><rect x="12" y="60" width="23" height="33" rx="10" fill="#26324a"/><rect x="85" y="60" width="23" height="33" rx="10" fill="#26324a"/><rect x="17" y="66" width="5" height="21" rx="2.5" fill="#ff8a5b"/><rect x="98" y="66" width="5" height="21" rx="2.5" fill="#ff8a5b"/><path d="M96 92c0 11-12 13-26 13" stroke="#dfe8f4" stroke-width="5" fill="none" stroke-linecap="round"/><rect x="52" y="98" width="21" height="12" rx="6" fill="#ff8a5b"/>`),
  event: () => svg(`${shade}<rect x="18" y="26" width="84" height="76" rx="14" fill="#f5f8fc"/><path d="M18 40a14 14 0 0114-14h56a14 14 0 0114 14v10H18z" fill="#e2503f"/><g fill="#26324a"><rect x="36" y="16" width="8" height="20" rx="4"/><rect x="76" y="16" width="8" height="20" rx="4"/></g><g fill="#c9d4e2"><rect x="30" y="60" width="13" height="12" rx="4"/><rect x="54" y="60" width="13" height="12" rx="4"/><rect x="30" y="80" width="13" height="12" rx="4"/><rect x="78" y="60" width="13" height="12" rx="4"/></g><rect x="54" y="80" width="13" height="12" rx="4" fill="#ffb547"/>`),
  stretch: () => svg(`${shade}<g stroke="#dfe8f4" stroke-linecap="round" fill="none"><path d="M60 46v28M60 74l-15 27M60 74l15 27" stroke-width="10"/><path d="M60 50L32 26M60 50l28-24" stroke-width="8"/></g><circle cx="60" cy="28" r="11" fill="#ffd25e"/>`),
  water: () => glass('#4aa8e8', ''),
  shirt: () => svg(`${shade}<path d="M42 22l-28 14-6 26 18 5v35a4 4 0 004 4h60a4 4 0 004-4V67l18-5-6-26-28-14c-4 9-32 9-36 0z" fill="#4aa0e0"/><path d="M42 22c4 9 32 9 36 0l7 3.500c-6 14-44 14-50 0z" fill="#2c74b0"/><path d="M26 67v35M94 67v35" stroke="#2c74b0" stroke-width="3"/><path d="M20 40l-6 18" stroke="#a5d6fa" stroke-width="5" stroke-linecap="round"/>`),
  scale: () => svg(`${shade}<rect x="16" y="28" width="88" height="76" rx="18" fill="#c3d0e0"/><rect x="16" y="24" width="88" height="74" rx="18" fill="#eef3f9"/><path d="M34 56a26 26 0 0152 0z" fill="#26324a"/><path d="M60 56l11-17" stroke="#ffb547" stroke-width="5" stroke-linecap="round"/><path d="M42 50l3 2M60 36v4M78 50l-3 2" stroke="#8fa3c0" stroke-width="3" stroke-linecap="round"/>`),
  sprout: () => svg(`${shade}<path d="M60 100V58" stroke="#3f9b4f" stroke-width="7" stroke-linecap="round"/><path d="M60 70C36 70 26 54 28 38c20 0 32 12 32 32z" fill="#56ad58"/><path d="M60 58c0-20 12-32 32-34 2 20-10 34-32 34z" fill="#6cc66d"/><path d="M34 100c4-12 48-12 52 0z" fill="#8a5b38"/>`),
};
PICTURES.nap = PICTURES.sleep;

export const picture = (kind) => (PICTURES[kind] ?? PICTURES.event)();

/** A soda can that empties as you go. */
export const can = (label) => svg(`${shade}<path d="M36 22h48l5 11v57l-5 12H36l-5-12V33z" fill="#8f1d2c"/><path d="M36 22h14v80H36l-5-12V33z" fill="#6b1220"/><path d="M70 22h7v80h-7z" fill="#c9485a" opacity=".7"/><path d="M36 22h48l-4-6H40z" fill="#d6dfe9"/><ellipse cx="60" cy="17.5" rx="20" ry="3.6" fill="#aab8c8"/><path d="M36 102h48l-4 5H40z" fill="#aab8c8"/><text x="60" y="66" text-anchor="middle" fill="#fff" font-size="15" font-weight="800" font-family="ui-rounded,system-ui">${label}</text>`);

/** A glass filled to `share`. */
export const tumbler = (share) => {
  const y = 98 - 66 * Math.min(1, share);
  return svg(`${shade}<path d="M32 22h56l-7 76a7 7 0 01-7 6H46a7 7 0 01-7-6z" fill="#d7e8f6" opacity=".55"/><clipPath id="tb"><path d="M35 26h50l-6 70a5 5 0 01-5 4H46a5 5 0 01-5-4z"/></clipPath><g clip-path="url(#tb)"><g class="fill"><path d="M-40 ${y}q15-5 30 0t30 0 30 0 30 0 30 0 30 0V110H-40z" fill="#3b9be0"/><path d="M-20 ${y + 4}q15-5 30 0t30 0 30 0 30 0 30 0V110H-20z" fill="#69bdf5" opacity=".7"/></g></g><path d="M42 30l5 62" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".6"/>`);
};

// ----------------------------------------------------------------- trail

/** Every 5 pounds between the start and the goal. */
export function flagsBetween(start, goal) {
  const out = [];
  if (!(start > goal)) return out;
  for (let v = Math.ceil(start / 5) * 5 - 5; v > goal; v -= 5) if (v < start) out.push(v);
  return [...out, goal];
}

/** The way down from the start weight to the goal, out of the night and into the morning. */
export function trail(start, goal, at) {
  const flags = flagsBetween(start, goal);
  const W = 370;
  const point = (k) => [26 + k * 314, 62 + k * 92 + Math.sin(k * Math.PI * 3.2) * 13];
  const share = (lb) => Math.min(1, Math.max(0, (start - lb) / (start - goal)));
  const line = (from, to) => Array.from({ length: 41 }, (_, i) => point(from + ((to - from) * i) / 40)).map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
  const here = share(at);
  const [hx, hy] = point(here);
  const hill = `${line(0, 1)}L390 160V240H-20V58Z`;
  return `<svg class="trail" viewBox="0 0 ${W} 214" role="img" aria-label="${at} pounds now. Flags at ${flags.join(', ')} pounds.">
    <defs><linearGradient id="dawn"><stop offset="0" stop-color="#0b1c38"/><stop offset=".45" stop-color="#36558a"/><stop offset=".8" stop-color="#d97f74"/><stop offset="1" stop-color="#ffc47c"/></linearGradient>
      <linearGradient id="hill"><stop offset="0" stop-color="#122a48"/><stop offset="1" stop-color="#4b3f62"/></linearGradient>
      <radialGradient id="sun"><stop offset="0" stop-color="#fff3cf"/><stop offset=".32" stop-color="#ffe2a0"/><stop offset="1" stop-color="#ffd58a" stop-opacity="0"/></radialGradient></defs>
    <rect width="${W}" height="214" fill="url(#dawn)"/><circle cx="338" cy="112" r="64" fill="url(#sun)"/>
    <g fill="#fff" opacity=".8">${STARS.slice(0, 22).map((s) => `<circle cx="${(s.x * 0.42).toFixed(1)}" cy="${(s.y * 0.24 + 4).toFixed(1)}" r="${(s.r * 0.8).toFixed(2)}"/>`).join('')}</g>
    <path d="${hill}" fill="url(#hill)"/>
    <path d="${line(0, 1)}" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="3.5" stroke-dasharray="1 9" stroke-linecap="round"/>
    ${here > 0.004 ? `<path d="${line(0, here)}" fill="none" stroke="#ffb547" stroke-width="5" stroke-linecap="round"/>` : ''}
    ${flags.map((v) => {
      const [x, y] = point(share(v));
      const won = at <= v;
      return `<path d="M${x} ${y}v-30" stroke="${won ? '#ffb547' : '#fff'}" stroke-width="2.6" stroke-linecap="round"/><path d="M${x + 1} ${y - 30}l15 5.5-15 6z" fill="${won ? '#ffb547' : '#fff'}" ${won ? '' : 'opacity=".75"'}/><text x="${x}" y="${y + 24}" text-anchor="middle" fill="#fff" font-size="14" font-weight="700" font-family="ui-rounded,system-ui">${v}</text>`;
    }).join('')}
    <circle class="here-halo" cx="${hx}" cy="${hy}" r="15" fill="#ffb547" opacity=".35"/><circle cx="${hx}" cy="${hy}" r="8" fill="#ffb547" stroke="#fff" stroke-width="3"/>
  </svg>`;
}
