// Lecture de la fenêtre « Forgemager » à partir d'une image de l'écran.
// Ne fait que regarder des pixels : aucun contact avec le jeu.
const Reader = (() => {
  // Plusieurs lecteurs en parallèle, et une mémoire : la même image de texte n'est jamais relue.
  const pool = [], queue = [], memory = new Map(); let ready = null;
  // Trois agrandissements en rotation : deux lectures identiques de suite viennent donc de deux images différentes.
  const SCALES = [1, 1.2, 0.86]; let turn = 0;
  const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z%]/g, '').replace(/s(?=$)/, '');
  const CHASSE = /arme\s*de\s*chasse/i;
  const KEYS = Object.keys(STATS).map(k => [k, norm(k)]);

  function dist(a, b) {
    let p = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const q = [i];
      for (let j = 1; j <= b.length; j++) q[j] = Math.min(q[j - 1] + 1, p[j] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      p = q;
    }
    return p[b.length];
  }
  function matchStat(text) {
    const t = norm(text);
    if (t.length < 2) return null;
    let best = null, bd = 99;
    for (const [k, n] of KEYS) {
      if (n.includes('%') !== t.includes('%')) continue;
      const d = dist(t, n);
      if (d < bd) { bd = d; best = k; }
    }
    // Les noms courts (PA, PM) doivent être exacts.
    return best && bd <= Math.floor(norm(best).length / 4) ? best : null;
  }

  // Découpe, agrandit et passe en texte noir sur fond blanc.
  // parLigne : le fond est mesuré à chaque hauteur, donc une ligne surlignée reste lisible.
  function crop(src, x, y, w, h, z, parLigne = false, sansJaune = false) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * z)); c.height = Math.max(1, Math.round(h * z));
    const g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, x, y, w, h, 0, 0, c.width, c.height);
    const im = g.getImageData(0, 0, c.width, c.height), d = im.data, step = parLigne ? c.width * 4 : d.length;
    // La pièce jaune est effacée avec son contour : sur une ligne survolée, son bord se lisait comme un chiffre en plus.
    let coin = null;
    if (sansJaune) { coin = new Uint8Array(d.length / 4); const R = 5, w1 = c.width; for (let i = 0; i < coin.length; i++) { const m = Math.max(d[i * 4], d[i * 4 + 1]); if (m > 110 && d[i * 4 + 2] < 0.62 * m) { const cx = i % w1, cy = (i / w1) | 0; for (let y = Math.max(0, cy - R); y <= Math.min(c.height - 1, cy + R); y++) coin.fill(1, y * w1 + Math.max(0, cx - R), y * w1 + Math.min(w1, cx + R + 1)); } } }
    for (let i = 0; i < d.length; i += 4) d[i] = coin && coin[i / 4] || sansJaune && d[i + 2] < 0.62 * Math.max(d[i], d[i + 1]) ? 0 : Math.max(d[i], d[i + 1]);
    for (let s = 0; s < d.length; s += step) {
      const hist = new Uint32Array(256), half = step / 8; let n = 0, med = 0;
      for (let i = s; i < s + step; i += 4) hist[d[i]]++;
      while (med < 255 && (n += hist[med]) < half) med++;
      const lo = med + 25, hi = parLigne ? Math.max(lo + 25, Math.min(225, med + 130)) : Math.max(lo + 40, 225);
      for (let i = s; i < s + step; i += 4) d[i] = d[i + 1] = d[i + 2] = 255 - Math.max(0, Math.min(255, (d[i] - lo) * 255 / (hi - lo)));
    }
    g.putImageData(im, 0, 0);
    return c;
  }
  // Écran entier : les fenêtres du jeu sont sombres et leur texte clair, quel que soit le décor.
  // Seuil fixe, et les zones claires (la carte) sont effacées pour ne pas gêner la lecture.
  function screen(src, W, H, z) {
    const c = document.createElement('canvas'); c.width = Math.round(W * z); c.height = Math.round(H * z);
    const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, W, H, 0, 0, c.width, c.height);
    const im = g.getImageData(0, 0, c.width, c.height), d = im.data, B = Math.max(16, Math.round(H / 1440 * 36 * z)), w = c.width;
    for (let i = 0; i < d.length; i += 4) d[i] = Math.max(d[i], d[i + 1]);
    for (let y0 = 0; y0 < c.height; y0 += B) for (let x0 = 0; x0 < w; x0 += B) {
      const y1 = Math.min(c.height, y0 + B), x1 = Math.min(w, x0 + B); let n = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (d[(y * w + x) * 4] > 165) n++;
      const vide = n > 0.6 * (y1 - y0) * (x1 - x0);
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * w + x) * 4; d[i] = d[i + 1] = d[i + 2] = vide ? 255 : 255 - Math.max(0, Math.min(255, (d[i] - 150) * 3.6)); }
    }
    g.putImageData(im, 0, 0); return c;
  }
  function imprint(c) {
    const d = new Uint32Array(c.getContext('2d').getImageData(0, 0, c.width, c.height).data.buffer); let h = 7, k = 11;
    for (let i = 0; i < d.length; i++) if ((d[i] & 255) < 128) { h = Math.imul(h ^ i, 16777619); k = (Math.imul(k, 31) + i) | 0; }
    return h + '.' + k;
  }
  function pump() {
    while (queue.length) {
      const w = pool.find(w => !w.job); if (!w) return; const j = queue.shift(); w.job = j;
      (async () => {
        if (w.set !== j.set) { await w.t.setParameters({ tessedit_pageseg_mode: String(j.psm), tessedit_char_whitelist: j.whitelist }); w.set = j.set; }
        const { data } = await w.t.recognize(j.canvas, {}, { text: true, blocks: true });
        return { text: data.text.trim(), lines: (data.blocks || []).flatMap(b => b.paragraphs).flatMap(p => p.lines) };
      })().then(j.ok, j.ko).finally(() => { w.job = null; pump(); });
    }
  }
  function ocr(canvas, psm, whitelist = '') {
    const set = psm + '|' + whitelist, id = [set, canvas.width, canvas.height, imprint(canvas)].join('|'), old = memory.get(id);
    if (old) { memory.delete(id); memory.set(id, old); return old; }
    const p = new Promise((ok, ko) => { queue.push({ canvas, psm, whitelist, set, ok, ko }); }); memory.set(id, p); p.catch(() => memory.delete(id));
    if (memory.size > 250) memory.delete(memory.keys().next().value);
    pump(); return p;
  }

  // Le premier lecteur suffit pour commencer ; les autres arrivent ensuite, selon le processeur.
  function init(opts) {
    return ready ||= (async () => {
      const add = async () => { pool.push({ t: await Tesseract.createWorker(opts.lang, 1, opts), job: null, set: '' }); pump(); }; await add();
      const n = navigator.hardwareConcurrency || 4; (async () => { for (let i = 1; i < (n >= 6 ? 3 : n >= 4 ? 2 : 1); i++) await add(); })().catch(() => {});
    })().catch(e => { ready = null; throw e; });
  }

  // Trouve l'en-tête « Min  Max  Effets / Carac. » n'importe où sur l'écran.
  async function locate(src, W, H) {
    const z = Math.min(2, Math.max(1, 2600 / W));
    for (const [zz, ecran] of [[z, false], [z, true], [z * 1.3, false], [z * 1.3, true]]) { const a = await locateAt(src, W, H, zz, ecran); if (a) return a; }
    return null;
  }
  async function locateAt(src, W, H, z, ecran) {
    const { lines } = await ocr(ecran ? screen(src, W, H, z) : crop(src, 0, 0, W, H, z), 11);
    const words = lines.flatMap(l => l.words).map(w => ({ t: norm(w.text), x: (w.bbox.x0 + w.bbox.x1) / 2 / z, x0: w.bbox.x0 / z, y: (w.bbox.y0 + w.bbox.y1) / 2 / z, h: (w.bbox.y1 - w.bbox.y0) / z }));
    for (const e of words.filter(w => /^effet/.test(w.t))) {
      const near = words.filter(w => Math.abs(w.y - e.y) < e.h && w.x < e.x);
      const mn = near.find(w => w.t === 'min'), mx = near.find(w => w.t === 'max');
      if (mn && mx && mx.x > mn.x) return { min: mn.x, max: mx.x, eff: e.x0, y: e.y, u: (e.x0 - mn.x) / 95, W, H };
    }
    return null;
  }

  function regions(a) {
    const u = a.u;
    const top = a.y + 14 * u, h = Math.min(a.H - top, 478 * u);
    return {
      min: [a.min - 24 * u, top, 48 * u, h], max: [a.max - 24 * u, top, 48 * u, h],
      eff: [a.eff + 13.5 * u, top, 168 * u, h],
      rel: [a.min + 22 * u, a.y - 78 * u, 92 * u, 20 * u],
      name: [a.min - 216 * u, a.y - 15 * u, 146 * u, 28 * u],
      head: [a.min - 20 * u, a.y - 9 * u, 200 * u, 18 * u],
    };
  }

  const num = s => { const m = (s || '').replace(/[oO]/g, '0').match(/-?\d+/); return m ? +m[0] : null; };

  async function read(src, a) {
    const z = Math.max(2, Math.min(4, 3 / a.u)) * SCALES[turn++ % 3], r = regions(a);
    const cut = k => crop(src, ...r[k], z, k === 'eff' || k === 'min' || k === 'max');
    const head = await ocr(cut('head'), 7);
    if (!/m.n|max|effet/i.test(head.text)) return { ok: false, reason: 'fenêtre introuvable' };
    const [eff, mn, mx, rel, name] = await Promise.all([ocr(cut('eff'), 6), ocr(cut('min'), 6, '0123456789-'), ocr(cut('max'), 6, '0123456789-'), ocr(cut('rel'), 7), ocr(cut('name'), 6)]);
    const mid = l => (l.bbox.y0 + l.bbox.y1) / 2;
    const at = (col, y) => { const l = col.lines.find(l => Math.abs(mid(l) - y) < 11 * a.u * z); return l ? num(l.text) : null; };
    const lines = [], unknown = [];
    for (const l of eff.lines) {
      let t = l.text.trim();
      if (CHASSE.test(t)) t = '1 Arme de chasse'; // ligne sans chiffre
      if (/\d\s*[àa]\s*\d/.test(t) || !/[a-zA-Z]{2}/.test(t)) continue; // dégâts d'arme ou bruit
      const m = t.match(/(-?)\s*([\doO]+)\s*(%?)\s*(.+)/);
      const key = m && matchStat(m[3] + m[4]);
      if (!key) { unknown.push(t); continue; }
      const val = +(m[1] + m[2].replace(/[oO]/g, '0')), y = mid(l);
      if (!lines.some(o => o.key === key)) lines.push({ key, val, min: at(mn, y), max: at(mx, y) });
    }
    const rm = rel.text.replace(/[oO]/g, '0').match(/[:;.]?\s*(\d+(?:[.,]\d+)?)\s*$/);
    const nm = name.text.replace(/\s+/g, ' ').replace(/[^A-Za-zÀ-ÿ'’ -]/g, '').trim();
    return { ok: lines.length > 0, reason: lines.length ? '' : 'aucune stat lue', lines, unknown, reliquat: rm ? +rm[1].replace(',', '.') : null, name: nm.length > 3 ? nm : '', raw: { eff: eff.text, rel: rel.text } };
  }

  // Empreinte rapide : évite de relire quand rien n'a bougé.
  function print(src, a) {
    const r = regions(a); let h = '';
    for (const k of ['eff', 'rel', 'head']) {
      const d = crop(src, ...r[k], 1).getContext('2d').getImageData(0, 0, Math.round(r[k][2]) || 1, Math.round(r[k][3]) || 1).data;
      let s = 7; for (let i = 0; i < d.length; i += 4) s = (s * 31 + (d[i] < 128 ? 1 : 0)) | 0;
      h += s + '|';
    }
    return h;
  }
  // Une zone a-t-elle bougé depuis la dernière fois ? Comparaison en petit, donc presque gratuite.
  const last = {};
  function moved(src, key, x, y, w, h) {
    const c = document.createElement('canvas'), k = 1 / 3; c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, x, y, w, h, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height).data, o = last[key]; last[key] = d; if (!o || o.length !== d.length) return true;
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - o[i]) + Math.abs(d[i + 1] - o[i + 1]) > 24) return true; return false;
  }
  return { SCALES, moved, CHASSE, init, ocr, crop, screen, norm, dist, locate, read, print, matchStat };
})();
