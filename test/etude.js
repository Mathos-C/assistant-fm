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
  const cn = await p.evaluate(() => Object.values(carnet)[0]); if (cn?.name !== 'Dagues de Boisaille' || cn.median !== 2255 || cn.level !== 'no' || !cn.t) throw Error('carnet : ' + JSON.stringify(cn)); console.log('ok carnet rempli', cn.floor, cn.title);
  await p.click('[data-top=gtrouver]'); await p.click('nav [data-tab=idees]'); await p.click('#folall'); await p.click('nav [data-tab=notebook]'); if (!/10 items/.test(await p.innerText('#cneed'))) throw Error(await p.innerText('#cneed'));
  await p.evaluate(() => { const f = (n, o) => Object.assign(carnet[n] || (follow(n), carnet[n]), { t: Date.now(), ...o }); const s = filtered(tranche); f(s[0].name, { level: 'yes', floor: 80000, target: 210000, budget: 88000, perDay: 26 }); f(s[1].name, { level: 'maybe', floor: 45000, target: 90000, budget: 30000, perDay: 14 }); drawIdeas(); });
  await p.click('nav [data-tab=idees]'); await p.setViewportSize({ width: 1080, height: 900 }); await p.screenshot({ path: process.argv[2] + '/idees.png', fullPage: true });
  await p.click('[data-tr="1"]'); console.log('41-70 :', (await p.evaluate(() => filtered(1).slice(0, 12).map(x => `${x.name} ${Math.round(x.share * 100)}% ${x.kind} ${x.d.label}`))).join(' | '));
  await p.click('nav [data-tab=dash]'); if (!/210/.test(await p.innerText('#tips'))) throw Error('pistes absentes'); console.log('ok pistes');
  await p.click('[data-top=gtrouver]'); await p.click('nav [data-tab=notebook]'); await p.click('#survey'); await p.waitForTimeout(300); const v = await p.innerText('#verdict'); if (!/Prochain item de ton carnet/.test(v)) throw Error('pas de prochain item : ' + v); console.log('ok prochain item proposé');
  await p.evaluate(() => { study = studies['Dagues de Boisaille']; drawStudy(); }); await p.click('#muse'); console.log(await p.textContent('#status'), JSON.stringify(await p.evaluate(() => plan)), 'erreurs', errs); await b.close(); process.exit(errs.length ? 1 : 0);
})().catch(e => { console.log('FAIL', e.message.slice(0, 400), e.stack.match(/etude.js:\d+/)?.[0]); process.exit(1); });
