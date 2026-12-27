// ---------- Idées d'items : sélection meta + carnet de prix ----------
const cleanCarnet = o => Object.fromEntries(Object.values(o || {}).filter(c => c?.name && !/^niv\b/i.test(c.name)).map(c => [String(c.name), { name: String(c.name), lvl: num(c.lvl), added: num(c.added), t: num(c.t), floor: num(c.floor), median: num(c.median), perDay: c.perDay == null ? null : num(c.perDay), level: ['yes', 'maybe', 'wait', 'no'].includes(c.level) ? c.level : '', title: String(c.title || ''), target: num(c.target), budget: num(c.budget), margin: c.margin == null ? null : num(c.margin), gain: c.gain == null ? null : num(c.gain), buy: num(c.buy), strat: String(c.strat || '') }]));
// Les items suivis sont les mêmes partout ; seuls leurs prix dépendent du serveur.
function loadCarnet() {
  const mine = cleanCarnet(load('carnet', {}));
  for (const s of SERVERS) if (s !== server) for (const c of Object.values(cleanCarnet(load('carnet', {}, s)))) mine[c.name] ||= { name: c.name, lvl: c.lvl, added: c.added, t: 0 };
  return mine;
}
function unfollow(name) { for (const s of SERVERS) { const c = load('carnet', null, s); if (c?.[name]) { delete c[name]; localStorage.setItem(skey('carnet', s), JSON.stringify(c)); } } delete carnet[name]; save('carnet', carnet); }
let carnet = loadCarnet(), tranche = load('tranche', META.tranches.length - 1);
const flatN = s => s.toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/[^a-z0-9]/g, '');
const itemIndex = Object.fromEntries(ITEMS.map(i => [flatN(i[0]), i]));
const statKeys = Object.keys(STATS);
// Ce que la FM peut apporter à un item : écart de jet, difficulté, et type d'intérêt.
function potential(name) {
  const it = itemIndex[flatN(name)]; if (!it) return null;
  const lines = it[2].map(([k, min, max]) => ({ key: statKeys[k], min, max, val: min, role: 'garder' })), span = lines.reduce((s, l) => s + (l.max > 0 ? (l.max - l.min) * Engine.W(l.key) : 0), 0), d = Engine.difficulty(lines, it[1]);
  return { name: it[0], level: it[1], type: it[3], sale: it[4] !== 0, span, d, kind: span >= 10 ? 'jet' : 'exo' };
}
// Items de la tranche : vus dans des stuffs, cités par un guide, modifiés par la bêta, ou simplement de ce niveau.
const patchNames = new Set([...PATCH.items, ...(PATCH.prec?.items || [])].map(o => o.nom));
const pools = {};
function pool(i) {
  if (pools[i]) return pools[i]; const t = META.tranches[i], worn = Object.fromEntries(t.items);
  const names = new Set([...Object.keys(worn), ...ITEMS.filter(x => x[1] >= t.min && x[1] <= t.max).map(x => x[0])]);
  return pools[i] = [...names].map(n => potential(n)).filter(x => x && x.sale && x.level <= t.max).map(x => {
    const web = seenIn(x.name), guide = (GUIDE[x.name] || []).filter(([a, b]) => a <= t.max && b >= t.min), patch = patchNames.has(x.name), mine = citedMap[x.name] || [];
    // Tes sources et les guides d'abord, puis ce que la FM peut apporter. Les stuffs en ligne ne comptent pas : invérifiables.
    const want = 0.05 + (guide.length ? 0.06 : 0) + 0.15 * Math.min(3, sourceWeight(x.name)) + (patch ? 0.03 : 0), gain = (1.25 - x.d.d) * (x.kind === 'jet' ? 0.5 + Math.min(1, x.span / 60) / 2 : 0.4);
    return { ...x, web, guide, patch, mine, score: want * gain };
  }).sort((a, b) => b.score - a.score || b.span - a.span);
}
const F = { q: '', type: '', diff: '', src: 'prises', kind: '', n: 25 };
const SRC = { prises: ['Repérés quelque part', x => x.web.length || x.guide.length || x.mine.length], deux: ['Cités par deux sources ou plus', x => (x.guide.length > 0) + new Set(x.mine).size >= 2], mine: ['Cités par mes sources', x => x.mine.length], maj: ['Modifiés par la bêta', x => x.patch], tous: ['Tous les items du niveau', () => true] };
function filtered(i) { const q = flatN(F.q); return pool(i).filter(x => SRC[F.src][1](x) && (!q || flatN(x.name).includes(q)) && (!F.type || x.type === F.type) && (!F.diff || x.d.label === F.diff) && (!F.kind || x.kind === F.kind)); }
const seen = c => c.t > 0, part = c => c.title === 'Étude en cours', stale = c => !seen(c) || part(c) || Date.now() - c.t > 3 * DAY, ago = t => { const d = Math.floor((Date.now() - t) / DAY); return d < 1 ? 'aujourd\'hui' : d === 1 ? 'hier' : `il y a ${d} j`; };
const stRank = c => { const k = statut(c.name)?.k, i = ST_ORDER.indexOf(k); return i < 0 ? 98 : i; };
const ranked = () => { const R = new Map(Object.values(carnet).map(c => [c, stRank(c)])); return [...R.keys()].sort((a, b) => R.get(a) - R.get(b) || (b.gain || 0) - (a.gain || 0) || (b.budget || 0) - (a.budget || 0) || a.name.localeCompare(b.name)); };
const toSurvey = () => Object.values(carnet).filter(stale).sort((a, b) => (a.t || 0) - (b.t || 0) || a.added - b.added);
function follow(name) { const p = potential(name), n = p?.name || name; if (!carnet[n]) carnet[n] = { name: n, lvl: p?.level || 0, added: Date.now(), t: 0 }; save('carnet', carnet); }
// Nom exact malgré une petite erreur de lecture.
const canon = n => itemIndex[flatN(n)]?.[0] || ITEMS.find(i => Market.same(i[0], n))?.[0] || n;
// Chaque étude de l'HDV met le carnet à jour toute seule.
function noteStudy() {
  if (!study || (!study.offers.length && !study.sales)) return;
  const a = assessStudy(), n = canon(study.name); follow(n); const c = carnet[n];
  Object.assign(c, { t: Date.now(), floor: a.floor || c.floor || 0, median: study.sales?.median || c.median || 0, perDay: a.perDay ?? c.perDay ?? null, level: a.level, title: a.title, target: a.target || 0, budget: a.budget || 0, margin: a.margin ?? null, gain: a.gain ?? null, buy: a.buy || 0, strat: a.strat?.name || '' });
  save('carnet', carnet); keepMarket(n); note('item', n, { f: a.floor, m: study.sales?.median, v: a.perDay, t: a.target }); noteDays(n, study.days);
}
// Relevé dans le carnet : un item à chercher à la fois, le suivant est proposé quand son étude est complète.
const nextUp = () => toSurvey().find(c => c.name !== nbTarget && !skipped.has(c.name)), skipped = new Set();
const nbDone = () => { const c = carnet[nbTarget]; return !!c && !stale(c); };
function openNb(name) { nbOn = true; nbTarget = name; study = getStudy(name); if ($('notebook').hidden) view('notebook'); else { studying = true; drawStudy(); pipDraw(); } $('nbar').scrollIntoView({ block: 'nearest' }); }
const nbLine = () => { const n = nextUp(); return nbTarget ? nbDone() ? `<p><b>${esc(nbTarget)} : relevé.</b> ${n ? `Ensuite : <b>${esc(n.name)}</b>` : 'Ton carnet est à jour.'}</p>` : study && canon(study.name) !== nbTarget ? `<p>À chercher : <b>${esc(nbTarget)}</b></p>` : '' : ''; };
function setHtml(el, h) { if (el._h !== h) { el._h = h; el.innerHTML = h; } } // ne pas remplacer un bouton pendant qu'on clique dessus
const pill = c => stPill(statut(c.name));
const followBtn = n => carnet[n] ? '<button class="link" data-tab="notebook">Dans ton carnet</button>' : `<button data-fol="${esc(n)}">Suivre</button>`;
function drawIdeas() {
  tranche = Math.max(0, Math.min(META.tranches.length - 1, tranche | 0)); const t = META.tranches[tranche], list = filtered(tranche), sel = list.slice(0, F.n);
  $('tranches').innerHTML = META.tranches.map((x, i) => `<button data-tr="${i}" aria-pressed="${i === tranche}">${x.min === x.max ? x.min : `${x.min} à ${x.max}`}</button>`).join('');
  $('msrc').textContent = `${list.length} item${list.length > 1 ? 's' : ''}. Classés par tes sources, Guidactik et ce que la FM peut apporter. Chaque jour, l'appli regarde aussi les derniers stuffs publics de DofusDB (${STUFFS.date}) et DofusRoom (${META.date}) : un simple repérage, qui ne compte pas dans le classement.`;
  const types = [...new Set(pool(tranche).map(x => x.type))].sort((a, b) => a.localeCompare(b)); if (F.type && !types.includes(F.type)) F.type = '';
  $('ftype').innerHTML = '<option value="">Tous</option>' + types.map(x => `<option ${x === F.type ? 'selected' : ''}>${esc(x)}</option>`).join('');
  $('meta').innerHTML = sel.map(x => `<tr><td><b>${esc(x.name)}</b><br><span class="mut">${esc(x.type)}, niveau ${x.level}</span>${x.patch ? '<br><span class="src2 o">Change dans la bêta</span>' : ''}</td><td>${[...new Set(x.mine), ...(x.guide.length ? [`Guidactik (${[...new Set(x.guide.map(g => g[2]))].join(', ')})`] : [])].map(n => `<span class="pill srcp">${esc(n)}</span>`).join(' ')}${x.web.length ? `<div class="mut">Vu dans des stuffs ${esc(x.web.join(' et '))}${STUFFS.exos[x.name] ? `, souvent en exo ${STUFFS.exos[x.name]}` : ''}</div>` : ''}${!x.web.length && !x.mine.length && !x.guide.length ? '<span class="mut">—</span>' : ''}</td><td>${x.kind === 'jet' ? `Jet à améliorer <span class="mut">(${Math.round(x.span)} de poids)</span>` : 'Over ou exo <span class="mut">(jet presque fixe)</span>'}</td><td><span class="pill ${{ Facile: 'bonne', Moyenne: 'moyenne', Difficile: 'faible' }[x.d.label]}">${x.d.label}</span></td><td>${stPill(statut(x.name))}</td><td>${followBtn(x.name)}</td></tr>`).join('') || '<tr><td>Aucun item pour ces filtres.</td></tr>';
  $('more').hidden = list.length <= F.n; $('more').textContent = `Afficher plus (${list.length - sel.length} restants)`; $('folall').textContent = `Suivre les ${Math.min(10, sel.length)} premiers`; $('folall').disabled = !sel.length;
  drawSources(); drawMine2();
}
function drawCarnet() {
  if (nbOn && nbTarget && !carnet[nbTarget]) { nbTarget = nextUp()?.name || ''; if (nbTarget) study = getStudy(nbTarget); else nbOn = studying = false; }
  if (nbOn && $('epanel').parentElement !== $('nbpanel')) $('nbpanel').append($('epanel')); $('nbar').hidden = !nbOn; $('nbpanel').hidden = !nbOn;
  if (nbOn) { const done = nbDone(), n = nextUp(); setHtml($('nbar'), `<div><div class="hk">${done ? 'Relevé terminé' : 'Cherche cet item dans l\'HDV'}</div><h2>${esc(nbTarget)}</h2></div><div class="row">${done ? '' : `<button data-copy="${esc(nbTarget)}">Copier le nom</button>`}${n ? `<button ${done ? 'class="main"' : ''} data-nbnext="${esc(n.name)}">${done ? 'Suivant' : 'Passer à'} : ${esc(n.name)}</button>` : done ? '<span>Ton carnet est à jour.</span>' : ''}</div>`); }
  const all = ranked(), need = toSurvey();
  $('survey').hidden = nbOn; $('ctitle').textContent = `Mon carnet sur ${server} (${all.length})`; $('cneed').textContent = need.length ? `${need.length} item${need.length > 1 ? 's' : ''} à relever dans l'HDV : ${need.slice(0, 4).map(c => c.name).join(', ')}${need.length > 4 ? '…' : ''}` : all.length ? 'Tous les prix du carnet ont moins de 3 jours.' : 'Suis des items depuis « Idées d\'items », ou étudie-les dans l\'HDV : ils arriveront ici.';
  $('survey').disabled = !need.length;
  setHtml($('crows'), all.map(c => `<tr class="${nbOn && c.name === nbTarget ? 'on' : ''}"><td><b>${esc(c.name)}</b>${c.lvl ? `<br><span class="mut">niveau ${c.lvl | 0}</span>` : ''}${citedMap[c.name] ? `<br><span class="src2">${esc([...new Set(citedMap[c.name])].join(', '))}</span>` : ''}</td><td>${pill(c)}<br><span class="mut">${esc(statut(c.name)?.why || '')}</span></td><td>${c.buy || c.floor ? fmt(c.buy || c.floor) : '—'}</td><td>${c.target ? fmt(c.target) : '—'}</td><td class="${c.gain > 0 ? 'pos' : c.gain < 0 ? 'neg' : ''}">${c.gain == null ? '—' : signed(c.gain)}</td><td>${c.perDay == null ? '—' : c.perDay < 10 ? c.perDay.toFixed(1).replace('.', ',') : fmt(c.perDay)}</td><td class="${stale(c) ? 'warn' : 'mut'}">${seen(c) ? part(c) ? 'à finir' : ago(c.t) : 'jamais'}</td><td class="act"><button data-nb="${esc(c.name)}">${seen(c) && !part(c) ? 'Actualiser' : 'Relever'}</button><button class="link" data-unf="${esc(c.name)}">Retirer</button></td></tr>`).join(''));
  $('ctable').hidden = !all.length;
}
$('idees').addEventListener('click', e => {
  const d = e.target.dataset;
  if (d.tr != null) { F.n = 25; tranche = +d.tr; save('tranche', tranche); } else if (d.fol) follow(d.fol); else return;
  drawIdeas();
});
$('notebook').addEventListener('click', async e => {
  const d = e.target.dataset; if (d.unf) { unfollow(d.unf); drawCarnet(); } else if (d.nb) openNb(d.nb); else if (d.nbnext) { if (!nbDone()) skipped.add(nbTarget); openNb(d.nbnext); }
  else if (d.copy) try { await navigator.clipboard.writeText(d.copy); say(`« ${d.copy} » copié : colle-le dans la recherche de l'HDV.`); } catch { say('Copie impossible : tape le nom dans l\'HDV.'); }
});
$('folall').onclick = () => { filtered(tranche).slice(0, 10).forEach(x => follow(x.name)); drawIdeas(); };
$('more').onclick = () => { F.n += 50; drawIdeas(); };
for (const [id, k] of [['fq', 'q'], ['ftype', 'type'], ['fdiff', 'diff'], ['fsrc', 'src'], ['fkind', 'kind']]) $(id).addEventListener(k === 'q' ? 'input' : 'change', e => { F[k] = e.target.value; F.n = 25; drawIdeas(); });
$('fsrc').innerHTML = Object.entries(SRC).map(([k, [t]]) => `<option value="${k}">${t}</option>`).join('');
$('survey').onclick = () => { skipped.clear(); nbTarget = ''; const n = nextUp(); if (n) openNb(n.name); };
function drawTips() {
  const best = ranked().filter(c => ['rentable', 'risque', 'over'].includes(statut(c.name)?.k) && c.budget > 0).slice(0, 3);
  $('tips').innerHTML = best.map(c => `<div class="jr"><span><b>${esc(c.name)}</b> <span class="mut">relevé ${ago(c.t)}</span></span><span style="margin-left:auto">${pill(c)} achat ${fmt(c.buy || c.floor)}, beau jet ${fmt(c.target)}</span></div>`).join('') || '<p class="mut">Relève les prix de quelques items pour voir ici les plus prometteurs.</p>';
}
