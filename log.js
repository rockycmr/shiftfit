// What you ate, and what is left of the day.
import * as C from './core.js';

/** Everything logged on one date, midnight to midnight. */
export const entries = (day) => C.S.log.filter((x) => C.dayOf(x.at) === day).sort((a, b) => a.at - b.at);

/** What was eaten on a date, today unless told otherwise, and what is left. */
export function tally(targets, day = C.dayOf(C.now())) {
  const list = entries(day);
  const sum = (k) => list.reduce((n, x) => n + x[k], 0);
  const had = sum('kcal');
  return { kcal: targets.kcal, protein: Math.round(targets.protein_g), list, had, ate: sum('protein'), left: targets.kcal - had };
}

const seen = new Map();
/** The same reading for the same words, until your own foods change. */
export function read(text) {
  const key = `${C.S.custom.length}|${C.S.custom.at(-1)?.kcal ?? ''}|${text}`;
  if (!seen.has(key)) {
    if (seen.size > 300) seen.clear();
    seen.set(key, C.readFood(text));
  }
  return seen.get(key);
}
const total = (items) => items.reduce((n, x) => n + x.kcal, 0);

let last = 0;
export function add(item, text) {
  const at = C.now();
  last = Math.max(last + 1, Date.now());
  const x = { id: `f${last.toString(36)}`, at, text, name: item.name, amount: item.amount, kcal: Math.round(item.kcal), protein: Math.round(item.protein) };
  C.S.log.push(x);
  C.save();
  return x;
}
export function remove(id) {
  C.S.log = C.S.log.filter((x) => x.id !== id);
  C.save();
}

/** Keep the calories someone set, for the next time they type it. */
export function remember(name, kcal, protein) {
  const same = (x) => x.name.toLowerCase() === name.toLowerCase();
  C.S.custom = [...C.S.custom.filter((x) => !same(x)), { name, kcal, protein }];
  seen.clear();
  C.save();
}

/** One-tap foods: your drink, then your list, then what you log most. */
export function chips() {
  const m = C.S.me;
  const often = new Map();
  for (const x of C.S.log.slice(-120)) often.set(x.name, (often.get(x.name) ?? 0) + 1);
  const recent = [...often].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).map(([name]) => name);
  const out = [{ text: m.soda, label: m.soda, kcal: Number(m.sodaKcal), drink: true }];
  for (const text of [...m.quick, ...recent]) {
    const { items } = read(text);
    const kcal = total(items);
    const label = items.map((x) => x.name).join(' + ');
    if (kcal && !out.some((c) => c.label === label)) out.push({ text, label, kcal, drink: items.every((x) => x.drink_oz) });
  }
  return out.slice(0, 14);
}

const cans = (n, name) => `${n} ${name}${n === 1 || name.endsWith('s') ? '' : 's'}`;
const withA = (name) => (/s$|^\d/.test(name) ? name : `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`);

/** What is left, in things you actually have. */
export function fits(left, turn = 0) {
  const { soda, sodaKcal } = C.S.me;
  const each = Number(sodaKcal);
  const n = each ? Math.floor(left / each) : 0;
  const foods = chips().filter((c) => !c.drink && c.kcal <= left);
  const food = foods.length ? foods[turn % foods.length] : null;
  const parts = [];
  if (n) parts.push(cans(n, soda));
  if (food) {
    const more = each ? Math.floor((left - food.kcal) / each) : 0;
    parts.push(more ? `${withA(food.label)} and ${cans(more, soda)}` : withA(food.label));
  }
  return parts.length ? `That's ${parts.join(', or ')}.` : '';
}
