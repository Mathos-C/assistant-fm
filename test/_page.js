// Sert dist/ en http, comme la page en ligne. (En file://, Chrome peut perdre une écriture suivie d'un rechargement immédiat.)
const http = require('http'), fs = require('fs'), path = require('path');
module.exports = () => new Promise(ok => { const s = http.createServer((q, r) => { r.setHeader('Content-Type', 'text/html; charset=utf-8'); r.end(fs.readFileSync(path.resolve('dist/index.html'))); }); s.listen(0, '127.0.0.1', () => { s.unref(); ok(`http://127.0.0.1:${s.address().port}/`); }); });
