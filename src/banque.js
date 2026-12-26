// ---------- Banque d'items : filtrer par stats, comparer, FM ou briser ----------
let coefs = load('coefs', {}); const B0 = () => ({ q: '', min: 1, max: 200, stats: {}, cats: [], arms: [], get: [], st: [], stuff: [], set: '', n: 50 }), MAXSEL = 5;
const B = { ...B0(), tri: 'nom', dir: 1, sel: [], open: load('bopen', ['niv', 'st', 'stuff', 'cat', 'prim']), more: '' };
// Mêmes rubriques, même ordre et mêmes noms que l'Encyclopédie du jeu.
const el = { Neutre: '#c9c6dc', Terre: '#c98d4d', Feu: '#ff8a5c', Eau: '#6db4ff', Air: '#86e09a' };
const GROUPS = {
  prim: ['Caractéristiques primaires', [['PA'], ['PM'], ['Portée'], ['Invocations', 'Invocation'], ['Vitalité'], ['Force', '', el.Terre], ['Intelligence', '', el.Feu], ['Chance', '', el.Eau], ['Agilité', '', el.Air], ['Sagesse'], ['Puissance'], ['% Critique', 'Critique']]],
  sec: ['Caractéristiques secondaires', [['Tacle'], ['Fuite'], ['Retrait PA'], ['Esquive PA'], ['Retrait PM'], ['Esquive PM'], ['Initiative'], ['Soins'], ['Prospection'], ['Pods']]],
  dom: ['Dommages', [['Dommages'], ...Object.entries(el).map(([k, c]) => [`Dommages ${k}`, k, c]), ['Dommages Critiques', 'Critiques'], ['Dommages Poussée', 'Poussée'], ['Dommages Renvoyés', 'Renvoi'], ['Dommages Pièges'], ['Puissance Pièges'], ['% Dommages aux sorts', 'Sorts (%)'], ['% Dommages d\'armes', 'Armes (%)'], ['% Dommages mêlée', 'Mêlée (%)'], ['% Dommages distance', 'Distance (%)']]],
  res: ['Résistances', [...Object.entries(el).flatMap(([k, c]) => [[`Résistances ${k}`, `${k} (fixe)`, c], [`% Résistance ${k}`, `${k} (%)`, c]]), ['Résistances Critiques', 'Critiques (fixe)'], ['Résistances Poussée', 'Poussée (fixe)'], ['% Résistance mêlée', 'Mêlée (%)'], ['% Résistance distance', 'Distance (%)']]],
};
const CATS = ['Amulette', 'Anneau', 'Arme', 'Bottes', 'Bouclier', 'Cape', 'Ceinture', 'Chapeau'], catOf = x => CATS.includes(x.type) ? x.type : 'Arme';
const statName = k => { for (const [, l] of Object.values(GROUPS)) for (const [key, n] of l) if (key === k) return n || key; return k; };
// Popularité : la plus forte part parmi les tranches de niveau.
const wornBy = {}; META.tranches.forEach(t => t.items.forEach(([n, c]) => { const l = itemIndex[flatN(n)]?.[1] || 0, s = c / t.n; if (l <= t.max && s > (wornBy[n]?.s || 0)) wornBy[n] = { s, t: t.min === t.max ? `${t.min}` : `${t.min} à ${t.max}` }; }));
const bank = ITEMS.map(i => ({ name: i[0], level: i[1], type: i[3], sale: i[4] !== 0, drop: i[5] === 1, set: i[6] || '', lines: i[2].map(([k, min, max]) => ({ key: statKeys[k], min, max, val: (min + max) / 2, role: 'garder' })) }));
const ARMS = [...new Set(bank.filter(x => catOf(x) === 'Arme').map(x => x.type))].sort((a, b) => a.localeCompare(b));
const byName = Object.fromEntries(bank.map(x => [x.name, x])), popular = n => (wornBy[n]?.s || 0) >= 0.05 || citedBy(n).length > 0;
const prom = x => x.lines.filter(l => l.val > 0 && !STATS[l.key].unique);
// Poids généré par ligne au brisage (coefficient 100 %) : 3 × jet × poids × niveau / 200 + 1.
const breakWeight = x => prom(x).reduce((s, l) => s + 3 * l.val * Engine.W(l.key) * x.level / 200 + 1, 0);
// Valeur d'une petite rune, en comptant la fusion (3 petites = 1 Pa, 3 Pa = 1 Ra).
function runeValue(key) { const r = Engine.runesOf(key); return Math.max(prices[r[0].name] || 0, (prices[r[1]?.name] || 0) / 3, (prices[r[2]?.name] || 0) / 9); }
function breaking(x) {
  const L = prom(x).map(l => ({ key: l.key, w: 3 * l.val * Engine.W(l.key) * x.level / 200 + 1, u: runeValue(l.key), rw: Engine.runesOf(l.key)[0].w })), missing = L.filter(l => !l.u).map(l => Engine.runesOf(l.key)[0].name), all = L.reduce((s, l) => s + l.w, 0);
  if (!L.length || missing.length) return { missing, v: 0 };
  const opts = [{ focus: '', v: L.reduce((s, l) => s + l.w / l.rw * l.u, 0) }, ...L.map(l => ({ focus: l.key, v: (l.w + (all - l.w) / 2) / l.rw * l.u }))].sort((a, b) => b.v - a.v);
  return { missing, v: opts[0].v * TAX, focus: opts[0].focus };
}
function costOf(n) { const c = [[buyRef(n), 'achat'], [doneCost(n), 'fabrication']].filter(x => x[0] > 0).sort((a, b) => a[0] - b[0])[0]; return c ? { v: c[0], how: c[1] } : null; }
// Runes nécessaires pour passer d'un jet moyen à un beau jet (85 %), si tout passait.
function runeCost(x) {
  let t = 0; const missing = []; for (const l of x.lines) { const need = l.min + (l.max - l.min) * 0.85 - l.val; if (need <= 0 || l.max <= 0) continue; const p = Engine.runesOf(l.key).filter(r => prices[r.name]).map(r => prices[r.name] / r.amt); if (p.length) t += need * Math.min(...p); else missing.push(l.key); }
  return { t: Math.round(t), missing };
}
function verdictOf(x) {
  const b = breaking(x), c = costOf(x.name), seuil = b.v && c ? c.v / b.v * 100 : 0, k = coefs[x.name]?.[0] || 0, gain = k && b.v && c ? b.v * k / 100 - c.v : null;
  return { d: Engine.difficulty(x.lines, x.level), b, c, seuil, k, gain, st: statut(x.name) };
}
const gainTxt = v => v.gain == null ? '' : `Au coefficient ${v.k} %, tu ${v.gain > 0 ? 'gagnes' : 'perds'} ${fmt(Math.abs(v.gain))} par item.`;
// « Dans un stuff » : porté dans des builds publics, cité par une source, ou membre d'une panoplie.
const STUFF = {
  porte: ['Porté dans un stuff', x => wornBy[x.name]?.s > 0], souvent: ['Souvent porté (5 % et plus)', x => (wornBy[x.name]?.s || 0) >= 0.05],
  cite: ['Cité par un guide ou mes sources', x => citedBy(x.name).length > 0], pano: ['Fait partie d\'une panoplie', x => !!x.set], aucun: ['Dans aucun stuff connu', x => !wornBy[x.name] && !citedBy(x.name).length],
};
const priceOf = x => buyRef(x.name);
function found() {
  const q = flatN(B.q), st = Object.entries(B.stats); let L = bank.filter(x => x.level >= B.min && x.level <= B.max && (!q || flatN(x.name).includes(q) || flatN(x.set).includes(q)) && (!B.set || x.set === B.set) && (!B.cats.length || B.cats.includes(catOf(x))) && (!B.arms.length || B.arms.includes(x.type)) && B.get.every(g => g === 'craft' ? recipe(x.name) : x.drop) && B.stuff.every(k => STUFF[k][1](x)) && (!B.st.length || B.st.includes(statut(x.name)?.k)) && st.every(([k, min]) => x.lines.some(l => l.key === k && l.max >= Math.max(1, min))));
  const val = { nom: null, cat: x => x.type, niveau: x => x.level, prix: x => priceOf(x) || null, porte: x => wornBy[x.name]?.s || 0, seuil: x => verdictOf(x).seuil || null, poids: breakWeight, statut: x => { const i = ST_ORDER.indexOf(statut(x.name)?.k); return i < 0 ? null : i; } }[B.tri] || (B.tri.startsWith('s:') ? x => x.lines.find(l => l.key === B.tri.slice(2))?.max ?? null : null);
  if (!val) return L.sort((a, b) => a.name.localeCompare(b.name, 'fr') * B.dir); const V = new Map(L.map(x => [x, val(x)]));
  return L.sort((a, b) => { const p = V.get(a), r = V.get(b); return p === null || r === null ? (p === null) - (r === null) || a.name.localeCompare(b.name, 'fr') : (typeof p === 'string' ? p.localeCompare(r, 'fr') : p - r) * B.dir || a.name.localeCompare(b.name, 'fr'); });
}
const rng = l => STATS[l.key].unique ? 'Oui' : l.min === l.max ? `${l.max}` : `${l.min} à ${l.max}`;
function compareHtml(X) {
  const V = X.map(verdictOf), keys = [...new Set(X.flatMap(x => x.lines.map(l => l.key)))], tr = (t, f) => `<tr><th scope="row">${t}</th>${X.map((x, i) => `<td>${f(x, V[i])}</td>`).join('')}</tr>`;
  return `<table class="cmp"><thead><tr><th></th>${X.map(x => `<th><b>${esc(x.name)}</b><br><span class="mut">${esc(x.type)}, niveau ${x.level}</span><br><button class="link nm" data-sel="${esc(x.name)}">Retirer</button></th>`).join('')}</tr></thead><tbody>
  ${tr('Statut', (x, v) => `${stPill(v.st)}<br><span class="mut">${esc(v.st?.why || 'Peu porté, et rien de relevé pour l\'instant.')}</span>`)}
  ${tr('Porté par', x => wornBy[x.name] ? `${Math.max(1, Math.round(wornBy[x.name].s * 100))} % <span class="mut">des builds ${wornBy[x.name].t}</span>` : '<span class="mut">rare</span>')}
  ${tr('Cité par', x => citedBy(x.name).length ? esc(citedBy(x.name).join(', ')) : '<span class="mut">aucune source</span>')}
  ${tr('Difficulté de FM', (x, v) => `${v.d.label}<br><span class="mut">${esc(v.d.why.slice(0, 2).join(', '))}</span>`)}
  ${tr('Runes pour un beau jet', x => { const r = runeCost(x); return r.missing.length ? '<span class="mut">prix manquants</span>' : `${fmt(r.t)}<br><span class="mut">si tout passe</span>`; })}
  ${tr('Obtenir l\'item', (x, v) => v.c ? `${fmt(v.c.v)} <span class="mut">(${v.c.how})</span>` : '<span class="mut">prix à relever</span>')}
  ${tr('Runes au brisage', (x, v) => v.b.v ? `${fmt(v.b.v)}<br><span class="mut">à 100 %, ${v.b.focus ? `focus ${esc(v.b.focus)}` : 'sans focus'}</span>` : `<span class="mut">${v.b.missing.length ? `manque : ${esc(v.b.missing.slice(0, 3).join(', '))}` : '—'}</span>`)}
  ${tr('Rentable à partir de', (x, v) => v.seuil ? `<b>${fmt(Math.ceil(v.seuil))} %</b>` : '—')}
  ${tr('Coefficient vu en jeu', x => `<input type="number" min="1" max="4000" aria-label="Coefficient de ${esc(x.name)}" data-coef="${esc(x.name)}" value="${coefs[x.name]?.[0] || ''}"> %${verdictOf(x).gain == null ? '' : `<br><span class="${verdictOf(x).gain > 0 ? 'pos' : 'neg'}">${esc(gainTxt(verdictOf(x)))}</span>`}`)}
  ${tr('S\'obtient en combat', x => x.drop ? 'Oui' : 'Non')}
  <tr><th scope="row" colspan="${X.length + 1}" class="sep">Statistiques</th></tr>
  ${keys.map(k => { const best = Math.max(...X.map(x => x.lines.find(l => l.key === k)?.max ?? -1e9)); return tr(esc(k), x => { const l = x.lines.find(l => l.key === k); return l ? `<span class="${X.filter(y => y.lines.some(m => m.key === k)).length > 1 && l.max === best ? 'pos' : ''}">${rng(l)}</span>` : '<span class="mut">—</span>'; }); }).join('')}
  ${tr('', x => `<div class="row">${briseBtn(x.name)}${followBtn(x.name)}</div>`)}</tbody></table>`;
}
const box = (g, v, t, on, c) => `<label class="ck"><input type="checkbox" data-f="${g}" value="${esc(v)}" ${on ? 'checked' : ''}>${c ? `<i style="background:${c}"></i>` : ''}<span>${esc(t)}</span></label>`;
const nSel = () => ({ cat: B.cats.length, arm: B.arms.length, get: B.get.length, st: B.st.length, stuff: B.stuff.length, ...Object.fromEntries(Object.entries(GROUPS).map(([k, [, l]]) => [k, l.filter(([s]) => s in B.stats).length])) });
function drawSide() {
  const n = nSel(), grp = (id, t, html) => `<div class="grp"><button class="gh" data-grp="${id}" aria-expanded="${B.open.includes(id)}"><span>${t}${n[id] ? ` <em>${n[id]}</em>` : ''}</span><b aria-hidden="true">${B.open.includes(id) ? '−' : '+'}</b></button>${B.open.includes(id) ? `<div class="gb">${html}</div>` : ''}</div>`;
  $('bside').innerHTML = grp('niv', 'Niveaux', `<div class="row">de <input type="number" min="1" max="200" data-n="min" aria-label="Niveau minimum" value="${B.min}"> à <input type="number" min="1" max="200" data-n="max" aria-label="Niveau maximum" value="${B.max}"></div>`)
    + grp('st', 'Statuts', ST_ORDER.map(k => box('st', k, STATUTS[k][0], B.st.includes(k))).join(''))
    + grp('stuff', 'Dans un stuff', Object.entries(STUFF).map(([k, [t]]) => box('stuff', k, t, B.stuff.includes(k))).join(''))
    + grp('cat', 'Catégories', CATS.map(c => box('cats', c, c, B.cats.includes(c))).join(''))
    + Object.entries(GROUPS).map(([id, [t, l]]) => grp(id, t, l.map(([k, name, c]) => `<div class="cks">${box('stat', k, name || k, k in B.stats, c)}${k in B.stats ? `<input type="number" data-min="${esc(k)}" aria-label="Minimum ${esc(name || k)}" placeholder="min" value="${B.stats[k] || ''}">` : ''}</div>`).join(''))).join('')
    + grp('arm', 'Catégories d\'armes', ARMS.map(c => box('arms', c, c, B.arms.includes(c))).join(''))
    + grp('get', 'Moyens d\'obtention / utilité', box('get', 'craft', 'Fabricable', B.get.includes('craft')) + box('get', 'drop', 'S\'obtient en combat', B.get.includes('drop')));
}
function drawBanque() {
  const L = found(), S1 = L.slice(0, B.n), X = B.sel.map(n => byName[n]), keys = Object.keys(B.stats); if (!$('bside').contains(document.activeElement) || document.activeElement.type !== 'number') drawSide();
  $('bsel').hidden = !X.length; if (X.length) { $('bseltitle').textContent = `Comparaison (${X.length} sur ${MAXSEL}), prix de ${server}`; $('bcmp').innerHTML = compareHtml(X); }
  const th = (k, t, c = '') => `<th class="${c}"><button class="srt" data-tri="${esc(k)}" aria-label="Trier par ${esc(t)}">${esc(t)}${B.tri === k ? B.dir > 0 ? ' ▲' : ' ▼' : ''}</button></th>`;
  $('bhead').innerHTML = `<tr><th></th>${th('nom', 'Nom')}${th('statut', 'Statut')}${th('cat', 'Catégorie')}${keys.map(k => th('s:' + k, statName(k), 'r')).join('')}${th('porte', 'Porté par', 'r')}${th('niveau', 'Niveau', 'r')}${th('prix', 'Prix moyen', 'r')}</tr>`;
  $('blist').innerHTML = S1.map(x => { const on = B.sel.includes(x.name), pr = priceOf(x), open = B.more === x.name, v = open ? verdictOf(x) : null; return `<tr class="${on ? 'on' : ''}"><td><input type="checkbox" data-sel="${esc(x.name)}" aria-label="Comparer ${esc(x.name)}" ${on ? 'checked' : ''} ${!on && B.sel.length >= MAXSEL ? 'disabled' : ''}></td><td><button class="link nm" data-more="${esc(x.name)}" aria-expanded="${open}">${esc(x.name)}</button></td><td>${stPill(statut(x.name))}</td><td>${esc(x.type)}${recipe(x.name) ? ' <span class="tg">craft</span>' : ''}${x.drop ? ' <span class="tg">combat</span>' : ''}</td>${keys.map(k => `<td class="r"><b>${rng(x.lines.find(l => l.key === k))}</b></td>`).join('')}<td class="r">${wornBy[x.name] ? Math.max(1, Math.round(wornBy[x.name].s * 100)) + ' %' : '<span class="mut">—</span>'}</td><td class="r">${x.level}</td><td class="r">${pr ? `<b>${fmt(pr)}</b>` : '<span class="mut">—</span>'}</td></tr>${open ? `<tr class="dt"><td></td><td colspan="${6 + keys.length}"><ul class="stl">${x.lines.map(l => `<li class="${l.max < 0 ? 'neg' : ''}">${STATS[l.key].unique ? '' : `<b>${rng(l)}</b> `}${esc(l.key)}</li>`).join('')}</ul>${x.set ? `<p><button class="link" data-set="${esc(x.set)}">${esc(x.set)}</button></p>` : ''}<p class="mut">Difficulté ${v.d.label.toLowerCase()} : ${esc(v.d.why.slice(0, 3).join(', '))}.</p><p class="mut">${esc(v.st?.why || 'Peu porté, et rien de relevé pour l\'instant.')} ${v.seuil && ['pot', 'brise'].includes(v.st?.k) ? `Rentable à briser au-dessus de ${fmt(Math.ceil(v.seuil))} %.` : ''} ${esc(gainTxt(v))}</p><div class="row">${v.st?.k === 'pot' || v.st?.k === 'brise' || v.k ? `<label class="mut">Coefficient vu en jeu <input type="number" min="1" max="4000" data-coef="${esc(x.name)}" style="width:84px" value="${v.k || ''}"> %</label>` : ''}${briseBtn(x.name)}${followBtn(x.name)}</div></td></tr>` : ''}`; }).join('') || '<tr><td colspan="8">Aucun équipement ne correspond à ces filtres.</td></tr>';
  const chips = [...(B.set ? [['set', B.set]] : []), ...B.st.map(c => ['st:' + c, STATUTS[c][0]]), ...B.stuff.map(c => ['stuff:' + c, STUFF[c][0]]), ...B.cats.map(c => ['cats:' + c, c]), ...B.arms.map(c => ['arms:' + c, c]), ...keys.map(k => ['stat:' + k, statName(k) + (B.stats[k] ? ` ≥ ${B.stats[k]}` : '')])];
  $('bchips').innerHTML = chips.map(([k, t]) => `<button data-x="${esc(k)}" aria-label="Retirer le filtre ${esc(t)}">${esc(t)} ×</button>`).join('');
  $('bcount').textContent = `${fmt(L.length)} élément${L.length > 1 ? 's' : ''} correspondant à tes critères, ${fmt(L.filter(priceOf).length)} avec un prix sur ${server}.${B.sel.length >= MAXSEL ? ` Maximum ${MAXSEL} items à comparer.` : ''}`;
  $('bmore').hidden = L.length <= B.n; $('bmore').textContent = `Afficher plus (${fmt(L.length - S1.length)} restants)`;
  $('bscanp').textContent = pricing ? 'Arrêter la lecture' : 'Lire les prix dans l\'Encyclopédie'; $('beye').textContent = pricing ? `${eye()} ${plast.length ? 'Derniers lus : ' + plast.slice(0, 3).join(', ') + '.' : ''}` : '';
}
let bWait = 0; // redessine au plus une fois par seconde pendant la lecture des prix
function redrawBanque() { if ($('banque').hidden || bWait) return; bWait = setTimeout(() => { bWait = 0; const a = document.activeElement; if (!$('banque').hidden && !(a?.type === 'number' && $('banque').contains(a))) drawBanque(); }, 900); }
function bankCard() { const L = found(), k = L.filter(priceOf).length; return `<div class="adv"><div class="eyebrow">Prix des équipements · ${esc(server)}</div><div class="big">${fmt(k)} sur ${fmt(L.length)}</div><p>${esc(eye())}</p><p class="mut">${plast.length ? 'Lus : ' + esc(plast.slice(0, 4).join(', ')) : 'Encyclopédie du jeu, onglet Équipements.'}</p></div>`; }
const flip = (l, v) => l.includes(v) ? l.filter(x => x !== v) : [...l, v];
$('bq').addEventListener('input', e => { B.q = e.target.value; B.n = 50; drawBanque(); });
$('bmore').onclick = () => { B.n += 100; drawBanque(); };
$('bclear').onclick = () => { B.sel = []; drawBanque(); };
$('breset').onclick = () => { Object.assign(B, B0(), { more: '' }); if (B.tri.startsWith('s:')) { B.tri = 'nom'; B.dir = 1; } $('bq').value = ''; drawBanque(); };
$('bscanp').onclick = () => { if (!pricing && !video) return say('Partage d\'abord l\'écran du jeu.'); pricing = !pricing; pseen = null; plast = []; say(pricing ? 'Ouvre l\'Encyclopédie (touche B), onglet Équipements, et fais défiler lentement.' : 'Lecture des prix arrêtée.'); drawBanque(); pipDraw(); };
$('banque').addEventListener('click', e => {
  const b = e.target.closest('button, input[type=checkbox]'); if (!b) return; const d = b.dataset;
  if (d.sel) B.sel = B.sel.includes(d.sel) ? B.sel.filter(n => n !== d.sel) : B.sel.length < MAXSEL ? [...B.sel, d.sel] : B.sel;
  else if (d.grp) { B.open = flip(B.open, d.grp); save('bopen', B.open); drawSide(); return; }
  else if (d.tri) { if (B.tri === d.tri) B.dir = -B.dir; else { B.tri = d.tri; B.dir = ['nom', 'cat', 'seuil', 'statut'].includes(d.tri) ? 1 : -1; } }
  else if (d.more) B.more = B.more === d.more ? '' : d.more; else if (d.set) { B.set = d.set; B.n = 50; } else if (d.fol) follow(d.fol); else if (d.brise) setBrise(d.brise, true); else if (d.nobrise) setBrise(d.nobrise, false);
  else if (d.x) { const [k, ...r] = d.x.split(':'), v = r.join(':'); if (k === 'set') B.set = ''; else if (k === 'stat') dropStat(v); else B[k] = B[k].filter(x => x !== v); } else return;
  drawBanque();
});
function dropStat(k) { delete B.stats[k]; if (B.tri === 's:' + k) { B.tri = 'nom'; B.dir = 1; } }
$('banque').addEventListener('change', e => {
  const t = e.target, d = t.dataset;
  if (d.coef) { const v = Math.min(4000, num(t.value)); if (v > 0) coefs[d.coef] = [v, Date.now()]; else delete coefs[d.coef]; save('coefs', coefs); }
  else if (d.n) B[d.n] = Math.max(1, Math.min(200, num(t.value) || (d.n === 'min' ? 1 : 200))); else if (d.min) B.stats[d.min] = num(t.value);
  else if (d.f === 'stat') { if (t.checked) { B.stats[t.value] = 0; B.tri = 's:' + t.value; B.dir = -1; } else dropStat(t.value); }
  else if (d.f) B[d.f] = flip(B[d.f], t.value); else return;
  B.n = 50; t.blur?.(); drawBanque();
});
