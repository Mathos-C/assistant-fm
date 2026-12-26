// ---------- Base de prix ----------
const DAY = 864e5; let psrc = load('psrc', {}), pcand = {}, pdoubt = {}, plast = [], listAt = null, pturn = 0, pseen = null;
const ALL = Object.keys(STATS).flatMap(k => Engine.runesOf(k));
const fresh = n => prices[n] > 0 && Date.now() - (pdates[n] || 0) < DAY;
const toUpdate = () => runeList().filter(r => !fresh(r.name));
function setPrice(name, val, src) {
  // Le prix moyen n'écrase pas un prix exact ou saisi il y a moins de 24 h.
  // Sauf un prix lu plus de deux fois trop bas ou trop haut : c'est une erreur de lecture.
  if (src === 'moyen' && fresh(name) && psrc[name] !== 'moyen' && !(psrc[name] === 'exact' && (val > prices[name] * 2.5 || val < prices[name] / 2.5))) return false;
  if (val > 0) { note('rune', name, { p: val }); prices[name] = val; pdates[name] = Date.now(); psrc[name] = src; } else { delete prices[name]; delete pdates[name]; delete psrc[name]; }
  save('prices', prices); save('pdates', pdates); save('psrc', psrc); return true;
}
// Meilleur prix à l'unité, sans les prix lus à moitié (« 3 198 » → 198) : deux fois sous tous les autres, c'est suspect.
function bestUnit(offers) { const u = offers.map(o => o.unit).sort((a, b) => a - b); while (u.length > 1 && u[0] < u[1] * 0.5) u.shift(); return u[0]; }
// Prix lus à l'écran, acceptés après deux lectures identiques (la liste peut être en train de défiler).
function absorbPrices(r) {
  const was = pseen; pseen = (r.list?.length || 0) + (r.offers?.length ? 1 : 0); if (pricing && was !== pseen) setTimeout(() => { drawPrices(); redrawBanque(); });
  const seen = (r.list || []).map(x => [x.name, x.rune, x.price, 'moyen']), n = r.name && r.offers?.length && Market.findName(r.name);
  if (n) seen.push([n, /^Rune /.test(n) ? Market.findRune(n) : null, Math.ceil(bestUnit(r.offers)), 'exact']);
  let ok = 0;
  for (const [name, rune, p, src] of seen) {
    const id = name + src; if (pcand[id] === p && (rune ? setPrice(rune, p, src) : setRes(name, p, src))) { ok++; delete pdoubt[id]; plast = [`${rune || name} ${fmt(p)}`, ...plast.filter(x => !x.startsWith((rune || name) + ' '))].slice(0, 5); } if (pcand[id] && pcand[id] !== p) pdoubt[id] = { n: (pdoubt[id]?.n || 0) + 1, name: rune || name }; pcand[id] = p;
  }
  if (ok) { drawPrices(); redrawBanque(); } return ok;
}
const age = n => { if (!prices[n]) return ['à renseigner', 1]; const d = (Date.now() - (pdates[n] || 0)) / DAY; return [`${d < 1 ? 'à jour' : pdates[n] ? `il y a ${Math.floor(d)} j` : 'date inconnue'}${psrc[n] === 'moyen' ? ' · moyen' : ''}`, d >= 1]; };
function rows(list) {
  const by = {}; for (const r of list) (by[r.key] ||= []).push(r);
  return Object.entries(by).map(([k, l]) => { const all = Engine.runesOf(k); return `<tr><td>${esc(k)}</td>${[0, 1, 2].map(i => { const r = l.find(x => x.name === all[i]?.name); if (!r) return '<td></td>'; const [t, o] = age(r.name); return `<td><label class="pr"><span>${esc(r.name)} <i>+${r.amt}</i></span><input type="number" min="0" data-p="${esc(r.name)}" value="${prices[r.name] ?? ''}"><span class="src${o ? ' o' : ''}" data-age="${esc(r.name)}">${o ? '⚠ ' : ''}${esc(t)}</span></label></td>`; }).join('')}</tr>`; }).join('');
}
// Met à jour sans reconstruire, pour ne pas effacer une saisie en cours.
function drawPrices() {
  document.querySelectorAll('[data-p]').forEach(i => { if (i !== document.activeElement) i.value = prices[i.dataset.p] ?? ''; });
  document.querySelectorAll('[data-age]').forEach(e => { const [t, o] = age(e.dataset.age); e.textContent = (o ? '⚠ ' : '') + t; e.className = 'src' + (o ? ' o' : ''); });
  const last = plast.length ? 'Derniers prix lus : ' + plast.join(', ') + '.' : '';
  if (S) { const m = toUpdate(), t = runeList().length; $('gtitle').textContent = m.length ? `${m.length} prix sur ${t} à mettre à jour sur ${server}` : `Tous les prix sont à jour sur ${server}`; $('go').textContent = m.length ? 'Continuer sans tout mettre à jour' : 'C\'est parti, on forgemage'; $('glast').textContent = eye() + ' ' + last; }
  $('pinfo').textContent = `${server} : ${ALL.filter(r => fresh(r.name)).length} prix à jour sur ${ALL.length}. ${pricing ? eye() + ' ' : ''}${last}`; $('pscan').textContent = pricing ? 'Arrêter la lecture' : 'Lire les prix dans l\'HDV'; badge(); pipDraw();
}
function badge() { const n = ALL.filter(r => !fresh(r.name)).length; $('nold').textContent = n ? `(${n})` : ''; }
function drawBank() {
  const q = Reader.norm($('pq').value), only = $('pold').checked;
  $('bank').innerHTML = rows(ALL.filter(r => (!q || Reader.norm(r.name).includes(q) || Reader.norm(r.key).includes(q)) && (!only || !fresh(r.name)))) || '<tr><td>Aucune rune à afficher.</td></tr>'; drawPrices();
}
function openGate() { live = false; view('gate'); pricing = true; pseen = null; plast = []; $('gprices').innerHTML = rows(runeList()); drawPrices(); say('Mets à jour les prix des runes de cet item.'); }
const eye = () => !video ? 'Partage d\'abord l\'écran du jeu dans l\'appli.' : pseen == null ? 'Je cherche l\'HDV runes sur ton écran…' : !pseen ? 'Je ne vois pas la liste de l\'HDV runes. Affiche-la en entier, et place cet overlay à côté, pas dessus.' : `${pseen} prix vus à l'écran. Fais défiler la liste lentement.`;
// Prix dont les lectures ne tombent pas d'accord.
const doubts = () => Object.values(pdoubt).filter(x => x.n >= 3).map(x => x.name).slice(0, 4);
function priceCard() {
  const gate = flowView === 'gate' && !$('gate').hidden, list = gate ? toUpdate() : ALL.filter(r => !fresh(r.name));
  return `<div class="adv ${list.length ? '' : 'done'}"><div class="eyebrow">Mise à jour des prix · ${esc(server)}</div><div class="big">${list.length ? `${list.length} à lire` : 'Tout est à jour'}</div><p>${list.length ? esc(eye()) : 'Tu peux revenir à l\'appli.'}</p>${list.length ? `<p class="mut">Il manque : ${esc(list.slice(0, 8).map(r => r.name).join(', '))}${list.length > 8 ? '…' : ''}</p>` : ''}<p class="mut">${plast.length ? '✓ Lus : ' + esc(plast.join(', ')) : ''}</p>${doubts().length ? `<p class="warn">Pas sûr pour ${esc(doubts().join(', '))} : reste dessus, ou saisis le prix à la main.</p>` : ''}</div>`;
}
document.addEventListener('change', e => { const n = e.target.dataset?.p; if (n) { setPrice(n, +e.target.value, 'main'); drawPrices(); } });
$('pq').oninput = $('pold').onchange = () => drawBank();
$('pscan').onclick = () => { if (!pricing && !video) return say('Partage d\'abord l\'écran du jeu.'); pricing = !pricing; pseen = null; plast = []; say(pricing ? 'Fais défiler l\'HDV runes lentement.' : 'Lecture des prix arrêtée.'); drawPrices(); };
$('go').onclick = () => { pricing = false; startFm(); };
$('gback').onclick = () => { pricing = false; showSetup(); };
let runeAt = null, pmoved = 0;
async function priceTick() {
  if (!pricing || busy || !video) return; busy = true;
  try {
    const f = frame(); if (!f) return; const now = Date.now(); if (listAt?.W !== f.width) listAt = null; if (runeAt?.W !== f.width) runeAt = null;
    if (listAt || runeAt) {
      const at = listAt || runeAt, U = at.U, x = Math.max(0, at.x - 480 * U), y = Math.max(0, at.y - 200 * U); if (Reader.moved(f, 'prix', x, y, Math.min(f.width - x, 1500 * U), f.height - y)) pmoved = now;
      // En arrière-plan, de temps en temps : une rune ou une liste vient-elle de s'ouvrir ?
      if (now - fullAt > 1500) fullRead(f, r => { if (!pricing) return; if (r.list?.length) listAt = r.listAt; if (r.offers?.length) runeAt = r.lotAt; }).catch(() => {});
      if (now - pmoved > 1500) return;
      const [list, o] = await Promise.all([listAt ? Market.readList(f, listAt) : [], runeAt ? Market.quick(f, runeAt, f.width, f.height, false) : null]); if (!list.length) listAt = null; if (!o?.name) runeAt = null;
      if (list.length || o?.name) { if (pricing) absorbPrices({ list, offers: o?.offers, name: o?.name }); return; }
    }
    if (now - fullAt < 300) return;
    await fullRead(f, r => { listAt = r.list?.length ? r.listAt : null; runeAt = r.offers?.length ? r.lotAt : null; pmoved = Date.now(); if (pricing) absorbPrices(r); });
  } catch (e) { say('Erreur de lecture : ' + e.message); } finally { busy = false; }
}
beat(priceTick, 120);

// ---------- Historique et tableau de bord ----------
const gkey = g => GOALS[g] ? g : Object.keys(GOALS).find(k => String(g).includes(GOALS[k][0])) || 'revente';
const num = v => Number.isFinite(+v) ? +v : 0;
const clean = h => ({ id: String(h.id || Math.random().toString(36).slice(2)), name: String(h.name || 'Item'), srv: SERVERS.includes(h.srv) ? h.srv : 'Dakal', goal: gkey(h.goal), cost: num(h.cost), spent: num(h.spent), sold: num(h.sold), status: ['vente', 'vendu', 'garde'].includes(h.status) ? h.status : h.sold ? 'vendu' : 'vente', date: num(h.date), soldAt: num(h.soldAt || (h.sold ? h.date : 0)), count: h.count && typeof h.count === 'object' ? h.count : {}, est: num(h.est), done: !!h.done, prev: h.prev && num(h.prev.c) > 0 ? { c: num(h.prev.c), h: num(h.prev.h), ok: num(h.prev.ok) } : null, jet: Array.isArray(h.jet) ? h.jet.filter(l => l && STATS[l.key]).map(l => ({ key: l.key, val: num(l.val), min: num(l.min), max: num(l.max) })) : [] });
hist = hist.map(clean); save('hist', hist);
const inv = h => h.cost + h.spent, sold = h => h.status === 'vendu' && h.sold > 0, gain = h => h.sold * TAX - inv(h);
function record() {
  const h = clean({ srv: server, name: S.name, goal: S.goal, cost: S.cost, spent: S.spent, date: Date.now(), count: S.count, jet: S.lines, prev: S.prev, done: advice?.kind === 'done' || !!advice?.bonus, est: estimate(S.name, S.lines).quick || 0 });
  hist.unshift(h); save('hist', hist); live = false; S = null; advice = null; setPause(''); try { localStorage.removeItem('fm.encours'); } catch { /* stockage indisponible */ } return h;
}
var last = null; // item du dernier bilan
$('end').onclick = () => {
  const h = last = record(), n = Object.values(h.count).reduce((a, b) => a + b, 0);
  view('bilan'); $('bname').textContent = h.name; $('bstat').value = 'vente'; $('bsold').value = '';
  $('bnums').innerHTML = `<div><span>Investi</span><b>${fmt(inv(h))}</b></div><div><span>Vendre au moins</span><b>${fmt(Math.ceil(inv(h) / TAX))}</b></div><div><span>Runes posées</span><b>${n}</b></div>`; drawBilan(); say('Item enregistré dans ton historique.');
};
$('bstat').onchange = $('bsold').onchange = e => { if (!last) return; if (e.target.id === 'bsold' && +e.target.value) $('bstat').value = 'vendu'; upd(last, { status: $('bstat').value, sold: num($('bsold').value) }); };
function upd(h, o) { Object.assign(h, o); if (sold(h)) h.soldAt ||= Date.now(); else h.soldAt = 0; save('hist', hist); }
const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(Math.abs(n)), short = n => Math.abs(n) >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' M' : Math.abs(n) >= 1e4 ? Math.round(n / 1e3) + ' k' : fmt(n);
let allSrv = false;
function drawDash() {
  const H = hist.filter(h => allSrv || h.srv === server);
  $('dsrv').innerHTML = [[false, server], [true, 'Tous les serveurs']].map(([a, t]) => `<button data-all="${a ? 1 : ''}" aria-pressed="${allSrv === a}">${esc(t)}</button>`).join('');
  const v = H.filter(sold), sum = (a, f) => a.reduce((t, x) => t + f(x), 0), tot = sum(v, gain), put = sum(v, inv), wait = H.filter(h => h.status === 'vente'), win = v.filter(h => gain(h) > 0).length;
  const k = (t, b, s, c = '') => `<div class="kpi"><span>${t}</span><b class="${c}">${wide(b)}</b><small>${s}</small></div>`;
  $('kpis').innerHTML = k('Bénéfice réalisé', v.length ? signed(tot) : '—', `sur ${v.length} vente${v.length > 1 ? 's' : ''}`, tot > 0 ? 'pos' : tot < 0 ? 'neg' : '') + k('Ventes gagnantes', v.length ? Math.round(win / v.length * 100) + ' %' : '—', v.length ? `${win} sur ${v.length}` : 'aucune vente') + k('Rendement', put ? signed(Math.round(tot / put * 100)) + ' %' : '—', 'bénéfice / investi') + k('Kamas immobilisés', fmt(sum(wait, inv)), `${wait.length} item${wait.length > 1 ? 's' : ''} en vente`) + k('Runes par FM', H.length ? fmt(sum(H, h => h.spent) / H.length) : '—', 'dépense moyenne');
  // Courbe du bénéfice cumulé
  const pts = [...v].sort((a, b) => a.soldAt - b.soldAt); let c = 0; const data = pts.map(h => ({ h, y: c += gain(h) }));
  if (data.length < 2) $('cline').innerHTML = '<p class="mut">La courbe apparaîtra à partir de deux ventes.</p>';
  else {
    const w = 460, H = 200, l = 52, r = 10, t = 12, b = 24, ys = [0, ...data.map(d => d.y)], lo = Math.min(...ys), hi = Math.max(...ys), X = i => l + i / data.length * (w - l - r), Y = y => t + (hi - y) / (hi - lo || 1) * (H - t - b), all = [{ y: 0 }, ...data];
    $('cline').innerHTML = `<svg viewBox="0 0 ${w} ${H}" role="img" aria-label="Bénéfice cumulé, ${signed(tot)} kamas après ${v.length} ventes">${[...new Set([lo, 0, hi])].filter(y => y === 0 || Math.abs(Y(y) - Y(0)) > 14).map(y => `<line x1="${l}" x2="${w - r}" y1="${Y(y)}" y2="${Y(y)}" stroke="${y ? '#6b452b' : '#d9b98c'}"/><text x="${l - 8}" y="${Y(y) + 4}" text-anchor="end">${short(y)}</text>`).join('')}<path d="M${all.map((d, i) => `${X(i)},${Y(d.y)}`).join('L')}" fill="none" stroke="#4f9bd0" stroke-width="2" stroke-linejoin="round"/><circle cx="${X(data.length)}" cy="${Y(c)}" r="4" fill="#4f9bd0" stroke="#3b2014" stroke-width="2"/><line class="cx" y1="${t}" y2="${H - b}" stroke="#d9b98c" visibility="hidden"/><text x="${l}" y="${H - 4}">1re vente</text><text x="${w - r}" y="${H - 4}" text-anchor="end">dernière</text></svg><div class="tipb" hidden></div>`;
    const box = $('cline'), svg = box.firstChild, tip = box.lastChild, cx = svg.querySelector('.cx');
    svg.onpointermove = e => { const q = svg.getBoundingClientRect(), i = Math.max(1, Math.min(data.length, Math.round(((e.clientX - q.left) / q.width * w - l) / (w - l - r) * data.length))), d = data[i - 1]; cx.setAttribute('x1', X(i)); cx.setAttribute('x2', X(i)); cx.setAttribute('visibility', 'visible'); tip.hidden = false; tip.innerHTML = `<b>${signed(d.y)}</b><br>${esc(d.h.name)} : ${signed(gain(d.h))}`; const half = tip.offsetWidth / 2; tip.style.left = Math.max(half, Math.min(q.width - half, X(i) / w * q.width)) + 'px'; tip.style.top = Y(d.y) / H * q.height + 'px'; };
    svg.onpointerleave = () => { tip.hidden = true; cx.setAttribute('visibility', 'hidden'); };
  }
  // Barres par objectif, autour de zéro
  const gs = Object.keys(GOALS).map(g => ({ g, a: v.filter(h => h.goal === g) })).filter(x => x.a.length).map(x => ({ ...x, y: sum(x.a, gain) })), lo = Math.min(0, ...gs.map(x => x.y)), hi = Math.max(0, ...gs.map(x => x.y)), span = hi - lo || 1, z = -lo / span * 100;
  $('cgoal').innerHTML = gs.map(x => `<div class="hb" title="${GOALS[x.g][0]} : ${signed(x.y)} kamas, ${x.a.length} vente(s)"><span>${GOALS[x.g][0]} <span class="mut">(${x.a.length})</span></span><div class="ax" style="--z:${z}%"><i class="${x.y >= 0 ? 'p' : 'n'}" style="left:${x.y >= 0 ? z : z - Math.abs(x.y) / span * 100}%;width:${Math.abs(x.y) / span * 100}%"></i></div><b>${signed(x.y)}</b></div>`).join('') || '<p class="mut">Note le prix de vente d\'un item pour voir ce qui rapporte.</p>';
  const by = {}; for (const h of v) (by[h.name] ||= []).push(h);
  const items = Object.entries(by).map(([n, a]) => ({ n, a, m: sum(a, gain) / a.length, r: sum(a, inv) ? sum(a, gain) / sum(a, inv) * 100 : null })).sort((a, b) => b.m - a.m);
  $('bestc').hidden = !items.length; $('best').innerHTML = items.map(x => `<tr><td>${esc(x.n)}</td><td>${x.a.length}${x.a.length < 3 ? ' <span class="mut">(peu de recul)</span>' : ''}</td><td class="${x.m >= 0 ? 'pos' : 'neg'}">${signed(x.m)}</td><td>${x.r == null ? '—' : signed(Math.round(x.r))}</td></tr>`).join('');
  $('hrows').innerHTML = hist.map((h, i) => !H.includes(h) ? '' : `<tr><td class="mut">${h.date ? new Date(h.date).toLocaleDateString('fr-FR') : '—'}</td><td>${esc(h.name)}${h.status === 'vente' && h.srv === server && h.jet.length ? (e => e.quick ? `<br><span class="mut">conseillé : ${fmt(e.quick)}${e.slow > e.quick ? ` à ${fmt(e.slow)}` : ''}</span>` : '')(estimate(h.name, h.jet)) : ''}${allSrv ? `<br><span class="mut">${esc(h.srv)}</span>` : ''}</td><td>${GOALS[h.goal][0]}</td>${['cost', 'spent'].map(f => `<td><input type="number" min="0" aria-label="${f === 'cost' ? 'Achat' : 'Runes'}" data-h="${i}" data-hf="${f}" value="${h[f] || ''}"></td>`).join('')}<td><select aria-label="Statut" data-h="${i}" data-hf="status">${[['vente', 'En vente'], ['vendu', 'Vendu'], ['garde', 'Gardé']].map(([a, t]) => `<option value="${a}" ${h.status === a ? 'selected' : ''}>${t}</option>`).join('')}</select></td><td><input type="number" min="0" aria-label="Prix de vente" data-h="${i}" data-hf="sold" value="${h.sold || ''}"></td><td class="${sold(h) ? gain(h) >= 0 ? 'pos' : 'neg' : ''}">${sold(h) ? signed(gain(h)) : '—'}</td><td><button class="link" data-del="${i}">Supprimer</button></td></tr>`).join('') || '<tr><td colspan="9" class="mut">Tes items apparaîtront ici à la fin de chaque FM.</td></tr>';
  $('idate').textContent = `${fmt(ITEMS.length)} items, vérifiés le ${ITEMS_DATE}`;
  drawTips();
  $('ntries').textContent = fmt(tries.length); drawLearned();
}
$('hrows').addEventListener('change', e => { const d = e.target.dataset, h = hist[d.h]; if (!h) return; const o = { [d.hf]: d.hf === 'status' ? e.target.value : num(e.target.value) }; if (d.hf === 'sold' && o.sold) o.status = 'vendu'; upd(h, o); drawDash(); });
$('hrows').addEventListener('click', e => { const i = e.target.dataset.del; if (i != null && confirm(`Supprimer « ${hist[i].name} » de l'historique ?`)) { hist.splice(i, 1); save('hist', hist); drawDash(); } });
const PER = srv => ({ prices: load('prices', {}, srv), pdates: load('pdates', {}, srv), psrc: load('psrc', {}, srv), carnet: load('carnet', {}, srv), res: load('res', {}, srv), coefs: load('coefs', {}, srv), marche: load('marche', {}, srv), brise: load('brise', {}, srv) });
$('export').onclick = async () => { await sready; const servers = Object.fromEntries(SERVERS.map(s => [s, PER(s)]).filter(([, d]) => Object.values(d).some(o => Object.keys(o).length))), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'assistant-fm', v: 2, server, servers, regles, hist, stats, tries, sources, suivi: dumpSuivi() })], { type: 'application/json' })); a.download = `assistant-fm-${new Date().toISOString().slice(0, 10)}.json`; a.click(); };
$('import').onclick = () => $('ifile').click();
$('ifile').onchange = async e => {
  try {
    const d = JSON.parse(await e.target.files[0].text()); if (d.app !== 'assistant-fm' || !Array.isArray(d.hist)) throw 0;
    if (!confirm(`Remplacer tes données actuelles par cette sauvegarde (${d.hist.length} items) ?`)) return;
    const nums = o => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, num(v)]));
    // Les anciennes sauvegardes n'avaient pas de serveur : elles viennent de Dakal.
    const all = d.servers || { Dakal: d };
    for (const srv of SERVERS) { const x = all[srv]; for (const k of SCOPED) if (!x) localStorage.removeItem(skey(k, srv)); else localStorage.setItem(skey(k, srv), JSON.stringify(k === 'carnet' ? cleanCarnet(x.carnet) : k === 'psrc' ? x.psrc || {} : k === 'brise' ? nums(x.brise) : k === 'res' ? cleanRes(x.res) : k === 'marche' ? cleanMarche(x.marche) : k === 'coefs' ? Object.fromEntries(Object.entries(x.coefs || {}).filter(([, v]) => Array.isArray(v)).map(([n, v]) => [n, v.map(num)])) : nums(x[k]))); }
    hist = d.hist.map(clean); stats = d.stats || {}; tries = Array.isArray(d.tries) ? d.tries : [];
    if (d.regles) { for (const k of ['ventes', 'marge']) if (Number.isFinite(d.regles[k])) regles[k] = d.regles[k]; save('regles', regles); $('rvent').value = regles.ventes; $('rmarge').value = regles.marge; }
    sources = cleanSources(d.sources); indexSources(); for (const [k, v] of Object.entries({ hist, stats, tries, sources })) save(k, v); if (d.suivi) await restoreSuivi(d.suivi); else { save('suivi1', false); await restoreSuivi({}); seed(); await flush(); } setServer(SERVERS.includes(d.server) ? d.server : server); view('dash'); say('Sauvegarde restaurée.');
  } catch { say('Ce fichier n\'est pas une sauvegarde de l\'Assistant FM.'); } finally { e.target.value = ''; }
};
$('dsrv').onclick = e => { if (e.target.dataset.all == null) return; allSrv = !!e.target.dataset.all; drawDash(); };

// ---------- Serveur ----------
function setServer(s) {
  server = s; save('server', s); prices = load('prices', {}); pdates = load('pdates', {}); psrc = load('psrc', {}); carnet = loadCarnet(); res = cleanRes(load('res', {})); coefs = load('coefs', {}); marche = cleanMarche(load('marche', {})); brise = load('brise', {});
  pcand = {}; plast = []; pseen = null; study = null; studies = {}; plan = null; nbOn = false; nbTarget = ''; $('srv').value = s;
}
$('srv').innerHTML = SERVERS.map(s => `<option>${esc(s)}</option>`).join(''); $('srv').value = server;
$('srv').onchange = e => {
  if (S?.started) { e.target.value = server; return say(`Termine d'abord la FM en cours sur ${server} : ses prix de runes en dépendent.`); }
  const was = pricing; setServer(e.target.value); const v = document.body.dataset.view; view(v);
  if (v === 'gate') openGate(); else if (v === 'etude') drawStudy(); else if (v === 'prix' && was) { pricing = true; drawPrices(); } else if (v === 'banque') { pricing = was; drawBanque(); }
  say(`Serveur ${server} : ses prix de runes et son carnet sont chargés.`);
};
