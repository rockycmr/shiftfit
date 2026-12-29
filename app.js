import * as C from './core.js';
import { DAY, dayOf, clock, time, span, nearDay, now } from './core.js';
import { STEPS, ORDER, bind, esc } from './forms.js';
import { poses, animate } from './figures.js';
import { picksFor } from './orders.js';
import { shareCalendar, shareBackup, readBackup, shareText } from './share.js';
import { weightChart } from './chart.js';

const $ = (s, el = document) => el.querySelector(s);
const view = $('#view');
const tabs = $('#tabs');
const sheet = $('#sheet');

let plan = null;
let planError = '';
let tab = 'today';
let foodTab = 'shop';
let step = 0; // setup page
let draft = null; // settings being edited
let open = null; // redraws the open sheet
let runShown = null; // grocery run on screen
let timer = null;

const S = () => C.S;
const kcal = (n) => `${Math.round(n / 10) * 10}`;
const grams = (n) => `${Math.round(n)} g`;
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

const icon = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const CHECK = icon('<path d="M5 13l4 4L19 7"/>');
const CLOSE = icon('<path d="M6 6l12 12M18 6L6 18"/>');
const TABS = {
  today: ['Today', icon('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>')],
  schedule: ['Schedule', icon('<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>')],
  food: ['Food', icon('<path d="M7 3v7a2 2 0 002 2v9M5 3v5M11 3v7a2 2 0 01-2 2M17 21v-7h-2c0-6 1-10 2-11v18"/>')],
  gym: ['Gym', icon('<path d="M7 7v10M4 9v6M17 7v10M20 9v6M7 12h10"/>')],
  progress: ['Progress', icon('<path d="M4 19h16M5 15l4-5 4 3 6-8"/>')],
};

// ------------------------------------------------------------------ plan

function rebuild() {
  try {
    plan = C.replan();
    planError = '';
  } catch (e) {
    planError = e.message;
  }
}

/** Every known block, past and planned, by start time. */
function blocks() {
  const all = new Map(Object.entries(S().past));
  for (const b of plan?.blocks ?? []) all.set(b.id, b);
  return [...all.values()].sort((a, b) => a.start - b.start);
}
const find = (id) => plan?.blocks.find((b) => b.id === id) ?? S().past[id];
const recipe = (id) => plan.recipes.find((r) => r.id === id);
const isDone = (id) => !!S().done[id];
const checkable = (b) => ['meal', 'workout', 'walk', 'grocery', 'prep', 'stretch'].includes(b.kind);

/** The stretch from the last wake-up to the next one. */
function awake(t = now()) {
  const days = plan.days;
  let i = days.findLastIndex((d) => d.wake <= t);
  if (i < 0) i = 0;
  const d = days[i];
  return { ...d, until: days[i + 1]?.wake ?? d.bed + 480 };
}

function mark(id, extra = {}) {
  const b = find(id);
  if (!b) return;
  S().done[id] = {
    at: now(), kind: b.kind,
    ...(b.meal ? { kcal: b.meal.kcal, protein: b.meal.protein_g, name: b.title } : {}),
    ...extra,
  };
  if (b.start > now()) S().past[id] = b; // keep something done early
  C.save();
}

/** Days in a row with most of the plan checked off. */
function streak() {
  const score = new Map();
  const t = now();
  for (const b of blocks()) {
    if (!['meal', 'workout'].includes(b.kind) || b.start > t || b.start < (S().firstDay ?? 0) * DAY) continue;
    if (b.end > t - 60 && !isDone(b.id)) continue; // still time to do it
    const s = score.get(dayOf(b.start)) ?? [0, 0];
    s[1] += 1;
    if (isDone(b.id)) s[0] += 1;
    score.set(dayOf(b.start), s);
  }
  let run = 0;
  for (let day = dayOf(t); day >= S().firstDay; day--) {
    const s = score.get(day);
    if (!s) { if (day === dayOf(t)) continue; break; }
    if (s[0] / s[1] >= 0.6) run += 1;
    else if (day !== dayOf(t)) break;
  }
  return run;
}

// ----------------------------------------------------------------- pieces

const NAMES = {
  walk: () => (S().me.walkPlace ? `Walk at ${S().me.walkPlace}` : 'Go for a walk'),
  grocery: () => (S().me.store ? `Grocery run to ${S().me.store}` : 'Grocery run'),
};
function title(b) {
  if (b.kind === 'commute') return b.id.startsWith('commute-in') ? 'Leave for work' : 'Drive home';
  return NAMES[b.kind]?.() ?? b.title;
}
function detail(b) {
  if (b.kind === 'shift' || b.kind === 'event' || b.kind === 'sleep') return `Until ${time(b.end)}${b.detail ? `. ${b.detail}` : ''}`;
  if (b.meal) {
    const where = b.meal.packed && b.meal.stocked ? 'Pack it. ' : '';
    return `${where}${kcal(b.meal.kcal)} calories, ${grams(b.meal.protein_g)} protein`;
  }
  return b.detail;
}
const tick = (b) => (checkable(b)
  ? `<button class="tick" data-act="toggle" data-id="${esc(b.id)}" aria-pressed="${isDone(b.id)}" aria-label="${esc(title(b))} done"><span>${CHECK}</span></button>`
  : '<span></span>');
function row(b, t = now()) {
  const act = b.kind === 'commute' ? '' : `data-act="open" data-id="${esc(b.id)}"`;
  const tag = act ? 'button' : 'div';
  return `<li class="k-${b.kind}${isDone(b.id) ? ' done' : ''}${b.end < t ? ' past' : ''}">
    <time>${time(b.start)}</time>
    <${tag} class="what" ${act}><h3>${esc(title(b))}</h3>${detail(b) ? `<p>${esc(detail(b))}</p>` : ''}</${tag}>
    ${tick(b)}</li>`;
}

function strip(t) {
  const end = t + DAY;
  const wide = ['event', 'shift', 'commute', 'sleep', 'nap'];
  const thin = ['workout', 'walk', 'meal', 'grocery', 'prep'];
  const bars = blocks()
    .filter((b) => b.end > t && b.start < end && (wide.includes(b.kind) || thin.includes(b.kind)))
    .sort((a, b) => thin.includes(a.kind) - thin.includes(b.kind))
    .map((b) => {
      const from = Math.max(b.start, t);
      const left = ((from - t) / DAY) * 100;
      const width = ((Math.min(b.end, end) - from) / DAY) * 100;
      return `<i class="k-${b.kind}${thin.includes(b.kind) ? ' thin' : ''}" style="left:${left}%;width:${width}%"></i>`;
    }).join('');
  const hours = [0, 6, 12, 18, 24].map((h) => `<span>${h ? time(Math.round((t + h * 60) / 60) * 60).replace(':00', '') : 'Now'}</span>`).join('');
  return `<h2>Next 24 hours</h2><div class="strip" role="img" aria-label="Your next 24 hours. The list below has the times.">${bars}</div>
    <div class="hours">${hours}</div>
    <div class="keys"><span class="k-shift">Work</span><span class="k-sleep">Sleep</span><span class="k-workout">Gym</span><span class="k-meal">Food</span><span class="k-grocery">Errands</span></div>`;
}

// ------------------------------------------------------------------ today

function upNext(t) {
  const kinds = ['meal', 'workout', 'walk', 'grocery', 'prep', 'sleep', 'nap', 'commute', 'event'];
  return blocks().find((b) => {
    if (!kinds.includes(b.kind) || isDone(b.id) || b.id.startsWith('commute-out')) return false;
    if (b.kind === 'sleep' || b.kind === 'nap') return b.end > t;
    const grace = checkable(b) ? 75 : 0;
    return b.end + grace > t && b.start > t - 180;
  });
}

function pep(b) {
  const m = S().me;
  if (b.kind === 'workout') {
    const first = b.detail.startsWith('Right when')
      ? 'Go straight from the car to the gym, before you sit down.'
      : b.detail.startsWith('Straight from') ? 'Drive straight there, not home.' : `${b.workout.minutes} minutes, warm-up included.`;
    return `${first} If you're wiped, do 10 minutes and count it as a win.`;
  }
  if (b.kind === 'meal') {
    if (!b.meal.stocked) return `No groceries yet, so here are lighter orders around ${kcal(b.meal.kcal)} calories.`;
    if (b.meal.frozen) return 'This one is in the freezer. Move it to the fridge a day ahead.';
    return b.meal.packed ? 'Packed and ready, so there is nothing to order.' : `${b.detail}. ${kcal(b.meal.kcal)} calories, ${grams(b.meal.protein_g)} protein.`;
  }
  if (b.kind === 'walk') return `${b.detail}. Easy pace, phone in your pocket. It burns extra without touching your food.`;
  if (b.kind === 'sleep') return `Aim to be asleep until ${time(b.end)}. ${b.detail}`;
  if (b.kind === 'commute') return `Shift starts at ${time(b.end)}. Grab your packed food.`;
  if (b.kind === 'grocery') return `${many(b.shop.length, 'item')} on your list.${m.storeMinutes ? ' The drive is included.' : ''}`;
  if (b.kind === 'prep') return `Make ${many(b.cook.length, 'dish', 'dishes')} and you're set until ${nearDay(dayOf(b.covers_until))}.`;
  return b.detail;
}

function nextCard(t) {
  const b = upNext(t);
  if (!b) return '';
  const on = blocks().find((x) => x.kind === 'shift' && x.start <= t && x.end > t);
  const wait = b.start - t;
  const when = wait > 0 ? time(b.start) : 'Now';
  const lead = b.kind === 'sleep' && wait <= 0 ? 'Time to be asleep' : wait > 0 ? `Up next, in ${span(wait)}` : 'Up now';
  const go = { workout: 'See the workout', meal: b.meal?.stocked ? 'See the meal' : 'See lighter orders', grocery: 'Open the list', prep: 'See what to cook' }[b.kind];
  return `<section class="next k-${b.kind}">
    <p class="tag">${lead}</p>
    <div class="when">${when}</div>
    <h2>${esc(title(b))}</h2>
    <p class="soft">${esc(pep(b))}</p>
    ${go ? `<div class="btns"><button class="btn go" data-act="open" data-id="${esc(b.id)}">${go}</button>${checkable(b) && wait < 60 ? `<button class="btn" data-act="toggle" data-id="${esc(b.id)}">Done</button>` : ''}</div>` : ''}
    ${on ? `<p class="soft small" style="margin:12px 0 0">You're on shift until ${time(on.end)}.</p>` : ''}
  </section>`;
}

function tally(t) {
  const d = awake(t);
  const m = S().me;
  const mine = blocks().filter((b) => b.kind === 'meal' && b.start >= d.wake && b.start < d.until);
  const planned = mine.reduce((a, b) => [a[0] + b.meal.kcal, a[1] + b.meal.protein_g], [0, 0]);
  const eaten = mine.map((b) => S().done[b.id]).filter(Boolean).reduce((a, x) => [a[0] + x.kcal, a[1] + x.protein], [0, 0]);
  const cans = S().sodas[d.day] ?? 0;
  const cups = S().water[d.day] ?? 0;
  const goal = planned[0] + d.sodas * m.sodaKcal;
  const had = eaten[0] + cans * m.sodaKcal;
  const left = d.sodas - cans;
  const late = t > d.soda_cutoff;
  const soda = left < 0 ? `${many(-left, 'can')} over the plan` : late ? 'Past your caffeine cutoff' : `${left} left, last one by ${time(d.soda_cutoff)}`;
  const bar = (v, max) => `<div class="bar"><i style="width:${Math.min(100, (v / Math.max(1, max)) * 100)}%"></i></div>`;
  const counter = (what, value, label) => `<div class="step"><button data-act="less" data-what="${what}" aria-label="One less ${label}">−</button><output>${value}</output><button data-act="more" data-what="${what}" aria-label="One more ${label}">+</button></div>`;
  const partial = d.until > S().startedAt && d.wake < S().startedAt;
  return `<h2>${partial ? 'Rest of today' : 'Since you woke up'}</h2>${partial ? '<p class="soft small">You started partway through your day, so this only counts what is still ahead. Full days start after you sleep.</p>' : ''}
    <div class="tally">
      <div><b>${kcal(had)}</b><span class="soft small">of ${kcal(goal)} calories</span>${bar(had, goal)}</div>
      <div><b>${grams(eaten[1])}</b><span class="soft small">of ${grams(planned[1])} protein</span>${bar(eaten[1], planned[1])}</div>
    </div>
    <div style="margin-top:14px">
      ${d.sodas || cans ? `<div class="count"><div><h3>${esc(m.soda || 'Soda')}</h3><span class="soft small">${soda}</span></div>${counter('sodas', cans, m.soda || 'soda')}</div>` : ''}
      <div class="count"><div><h3>Water</h3><span class="soft small">${cups >= 8 ? 'Goal met' : 'Cups, aim for 8'}</span></div>${counter('water', cups, 'cup of water')}</div>
    </div>`;
}

function warnings() {
  return (plan?.warnings ?? []).map((w) => `<p class="note alert">${esc(w)}</p>`).join('');
}

function todayPage() {
  const t = now();
  const run = streak();
  const list = blocks().filter((b) => b.end > t - 150 && b.start < t + DAY && !(b.kind === 'commute' && b.end < t));
  let day = dayOf(t);
  const lines = list.map((b) => {
    const d = dayOf(b.start);
    const head = d > day ? `</ul><h2>${nearDay(d)}</h2><ul class="line">` : '';
    day = Math.max(day, d);
    return head + row(b, t);
  }).join('');
  return `<div class="top"><div><h1>${C.longDay(dayOf(t))}</h1><p class="soft">${run ? `${many(run, 'day')} on plan. Keep it going.` : 'Check things off as you go to start a streak.'}</p></div></div>
    ${nextCard(t)}${warnings()}${strip(t)}${tally(t)}
    <h2>Your plan</h2><ul class="line">${lines}</ul>`;
}

// --------------------------------------------------------------- schedule

function schedulePage() {
  const t = now();
  const byDay = new Map();
  for (const b of blocks()) {
    if (b.end < t - 60 || b.kind === 'commute' || b.kind === 'stretch') continue;
    const day = Math.max(dayOf(b.start), dayOf(t));
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day).push(b);
  }
  const days = [...byDay].map(([day, list]) => {
    const s = C.shiftOn(day);
    const label = s ? `${time(s.start)} to ${time(s.end)}` : 'Day off';
    return `<section><div class="dayhead"><h2>${nearDay(day)}</h2><button class="link small" data-act="shift" data-day="${day}">${label}</button></div><ul class="line">${list.map((b) => row(b, t)).join('')}</ul></section>`;
  }).join('');
  return `<h1>Schedule</h1><p class="soft">Two weeks, planned around your shifts. Tap a day's hours to change them.</p>
    <div class="btns"><button class="btn go" data-act="event">Add plans</button><button class="btn" data-act="calendar">Calendar alerts</button></div>
    ${days}`;
}

function shiftSheet(day) {
  const s = C.shiftOn(day);
  const on = s && s.start <= now() && s.end > now();
  return paper(nearDay(day), `
    <p class="soft">${s ? `You work ${time(s.start)} to ${time(s.end)}.` : "You're off."}</p>
    ${s ? `<h2>Held over?</h2><p class="soft">Sleep, gym and meals move to fit.</p><div class="btns">${[1, 2, 4].map((h) => `<button class="btn" data-act="hold" data-day="${day}" data-hours="${h}">+${h} h</button>`).join('')}</div>` : ''}
    <h2>${s ? 'Change the hours' : 'Add a shift'}</h2>
    <form data-form="shift" data-day="${day}"><div class="two">
      <label class="field"><span>Starts</span><input type="time" name="start" required value="${C.minToInput(s ? s.start : S().rotation.start)}"></label>
      <label class="field"><span>Ends</span><input type="time" name="end" required value="${C.minToInput(s ? s.end : S().rotation.end)}"></label></div>
      <div class="btns"><button class="btn go">Save hours</button></div></form>
    <div class="btns">${s && !on ? `<button class="btn" data-act="dayoff" data-day="${day}">I'm off this day</button>` : ''}
    ${S().edits[day] ? `<button class="btn" data-act="usual" data-day="${day}">Back to my rotation</button>` : ''}</div>`);
}

function eventSheet(id, day) {
  const e = S().events.find((x) => x.id === id);
  const v = e ?? { title: '', day: day ?? dayOf(now()), start: 1020, end: 1065, repeat: 'once' };
  const opt = (k, name) => `<option value="${k}" ${v.repeat === k ? 'selected' : ''}>${name}</option>`;
  return paper(e ? 'Change plans' : 'Add plans', `
    <form data-form="event" data-id="${esc(e?.id ?? '')}">
      <label class="field"><span>What is it?</span><input name="title" required maxlength="60" value="${esc(v.title)}" placeholder="Dentist"></label>
      <label class="field"><span>Repeats</span><select name="repeat">${opt('once', 'Just once')}${opt('work', 'Every day I work')}${opt('off', "Every day I'm off")}${opt('weekly', 'Every week')}${opt('daily', 'Every day')}</select></label>
      <div data-days ${['work', 'off', 'daily'].includes(v.repeat) ? '' : 'hidden'}><fieldset><legend>Only on</legend><div class="picks">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((n, i) => `<label><input type="checkbox" name="weekdays" value="${i}" ${!v.weekdays?.length || v.weekdays.includes(i) ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div></fieldset></div>
      <label class="switch" data-hol ${v.repeat === 'once' ? 'hidden' : ''}><span>Skip major US holidays<br><span class="soft small">Includes New Year's Eve.</span></span><input type="checkbox" role="switch" name="noHolidays" ${v.noHolidays ? 'checked' : ''}></label>
      <label class="field"><span>First day</span><input type="date" name="day" required value="${C.dayToInput(v.day)}"></label>
      <div class="two"><label class="field"><span>Starts</span><input type="time" name="start" required value="${C.minToInput(v.start)}"></label>
      <label class="field"><span>Ends</span><input type="time" name="end" required value="${C.minToInput(v.end)}"></label></div>
      <p class="soft small" style="margin-top:12px">Include the drive. I leave 15 minutes free on each side.</p>
      <div class="btns"><button class="btn go">Save</button></div>
    </form>
    ${e ? `<div class="btns">${e.repeat !== 'once' ? `<button class="btn" data-act="skipevent" data-id="${esc(id)}" data-day="${day}">Skip ${esc(nearDay(day))} only</button>` : ''}<button class="btn warn" data-act="dropevent" data-id="${esc(id)}">Delete</button></div>` : ''}`);
}

// ------------------------------------------------------------------- food

const FRACTIONS = { 0.25: '¼', 0.5: '½', 0.75: '¾' };
function amount(q, unit) {
  if (unit === 'oz') return `${Math.max(0.5, Math.round(q * 2) / 2)} oz`;
  const r = Math.max(0.25, Math.round(q * 4) / 4);
  const whole = Math.floor(r);
  const text = `${whole || ''}${FRACTIONS[r - whole] ?? ''}`;
  if (unit === 'cup dry') return `${text} ${r > 1 ? 'cups' : 'cup'} dry`;
  const plain = ['tsp', 'tbsp', 'lb'].includes(unit) || r <= 1;
  const names = { potato: 'potatoes' };
  return `${text} ${plain ? unit : names[unit] ?? `${unit}s`}`;
}
const ingredients = (r, servings) => `<ul class="rows">${r.ingredients.map((i) => `<li><span class="grow">${esc(i.name)}</span><span class="side">${amount(i.quantity * servings, i.unit)}</span></li>`).join('')}</ul>`;
const steps = (list) => `<ol class="steps">${list.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>`;

function mealSheet(b) {
  const m = b.meal;
  if (!m.stocked) return ordersSheet(b);
  const r = recipe(m.recipe_id);
  const ate = S().done[b.id];
  const cooked = blocks().filter((x) => x.kind === 'prep' && x.end <= b.start && x.cook.some((c) => c.recipe_id === m.recipe_id)).at(-1);
  const how = m.frozen ? 'From the freezer. Thaw it in the fridge for a day, then heat to 165°F.'
    : cooked && r?.minutes > 8 ? `Already cooked ${nearDay(dayOf(cooked.start)).toLowerCase() === 'today' ? 'today' : `on ${C.shortDay(dayOf(cooked.start))}`}. Heat it to 165°F.`
      : r ? `Takes about ${r.minutes} minutes.` : '';
  return paper(b.title, `
    <p class="soft">${time(b.start)}. ${esc(b.detail)}.${m.packed ? ' Pack it before you leave.' : ''}</p>
    <div class="tally"><div><b>${kcal(m.kcal)}</b><span class="soft small">calories</span></div><div><b>${grams(m.protein_g)}</b><span class="soft small">protein</span></div></div>
    ${ate?.how === 'out' ? `<p class="note">You logged ${esc(ate.name)} instead.</p>` : ''}
    <div class="btns"><button class="btn go" data-act="toggle" data-id="${esc(b.id)}">${ate ? 'Undo' : 'I ate this'}</button><button class="btn" data-act="orders" data-id="${esc(b.id)}">Eating out instead</button></div>
    ${r ? `<h2>In your portion</h2>${ingredients(r, m.servings)}<h2>How to make it</h2><p class="soft">${how}</p>${steps(r.steps)}` : ''}
    <button class="link" data-act="dislike" data-id="${esc(m.recipe_id)}">Stop suggesting this dish</button>`);
}

function ordersSheet(b) {
  const list = picksFor(b.meal.kcal, { ...S().me, morning: clock(b.start) < 660 });
  const ate = S().done[b.id];
  return paper(b.meal.stocked ? 'Eating out instead' : b.title, `
    <p class="soft">Closest to the ${kcal(b.meal.kcal)} calories planned for ${time(b.start)}. Tap what you got and it's logged.</p>
    ${ate ? `<p class="note">Logged: ${esc(ate.name)}. <button class="link" data-act="toggle" data-id="${esc(b.id)}">Undo</button></p>` : ''}
    <ul class="rows">${list.slice(0, 10).map((o, i) => `<li><button class="grow" data-act="logorder" data-id="${esc(b.id)}" data-i="${i}"><h3>${esc(o.name)}</h3><span class="soft small">${esc(o.place)}</span></button><span class="side">${o.kcal} cal<br>${o.protein} g protein</span></li>`).join('')}</ul>
    <form data-form="order" data-id="${esc(b.id)}"><h2>Something else</h2><div class="two"><label class="field"><span>Calories</span><input name="kcal" inputmode="numeric" required></label><label class="field"><span>Protein, g</span><input name="protein" inputmode="numeric" placeholder="Optional"></label></div><div class="btns"><button class="btn">Log it</button></div></form>
    <p class="soft small" style="margin-top:16px">Numbers are rounded estimates without fries, sauce or a drink. Check the menu if you need exact ones.</p>`);
}

function runs() {
  const t = now();
  return blocks().filter((b) => b.kind === 'grocery' && (b.covers_until ?? b.end) > t);
}
const AISLES = ['Produce', 'Meat & seafood', 'Dairy & eggs', 'Bread & wraps', 'Pantry', 'Frozen'];
const buy = (g) => {
  const n = g.quantity % 1 ? g.quantity.toFixed(1) : g.quantity;
  return g.unit === g.name.toLowerCase().replace(/s$/, '') || ['egg', 'pepper', 'onion'].includes(g.unit) ? `${n}` : `${n} ${/^\d/.test(g.unit) ? `× ${g.unit}` : g.quantity > 1 && g.unit !== 'lb' ? `${g.unit}s` : g.unit}`;
};

function shopPart() {
  const all = runs();
  if (!all.length) return '<p class="note">No grocery run is planned yet. Add your shifts and the next one will show up here.</p>';
  const b = all.find((x) => x.id === runShown) ?? all[0];
  const t = now();
  const got = S().bought[b.id] ?? {};
  const first = !blocks().some((x) => x.kind === 'grocery' && x.start < b.start);
  const left = b.shop.filter((g) => !got[g.id]).length;
  const groups = AISLES.map((a) => {
    const items = b.shop.filter((g) => g.aisle === a);
    if (!items.length) return '';
    return `<h2>${a}</h2><ul class="rows">${items.map((g) => `<li class="${got[g.id] ? 'soft' : ''}"><button class="grow" data-act="got" data-run="${esc(b.id)}" data-item="${g.id}" aria-pressed="${!!got[g.id]}"><h3 style="${got[g.id] ? 'text-decoration:line-through' : ''}">${esc(g.name)}</h3>${g.staple && !first ? '<span class="soft small">Check the cupboard first</span>' : ''}</button><span class="side">${buy(g)}</span>
      <button class="tick" data-act="got" data-run="${esc(b.id)}" data-item="${g.id}" aria-pressed="${!!got[g.id]}" aria-label="${esc(g.name)} in the cart"><span>${CHECK}</span></button></li>`).join('')}</ul>`;
  }).join('');
  return `${all.length > 1 ? `<div class="seg">${all.slice(0, 3).map((x) => `<button data-act="run" data-id="${esc(x.id)}" aria-pressed="${x.id === b.id}">${C.shortDay(dayOf(x.start)).replace(/^(\w+), /, '$1 ')}</button>`).join('')}</div>` : ''}
    <div class="next k-grocery"><p class="tag">${b.start > t ? nearDay(dayOf(b.start)) : 'In the house now'}</p><h2>${esc(title(b))}</h2><p class="soft">${b.start > t ? `${time(b.start)} to ${time(b.end)}. ` : ''}Covers you until ${nearDay(dayOf(b.covers_until))}. ${left ? `${left} of ${b.shop.length} left to get.` : 'Everything is checked off.'}${S().me.topUp ? ` Use ${esc(S().me.topUp)} for anything you run out of.` : ''}</p>
    <div class="btns"><button class="btn" data-act="sharelist" data-id="${esc(b.id)}">Share the list</button>${b.start > t ? `<button class="btn" data-act="early" data-id="${esc(b.id)}">I shopped already</button>` : `<button class="btn" data-act="missed" data-id="${esc(b.id)}">I didn't go</button>`}</div></div>
    ${groups}`;
}

function cookPart() {
  const t = now();
  const list = blocks().filter((b) => b.kind === 'prep' && (b.covers_until ?? b.end) > t);
  if (!list.length) return '<p class="note">No cook day yet. It gets planned right after your grocery run.</p>';
  return list.map((b) => `<div class="next k-prep"><p class="tag">${b.start > t ? `${nearDay(dayOf(b.start))}, ${time(b.start)} to ${time(b.end)}` : `Cooked ${C.shortDay(dayOf(b.start))}`}</p>
    <h2>Cook ${many(b.cook.length, 'dish', 'dishes')}</h2><p class="soft">Feeds you until ${nearDay(dayOf(b.covers_until))}.</p>
    <ul class="rows">${b.cook.map((c) => `<li><button class="grow" data-act="cook" data-id="${esc(b.id)}" data-recipe="${c.recipe_id}"><h3>${esc(c.name)}</h3><span class="soft small">${many(c.portions, 'container')}${c.freeze ? `, freeze ${c.freeze}` : ''}</span></button><span class="side">Recipe</span></li>`).join('')}</ul>
    <div class="btns">${b.start > t ? `<button class="btn" data-act="early" data-id="${esc(b.id)}">I cooked already</button>` : `<button class="btn" data-act="missed" data-id="${esc(b.id)}">I didn't cook</button>`}</div></div>`).join('');
}

function cookSheet(b, id) {
  const c = b.cook.find((x) => x.recipe_id === id);
  const r = recipe(id);
  return paper(c.name, `<p class="soft">Makes ${many(c.portions, 'container')}, about ${r.minutes} minutes.${c.freeze ? ` Freeze ${c.freeze}, since you'll eat ${c.freeze === 1 ? 'it' : 'them'} more than 3 days later.` : ''}</p>
    <h2>Total to use</h2>${ingredients(r, c.servings)}<h2>Steps</h2>${steps(r.steps)}
    <p class="note">Split it evenly into ${many(c.portions, 'container')}. Get it in the fridge within 2 hours.</p>
    <button class="link" data-act="dislike" data-id="${esc(id)}">Stop suggesting this dish</button>`);
}

function mealsPart() {
  const t = now();
  let day = null;
  return blocks().filter((b) => b.kind === 'meal' && b.end > t - 60).map((b) => {
    const d = dayOf(b.start);
    const head = d === day ? '' : `${day === null ? '' : '</ul>'}<h2>${nearDay(d)}</h2><ul class="line">`;
    day = d;
    return head + row(b, t);
  }).join('') + '</ul>';
}

function foodPage() {
  const parts = { shop: ['Shopping', shopPart], cook: ['Cooking', cookPart], meals: ['Meals', mealsPart] };
  return `<h1>Food</h1><div class="seg">${Object.entries(parts).map(([k, p]) => `<button data-act="foodtab" data-to="${k}" aria-pressed="${foodTab === k}">${p[0]}</button>`).join('')}</div>${parts[foodTab][1]()}`;
}

// -------------------------------------------------------------------- gym

const LIFTS = ['goblet_squat', 'dumbbell_bridge', 'dumbbell_rdl', 'step_up', 'floor_press', 'bench_press', 'lateral_raise', 'half_kneeling_press', 'one_arm_row', 'dumbbell_curl', 'triceps_pushdown'];

function move(item, b) {
  const did = S().sets[b?.id]?.[item.id] ?? [];
  const lifted = LIFTS.includes(item.id);
  const lb = S().weights[item.id] ?? (item.id === 'bench_press' ? 45 : 10);
  const sets = b ? `<div class="sets">${Array.from({ length: item.sets }, (_, i) => `<button data-act="set" data-id="${esc(b.id)}" data-ex="${item.id}" data-i="${i}" data-rest="${item.rest_seconds}" aria-pressed="${!!did[i]}">${item.sets > 1 ? `Set ${i + 1}` : 'Done'}</button>`).join('')}
      ${item.timer_seconds ? `<button data-act="clock" data-seconds="${item.timer_seconds}">Start ${item.timer_seconds >= 60 ? `${item.timer_seconds / 60} min` : `${item.timer_seconds} s`} timer</button>` : ''}</div>` : '';
  return `<section class="move"><h2 style="margin:0">${esc(item.name)}</h2><p class="soft">${item.sets > 1 ? `${item.sets} sets of ` : ''}${esc(item.target)}</p>
    ${poses(item.id, item.name)}
    <button class="link" data-act="watch" data-ex="${item.id}">Watch it move</button>
    ${steps(item.steps)}
    ${b && lifted ? `<div class="count" style="margin-top:12px"><div><h3>Weight</h3><span class="soft small">${item.id === 'bench_press' ? 'Bar included' : item.id === 'triceps_pushdown' ? 'On the machine' : 'Each dumbbell'}</span></div><div class="step"><button data-act="lb" data-ex="${item.id}" data-by="-5" aria-label="5 pounds less">−</button><output>${lb} lb</output><button data-act="lb" data-ex="${item.id}" data-by="5" aria-label="5 pounds more">+</button></div></div>` : ''}
    ${sets}
    <button class="link" data-act="skipex" data-ex="${item.id}">Don't give me this one again</button></section>`;
}

function workoutSheet(b) {
  const w = b.workout;
  const m = S().me;
  return paper(w.title, `
    <p class="soft">${nearDay(dayOf(b.start))} at ${time(b.start)}, about ${w.minutes} minutes.</p>
    ${m.effort || m.cannabis ? `<p class="note">${m.effort ? 'Heart rate numbers on the treadmill or a watch will read low for you, so go by how hard it feels. ' : ''}${m.cannabis ? "Don't smoke before this. Save it for after the gym and your meal." : ''}</p>` : ''}
    <h2>Warm up</h2><p>${esc(w.warmup)}</p>
    ${w.items.map((i) => move(i, b)).join('')}
    <h2>Cool down</h2><p>${esc(w.cooldown)}</p><p class="soft small">${esc(w.note)}</p>
    <p class="soft small">Stop and get help for chest pain, fainting or trouble breathing. Stop for sharp pain, or numbness or tingling down a leg.</p>
    <div class="btns"><button class="btn go" data-act="finish" data-id="${esc(b.id)}">${isDone(b.id) ? 'Undo finished' : 'Finish workout'}</button>${isDone(b.id) ? '' : `<button class="btn" data-act="tenmin" data-id="${esc(b.id)}">I did 10 minutes</button>`}</div>
    <div id="timer"></div>`);
}

function gymPage() {
  const t = now();
  const list = blocks().filter((b) => b.kind === 'workout' && b.start > t - 7 * DAY);
  const ahead = list.filter((b) => b.end > t - 180 && !isDone(b.id));
  const items = new Map();
  for (const b of list) for (const i of b.workout.items) items.set(i.id, i);
  const skipped = S().me.skip;
  return `<h1>Gym</h1><p class="soft">Rows, hip hinges and core show up every week to build the back that sits in that chair all night.</p>
    <ul class="line">${ahead.map((b) => `<li class="k-workout"><time>${C.shortDay(dayOf(b.start)).split(',')[0]}<br>${time(b.start)}</time><button class="what" data-act="open" data-id="${esc(b.id)}"><h3>${esc(b.title)}</h3><p>${esc(b.detail)}</p></button>${tick(b)}</li>`).join('')}</ul>
    <h2>Your exercises</h2><ul class="rows">${[...items.values()].map((i) => `<li><button class="grow" data-act="exercise" data-ex="${i.id}"><h3>${esc(i.name)}</h3></button><span class="side">How to</span></li>`).join('')}</ul>
    ${skipped.length ? `<button class="link" data-act="unskip">Bring back the ${many(skipped.length, 'exercise')} I removed</button>` : ''}`;
}

function exerciseSheet(id) {
  const item = blocks().flatMap((b) => b.workout?.items ?? []).find((i) => i.id === id);
  return item ? paper(item.name, move(item, null)) : '';
}

// --------------------------------------------------------------- progress

function progressPage() {
  const s = S();
  const t = now();
  const week = C.monday(dayOf(t)) * DAY;
  const w = blocks().filter((b) => b.kind === 'workout' && b.start >= week && b.start < week + 7 * DAY);
  const meals = blocks().filter((b) => b.kind === 'meal' && b.start >= week && b.start < t);
  const walks = blocks().filter((b) => b.kind === 'walk' && b.start >= week && b.start < week + 7 * DAY);
  const sorted = [...s.weighIns].sort((a, b) => a.day - b.day);
  const last = sorted.at(-1)?.lb ?? Number(s.me.lb);
  const first = Number(s.me.lb);
  const goal = Number(s.me.goalLb);
  const change = last - first;
  const links = [...ORDER.map((k) => [`data-act="settings" data-step="${k}"`, STEPS[k].title]), ['data-act="calendar"', 'Calendar alerts'], ['data-act="backup"', 'Back up or move to a new phone']];
  return `<h1>Progress</h1>
    <div class="tally"><div><b>${many(streak(), 'day')}</b><span class="soft small">on plan in a row</span></div>
      <div><b>${w.filter((b) => isDone(b.id)).length} of ${w.length}</b><span class="soft small">workouts this week</span></div>
      ${s.me.walks ? `<div><b>${walks.filter((b) => isDone(b.id)).length} of ${walks.length}</b><span class="soft small">walks this week</span></div>` : ''}
      <div><b>${meals.filter((b) => isDone(b.id)).length} of ${meals.length}</b><span class="soft small">meals logged this week</span></div>
      <div><b>${change ? `${Math.abs(change).toFixed(1)} lb` : '0 lb'}</b><span class="soft small">${change > 0 ? 'up' : 'down'} since you started</span></div></div>
    <h2>Weight</h2>${weightChart(s.weighIns, { start: { day: s.firstDay, lb: first }, goal })}
    <form data-form="weigh"><div class="two" style="align-items:end"><label class="field"><span>Weight today, lb</span><input name="lb" inputmode="decimal" autocomplete="off" required placeholder="${last || ''}"></label><button class="btn go">Save</button></div></form>
    <p class="soft small" style="margin-top:10px">Two or three times a week is plenty, at the same point in your day. ${esc(plan?.targets.note ?? '')}</p>
    <h2>Daily target</h2><p>${kcal(plan.targets.kcal)} calories and ${grams(plan.targets.protein_g)} of protein, averaged over the week.</p>
    <h2>Settings</h2><ul class="rows">${links.map(([a, n]) => `<li><button class="grow" ${a}><h3>${n}</h3></button><span class="side" aria-hidden="true">›</span></li>`).join('')}</ul>
    <p class="soft small" style="margin-top:20px">Everything you enter stays on this phone. ShiftFit gives general guidance, not medical advice.</p>`;
}

// ------------------------------------------------------- setup and settings

function setupPage() {
  const k = ORDER[step];
  const s = STEPS[k];
  return `<p class="soft small" style="margin-top:8px">Step ${step + 1} of ${ORDER.length}</p><h1>${s.title}</h1><p class="soft">${s.lead}</p>
    <form data-form="setup" novalidate>${s.html(draft)}<p class="error" role="alert" hidden></p>
    <div class="btns" style="margin-top:26px">${step ? '<button type="button" class="btn" data-act="back">Back</button>' : ''}<button class="btn go">${step === ORDER.length - 1 ? 'Build my plan' : 'Next'}</button></div></form>
    ${step ? '' : '<label class="field"><span>Already have a ShiftFit file?</span><input type="file" accept="application/json,.json" data-file="backup"><small>Pick it to skip setup.</small></label>'}`;
}
function settingsSheet(k) {
  const s = STEPS[k];
  return paper(s.title, `<p class="soft">${s.lead}</p><form data-form="settings" data-step="${k}" novalidate>${s.html(draft)}<p class="error" role="alert" hidden></p><div class="btns" style="margin-top:26px"><button class="btn go">Save and replan</button></div></form>`);
}
function calendarSheet() {
  return paper('Calendar alerts', `<p>Adds the next two weeks to your iPhone calendar, with an alert for each workout, meal, bedtime and errand. That is how you get reminded when the app is closed.</p>
    <p class="soft">Tip: save them to their own calendar, like "ShiftFit". When your plan changes, delete that calendar and add them again.</p>
    <div class="btns"><button class="btn go" data-act="sendcalendar">Add to my calendar</button></div>`);
}
function backupSheet() {
  return paper('Back up', `<p>Your data lives only on this phone. Save a copy now and then, especially before switching phones.</p>
    <div class="btns"><button class="btn go" data-act="savebackup">Save a backup</button></div>
    <h2>Restore</h2><p class="soft">This replaces what's here now.</p><input type="file" accept="application/json,.json" data-file="backup">
    <h2>Start over</h2><div class="btns"><button class="btn warn" data-act="erase">Erase everything</button></div>`);
}

// ----------------------------------------------------------------- render

const paper = (heading, body) => `<div class="bar-top"><h1>${esc(heading)}</h1><button class="round" data-act="close" aria-label="Close">${CLOSE}</button></div><div class="body">${body}</div>`;

const PAGES = { today: todayPage, schedule: schedulePage, food: foodPage, gym: gymPage, progress: progressPage };
function render() {
  const ready = S().ready;
  tabs.hidden = !ready;
  if (!ready) {
    view.innerHTML = setupPage();
    return;
  }
  if (!plan) {
    view.innerHTML = `<h1>That didn't work</h1><p>${esc(planError)}</p><button class="btn go" data-act="tab" data-to="fix">Check my settings</button>`;
    return;
  }
  view.innerHTML = PAGES[tab]();
  tabs.innerHTML = Object.entries(TABS).map(([k, [name, svg]]) => `<button data-act="tab" data-to="${k}" ${k === tab ? 'aria-current="page"' : ''}>${svg}<span>${name}</span></button>`).join('');
}
function show(fn) {
  open = fn;
  const y = sheet.open ? sheet.scrollTop : 0;
  sheet.innerHTML = fn();
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = y;
}
function refresh({ replan = false, keep = true } = {}) {
  if (replan) rebuild();
  render();
  if (keep && open && sheet.open) show(open);
}
function shut() {
  if (sheet.open) sheet.close();
}
sheet.addEventListener('close', () => {
  open = null;
  sheet.innerHTML = '';
  stopTimer();
});
sheet.addEventListener('click', (e) => { if (e.target === sheet) shut(); });

let toastTimer;
function toast(text) {
  const el = $('#toast');
  el.textContent = text;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), 2600);
}

function stopTimer() {
  clearInterval(timer);
  timer = null;
}
function startTimer(seconds, label) {
  stopTimer();
  const end = Date.now() + seconds * 1000;
  const paint = () => {
    const box = $('#timer');
    if (!box) return stopTimer();
    const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
    box.innerHTML = `<div class="timer"><span>${left ? `${label} ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : `${label} is up. Go.`}</span><button data-act="stoptimer">Close</button></div>`;
    if (!left) stopTimer();
    return undefined;
  };
  paint();
  timer = setInterval(paint, 500);
}

function openBlock(id) {
  const b = find(id);
  if (!b) return;
  const kinds = {
    meal: () => mealSheet(find(id) ?? b),
    workout: () => workoutSheet(find(id) ?? b),
    shift: () => shiftSheet(Number(id.split('-').at(-1))),
    event: () => { const cut = id.lastIndexOf('-'); return eventSheet(id.slice(0, cut), Number(id.slice(cut + 1))); },
  };
  if (b.kind === 'grocery' || b.kind === 'prep') {
    shut();
    tab = 'food';
    foodTab = b.kind === 'grocery' ? 'shop' : 'cook';
    runShown = b.kind === 'grocery' ? id : runShown;
    render();
    scrollTo(0, 0);
    return;
  }
  const simple = () => paper(title(b), `<p>${time(b.start)} to ${time(b.end)}</p><p class="soft">${esc(b.detail)}</p>`);
  show(kinds[b.kind] ?? simple);
  if (b.kind === 'workout') navigator.wakeLock?.request('screen').catch(() => {});
}

// ---------------------------------------------------------------- actions

const editShift = (day, e) => {
  if (e) S().edits[day] = e; else delete S().edits[day];
  shut();
  refresh({ replan: true });
  toast('Plan updated');
};

const ACTIONS = {
  tab: (d) => {
    if (d.to === 'fix') { S().ready = false; draft = structuredClone(S()); step = 0; } else tab = d.to;
    render();
    scrollTo(0, 0);
  },
  foodtab: (d) => { foodTab = d.to; render(); },
  run: (d) => { runShown = d.id; render(); },
  close: shut,
  open: (d) => openBlock(d.id),
  toggle: (d) => {
    if (isDone(d.id)) { delete S().done[d.id]; C.save(); } else mark(d.id);
    refresh();
  },
  more: (d) => { const k = awake().day; S()[d.what][k] = (S()[d.what][k] ?? 0) + 1; C.save(); render(); },
  less: (d) => { const k = awake().day; S()[d.what][k] = Math.max(0, (S()[d.what][k] ?? 0) - 1); C.save(); render(); },

  shift: (d) => show(() => shiftSheet(Number(d.day))),
  hold: (d) => {
    const day = Number(d.day);
    const s = C.shiftOn(day);
    editShift(day, { start: s.start - day * DAY, end: s.end - day * DAY + Number(d.hours) * 60 });
  },
  dayoff: (d) => editShift(Number(d.day), { off: true }),
  usual: (d) => editShift(Number(d.day), null),
  event: () => show(() => eventSheet()),
  skipevent: (d) => {
    const e = S().events.find((x) => x.id === d.id);
    e.skip = [...(e.skip ?? []), Number(d.day)];
    shut();
    refresh({ replan: true });
    toast('Skipped');
  },
  dropevent: (d) => {
    S().events = S().events.filter((x) => x.id !== d.id);
    shut();
    refresh({ replan: true });
    toast('Deleted');
  },

  orders: (d) => show(() => ordersSheet(find(d.id))),
  logorder: (d) => {
    const b = find(d.id);
    const o = picksFor(b.meal.kcal, { ...S().me, morning: clock(b.start) < 660 })[Number(d.i)];
    mark(d.id, { how: 'out', name: o.name, kcal: o.kcal, protein: o.protein });
    shut();
    render();
    toast('Logged');
  },
  dislike: (d) => {
    S().me.disliked = [...new Set([...S().me.disliked, d.id])];
    shut();
    refresh({ replan: true });
    toast("Gone from your future plan");
  },
  got: (d) => {
    const run = (S().bought[d.run] ??= {});
    if (run[d.item]) delete run[d.item]; else run[d.item] = 1;
    C.save();
    render();
  },
  sharelist: async (d) => {
    const b = find(d.id);
    const text = AISLES.map((a) => {
      const items = b.shop.filter((g) => g.aisle === a && !S().bought[b.id]?.[g.id]);
      return items.length ? `${a}\n${items.map((g) => `- ${g.name}: ${buy(g)}`).join('\n')}` : '';
    }).filter(Boolean).join('\n\n');
    toast(await shareText('Groceries', text));
  },
  // Move a run or cook day to now, so the food it covers is planned from here.
  early: (d) => {
    const b = find(d.id);
    const t = now();
    const moved = { ...b, id: `${b.kind === 'grocery' ? 'grocery' : 'prep'}-early-${t}`, start: t - 5, end: t - 1 };
    S().past[moved.id] = moved;
    if (S().bought[b.id]) S().bought[moved.id] = S().bought[b.id];
    S().done[moved.id] = { at: t, kind: b.kind };
    S().recent = S().recent.filter((x) => x.id !== b.id);
    refresh({ replan: true });
    toast('Plan updated');
  },
  missed: (d) => {
    delete S().past[d.id];
    delete S().done[d.id];
    S().recent = S().recent.filter((x) => x.id !== d.id);
    refresh({ replan: true });
    toast('Moved to the next good time');
  },
  cook: (d) => show(() => cookSheet(find(d.id), d.recipe)),

  exercise: (d) => show(() => exerciseSheet(d.ex)),
  watch: (d, el) => {
    const box = el.previousElementSibling;
    if (box.classList.contains('one')) {
      box.outerHTML = poses(d.ex, '');
      el.textContent = 'Watch it move';
    } else {
      animate(d.ex, box);
      el.textContent = 'Show start and finish';
    }
  },
  set: (d, el) => {
    const all = (S().sets[d.id] ??= {});
    const list = (all[d.ex] ??= []);
    const i = Number(d.i);
    list[i] = !list[i];
    C.save();
    el.setAttribute('aria-pressed', !!list[i]);
    if (list[i] && Number(d.rest)) startTimer(Number(d.rest), 'Rest');
  },
  clock: (d) => startTimer(Number(d.seconds), 'Time'),
  stoptimer: () => { stopTimer(); $('#timer').innerHTML = ''; },
  lb: (d, el) => {
    const lowest = d.ex === 'bench_press' ? 45 : 0;
    const at = S().weights[d.ex] ?? (d.ex === 'bench_press' ? 45 : 10);
    S().weights[d.ex] = Math.max(lowest, at + Number(d.by));
    C.save();
    $('output', el.parentElement).textContent = `${S().weights[d.ex]} lb`;
  },
  skipex: (d) => {
    S().me.skip = [...new Set([...S().me.skip, d.ex])];
    refresh({ replan: true });
    toast('Swapped out of future workouts');
  },
  unskip: () => { S().me.skip = []; refresh({ replan: true }); toast('They can come up again'); },
  finish: (d) => {
    if (isDone(d.id)) { delete S().done[d.id]; C.save(); refresh(); return; }
    mark(d.id);
    shut();
    render();
    toast('Workout done. Nice work.');
  },
  tenmin: (d) => { mark(d.id, { short: true }); shut(); render(); toast('Showing up counts. Done.'); },

  back: () => { step -= 1; render(); scrollTo(0, 0); },
  settings: (d) => { draft = structuredClone(S()); show(() => settingsSheet(d.step)); },
  calendar: () => show(calendarSheet),
  sendcalendar: async () => toast(await shareCalendar(blocks().filter((b) => b.start > now()), title, detail)),
  backup: () => show(backupSheet),
  savebackup: async () => toast(await shareBackup(S())),
  erase: () => {
    if (!confirm('Erase your plan, history and settings from this phone? This cannot be undone.')) return;
    C.erase();
    location.reload();
  },
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (el) ACTIONS[el.dataset.act]?.(el.dataset, el);
});

for (const type of ['input', 'change']) {
  document.addEventListener(type, (e) => {
    if (e.target.dataset?.bind && draft) bind(draft, e.target);
  });
}
document.addEventListener('change', (e) => {
  if (e.target.name !== 'repeat') return;
  $('[data-days]', e.target.form).hidden = !['work', 'off', 'daily'].includes(e.target.value);
  $('[data-hol]', e.target.form).hidden = e.target.value === 'once';
});
document.addEventListener('change', async (e) => {
  if (e.target.dataset?.file !== 'backup' || !e.target.files[0]) return;
  const data = await readBackup(e.target.files[0]);
  if (!data) { toast("That file isn't a ShiftFit backup"); return; }
  C.replaceAll({ ...data, startedAt: data.startedAt ?? now() });
  location.reload();
});

function fail(form, text) {
  const p = $('.error', form);
  p.textContent = text;
  p.hidden = !text;
  if (text) p.scrollIntoView({ block: 'center' });
}
/** Try the edited settings. Put the old ones back if they can't be planned. */
function commit(form) {
  const before = S();
  C.replaceAll({ ...draft, ready: true, startedAt: draft.startedAt ?? now() });
  rebuild();
  if (!planError) return true;
  C.replaceAll(before);
  fail(form, planError);
  if (before.ready) rebuild();
  return false;
}

const FORMS = {
  setup: (form) => {
    const problem = STEPS[ORDER[step]].check(draft);
    if (problem) { fail(form, problem); return; }
    if (step < ORDER.length - 1) step += 1;
    else if (commit(form)) {
      navigator.storage?.persist?.();
      tab = 'today';
    } else return;
    render();
    scrollTo(0, 0);
  },
  settings: (form) => {
    const problem = STEPS[form.dataset.step].check(draft);
    if (problem) { fail(form, problem); return; }
    if (!commit(form)) return;
    shut();
    render();
    toast('Saved and replanned');
  },
  shift: (form, f) => {
    const start = C.inputToMin(f.get('start'));
    const end = C.inputToMin(f.get('end'));
    editShift(Number(form.dataset.day), { start, end: end + (end <= start ? DAY : 0) });
  },
  event: (form, f) => {
    const start = C.inputToMin(f.get('start'));
    const end = C.inputToMin(f.get('end'));
    const old = S().events.find((x) => x.id === form.dataset.id);
    const e = { id: old?.id ?? `event${Date.now().toString(36)}`, title: f.get('title').trim(), repeat: f.get('repeat'), day: C.inputToDay(f.get('day')), start, end: end + (end <= start ? DAY : 0), skip: old?.skip, weekdays: f.getAll('weekdays').map(Number), noHolidays: f.has('noHolidays') };
    S().events = [...S().events.filter((x) => x.id !== e.id), e];
    shut();
    refresh({ replan: true });
    toast('Plan updated');
  },
  order: (form, f) => {
    const n = Number(f.get('kcal'));
    if (!(n > 0 && n < 5000)) { toast('Enter the calories as a number'); return; }
    mark(form.dataset.id, { how: 'out', name: 'your own order', kcal: n, protein: Number(f.get('protein')) || 0 });
    shut();
    render();
    toast('Logged');
  },
  weigh: (form, f) => {
    const lb = Number(f.get('lb'));
    if (!(lb > 60 && lb < 800)) { toast('Enter your weight in pounds'); return; }
    const day = dayOf(now());
    S().weighIns = [...S().weighIns.filter((w) => w.day !== day), { day, lb }];
    refresh({ replan: true });
    toast('Saved');
  },
};
document.addEventListener('submit', (e) => {
  const form = e.target;
  if (!form.dataset.form) return;
  e.preventDefault();
  FORMS[form.dataset.form](form, new FormData(form));
});

// Keep the clock honest without disturbing anything being typed.
function wake() {
  if (document.hidden || !S().ready || sheet.open || view.contains(document.activeElement?.closest?.('form'))) return;
  rebuild();
  render();
}
document.addEventListener('visibilitychange', wake);
setInterval(wake, 60000);

(async () => {
  C.load();
  draft = structuredClone(S());
  try {
    await C.startEngine();
    if (S().ready) rebuild();
    render();
  } catch (e) {
    view.innerHTML = `<h1>ShiftFit couldn't start</h1><p>${esc(e.message)}</p><p class="soft">Check your connection and open it again.</p>`;
  }
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
