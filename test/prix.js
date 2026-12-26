// Base de prix lue sur la vraie liste de l'HDV runes, puis tableau de bord avec des ventes d'exemple.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
(async () => { const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1080, height: 900 } }), errs = [], out = process.argv[2]; p.on('pageerror', e => errs.push(e.message.slice(0, 300))); p.on('dialog', d => d.accept());
  // Ancien historique, comme chez l'utilisateur
  await p.addInitScript(() => { if (!localStorage['fm.hist']) { localStorage['fm.hist'] = JSON.stringify([{ name: 'Ancien', goal: '✨ Beau jet', cost: 100, spent: 50, sold: 400 }]); localStorage['fm.prices'] = '{"Cha":999,"Do":1200}'; localStorage['fm.pdates'] = JSON.stringify({ Cha: Date.now() - 3 * 864e5, Do: Date.now() }); } });
  await p.goto('file://' + path.resolve('dist/Assistant-FM.html'));
  await p.evaluate(async u => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = 2560; c.height = 1440; const g = c.getContext('2d'); setInterval(() => { g.fillStyle = '#334'; g.fillRect(0, 0, 2560, 1440); g.drawImage(i, 300, 200); }, 150); navigator.mediaDevices.getDisplayMedia = async () => c.captureStream(10); }, 'data:image/webp;base64,' + fs.readFileSync('test/r11.webp').toString('base64'));
  await p.click('#cap'); await p.waitForFunction(() => /prête/.test(document.querySelector('#status').textContent)); await p.click('[data-top=gprix]'); await p.click('nav [data-tab=prix]'); const t0 = Date.now(); await p.click('#pscan');
  await p.waitForFunction(() => prices.Cha === 135 && prices['Do Feu'] === 1747, null, { timeout: 15000 }); console.log('ok liste lue en', Date.now() - t0, 'ms');
  await p.waitForFunction(() => prices.Cri === 3198 && psrc.Cri === 'exact', null, { timeout: 20000 }); await p.waitForTimeout(2500);
  const r = await p.evaluate(() => [prices.Cri, prices.Do, psrc.Cha, Object.keys(prices).length]); console.log('Cri exact gardé, Do récent gardé :', JSON.stringify(r)); if (r[0] !== 3198 || r[1] !== 1200) throw Error('écrasement');
  await p.screenshot({ path: out + '/prix.png' }); await p.click('#pscan');
  if (await p.evaluate(() => hist[0].goal !== 'beau' || hist[0].status !== 'vendu')) throw Error('ancien historique perdu'); console.log('ok ancien historique repris');
  await p.evaluate(() => { const g = ['revente', 'beau', 'over', 'exo']; hist = [[0, 'Amulette A', 40000, 15000, 82000], [0, 'Amulette A', 42000, 9000, 79000], [1, 'Cape B', 30000, 48000, 60000], [2, 'Bottes C', 25000, 30000, 110000], [3, 'Anneau D', 60000, 190000, 120000], [0, 'Amulette A', 41000, 22000, 80000], [1, 'Cape B', 30000, 5000, 0]].map(([k, name, cost, spent, sold], i) => clean({ name, goal: g[k], cost, spent, sold, date: Date.now() - (9 - i) * 864e5 })); view('dash'); });
  await p.locator('#cline svg').hover(); console.log('infobulle', await p.innerText('.tipb')); await p.screenshot({ path: out + '/dash.png', fullPage: true });
  console.log('erreurs', errs); await b.close(); process.exit(errs.length ? 1 : 0);
})().catch(e => { console.log('FAIL', e.message.slice(0, 400), e.stack.match(/prix.js:\d+/)?.[0]); process.exit(1); });
