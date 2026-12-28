// ---------- Banque d'items : filtrer par stats, comparer ----------
const B0 = () => ({ q: '', min: 1, max: 200, stats: {}, cats: [], arms: [], get: [], st: [], stuff: [], set: '', n: 50 }), MAXSEL = 5;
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
// Items qui reviennent dans les stuffs publiés en ligne. Simple repérage : ce n'est ni un taux, ni un critère de classement.
const seenRoom = new Set(META.tranches.flatMap(t => t.items.filter(([n, c]) => c >= 3 && (itemIndex[flatN(n)]?.[1] || 0) <= t.max).map(([n]) => n)));
const seenIn = n => [...(STUFFS.items[n] ? ['DofusDB'] : []), ...(seenRoom.has(n) ? ['DofusRoom'] : [])];
// Images du jeu, réduites et servies par l'appli elle-même. Absentes (fichier ouvert hors ligne) : elles disparaissent sans gêner.
const pic = (id, n = 32) => id ? `<img class="ic" src="assets/items/${id}.webp" width="${n}" height="${n}" loading="lazy" alt="">` : '', statPic = (k, n = 22) => pic(STATS[k]?.img, n);
document.addEventListener('error', e => { if (e.target.classList?.contains('ic')) e.target.remove(); }, true);
// Dégâts d'une arme : lignes normales et critiques, avant les bonus de tes stats.
const ELC = { ...el, 'Meilleur élément': '#ffd76a' }, KIND = { d: 'dommages', v: 'vol de vie', s: 'soins' };
const hitLine = ([g, e, a, b], plus = 0) => g === 'a' ? `<span>${esc(e)}</span>` : `<span style="color:${g === 's' ? '#ff9fb0' : ELC[e] || 'inherit'}"><b>${a + plus === b + plus ? a + plus : `${a + plus} à ${b + plus}`}</b> ${KIND[g]}${g === 's' || !e ? '' : e === 'Meilleur élément' ? ' (ton meilleur élément)' : ' ' + e}</span>`;
const hitMean = w => w ? w.c.reduce((t, [g, , a, b]) => t + (g === 'd' || g === 'v' ? (a + b) / 2 : 0), 0) : 0;
const reach = w => w.po[0] === w.po[1] || w.po[0] <= 1 && w.po[1] <= 1 ? `${w.po[1]}` : `${w.po[0]} à ${w.po[1]}`;
function armeHtml(w) {
  const real = w.c.some(l => l[0] !== 'a'); return `<div class="arme"><div><h4>Dégâts</h4><ul>${w.c.map(l => `<li>${hitLine(l)}</li>`).join('') || '<li class="mut">Aucun</li>'}</ul></div>${w.cc && w.cb && real ? `<div><h4>En critique (${w.cc} %)</h4><ul>${w.c.filter(l => l[0] !== 'a').map(l => `<li>${hitLine(l, w.cb)}</li>`).join('')}</ul></div>` : ''}<dl><div><dt>Coût</dt><dd>${w.pa} PA</dd></div><div><dt>Portée</dt><dd>${reach(w)}</dd></div>${w.n ? `<div><dt>Par tour</dt><dd>${w.n} fois</dd></div>` : ''}<div><dt>Prise</dt><dd>${w.m} main${w.m > 1 ? 's' : ''}</dd></div></dl></div>`;
}
const bank = ITEMS.map(i => ({ img: i[7] || 0, arme: i[8] || null, name: i[0], level: i[1], type: i[3], sale: i[4] !== 0, drop: i[5] === 1, set: i[6] || '', lines: i[2].map(([k, min, max]) => ({ key: statKeys[k], min, max, val: (min + max) / 2, role: 'garder' })) }));
const ARMS = [...new Set(bank.filter(x => catOf(x) === 'Arme').map(x => x.type))].sort((a, b) => a.localeCompare(b));
const byName = Object.fromEntries(bank.map(x => [x.name, x])), popular = n => citedBy(n).length > 0;
// Runes nécessaires pour passer d'un jet moyen à un beau jet (85 %), si tout passait.
function runeCost(x) {
  let t = 0; const missing = []; for (const l of x.lines) { const need = l.min + (l.max - l.min) * 0.85 - l.val; if (need <= 0 || l.max <= 0) continue; const p = Engine.runesOf(l.key).filter(r => prices[r.name]).map(r => prices[r.name] / r.amt); if (p.length) t += need * Math.min(...p); else missing.push(l.key); }
  return { t: Math.round(t), missing };
}
const verdictOf = x => ({ d: Engine.difficulty(x.lines, x.level), c: buyRef(x.name), st: statut(x.name) });
// « Dans un stuff » : vu dans des stuffs publics, cité par une source, ou membre d'une panoplie.
const STUFF = {
  porte: ['Vu dans des stuffs en ligne', x => seenIn(x.name).length > 0],
  cite: ['Cité par un guide ou mes sources', x => citedBy(x.name).length > 0], pano: ['Fait partie d\'une panoplie', x => !!x.set], aucun: ['Dans aucun stuff connu', x => !seenIn(x.name).length && !citedBy(x.name).length],
};
const priceOf = x => buyRef(x.name);
function found() {
  const q = flatN(B.q), st = Object.entries(B.stats); let L = bank.filter(x => x.level >= B.min && x.level <= B.max && (!q || flatN(x.name).includes(q) || flatN(x.set).includes(q)) && (!B.set || x.set === B.set) && (!B.cats.length || B.cats.includes(catOf(x))) && (!B.arms.length || B.arms.includes(x.type)) && B.get.every(g => g === 'craft' ? craftable.has(x.name) : x.drop) && B.stuff.every(k => STUFF[k][1](x)) && (!B.st.length || B.st.includes(statut(x.name)?.k)) && st.every(([k, min]) => x.lines.some(l => l.key === k && l.max >= Math.max(1, min))));
  const val = { nom: null, cat: x => x.type, niveau: x => x.level, degats: x => hitMean(x.arme) || null, prix: x => priceOf(x) || null, statut: x => { const i = ST_ORDER.indexOf(statut(x.name)?.k); return i < 0 ? null : i; } }[B.tri] || (B.tri.startsWith('s:') ? x => x.lines.find(l => l.key === B.tri.slice(2))?.max ?? null : null);
  if (!val) return L.sort((a, b) => a.name.localeCompare(b.name, 'fr') * B.dir); const V = new Map(L.map(x => [x, val(x)]));
  return L.sort((a, b) => { const p = V.get(a), r = V.get(b); return p === null || r === null ? (p === null) - (r === null) || a.name.localeCompare(b.name, 'fr') : (typeof p === 'string' ? p.localeCompare(r, 'fr') : p - r) * B.dir || a.name.localeCompare(b.name, 'fr'); });
}
const rng = l => STATS[l.key].unique ? 'Oui' : l.min === l.max ? `${l.max}` : `${l.min} à ${l.max}`;
function compareHtml(X) {
  const V = X.map(verdictOf), keys = [...new Set(X.flatMap(x => x.lines.map(l => l.key)))], tr = (t, f) => `<tr><th scope="row">${t}</th>${X.map((x, i) => `<td>${f(x, V[i])}</td>`).join('')}</tr>`;
  return `<table class="cmp"><thead><tr><th></th>${X.map(x => `<th>${pic(x.img, 56)}<br><b>${esc(x.name)}</b><br><span class="mut">${esc(x.type)}, niveau ${x.level}</span><br><button class="link nm" data-sel="${esc(x.name)}">Retirer</button></th>`).join('')}</tr></thead><tbody>
  ${tr('Statut', (x, v) => `${stPill(v.st)}<br><span class="mut">${esc(v.st?.why || 'Cité nulle part, et rien de relevé pour l\'instant.')}</span>`)}
  ${tr('Cité par', x => citedBy(x.name).length ? esc(citedBy(x.name).join(', ')) : '<span class="mut">aucune source</span>')}
  ${tr('Vu dans des stuffs', x => seenIn(x.name).length ? esc(seenIn(x.name).join(', ')) : '<span class="mut">non</span>')}
  ${X.some(x => x.arme) ? tr('Dégâts', x => x.arme ? x.arme.c.map(l => hitLine(l)).join('<br>') || '—' : '<span class="mut">—</span>') + tr('Critique', x => x.arme?.cc ? `${x.arme.cc} %, +${x.arme.cb} par ligne` : '<span class="mut">—</span>') + tr('Coût et portée', x => x.arme ? `${x.arme.pa} PA, portée ${reach(x.arme)}` : '<span class="mut">—</span>') : ''}
  ${tr('Difficulté de FM', (x, v) => `${v.d.label}<br><span class="mut">${esc(v.d.why.slice(0, 2).join(', '))}</span>`)}
  ${tr('Runes pour un beau jet', x => { const r = runeCost(x); return r.missing.length ? '<span class="mut">prix manquants</span>' : `${fmt(r.t)}<br><span class="mut">si tout passe</span>`; })}
  ${tr('Obtenir l\'item', (x, v) => v.c ? fmt(v.c) : '<span class="mut">prix à relever</span>')}
  ${tr('S\'obtient en combat', x => x.drop ? 'Oui' : 'Non')}
  <tr><th scope="row" colspan="${X.length + 1}" class="sep">Statistiques</th></tr>
  ${keys.map(k => { const best = Math.max(...X.map(x => x.lines.find(l => l.key === k)?.max ?? -1e9)); return tr(`<span class="sn">${statPic(k)}${esc(k)}</span>`, x => { const l = x.lines.find(l => l.key === k); return l ? `<span class="${X.filter(y => y.lines.some(m => m.key === k)).length > 1 && l.max === best ? 'pos' : ''}">${rng(l)}</span>` : '<span class="mut">—</span>'; }); }).join('')}
  ${tr('', x => `<div class="row">${followBtn(x.name)}</div>`)}</tbody></table>`;
}
const box = (g, v, t, on, c, im = '') => `<label class="ck"><input type="checkbox" data-f="${g}" value="${esc(v)}" ${on ? 'checked' : ''}>${im || (c ? `<i style="background:${c}"></i>` : '')}<span>${esc(t)}</span></label>`;
const nSel = () => ({ cat: B.cats.length, arm: B.arms.length, get: B.get.length, st: B.st.length, stuff: B.stuff.length, ...Object.fromEntries(Object.entries(GROUPS).map(([k, [, l]]) => [k, l.filter(([s]) => s in B.stats).length])) });
function drawSide() {
  const n = nSel(), grp = (id, t, html) => `<div class="grp"><button class="gh" data-grp="${id}" aria-expanded="${B.open.includes(id)}"><span>${t}${n[id] ? ` <em>${n[id]}</em>` : ''}</span><b aria-hidden="true">${B.open.includes(id) ? '−' : '+'}</b></button>${B.open.includes(id) ? `<div class="gb">${html}</div>` : ''}</div>`;
  $('bside').innerHTML = grp('niv', 'Niveaux', `<div class="row">de <input type="number" min="1" max="200" data-n="min" aria-label="Niveau minimum" value="${B.min}"> à <input type="number" min="1" max="200" data-n="max" aria-label="Niveau maximum" value="${B.max}"></div>`)
    + grp('st', 'Statuts', ST_ORDER.map(k => box('st', k, STATUTS[k][0], B.st.includes(k))).join(''))
    + grp('stuff', 'Dans un stuff', Object.entries(STUFF).map(([k, [t]]) => box('stuff', k, t, B.stuff.includes(k))).join(''))
    + grp('cat', 'Catégories', CATS.map(c => box('cats', c, c, B.cats.includes(c))).join(''))
    + Object.entries(GROUPS).map(([id, [t, l]]) => grp(id, t, l.map(([k, name, c]) => `<div class="cks">${box('stat', k, name || k, k in B.stats, c, statPic(k, 20))}${k in B.stats ? `<input type="number" data-min="${esc(k)}" aria-label="Minimum ${esc(name || k)}" placeholder="min" value="${B.stats[k] || ''}">` : ''}</div>`).join(''))).join('')
    + grp('arm', 'Catégories d\'armes', ARMS.map(c => box('arms', c, c, B.arms.includes(c))).join(''))
    + grp('get', 'Moyens d\'obtention / utilité', box('get', 'craft', 'Fabricable', B.get.includes('craft')) + box('get', 'drop', 'S\'obtient en combat', B.get.includes('drop')));
}
function drawBanque() {
  const L = found(), S1 = L.slice(0, B.n), X = B.sel.map(n => byName[n]), keys = Object.keys(B.stats), wp = B.arms.length > 0 || B.cats.length === 1 && B.cats[0] === 'Arme'; if (!$('bside').contains(document.activeElement) || document.activeElement.type !== 'number') drawSide();
  if (!wp && B.tri === 'degats') { B.tri = 'nom'; B.dir = 1; } $('bsel').hidden = !X.length; if (X.length) { $('bseltitle').textContent = `Comparaison (${X.length} sur ${MAXSEL}), prix de ${server}`; $('bcmp').innerHTML = compareHtml(X); }
  const th = (k, t, c = '') => `<th class="${c}"><button class="srt" data-tri="${esc(k)}" aria-label="Trier par ${esc(t)}">${esc(t)}${B.tri === k ? B.dir > 0 ? ' ▲' : ' ▼' : ''}</button></th>`;
  $('bhead').innerHTML = `<tr><th></th>${th('nom', 'Nom')}${th('statut', 'Statut')}${th('cat', 'Catégorie')}${wp ? th('degats', 'Dégâts', 'r') : ''}${keys.map(k => th('s:' + k, statName(k), 'r')).join('')}${th('niveau', 'Niveau', 'r')}${th('prix', 'Prix moyen', 'r')}</tr>`;
  $('blist').innerHTML = S1.map(x => { const on = B.sel.includes(x.name), pr = priceOf(x), open = B.more === x.name, v = open ? verdictOf(x) : null; return `<tr class="${on ? 'on' : ''}"><td><input type="checkbox" data-sel="${esc(x.name)}" aria-label="Comparer ${esc(x.name)}" ${on ? 'checked' : ''} ${!on && B.sel.length >= MAXSEL ? 'disabled' : ''}></td><td><button class="link nm" data-more="${esc(x.name)}" aria-expanded="${open}">${pic(x.img, 36)}<span>${esc(x.name)}</span></button></td><td>${stPill(statut(x.name))}</td><td>${esc(x.type)}${craftable.has(x.name) ? ' <span class="tg">craft</span>' : ''}${x.drop ? ' <span class="tg">combat</span>' : ''}</td>${wp ? `<td class="r dg">${x.arme ? x.arme.c.filter(l => l[0] !== 'a').map(l => hitLine(l)).join('<br>') : ''}</td>` : ''}${keys.map(k => `<td class="r"><b>${rng(x.lines.find(l => l.key === k))}</b></td>`).join('')}<td class="r">${x.level}</td><td class="r">${pr ? `<b>${fmt(pr)}</b>` : '<span class="mut">—</span>'}</td></tr>${open ? `<tr class="dt"><td></td><td colspan="${5 + keys.length + (wp ? 1 : 0)}"><div class="dtop">${pic(x.img, 64)}${x.arme ? armeHtml(x.arme) : ''}<ul class="stl">${x.lines.map(l => `<li class="${l.max < 0 ? 'neg' : ''}">${statPic(l.key)}<span>${STATS[l.key].unique ? '' : `<b>${rng(l)}</b> `}${esc(l.key)}</span></li>`).join('')}</ul></div>${x.set ? `<p><button class="link" data-set="${esc(x.set)}">${esc(x.set)}</button></p>` : ''}<p class="mut">Difficulté ${v.d.label.toLowerCase()} : ${esc(v.d.why.slice(0, 3).join(', '))}.</p><p class="mut">${esc(v.st?.why || 'Cité nulle part, et rien de relevé pour l\'instant.')}</p><div class="row">${followBtn(x.name)}</div></td></tr>` : ''}`; }).join('') || '<tr><td colspan="8">Aucun équipement ne correspond à ces filtres.</td></tr>';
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
  else if (d.tri) { if (B.tri === d.tri) B.dir = -B.dir; else { B.tri = d.tri; B.dir = ['nom', 'cat', 'statut'].includes(d.tri) ? 1 : -1; } }
  else if (d.more) B.more = B.more === d.more ? '' : d.more; else if (d.set) { B.set = d.set; B.n = 50; } else if (d.fol) follow(d.fol);
  else if (d.x) { const [k, ...r] = d.x.split(':'), v = r.join(':'); if (k === 'set') B.set = ''; else if (k === 'stat') dropStat(v); else B[k] = B[k].filter(x => x !== v); } else return;
  drawBanque();
});
function dropStat(k) { delete B.stats[k]; if (B.tri === 's:' + k) { B.tri = 'nom'; B.dir = 1; } }
$('banque').addEventListener('change', e => {
  const t = e.target, d = t.dataset;
  if (d.n) B[d.n] = Math.max(1, Math.min(200, num(t.value) || (d.n === 'min' ? 1 : 200))); else if (d.min) B.stats[d.min] = num(t.value);
  else if (d.f === 'stat') { if (t.checked) { B.stats[t.value] = 0; B.tri = 's:' + t.value; B.dir = -1; } else dropStat(t.value); }
  else if (d.f) B[d.f] = flip(B[d.f], t.value); else return;
  B.n = 50; t.blur?.(); drawBanque();
});
