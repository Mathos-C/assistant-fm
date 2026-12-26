const t = require('node:test'), A = require('node:assert'); globalThis.Engine = require('../src/engine.js'); globalThis.RECETTES = require('../src/recettes.js').RECETTES;
const M = require('../src/market.js');
const tpl = [{ key: 'Agilité', min: 7, max: 10 }, { key: 'Dommages Air', min: 1, max: 1 }], big = [{ key: 'Force', min: 30, max: 50 }, { key: 'Vitalité', min: 100, max: 150 }];
const o = (unit, a, b, k = big) => ({ lot: 1, price: unit, unit, jet: [{ key: k[0].key, val: a }, { key: k[1].key, val: b }] });
const sales = { median: 10000, sold: 300, days: 30 }, prices = { Fo: 20, Vi: 10 };
t('Dagues de Boisaille : jet parfait au prix plancher → ne pas FM', () => {
  const r = M.assess({ tpl, offers: [2997, 2997, 2998].map(p => o(p, 10, 1, tpl)), sales: { median: 2255, sold: 3856, days: 30 } });
  A.equal(r.level, 'no'); A.match(r.title, /pas pour le jet/); A.ok(r.perDay > 128 && r.perDay < 129); A.match(r.notes[0], /33 %/);
});
t('bel écart, runes peu chères → oui', () => { const r = M.assess({ tpl: big, offers: [o(10000, 32, 105), o(12000, 38, 120), o(60000, 50, 148)], sales, prices }); A.equal(r.level, 'yes'); A.equal(r.target, 60000); A.ok(r.budget < 60000 * .98 - 10000); });
t('runes trop chères → non ; prix manquants → à chiffrer', () => {
  const offers = [o(10000, 32, 105), o(12000, 38, 120), o(20000, 50, 148)];
  A.equal(M.assess({ tpl: big, offers, sales, prices: { Fo: 900, Vi: 900 } }).level, 'no'); A.equal(M.assess({ tpl: big, offers, sales, prices: {} }).title, 'Possible, à chiffrer');
});
t('ventes trop rares → non ; données manquantes → attente', () => {
  const offers = [o(10000, 32, 105), o(12000, 38, 120), o(60000, 50, 148)];
  A.equal(M.assess({ tpl: big, offers, sales: { ...sales, sold: 5 }, prices }).level, 'no'); A.equal(M.assess({ tpl: big, offers, prices }).level, 'wait'); A.equal(M.assess({}).todo.length, 3);
});
t('over et exo mis à part', () => { const q = M.quality([{ key: 'Force', val: 60 }, { key: 'Vitalité', val: 150 }, { key: 'PA', val: 1 }], big); A.deepEqual(q.special, ['over Force 60', 'exo PA 1']); A.equal(q.q, 1); });
t('les lots ne faussent pas le prix à l\'unité', () => { const r = M.assess({ tpl, offers: [o(2997, 10, 1, tpl), { lot: 10, price: 19998, unit: 1999.8 }], sales }); A.equal(r.floor, 2997); });
t('chaque nom de rune est retrouvé sans confusion', () => {
  globalThis.Reader = { norm: s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z%]/g, '').replace(/s$/, '') };
  for (const s of Object.values(STATS)) for (const [r] of s.runes) A.equal(M.findRune('Rune ' + r), r);
});
t('Rune de chasse reconnue dans l\'HDV', () => { A.equal(M.findRune('Rune de chasse'), 'Chasse'); A.equal(M.findRune('Rune de forgemagie'), null); });
t('fabriquer moins cher change la marge et le conseil', () => {
  const offers = [o(10000, 32, 105), o(12000, 38, 120), o(60000, 50, 148)], a = M.assess({ tpl: big, offers, sales, prices }), b = M.assess({ tpl: big, offers, sales, prices, craft: 4000 }), c = M.assess({ tpl: big, offers, sales, prices, craft: 15000 });
  A.equal(b.buy, 4000); A.ok(b.budget > a.budget); A.equal(c.buy, a.buy); A.ok(b.notes.some(n => /moins cher que l'acheter/.test(n)));
});
t('noms de l\'HDV : exacts, petite erreur, coupés, inconnus', () => {
  Reader.dist = (a, b) => { let p = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(q[j - 1] + 1, p[j] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = q; } return p[b.length]; };
  A.equal(M.findName('Gelée Bleuet'), 'Gelée Bleuet'); A.equal(M.findName('Bec de Zéphyveme'), null); A.equal(M.findName('Queue de Chapardan'), 'Queue de Chapardam'); A.equal(M.findName('Rune Pa Vi'), 'Rune Pa Vi'); A.equal(M.findName('Corne de Boufmouth de g...'), 'Corne de Boufmouth de guerre'); A.equal(M.findName('Marteau à bidules inconnu'), null);
  let bad = 0; for (const n of RECETTES.ing) if (M.findName(n) !== n) bad++; A.ok(bad <= 3, bad + ' noms confondus');
});
t('défilement : offres réunies sans doublon, jets gardés', () => {
  const f = p => ({ lot: 1, price: p, unit: p }), all = [33498, 33499, 33994, 35000, 35000, 35000, 35000, 38000, 39000, 40000, 43999, 45000, 49999, 54999].map(f); let L = [];
  for (let i = 0; i <= 6; i += 2) { const m = M.mergeOffers(L, all.slice(i, i + 8)); L = m.list; if (i === 0) m.at[0].jet = 'bas'; if (i === 6) m.at[7].jet = 'haut'; }
  A.deepEqual(L.map(o => o.price), all.map(o => o.price)); A.equal(L[0].jet, 'bas'); A.equal(L[13].jet, 'haut');
  L = M.mergeOffers(L, all.slice(0, 8)).list; A.equal(L.length, 14); // retour en haut
  const saut = M.mergeOffers(all.slice(0, 5), all.slice(9, 14)); A.equal(saut.list.length, 10); // défilement brusque
  const vendu = M.mergeOffers(all.slice(0, 8), all.slice(0, 8).filter((_, i) => i !== 1)); A.equal(vendu.list.length, 8);
});
