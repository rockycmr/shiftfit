import * as C from './core.js';
import { DAY, dayOf, clock, time, span, nearDay, now } from './core.js';
import { STEPS, ORDER, bind, esc } from './forms.js';
import { poses, animate, thumb } from './figures.js';
import * as L from './log.js';
import { shareCalendar, shareBackup, readBackup } from './share.js';
import { weightChart } from './chart.js';
import { scene, picture, can, tumbler, trail, flagsBetween } from './art.js';

const $ = (s, el = document) => el.querySelector(s);
const view = $('#view');
const tabs = $('#tabs');
const sheet = $('#sheet');

let plan = null;
let planError = '';
let tab = 'today';
let step = 0; // setup page
let draft = null; // settings being edited
let open = null; // redraws the open sheet
let typed = ''; // food being typed
let dayShown = null; // day picked on the schedule
let ringAt = 0; // last share shown, so the ring moves from there
let timer = null;

const S = () => C.S;
const kcal = (n) => (Math.round(n / 10) * 10).toLocaleString('en-US');
const grams = (n) => `${Math.round(n)} g`;
/** "Tomorrow" in the middle of a sentence. */
const near = (day) => nearDay(day).replace(/^(Today|Tomorrow|Yesterday)$/, (w) => w.toLowerCase());
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

const icon = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const CHECK = icon('<path d="M5 13l4 4L19 7"/>');
const CLOSE = icon('<path d="M6 6l12 12M18 6L6 18"/>');
const TABS = {
  today: ['Today', icon('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>')],
  gym: ['Gym', icon('<path d="M7 7v10M4 9v6M17 7v10M20 9v6M7 12h10"/>')],
  schedule: ['Schedule', icon('<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>')],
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
const isDone = (id) => !!S().done[id];
const checkable = (b) => b.kind === 'workout' || b.kind === 'walk';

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
    at: now(), kind: b.kind, ...extra,
  };
  if (b.start > now()) S().past[id] = b; // keep something done early
  judge();
}

function unmark(id) {
  delete S().done[id];
  const held = S().past[id]?.start > now();
  if (held) delete S().past[id];
  judge();
  refresh({ replan: held });
}

/** Today's list. Nothing on it has a time, except an appointment. */
function todos(d) {
  const t = now();
  const s = S();
  const out = [];
  const ticks = s.ticks[d.day] ?? {};
  for (const b of blocks().filter((x) => ['event', 'walk'].includes(x.kind) && x.start >= d.wake && x.start < d.until)) {
    out.push(b.kind === 'walk'
      ? { id: b.id, name: title(b), sub: `${s.me.walkMinutes} easy minutes, any time before dark`, art: 'walk', look: 'walk', on: isDone(b.id), act: `data-act="toggle" data-id="${esc(b.id)}"` }
      : { id: b.id, name: b.title, sub: `At ${time(b.start)}`, art: 'event', on: !!ticks[b.id], act: `data-act="tick" data-id="${esc(b.id)}"` });
  }
  const weighed = [...s.weighIns].sort((a, b) => a.day - b.day).at(-1)?.day ?? -99;
  if (weighed >= dayOf(d.wake)) out.push({ id: 'weigh', name: 'Weigh in', sub: `${lastLb()} lb, saved`, art: 'scale', look: 'sleep', on: true, act: 'data-act="weighin"' });
  else if (dayOf(t) - weighed >= 3) out.push({ id: 'weigh', name: 'Weigh in', sub: 'Right after you wake up is best', art: 'scale', look: 'sleep', on: false, act: 'data-act="weighin"' });
  const shirt = s.shirt.at(-1);
  if (!shirt || dayOf(t) - shirt.day >= 14 || shirt.day >= dayOf(d.wake)) out.push({ id: 'shirt', name: 'Shirt check', sub: 'Same shirt, sitting down', art: 'shirt', look: 'meal', on: !!shirt && shirt.day >= dayOf(d.wake), act: 'data-act="shirtsheet"' });
  if (d.working) out.push({ id: 'stretch', name: 'Stand up and stretch', sub: 'Twice this shift, whenever it is quiet', art: 'stretch', look: 'shift', on: !!ticks.stretch, act: 'data-act="tick" data-id="stretch"' });
  for (const x of s.todos) {
    if (x.doneAt && x.doneAt < d.wake) continue;
    out.push({ id: x.id, name: x.text, own: true, on: !!x.doneAt, act: `data-act="todo" data-id="${x.id}"` });
  }
  return out;
}

const gymAfterWork = (b) => /^(Home, change|Right when|Straight from)/.test(b.detail);
const gymWhen = (b) => (gymAfterWork(b) ? `Right after work, about ${time(b.start)}` : 'Any time that day');

/** Today's workout, or one from the last few days that is still up for grabs. */
function gymToday(d) {
  const all = blocks().filter((b) => b.kind === 'workout' && b.start >= (S().firstDay ?? 0) * DAY - 720);
  const own = all.filter((b) => b.start >= d.wake && b.start < d.until);
  const today = own.find((b) => !isDone(b.id)) ?? own.at(-1);
  const next = all.find((b) => b.start >= d.until && !isDone(b.id));
  if (today) return { b: today, next, kind: isDone(today.id) ? 'done' : 'today' };
  const late = all.filter((b) => b.start < d.wake && b.start > d.wake - 3 * DAY && b.start > (S().startedAt ?? 0)).at(-1);
  if (late && S().done[late.id]?.at >= d.wake) return { b: late, next, kind: 'done' };
  if (late && !isDone(late.id) && (!next || next.start - now() > 20 * 60)) return { b: late, next, kind: 'late' };
  return { b: null, next, kind: 'rest' };
}

/** Check-offs since waking up, for the ring. */
function wins(d = awake()) {
  const list = todos(d);
  const gym = gymToday(d);
  const hasGym = gym.kind === 'today' || gym.kind === 'done';
  return { all: list.length + hasGym, done: list.filter((x) => x.on).length + (gym.kind === 'done'), gym: gym.kind === 'done' };
}

/**
 * A workout or any two check-offs make a good day, and on a rough day one is
 * enough. A missed day takes nothing away.
 */
function judge() {
  const d = awake();
  const w = wins(d);
  const r = S().rough[d.day];
  if (w.gym || w.done >= 2 || r?.water || r?.move) S().good[d.day] ??= dayOf(now()); else delete S().good[d.day];
  C.save();
}
/** Kept by waking day, and shown on the date it was earned. */
const goodDays = () => Object.values(S().good);

const startLb = () => Number(S().me.lb);
const lastLb = () => [...S().weighIns].sort((a, b) => a.day - b.day).at(-1)?.lb ?? startLb();
const flags = () => (S().me.goal === 'lose' && Number(S().me.goalLb) ? flagsBetween(startLb(), Number(S().me.goalLb)) : []);
function reason(day = dayOf(now())) {
  const list = (S().me.why ?? []).map((w) => w.trim()).filter(Boolean);
  return list.length ? list[day % list.length] : '';
}

// ----------------------------------------------------------------- pieces

function title(b) {
  if (b.kind === 'commute') return b.id.startsWith('commute-in') ? 'Leave for work' : 'Drive home';
  if (b.kind === 'workout') return `${/, short$/.test(b.title) ? 'Quick full' : 'Full'} body workout`;
  if (b.kind === 'walk') return S().me.walkPlace ? `Walk at ${S().me.walkPlace}` : 'Go for a walk';
  return b.title;
}
function detail(b) {
  if (b.kind === 'workout') return `${b.workout.minutes} minutes, ${b.workout.items.length} exercises`;
  if (b.kind === 'walk') return `${S().me.walkMinutes} easy minutes`;
  return `Until ${time(b.end)}${b.detail ? `. ${b.detail}` : ''}`;
}
const tick = (on, act, name) => `<button class="tick" ${act} aria-pressed="${on}" aria-label="${esc(name)} done"><span>${CHECK}</span></button>`;
function row(b, t = now()) {
  const when = b.kind === 'walk' ? 'Any time before dark' : b.kind === 'workout' ? gymWhen(b) : time(b.start);
  const act = b.kind === 'walk' ? '' : `data-act="open" data-id="${esc(b.id)}"`;
  const tag = act ? 'button' : 'div';
  return `<li class="k-${b.kind}${isDone(b.id) ? ' done' : ''}${b.end < t ? ' past' : ''}">
    <${tag} class="what" ${act}><span class="thumb">${picture(b.kind)}</span><span class="txt"><time>${when}</time><h3>${esc(title(b))}</h3><p>${esc(detail(b))}</p></span></${tag}>
    ${checkable(b) ? tick(isDone(b.id), `data-act="toggle" data-id="${esc(b.id)}"`, title(b)) : '<span></span>'}</li>`;
}
const banner = (heading, lead, kind, art) => `<header class="banner k-${kind}"><div class="pic">${art}</div><h1>${heading}</h1><p>${lead}</p></header>`;

// ------------------------------------------------------------------ today

function gymCard(d) {
  const { b, next, kind } = gymToday(d);
  const later = next ? `Next one: ${near(dayOf(next.start))}${gymAfterWork(next) ? ', right after work' : ''}.` : '';
  const card = (tag, name, at, text, btns) => `<section class="now k-workout${kind === 'done' ? ' won' : ''}">
    <div class="pic">${picture(kind === 'rest' ? 'sleep' : 'workout')}</div>
    <p class="tag">${tag}</p><h2>${name}</h2>${at ? `<p class="at">${at}</p>` : ''}<p>${esc(text)}</p><div class="btns">${btns}</div></section>`;
  if (kind === 'rest') {
    return card('No gym today', 'Rest day', '', `Muscle gets built on days like this. ${later}`, next ? `<button class="btn" data-act="open" data-id="${esc(next.id)}">Peek at the next one</button>` : '');
  }
  const facts = `<span>${b.workout.minutes} min</span><span>${b.workout.items.length} exercises</span>`;
  if (kind === 'done') {
    const short = S().done[b.id]?.short;
    return card('Done today', short ? 'You showed up' : 'Workout done', '', `${short ? 'Ten minutes is ten more than none.' : "That's the hard part of the day."} ${later}`, `<button class="btn" data-act="open" data-id="${esc(b.id)}">See it</button>`);
  }
  const go = `<button class="btn go" data-act="open" data-id="${esc(b.id)}">See the workout</button><button class="btn" data-act="toggle" data-id="${esc(b.id)}">${CHECK} Done</button>`;
  if (kind === 'late') return card('Still up for grabs', esc(title(b)), facts, `You didn't get to ${nearDay(dayOf(b.start)) === 'Yesterday' ? "yesterday's" : 'the last one'}. It's here if you want it, and no big deal if you don't.`, go);
  const after = gymAfterWork(b);
  const lead = after ? `After work, about ${time(b.start)}` : 'Today, any time';
  const text = !after ? 'Wiped out? Ten minutes still counts.'
    : b.detail.startsWith('Home, change') ? 'Home, change, go. Wiped out? Ten minutes still counts.'
      : 'Go before you sit down. Wiped out? Ten minutes still counts.';
  return card(lead, esc(title(b)), facts, text, go);
}

const amount = (x) => (x.amount && x.amount !== '1' ? x.amount : '');
/** What the words in the food box come to, while they are being typed. */
function preview() {
  const text = typed.trim();
  if (!text) return '';
  const { items } = L.read(text);
  if (!items.length) return '<p class="soft small">Type a food, like "2 slices of pizza".</p>';
  const sum = items.reduce((n, x) => n + x.kcal, 0);
  const left = L.tally(plan.targets).left - sum;
  const ask = items.some((x) => x.status === 'unknown');
  return `<ul>${items.map((x) => `<li><span>${esc(x.name)}${amount(x) ? ` <small>${esc(amount(x))}</small>` : ''}</span><b>${x.status === 'unknown' ? 'New to me' : `${x.status === 'guess' ? 'about ' : ''}${kcal(x.kcal)}`}</b></li>`).join('')}</ul>
    <p class="after">${ask ? "I'll ask for the calories when you add it." : left >= 0 ? `Leaves you ${kcal(left)}` : `Puts you ${kcal(-left)} over`}</p>`;
}

function foodCard() {
  const today = dayOf(now());
  const f = L.tally(plan.targets);
  const over = f.left < 0;
  const share = Math.min(1, Math.max(0, f.left / Math.max(1, f.kcal)));
  const each = Number(S().me.sodaKcal);
  const line = over ? "One day over doesn't undo anything. It starts fresh at midnight."
    : L.fits(f.left, f.list.length + today) || `Not quite enough for a ${S().me.soda}. Water's always free.`;
  const label = (S().me.soda || 'Soda').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  const before = L.tally(plan.targets, today - 1);
  const why = dayOf(S().startedAt ?? 0) === today ? "Add anything else you've had since midnight."
    : before.list.length ? `Yesterday you had ${kcal(before.had)}.` : 'Starts over at midnight.';
  return `<section class="eat k-meal" aria-label="Food">
    <div class="can" aria-hidden="true">${can(label)}${each && !over ? `<i>×${Math.floor(f.left / each)}</i>` : ''}</div>
    <p class="big${over ? ' over' : ''}"><b>${kcal(Math.abs(f.left))}</b> calories ${over ? 'over' : 'left'}</p>
    <div class="bar"><i style="width:${share * 100}%"></i></div>
    <p class="fit">${esc(line)}</p>
    <form data-form="food" class="ask"><input name="text" aria-label="What did you have?" placeholder="What did you have?" value="${esc(typed)}" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done" maxlength="200"><button class="btn go">Add</button></form>
    <div id="read" class="read" aria-live="polite">${preview()}</div>
    <div class="chips" role="group" aria-label="One-tap foods">${L.chips().map((c, i) => `<button data-act="chip" data-i="${i}">${esc(c.label)}<b class="${c.kcal <= f.left ? 'fits' : ''}">${kcal(c.kcal)}</b></button>`).join('')}</div>
    ${f.list.length ? `<ul class="ate">${[...f.list].reverse().map((x) => `<li><button class="grow" data-act="food" data-id="${x.id}"><h3>${esc(x.name)}</h3><span>${amount(x) ? `${esc(amount(x))}, ` : ''}${time(x.at)}</span></button><b>${kcal(x.kcal)}</b><button class="tick x" data-act="unfood" data-id="${x.id}" aria-label="Remove ${esc(x.name)}">${CLOSE}</button></li>`).join('')}</ul>` : ''}
    <p class="soft small foot">${kcal(f.had)} of ${kcal(f.kcal)} calories and ${f.ate} of ${f.protein} g protein so far.${why ? ` ${why}` : ''}</p>
  </section>`;
}

function todoCard(d) {
  const cups = S().water[d.day] ?? 0;
  return `<h2>To-do today</h2><ul class="todo">
    ${todos(d).map((x) => `<li class="${x.on ? 'done' : ''}">${tick(x.on, x.act, x.name)}<span class="txt"><h3>${esc(x.name)}</h3>${x.sub ? `<p>${esc(x.sub)}</p>` : ''}</span>${x.own ? `<button class="tick x" data-act="untodo" data-id="${x.id}" aria-label="Delete ${esc(x.name)}">${CLOSE}</button>` : `<span class="thumb k-${x.look ?? 'event'}">${picture(x.art)}</span>`}</li>`).join('')}
    <li class="water"><span class="glass" aria-hidden="true">${tumbler(cups / 8)}</span><span class="txt"><h3>Water</h3><p>${cups >= 8 ? `${cups} cups. Goal met` : `${cups} of 8 cups`}</p></span><span class="step"><button data-act="less" aria-label="One cup less" ${cups ? '' : 'disabled'}>−</button><button data-act="more" aria-label="One more cup">+</button></span></li>
    </ul>
    <form data-form="todo" class="ask"><input name="text" aria-label="Add your own to-do" placeholder="Add your own" autocomplete="off" enterkeyhint="done" maxlength="80"><button class="btn">Add</button></form>`;
}

function warnings() {
  return (plan?.warnings ?? []).map((w) => `<p class="note alert">${esc(w)}</p>`).join('');
}

function headline(t) {
  const all = blocks();
  const on = all.find((b) => b.kind === 'shift' && b.start <= t && b.end > t);
  if (on) return [`Off in ${span(on.end - t)}`, `On shift until ${time(on.end)}`];
  const bed = all.find((b) => (b.kind === 'sleep' || b.kind === 'nap') && b.start <= t && b.end > t);
  if (bed) return ['Go get some sleep', `Alarm for ${time(bed.end)}`];
  if (all.some((b) => b.kind === 'shift' && b.end <= t && t - b.end < 150)) return ["You're off. Nice work.", 'A little more, then bed'];
  const next = all.find((b) => b.kind === 'shift' && b.start > t);
  if (next && next.start - t < 840) return [`Work in ${span(next.start - t)}`, `Out the door at ${time(next.start - Number(S().me.commute) - Number(S().me.early))}`];
  return ["It's your day off", next ? `Back to work ${near(dayOf(next.start))} at ${time(next.start)}` : 'Nothing on the calendar'];
}

const RING = 2 * Math.PI * 27;
function hero(t, lines) {
  const w = wins();
  const busy = blocks().some((b) => b.kind === 'shift' && b.start <= t && b.end > t);
  return `<header class="hero">${scene(t, busy)}
    <div class="sky"><p>${C.longDay(dayOf(t))}</p><h1>${esc(lines[0])}</h1><p>${esc(lines[1])}</p></div>
    ${w.all ? `<div class="ring" role="img" aria-label="${w.done} of ${w.all} wins today"><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="27"/><circle class="on" cx="32" cy="32" r="27" stroke-dasharray="${RING}" stroke-dashoffset="${RING * (1 - ringAt)}" data-to="${w.done / w.all}"/></svg><span><b>${w.done}</b>of ${w.all}</span></div>` : ''}
  </header>`;
}

function whyCard() {
  const why = reason();
  const left = flags().filter((v) => v < lastLb());
  const gone = lastLb() - (left[0] ?? 0);
  const flag = left.length ? `Next flag: ${left[0]} lb, ${gone % 1 ? gone.toFixed(1) : gone} to go` : '';
  if (!why) return `<button class="why" data-act="settings" data-step="why"><small>Why are you doing this?</small><strong>Put your reason here</strong><span>For the mornings you'd rather skip it.</span></button>`;
  return `<button class="why" data-act="tab" data-to="progress"><small>Why you're doing this</small><strong>${esc(why)}</strong>${flag ? `<span>${flag}</span>` : ''}</button>`;
}

/** The whole day cut down to two small things. */
function roughPage(t, r) {
  const d = awake(t);
  const gym = r.gym && find(r.gym);
  const card = (art, kind, name, text, on, act) => `<section class="win k-${kind}${on ? ' won' : ''}"><div class="pic">${art}</div><h2>${esc(name)}</h2><p>${esc(text)}</p><button class="btn ${on ? '' : 'go'}" ${act} aria-pressed="${on}">${on ? `${CHECK} Got it` : 'I did it'}</button></section>`;
  const moved = gym ? isDone(gym.id) : !!r.move;
  const first = card(picture('water'), 'sleep', 'Drink a big glass of water', 'That is the whole task.', !!r.water, 'data-act="small" data-what="water"');
  const second = gym
    ? card(picture('workout'), 'workout', '10 easy minutes', 'Gym clothes on, treadmill, slow. Leave after 10 if you want to.', moved, `data-act="toggle" data-short="1" data-id="${esc(gym.id)}"`)
    : card(picture('stretch'), 'walk', 'Stretch for 5 minutes', 'Reach up, roll your shoulders, loosen your back.', moved, 'data-act="small" data-what="move"');
  const lines = r.water && moved ? ['That counts.', 'Today is a good day'] : r.water || moved ? ['That counts.', 'One more if you feel like it'] : ['Small day', 'Two little things, nothing else'];
  return `${hero(t, lines)}
    <div class="wins">${first}${second}</div>
    ${foodCard()}
    ${whyCard()}
    <div class="btns"><button class="btn" data-act="roughoff">Bring back the full day</button></div>
    <p class="soft small" style="margin-top:18px">If it's heavier than a rough day, you can call or text 988 any time.</p>`;
}

function todayPage() {
  const t = now();
  const d = awake(t);
  const r = S().rough[d.day];
  if (r) return roughPage(t, r);
  const good = goodDays().length;
  const bed = blocks().find((b) => b.kind === 'sleep' && b.end > t);
  return `${hero(t, headline(t))}${gymCard(d)}
    ${foodCard()}
    ${todoCard(d)}
    ${warnings()}${whyCard()}
    <div class="pair"><button class="btn" data-act="rough">Rough day? Shrink it</button></div>
    <p class="soft small center">${bed ? `Sleep is set for ${time(bed.start)} to ${time(bed.end)}.<br>` : ''}${good ? `${many(good, 'good day')} so far. A missed day never takes one away.` : 'A workout or any two check-offs makes a good day.'}</p>`;
}

// --------------------------------------------------------------- schedule

function schedulePage() {
  const t = now();
  const today = dayOf(t);
  const first = C.monday(today);
  const shown = dayShown !== null && dayShown >= today && dayShown < first + 14 ? dayShown : today;
  const all = blocks().filter((b) => b.kind !== 'commute');
  const on = (day) => all.filter((b) => dayOf(b.start) === day);
  const cells = Array.from({ length: 14 }, (_, i) => first + i).map((day) => {
    const s = C.shiftOn(day);
    const kinds = new Set(on(day).map((b) => b.kind));
    const dots = [['workout', 'gym'], ['walk', 'walk'], ['event', 'plans']].filter(([k]) => kinds.has(k));
    const label = `${C.longDay(day)}, ${s ? 'work' : 'off'}${dots.length ? `, ${dots.map((d) => d[1]).join(', ')}` : ''}`;
    return `<button class="cell${s ? ' work' : ''}" data-act="day" data-day="${day}" ${day < today ? 'disabled' : ''} aria-pressed="${day === shown}" aria-label="${label}"><b>${C.toDate(day * DAY).getDate()}</b><small>${s ? 'Work' : 'Off'}</small><span>${dots.map(([k]) => `<i class="k-${k}"></i>`).join('')}</span></button>`;
  }).join('');
  const s = C.shiftOn(shown);
  const list = on(shown).filter((b) => shown > today || b.end > t - 60);
  return `${banner('Schedule', 'Work, gym and sleep. Everything else is up to you.', 'shift', picture('event'))}
    <div class="cal"><div class="heads" aria-hidden="true">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((n) => `<span>${n}</span>`).join('')}</div><div class="cells">${cells}</div>
      <div class="keys"><span class="k-workout">Gym</span><span class="k-walk">Walk</span><span class="k-event">Plans</span></div></div>
    <div class="dayhead"><div><h2>${nearDay(shown)}</h2><p class="soft small">${s ? `Work ${time(s.start)} to ${time(s.end)}` : 'Day off'}</p></div><button class="btn small" data-act="shift" data-day="${shown}">${s ? 'Change shift' : 'Add a shift'}</button></div>
    <ul class="line">${list.map((b) => row(b, t)).join('')}</ul>
    <div class="btns"><button class="btn go" data-act="event" data-day="${shown}">Add plans</button><button class="btn" data-act="calendar">Calendar alerts</button></div>`;
}

function shiftSheet(day) {
  const s = C.shiftOn(day);
  const on = s && s.start <= now() && s.end > now();
  return paper(nearDay(day), `
    <p class="soft">${s ? `You work ${time(s.start)} to ${time(s.end)}.` : "You're off."}</p>
    ${s ? `<h2>Held over?</h2><p class="soft">Sleep and gym move to fit.</p><div class="btns">${[1, 2, 4].map((h) => `<button class="btn" data-act="hold" data-day="${day}" data-hours="${h}">+${h} h</button>`).join('')}</div>` : ''}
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

/** Change the calories of something logged, or log it again. */
function foodSheet(id) {
  const x = S().log.find((e) => e.id === id);
  if (!x) return '';
  // Midnight comes mid-shift, so dinner often gets logged after it.
  const early = dayOf(x.at) === dayOf(now()) && x.at % DAY < 360;
  return paper(x.name, `<p class="soft">${nearDay(dayOf(x.at))} at ${time(x.at)}${amount(x) ? `, ${esc(amount(x))}` : ''}</p>
    <form data-form="foodedit" data-id="${x.id}"><div class="two"><label class="field"><span>Calories</span><input name="kcal" inputmode="numeric" autocomplete="off" required value="${x.kcal}"></label><label class="field"><span>Protein, grams</span><input name="protein" inputmode="numeric" autocomplete="off" value="${x.protein}"></label></div>
      <label class="switch"><span>Use this every time</span><input type="checkbox" role="switch" name="keep"></label>
      <div class="btns"><button class="btn go">Save</button><button type="button" class="btn" data-act="again" data-id="${x.id}">Had another</button></div></form>
    <div class="btns">${early ? `<button class="btn" data-act="yesterday" data-id="${x.id}">Count it for yesterday</button>` : ''}<button class="btn warn" data-act="unfood" data-id="${x.id}">Remove it</button></div>
    <p class="soft small">Calories are rounded from what restaurants and labels say, so treat them as close, not exact.</p>`);
}

let asking = []; // new foods waiting for a number
function askSheet() {
  const x = asking[0];
  if (!x) return '';
  const pick = [['Small', 250], ['Regular meal', 600], ['Big meal', 1000]];
  return paper(x.name, `<p>I don't know this one yet. The app or menu usually lists the calories.</p>
    <form data-form="foodnew"><label class="field"><span>Calories</span><input name="kcal" inputmode="numeric" autocomplete="off" placeholder="450"></label>
    <div class="btns"><button class="btn go">Add it</button><button type="button" class="btn" data-act="skipnew">Skip it</button></div></form>
    <h2>Not sure? Take a guess</h2><div class="btns">${pick.map(([n, k]) => `<button class="btn" data-act="guess" data-kcal="${k}">${n}<br>${kcal(k)}</button>`).join('')}</div>
    <p class="soft small">If you type a number, I'll remember it for next time.</p>`);
}
/** Log what was read, and ask about anything new. */
function logItems(items, text) {
  const known = items.filter((x) => x.status !== 'unknown');
  for (const x of known) L.add(x, text);
  asking = items.filter((x) => x.status === 'unknown');
  const d = awake();
  refresh();
  if (asking.length) { show(askSheet); return; }
  if (!known.length) return;
  // Said once a day at most. Nobody needs a nagging soda counter.
  const late = known.some((x) => x.caffeine) && now() > d.caffeine_cutoff && now() < d.bed && S().lateSaid !== d.day;
  if (late) { S().lateSaid = d.day; C.save(); }
  if (late) toast('Logged. Caffeine this late can cut into your sleep'); else logged();
}
function logged() {
  const { left } = L.tally(plan.targets);
  toast(left >= 0 ? `Logged. ${kcal(left)} left` : `Logged. ${kcal(-left)} over, and that's okay`);
}
function answerNew(n, keep) {
  const x = asking.shift();
  L.add({ ...x, kcal: n }, x.name);
  if (keep) L.remember(x.name, n, 0);
  shut();
  refresh();
  if (asking.length) show(askSheet); else logged();
}

// -------------------------------------------------------------------- gym

const steps = (list) => `<ol class="steps">${list.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>`;
const LIFTS = ['goblet_squat', 'dumbbell_bridge', 'dumbbell_rdl', 'step_up', 'floor_press', 'bench_press', 'lateral_raise', 'half_kneeling_press', 'one_arm_row', 'dumbbell_curl', 'triceps_pushdown'];

function move(item, b) {
  const did = S().sets[b?.id]?.[item.id] ?? [];
  const lifted = LIFTS.includes(item.id);
  const lb = S().weights[item.id] ?? (item.id === 'bench_press' ? 45 : 10);
  const sets = b ? `<div class="sets">${Array.from({ length: item.sets }, (_, i) => `<button data-act="set" data-id="${esc(b.id)}" data-ex="${item.id}" data-i="${i}" data-rest="${item.rest_seconds}" aria-pressed="${!!did[i]}">${item.sets > 1 ? `Set ${i + 1}` : 'Done'}</button>`).join('')}
      ${item.timer_seconds ? `<button data-act="clock" data-seconds="${item.timer_seconds}">Start ${item.timer_seconds >= 60 ? `${item.timer_seconds / 60} min` : `${item.timer_seconds} s`} timer</button>` : ''}</div>` : '';
  return `<section class="move">${b ? `<h2 style="margin:0">${esc(item.name)}</h2>` : ''}<p class="soft">${item.sets > 1 ? `${item.sets} sets of ` : ''}${esc(item.target)}</p>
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
  return paper(title(b), `
    <p class="soft">${nearDay(dayOf(b.start))}. ${gymAfterWork(b) ? `Right after work, about ${time(b.start)}` : 'Any time that day'}. About ${w.minutes} minutes.</p>
    ${m.effort || m.cannabis ? `<p class="note">${m.effort ? 'Heart rate numbers on the treadmill or a watch will read low for you, so go by how hard it feels. ' : ''}${m.cannabis ? "Don't smoke before this. Save it for after the gym." : ''}</p>` : ''}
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
  const d = awake(t);
  const ahead = list.filter((b) => b.start >= d.wake && !isDone(b.id));
  const did = blocks().filter((b) => b.kind === 'workout' && isDone(b.id)).length;
  const up = gymToday(d);
  const items = new Map();
  for (const b of list) for (const i of b.workout.items) items.set(i.id, i);
  const skipped = S().me.skip;
  return `${banner('Gym', 'Rows, hinges and core every week, for the back that sits in that chair all night.', 'workout', picture('workout'))}
    ${up.kind === 'today' || up.kind === 'late' ? `<button class="btn go wide" data-act="open" data-id="${esc(up.b.id)}">Start ${up.kind === 'late' ? 'the one you missed' : "today's workout"}</button>` : ''}
    <h2>Coming up</h2>${did ? `<p class="soft small">${many(did, 'workout')} done so far.</p>` : ''}
    <ul class="line">${ahead.map((b) => `<li class="k-workout"><button class="what" data-act="open" data-id="${esc(b.id)}"><span class="thumb">${picture('workout')}</span><span class="txt"><time>${nearDay(dayOf(b.start))}${gymAfterWork(b) ? `, after work` : ''}</time><h3>${esc(title(b))}</h3><p>${esc(detail(b))}</p></span></button>${tick(isDone(b.id), `data-act="toggle" data-id="${esc(b.id)}"`, title(b))}</li>`).join('')}</ul>
    <h2>Your exercises</h2><p class="soft small">Tap one to see how it's done.</p><div class="moves">${[...items.values()].map((i) => `<button data-act="exercise" data-ex="${i.id}">${thumb(i.id)}<span>${esc(i.name)}</span></button>`).join('')}</div>
    ${skipped.length ? `<button class="link" data-act="unskip">Bring back the ${many(skipped.length, 'exercise')} I removed</button>` : ''}`;
}

function exerciseSheet(id) {
  const item = blocks().flatMap((b) => b.workout?.items ?? []).find((i) => i.id === id);
  return item ? paper(item.name, move(item, null)) : '';
}

// --------------------------------------------------------------- progress

const SHIRT = ['Rides up', 'Still snug', 'Sits right', 'Loose on me'];
function shirtPart() {
  const list = S().shirt;
  const last = list.at(-1);
  const due = !last || dayOf(now()) - last.day >= 14;
  return `<p class="soft">Same shirt, sitting at your desk. You'll often notice this before the scale says much.</p>
    ${due ? `<div class="shirts">${SHIRT.map((n, i) => `<button class="btn" data-act="shirt" data-v="${i}">${n}</button>`).join('')}</div>` : ''}
    ${last ? `<ul class="rows">${[...list].reverse().slice(0, 6).map((x) => `<li><span>${C.shortDay(x.day)}</span><span class="side">${SHIRT[x.v]}</span></li>`).join('')}</ul>${due ? '' : `<p class="soft small" style="margin-top:8px">Next check ${C.shortDay(last.day + 14)}.</p>`}` : ''}`;
}

const weighForm = () => `<form data-form="weigh"><div class="two" style="align-items:end"><label class="field"><span>Weight today, lb</span><input name="lb" inputmode="decimal" autocomplete="off" required placeholder="${lastLb() || ''}"></label><button class="btn go">Save</button></div></form>`;

function flagSheet(v) {
  const left = flags().filter((x) => x < v);
  const why = reason();
  return paper(left.length ? `${v}. That's a flag.` : `${v}. You made it.`, `<div class="trailbox">${trail(startLb(), Number(S().me.goalLb), lastLb())}</div>
    <p style="font-size:19px">${left.length ? `You're ${(startLb() - lastLb()).toFixed(1).replace('.0', '')} pounds down from where you started. Next flag is ${left[0]}.` : 'Every one of those flags is yours.'}</p>${why ? `<div class="why"><small>Why you're doing this</small><strong>${esc(why)}</strong></div>` : ''}
    <div class="btns"><button class="btn go" data-act="close">Keep going</button></div>`);
}

function progressPage() {
  const s = S();
  const t = now();
  const week = C.monday(dayOf(t)) * DAY;
  const w = blocks().filter((b) => b.kind === 'workout' && b.start >= week && b.start < week + 7 * DAY);
  const walks = blocks().filter((b) => b.kind === 'walk' && b.start >= week && b.start < week + 7 * DAY);
  const last = lastLb();
  const first = startLb();
  const goal = Number(s.me.goalLb);
  const change = last - first;
  const good = goodDays();
  const today = dayOf(t);
  const logged = Array.from({ length: 7 }, (_, i) => today - 1 - i)
    .filter((d) => d > dayOf(s.startedAt ?? 0))
    .map((d) => L.tally(plan.targets, d))
    .filter((x) => x.list.length > 1);
  const average = logged.reduce((n, x) => n + x.had, 0) / Math.max(1, logged.length);
  const fortnight = Array.from({ length: 14 }, (_, i) => today - 13 + i);
  const why = (s.me.why ?? []).filter((x) => x.trim());
  const links = [...ORDER.map((k) => [`data-act="settings" data-step="${k}"`, STEPS[k].title]), ['data-act="calendar"', 'Calendar alerts'], ['data-act="backup"', 'Back up or move to a new phone']];
  return `${banner('Progress', flags().length ? `${last} lb now, headed for ${goal}.` : 'How it is going.', 'sleep', picture('sprout'))}
    ${flags().length ? `<div class="trailbox">${trail(first, goal, last)}</div>` : ''}
    <div class="stats"><div><b>${good.length}</b><span>good ${good.length === 1 ? 'day' : 'days'}</span></div>
      <div><b>${w.filter((b) => isDone(b.id)).length}/${w.length}</b><span>workouts this week</span></div>
      <div><b>${change ? Math.abs(change).toFixed(1) : '0'}</b><span>lb ${change > 0 ? 'up' : 'down'}</span></div></div>
    <div class="fort" role="img" aria-label="${fortnight.filter((d) => good.includes(d)).length} good days in the last two weeks">${fortnight.map((d) => `<i class="${good.includes(d) ? 'on' : ''}${d === today ? ' today' : ''}"></i>`).join('')}</div>
    <p class="soft small">The last two weeks. Good days only add up. A missed one never takes any away.</p>
    <h2>Weigh in</h2>
    ${weighForm()}
    <p class="soft small" style="margin-top:10px">Two or three times a week is plenty, at the same point in your day. ${esc(plan?.targets.note ?? '')}</p>
    ${weightChart(s.weighIns, { start: { day: s.firstDay, lb: first }, goal })}
    <h2>Shirt check</h2>${shirtPart()}
    <h2>Your reasons</h2>${why.length ? `<ul class="reasons">${why.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}<div class="btns"><button class="btn" data-act="settings" data-step="why">${why.length ? 'Change them' : 'Add your reasons'}</button></div>
    <h2>Food</h2><p>${kcal(plan.targets.kcal)} calories and ${grams(plan.targets.protein_g)} of protein a day, midnight to midnight. ${logged.length ? `You've averaged about ${kcal(average)} a day on the days you logged this past week.` : 'Log a full day and your average shows up here.'}</p>
    ${s.me.walks ? `<p class="soft small">Walks this week: ${walks.filter((b) => isDone(b.id)).length} of ${walks.length}.</p>` : ''}
    <h2>Settings</h2><ul class="rows">${links.map(([a, n]) => `<li><button class="grow" ${a}><h3>${n}</h3></button><span class="side" aria-hidden="true">›</span></li>`).join('')}</ul>
    <p class="soft small" style="margin-top:20px">Everything you enter stays on this phone. ShiftFit gives general guidance, not medical advice.</p>`;
}

// ------------------------------------------------------- setup and settings

function setupPage() {
  const k = ORDER[step];
  const s = STEPS[k];
  return `<header class="hero short">${scene(now(), false)}<div class="sky"><p>Step ${step + 1} of ${ORDER.length}</p><h1>${s.title}</h1></div></header>
    ${step ? '' : '<label class="note file"><span><b>Already have a ShiftFit file?</b> Pick it here to skip all this.</span><input type="file" accept="application/json,.json" data-file="backup"></label>'}<p class="soft">${s.lead}</p>
    <form data-form="setup" novalidate>${s.html(draft)}<p class="error" role="alert" hidden></p>
    <div class="btns" style="margin-top:26px">${step ? '<button type="button" class="btn" data-act="back">Back</button>' : ''}<button class="btn go">${step === ORDER.length - 1 ? 'Start' : 'Next'}</button></div></form>`;
}
function settingsSheet(k) {
  const s = STEPS[k];
  return paper(s.title, `<p class="soft">${s.lead}</p><form data-form="settings" data-step="${k}" novalidate>${s.html(draft)}<p class="error" role="alert" hidden></p><div class="btns" style="margin-top:26px"><button class="btn go">Save and replan</button></div></form>`);
}
function calendarSheet() {
  return paper('Calendar alerts', `<p>Adds the next two weeks to your iPhone calendar, with an alert for each workout, bedtime and appointment. That is how you get reminded when the app is closed.</p>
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

const PAGES = { today: todayPage, gym: gymPage, schedule: schedulePage, progress: progressPage };
const still = matchMedia('(prefers-reduced-motion: reduce)');
let entering;
/** `enter` plays the opening motion, so the minute-by-minute refresh stays calm. */
function render(enter = false) {
  const ready = S().ready;
  tabs.hidden = !ready;
  if (!ready) {
    view.innerHTML = setupPage();
    return;
  }
  if (!plan) {
    view.innerHTML = `<h1 style="padding-top:60px">That didn't work</h1><p>${esc(planError)}</p><button class="btn go" data-act="tab" data-to="fix">Check my settings</button>`;
    return;
  }
  if (enter) {
    view.classList.add('enter');
    clearTimeout(entering);
    entering = setTimeout(() => view.classList.remove('enter'), 1500);
    ringAt = 0;
  }
  const slid = $('.chips', view)?.scrollLeft;
  view.innerHTML = PAGES[tab]();
  if (slid && !enter && $('.chips', view)) $('.chips', view).scrollLeft = slid;
  tabs.innerHTML = Object.entries(TABS).map(([k, [name, svg]]) => `<button data-act="tab" data-to="${k}" ${k === tab ? 'aria-current="page"' : ''}>${svg}<span>${name}</span></button>`).join('');
  const ring = $('.ring .on', view);
  if (ring) {
    ringAt = Number(ring.dataset.to);
    ring.getBoundingClientRect(); // start from the old share, then move
    ring.style.strokeDashoffset = RING * (1 - ringAt);
  }
}

/** A few sparks from the thing just checked off. */
function burst(el, big = false) {
  if (still.matches || !el) return;
  const r = el.getBoundingClientRect();
  const home = sheet.open ? sheet : document.body;
  const colors = ['#ffb547', '#ff7a59', '#4cc38a', '#6aa8ff', '#ffe08e'];
  for (let i = 0; i < (big ? 44 : 16); i++) {
    const dot = document.createElement('i');
    dot.className = 'spark';
    dot.style.cssText = `left:${r.left + r.width / 2}px;top:${r.top + r.height / 2}px;background:${colors[i % 5]}`;
    home.append(dot);
    const turn = Math.random() * 2 * Math.PI;
    const far = (big ? 90 : 40) + Math.random() * (big ? 170 : 55);
    const [x, y] = [Math.cos(turn) * far, Math.sin(turn) * far - 26];
    dot.animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: `translate(${x}px,${y}px) scale(1) rotate(200deg)`, opacity: 1, offset: 0.55 }, { transform: `translate(${x * 1.1}px,${y + 70}px) scale(.3) rotate(340deg)`, opacity: 0 }],
      { duration: (big ? 1300 : 800) + Math.random() * 300, easing: 'cubic-bezier(.15,.7,.4,1)' }).finished.finally(() => dot.remove());
  }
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
function clear() {
  open = null;
  sheet.innerHTML = '';
  stopTimer();
}
function shut() {
  if (!sheet.open) return;
  sheet.close();
  clear();
}
// The close event arrives late, when another sheet may already be up.
sheet.addEventListener('close', () => { if (!sheet.open) clear(); });
sheet.addEventListener('click', (e) => { if (e.target === sheet) shut(); });

/** A word when the whole list is done. */
function cheer() {
  const w = wins();
  if (w.all && w.done === w.all) { burst($('.ring', view), true); toast('That was the last one. Good day.'); }
}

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
    workout: () => workoutSheet(find(id) ?? b),
    shift: () => shiftSheet(Number(id.split('-').at(-1))),
    event: () => { const cut = id.lastIndexOf('-'); return eventSheet(id.slice(0, cut), Number(id.slice(cut + 1))); },
  };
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
    dayShown = null;
    render(true);
    scrollTo(0, 0);
  },
  day: (d) => { dayShown = Number(d.day); render(); },
  close: shut,
  open: (d) => openBlock(d.id),
  toggle: (d, el) => {
    if (isDone(d.id)) { unmark(d.id); return; }
    burst(el);
    mark(d.id, d.short ? { short: true } : {});
    refresh();
    cheer();
  },
  tick: (d, el) => {
    const list = (S().ticks[awake().day] ??= {});
    if (list[d.id]) delete list[d.id]; else { list[d.id] = 1; burst(el); }
    judge();
    refresh();
    if (list[d.id]) cheer();
  },
  todo: (d, el) => {
    const x = S().todos.find((y) => y.id === d.id);
    x.doneAt = x.doneAt ? null : now();
    if (x.doneAt) burst(el);
    judge();
    refresh();
    if (x.doneAt) cheer();
  },
  untodo: (d) => { S().todos = S().todos.filter((x) => x.id !== d.id); judge(); render(); },
  weighin: () => show(() => paper('Weigh in', `${weighForm()}<p class="soft small" style="margin-top:10px">Two or three times a week is plenty, at the same point in your day.</p>`)),
  shirtsheet: () => show(() => paper('Shirt check', shirtPart())),

  chip: (d, el) => {
    const c = L.chips()[Number(d.i)];
    const items = Number(d.i) ? L.read(c.text).items : [{ ...(L.read(c.text).items[0] ?? { protein: 0, caffeine: false }), name: c.label, amount: '1 can', kcal: c.kcal, status: 'known' }];
    burst(el);
    logItems(items, c.text);
  },
  food: (d) => show(() => foodSheet(d.id)),
  yesterday: (d) => { const x = S().log.find((e) => e.id === d.id); if (x) x.at = dayOf(x.at) * DAY - 1; C.save(); shut(); render(); toast('Moved to yesterday'); },
  unfood: (d) => { L.remove(d.id); shut(); render(); toast('Removed'); },
  again: (d) => {
    const x = S().log.find((e) => e.id === d.id);
    shut();
    logItems([{ ...x, status: 'known' }], x.text);
  },
  guess: (d) => answerNew(Number(d.kcal), false),
  skipnew: () => { asking.shift(); shut(); if (asking.length) show(askSheet); },

  // Cut the day down to a glass of water and ten minutes of moving.
  rough: () => {
    const d = awake();
    const { b, kind } = gymToday(d);
    S().rough[d.day] = { at: now(), gym: kind === 'today' || kind === 'done' ? b.id : '' };
    C.save();
    render(true);
    scrollTo(0, 0);
  },
  roughoff: () => { delete S().rough[awake().day]; C.save(); render(true); scrollTo(0, 0); },
  small: (d, el) => {
    const r = S().rough[awake().day];
    r[d.what] = !r[d.what];
    if (r[d.what]) burst(el);
    judge();
    render();
  },
  shirt: (d, el) => {
    const v = Number(d.v);
    const first = S().shirt[0];
    burst(el);
    S().shirt.push({ day: dayOf(now()), v });
    judge();
    shut();
    render();
    toast(!first ? "That's your starting point" : v > first.v ? 'Better than when you started' : 'Noted. Next one in two weeks');
  },
  more: () => { const k = awake().day; S().water[k] = (S().water[k] ?? 0) + 1; C.save(); render(); if (S().water[k] === 8) toast('Eight cups. Goal met.'); },
  less: () => { const k = awake().day; S().water[k] = Math.max(0, (S().water[k] ?? 0) - 1); C.save(); render(); },

  shift: (d) => show(() => shiftSheet(Number(d.day))),
  hold: (d) => {
    const day = Number(d.day);
    const s = C.shiftOn(day);
    editShift(day, { start: s.start - day * DAY, end: s.end - day * DAY + Number(d.hours) * 60 });
  },
  dayoff: (d) => editShift(Number(d.day), { off: true }),
  usual: (d) => editShift(Number(d.day), null),
  event: (d) => show(() => eventSheet(undefined, d.day ? Number(d.day) : undefined)),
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
    if (isDone(d.id)) { unmark(d.id); return; }
    mark(d.id);
    shut();
    render();
    burst($('.ring', view), true);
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
// Read food as it is typed.
document.addEventListener('input', (e) => {
  if (e.target.form?.dataset.form !== 'food') return;
  typed = e.target.value;
  $('#read', view).innerHTML = preview();
});
document.addEventListener('change', (e) => {
  if (e.target.name !== 'repeat') return;
  $('[data-days]', e.target.form).hidden = !['work', 'off', 'daily'].includes(e.target.value);
  $('[data-hol]', e.target.form).hidden = e.target.value === 'once';
});
document.addEventListener('change', async (e) => {
  if (e.target.dataset?.file !== 'backup' || !e.target.files[0]) return;
  const data = await readBackup(e.target.files[0]);
  if (!data) { toast("That file isn't a ShiftFit backup"); return; }
  C.replaceAll({ ...C.adopt(data), startedAt: data.startedAt ?? now() });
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
    render(true);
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
  food: (form) => {
    const text = form.elements.text.value.trim();
    if (!text) { form.elements.text.focus(); return; }
    const { items, ask_drink: drink } = L.read(text);
    if (!items.length) { toast("I didn't catch a food in that"); return; }
    typed = '';
    document.activeElement?.blur();
    logItems(items, text);
    if (drink) toast('Added fries too. Had a drink with it?');
  },
  foodnew: (form, f) => {
    const n = Number(f.get('kcal'));
    if (!(n >= 0 && n < 8000) || f.get('kcal').trim() === '') { toast('Enter the calories as a number'); return; }
    answerNew(n, true);
  },
  foodedit: (form, f) => {
    const x = S().log.find((e) => e.id === form.dataset.id);
    const n = Number(f.get('kcal'));
    const p = Number(f.get('protein')) || 0;
    if (!(n >= 0 && n < 8000)) { toast('Enter the calories as a number'); return; }
    Object.assign(x, { kcal: n, protein: p });
    if (f.has('keep')) L.remember(x.name, n, p); else C.save();
    shut();
    render();
    toast(f.has('keep') ? "Saved. I'll use that from now on" : 'Saved');
  },
  todo: (form, f) => {
    const text = f.get('text').trim();
    if (!text) { form.elements.text.focus(); return; }
    S().todos.push({ id: `t${Date.now().toString(36)}`, text, doneAt: null });
    document.activeElement?.blur();
    C.save();
    render();
  },
  weigh: (form, f) => {
    const lb = Number(f.get('lb'));
    if (!(lb > 60 && lb < 800)) { toast('Enter your weight in pounds'); return; }
    const day = dayOf(now());
    S().weighIns = [...S().weighIns.filter((w) => w.day !== day), { day, lb }];
    const won = flags().filter((v) => lb <= v && !S().flags[v]);
    for (const v of won) S().flags[v] = day;
    judge();
    shut();
    refresh({ replan: true });
    if (won.length) { show(() => flagSheet(won.at(-1))); burst($('.trail', sheet), true); } else toast('Saved');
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
  if (document.hidden || !S().ready || sheet.open || typed || view.contains(document.activeElement?.closest?.('form'))) return;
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
    render(true);
  } catch (e) {
    view.innerHTML = `<h1>ShiftFit couldn't start</h1><p>${esc(e.message)}</p><p class="soft">Check your connection and open it again.</p>`;
  }
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
