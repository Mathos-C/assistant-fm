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
t('cas réel du Taille-haie : 999 écarté, arme de chasse et over séparés', () => {
  const tp = [['Vitalité', 41, 50], ['Puissance', 16, 20], ['Dommages Terre', 7, 10], ['Dommages Eau', 7, 10], ['Dommages Air', 7, 10]].map(([key, min, max]) => ({ key, min, max }));
  const f = (price, v, x) => ({ lot: 1, price, unit: price, jet: [...tp.map((t, i) => ({ key: t.key, val: v[i] })), ...(x ? [{ key: 'Arme de chasse', val: 1 }] : [])] });
  const offers = [f(999, [42, 17, 10, 10, 10]), f(4999, [42, 17, 10, 10, 10]), f(8440, [49, 16, 9, 8, 8]), f(8450, [51, 18, 7, 7, 10]), f(35000, [45, 18, 9, 9, 9], 1), f(39000, [45, 18, 9, 9, 9], 1), f(69999, [118, 18, 9, 9, 9]), f(95000, [147, 18, 9, 9, 9])];
  const a = M.assess({ name: 'Taille-haie primitif du Wobot', tpl: tp, offers, sales: { median: 4462, sold: 390, days: 30 }, prices: { Chasse: 900, Vi: 10 } });
  A.equal(a.floor, 4999); A.equal([...a.suspects][0].price, 999); A.match(a.title, /Arme de chasse/); A.equal(a.target, 35000); A.equal(a.minCost, 900); A.match(a.why, /8 fois/); A.deepEqual(a.strats.map(s => s.name).sort(), ['Arme de chasse', 'Over Vitalité']);
  A.equal(M.quality(offers[3].jet, tp).kinds.length, 0); // 51 Vitalité sur 50 : pas un over
  offers[0].ok = true; A.equal(M.assess({ tpl: tp, offers, sales: { median: 4462, sold: 390, days: 30 }, prices: {} }).floor, 999);
  const pa = M.assess({ tpl: tp, offers: [f(5000, [42, 17, 10, 10, 10]), f(5100, [42, 17, 10, 10, 10]), { ...f(900000, [45, 18, 9, 9, 9]), jet: [...f(1, [45, 18, 9, 9, 9]).jet, { key: 'PA', val: 1 }] }], sales, prices }); A.equal(pa.strats[0].ease, 'loterie'); A.equal(pa.level, 'no');
});
t('prix conseillé : jet normal, meilleur que tout, arme de chasse, version absente', () => {
  const f = (p, a, b, x = []) => ({ ...o(p, a, b), jet: [...o(p, a, b).jet, ...x] }), H = [{ key: 'Arme de chasse', val: 1 }], J = (a, b, x = []) => [{ key: 'Force', val: a }, { key: 'Vitalité', val: b }, ...x];
  const offers = [f(10000, 32, 105), f(12000, 36, 120), f(20000, 44, 135), f(26000, 47, 140), f(30000, 48, 146), f(35000, 32, 110, H), f(39000, 40, 130, H)], E1 = (jet, median = 11000) => M.estimate({ jet, tpl: big, offers, median });
  const mid = E1(J(43, 134)); A.equal(mid.quick, 19999); A.equal(mid.slow, 29999); A.equal(mid.n, 5); A.equal(mid.trust, 'Moyenne');
  const top = E1(J(50, 150)); A.ok(top.quick >= 20000 && top.slow > top.quick); A.equal(top.group, 'Beau jet');
  const ch = E1(J(33, 112, H)); A.equal(ch.group, 'Arme de chasse'); A.equal(ch.quick, 34999); // jamais comparé aux jets normaux
  const ov = E1(J(45, 260)); A.equal(ov.trust, 'Faible'); A.equal(ov.quick, 20000); A.match(ov.why, /minimum/);
  A.ok(!M.estimate({ jet: J(40, 120), tpl: big, offers: [] }).quick);
});
t('offres vendues retirées, sans toucher à ce qui n\'est pas visible', () => {
  const o1 = (price, jet) => ({ lot: 1, price, unit: price, jet }), w = (ps, y0 = 20) => ps.map((price, i) => ({ lot: 1, price, y: y0 + i * 41 })), P = l => l.map(o => o.price), list = [o1(100, 1), o1(200), o1(300, 1), o1(300), o1(400), o1(500)];
  A.deepEqual(P(M.prune(list, w([200, 300, 300, 400]), false)), [100, 200, 300, 300, 400, 500]); // défilement : la première reste
  A.deepEqual(P(M.prune(list, w([200, 300, 300, 400]), true)), [200, 300, 300, 400, 500]); // liste rouverte : elle est vendue
  const d = M.prune(list, w([100, 200, 300, 400]), false); A.deepEqual(P(d), [100, 200, 300, 400, 500]); A.equal(d[2].jet, 1); // une des deux à 300 vendue, le jet lu est gardé
  const trou = w([100, 200, 400, 500]); trou[2].y += 41; trou[3].y += 41; A.equal(M.prune(list, trou, true).length, 6); // ligne illisible : on ne retire rien
  A.equal(M.prune(list, w([200, 300, 300], 65), true).length, 6); // première ligne illisible
  A.equal(M.prune(list, [{ lot: 1, price: 200 }, { lot: 1, price: 300 }, { lot: 1, price: 400 }], true).length, 6);
});
t('meilleur achat : pas forcément la moins chère', () => {
  const P = { Fo: 100, Vi: 500 }, offers = [o(10000, 30, 100), o(14000, 45, 138), o(16000, 46, 139), { ...o(11000, 0, 0), jet: undefined }, o(60000, 50, 150)], r = M.assess({ tpl: big, offers, sales, prices: P }), k = r.rank;
  A.equal(k.best.unit, 14000); A.equal(k.best.ref, offers[1]); A.equal(r.buy, 14000); A.ok(k.full[0].gain > k.full.find(x => x.unit === 10000).gain); A.equal(k.best.total, 14000 + k.best.spend); A.equal(k.best.gain, Math.round(60000 * .98 - k.best.total)); A.equal(k.unread, 1); A.match(r.why, /14.000/);
  A.equal(M.assess({ tpl: big, offers: [o(10000, 40, 125), o(14000, 41, 126), o(15000, 30, 100), o(60000, 50, 150)], sales, prices: P }).rank.best.unit, 10000); // là, la moins chère gagne
  const m = M.assess({ tpl: big, offers, sales, prices: { Fo: 100 } }); A.equal(m.title, 'Possible, à chiffrer'); A.deepEqual(m.rank.missing, ['Vitalité']);
});
t('Dracorune : ni un exo, ni un modèle à imiter', () => {
  const T = [{ key: 'Chance', min: 30, max: 50 }, { key: 'Vitalité', min: 100, max: 150 }, { key: 'Dommages Eau', min: 5, max: 8 }], j = (...l) => l.map(([key, val]) => ({ key, val })), d = j(['Force', 48], ['Vitalité', 150], ['Dommages Terre', 8]);
  A.deepEqual(M.quality(d, T).kinds.map(k => k.t), ['draco']); A.equal(M.groupName(M.quality(d, T).kinds), 'Draconisé'); A.deepEqual(M.quality(j(['Chance', 40], ['Vitalité', 120], ['Dommages Eau', 6], ['Force', 5]), T).kinds.map(k => k.t), ['exo']); // vrai exo : la stat d'origine est toujours là
  const f = (unit, jet) => ({ lot: 1, price: unit, unit, jet }), r = M.assess({ tpl: T, sales, prices: {}, offers: [f(5000, j(['Chance', 32], ['Vitalité', 105], ['Dommages Eau', 5])), f(6000, j(['Chance', 40], ['Vitalité', 120], ['Dommages Eau', 6])), f(900000, d)] }); A.ok(!r.strats.some(s => /Draco|Exo/.test(s.name)));
});
