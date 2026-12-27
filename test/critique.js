// Cas réel : Pa Pui passe en critique (16 → 19) et la ligne devient illisible un moment.
// mode : efface = ligne invisible ; flash = ligne remplie d'une couleur claire
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
(async () => {
  const [, , mode, file = 'dist/Assistant-FM.html'] = process.argv;
  const b = await chromium.launch(), p = await b.newPage();
  await p.goto('file://' + path.resolve(file));
  const im = ['2.webp', '3.png'].map(f => `data:image/${f.split('.')[1]};base64,` + fs.readFileSync('test/' + f).toString('base64'));
  await p.evaluate(async ([im, mode]) => {
    const I = await Promise.all(im.map(async u => { const i = new Image(); i.src = u; await i.decode(); return i; }));
    const c = document.createElement('canvas'); c.width = 2000; c.height = 1125; const g = c.getContext('2d'), k = 95.75 / 122; window.etat = 'avant';
    setInterval(() => {
      g.drawImage(I[0], 0, 0);
      if (etat === 'apres') g.drawImage(I[1], 0, 0, 940, 800, 700.4 - 327 * k, 376 - 160 * k, 940 * k, 800 * k);
      if (etat === 'trouble') { if (mode === 'efface') { g.fillStyle = '#4a4f86'; g.fillRect(668, 462, 495, 33); } else { g.globalAlpha = .55; g.fillStyle = '#d8ff70'; g.fillRect(668, 462, 495, 33); g.globalAlpha = 1; } }
    }, 100);
    navigator.mediaDevices.getDisplayMedia = async () => c.captureStream(10);
  }, [im, mode]);
  await p.click('#cap'); await p.click('#goFm'); await p.waitForSelector('#scan:enabled', { timeout: 15000 }); await p.waitForTimeout(300);
  await p.click('#scan'); await p.waitForSelector('#setup:visible', { timeout: 15000 });
  await p.click('[data-goal=beau]'); await p.fill('#budget', '10000'); await p.click('#start'); await p.fill('#gprices [data-p="Pa Pui"]', '500'); await p.click('#go');
  await p.selectOption('#other', 'Pa Pui'); console.log('conseil :', (await p.textContent('#adv .big')).trim()); await p.waitForTimeout(1500);
  await p.evaluate(() => etat = 'trouble'); await p.waitForTimeout(7000);
  console.log('pendant :', JSON.stringify(await p.innerText('#journal')), '|', await p.textContent('#status'));
  await p.evaluate(() => etat = 'apres'); await p.waitForTimeout(6000);
  const n = await p.evaluate(() => tries.length + ':' + tries[0]?.res + ':' + tries[0]?.rune); const j = await p.innerText('#journal'), d = await p.inputValue('#fix');
  console.log('après :', JSON.stringify(j), '| dépense', d);
  const ok = /Critique/.test(j) && /Pa Pui : \+3 Puissance/.test(j) && !/−16|\?/.test(j) && d === '500' && n === '1:SC:Pa Pui';
  console.log(ok ? 'OK' : 'KO'); await b.close(); process.exit(ok ? 0 : 1);
})().catch(e => { console.log('FAIL', e.message.slice(0, 400)); process.exit(1); });
