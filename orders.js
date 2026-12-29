// Lighter takeout picks. Calories and protein are rounded estimates for the
// standard item without sauces, fries or a drink. Menus change.
export const ORDERS = [
  { place: "Chick-fil-A", name: 'Grilled nuggets (12) and a fruit cup', kcal: 260, protein: 38, tags: ['poultry', 'dairy'] },
  { place: "Chick-fil-A", name: 'Grilled chicken sandwich', kcal: 390, protein: 28, tags: ['poultry', 'gluten', 'dairy', 'soy'] },
  { place: "Chick-fil-A", name: 'Egg White Grill', kcal: 300, protein: 27, tags: ['poultry', 'egg', 'dairy', 'gluten', 'soy'], early: true },
  { place: "McDonald's", name: 'Egg McMuffin', kcal: 310, protein: 17, tags: ['egg', 'pork', 'dairy', 'gluten', 'soy'], early: true },
  { place: "McDonald's", name: 'McDouble, no side', kcal: 390, protein: 22, tags: ['beef', 'dairy', 'gluten', 'soy'] },
  { place: "Wendy's", name: 'Large chili', kcal: 340, protein: 22, tags: ['beef', 'soy'] },
  { place: "Wendy's", name: 'Small chili and a Jr. Hamburger', kcal: 490, protein: 29, tags: ['beef', 'gluten', 'soy', 'dairy'] },
  { place: 'Chipotle', name: 'Chicken bowl: beans, fajita veggies, salsa, lettuce, no rice', kcal: 370, protein: 41, tags: ['poultry'] },
  { place: 'Chipotle', name: 'Chicken bowl: light rice, beans, fajita veggies, salsa', kcal: 470, protein: 43, tags: ['poultry'] },
  { place: 'Chipotle', name: 'Veggie bowl: light rice, both beans, fajita veggies, salsa', kcal: 410, protein: 19, tags: [] },
  { place: 'Taco Bell', name: 'Two chicken soft tacos', kcal: 330, protein: 24, tags: ['poultry', 'gluten', 'dairy', 'soy'] },
  { place: 'Subway', name: '6-inch turkey, extra veggies, mustard', kcal: 280, protein: 19, tags: ['poultry', 'gluten', 'soy'] },
  { place: 'Panda Express', name: 'Grilled teriyaki chicken with super greens', kcal: 400, protein: 38, tags: ['poultry', 'soy', 'gluten'] },
  { place: 'Popeyes', name: 'Blackened tenders (3) and green beans', kcal: 230, protein: 28, tags: ['poultry', 'pork'] },
  { place: 'Starbucks', name: 'Turkey bacon and egg white sandwich', kcal: 230, protein: 17, tags: ['poultry', 'egg', 'dairy', 'gluten', 'soy'], early: true },
  { place: 'Any pizza place', name: 'Two slices of thin crust and a side salad', kcal: 470, protein: 20, tags: ['dairy', 'gluten'] },
  { place: 'Any gas station', name: 'Protein shake and a banana', kcal: 270, protein: 31, tags: ['dairy', 'soy'], early: true },
  { place: 'Any gas station', name: 'Greek yogurt cup and a small bag of almonds', kcal: 290, protein: 18, tags: ['dairy', 'nuts'], early: true },
  { place: 'Any gas station', name: 'Beef jerky (1.5 oz) and an apple', kcal: 210, protein: 15, tags: ['beef', 'soy', 'gluten'] },
  { place: 'Any gas station', name: 'Two boiled eggs and a cheese stick', kcal: 220, protein: 19, tags: ['egg', 'dairy'], early: true },
];

const MEAT = ['beef', 'pork', 'poultry', 'fish', 'shellfish'];

/** Closest matches to a calorie budget, skipping anything the person avoids. */
export function picksFor(kcal, { avoid = [], vegetarian = false, morning = false } = {}) {
  return ORDERS
    .filter((o) => !o.tags.some((t) => avoid.includes(t) || (vegetarian && MEAT.includes(t))))
    .map((o) => ({ ...o, off: Math.abs(o.kcal - kcal) - (morning && o.early ? 80 : 0) }))
    .sort((a, b) => a.off - b.off);
}
