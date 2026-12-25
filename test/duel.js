// Duel simulé : conseils de l'appli contre des joueurs « à l'instinct ».
// Les taux de réussite réels ne sont pas publics : on teste 3 mondes hypothétiques.
const E = require('../src/engine.js');
const ITEMS = {
  'Taille-Haie': [['Vitalité', 41, 50], ['Puissance', 16, 20], ['Dommages Terre', 7, 10], ['Dommages Eau', 7, 10], ['Dommages Air', 7, 10]],
  'Amulette PO': [['Vitalité', 150, 200], ['Force', 30, 40], ['Sagesse', 15, 20], ['% Critique', 2, 4], ['Portée', 1, 1]],
};
// 3e valeur : à quel point une grosse rune passe moins bien (0 = pas du tout)
const WORLDS = {}; for (const [n, a, b] of [['facile', .6, .4], ['moyen', .45, .45]]) for (const z of [0, .2, .4]) WORLDS[n + ' z' + z] = [a, b, z]; // [critique, passage normal] item à moitié plein
const PRICE = Object.fromEntries(Object.values(STATS).flatMap(s => s.runes.map(([n, a]) => [n, a * s.w * 100])));
let seed = 7; const R = () => (seed = seed * 48271 % 2147483647) / 2147483647, pick = a => a[R() * a.length | 0];
function play(s, l, rune, w) {
  const full = s.lines.reduce((t, x) => t + x.max * E.W(x.key), 0), load = E.weightOf(s.lines) / full;
  let f = Math.max(.15, 1.8 - load) * Math.pow(rune.w, -w[2]) * (l.val + rune.amt > l.max ? .5 : 1) * (rune.w >= 30 ? .5 : 1);
  if (l.val * E.W(l.key) > 20 * rune.w) f *= .5; // petite rune sur grosse ligne
  const sc = Math.min(.9, w[0] * f), sn = Math.min(1 - sc, w[1] * Math.min(1, f)), x = R();
  if (x < sc + sn) l.val += rune.amt;
  if (x < sc) return;
  let d = rune.w - s.reliquat; if (d <= 0) { s.reliquat = -d; return; }
  while (d > 1e-6) {
    let c = s.lines.filter(y => y !== l && y.val > y.max); if (!c.length) c = s.lines.filter(y => y !== l && y.val > 0); if (!c.length) break;
    const y = pick(c), n = Math.max(1, Math.min(y.val, Math.ceil(d / E.W(y.key)))); y.val -= n; d -= n * E.W(y.key);
  }
  s.reliquat = Math.max(0, -d);
}
const gaps = s => s.lines.filter(l => { const a = E.runesOf(l.key)[0].amt; return l.target - l.val >= a; });
const base = l => E.runesOf(l.key)[0];
const P = {
  'Appli': s => { const x = E.next({ ...s, prices: PRICE }); return x.kind === 'rune' && !x.bonus ? [s.lines.find(l => l.key === x.line), x.rune] : null; },
  'Au hasard': s => { const l = pick(gaps(s)); return [l, pick(E.runesOf(l.key))]; },
  'Petites runes': s => { const l = pick(gaps(s)); return [l, base(l)]; },
  'Grosses runes': s => { const l = pick(gaps(s)); return [l, E.runesOf(l.key).filter(r => l.val + r.amt <= l.target).pop() || base(l)]; },
  'Stat la plus basse': s => { const l = gaps(s).sort((a, b) => a.val / a.target - b.val / b.target)[0]; return [l, base(l)]; },
};
const N = +process.argv[2] || 400, BUDGET = 60000;
const tot = {};
for (const [item, def] of Object.entries(ITEMS)) for (const goal of ['revente', 'beau']) for (const [wn, w] of Object.entries(WORLDS)) {
  const out = [];
  for (const [name, f] of Object.entries(P)) {
    let ok = 0, cost = 0;
    for (let g = 0; g < N; g++) {
      const s = { goal, reliquat: 0, style: 'prudent', lines: E.defaults(def.map(([key, min, max]) => ({ key, min, max, val: min + R() * (max - min + 1) * .5 | 0 })), goal) };
      let c = 0;
      while (gaps(s).length && c < BUDGET) { const m = f(s); if (!m) break; if (m[0].val + m[1].amt > E.cap(m[0])) { c += 50; continue; } c += PRICE[m[1].name]; play(s, ...m, w); }
      if (!gaps(s).length) ok++; cost += Math.min(c, BUDGET);
    }
    (tot[name] ||= []).push(ok / N); out.push(`${name} ${Math.round(ok / N * 100)}%/${Math.round(cost / N / 1000)}k`);
  }
  console.log(`${item} | ${goal} | ${wn} :: ${out.join(' · ')}`);
}
console.log('MOYENNE', Object.entries(tot).map(([n, a]) => `${n} ${(a.reduce((x, y) => x + y) / a.length * 100).toFixed(1)}%`).join(' · '));
