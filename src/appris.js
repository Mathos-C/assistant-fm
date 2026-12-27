// ---------- Ce que l'appli apprend : chances réelles, runes prévues contre dépensées, prix conseillé contre obtenu ----------
const share = x => { const v = x * 100; return `${v < 10 ? (Math.round(v * 10) / 10).toString().replace('.', ',') : Math.round(v)} %`; }, times = r => (Math.round(r * 10) / 10).toString().replace('.', ',') + ' fois';
// Au départ de la FM, on note ce qu'elle devrait coûter. Si l'objectif change en route, on refait le calcul avec ce qui est déjà dépensé.
function foresee() {
  const key = JSON.stringify([S.goal, S.specs, S.lines.map(l => [l.key, l.target, l.role])]); if (S.prevFor === key) return; S.prevFor = key; const me = S, base = S.spent, n = Object.values(S.count).reduce((a, b) => a + b, 0);
  think('prev', [{ s: { ...S, prices: {}, budget: 0 } }], ([r]) => { if (S !== me || r.noPrice || Object.values(S.count).reduce((a, b) => a + b, 0) > n + 3) return; S.prev = { c: Math.round(base + r.cost), h: Math.round(base + Math.max(r.high, r.cost)), ok: r.ok }; keepFm(); }, 400);
}
const costHint = () => { const h = Plan.habits(hist); return h.nCost >= 3 && h.cost > 1.25 ? `<p class="warn">Tes dernières FM ont coûté ${times(h.cost)} l'estimation : prévois large.</p>` : ''; };
function prevHtml(h) {
  if (!h.prev) return ''; const r = h.spent / h.prev.c, over = h.spent > h.prev.h * 1.1, under = h.spent < h.prev.c * 0.8;
  return `<p>Runes prévues : <b>${about(h.prev.c)} à ${about(h.prev.h)}</b>. Dépensées : <b>${fmt(h.spent)}</b>. ${!h.done ? 'Tu t\'es arrêté avant l\'objectif, donc cette FM ne compte pas dans la comparaison des coûts.' : over ? `<span class="neg">Plus cher que prévu (${times(r)}).</span>` : under ? '<span class="pos">Moins cher que prévu.</span>' : 'Dans la fourchette prévue.'}</p>`;
}
function drawLearned() {
  const L = Plan.learn(tries), H = Plan.habits(hist), n = L.n, names = { bonne: ['Chance bonne', 'critique à 35 % ou plus'], moyenne: ['Chance moyenne', 'critique de 15 à 35 %'], faible: ['Chance faible', 'over, petit exo, item presque parfait'], loterie: ['Gros exo', 'PA, PM, PO, invocation'] };
  const row = z => { const s = L.zones[z], c = (a, b) => s.n ? `<b>${share(a / s.n)}</b> <span class="mut">prévu ${share(b / s.n)}</span>` : '<span class="mut">pas encore</span>'; return `<tr><td>${names[z][0]}<br><span class="mut">${names[z][1]}</span></td><td>${s.n ? fmt(s.n) : '—'}</td><td>${c(s.ok, s.pok)}</td><td>${c(s.sc, s.psc)}</td></tr>`; };
  const past = hist.filter(h => h.prev || h.est && h.status === 'vendu' && h.sold).slice(0, 6);
  $('learn').innerHTML = `<p>${!n ? 'Rien encore : forgemage avec le suivi ouvert, l\'appli note chaque rune toute seule.' : n < 50 ? `<b>${n} runes notées.</b> C'est un début : la formule de DoFocus compte encore beaucoup.` : n < 200 ? `<b>${fmt(n)} runes notées.</b> Tes résultats corrigent de plus en plus la formule de DoFocus.` : `<b>${fmt(n)} runes notées.</b> La formule est bien réglée sur tes résultats.`}</p>
  <div class="scroll"><table><thead><tr><th>Type de rune</th><th>Essais</th><th>Passent, critique ou non</th><th>Critiques</th></tr></thead><tbody>${Plan.ZONES.map(row).join('')}</tbody></table></div>
  <h2 style="margin-top:20px">Prévu et réel</h2>
  <p>${H.nCost ? `Tes FM terminées coûtent <b>${times(H.cost)}</b> l'estimation${H.nCost < 3 ? ' (peu de recul)' : ''}.` : 'Termine une FM pour comparer les runes prévues et dépensées.'} ${H.nSale ? `Tu vends à <b>${share(H.sale)}</b> du prix conseillé${H.nSale < 3 ? ' (peu de recul)' : ''} : les bénéfices estimés en tiennent compte.` : 'Note tes prix de vente : l\'appli ajustera les bénéfices estimés.'}</p>
  ${past.length ? `<div class="scroll"><table><thead><tr><th>Item</th><th>Runes prévues</th><th>Dépensées</th><th>Prix conseillé</th><th>Vendu</th></tr></thead><tbody>${past.map(h => `<tr><td>${esc(h.name)}${h.done ? '' : '<br><span class="mut">objectif non atteint</span>'}</td><td>${h.prev ? `${about(h.prev.c)} à ${about(h.prev.h)}` : '—'}</td><td>${fmt(h.spent)}</td><td>${h.est ? fmt(h.est) : '—'}</td><td>${sold(h) ? fmt(h.sold) : '<span class="mut">pas encore</span>'}</td></tr>`).join('')}</tbody></table></div>` : ''}<p class="mut">Seules les runes conseillées ou choisies dans l'appli sont comptées. Tout reste dans ce navigateur et dans tes sauvegardes.</p>`;
}
