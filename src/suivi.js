// ---------- Suivi : chaque relevé est gardé, un par jour, par serveur (IndexedDB, bien plus grand que localStorage) ----------
// Clé : serveur|genre|nom. Genre : rune ou item. Ligne : { d: '2026-12-26', p, a, f, m, v, t }.
const METR = { rune: { p: 'Prix à l\'unité' }, item: { f: 'Moins cher', m: 'Médian vendu', a: 'Prix moyen', t: 'Beau jet dès', v: 'Ventes par jour' } };
const suivi = new Map(); let sdb = null, sready = null, sdirty = new Set(), stimer = 0;
const today = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const cleanRows = (k, r) => (Array.isArray(r) ? r : []).filter(x => /^\d{4}-\d\d-\d\d$/.test(x?.d)).map(x => { const o = { d: x.d }; for (const m in METR[k]) if (num(x[m]) > 0) o[m] = num(x[m]); return o; }).filter(o => Object.keys(o).length > 1).sort((a, b) => a.d.localeCompare(b.d)).slice(-400);
const goodKey = k => { const [s, g, n] = String(k).split('|'); return SERVERS.includes(s) && METR[g] && n; };
sready = new Promise(ok => {
  let q; try { q = indexedDB.open('assistant-fm', 1); } catch { return ok(); }
  q.onupgradeneeded = () => q.result.createObjectStore('suivi'); q.onerror = () => ok();
  q.onsuccess = () => { sdb = q.result; const c = sdb.transaction('suivi').objectStore('suivi').openCursor(); c.onsuccess = () => { const r = c.result; if (!r) return ok(); if (goodKey(r.key)) suivi.set(r.key, cleanRows(r.key.split('|')[1], r.value)); r.continue(); }; c.onerror = () => ok(); };
}).then(seed);
function flush() {
  clearTimeout(stimer); stimer = 0; if (!sdb || !sdirty.size) return Promise.resolve(); const keys = [...sdirty]; sdirty = new Set();
  return new Promise(ok => { const t = sdb.transaction('suivi', 'readwrite'), s = t.objectStore('suivi'); for (const k of keys) suivi.get(k)?.length ? s.put(suivi.get(k), k) : s.delete(k); t.oncomplete = ok; t.onerror = t.onabort = () => { say('Le suivi des prix n\'a pas pu être enregistré : espace insuffisant ?'); ok(); }; });
}
addEventListener('pagehide', flush); document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
function put(key, day, vals) {
  const k = key.split('|')[1], v = {}; for (const m in METR[k]) if (num(vals[m]) > 0) v[m] = Math.round(num(vals[m]) * 10) / 10; if (!Object.keys(v).length) return;
  const rows = suivi.get(key) || [], row = rows.find(r => r.d === day); if (row) Object.assign(row, v); else rows.push({ d: day, ...v }); rows.sort((a, b) => a.d.localeCompare(b.d)); suivi.set(key, rows.slice(-400)); sdirty.add(key); stimer ||= setTimeout(flush, 400);
}
// Le relevé du jour est mis à jour ; ceux des autres jours ne bougent plus.
function note(kind, name, vals, day = today()) { const key = `${server}|${kind}|${name}`; sready.then(() => { put(key, day, vals); redrawSuivi(); }); }
// Première fois : on reprend ce que l'appli connaissait déjà.
function seed() {
  if (load('suivi1', false)) return; for (const s of SERVERS) {
    const P = load('prices', {}, s), D = load('pdates', {}, s), R = cleanRes(load('res', {}, s)), C = load('carnet', {}, s);
    for (const n in P) if (D[n]) put(`${s}|rune|${n}`, today(D[n]), { p: P[n] });
    for (const n in R) if (itemIndex[flatN(n)]) put(`${s}|item|${n}`, today(R[n][1]), { a: R[n][0] });
    for (const c of Object.values(C)) { for (const h of c?.hist || []) if (Array.isArray(h) && /^\d{4}-/.test(h[0])) put(`${s}|item|${c.name}`, h[0], { f: h[1], m: h[2] }); if (c?.t) put(`${s}|item|${c.name}`, today(c.t), { f: c.floor, m: c.median, v: c.perDay, t: c.target }); }
  } save('suivi1', true);
}
// Jours survolés sur la courbe du jeu (« 19/12 ») : on retrouve l'année.
function noteDays(name, days) { const y = new Date().getFullYear(); for (const d of Object.values(days || {})) { const [j, m] = String(d.date).split('/'); let iso = `${y}-${m}-${j}`; if (iso > today()) iso = `${y - 1}-${m}-${j}`; if (/^\d{4}-\d\d-\d\d$/.test(iso)) note('item', name, { m: d.price, v: d.sold }, iso); } }
const series = (rows, m) => rows.filter(r => r[m] > 0).map(r => ({ d: r.d, y: r[m] }));
const dFr = d => d.split('-').reverse().join('/');
// Dernier prix comparé à tes autres relevés : il en faut au moins 4 pour en parler.
function usual(kind, name, m) { const s = series(suivi.get(`${server}|${kind}|${name}`) || [], m); if (s.length < 4) return null; const o = s.slice(0, -1).map(x => x.y).sort((a, b) => a - b), med = o[o.length >> 1], r = s.at(-1).y / med - 1; return { med, r, t: r <= -0.15 ? 'Bas' : r >= 0.15 ? 'Haut' : 'Habituel' }; }
const pct = r => `${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(Math.round(r * 100))} %`;

const V = { k: 'item', m: 'f', q: '', open: '', n: 40 };
function lineChart(box, s, unit) {
  if (s.length < 2) { box.innerHTML = '<p class="mut">La courbe apparaîtra à partir de deux jours de relevés.</p>'; return; }
  const w = 640, H = 210, l = 62, r = 14, t = 14, b = 26, ys = s.map(p => p.y), lo0 = Math.min(...ys), hi0 = Math.max(...ys), pad = (hi0 - lo0 || hi0) * 0.08, lo = Math.max(0, lo0 - pad), hi = hi0 + pad, T = s.map(p => Date.parse(p.d)), X = i => l + (T[i] - T[0]) / (T.at(-1) - T[0]) * (w - l - r), Y = y => t + (hi - y) / (hi - lo) * (H - t - b);
  box.innerHTML = `<svg viewBox="0 0 ${w} ${H}" role="img" aria-label="${esc(unit)}, du ${dFr(s[0].d)} au ${dFr(s.at(-1).d)}">${[lo0, (lo0 + hi0) / 2, hi0].filter((y, i, a) => a.indexOf(y) === i).map(y => `<line x1="${l}" x2="${w - r}" y1="${Y(y)}" y2="${Y(y)}" stroke="#6b452b"/><text x="${l - 8}" y="${Y(y) + 4}" text-anchor="end">${short(y)}</text>`).join('')}<path d="M${s.map((p, i) => `${X(i)},${Y(p.y)}`).join('L')}" fill="none" stroke="#4f9bd0" stroke-width="2" stroke-linejoin="round"/>${s.map((p, i) => `<circle cx="${X(i)}" cy="${Y(p.y)}" r="4" fill="#4f9bd0" stroke="#3b2014" stroke-width="2"/>`).join('')}<line class="cx" y1="${t}" y2="${H - b}" stroke="#d9b98c" visibility="hidden"/><text x="${l}" y="${H - 6}">${dFr(s[0].d)}</text><text x="${w - r}" y="${H - 6}" text-anchor="end">${dFr(s.at(-1).d)}</text></svg><div class="tipb" hidden></div>`;
  const svg = box.firstChild, tip = box.lastChild, cx = svg.querySelector('.cx');
  svg.onpointermove = e => { const q = svg.getBoundingClientRect(), x = (e.clientX - q.left) / q.width * w, i = s.reduce((a, _, j) => Math.abs(X(j) - x) < Math.abs(X(a) - x) ? j : a, 0); cx.setAttribute('x1', X(i)); cx.setAttribute('x2', X(i)); cx.setAttribute('visibility', 'visible'); tip.hidden = false; tip.innerHTML = `<b>${fmt(s[i].y)}</b><br>${dFr(s[i].d)}`; const h = tip.offsetWidth / 2; tip.style.left = Math.max(h, Math.min(q.width - h, X(i) / w * q.width)) + 'px'; tip.style.top = Y(s[i].y) / H * q.height + 'px'; };
  svg.onpointerleave = () => { tip.hidden = true; cx.setAttribute('visibility', 'hidden'); };
}
function drawSuivi() {
  const pre = `${server}|${V.k}|`, q = flatN(V.q), M = METR[V.k]; if (!M[V.m]) V.m = Object.keys(M)[0];
  const all = [...suivi].filter(([k, r]) => k.startsWith(pre) && r.length).map(([k, rows]) => ({ n: k.slice(pre.length), rows, s: series(rows, V.m) })), L = all.filter(x => !q || flatN(x.n).includes(q)).filter(x => x.s.length || x.n === V.open).sort((a, b) => (b.s.at(-1)?.d || '').localeCompare(a.s.at(-1)?.d || '') || b.s.length - a.s.length || a.n.localeCompare(b.n, 'fr'));
  $('vkind').innerHTML = [['item', 'Items'], ['rune', 'Runes']].map(([k, t]) => `<button data-vk="${k}" aria-pressed="${k === V.k}">${t}</button>`).join('');
  $('vmet').innerHTML = Object.keys(M).length > 1 ? Object.entries(M).map(([k, t]) => `<button data-vm="${k}" aria-pressed="${k === V.m}">${t}</button>`).join('') : '';
  $('vinfo').textContent = `${fmt(all.length)} ${V.k === 'item' ? 'item' : 'rune'}${all.length > 1 ? 's' : ''} sur ${server}, ${fmt(all.reduce((s, x) => s + x.rows.length, 0))} relevés au total. Un relevé par jour, le dernier de la journée.`;
  $('vrows').innerHTML = L.slice(0, V.n).map(x => { const s = x.s, last1 = s.at(-1), prev = s.at(-2), ys = s.map(p => p.y), u = usual(V.k, x.n, V.m), o = V.open === x.n; return `<tr class="${o ? 'on' : ''}"><td><button class="link nm" data-vo="${esc(x.n)}" aria-expanded="${o}">${esc(x.n)}</button></td><td class="r"><b>${last1 ? fmt(last1.y) : '—'}</b></td><td class="r">${prev ? pct(last1.y / prev.y - 1) : '<span class="mut">—</span>'}</td><td class="r mut">${s.length > 1 ? `${fmt(Math.min(...ys))} à ${fmt(Math.max(...ys))}` : '—'}</td><td>${u ? `<span class="pill ${u.t === 'Habituel' ? '' : 'spec'}">${u.t}</span> <span class="mut">${pct(u.r)}</span>` : '<span class="mut">4 jours minimum</span>'}</td><td class="r">${s.length}</td><td class="mut">${last1 ? dFr(last1.d) : ''}</td></tr>${o ? `<tr class="dt"><td colspan="7"><div class="chart" id="vchart"></div><div class="scroll"><table><thead><tr><th>Date</th>${Object.values(M).map(t => `<th class="r">${t}</th>`).join('')}<th></th></tr></thead><tbody>${[...x.rows].reverse().map(r => `<tr><td>${dFr(r.d)}</td>${Object.keys(M).map(m => `<td class="r">${r[m] ? fmt(r[m]) : '<span class="mut">—</span>'}</td>`).join('')}<td class="r"><button class="link" data-vd="${r.d}" aria-label="Supprimer le relevé du ${dFr(r.d)}">Supprimer</button></td></tr>`).join('')}</tbody></table></div></td></tr>` : ''}`; }).join('') || `<tr><td class="mut">${all.length ? 'Rien pour cette mesure ou cette recherche.' : 'Aucun relevé sur ce serveur. Étudie un item dans l\'HDV ou lis les prix des runes : tout s\'enregistre ici.'}</td></tr>`;
  $('vmore').hidden = L.length <= V.n; $('vmore').textContent = `Afficher plus (${fmt(L.length - V.n)} restants)`; const o = L.find(x => x.n === V.open); if (o && $('vchart')) lineChart($('vchart'), o.s, `${M[V.m]} de ${o.n}`);
}
let vWait = 0; function redrawSuivi() { if ($('suivi').hidden || vWait) return; vWait = setTimeout(() => { vWait = 0; if (!$('suivi').hidden) drawSuivi(); }, 700); }
$('suivi').addEventListener('click', e => { const d = e.target.dataset; if (d.vk) { V.k = d.vk; V.open = ''; V.n = 40; } else if (d.vm) V.m = d.vm; else if (d.vo) V.open = V.open === d.vo ? '' : d.vo; else if (d.vd) { const k = `${server}|${V.k}|${V.open}`; suivi.set(k, (suivi.get(k) || []).filter(r => r.d !== d.vd)); sdirty.add(k); flush(); } else if (e.target.id === 'vmore') V.n += 80; else return; drawSuivi(); });
$('vq').oninput = e => { V.q = e.target.value; V.n = 40; drawSuivi(); };
const dumpSuivi = () => Object.fromEntries(suivi);
async function restoreSuivi(o) { for (const k of suivi.keys()) { sdirty.add(k); } suivi.clear(); for (const [k, r] of Object.entries(o || {})) if (goodKey(k)) { suivi.set(k, cleanRows(k.split('|')[1], r)); sdirty.add(k); } await flush(); }
// Demande au navigateur de ne pas effacer ces données s'il manque de place.
navigator.storage?.persist?.().catch(() => {});
