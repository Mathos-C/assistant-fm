// Assemble tout dans un seul fichier HTML utilisable hors ligne.
const fs = require('fs'), T = 'node_modules/tesseract.js', b64 = p => fs.readFileSync(p).toString('base64');
const safe = s => s.replace(/<\/script/gi, '<\\/script');
const js = f => `<script>\n${safe(fs.readFileSync(f, 'utf8'))}\n</script>`;
const parts = [js(T + '/dist/tesseract.min.js'), ...['data', 'items', 'meta', 'stuffs', 'guide', 'patch', 'recettes', 'engine', 'reader', 'market', 'plan'].map(f => js(`src/${f}.js`)),
  `<script>const OCR_FILES={worker:"${b64(T + '/dist/worker.min.js')}",core:"${b64('node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js')}",fra:"${b64('node_modules/@tesseract.js-data/fra/4.0.0_best_int/fra.traineddata.gz')}"};</script>`,
  js('src/app.js'), js('src/bank.js'), js('src/ideas.js'), js('src/maj.js'), js('src/prixitems.js'), js('src/banque.js'), js('src/statut.js'), js('src/sources.js'), js('src/suivi.js'), js('src/estim.js'), js('src/compagnon.js'), js('src/appris.js'), js('src/gardefous.js'), js('src/atelier.js')].join('\n');
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/index.html', fs.readFileSync('src/index.html', 'utf8').replace('<!--SCRIPTS-->', () => parts).replace('__LILITA__', b64('node_modules/@fontsource/lilita-one/files/lilita-one-latin-400-normal.woff2')).replace('__NUNITO__', b64('node_modules/@fontsource-variable/nunito-sans/files/nunito-sans-latin-wght-normal.woff2')).replace('__VERSION__', require('./package.json').version));
fs.copyFileSync('dist/index.html', 'dist/Assistant-FM.html');
fs.cpSync('assets', 'dist/assets', { recursive: true }); // images des items et des stats, chargées seulement quand elles s'affichent
console.log((fs.statSync('dist/Assistant-FM.html').size / 1e6).toFixed(1) + ' Mo');
