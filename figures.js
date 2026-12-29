// Start and finish pictures for every exercise, drawn from joint positions.
// Canvas is 200 x 136 with the floor at y = 128.
//   h head, n neck, p hips, a/b near and far arm [elbow, hand],
//   l/m near and far leg [knee, foot]

const stand = (x = 100) => ({ h: [x + 2, 29], n: [x, 43], p: [x - 2, 79], l: [[x - 1, 103], [x - 2, 126]], m: [[x + 1, 103], [x + 1, 126]] });
const front = { front: 1, h: [100, 28], n: [100, 43], p: [100, 80], l: [[92, 103], [90, 126]], m: [[108, 103], [110, 126]] };
const onBack = { h: [36, 117], n: [48, 119], p: [90, 120], l: [[113, 97], [118, 126]], m: [[109, 98], [113, 126]] };

const BENCH = '<path class="prop" d="M70 98h92M80 100v27M152 100v27"/>';
const F = {
  chair_squat: {
    prop: '<path class="prop" d="M58 101h36M62 103v24M90 103v24"/>',
    a: { h: [94, 46], n: [88, 60], p: [80, 94], a: [[104, 70], [122, 66]], l: [[106, 97], [102, 126]], m: [[108, 99], [105, 126]] },
    b: { ...stand(103), a: [[114, 58], [131, 54]] },
  },
  bodyweight_squat: {
    a: { ...stand(), a: [[112, 58], [130, 54]] },
    b: { h: [103, 53], n: [94, 66], p: [76, 98], a: [[112, 70], [130, 66]], l: [[108, 101], [98, 126]], m: [[110, 103], [101, 126]] },
  },
  goblet_squat: {
    bell: 'v',
    a: { ...stand(), a: [[108, 64], [113, 52]] },
    b: { h: [102, 53], n: [93, 66], p: [76, 98], a: [[102, 86], [109, 74]], l: [[108, 101], [98, 126]], m: [[110, 103], [101, 126]] },
  },
  glute_bridge: {
    a: { ...onBack, a: [[62, 125], [80, 126]] },
    b: { ...onBack, p: [90, 104], a: [[62, 125], [80, 126]], l: [[117, 96], [118, 126]], m: [[113, 97], [113, 126]] },
  },
  dumbbell_bridge: {
    bell: 'h',
    a: { ...onBack, a: [[66, 110], [88, 110]] },
    b: { ...onBack, p: [90, 104], a: [[66, 104], [90, 94]], l: [[117, 96], [118, 126]], m: [[113, 97], [113, 126]] },
  },
  dumbbell_rdl: {
    bell: 'h',
    a: { ...stand(98), a: [[102, 63], [105, 82]] },
    b: { h: [121, 55], n: [108, 61], p: [76, 80], a: [[108, 82], [106, 102]], l: [[92, 103], [96, 126]], m: [[95, 104], [99, 126]] },
  },
  side_leg_raise: {
    a: { h: [34, 111], n: [47, 116], p: [92, 118], a: [[60, 122], [74, 126]], b: [[36, 125], [24, 121]], l: [[122, 117], [152, 118]], m: [[122, 122], [152, 124]] },
    b: { h: [34, 111], n: [47, 116], p: [92, 118], a: [[60, 122], [74, 126]], b: [[36, 125], [24, 121]], l: [[118, 101], [144, 84]], m: [[122, 122], [152, 124]] },
  },
  reverse_lunge: {
    a: { ...stand(), a: [[89, 60], [98, 76]] },
    b: { h: [102, 42], n: [100, 56], p: [98, 92], a: [[89, 73], [98, 89]], l: [[120, 101], [119, 126]], m: [[86, 121], [62, 124]] },
  },
  step_up: {
    bell: 'h', prop: '<path class="solid" d="M106 110h46v18h-46z"/>',
    a: { h: [101, 30], n: [97, 44], p: [92, 80], a: [[95, 64], [96, 84]], l: [[115, 87], [118, 109]], m: [[90, 104], [88, 126]] },
    b: { h: [124, 14], n: [122, 27], p: [120, 62], a: [[121, 47], [122, 67]], l: [[121, 86], [119, 109]], m: [[122, 86], [124, 109]] },
  },
  incline_push_up: {
    prop: '<path class="solid" d="M134 86h34v42h-34z"/>',
    a: { h: [129, 53], n: [117, 62], p: [84, 93], a: [[127, 74], [139, 85]], l: [[65, 110], [46, 126]], m: [[66, 111], [48, 126]] },
    b: { h: [138, 68], n: [125, 75], p: [87, 100], a: [[117, 92], [139, 85]], l: [[66, 114], [46, 126]], m: [[67, 115], [48, 126]] },
  },
  push_up: {
    a: { h: [141, 80], n: [128, 86], p: [90, 102], a: [[129, 107], [130, 126]], l: [[63, 113], [36, 125]], m: [[64, 114], [38, 126]] },
    b: { h: [142, 105], n: [128, 109], p: [90, 115], a: [[112, 104], [130, 126]], l: [[63, 120], [36, 125]], m: [[64, 121], [38, 126]] },
  },
  floor_press: {
    bell: 'e',
    a: { ...onBack, a: [[52, 98], [52, 78]] },
    b: { ...onBack, a: [[62, 122], [60, 102]] },
  },
  bench_press: {
    bell: 'bar', prop: '<path class="prop" d="M26 104h82M36 106v21M98 106v21"/>',
    a: { h: [36, 95], n: [49, 97], p: [92, 98], a: [[53, 77], [53, 56]], l: [[118, 102], [118, 126]], m: [[114, 103], [113, 126]] },
    b: { h: [36, 95], n: [49, 97], p: [92, 98], a: [[68, 100], [62, 81]], l: [[118, 102], [118, 126]], m: [[114, 103], [113, 126]] },
  },
  wall_slide: {
    prop: '<path class="wall" d="M52 4h96v124H52z"/>',
    a: { ...front, a: [[74, 52], [74, 32]], b: [[126, 52], [126, 32]] },
    b: { ...front, a: [[80, 30], [87, 11]], b: [[120, 30], [113, 11]] },
  },
  lateral_raise: {
    bell: 'e',
    a: { ...front, a: [[84, 63], [82, 82]], b: [[116, 63], [118, 82]] },
    b: { ...front, a: [[70, 47], [50, 45]], b: [[130, 47], [150, 45]] },
  },
  half_kneeling_press: {
    bell: 'h',
    a: { h: [102, 40], n: [99, 54], p: [97, 90], a: [[108, 71], [111, 52]], l: [[121, 98], [121, 126]], m: [[94, 121], [70, 125]] },
    b: { h: [102, 40], n: [99, 54], p: [97, 90], a: [[104, 34], [104, 14]], l: [[121, 98], [121, 126]], m: [[94, 121], [70, 125]] },
  },
  shoulder_squeeze: {
    a: { ...stand(), a: [[106, 63], [125, 62]] },
    b: { ...stand(), a: [[82, 60], [101, 63]] },
  },
  one_arm_row: {
    bell: 'h', prop: BENCH,
    a: { h: [138, 65], n: [125, 71], p: [84, 78], a: [[123, 92], [121, 112]], b: [[130, 84], [132, 97]], l: [[82, 102], [80, 126]], m: [[104, 95], [78, 95]] },
    b: { h: [138, 65], n: [125, 71], p: [84, 78], a: [[104, 64], [102, 84]], b: [[130, 84], [132, 97]], l: [[82, 102], [80, 126]], m: [[104, 95], [78, 95]] },
  },
  dead_bug: {
    a: { ...onBack, a: [[50, 98], [50, 78]], b: [[56, 98], [56, 78]], l: [[92, 95], [116, 94]], m: [[97, 96], [121, 96]] },
    b: { ...onBack, a: [[30, 107], [12, 102]], b: [[56, 98], [56, 78]], l: [[118, 113], [146, 117]], m: [[97, 96], [121, 96]] },
  },
  bird_dog: {
    a: { h: [140, 81], n: [126, 87], p: [84, 92], a: [[127, 107], [127, 126]], b: [[123, 107], [122, 126]], l: [[84, 121], [58, 124]], m: [[88, 121], [62, 125]] },
    b: { h: [140, 81], n: [126, 87], p: [84, 92], a: [[146, 83], [166, 78]], b: [[123, 107], [122, 126]], l: [[56, 90], [30, 84]], m: [[88, 121], [62, 125]] },
  },
  plank: {
    a: { h: [141, 93], n: [128, 99], p: [88, 106], a: [[128, 125], [148, 125]], l: [[62, 114], [36, 124]], m: [[63, 115], [38, 125]] },
  },
  side_plank: {
    a: { h: [45, 88], n: [57, 96], p: [94, 121], a: [[76, 98], [90, 114]], b: [[58, 125], [78, 126]], l: [[126, 124], [152, 125]], m: [[126, 125], [152, 126]] },
    b: { h: [45, 79], n: [57, 87], p: [92, 105], a: [[76, 82], [90, 98]], b: [[58, 125], [78, 126]], l: [[126, 123], [152, 125]], m: [[126, 124], [152, 126]] },
  },
  dumbbell_curl: {
    bell: 'h',
    a: { ...stand(), a: [[99, 63], [103, 83]] },
    b: { ...stand(), a: [[99, 63], [114, 48]] },
  },
  triceps_pushdown: {
    cable: [132, 10], prop: '<path class="prop" d="M150 128V8h-20M140 128h20"/>',
    a: { ...stand(), a: [[99, 63], [117, 54]] },
    b: { ...stand(), a: [[99, 63], [110, 82]] },
  },
  brisk_walk: {
    a: { h: [104, 28], n: [101, 42], p: [99, 78], a: [[90, 61], [98, 77]], b: [[111, 60], [124, 50]], l: [[112, 101], [121, 125]], m: [[94, 103], [76, 122]] },
    b: { h: [104, 28], n: [101, 42], p: [99, 78], a: [[111, 60], [124, 50]], b: [[90, 61], [98, 77]], l: [[94, 103], [76, 122]], m: [[112, 101], [121, 125]] },
  },
  incline_walk: {
    prop: '<path class="prop" d="M44 128l112-22M150 107l8-56M158 51h-16"/>',
    a: { h: [104, 19], n: [100, 33], p: [96, 69], a: [[89, 52], [97, 67]], b: [[110, 51], [122, 42]], l: [[111, 91], [118, 111]], m: [[90, 94], [73, 118]] },
    b: { h: [104, 19], n: [100, 33], p: [96, 69], a: [[110, 51], [122, 42]], b: [[89, 52], [97, 67]], l: [[90, 94], [73, 118]], m: [[111, 91], [118, 111]] },
  },
  bike: {
    prop: '<circle class="prop" cx="140" cy="106" r="19"/><path class="prop" d="M84 83h16M92 84l12 27h36M140 106l-6-44h-10M74 128h84"/>',
    a: { h: [116, 34], n: [108, 47], p: [92, 79], a: [[118, 62], [130, 62]], l: [[117, 88], [110, 119]], m: [[114, 80], [102, 101]] },
    b: { h: [116, 34], n: [108, 47], p: [92, 79], a: [[118, 62], [130, 62]], l: [[114, 80], [102, 101]], m: [[117, 88], [110, 119]] },
  },
};

const pt = (p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;

function weight(kind, hand) {
  const [x, y] = hand;
  if (kind === 'h') return `<path class="iron" d="M${x - 9} ${y}h18"/><path class="iron fat" d="M${x - 9} ${y - 4}v8M${x + 9} ${y - 4}v8"/>`;
  if (kind === 'v') return `<path class="iron" d="M${x} ${y - 8}v16"/><path class="iron fat" d="M${x - 4} ${y - 8}h8M${x - 4} ${y + 8}h8"/>`;
  if (kind === 'e') return `<circle class="plate" cx="${x}" cy="${y}" r="6.5"/>`;
  if (kind === 'bar') return `<circle class="plate" cx="${x}" cy="${y}" r="13"/><circle class="hub" cx="${x}" cy="${y}" r="3.5"/>`;
  return '';
}

function draw(f, q) {
  const w = q.front ? 12 : 0;
  const s = q.front ? 6 : 0;
  const limb = (from, j, cls) => `<path class="${cls}" d="M${pt(from)}L${pt(j[0])}L${pt(j[1])}"/>`;
  const foot = (j, cls) => (q.front || Math.abs(j[1][1] - j[0][1]) < 9 ? '' : `<path class="${cls}" d="M${pt(j[1])}h8"/>`);
  const left = [q.n[0] - w, q.n[1] + 3];
  const right = [q.n[0] + w, q.n[1] + 3];
  const farClass = q.front ? 'near' : 'far';
  let out = '';
  if (q.b) out += limb(right, q.b, farClass);
  out += limb([q.p[0] + s, q.p[1]], q.m, farClass) + foot(q.m, farClass);
  if (q.front) out += `<path class="torso" d="M${pt(left)}L${pt(right)}L${pt([q.p[0] + 5, q.p[1]])}L${pt([q.p[0] - 5, q.p[1]])}Z"/>`;
  else out += `<path class="torso" d="M${pt([q.n[0], q.n[1] + 3])}L${pt(q.p)}"/>`;
  out += limb([q.p[0] - s, q.p[1]], q.l, 'near') + foot(q.l, 'near');
  out += `<circle class="head" cx="${q.h[0]}" cy="${q.h[1]}" r="9"/>`;
  if (f.cable) out += `<path class="cable" d="M${pt(f.cable)}L${pt(q.a[1])}"/>`;
  if (f.bell) out += weight(f.bell, q.a[1]);
  if (f.bell && q.front && q.b) out += weight(f.bell, q.b[1]);
  out += limb(left, q.a, 'gap') + limb(left, q.a, 'near');
  if (f.bell === 'h' || f.bell === 'v') out += weight(f.bell, q.a[1]);
  return out;
}

const mix = (a, b, t) => (typeof a === 'number' ? a + (b - a) * t : a.map((v, i) => mix(v, b[i], t)));
function between(a, b, t) {
  const q = { front: a.front };
  for (const k of ['h', 'n', 'p', 'a', 'b', 'l', 'm']) if (a[k]) q[k] = mix(a[k], b[k], t);
  return q;
}

const wrap = (f, inner, label) => `<svg viewBox="0 0 200 136" role="img" aria-label="${label}" class="fig">
  ${f.prop || ''}<path class="floor" d="M8 129h184"/><g>${inner}</g></svg>`;

/** The finish position on its own, for a list. */
export const thumb = (id) => (F[id] ? wrap(F[id], draw(F[id], F[id].b ?? F[id].a), '') : '');
export const hasFigure = (id) => id in F;
export const figureIds = () => Object.keys(F);

/** Start and finish pictures side by side, or one picture for a hold. */
export function poses(id, name) {
  const f = F[id];
  if (!f) return '';
  if (!f.b) return `<div class="poses one"><figure>${wrap(f, draw(f, f.a), `${name}, hold this position`)}<figcaption>Hold</figcaption></figure></div>`;
  return `<div class="poses" data-fig="${id}">
    <figure>${wrap(f, draw(f, f.a), `${name}, start position`)}<figcaption>Start</figcaption></figure>
    <figure>${wrap(f, draw(f, f.b), `${name}, finish position`)}<figcaption>Finish</figcaption></figure></div>`;
}

/** Morph a figure back and forth until it leaves the page or `stop` is called. */
export function animate(id, el) {
  const f = F[id];
  if (!f || !f.b) return () => {};
  el.className = 'poses one';
  el.innerHTML = `<figure>${wrap(f, draw(f, f.a), 'Exercise in motion')}<figcaption>Down and up counts as one rep</figcaption></figure>`;
  const g = el.querySelector('g');
  let on = true;
  const begin = performance.now();
  const frame = (now) => {
    if (!on || !g.isConnected) return;
    const phase = ((now - begin) / 2800) % 1;
    const t = 0.5 - 0.5 * Math.cos(phase * 2 * Math.PI);
    g.innerHTML = draw(f, between(f.a, f.b, t));
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return () => { on = false; };
}
