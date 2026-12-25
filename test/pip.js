// Vraie API de partage d'écran + overlay, depuis un fichier local.
const { chromium } = require('playwright'), path = require('path');
(async () => {
  const b = await chromium.launch({ headless: !process.env.DISPLAY, args: ['--auto-accept-this-tab-capture', '--use-fake-ui-for-media-stream', '--auto-select-desktop-capture-source=Entire screen'] });
  const c = await b.newContext(), p = await c.newPage();
  await p.goto('file://' + path.resolve('dist/Assistant-FM.html'));
  console.log('secure', await p.evaluate(() => [isSecureContext, !!navigator.mediaDevices?.getDisplayMedia]));
  await p.click('#cap'); await p.waitForTimeout(6000); console.log('statut', await p.textContent('#status'));
  await p.evaluate(() => { S = { name: 't', goal: 'beau', reliquat: 0, budget: 100, spent: 0, journal: [], lines: Engine.defaults([{ key: 'Force', val: 5, min: 1, max: 20 }], 'beau') }; $('live').hidden = false; $('pip').hidden = false; refresh(); });
  await p.click('#pip'); await p.waitForTimeout(1500);
  console.log('overlay', await p.evaluate(() => pip && [pip.innerWidth, pip.innerHeight, pip.document.body.scrollHeight, pip.document.body.innerText.slice(0, 80)]));
  await b.close();
})().catch(e => { console.log('FAIL', e.message.slice(0, 500)); process.exit(1); });
