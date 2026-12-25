// Lit les vraies captures de l'HDV, replacées sur un écran 2560×1440.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
(async () => { const b = await chromium.launch(), p = await b.newPage(); p.on('pageerror', e => console.log('ERR', e.message.slice(0, 300)));
  await p.goto('file://' + path.resolve('dist/Assistant-FM.html'));
  for (const f of process.argv[2].split(',')) for (const s of (process.argv[3] || '1').split(',').map(Number)) {
    const r = await p.evaluate(async ([u, s, fond, carte]) => { await Reader.init(ocrOptions()); const i = new Image(); i.src = u; await i.decode();
      const c = document.createElement('canvas'); c.width = 2560 * s; c.height = 1440 * s; const g = c.getContext('2d'); g.fillStyle = fond; g.fillRect(0, 0, 9999, 9999); if (fond === 'carte') { const m = new Image(); m.src = carte; await m.decode(); for (let y = 0; y < c.height; y += 400 * s) for (let x = 0; x < c.width; x += 440 * s) g.drawImage(m, 0, 385, 440, 400, x, y, 440 * s, 400 * s); } g.drawImage(i, 300 * s, 200 * s, i.width * s, i.height * s);
      const t = performance.now(), o = await Market.read(c, c.width, c.height); return [performance.now() - t | 0, o]; }, [`data:image/${f.split('.')[1]};base64,` + fs.readFileSync('test/' + f).toString('base64'), s, process.argv[4] || '#334', 'data:image/webp;base64,' + fs.readFileSync('test/r11.webp').toString('base64')]);
    console.log(f, 'x' + s, r[0] + 'ms', JSON.stringify(r[1])); }
  await b.close(); })();
