const t = require('node:test'), A = require('node:assert'); globalThis.Engine = require('../src/engine.js'); const P = require('../src/plan.js');
const L = (v, r = {}) => [['Vitalité', 41, 50], ['Puissance', 16, 20], ['Dommages Terre', 7, 10], ['Dommages Eau', 7, 10], ['Dommages Air', 7, 10]].map(([key, min, max], i) => ({ key, min, max, val: v[i] ?? max, target: max, role: r[key] || 'garder' }));
const prices = Object.fromEntries(Object.values(STATS).flatMap(s => s.runes.map(([n, a]) => [n, a * s.w * 100])));
t('simulation : un item presque fini coûte moins cher qu\'un mauvais jet', () => { const g = v => P.simulate({ goal: 'beau', level: 60, reliquat: 0, lines: L(v) }, { prices }); const a = g([48, 19, 10, 10, 9]), b = g([41, 16, 7, 7, 7]); console.log('presque fini', Math.round(a.cost), a.ok, '| mauvais jet', Math.round(b.cost), b.ok); A.ok(a.cost < b.cost); A.equal(P.simulate({ goal: 'beau', level: 60, reliquat: 0, lines: L([]) }, { prices }).cost, 0); });
t('tes résultats remplacent peu à peu les estimations', () => { A.equal(P.learn().rates.bonne, 0.88); const r = P.learn({ bonne: { ok: 100, n: 200 } }).rates.bonne; A.ok(r > 0.5 && r < 0.56); });
t('exos comptés à part des runes normales, critiques apprises', () => {
  const x = (max, poids, res) => ({ max, poids, res }), L = P.learn({ faible: { ok: 10, n: 60 }, loterie: { ok: 0, n: 30 } }, [...Array(40).fill(x(0, 5, 'EC')), ...Array(30).fill(x(0, 100, 'EC')), ...Array(10).fill(x(50, 1, 'SC')), ...Array(30).fill(x(50, 1, 'SN'))]);
  A.deepEqual(L.nat.faible, { ok: 10, n: 20 }); A.deepEqual(L.exo.petit, { ok: 0, n: 40 }); A.deepEqual(L.exo.gros, { ok: 0, n: 30 }); A.ok(L.rates.crit > 0.3 && L.rates.crit < 0.45); A.ok(L.rates.exo.petit < 0.06); A.equal(L.n, 90);
});
t('habitudes : prix obtenus et coûts réels', () => {
  const h = (sold, est, spent, c, done = true) => ({ status: 'vendu', sold, est, spent, prev: { c }, done }), a = P.habits([h(80, 100, 150, 100), h(90, 100, 130, 100), h(70, 100, 900, 100, false)]);
  A.equal(a.sale, 0.8); A.equal(a.nSale, 3); A.equal(a.cost, 1.4); A.equal(a.nCost, 2); A.ok(Math.abs(a.factor - 0.9) < 1e-9); A.equal(P.habits([]).factor, 1); A.ok(P.habits(Array(50).fill(h(1, 100, 1, 1))).factor === 0.5);
});
t('un exo PA reste une loterie', () => { const r = P.simulate({ goal: 'exo', specs: [{ key: 'PA', target: 1 }], level: 60, reliquat: 0, lines: L([]) }, { prices, runes: 60 }, 40); A.ok(r.ok < 0.4, r.ok); });
t('question seulement quand l\'item est presque prêt et qu\'il reste un over', () => {
  const s = (v, x = {}) => ({ goal: 'over', specs: [{ key: 'Vitalité', target: 80 }], level: 60, reliquat: 0, prices, lines: L(v), ...x });
  A.equal(P.choice(s([45, 17, 7, 7, 7])), null); const c = P.choice(s([50, 19, 10, 9, 10])); A.equal(c.next.line, 'Vitalité'); A.ok(c.stat !== 'Vitalité');
  A.equal(P.choice(s([50, 19, 10, 9, 10], { asked: true })), null); A.equal(P.choice(s([])), null); A.equal(P.choice({ ...s([50, 19, 10, 9, 10]), goal: 'beau' }), null);
  const h = s([50, 19, 10, 9, 10]); h.hold = P.holdOf(h); A.equal(Engine.next(h).line, 'Vitalité'); h.lines[2].val = 7; A.equal(Engine.next(h).line, 'Dommages Terre'); // cassé par un échec : on remonte au niveau tenu
});
t('plans : sacrifices, marché, et pas de gros exo proposé', () => {
  const lines = [['Vitalité', 150, 200], ['Force', 30, 40], ['Sagesse', 15, 20], ['% Critique', 2, 4], ['Portée', 1, 1], ['Prospection', 5, 10]].map(([key, min, max]) => ({ key, min, max, val: min }));
  const c = P.candidates({ lines, level: 150 }); A.deepEqual(c.map(p => p.id), ['revente', 'beau', 'over']); const o = c[2]; A.equal(o.specs[0].key, 'Force' === o.specs[0].key ? 'Force' : 'Vitalité'); A.equal(o.lines.find(l => l.key === 'Prospection').role, 'sacrifier'); A.equal(o.lines.find(l => l.key === 'Portée').role, 'garder');
  const m = P.candidates({ lines, level: 150 }, [{ name: 'Exo PA', kinds: [{ t: 'exo', key: 'PA', val: 1, max: 0 }], from: 9e6, n: 1 }, { name: 'Over Vitalité', kinds: [{ t: 'over', key: 'Vitalité', val: 260, max: 200 }], jet: [{ key: 'Vitalité', val: 260 }, { key: 'Force', val: 36 }], from: 5e5, n: 3 }]);
  A.ok(!m.some(p => /PA/.test(p.name))); const v = m.find(p => p.market); A.equal(v.specs[0].target, 260); A.equal(v.lines.find(l => l.key === 'Force').target, 36); A.equal(v.lines.find(l => l.key === 'Sagesse').role, 'sacrifier');
});
t('vitesse de simulation', () => { const s = { goal: 'over', specs: [{ key: 'Vitalité', target: 80 }], level: 60, reliquat: 0, lines: L([41, 16, 7, 7, 7]) }, a = process.hrtime.bigint(), r = P.simulate(s, { prices }, 60), ms = Number(process.hrtime.bigint() - a) / 1e6; console.log('60 parties', Math.round(ms), 'ms', JSON.stringify(r)); A.ok(ms < 3000); });
t('aucun nom global en double entre les fichiers de l\'appli', () => { const fs = require('fs'), F = [...fs.readFileSync('build.js', 'utf8').matchAll(/js\('(src\/[a-z]+\.js)'\)/g)].map(m => m[1]); A.ok(F.length > 10); new (require('vm').Script)(F.map(f => fs.readFileSync(f, 'utf8')).join('\n')); });
