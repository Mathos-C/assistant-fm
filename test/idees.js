// Exploration des items et onglet des mises à jour, avec les vraies données.
const { chromium } = require('playwright'), path = require('path');
(async () => { const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1080, height: 1000 } }), errs = [], ok = (n, c) => { if (!c) throw Error(n); console.log('ok', n); }; p.on('pageerror', e => errs.push(e.message.slice(0, 200)));
  await p.goto('file://' + path.resolve('dist/index.html')); await p.click('[data-tab=idees]');
  console.log('par tranche (prisés / tous) :', (await p.evaluate(() => META.tranches.map((t, i) => { F.src = 'prises'; const a = filtered(i).length; F.src = 'tous'; const r = a + '/' + filtered(i).length; F.src = 'prises'; return r; }))).join(' '));
  await p.click('[data-tr="4"]'); ok('25 affichés', await p.locator('#meta tr').count() === 25); await p.click('#more'); ok('afficher plus', await p.locator('#meta tr').count() > 25);
  await p.selectOption('#fsrc', 'tous'); await p.selectOption('#fdiff', 'Facile'); ok('filtre difficulté', !/Difficile|Moyenne/.test(await p.innerText('#meta'))); await p.fill('#fq', 'zzz'); ok('aucun résultat propre', /Aucun item/.test(await p.innerText('#meta'))); await p.fill('#fq', ''); await p.selectOption('#fdiff', ''); await p.selectOption('#fsrc', 'deux'); ok('deux sources', /Guidactik/.test(await p.innerText('#meta')));
  await p.selectOption('#fsrc', 'prises'); await p.click('[data-tr="1"]'); await p.screenshot({ path: process.argv[2] + '/idees2.png' });
  await p.click('[data-tab=majs]'); const t = await p.innerText('#majs'); ok('demande en baisse 20 → 1', /Ailes de Zéphyvernes\s+En baisse\s+20 → 1/.test(t)); ok('jet variable et recette', /Jet variable/.test(t) && /Recette allégée/.test(t) && /Nouveau/.test(t));
  await p.click('#majs [data-fol]'); ok('suivre depuis les mises à jour', await p.evaluate(() => Object.keys(carnet).length === 1)); await p.screenshot({ path: process.argv[2] + '/maj.png', fullPage: true });
  console.log('erreurs', errs); await b.close(); process.exit(errs.length ? 1 : 0); })().catch(e => { console.log('FAIL', e.message.slice(0, 300)); process.exit(1); });
