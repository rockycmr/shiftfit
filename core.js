// Saved data, dates, schedule expansion and the bridge to the Rust engine.
// Everything stays in this browser. Nothing is ever sent anywhere.

const KEY = 'shiftfit';
const EPOCH = 11323; // days from 1970-01-01 to 2001-01-01, the engine's day 0
export const DAY = 1440;

// ------------------------------------------------------------------ dates

export function toMin(d) {
  return (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5 - EPOCH) * DAY + d.getHours() * 60 + d.getMinutes();
}
export const now = () => toMin(new Date());
export const dayOf = (t) => Math.floor(t / DAY);
export const clock = (t) => ((t % DAY) + DAY) % DAY;
export function toDate(t) {
  const u = new Date((dayOf(t) + EPOCH) * 864e5);
  return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate(), 0, clock(t));
}
export function time(t) {
  const m = clock(t);
  const h = Math.floor(m / 60);
  return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}
const fmt = (o) => new Intl.DateTimeFormat('en-US', o);
const LONG = fmt({ weekday: 'long', month: 'long', day: 'numeric' });
const SHORT = fmt({ weekday: 'short', month: 'short', day: 'numeric' });
const WEEKDAY = fmt({ weekday: 'long' });
export const longDay = (day) => LONG.format(toDate(day * DAY));
export const shortDay = (day) => SHORT.format(toDate(day * DAY));
export function nearDay(day) {
  const gap = day - dayOf(now());
  if (gap === 0) return 'Today';
  if (gap === 1) return 'Tomorrow';
  if (gap === -1) return 'Yesterday';
  return gap > 1 && gap < 7 ? WEEKDAY.format(toDate(day * DAY)) : shortDay(day);
}
export function span(min) {
  const m = Math.max(0, Math.round(min));
  const h = Math.floor(m / 60);
  if (!h) return `${m}\u00a0min`;
  return m % 60 ? `${h}\u00a0h\u00a0${m % 60}\u00a0min` : `${h}\u00a0h`;
}
export const dayToInput = (day) => {
  const d = toDate(day * DAY);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export function inputToDay(s) {
  const [y, m, d] = String(s).split('-').map(Number);
  return y && m && d ? Date.UTC(y, m - 1, d) / 864e5 - EPOCH : null;
}
export const minToInput = (m) => `${String(Math.floor(clock(m) / 60)).padStart(2, '0')}:${String(clock(m) % 60).padStart(2, '0')}`;
export function inputToMin(s) {
  const [h, m] = String(s).split(':').map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null;
}
export const monday = (day) => day - ((day % 7) + 7) % 7;

// ------------------------------------------------------------------- data

/** Days on (1) and off (0), starting from the rotation's first day. */
export const ROTATIONS = {
  panama: { name: 'Panama 2-2-3', days: [1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0] },
  four_four: { name: '4 on, 4 off', days: [1, 1, 1, 1, 0, 0, 0, 0] },
  four_three: { name: '4 on, 3 off', days: [1, 1, 1, 1, 0, 0, 0] },
  weekdays: { name: 'Monday to Friday', days: [1, 1, 1, 1, 1, 0, 0] },
  none: { name: "I'll add each shift", days: [0] },
};

export function blank() {
  return {
    v: 1,
    ready: false,
    firstDay: dayOf(now()),
    me: {
      sex: 'unspecified', age: '', ft: '', inch: '', lb: '', goalLb: '', goal: 'lose', experience: 'beginner',
      gear: ['dumbbells', 'bench', 'arm_machine', 'treadmill'], workouts: 3, gymHome: true, gymTravel: 5, afterShift: true,
      sleepHours: 8, bedtime: 1380, commute: 25, early: 0, ready: 45, change: 10, limits: [], skip: [],
      walks: false, walkMinutes: 35, walkTravel: 0, walkPlace: '',
      soda: 'Coke', sodaKcal: 150, quick: ['Egg McMuffin', 'Burger and fries', 'Chicken sandwich', 'Turkey sandwich', 'Pizza'], places: [],
      cannabis: false, effort: false, small: false, smallFrom: null, smallUntil: null,
      why: ['', '', ''],
    },
    rotation: { type: 'panama', first: monday(dayOf(now())), start: 1140, end: 420, title: 'Work' },
    edits: {},
    events: [],
    past: {},
    recent: [],
    done: {},
    log: [], // everything eaten: { id, at, text, name, amount, kcal, protein }
    custom: [], // calories you set yourself: { name, kcal, protein }
    todos: [], // your own list: { id, text, doneAt }
    ticks: {},
    water: {},
    good: {},
    lateSaid: null, // the day the late caffeine note was shown
    weighIns: [],
    sets: {},
    weights: {},
    rough: {},
    shirt: [],
    flags: {},
  };
}

/** Blocks the planner makes. Older versions also planned meals and errands. */
const PLANNED = new Set(['sleep', 'nap', 'workout', 'walk']);

/** Saved data in today's shape, without the parts older versions left behind. */
export function adopt(saved) {
  const base = blank();
  const keep = (from, into) => Object.fromEntries(Object.keys(into).map((k) => [k, from?.[k] ?? into[k]]));
  const next = { ...keep(saved, base), startedAt: saved.startedAt ?? null };
  next.me = keep(saved.me, base.me);
  next.rotation = keep(saved.rotation, base.rotation);
  next.past = Object.fromEntries(Object.entries(next.past).filter(([, b]) => PLANNED.has(b.kind)));
  next.recent = next.recent.filter((b) => PLANNED.has(b.kind));
  next.done = Object.fromEntries(Object.entries(next.done).filter(([, d]) => PLANNED.has(d.kind)));
  return next;
}

export let S = blank();

export function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved?.v === 1) S = adopt(saved);
  } catch { /* start fresh if the saved data can't be read */ }
}
export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(S));
    return true;
  } catch {
    return false;
  }
}
export function replaceAll(next) {
  S = next;
  save();
}
export function erase() {
  localStorage.removeItem(KEY);
  S = blank();
}

// --------------------------------------------------------------- schedule

export function shiftOn(day) {
  const e = S.edits[day];
  if (e) return e.off ? null : { start: day * DAY + e.start, end: day * DAY + e.end };
  const r = S.rotation;
  const pattern = ROTATIONS[r.type]?.days ?? [0];
  const i = (((day - r.first) % pattern.length) + pattern.length) % pattern.length;
  if (!pattern[i]) return null;
  return { start: day * DAY + r.start, end: day * DAY + r.end + (r.end <= r.start ? DAY : 0) };
}

/** Major US holidays and New Year's Eve, plus the weekday they are observed on. */
function holidaysIn(year) {
  const at = (m, d) => dayOfDate(year, m, d);
  const nth = (m, weekday, n) => { const f = at(m, 1); return f + ((weekday - (f % 7) + 7) % 7) + (n - 1) * 7; };
  const observed = (d) => (d % 7 === 5 ? [d, d - 1] : d % 7 === 6 ? [d, d + 1] : [d]);
  return [
    ...observed(at(1, 1)), nth(6, 0, 1) - 7, ...observed(at(7, 4)),
    nth(9, 0, 1), nth(11, 3, 4), ...observed(at(12, 25)), at(12, 31),
  ];
}
const dayOfDate = (y, m, d) => Math.round(Date.UTC(y, m - 1, d) / 86400000) - EPOCH;
export function isHoliday(day) {
  const year = new Date((day + EPOCH) * 86400000).getUTCFullYear();
  return [year, year + 1].some((y) => holidaysIn(y).includes(day));
}

export function busyBetween(first, last) {
  const out = [];
  for (let day = first; day <= last; day++) {
    const s = shiftOn(day);
    if (s) out.push({ id: `shift-${day}`, kind: 'shift', ...s, title: S.rotation.title || 'Work' });
    for (const e of S.events) {
      const due = e.repeat === 'daily' ? day >= e.day
        : e.repeat === 'weekly' ? day >= e.day && (day - e.day) % 7 === 0
          : e.repeat === 'work' ? day >= e.day && !!s
            : e.repeat === 'off' ? day >= e.day && !s
              : day === e.day;
      const picked = ['daily', 'work', 'off'].includes(e.repeat) && e.weekdays?.length ? e.weekdays.includes(day % 7) : true;
      const closed = e.repeat !== 'once' && e.noHolidays && isHoliday(day);
      if (due && picked && !closed && !e.skip?.includes(day)) {
        out.push({ id: `${e.id}-${day}`, kind: 'event', start: day * DAY + e.start, end: day * DAY + e.end, title: e.title });
      }
    }
  }
  return out;
}

// ----------------------------------------------------------------- engine

let wasm;
export async function startEngine() {
  const res = await fetch('engine.wasm');
  if (!res.ok) throw new Error('The planner could not be loaded.');
  const { instance } = await WebAssembly.instantiate(await res.arrayBuffer(), {});
  wasm = instance.exports;
}

/** Send JSON to the Rust engine and read its JSON answer. */
function ask(work, question) {
  const bytes = new TextEncoder().encode(JSON.stringify(question));
  const at = wasm.sf_alloc(bytes.length);
  new Uint8Array(wasm.memory.buffer, at, bytes.length).set(bytes);
  const out = wasm[work](at, bytes.length);
  wasm.sf_free(at, bytes.length);
  const size = new DataView(wasm.memory.buffer).getUint32(out, true);
  const text = new TextDecoder().decode(new Uint8Array(wasm.memory.buffer, out + 4, size));
  wasm.sf_free(out, size + 4);
  const reply = JSON.parse(text);
  if (reply.error) throw new Error(reply.error);
  return reply;
}

/** What is in "mcmuffin and a dr pepper". */
export const readFood = (text) => ask('sf_log', { text, custom: S.custom, places: S.me.places });

const LB = 0.45359237;
export const kgOf = (lb) => lb * LB;
export const lbOf = (kg) => kg / LB;

function latestLb() {
  const w = [...S.weighIns].sort((a, b) => a.day - b.day).at(-1);
  return w ? w.lb : Number(S.me.lb);
}

export function request(t = now()) {
  const m = S.me;
  const start = monday(dayOf(t));
  return {
    start_day: start,
    days: 14,
    now: t,
    week_index: Math.max(0, (start - monday(S.firstDay)) / 7),
    busy: busyBetween(start - 5, start + 26),
    locked: Object.values(S.past).filter((b) => b.start > t - 21 * DAY),
    weigh_ins: S.weighIns.map((w) => ({ day: w.day, kg: kgOf(w.lb) })),
    profile: {
      sex: m.sex,
      age: Number(m.age),
      height_cm: (Number(m.ft) * 12 + Number(m.inch || 0)) * 2.54,
      weight_kg: kgOf(latestLb()),
      goal: m.goal,
      experience: m.experience,
      gear: m.gear,
      workouts_per_week: Number(m.workouts),
      gym_after_shift: m.afterShift,
      gym_at_home: m.gymHome,
      gym_travel_minutes: Number(m.gymTravel),
      sleep_minutes: Math.round(Number(m.sleepHours) * 60),
      bedtime: m.bedtime,
      commute_minutes: Number(m.commute),
      arrive_early_minutes: Number(m.early),
      ready_minutes: Number(m.ready),
      change_minutes: m.gymHome ? Number(m.change) : 0,
      limits: m.limits,
      skip_exercises: m.skip,
      pace_by_effort: m.effort,
      gentle_from: m.small ? m.smallFrom : null,
      gentle_until: m.small ? m.smallUntil : null,
      walk_minutes: m.walks ? Number(m.walkMinutes) : 0,
      walk_travel_minutes: Number(m.walkTravel),
    },
  };
}

/** Rebuild the plan. Anything already started is kept exactly as it was. */
export function replan() {
  const t = now();
  for (const b of S.recent) if (b.start < t) S.past[b.id] = b;
  // Checked off early and then undone: let it move with the plan again.
  for (const [id, b] of Object.entries(S.past)) if (b.start > t && !S.done[id]) delete S.past[id];
  for (const [id, b] of Object.entries(S.past)) if (b.start < t - 60 * DAY) delete S.past[id];
  S.log = S.log.filter((x) => x.at > t - 400 * DAY);
  const { plan } = ask('sf_plan', request(t));
  S.recent = plan.blocks.filter((b) => PLANNED.has(b.kind));
  save();
  return plan;
}
