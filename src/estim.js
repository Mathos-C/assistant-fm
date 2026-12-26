// ---------- Prix de vente conseillé, d'après les offres relevées dans l'HDV ----------
let marche = cleanMarche(load('marche', {}));
function cleanMarche(o) { return Object.fromEntries(Object.entries(o || {}).filter(([, m]) => m && Array.isArray(m.o)).map(([n, m]) => [n, { t: num(m.t), m: num(m.m), d: m.d == null ? null : num(m.d), o: m.o.filter(x => Array.isArray(x) && Array.isArray(x[2])).map(x => [num(x[0]), num(x[1]), x[2].filter(j => Array.isArray(j) && statKeys[j[0]]).map(j => [num(j[0]), num(j[1])])]) }])); }
// Appelé à chaque étude : on garde les offres dont le jet est connu, pour les 40 derniers items.
function keepMarket(n) {
  const bad = Market.suspects(study.offers), o = study.offers.filter(x => x.jet && !bad.has(x)).slice(0, 120).map(x => [x.price, x.lot, x.jet.map(j => [statKeys.indexOf(j.key), j.val])]); if (!o.length) return;
  marche[n] = { t: Date.now(), m: study.sales?.median || marche[n]?.m || 0, d: study.sales ? study.sales.sold / study.sales.days : marche[n]?.d ?? null, o };
  const old = Object.entries(marche).sort((a, b) => b[1].t - a[1].t); if (old.length > 40) marche = Object.fromEntries(old.slice(0, 40)); save('marche', marche);
}
const tplOf = (n, lines) => { const it = itemIndex[flatN(n || '')]; return it ? it[2].map(([k, min, max]) => ({ key: statKeys[k], min, max })) : (lines || []).filter(l => l.max > 0).map(({ key, min, max }) => ({ key, min, max })); };
function estimate(name, lines) {
  const n = canon(name || ''), m = marche[n], tpl = tplOf(n, lines); if (!m || !tpl.length) return { none: true, name: n };
  const offers = m.o.map(([price, lot, j]) => ({ price, lot, unit: price / lot, jet: j.map(([k, val]) => ({ key: statKeys[k], val })) }));
  return { ...Market.estimate({ jet: lines.filter(l => l.val).map(({ key, val }) => ({ key, val })), tpl, offers, median: m.m }), name: n, t: m.t, d: m.d, m: m.m };
}
function estHtml(e, cost) {
  if (e.none) return '<p>Aucune offre de cet item n\'a encore été relevée sur ce serveur.</p>';
  if (!e.quick) return '<p>Pas assez d\'offres comparables avec un jet lu. Survole quelques offres dans l\'HDV.</p>';
  const old = Date.now() - e.t > RES_OLD, be = Math.ceil(cost / TAX), gain = p => { const g = p * TAX - cost; return `<span class="${g >= 0 ? 'pos' : 'neg'}">${signed(g)}</span>`; };
  return `<div class="trio" style="margin:0 0 10px"><div><span>Vente rapide</span><b>${fmt(e.quick)}</b>${gain(e.quick)}</div><div><span>Vente patiente</span><b>${fmt(e.slow)}</b>${gain(e.slow)}</div><div><span>Fiabilité</span><b>${e.trust}</b><span>${e.n} offre${e.n > 1 ? 's' : ''} comparable${e.n > 1 ? 's' : ''}</span></div></div>
  <p><span class="pill ${e.kinds.length ? 'spec' : e.q >= 0.85 ? 'bonne' : ''}">${esc(e.group)}</span> <b>${Math.round(e.q * 100)} %</b> <span class="mut">du jet parfait</span></p><p>${esc(e.why)}</p>
  ${e.near.length ? `<div class="scroll"><table><thead><tr><th>Offres les plus proches</th><th>Jet</th></tr></thead><tbody>${e.near.map(o => `<tr><td><b>${fmt(o.unit)}</b></td><td class="mut"><b>${Math.round(o.q * 100)} %</b> ${esc(o.jet.map(j => STATS[j.key].unique ? 'Arme de chasse' : `${j.val} ${j.key}`).join(', '))}</td></tr>`).join('')}</tbody></table></div>` : ''}
  ${e.quick < be ? `<p class="warn">⚠ Il faudrait le vendre au moins ${fmt(be)} pour ne pas perdre d'argent. Attends, ou garde-le pour toi.</p>` : ''}${e.m && e.quick > e.m * 3 ? `<p class="warn">⚠ C'est ${Math.round(e.quick / e.m)} fois le prix médian vendu (${fmt(e.m)}) : la vente peut être longue.</p>` : ''}${old ? `<p class="warn">⚠ Prix relevés ${ago(e.t)} : refais un tour dans l'HDV avant de le mettre en vente.</p>` : ''}<p class="mut">Ce sont des prix demandés par d'autres vendeurs, pas des ventes assurées.</p>`;
}
function drawBilan() { if (!last) return; $('bprev').innerHTML = prevHtml(last); const e = estimate(last.name, last.jet || []); $('bestim').innerHTML = estHtml(e, inv(last)); $('bscan').textContent = e.none ? 'Relever les prix dans l\'HDV' : 'Actualiser les prix dans l\'HDV'; }
$('bscan').onclick = () => { study = getStudy(canon(last.name)); goTo('etude'); say(`Ouvre « ${study.name} » dans l'HDV et survole quelques offres : le prix conseillé s'affiche au fur et à mesure.`); };
// Dans l'étude : si tu as cet item en vente (ou en cours de FM), son prix conseillé suit les offres lues.
function drawMine() {
  const mine = study && hist.find(h => h.srv === server && h.status === 'vente' && h.jet?.length && canon(h.name) === canon(study.name)); $('mminec').hidden = !mine; if (!mine) return;
  $('mmine').innerHTML = estHtml(estimate(mine.name, mine.jet), inv(mine)); $('mbil').hidden = last !== mine;
}
$('mbil').onclick = () => { view('bilan'); drawBilan(); };
