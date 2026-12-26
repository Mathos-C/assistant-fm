// Cas réel : titre plus haut que prévu, 14 offres dont 8 visibles, jets survolés en haut puis en bas, et retour arrière.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
(async () => { const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1100, height: 950 } }), errs = [], ok = (n, c) => { if (!c) throw Error(n); console.log('ok', n); }; p.on('pageerror', e => errs.push(e.message.slice(0, 200))); const ev = (f, a) => p.evaluate(f, a);
  await p.goto('file://' + path.resolve('dist/index.html'));
  await ev(async u => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = 2560; c.height = 1440; const g = c.getContext('2d'); window.top0 = 0; window.hov = -1; window.PR = [33498, 33499, 33994, 35000, 35000, 35000, 35000, 38000, 39000, 40000, 43999, 45000, 49999, 54999];
    setInterval(() => { g.fillStyle = '#e8e4b8'; g.fillRect(0, 0, 2560, 1440); g.drawImage(i, 0, 0, 432, 542, 300, 200, 432, 542);
      g.drawImage(i, 92, 50, 300, 90, 392, 232, 300, 90); // en-tête remonté de 18 pixels
      for (let r = 0; r < 8; r++) { const y = 200 + 201 + r * 41.4; g.fillStyle = '#3f4275'; g.fillRect(322, y - 3, 400, 41); g.fillStyle = r === hov ? '#8088c8' : '#52568f'; g.fillRect(324, y, 396, 35); g.fillStyle = '#fff'; g.font = '600 15px sans-serif'; g.textAlign = 'left'; g.fillText('1', 394, y + 23); g.textAlign = 'right'; g.fillText(PR[top0 + r].toLocaleString('fr-FR').replace(/\s/g, ' '), 592, y + 23); }
      if (hov >= 0) g.drawImage(i, 433, 190, 388, 576, 733, 390, 388, 576); }, 100);
    navigator.mediaDevices.getDisplayMedia = async () => c.captureStream(10); }, 'data:image/webp;base64,' + fs.readFileSync('test/8.webp').toString('base64'));
  await p.click('#cap'); await p.waitForFunction(() => /prête/.test($('status').textContent)); await p.click('#hdv');
  const wait = (f, a) => p.waitForFunction(f, a, { timeout: 15000 });
  await wait(() => study?.name === 'Dagues de Boisaille' && study.offers.length === 8); ok('nom lu malgré le décalage, min/max connus sans survol', await ev(() => study.tpl[0].max === 10));
  let t = Date.now(); await ev(() => { hov = 0; }); await wait(() => study.offers[0].jet); console.log('ok jet lu en', Date.now() - t, 'ms');
  await ev(() => { hov = -1; }); for (const s of [2, 4, 6]) { await ev(s => { top0 = s; }, s); await wait(s => study.offers.length === 8 + s, s); } ok('14 offres après défilement', true);
  t = Date.now(); await ev(() => { hov = 7; }); await wait(() => study.offers[13].jet); console.log('ok jet de la plus chère lu en', Date.now() - t, 'ms');
  ok('prix exacts, dans l\'ordre', JSON.stringify(await ev(() => study.offers.map(o => o.price))) === JSON.stringify(await ev(() => PR))); ok('première offre et son jet gardés', await ev(() => !!study.offers[0].jet));
  await p.screenshot({ path: process.argv[2] + '/jets.png' });
  await ev(() => { follow('Quatre-feuilles'); study.sales = { median: 89770, sold: 4380, days: 30 }; study.offers[13].jet = [{ key: 'Agilité', val: 10 }, { key: 'Dommages Air', val: 1 }]; for (const o of study.offers.slice(0, 5)) o.jet = [{ key: 'Agilité', val: 7 }, { key: 'Dommages Air', val: 1 }]; prices.Age = 100; drawStudy(); });
  const v = await p.innerText('#etude'); ok('pas d\'autre item pendant une étude libre', !/Quatre-feuilles/.test(v)); ok('chiffres expliqués', /Comprendre ces chiffres/.test(v) && /garde 30 %/.test(v)); await p.screenshot({ path: process.argv[2] + '/aide.png' });
  await ev(() => { study.offers[1].jet = [{ key: 'Agilité', val: 10 }, { key: 'Dommages Air', val: 1 }, { key: 'Arme de chasse', val: 1 }]; study.offers.unshift({ lot: 1, price: 999, unit: 999 }); study.offers.push({ lot: 1, price: 98999, unit: 98999, jet: [{ key: 'Agilité', val: 30 }, { key: 'Dommages Air', val: 1 }] }); drawStudy(); });
  ok('prix douteux signalé et non compté', /Prix douteux/.test(await p.innerText('#moffers')) && await ev(() => assessStudy().floor === 33498)); ok('versions spéciales affichées', /Over Agilité/.test(await p.innerText('#mstrat')) && /Arme de chasse/.test(await p.innerText('#mstrat')));
  await p.click('#mkinds [data-mk="Over Agilité"]'); ok('filtre par version', await p.locator('#moffers tr').count() === 1); await p.click('#mkinds [data-mk=""]'); await p.screenshot({ path: process.argv[2] + '/aide.png', fullPage: true });
  await p.click('[data-deloff="0"]'); await p.waitForTimeout(1500); ok('offre retirée et pas relue', await ev(() => !study.offers.some(o => o.price === 999))); await p.click('[data-deloff="3"]'); const rm = await ev(() => Object.keys(study.hide)); ok('annulation possible', await p.isVisible('#mundo')); await p.click('#mundo');
  await p.click('#muse'); ok('étape Item', await p.isVisible('#scanv')); await p.click('.steps [data-go=etude] >> nth=0'); ok('retour à Marché, étude intacte', await p.isVisible('#etude') && await ev(() => study.offers.length >= 13 && studying));
  await p.click('#muse'); await p.goBack(); ok('bouton Précédent du navigateur', await p.isVisible('#etude')); await p.click('.steps .prev button'); ok('accueil', await p.isVisible('#intro'));
  await p.goBack(); await ev(() => { hov = -1; }); await p.fill('#mfix', 'Caracoiffe'); await p.keyboard.press('Tab'); ok('nom corrigé à la main', await ev(() => study.name === 'Caracoiffe' && study.tpl.length > 0));
  console.log('erreurs', errs); await b.close(); process.exit(errs.length ? 1 : 0); })().catch(e => { console.log('FAIL', e.message.slice(0, 300), e.stack.match(/jets.js:\d+/)?.[0]); process.exit(1); });
