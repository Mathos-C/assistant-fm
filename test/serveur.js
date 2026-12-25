// Séparation par serveur : reprise des anciennes données, prix distincts, suivi commun, sauvegarde.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
(async () => { const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1080, height: 1000 }, acceptDownloads: true }), errs = [], ok = (n, c) => { if (!c) throw Error(n); console.log('ok', n); }; p.on('pageerror', e => errs.push(e.message.slice(0, 200))); p.on('dialog', d => d.accept());
  await p.addInitScript(() => { if (!localStorage['fm.hist']) { localStorage['fm.hist'] = JSON.stringify([{ name: 'Gelano', goal: 'exo', cost: 100, spent: 50, sold: 400, status: 'vendu' }]); localStorage['fm.prices'] = '{"Vi":11,"Chasse":900}'; localStorage['fm.pdates'] = JSON.stringify({ Vi: Date.now() }); localStorage['fm.carnet'] = JSON.stringify({ Gelano: { name: 'Gelano', lvl: 60, added: 1, t: Date.now(), floor: 5000, level: 'yes', budget: 10, hist: [] } }); } });
  await p.goto('file://' + path.resolve('dist/index.html')); const ev = f => p.evaluate(f);
  ok('anciennes données reprises sur Dakal', await ev(() => server === 'Dakal' && prices.Vi === 11 && prices.Chasse === 900 && carnet.Gelano.floor === 5000 && hist[0].srv === 'Dakal'));
  await p.selectOption('#srv', 'Draconiros'); ok('Draconiros vide, item suivi mais sans prix', await ev(() => !prices.Vi && carnet.Gelano && !carnet.Gelano.floor && !carnet.Gelano.t));
  await p.click('[data-tab=prix]'); await p.fill('#bank [data-p="Vi"]', '25'); await p.keyboard.press('Tab'); ok('titre du serveur', /Draconiros/.test(await p.innerText('#pinfo')));
  await p.selectOption('#srv', 'Dakal'); ok('prix de Dakal intact à l\'écran', await p.inputValue('#bank [data-p="Vi"]') === '11');
  await p.reload(); ok('serveur retenu', await ev(() => server === 'Dakal')); await p.selectOption('#srv', 'Draconiros'); ok('prix de Draconiros gardé', await ev(() => prices.Vi === 25));
  await p.click('[data-tab=dash]'); ok('tableau de bord filtré', /sur 0 vente/.test(await p.innerText('#kpis'))); await p.click('[data-all="1"]'); ok('vue tous serveurs', /sur 1 vente/.test(await p.innerText('#kpis')));
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#export')]), f = '/tmp/sauv.json'; await dl.saveAs(f);
  await ev(() => { setPrice('Vi', 1, 'main'); }); await p.setInputFiles('#ifile', f); await p.waitForTimeout(400); ok('restauration v2', await ev(() => prices.Vi === 25 && load('prices', {}, 'Dakal').Vi === 11 && server === 'Draconiros'));
  fs.writeFileSync('/tmp/v1.json', JSON.stringify({ app: 'assistant-fm', v: 1, prices: { Vi: 77 }, pdates: {}, hist: [{ name: 'X', goal: 'over' }], carnet: {} })); await p.setInputFiles('#ifile', '/tmp/v1.json'); await p.waitForTimeout(400); ok('restauration d\'une ancienne sauvegarde', await ev(() => load('prices', {}, 'Dakal').Vi === 77 && hist[0].srv === 'Dakal'));
  await ev(() => { S = { started: true, lines: [], journal: [], name: 'T' }; }); await p.selectOption('#srv', 'Dakal'); ok('pas de changement en pleine FM', await ev(() => server === 'Draconiros' && $('srv').value === 'Draconiros')); await ev(() => { S = null; });
  await p.click('[data-tab=idees]'); await p.click('[data-tr="4"]'); ok('second avis affiché', /Guidactik/.test(await p.innerText('#meta'))); await p.screenshot({ path: process.argv[2] + '/srv.png' });
  console.log('erreurs', errs); await b.close(); process.exit(errs.length ? 1 : 0);
})().catch(e => { console.log('FAIL', e.message.slice(0, 300)); process.exit(1); });
