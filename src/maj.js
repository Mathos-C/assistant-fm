// ---------- Mises à jour : ce que la bêta annonce ----------
// Demande d'ingrédients : quantités ajoutées ou retirées, toutes recettes changées confondues.
function demand(items) {
  const d = {}; for (const o of items) {
    const a = Object.fromEntries(o.craftAvant || []), b = Object.fromEntries(o.craft || []); if (!o.craftAvant && !o.neuf) continue;
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if ((a[k] || 0) !== (b[k] || 0)) (d[k] ||= []).push({ pour: o.nom, avant: a[k] || 0, apres: b[k] || 0 });
  }
  return Object.entries(d).map(([nom, l]) => ({ nom, l, delta: l.reduce((s, x) => s + x.apres - x.avant, 0) })).sort((x, y) => y.delta - x.delta || x.nom.localeCompare(y.nom));
}
function signals(o) {
  const s = []; if (o.neuf) s.push(['Nouveau', 'moyenne']);
  if (!o.neuf && o.poids >= 1) s.push(['Renforcé', 'bonne']); if (o.poids <= -1) s.push(['Affaibli', 'faible']);
  const vary = l => l.some(([, a, b]) => a !== b); if (!o.neuf && o.avant.length && !vary(o.avant) && vary(o.apres)) s.push(['Jet au hasard', 'moyenne']);
  if (o.craftAvant) { const t = l => l.reduce((x, [, q]) => x + q, 0), d = t(o.craft) - t(o.craftAvant); s.push(d < 0 ? ['Recette allégée', 'bonne'] : d > 0 ? ['Recette alourdie', 'faible'] : ['Recette changée', 'moyenne']); }
  if (o.autre) s.push(['Autres effets', '']); return s;
}
const jet = l => l.map(([k, a, b]) => `${a === b ? a : `${a} à ${b}`} ${statKeys[k]}`);
function detail(o) {
  const A = jet(o.avant), B = jet(o.apres), out = [];
  if (o.neuf) out.push(esc(B.join(', '))); else {
    const m = A.filter(x => !B.includes(x)), p = B.filter(x => !A.includes(x)); if (m.length || p.length) out.push(`<span class="mut">${esc(m.join(', ') || '—')}</span><br>→ ${esc(p.join(', ') || 'retiré')}`);
  }
  if (o.craftAvant) out.push(demand([o]).map(x => `${esc(x.nom)} : ${x.l[0].avant} → <b>${x.l[0].apres}</b>`).join('<br>')); return out.join('<br>');
}
let majTab = 'stats', majSet = 'items';
const MAJ = {
  stats: ['Items aux stats modifiées', 'Leurs statistiques changent. « Jet au hasard » : aujourd\'hui l\'item sort toujours avec les mêmes valeurs ; après la mise à jour, chaque exemplaire sera tiré entre un minimum et un maximum, comme la plupart des items. Un beau jet deviendra donc rare, et la FM utile.'],
  recettes: ['Recettes modifiées', 'Leurs statistiques ne changent pas, mais la recette oui. « Allégée » : il faudra moins d\'ingrédients, donc l\'item devrait coûter moins cher à fabriquer.'],
  ingredients: ['Ingrédients', 'Les ressources et items dont ces recettes auront plus ou moins besoin. Moins de demande tire le prix vers le bas, plus de demande vers le haut.'],
  neufs: ['Nouveaux items', 'Ils n\'existent pas encore dans le jeu.'],
};
const itemCell = o => `<td><b>${esc(o.nom)}</b><br><span class="mut">${esc(o.type)}, niveau ${o.niv}</span></td>`, folCell = n => `<td>${itemIndex[flatN(n)] ? followBtn(n) : ''}</td>`, sigCell = (o, f) => `<td><div class="sig">${signals(o).filter(([a]) => f.test(a)).map(([a, c]) => `<span class="pill ${c}">${a}</span>`).join('')}</div></td>`;
function drawMaj() {
  const P = PATCH, sets = { items: P.live === P.beta ? [] : P.items, prec: P.prec?.items || [] }; if (!sets[majSet].length) majSet = sets.items.length ? 'items' : 'prec';
  const items = sets[majSet], G = { stats: items.filter(o => !o.neuf && JSON.stringify(o.avant) !== JSON.stringify(o.apres)), recettes: items.filter(o => o.craftAvant), ingredients: demand(items), neufs: items.filter(o => o.neuf) };
  $('mjsrc').textContent = `Jeu en ${P.live}, bêta en ${P.beta}, comparées le ${P.date} avec DofusDB.`;
  $('mjset').innerHTML = [['items', `À venir (${P.beta})`], ['prec', P.prec && `Déjà sorti (${P.prec.version})`]].filter(([k, t]) => t && sets[k].length).map(([k, t]) => `<button data-mjs="${k}" aria-pressed="${k === majSet}">${esc(t)}</button>`).join('');
  $('mjtabs').innerHTML = Object.entries(MAJ).map(([k, [t]]) => `<button data-mj="${k}" aria-pressed="${k === majTab}">${t} (${G[k].length})</button>`).join('');
  const L = G[majTab], head = { stats: ['Item', 'Signal', 'Avant → après'], recettes: ['Item à fabriquer', 'Signal', 'Ingrédients qui changent'], ingredients: ['Ingrédient', 'Demande', 'Quantité par recette'], neufs: ['Item', 'Signal', 'Statistiques'] }[majTab];
  const up = G.ingredients.filter(x => x.delta > 0).length, down = G.ingredients.filter(x => x.delta < 0).length;
  const row = { stats: o => itemCell(o) + sigCell(o, /Renforcé|Affaibli|Jet|Autres/) + `<td>${detail({ ...o, craftAvant: null })}</td>` + folCell(o.nom), recettes: o => itemCell(o) + sigCell(o, /Recette/) + `<td>${detail({ ...o, apres: o.avant })}</td>` + folCell(o.nom), neufs: o => itemCell(o) + sigCell(o, /Nouveau/) + `<td>${detail(o)}</td><td></td>`,
    ingredients: x => `<td><b>${esc(x.nom)}</b></td><td>${x.delta > 0 ? '<span class="pill bonne">En hausse</span>' : x.delta < 0 ? '<span class="pill faible">En baisse</span>' : '<span class="pill">Déplacée</span>'}</td><td>${x.l.slice(0, 3).map(y => `${y.avant} → <b>${y.apres}</b> pour ${esc(y.pour)}`).join('<br>')}${x.l.length > 3 ? `<br><span class="mut">et ${x.l.length - 3} autres</span>` : ''}</td>${folCell(x.nom)}` }[majTab];
  $('mjbody').innerHTML = `<h2>${MAJ[majTab][0]}</h2><p class="mut">${MAJ[majTab][1]}</p>${majTab === 'ingredients' && L.length ? `<p>${up} en hausse, ${down} en baisse.${!up ? ' Aucune hausse cette fois : toutes les recettes modifiées demandent moins d\'ingrédients.' : ''}</p>` : ''}${L.length ? `<div class="scroll"><table><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}<th></th></tr></thead><tbody>${L.map(o => `<tr>${row(o)}</tr>`).join('')}</tbody></table></div>` : '<p>Rien dans cette rubrique.</p>'}`;
}
$('majs').addEventListener('click', e => { const d = e.target.dataset; if (d.mj) majTab = d.mj; else if (d.mjs) majSet = d.mjs; else return; drawMaj(); });
$('majs').addEventListener('click', e => { const n = e.target.dataset.fol; if (n) { follow(n); drawMaj(); } });
