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
    lead: 'Everything else gets planned around these. You can change any single shift later.',
    html: (d) => `
      <label class="field"><span>Rotation</span><select data-bind="rotation.type" data-kind="text">${Object.entries(ROTATIONS).map(([k, r]) => `<option value="${k}" ${d.rotation.type === k ? 'selected' : ''}>${r.name}</option>`).join('')}</select></label>
      <div class="two">${input(d, 'rotation.start', 'Shift starts', { type: 'time' })}${input(d, 'rotation.end', 'Shift ends', { type: 'time' })}</div>
      ${input(d, 'rotation.first', 'First day of the rotation', { type: 'date', help: 'For Panama 2-2-3, pick the Monday of the week you work Monday and Tuesday.' })}
      ${number(d, 'me.commute', 'Drive to work, minutes', { help: 'Use a slower-than-usual day.' })}
      <div class="two">${number(d, 'me.sleepHours', 'Sleep goal, hours')}${input(d, 'me.bedtime', 'Bedtime on days off', { type: 'time' })}</div>`,
    check: (d) => {
      if (d.rotation.first == null || d.rotation.start == null || d.rotation.end == null) return 'Fill in the shift times and the first day.';
      return Number.isFinite(Number(d.me.commute)) ? '' : 'Enter your drive in minutes.';
    },
  },
  gym: {
    title: 'Your gym',
    lead: 'Workouts only use what you have.',
    html: (d) => `
      ${pick(d, 'me.gymHome', 'Where is it?', [['true', 'Where I live'], ['false', 'Somewhere else']])}
      ${number(d, 'me.gymTravel', 'Minutes to get there')}
      ${many(d, 'me.gear', 'What does it have?', [['dumbbells', 'Dumbbells'], ['bench', 'Barbell bench press'], ['arm_machine', 'Cable or arm machine'], ['treadmill', 'Treadmill'], ['bike', 'Bike']])}
      ${pick(d, 'me.workouts', 'Workouts a week', [2, 3, 4, 5].map((n) => [n, n]))}
      ${pick(d, 'me.experience', 'Lifting experience', [['beginner', 'New to it'], ['intermediate', 'Some'], ['advanced', 'A lot']])}
      ${toggle(d, 'me.afterShift', 'Train right after night shifts', 'Before you sit down. Only booked when 7 hours of sleep still fit.')}
      ${toggle(d, 'me.walks', 'Plan walks on days off', 'In daylight, around your errands.')}
      <div data-show="me.walks" ${d.me.walks ? '' : 'hidden'}>${input(d, 'me.walkPlace', 'Where do you like to walk?', { extra: 'placeholder="Optional"' })}<div class="two">${number(d, 'me.walkMinutes', 'Minutes walking')}${number(d, 'me.walkTravel', 'Minutes to get there')}</div></div>
      ${many(d, 'me.limits', 'Go easy on', [['back', 'Back'], ['knees', 'Knees'], ['shoulders', 'Shoulders']], 'Leaves out exercises that load that area.')}`,
    check: () => '',
  },
  food: {
    title: 'Food and drinks',
    lead: 'These shape your meals and grocery list.',
    html: (d) => `
      ${many(d, 'me.avoid', 'Never include', [['dairy', 'Dairy'], ['egg', 'Eggs'], ['fish', 'Fish'], ['shellfish', 'Shellfish'], ['nuts', 'Nuts'], ['gluten', 'Gluten'], ['soy', 'Soy'], ['sesame', 'Sesame'], ['pork', 'Pork'], ['beef', 'Beef'], ['poultry', 'Poultry']])}
      ${toggle(d, 'me.vegetarian', 'Vegetarian')}
      <div class="two">${input(d, 'me.soda', 'Your soda')}${number(d, 'me.sodaKcal', 'Calories in one', { help: 'Use 0 for Zero.' })}</div>
      <div class="two">${number(d, 'me.sodasWork', 'On work days')}${number(d, 'me.sodasOff', 'On days off')}</div>
      <p class="soft small">These come out of your daily calories, so you can keep them.</p>
      ${toggle(d, 'me.snack', 'Plan a late snack', 'Filling, portioned and already counted, for when the munchies hit.')}
      <div class="two">${input(d, 'me.store', 'Weekly store')}${number(d, 'me.storeMinutes', 'Drive there, minutes')}</div>
      ${input(d, 'me.topUp', 'Store for quick top-ups', { extra: 'placeholder="Optional"' })}`,
    check: (d) => (['sodasWork', 'sodasOff', 'sodaKcal', 'storeMinutes'].every((k) => Number(d.me[k]) >= 0) ? '' : 'Use plain numbers for drinks and minutes.'),
  },
  health: {
    title: 'Health settings',
    lead: 'Turn on what applies. These change the plan, stay on this phone, and never replace advice from your prescriber or pharmacist.',
    html: (d) => `
      ${toggle(d, 'me.effort', 'I take a medicine that slows my heart rate', 'Beta blockers do. Workouts go by effort, with longer warm-ups and cool-downs.')}
      ${toggle(d, 'me.small', 'I take a medicine that lowers my appetite', 'GLP-1 medicines do. Meals get smaller and protein comes first, with a gentler deficit.')}
      <div class="two" data-show="me.small" ${d.me.small ? '' : 'hidden'}>${input(d, 'me.smallFrom', 'First day', { type: 'date' })}${input(d, 'me.smallUntil', 'Last day', { type: 'date' })}</div>
      ${toggle(d, 'me.cannabis', 'I use cannabis', 'Adds the late snack and a reminder to keep it after the gym and your meal.')}`,
    check: (d) => {
      const m = d.me;
      if (m.small && (m.smallFrom == null || m.smallUntil == null)) return 'Pick the first and last day for smaller meals.';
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
