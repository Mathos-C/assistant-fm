const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => console.log('LOG', m.text().slice(0,300)));
  await p.goto('file://' + path.resolve('dist/Assistant-FM.html'));
  for (const f of (process.argv[3] || '1,2').split(',')) for (const s of (process.argv[2] || '1').split(',').map(Number)) {
    const url = 'data:image/webp;base64,' + fs.readFileSync(`test/${f}.webp`).toString('base64');
    const r = await p.evaluate(async ([url, s]) => {
      await Reader.init(ocrOptions());
      const i = new Image(); i.src = url; await i.decode();
      const c = document.createElement('canvas'); c.width = i.width * s; c.height = i.height * s; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
      const t0 = performance.now(), a = await Reader.locate(c, c.width, c.height), t1 = performance.now();
      const o = a && await Reader.read(c, a);
      return { a, o, loc: t1 - t0 | 0, read: performance.now() - t1 | 0 };
    }, [url, s]);
    console.log(f, 'x' + s, JSON.stringify(r));
  }
  await b.close();
})().catch(e => { console.log('FAIL', e.message.slice(0,500)); process.exit(1); });
