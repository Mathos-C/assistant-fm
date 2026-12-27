// Parcours complet : partage simulé avec les vraies captures, scan, réglages, suivi.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1000, height: 1100 } });
  const out = process.argv[2], errs = []; p.on('pageerror', e => { errs.push(e.message.slice(0, 300)); console.log('ERR', e.message.slice(0, 300)); });
  await p.goto('file://' + path.resolve('dist/Assistant-FM.html'));
  const im = [1, 2].map(i => 'data:image/webp;base64,' + fs.readFileSync(`test/${i}.webp`).toString('base64'));
  await p.evaluate(async im => {
    const I = await Promise.all(im.map(async u => { const i = new Image(); i.src = u; await i.decode(); return i; }));
    const c = document.createElement('canvas'); c.width = 2000; c.height = 1125; const g = c.getContext('2d'); window.shot = 0; window.hide = false;
    setInterval(() => { g.drawImage(I[window.shot], 0, 0); if (window.hide) { g.fillStyle = '#000'; g.fillRect(453, 250, 730, 625); } }, 100);
    navigator.mediaDevices.getDisplayMedia = async () => c.captureStream(10);
  }, im);
  const step = async (n, f) => { await f(); console.log('ok', n); };
  await step('partage', async () => { await p.click('#cap'); await p.click('#goFm'); await p.waitForSelector('#scan:enabled', { timeout: 15000 }); });
  await step('scan', async () => { await p.waitForTimeout(400); await p.click('#scan'); await p.waitForSelector('#setup:visible', { timeout: 15000 }); });
  const df = () => p.innerText('#diff'); await p.click('[data-goal=over]'); const o1 = await df(); await p.fill('[data-st="0"]', '200'); await p.keyboard.press('Tab'); const o2 = await df(); await p.click('[data-goal=exo]'); const x1 = await df(); await p.selectOption('[data-sk="0"]', 'Arme de chasse'); const x2 = await df(); await p.click('[data-goal=beau]'); const b1 = await df();
  await step('difficulté suit l\'objectif', async () => { if (new Set([o1, o2, x1, x2, b1]).size !== 5 || !/Loterie/.test(x1)) throw Error([o1, o2, x1, x2, b1].join(' / ')); });
  await p.fill('#cost', '5000');
  await p.click('#start'); if (!/12 prix sur 12/.test(await p.innerText('#gtitle'))) throw Error('contrôle des prix absent : ' + await p.innerText('#gtitle'));
  await p.fill('[data-p="Vi"]', '10'); await p.fill('[data-p="Pui"]', '200'); await p.keyboard.press('Tab'); if (!/10 prix/.test(await p.innerText('#gtitle'))) throw Error('prix saisis non comptés'); await p.click('#go'); console.log(await p.innerText('#adv'));
  await step('fenêtre masquée = pause, pas de fausse perte', async () => { await p.evaluate(() => hide = true); await p.waitForFunction(() => /pause/.test(document.querySelector('#status').textContent), null, { timeout: 15000 }); await p.evaluate(() => hide = false); });
  await step('résultat détecté', async () => { await p.evaluate(() => shot = 1); await p.waitForFunction(() => document.querySelector('#journal .jr'), null, { timeout: 25000 }); });
  console.log(await p.innerText('#adv')); console.log(await p.innerText('#state')); console.log(await p.innerText('#journal'));
  await step('limite atteinte puis continuer', async () => {
    await p.click('#edit'); await p.waitForTimeout(100); await p.fill('#budget', '100'); await p.click('#start'); for (const i of await p.locator('#gprices [data-p]').all()) await i.fill('500'); await p.keyboard.press('Tab'); await p.click('#go');
    if (!/Limite atteinte/.test(await p.innerText('#adv'))) throw Error('pas de limite'); await p.screenshot({ path: out + '/3.png' });
    await p.click('[data-act=plus]'); if (!/Prochaine rune/.test(await p.innerText('#adv'))) throw Error('+ insuffisant'); await p.click('#edit'); await p.fill('#budget', '100'); await p.click('#start'); if (await p.isVisible('#go')) await p.click('#go'); await p.click('[data-act=libre]'); if (!/aucune/.test(await p.innerText('#adv')) || !/Prochaine rune/.test(await p.innerText('#adv'))) throw Error('pas de reprise');
  });
  await step('marché', async () => { await p.fill('#market', '9000'); await p.keyboard.press('Tab'); console.log((await p.innerText('#profit')).replace(/\n/g, ' ')); });
  await p.click('#edit'); await p.screenshot({ path: out + '/1.png' }); await p.click('#start'); await p.screenshot({ path: out + '/gate.png' }); if (await p.isVisible('#go')) await p.click('#go');
  console.log('PiP', await p.evaluate(() => 'documentPictureInPicture' in window)); await p.screenshot({ path: out + '/2.png', fullPage: true });
  await step('bilan et historique', async () => { await p.click('#end'); await p.fill('#bsold', '30000'); await p.keyboard.press('Tab'); await p.click('#bilan [data-tab=dash]'); const t = await p.innerText('#kpis'); if (!/\+24.400/.test(t)) throw Error(t); });
  console.log('erreurs', errs); await b.close(); process.exit(errs.length ? 1 : 0);
})().catch(e => { console.log('FAIL', e.message.slice(0, 600), e.stack.match(/app.js:\d+/)?.[0]); process.exit(1); });
