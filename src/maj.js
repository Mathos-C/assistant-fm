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
  const vary = l => l.some(([, a, b]) => a !== b); if (!o.neuf && o.avant.length && !vary(o.avant) && vary(o.apres)) s.push(['Jet variable', 'moyenne']);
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
function drawMaj() {
  const P = PATCH, same = P.live === P.beta, sets = [[P.items, same ? null : `À venir (bêta ${P.beta})`], [P.prec?.items || [], P.prec && `Sorti avec la ${P.prec.version}, vu le ${P.prec.date}`]].filter(([i, t]) => i.length && t);
  $('mjsrc').textContent = `Jeu en ${P.live}, bêta en ${P.beta}, comparées le ${P.date} avec DofusDB.`;
  $('mjbody').innerHTML = sets.map(([items, t]) => {
    const d = demand(items), row = x => `<tr><td><b>${esc(x.nom)}</b></td><td>${x.delta > 0 ? '<span class="pill bonne">En hausse</span>' : x.delta < 0 ? '<span class="pill faible">En baisse</span>' : '<span class="pill">Déplacée</span>'}</td><td>${x.l.slice(0, 3).map(y => `${y.avant} → <b>${y.apres}</b> pour ${esc(y.pour)}`).join('<br>')}${x.l.length > 3 ? `<br><span class="mut">et ${x.l.length - 3} autres</span>` : ''}</td><td>${itemIndex[flatN(x.nom)] ? followBtn(x.nom) : ''}</td></tr>`;
    return `<div class="card"><h2>${esc(t)}</h2>${d.length ? `<h3>Demande d'ingrédients</h3><p class="mut">Quand une recette en demande moins, le prix de l'ingrédient a tendance à baisser, et inversement.</p><div class="scroll"><table><thead><tr><th>Ingrédient</th><th>Demande</th><th>Quantité par recette</th><th></th></tr></thead><tbody>${d.map(row).join('')}</tbody></table></div>` : ''}<h3>Items modifiés (${items.length})</h3><div class="scroll"><table><thead><tr><th>Item</th><th>Signal</th><th>Avant → après</th><th></th></tr></thead><tbody>${items.map(o => `<tr><td><b>${esc(o.nom)}</b><br><span class="mut">${esc(o.type)}, niveau ${o.niv}</span></td><td><div class="sig">${signals(o).map(([a, c]) => `<span class="pill ${c}">${a}</span>`).join('')}</div></td><td>${detail(o)}</td><td>${itemIndex[flatN(o.nom)] ? followBtn(o.nom) : ''}</td></tr>`).join('')}</tbody></table></div></div>`;
  }).join('') || '<div class="card"><p>Aucun changement d\'équipement repéré entre la bêta et le jeu.</p></div>';
}
$('majs').addEventListener('click', e => { const n = e.target.dataset.fol; if (n) { follow(n); drawMaj(); } });
view('intro');
