// ---------- Banque d'items : filtrer par stats, comparer, FM ou briser ----------
let coefs = load('coefs', {}); const B = { q: '', type: '', min: 1, max: 200, stats: [], tri: 'prises', but: '', n: 25, sel: [] }, MAXSEL = 5;
// Popularité : la plus forte part parmi les tranches de niveau.
const wornBy = {}; META.tranches.forEach(t => t.items.forEach(([n, c]) => { const l = itemIndex[flatN(n)]?.[1] || 0, s = c / t.n; if (l <= t.max && s > (wornBy[n]?.s || 0)) wornBy[n] = { s, t: t.min === t.max ? `${t.min}` : `${t.min} à ${t.max}` }; }));
const bank = ITEMS.map(i => ({ name: i[0], level: i[1], type: i[3], sale: i[4] !== 0, drop: i[5] === 1, lines: i[2].map(([k, min, max]) => ({ key: statKeys[k], min, max, val: (min + max) / 2, role: 'garder' })) }));
const byName = Object.fromEntries(bank.map(x => [x.name, x])), popular = n => (wornBy[n]?.s || 0) >= 0.05 || !!GUIDE[n]?.length;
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
  const d = Engine.difficulty(x.lines, x.level), b = breaking(x), c = costOf(x.name), seuil = b.v && c ? c.v / b.v * 100 : 0, k = coefs[x.name]?.[0] || 0, gain = k && b.v && c ? b.v * k / 100 - c.v : null, o = { d, b, c, seuil, k, gain };
  if (popular(x.name)) return { ...o, t: d.label === 'Difficile' ? 'À FM, mais difficile' : 'À FM', cl: d.label === 'Difficile' ? 'moyenne' : 'bonne', why: 'Souvent porté ou cité : un beau jet a des chances de se vendre.' };
  if (gain != null) return { ...o, t: gain > 0 ? 'À briser' : 'Ne pas briser', cl: gain > 0 ? 'bonne' : 'faible', why: `Au coefficient ${k} %, tu ${gain > 0 ? 'gagnes' : 'perds'} ${fmt(Math.abs(gain))} par item.` };
  if (seuil) return { ...o, t: seuil <= 150 ? 'Bon candidat au brisage' : seuil <= 500 ? 'Brisage à tester' : 'Peu d\'intérêt', cl: seuil <= 150 ? 'bonne' : seuil <= 500 ? 'moyenne' : 'faible', why: `Peu porté. Rentable à briser si son coefficient dépasse ${fmt(Math.ceil(seuil))} %.` };
  return { ...o, t: 'Prix à relever', cl: '', why: `Peu porté : plutôt à briser qu'à FM. ${b.missing.length ? 'Il manque des prix de runes. ' : ''}${c ? '' : 'Il manque son prix d\'achat ou de fabrication.'}` };
}
function found() {
  const q = flatN(B.q); let L = bank.filter(x => x.level >= B.min && x.level <= B.max && (!q || flatN(x.name).includes(q)) && (!B.type || x.type === B.type) && B.stats.every(s => x.lines.some(l => l.key === s.key && l.max >= s.min)));
  // Règles de brisage : peu porté, non dropable, fabricable, et lourd en stats.
  if (B.but === 'briser') L = L.filter(x => !popular(x.name) && !x.drop && x.sale && recipe(x.name)); if (B.but === 'fm') L = L.filter(x => popular(x.name) && x.sale);
  const S0 = s => (a, b) => s(b) - s(a) || a.name.localeCompare(b.name), stat = B.stats[0]?.key;
  const tri = { prises: S0(x => wornBy[x.name]?.s || 0), poids: S0(breakWeight), niveau: S0(x => x.level), stat: S0(x => x.lines.find(l => l.key === stat)?.max || 0), seuil: (a, b) => cut.get(a) - cut.get(b) || breakWeight(b) - breakWeight(a) }, cut = B.tri === 'seuil' ? new Map(L.map(x => [x, verdictOf(x).seuil || 1e12])) : null;
  return L.sort(tri[B.tri] || tri.prises);
}
const rng = l => STATS[l.key].unique ? 'Oui' : l.min === l.max ? `${l.max}` : `${l.min} à ${l.max}`;
function compareHtml(X) {
  const V = X.map(verdictOf), keys = [...new Set(X.flatMap(x => x.lines.map(l => l.key)))], tr = (t, f) => `<tr><th scope="row">${t}</th>${X.map((x, i) => `<td>${f(x, V[i])}</td>`).join('')}</tr>`;
  return `<table class="cmp"><thead><tr><th></th>${X.map(x => `<th><b>${esc(x.name)}</b><br><span class="mut">${esc(x.type)}, niveau ${x.level}</span><br><button class="link nm" data-sel="${esc(x.name)}">Retirer</button></th>`).join('')}</tr></thead><tbody>
  ${tr('Conseil', (x, v) => `<span class="pill ${v.cl}">${v.t}</span><br><span class="mut">${esc(v.why)}</span>`)}
  ${tr('Porté par', x => wornBy[x.name] ? `${Math.max(1, Math.round(wornBy[x.name].s * 100))} % <span class="mut">des builds ${wornBy[x.name].t}</span>` : '<span class="mut">rare</span>')}
  ${tr('Cité par un guide', x => GUIDE[x.name] ? `Oui <span class="mut">(${esc([...new Set(GUIDE[x.name].map(g => g[2]))].join(', '))})</span>` : 'Non')}
  ${tr('Difficulté de FM', (x, v) => `${v.d.label}<br><span class="mut">${esc(v.d.why.slice(0, 2).join(', '))}</span>`)}
  ${tr('Runes pour un beau jet', x => { const r = runeCost(x); return r.missing.length ? '<span class="mut">prix manquants</span>' : `${fmt(r.t)}<br><span class="mut">si tout passe</span>`; })}
  ${tr('Obtenir l\'item', (x, v) => v.c ? `${fmt(v.c.v)} <span class="mut">(${v.c.how})</span>` : '<span class="mut">prix à relever</span>')}
  ${tr('Runes au brisage', (x, v) => v.b.v ? `${fmt(v.b.v)}<br><span class="mut">à 100 %, ${v.b.focus ? `focus ${esc(v.b.focus)}` : 'sans focus'}</span>` : `<span class="mut">${v.b.missing.length ? `manque : ${esc(v.b.missing.slice(0, 3).join(', '))}` : '—'}</span>`)}
  ${tr('Rentable à partir de', (x, v) => v.seuil ? `<b>${fmt(Math.ceil(v.seuil))} %</b>` : '—')}
  ${tr('Coefficient vu en jeu', x => `<input type="number" min="1" max="4000" aria-label="Coefficient de ${esc(x.name)}" data-coef="${esc(x.name)}" value="${coefs[x.name]?.[0] || ''}"> %`)}
  ${tr('S\'obtient en combat', x => x.drop ? 'Oui' : 'Non')}
  <tr><th scope="row" colspan="${X.length + 1}" class="sep">Statistiques</th></tr>
  ${keys.map(k => { const best = Math.max(...X.map(x => x.lines.find(l => l.key === k)?.max ?? -1e9)); return tr(esc(k), x => { const l = x.lines.find(l => l.key === k); return l ? `<span class="${X.filter(y => y.lines.some(m => m.key === k)).length > 1 && l.max === best ? 'pos' : ''}">${rng(l)}</span>` : '<span class="mut">—</span>'; }); }).join('')}
  ${tr('', x => followBtn(x.name))}</tbody></table>`;
}
function drawBanque() {
  const L = found(), S1 = L.slice(0, B.n), X = B.sel.map(n => byName[n]);
  $('bsel').hidden = !X.length; if (X.length) { $('bseltitle').textContent = `Comparaison (${X.length} sur ${MAXSEL}), prix de ${server}`; $('bcmp').innerHTML = compareHtml(X); }
  $('bchips').innerHTML = B.stats.map((s, i) => `<span class="chip">${esc(s.key)} ≥ <input type="number" data-smin="${i}" aria-label="Minimum ${esc(s.key)}" value="${s.min}"><button class="link" data-sdel="${i}" aria-label="Retirer ${esc(s.key)}">×</button></span>`).join('');
  $('bcount').textContent = `${fmt(L.length)} item${L.length > 1 ? 's' : ''}.${B.but === 'briser' ? ' Peu portés, impossibles à obtenir en combat, et fabricables.' : ''}${B.sel.length >= MAXSEL ? ` Maximum ${MAXSEL} items à comparer.` : ''}`;
  $('blist').innerHTML = S1.map(x => { const v = verdictOf(x), on = B.sel.includes(x.name); return `<tr class="${on ? 'on' : ''}"><td><input type="checkbox" data-sel="${esc(x.name)}" aria-label="Comparer ${esc(x.name)}" ${on ? 'checked' : ''} ${!on && B.sel.length >= MAXSEL ? 'disabled' : ''}></td><td><b>${esc(x.name)}</b><br><span class="mut">${esc(x.type)}, niveau ${x.level}</span></td><td class="mut">${x.lines.map(l => `${B.stats.some(s => s.key === l.key) ? `<b class="pos">${rng(l)} ${esc(l.key)}</b>` : `${STATS[l.key].unique ? '' : rng(l) + ' '}${esc(l.key)}`}`).join(', ')}</td><td>${wornBy[x.name] ? Math.max(1, Math.round(wornBy[x.name].s * 100)) + ' %' : '<span class="mut">rare</span>'}</td><td><span class="pill ${v.cl}">${v.t}</span></td></tr>`; }).join('') || '<tr><td>Aucun item pour ces filtres.</td></tr>';
  $('bmore').hidden = L.length <= B.n; $('bmore').textContent = `Afficher plus (${fmt(L.length - S1.length)} restants)`;
}
$('btype').innerHTML = '<option value="">Tous</option>' + [...new Set(bank.map(x => x.type))].sort((a, b) => a.localeCompare(b)).map(t => `<option>${esc(t)}</option>`).join('');
$('bstatadd').innerHTML = '<option value="">Ajouter une stat…</option>' + statKeys.map(k => `<option>${esc(k)}</option>`).join('');
for (const [id, k] of [['bq', 'q'], ['btype', 'type'], ['bmin', 'min'], ['bmax', 'max'], ['btri', 'tri'], ['bbut', 'but']]) $(id).addEventListener(k === 'q' ? 'input' : 'change', e => { B[k] = k === 'min' ? +e.target.value || 1 : k === 'max' ? +e.target.value || 200 : e.target.value; if (k === 'but' && B.but) $('btri').value = B.tri = B.but === 'briser' ? 'poids' : 'prises'; B.n = 25; drawBanque(); });
$('bstatadd').onchange = e => { if (e.target.value && !B.stats.some(s => s.key === e.target.value)) { B.stats.push({ key: e.target.value, min: 1 }); $('btri').value = B.tri = 'stat'; } e.target.value = ''; B.n = 25; drawBanque(); };
$('bmore').onclick = () => { B.n += 50; drawBanque(); };
$('bclear').onclick = () => { B.sel = []; drawBanque(); };
$('banque').addEventListener('click', e => { const d = e.target.dataset; if (d.sel) { B.sel = B.sel.includes(d.sel) ? B.sel.filter(n => n !== d.sel) : B.sel.length < MAXSEL ? [...B.sel, d.sel] : B.sel; } else if (d.sdel) B.stats.splice(+d.sdel, 1); else if (d.fol) follow(d.fol); else return; drawBanque(); });
$('banque').addEventListener('change', e => { const d = e.target.dataset; if (d.coef) { const v = Math.min(4000, num(e.target.value)); if (v > 0) coefs[d.coef] = [v, Date.now()]; else delete coefs[d.coef]; save('coefs', coefs); drawBanque(); } else if (d.smin != null) { B.stats[+d.smin].min = num(e.target.value); drawBanque(); } });
view('intro');
