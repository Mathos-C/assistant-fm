// Coût de fabrication (sans onglet) : utilisé par l'étude, la banque et le brisage.
const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(), p = await b.newPage(), errs = [], ok = (n, c) => { if (!c) throw Error(n); console.log('ok', n); }; p.on('pageerror', e => errs.push(e.message.slice(0, 200))); const ev = f => p.evaluate(f);
  await p.goto(await require('./_page.js')()); ok('onglet retiré', !/Fabrication/.test(await p.innerText('nav')));
  ok('total = somme des ingrédients', await ev(() => { let t = 0; for (const [n, q] of recipe('Gelano').ing) { setRes(n, 100, 'main'); t += 100 * q; } return craftCost('Gelano').total === t && doneCost('Gelano') === t; }));
  ok('prix trop vieux ignoré', await ev(() => { const n = recipe('Gelano').ing[0][0]; res[n][1] -= 8 * DAY; const m = craftCost('Gelano').missing; return m.length === 1 && doneCost('Gelano') === 0; }));
  ok('sous-recette moins chère utilisée', await ev(() => { const n = ITEMS.map(i => i[0]).find(n => recipe(n)?.ing.some(([i]) => recipe(i)) && n !== 'Gelano'), s = recipe(n).ing.find(([i]) => recipe(i))[0]; for (const [i] of recipe(n).ing) setRes(i, 1000, 'main'); setRes(s, 1e6, 'main'); for (const [i] of recipe(s).ing) setRes(i, 1, 'main'); const l = craftCost(n).lines.find(l => l.n === s); return l.how === 'fabriquer' && l.unit < 1e6; }));
  for (const t of ['idees', 'banque', 'majs', 'prix', 'dash', 'flow']) await p.click(`nav [data-tab=${t}]`); await p.goBack(); ok('tous les onglets s\'ouvrent', true);
  console.log('erreurs', errs); await b.close(); process.exit(errs.length ? 1 : 0); })().catch(e => { console.log('FAIL', e.message.slice(0, 300)); process.exit(1); });
