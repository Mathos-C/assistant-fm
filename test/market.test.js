const t = require('node:test'), A = require('node:assert'); globalThis.Engine = require('../src/engine.js');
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
