const t = require('node:test'), A = require('node:assert'), E = require('../src/engine.js');
const L = (v, p, te, ea, ai) => [['Vitalité', v, 41, 50], ['Puissance', p, 16, 20], ['Dommages Terre', te, 7, 10], ['Dommages Eau', ea, 7, 10], ['Dommages Air', ai, 7, 10]].map(([key, val, min, max]) => ({ key, val, min, max }));
const vi = E.runesOf('Vitalité')[0];
t('rejoue les 9 runes Vi de la vraie capture : 46/18/10 rel 0 → 50/16/9 rel 1,2', () => {
  // états successifs déduits de l'historique affiché en jeu
  const S = [[46, 18, 10, 0], [46, 17, 10, 1], [46, 17, 10, 0], [40, 17, 10, .2], [45, 17, 9, 4.2], [50, 17, 9, 3.2], [50, 17, 9, 2.2], [50, 17, 9, 1.2], [50, 17, 9, .2], [50, 16, 9, 1.2]];
  const types = S.slice(1).map((b, i) => { const a = S[i]; return E.explain(L(a[0], a[1], 9, 10, a[2]), L(b[0], b[1], 9, 10, b[2]), a[3], b[3], vi).type; });
  A.deepEqual(types, ['EC', 'EC', 'EC', 'SN', 'SN', 'EC', 'EC', 'EC', 'EC']);
});
t('critique, lecture identique et cas ambigu', () => {
  A.equal(E.explain(L(40, 18, 9, 10, 10), L(45, 18, 9, 10, 10), 2, 2, vi).type, 'SC');
  A.equal(E.explain(L(40, 18, 9, 10, 10), L(40, 18, 9, 10, 10), 2, 2, vi), null);
  A.equal(E.explain(L(40, 18, 9, 10, 10), L(40, 17, 9, 10, 9), 0, 0, vi).type, 'EC?');
});
const st = (o, goal = 'beau') => ({ lines: E.defaults(L(46, 18, 9, 10, 10), goal), reliquat: 0, goal, prices: {}, ...o });
t('plafond 101', () => { A.equal(E.cap({ key: 'Sagesse', max: 30 }), 33); A.equal(E.cap({ key: 'Sagesse', max: 40 }), 40); A.equal(E.cap({ key: 'Portée', max: 1 }), 1); A.equal(E.cap({ key: 'Dommages Feu', max: 15 }), 20); });
t('budget respecté', () => A.equal(E.next(st({ budget: 10, spent: 5, prices: Object.fromEntries(Object.values(STATS).flatMap(x => x.runes.map(r => [r[0], 100]))) })).kind, 'budget'));
t('sans budget : aucune limite', () => A.equal(E.next(st({ budget: 0, spent: 1e9, prices: { Pui: 100 } })).kind, 'rune'));
t('objectif atteint', () => A.equal(E.next({ ...st({}), lines: E.defaults(L(50, 20, 10, 10, 10), 'beau') }).kind, 'done'));
t('reliquat : rune couverte = sans risque', () => { const n = E.next(st({ reliquat: 6 })); A.equal(n.kind, 'rune'); A.ok(n.rune.w <= 6 && n.safe); });
t('exo proposé seulement quand l\'item est prêt', () => {
  const s = st({ exo: { key: 'PA', target: 1 } }, 'exo'); s.lines.find(l => l.key === 'Puissance').val = 12;
  A.notEqual(E.next(s).rune.name, 'Ga Pa');
  s.lines = E.defaults(L(50, 20, 10, 10, 10), 'exo'); const n = E.next(s);
  A.equal(n.rune.name, 'Ga Pa'); A.equal(n.odds.level, 'loterie');
});
t('grosse rune tombée : prudent la repasse d\'abord, risqué vide le reliquat', () => {
  const lines = E.defaults([{ key: 'Vitalité', val: 30, min: 20, max: 40 }, { key: 'Invocations', val: 0, min: 1, max: 1 }], 'beau');
  A.equal(E.next({ lines, reliquat: 27, goal: 'beau', prices: {} }).line, 'Invocations');
  A.equal(E.next({ lines, reliquat: 27, goal: 'beau', style: 'risque', prices: {} }).line, 'Vitalité');
});
t('partie simulée : jamais de blocage ni de plafond dépassé', () => {
  let seed = 1; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let g = 0; g < 300; g++) {
    const goal = ['revente', 'beau', 'over', 'exo'][g % 4];
    const s = st({ over: { key: 'Vitalité', target: 9999 }, exo: { key: '% Résistance Feu', target: 1 }, spent: 0, budget: 400, prices: Object.fromEntries(Object.values(STATS).flatMap(x => x.runes.map(r => [r[0], 1]))) }, goal);
    let n, i = 0;
    while ((n = E.next(s)).kind === 'rune') {
      A.ok(++i <= 401, 'boucle'); s.spent += n.price;
      let l = s.lines.find(x => x.key === n.line); if (!l) s.lines.push(l = { key: n.line, val: 0, min: 0, max: 0, target: 1, role: 'garder' });
      A.ok(l.val + n.rune.amt <= E.cap(l), n.rune.name + ' ' + l.val);
      const x = rnd(); if (x < .6) l.val += n.rune.amt;
      if (x > .3) { let w = n.rune.w; const u = Math.min(w, s.reliquat); s.reliquat -= u; w -= u;
        while (w > .01) { const c = s.lines.filter(y => y.val > 0 && y !== l); if (!c.length) break; const y = c[rnd() * c.length | 0]; y.val--; w -= E.W(y.key); }
        if (w < 0) s.reliquat = Math.round((s.reliquat - w) * 100) / 100; }
    }
  }
});
t('ligne illisible ≠ stat perdue, mais une vraie chute est acceptée', () => {
  const pui = E.runesOf('Puissance')[1], full = L(50, 16, 9, 10, 9);
  A.equal(E.confirmsDrop(E.explain(full, L(50, 0, 9, 10, 9), 1.2, 1.2, pui)), false);
  A.equal(E.explain(full, L(50, 19, 9, 10, 9), 1.2, 1.2, pui).type, 'SC');
  const po = v => [{ key: 'Portée', val: v }, { key: 'Force', val: 20 }], fo = E.runesOf('Force')[1];
  A.equal(E.confirmsDrop(E.explain(po(1), po(0), 0, 48, fo)), true);  // PO tombé : 51 − 3
  A.equal(E.confirmsDrop(E.explain(po(1), po(0), 0, 48, null)), true); // rune non conseillée
  A.equal(E.confirmsDrop(E.explain(po(1), po(0), 0, 0, fo)), false);
});
t('rune de chasse : proposée en exo, une seule fois', () => {
  const s = { ...st({ exo: { key: 'Arme de chasse', target: 3 } }, 'exo'), lines: E.defaults(L(50, 20, 10, 10, 10), 'exo') };
  A.equal(E.next(s).rune.name, 'Chasse'); A.equal(E.explain(s.lines, [...s.lines, { key: 'Arme de chasse', val: 1 }], 0, 0, null).type, 'SC');
  s.lines.push({ key: 'Arme de chasse', val: 1, min: 0, max: 0, target: 1, role: 'garder' }); A.equal(E.next(s).kind, 'done');
});
t('item reconnu par ses min/max, avec son niveau', () => {
  const i = E.identify(L(46, 18, 9, 10, 10)); A.match(i.name, /Wobot/i); A.ok(i.level > 0); A.equal(E.identify([{ key: 'PA', min: 5, max: 9 }, { key: 'Force', min: 1, max: 2 }]), null);
});
t('plus haut niveau et plus de lignes = plus difficile, et sacrifier aide', () => {
  const mk = n => ['Vitalité', 'Force', 'Sagesse', 'Chance', 'Prospection', 'Tacle', 'Fuite', 'Soins'].slice(0, n).map(key => ({ key, val: 5, min: 5, max: 10, role: 'garder' })), d = (n, l) => E.difficulty(mk(n), l).d;
  A.ok(d(5, 200) > d(5, 40)); A.ok(d(8, 100) > d(3, 100)); A.ok(E.difficulty(mk(8).map((l, i) => i > 3 ? { ...l, role: 'sacrifier' } : l), 200).d < d(8, 200));
  A.equal(E.difficulty(mk(3), 20).label, 'Facile'); A.equal(E.difficulty(mk(8), 200).label, 'Difficile');
  const l = { ...mk(5)[1], val: 8 }, r = E.runesOf('Force')[0], order = ['bonne', 'moyenne', 'faible'], li = mk(5).map(x => ({ ...x, val: 7 })); A.ok(order.indexOf(E.odds(li, l, r, 200).level) >= order.indexOf(E.odds(li, l, r, 10).level));
  A.match(E.next({ lines: mk(8).map(x => ({ ...x, target: 10 })), level: 200, reliquat: 0, goal: 'beau', prices: {} }).warn.join(), /sacrifie/i);
});
t('la difficulté suit l\'objectif', () => {
  const lines = E.defaults(L(46, 20, 9, 10, 9), 'beau'), g = o => E.goalDifficulty({ lines, level: 60, ...o }), ex = (key, target = 1) => g({ goal: 'exo', exo: { key, target } }), ov = target => g({ goal: 'over', over: { key: 'Vitalité', target } });
  console.log('Taille-haie 60 :', Object.entries({ revente: g({ goal: 'revente' }), beau: g({ goal: 'beau' }), chasse: ex('Arme de chasse'), 'rés 1 %': ex('% Résistance Feu'), 'rés 3 %': ex('% Résistance Feu', 3), PA: ex('PA'), 'over 75': ov(75), 'over 150': ov(150) }).map(([k, v]) => `${k} ${v.label} ${v.d.toFixed(2)}`).join(' | '));
  A.equal(ex('PA').label, 'Loterie'); A.equal(ex('Portée').label, 'Loterie'); A.ok(ex('% Résistance Feu', 3).d > ex('% Résistance Feu').d); A.ok(ex('Arme de chasse').d > g({ goal: 'beau' }).d); A.ok(ov(150).d > ov(75).d); A.ok(g({ goal: 'revente' }).d < g({ goal: 'beau' }).d);
  A.ok(E.goalDifficulty({ lines: lines.map((l, i) => i > 1 ? { ...l, role: 'sacrifier' } : l), level: 60, goal: 'over', over: { key: 'Vitalité', target: 150 } }).d < ov(150).d);
});
t('Vitalité qui perd un point de trop : la rune est quand même reconnue', () => {
  const B = L(50, 17, 8, 8, 8), P = E.runesOf('Puissance')[0];
  let e = E.explain(B, L(39, 18, 8, 8, 8), 0, 0, P); A.equal(e.type, 'SN'); A.equal(e.rune.name, 'Pui');
  e = E.explain(B, L(39, 17, 8, 8, 8), 0, 0, P); A.equal(e.type, 'EC'); A.equal(e.rune.name, 'Pui');
  A.equal(E.explain(B, L(37, 18, 8, 8, 8), 0, 0, P).rune, null); // trois de trop : on n'invente pas
});
t('plusieurs runes entre deux lectures : nombre minimum', () => {
  const B = L(50, 16, 8, 8, 8), P = E.runesOf('Puissance')[0], n = (after, exp = P) => E.countRunes(E.explain(B, after, 0, 0, exp), exp);
  A.equal(n(L(50, 18, 8, 8, 8)), 2); A.equal(n(L(30, 18, 8, 8, 8)), 2); A.equal(n(L(29, 18, 8, 8, 8)), 2); A.equal(n(L(30, 16, 8, 8, 8)), 2);
  A.equal(n(L(50, 16, 10, 8, 8)), 0); A.equal(n(L(50, 18, 9, 8, 8)), 0); A.equal(n(L(33, 16, 8, 8, 8)), 0); // autre stat, deux stats, poids sans rapport
});
t('exo tombé : on remonte d\'abord l\'item', () => {
  const ex = { key: 'PA', val: 0, min: 0, max: 0, target: 1, role: 'garder' }, mk = (v, goal, x) => E.next({ lines: [...E.defaults(L(v, 20, 10, 10, 10), 'beau'), ex], level: 60, goal, reliquat: 0, prices: {}, style: 'prudent', ...x });
  A.equal(mk(30, 'exo', { exo: { key: 'PA', target: 1 } }).line, 'Vitalité'); A.equal(mk(50, 'exo', { exo: { key: 'PA', target: 1 } }).line, 'PA');
  const b = mk(50, 'beau'); A.equal(b.kind, 'done'); A.match(b.warn.join(), /exo PA est tombé/);
  const nat = E.next({ lines: [...E.defaults(L(30, 20, 10, 10, 10), 'beau'), { key: 'PA', val: 0, min: 1, max: 1, target: 1, role: 'garder' }], level: 60, goal: 'beau', reliquat: 0, prices: {}, style: 'prudent' }); A.equal(nat.line, 'PA'); // PA naturel : inchangé
});
t('plusieurs overs et exos : ordre, cumul et limites', () => {
  const N = E.defaults(L(50, 20, 10, 10, 10), 'mixte'), run = (lines, specs, x = {}) => E.next({ lines, level: 60, goal: 'mixte', specs, reliquat: 0, prices: {}, style: 'prudent', ...x }), V = { key: 'Vitalité', target: 100 }, P = { key: 'Puissance', target: 30 }, C = { key: 'Arme de chasse', target: 1 }, PA = { key: 'PA', target: 1 }, up = (k, v) => N.map(l => l.key === k ? { ...l, val: v } : l), ex = k => ({ key: k, val: 1, min: 0, max: 0, target: 1, role: 'garder' });
  A.equal(run(N.map(l => l.key === 'Vitalité' ? { ...l, val: 40 } : l), [P, C]).line, 'Vitalité'); // le jet naturel d'abord
  A.equal(run(N, [C, P, V, PA]).line, 'PA'); // la loterie avant ce qu'elle casserait
  A.equal(run([...N, ex('PA')], [C, P, V, PA]).line, 'Puissance'); // 20 de poids à gagner contre 10
  A.equal(run(up('Puissance', 30), [C, P, V]).line, 'Vitalité');
  const both = N.map(l => l.key === 'Puissance' ? { ...l, val: 30 } : l.key === 'Vitalité' ? { ...l, val: 100 } : l); A.equal(run(both, [C, P, V]).line, 'Arme de chasse'); A.equal(run([...both, ex('Arme de chasse')], [C, P, V]).kind, 'done');
  const T = E.specsOf({ goal: 'mixte', lines: N, specs: [P, C, { key: 'Puissance', target: 999 }] }); A.deepEqual(T.map(x => [x.t, x.w]), [['over', 20], ['exo', 5], ['over', 60]]); // plafond : 50 de Puissance = 100 de poids
  A.equal(E.goalDifficulty({ goal: 'mixte', lines: N, level: 60, specs: [P, PA] }).label, 'Loterie'); A.ok(E.goalDifficulty({ goal: 'mixte', lines: N, level: 60, specs: [P, C] }).d > E.goalDifficulty({ goal: 'over', lines: N, level: 60, specs: [P] }).d);
  A.deepEqual(E.specsOf({ goal: 'over', lines: N, over: P }).map(x => x.key), ['Puissance']); A.deepEqual(E.specsOf({ goal: 'beau', lines: N, specs: [P] }), []); // ancienne FM reprise, autre objectif
});
t('formule publiée par DoFocus : commentaire épinglé et valeurs lues dans son simulateur par Huz', () => {
  const f = o => { const c = E.formula({ level: 200, a: 1, p: 1, by: 'publiee', ...o }); return [Math.round(c.sc * 1000) / 10, Math.round(c.sn * 1000) / 10]; }, eau = v => f({ v, min: 16, max: 20, p: 5 });
  A.deepEqual([eau(15), eau(16), eau(18)].map(x => x[0]), [19, 13, 2]); // Anneau Volkorne, Dommages Eau : lus 19 %, 13 % et 2 %
  A.equal(f({ v: 5, min: 1, max: 20 })[0], 47.5); A.deepEqual(f({ v: 10, min: 5, max: 13 }), [25, 50]); // difficulté 5, puis palier des 80 % : 50
  A.deepEqual(f({ v: 100, min: 80, max: 100, a: 10 }), [2, 36.3]); // over de 10 : 5 + 65 + 40 = 110 → 40 − 0,375 × 10
  A.deepEqual(f({ v: 5, min: 1, max: 20, level: 150, q: 0.5 }), [53.5, 46.5]); A.deepEqual(f({ v: 5, min: 1, max: 20, exo: true }), [17.5, 50]);
  A.deepEqual(f({ v: 60, min: 1, max: 200 }), [2, 15]); A.deepEqual(f({ v: 200, min: 1, max: 200, a: 50 }), [2, 5]); // planchers : 15 %, et 5 % en over
  A.deepEqual(f({ v: 0, max: 0, p: 100 }), [1.5, 0]); A.deepEqual(f({ v: 0, max: 0, p: 5, unique: true }), [1, 34]);
  const s = o => Math.round(E.formula({ level: 200, a: 1, p: 1, by: 'simulateur', ...o }).sc * 1000) / 10; A.equal(s({ v: 11, min: 5, max: 14 }), 47.5); A.equal(s({ v: 12, min: 5, max: 14 }), 25); A.equal(s({ v: 22, min: 20, max: 40 }), 31.5);
});
t('capture réelle de douze runes : issue et poids retrouvés', () => {
  const B = { 'Agilité': 50, 'Sagesse': 20, 'Tacle': 5, 'Vitalité': 200, '% Résistance Feu': 5, 'Dommages Eau': 8, '% Résistance Neutre': 5, 'Dommages Air': 8 }, L = o => Object.entries(B).map(([key, v]) => ({ key, val: v + (o[key] || 0) })), r = n => Object.keys(STATS).flatMap(E.runesOf).find(x => x.name === n), res = (o, a, b, n) => E.explain(L({}), L(o), a, b, r(n))?.type;
  const T = Object.fromEntries(['Agilité', 'Tacle', '% Résistance Feu', '% Résistance Neutre', 'Dommages Eau', 'Dommages Air'].map(k => [k, E.runesOf(k).map(x => x.name)]));
  A.equal(res({ 'Agilité': 3 }, 2.1, 2.1, T['Agilité'][1]), 'SC'); A.equal(res({ Sagesse: -1 }, 2.1, 2.1, T['Agilité'][1]), 'EC'); A.equal(res({ Tacle: 1 }, 2.1, 2.1, T.Tacle[0]), 'SC'); A.equal(res({ Tacle: 1, 'Vitalité': -1, 'Agilité': -2 }, 2.1, 0.3, T.Tacle[0]), 'SN');
  A.equal(res({ '% Résistance Feu': 1, 'Vitalité': -19, 'Dommages Eau': -1 }, 1.3, 4.1, T['% Résistance Feu'][0]), 'SN'); A.equal(res({ Tacle: -1 }, 4.7, 2.7, T['% Résistance Neutre'][0]), 'EC'); A.equal(res({ 'Dommages Eau': 1, Tacle: -1 }, 3.1, 2.1, T['Dommages Eau'][0]), 'SN'); A.equal(res({ '% Résistance Neutre': -1 }, 4.1, 5.1, T['Dommages Air'][0]), 'EC'); A.equal(res({ 'Dommages Air': 1 }, 0.1, 0.1, T['Dommages Air'][0]), 'SC');
  A.equal(E.explain([{ key: '% Résistance Feu', val: -5 }, { key: 'Force', val: 30 }], [{ key: '% Résistance Feu', val: -4 }, { key: 'Force', val: 27 }], 0, 0, r(T['% Résistance Feu'][0]))?.type, 'SN'); // malus : moitié du poids
});
