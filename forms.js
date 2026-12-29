// Setup steps, reused as the settings pages.
import { ROTATIONS, dayToInput, inputToDay, inputToMin, minToInput } from './core.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const get = (o, path) => path.split('.').reduce((v, k) => v?.[k], o);
const set = (o, path, value) => {
  const keys = path.split('.');
  const last = keys.pop();
  keys.reduce((v, k) => v[k], o)[last] = value;
};

const input = (d, path, label, { type = 'text', kind = type, help = '', extra = '' } = {}) => {
  let v = get(d, path);
  if (kind === 'time') v = v == null ? '' : minToInput(v);
  if (kind === 'date') v = v == null ? '' : dayToInput(v);
  return `<label class="field"><span>${label}</span><input type="${type}" data-bind="${path}" data-kind="${kind}" value="${esc(v)}" ${extra}>${help ? `<small>${help}</small>` : ''}</label>`;
};
const number = (d, path, label, o = {}) => input(d, path, label, { ...o, type: 'text', kind: 'number', extra: `inputmode="decimal" autocomplete="off" ${o.extra || ''}` });
const lines = (d, path, label, help, rows = 6) => `<label class="field"><span>${label}</span><textarea data-bind="${path}" data-kind="lines" rows="${rows}" autocapitalize="off" autocorrect="off" spellcheck="false">${esc((get(d, path) ?? []).join('\n'))}</textarea><small>${help}</small></label>`;
const pick = (d, path, label, options, help = '') => `<fieldset><legend>${label}</legend><div class="picks">${options.map(([v, name]) =>
  `<label><input type="radio" name="${path}" data-bind="${path}" data-kind="pick" value="${v}" ${String(get(d, path)) === String(v) ? 'checked' : ''}><span>${name}</span></label>`).join('')}</div>${help ? `<small>${help}</small>` : ''}</fieldset>`;
const many = (d, path, label, options, help = '') => `<fieldset><legend>${label}</legend><div class="picks">${options.map(([v, name]) =>
  `<label><input type="checkbox" data-bind="${path}" data-kind="many" value="${v}" ${get(d, path).includes(v) ? 'checked' : ''}><span>${name}</span></label>`).join('')}</div>${help ? `<small>${help}</small>` : ''}</fieldset>`;
const toggle = (d, path, label, help = '') => `<label class="switch"><span>${label}${help ? `<br><span class="soft small">${help}</span>` : ''}</span><input type="checkbox" role="switch" data-bind="${path}" data-kind="bool" ${get(d, path) ? 'checked' : ''}></label>`;

export const STEPS = {
  about: {
    title: 'About you',
    lead: 'This sets your calories and protein. It stays on this phone.',
    html: (d) => `
      <div class="two">${number(d, 'me.ft', 'Height, feet')}${number(d, 'me.inch', 'Inches')}</div>
      <div class="two">${number(d, 'me.lb', 'Weight, lb')}${number(d, 'me.goalLb', 'Goal weight, lb')}</div>
      ${number(d, 'me.age', 'Age')}
      ${pick(d, 'me.sex', 'Sex for the calorie formula', [['male', 'Male'], ['female', 'Female'], ['unspecified', 'Use an average']])}
      ${pick(d, 'me.goal', 'Goal', [['lose', 'Lose fat, build muscle'], ['maintain', 'Stay the same'], ['gain', 'Gain muscle']])}`,
    check: (d) => {
      const m = d.me;
      if (!Number(m.ft) || !Number(m.lb) || !Number(m.age)) return 'Fill in your height, weight and age to continue.';
      if (m.goalLb && !Number(m.goalLb)) return 'Enter your goal weight as a number.';
      return '';
    },
  },
  work: {
    title: 'Your shifts',
    lead: 'Gym and sleep get planned around these. You can change any single shift later.',
    html: (d) => `
      <label class="field"><span>Rotation</span><select data-bind="rotation.type" data-kind="text">${Object.entries(ROTATIONS).map(([k, r]) => `<option value="${k}" ${d.rotation.type === k ? 'selected' : ''}>${r.name}</option>`).join('')}</select></label>
      <div class="two">${input(d, 'rotation.start', 'Shift starts', { type: 'time' })}${input(d, 'rotation.end', 'Shift ends', { type: 'time' })}</div>
      ${input(d, 'rotation.first', 'First day of the rotation', { type: 'date', help: 'For Panama 2-2-3, pick the Monday of the week you work Monday and Tuesday.' })}
      <div class="two">${number(d, 'me.commute', 'Drive to work, minutes')}${number(d, 'me.early', 'Minutes early you get there')}</div>
      ${number(d, 'me.ready', 'Minutes from waking up to leaving', { help: 'Shower included.' })}
      <div class="two">${number(d, 'me.sleepHours', 'Sleep goal, hours')}${input(d, 'me.bedtime', 'Bedtime on days off', { type: 'time' })}</div>`,
    check: (d) => {
      if (d.rotation.first == null || d.rotation.start == null || d.rotation.end == null) return 'Fill in the shift times and the first day.';
      return ['commute', 'early', 'ready'].every((k) => Number(d.me[k]) >= 0) ? '' : 'Use plain numbers for the minutes.';
    },
  },
  gym: {
    title: 'Your gym',
    lead: 'Workouts only use what you have.',
    html: (d) => `
      ${pick(d, 'me.gymHome', 'Where is it?', [['true', 'Where I live'], ['false', 'Somewhere else']])}
      <div class="two">${number(d, 'me.gymTravel', 'Minutes to get there')}<div data-show="me.gymHome" ${d.me.gymHome ? '' : 'hidden'}>${number(d, 'me.change', 'Minutes to change')}</div></div>
      ${many(d, 'me.gear', 'What does it have?', [['dumbbells', 'Dumbbells'], ['bench', 'Barbell bench press'], ['arm_machine', 'Cable or arm machine'], ['treadmill', 'Treadmill'], ['bike', 'Bike']])}
      ${pick(d, 'me.workouts', 'Workouts a week', [2, 3, 4, 5].map((n) => [n, n]))}
      ${pick(d, 'me.experience', 'Lifting experience', [['beginner', 'New to it'], ['intermediate', 'Some'], ['advanced', 'A lot']])}
      ${toggle(d, 'me.afterShift', 'Train right after night shifts', 'Home, change, go. Only booked when 7 hours of sleep still fit.')}
      ${toggle(d, 'me.walks', 'Plan walks on days off', 'Any time before dark.')}
      <div data-show="me.walks" ${d.me.walks ? '' : 'hidden'}>${input(d, 'me.walkPlace', 'Where do you like to walk?', { extra: 'placeholder="Optional"' })}<div class="two">${number(d, 'me.walkMinutes', 'Minutes walking')}${number(d, 'me.walkTravel', 'Minutes to get there')}</div></div>
      ${many(d, 'me.limits', 'Go easy on', [['back', 'Back'], ['knees', 'Knees'], ['shoulders', 'Shoulders']], 'Leaves out exercises that load that area.')}`,
    check: () => '',
  },
  food: {
    title: 'Food and drinks',
    lead: 'No meal plan. You type what you had, and it counts down from your calories for the day, midnight to midnight.',
    html: (d) => `
      <div class="two">${input(d, 'me.soda', 'Your drink')}${number(d, 'me.sodaKcal', 'Calories in one', { help: 'Use 0 for Zero.' })}</div>
      ${lines(d, 'me.quick', 'One-tap foods', 'One per line, the way you would say it.')}
      ${lines(d, 'me.places', 'Places you order from', 'One per line, for local spots. Then "wings from the corner bar" only counts the wings.', 3)}`,
    check: (d) => (Number(d.me.sodaKcal) >= 0 ? '' : 'Use a plain number for the calories in your drink.'),
  },
  why: {
    title: 'Your reasons',
    lead: 'In your own words. One shows up on your Today screen, and they never leave this phone.',
    html: (d) => ['The big one', 'Another', 'One more'].map((n, i) => input(d, `me.why.${i}`, n, { extra: `maxlength="90" ${i ? 'placeholder="Optional"' : 'placeholder="Feel good in my clothes"'}` })).join(''),
    check: () => '',
  },
  health: {
    title: 'Health settings',
    lead: 'Turn on what applies. These change the plan, stay on this phone, and never replace advice from your prescriber or pharmacist.',
    html: (d) => `
      ${toggle(d, 'me.effort', 'I take a medicine that slows my heart rate', 'Beta blockers do. Workouts go by effort, with longer warm-ups and cool-downs.')}
      ${toggle(d, 'me.small', 'I take a medicine that lowers my appetite', 'GLP-1 medicines do. Your calories come down more slowly on these dates.')}
      <div class="two" data-show="me.small" ${d.me.small ? '' : 'hidden'}>${input(d, 'me.smallFrom', 'First day', { type: 'date' })}${input(d, 'me.smallUntil', 'Last day', { type: 'date' })}</div>
      ${toggle(d, 'me.cannabis', 'I use cannabis', 'Adds a reminder to save it for after the gym.')}`,
    check: (d) => {
      const m = d.me;
      if (m.small && (m.smallFrom == null || m.smallUntil == null)) return 'Pick the first and last day.';
      return m.small && m.smallUntil < m.smallFrom ? 'The last day is before the first day.' : '';
    },
  },
};
export const ORDER = Object.keys(STEPS);

/** Copy one changed control into the draft. */
export function bind(draft, el) {
  const { bind: path, kind } = el.dataset;
  let v = el.value;
  if (kind === 'number') v = v.trim();
  if (kind === 'time') v = inputToMin(v);
  if (kind === 'date') v = inputToDay(v);
  if (kind === 'lines') v = v.split('\n').map((x) => x.trim()).filter(Boolean);
  if (kind === 'bool') v = el.checked;
  if (kind === 'pick' && (v === 'true' || v === 'false')) v = v === 'true';
  if (kind === 'many') {
    const list = new Set(get(draft, path));
    if (el.checked) list.add(v); else list.delete(v);
    v = [...list];
  }
  set(draft, path, v);
  const box = document.querySelector(`[data-show="${path}"]`);
  if (box) box.hidden = !v;
}
