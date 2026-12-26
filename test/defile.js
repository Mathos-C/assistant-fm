// Liste qui défile sur fond clair, overlay ouvert, lecture lancée par l'overlay.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
(async () => { const b = await chromium.launch({ headless: false }), p = await b.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 300)));
  await p.goto('file://' + path.resolve('dist/Assistant-FM.html'));
  await p.evaluate(async u => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = 2560; c.height = 1440; const g = c.getContext('2d'); window.off = 0; window.cache = true;
    setInterval(() => { for (let y = 0; y < 1440; y += 400) for (let x = 0; x < 2560; x += 440) g.drawImage(i, 0, 385, 440, 400, x, y, 440, 400); g.drawImage(i, 460, 0, 1249, 790, 760, 200, 1249, 790);
      const o = Math.round(off) % 604; g.drawImage(i, 735, 135 + o, 490, 604 - o, 1035, 335, 490, 604 - o); if (o) g.drawImage(i, 735, 135, 490, o, 1035, 939 - o, 490, o);
      if (cache) { g.fillStyle = '#2a2947'; g.fillRect(1000, 230, 500, 400); } }, 100);
    navigator.mediaDevices.getDisplayMedia = async () => c.captureStream(10); }, 'data:image/webp;base64,' + fs.readFileSync('test/r11.webp').toString('base64'));
  await p.click('#cap'); await p.waitForFunction(() => /prête/.test(document.querySelector('#status').textContent)); await p.click('[data-top=gprix]'); await p.click('nav [data-tab=prix]'); await p.click('#pip');
  await p.waitForFunction(() => pip && /Je ne vois pas/.test(pip.document.body.innerText), null, { timeout: 12000 }); console.log('ok overlay posé sur la liste : l\'appli le signale');
  await p.evaluate(() => { cache = false; setInterval(() => { off += 4; }, 100); }); const t = Date.now(); // environ une demi-rune par seconde
  await p.waitForFunction(() => ['Age', 'Cha', 'Cri', 'Do', 'Do Air', 'Do Cri', 'Do Eau', 'Do Feu'].every(n => prices[n]), null, { timeout: 22000 }); console.log('ok 8 runes lues en défilant,', Date.now() - t, 'ms');
  await p.waitForTimeout(6000); const r = await p.evaluate(() => [prices, pip.document.body.innerText]); console.log(JSON.stringify(r));
  const vrai = { Age: 168, Cha: 135, Cri: 3491, Do: 1308, 'Do Air': 1859, 'Do Cri': 2350, 'Do Eau': 1734, 'Do Feu': 1747 }; for (const k in r[0]) if (vrai[k] !== r[0][k]) throw Error('faux prix ' + k);
  console.log('ok aucun faux prix', errs); await b.close(); process.exit(errs.length ? 1 : 0);
})().catch(e => { console.log('FAIL', e.message.slice(0, 400), e.stack.match(/defile.js:\d+/)?.[0]); process.exit(1); });
