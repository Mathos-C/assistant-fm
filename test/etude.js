// Parcours HDV : liste → offres survolées → cours du marché → verdict.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
(async () => { const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1000, height: 900 } }), errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 300)));
  await p.goto('file://' + path.resolve('dist/Assistant-FM.html'));
  await p.evaluate(async im => { const I = {}; for (const [k, u] of Object.entries(im)) { I[k] = new Image(); I[k].src = u; await I[k].decode(); }
    const c = document.createElement('canvas'); c.width = 2560; c.height = 1440; const g = c.getContext('2d'); window.shot = '6'; setInterval(() => { g.fillStyle = '#334'; g.fillRect(0, 0, 2560, 1440); g.drawImage(I[shot], 300, 200); }, 150);
    navigator.mediaDevices.getDisplayMedia = async () => c.captureStream(10); }, Object.fromEntries(['6.webp', '7.webp', '8.webp', '10.png'].map(f => [f.split('.')[0], `data:image/${f.split('.')[1]};base64,` + fs.readFileSync('test/' + f).toString('base64')])));
  await p.click('#cap'); await p.waitForFunction(() => /prête/.test(document.querySelector('#status').textContent)); await p.click('#hdv');
  const wait = async (n, f, s) => { if (s) await p.evaluate(s => { shot = s; }, s); await p.waitForFunction(f, null, { timeout: 14000 }); console.log('ok', n); };
  await wait('min/max', () => study?.tpl?.[0].max === 10); await wait('offre survolée', () => study.offers[0]?.jet?.[0].val === 10, '8'); await wait('ventes', () => study.sales?.sold === 3856, '7');
  await wait('jour survolé', () => study.days['19/12']?.sold === 200 && study.days['19/12'].price === 2255, '10');
  console.log('défilement', await p.evaluate(() => { const keep = studying; studying = false; const f = (price, x = {}) => ({ lot: 1, price, unit: price, ...x });
    absorb({ name: 'Test', offers: [f(10), f(20)], hover: 0, tip: { name: 'Test', bad: [], range: false, stats: [{ key: 'Force', val: 5 }] } }); absorb({ name: 'Test', offers: [f(20), f(30)] }); const r = study.offers.map(o => o.price + ':' + (o.jet?.[0].val ?? '-')).join(' ');
    study = studies['Dagues de Boisaille']; studying = keep; return r; }));
  // Complète les jets pour voir le verdict final
  await p.evaluate(() => { for (const o of study.offers.slice(1, 4)) o.jet = study.offers[0].jet; drawStudy(); }); await p.waitForTimeout(2500);
  console.log(await p.innerText('#etude')); await p.screenshot({ path: process.argv[2] + '/hdv.png' });
  await p.click('#muse'); console.log(await p.textContent('#status'), JSON.stringify(await p.evaluate(() => plan)), 'erreurs', errs); await b.close(); process.exit(errs.length ? 1 : 0);
})().catch(e => { console.log('FAIL', e.message.slice(0, 400), e.stack.match(/etude.js:\d+/)?.[0]); process.exit(1); });
