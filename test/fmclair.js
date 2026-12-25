// Fenêtre Forgemager (capture 3) sur fond de carte clair.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
(async () => { const b = await chromium.launch(), p = await b.newPage(); await p.goto('file://' + path.resolve('dist/Assistant-FM.html')); const u = (f, t) => `data:image/${t};base64,` + fs.readFileSync('test/' + f).toString('base64');
  for (const fond of ['carte', '#f4f0c0', '#223']) { const r = await p.evaluate(async ([fm, bg, fond]) => { await Reader.init(ocrOptions()); const L = async u => { const i = new Image(); i.src = u; await i.decode(); return i; }, f = await L(fm), m = await L(bg), c = document.createElement('canvas'); c.width = 2560; c.height = 1440; const g = c.getContext('2d');
    g.fillStyle = fond; g.fillRect(0, 0, 2560, 1440); if (fond === 'carte') for (let y = 0; y < 1440; y += 400) for (let x = 0; x < 2560; x += 440) g.drawImage(m, 0, 385, 440, 400, x, y, 440, 400); g.drawImage(f, 580, 320);
    const t = performance.now(), a = await Reader.locate(c, 2560, 1440), o = a && await Reader.read(c, a); return [performance.now() - t | 0, o?.reliquat, o?.lines.map(l => `${l.key} ${l.val} (${l.min}-${l.max})`).join(', ')]; }, [u('3.png', 'png'), u('r11.webp', 'webp'), fond]); console.log(fond, ...r); }
  await b.close(); })();
