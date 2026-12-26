// ---------- Fabrication : vaut-il mieux acheter ou fabriquer ? ----------
const RES_OLD = 3 * DAY; let res = cleanRes(load('res', {})), craftSel = load('craftSel', '');
function cleanRes(o) { return Object.fromEntries(Object.entries(o || {}).filter(([, v]) => Array.isArray(v) && num(v[0]) > 0).map(([k, v]) => [k, [num(v[0]), num(v[1]), ['moyen', 'exact', 'main'].includes(v[2]) ? v[2] : 'moyen']])); }
function setRes(name, val, src) {
  const o = res[name]; if (src === 'moyen' && o && o[2] !== 'moyen' && Date.now() - o[1] < DAY) return false;
  if (val > 0) res[name] = [val, Date.now(), src]; else delete res[name]; save('res', res); return true;
}
const runeOf = n => /^Rune /.test(n) ? Market.findRune(n) : null;
const recipe = n => { const r = RECETTES.r[n]; return r && { job: RECETTES.jobs[r[0]] || '', level: r[1], ing: r[2].flatMap((v, i) => i % 2 ? [] : [[RECETTES.ing[v], r[2][i + 1]]]) }; };
const buyable = n => { const r = runeOf(n); return r ? prices[r] || 0 : res[n]?.[0] || 0; };
// Coût d'un objet : pour chaque ingrédient, le moins cher entre l'acheter et le fabriquer.
function craftCost(name, trail = []) {
  const r = recipe(name); if (!r || trail.includes(name) || trail.length > 3) return null;
  const lines = r.ing.map(([n, q]) => {
    const buy = buyable(n), sub = craftCost(n, [...trail, name]), make = sub && !sub.missing.length ? sub.total : 0;
    const unit = buy && make ? Math.min(buy, make) : buy || make; return { n, q, buy, make, unit, how: make && (!buy || make < buy) ? 'fabriquer' : 'acheter' };
  });
  return { ...r, lines, total: Math.round(lines.reduce((s, l) => s + l.q * l.unit, 0)), missing: lines.filter(l => !l.unit).map(l => l.n) };
}
const doneCost = n => { const c = craftCost(n); return c && !c.missing.length ? c.total : 0; };
const oldRes = n => { if (runeOf(n)) return !fresh(runeOf(n)); return !res[n] || Date.now() - res[n][1] > RES_OLD; };
const buyRef = n => { const c = carnet[n]; return c?.floor && Date.now() - c.t < RES_OLD ? c.floor : res[n]?.[0] || c?.floor || 0; };
const sellRef = n => carnet[n]?.median || res[n]?.[0] || 0;
// Ressources à relever : d'abord celles de l'item choisi, puis celles du carnet, les plus fréquentes en tête.
function needRes() {
  const mine = craftSel && recipe(craftSel) ? recipe(craftSel).ing.map(x => x[0]).filter(oldRes) : []; if (mine.length) return mine;
  const f = {}; for (const c of Object.values(carnet)) for (const [n] of recipe(c.name)?.ing || []) if (oldRes(n)) f[n] = (f[n] || 0) + 1;
  return Object.entries(f).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(x => x[0]);
}
function craftRows() {
  const names = new Set([...Object.keys(carnet), ...(craftSel ? [craftSel] : [])].filter(n => recipe(n)));
  return [...names].map(n => { const c = craftCost(n), ok = !c.missing.length, buy = buyRef(n), sell = sellRef(n); return { n, c, ok, buy, sell, gain: ok && sell ? sell * TAX - c.total : null }; }).sort((a, b) => (b.gain ?? -1e15) - (a.gain ?? -1e15) || a.c.missing.length - b.c.missing.length || a.n.localeCompare(b.n));
}
const resAge = n => { const r = runeOf(n); if (r) return age(r); const o = res[n]; if (!o) return ['à renseigner', 1]; const d = Math.floor((Date.now() - o[1]) / DAY); return [`${d < 1 ? 'aujourd\'hui' : d === 1 ? 'hier' : `il y a ${d} j`}${o[2] === 'moyen' ? ' · moyen' : ''}`, Date.now() - o[1] > RES_OLD]; };
function drawCraft() {
  if (craftSel && !recipe(craftSel)) craftSel = ''; const rows = craftRows(), need = needRes(); $('cftitle').textContent = `Fabriquer ou acheter, sur ${server}`;
  $('cfrows').innerHTML = rows.map(r => `<tr class="${r.n === craftSel ? 'on' : ''}"><td><button class="link nm" data-craft="${esc(r.n)}">${esc(r.n)}</button><br><span class="mut">${esc(r.c.job)} niveau ${r.c.level}</span></td><td>${r.ok ? `<b>${fmt(r.c.total)}</b>` : `<span class="warn">${r.c.missing.length} prix manquant${r.c.missing.length > 1 ? 's' : ''}</span>`}</td><td>${r.buy ? fmt(r.buy) : '—'}</td><td>${r.ok && r.buy ? r.c.total < r.buy ? '<span class="pill bonne">Fabriquer</span>' : '<span class="pill moyenne">Acheter</span>' : '—'}</td><td>${r.sell ? fmt(r.sell) : '—'}</td><td class="${r.gain == null ? '' : r.gain >= 0 ? 'pos' : 'neg'}">${r.gain == null ? '—' : signed(r.gain)}</td></tr>`).join('') || '<tr><td>Suis des items dans « Idées d\'items », ou cherche-en un ci-dessus.</td></tr>';
  const c = craftSel ? craftCost(craftSel) : null; $('cfdet').hidden = !c;
  if (c) {
    $('cfname').textContent = craftSel; $('cfsum').innerHTML = `<div><span>Fabriquer</span><b>${c.missing.length ? '—' : fmt(c.total)}</b></div><div><span>Acheter</span><b>${buyRef(craftSel) ? fmt(buyRef(craftSel)) : '—'}</b></div><div><span>Métier</span><b>${esc(c.job)} ${c.level}</b></div>`;
    $('cfing').innerHTML = c.lines.map(l => `<tr><td>${esc(l.n)}${l.make ? `<br><span class="mut">à fabriquer : ${fmt(l.make)}${l.how === 'fabriquer' ? ' (moins cher)' : ''}</span>` : ''}</td><td>× ${l.q}</td><td><input type="number" min="0" aria-label="Prix de ${esc(l.n)}" ${runeOf(l.n) ? `data-p="${esc(runeOf(l.n))}"` : `data-res="${esc(l.n)}"`} value="${l.buy || ''}"></td><td>${l.unit ? fmt(l.unit * l.q) : '—'}</td><td class="src${resAge(l.n)[1] ? ' o' : ''}">${esc(resAge(l.n)[0])}</td></tr>`).join('');
  }
  $('cfneed').textContent = need.length ? `${need.length} ressource${need.length > 1 ? 's' : ''} à relever : ${need.slice(0, 5).join(', ')}${need.length > 5 ? '…' : ''}` : rows.length ? 'Tous les prix utiles sont à jour.' : '';
  $('cfscan').textContent = pricing ? 'Arrêter la lecture' : 'Lire les prix dans l\'HDV'; $('cflast').textContent = pricing ? `${eye()} ${plast.length ? 'Derniers prix lus : ' + plast.slice(0, 4).join(', ') + '.' : ''}` : '';
}
function redrawCraft() { if (!$('craft').hidden && !$('craft').contains(document.activeElement?.closest?.('input'))) drawCraft(); }
function openCraft(n) { craftSel = n; save('craftSel', n); view('craft'); }
$('craft').addEventListener('click', e => { const n = e.target.dataset.craft; if (n) { craftSel = n; save('craftSel', n); drawCraft(); } });
$('craft').addEventListener('change', e => { const n = e.target.dataset.res; if (n) setRes(n, +e.target.value, 'main'); if (n || e.target.dataset.p) setTimeout(drawCraft); });
$('cflist').innerHTML = ITEMS.filter(i => RECETTES.r[i[0]]).map(i => `<option value="${esc(i[0])}">`).join('');
$('cflist2').innerHTML = ITEMS.map(i => `<option value="${esc(i[0])}">`).join('');
$('cfq').onchange = e => { const i = itemIndex[flatN(e.target.value)]; if (i && recipe(i[0])) { craftSel = i[0]; save('craftSel', craftSel); e.target.value = ''; drawCraft(); } else if (e.target.value) say('Item introuvable, ou sans recette.'); };
$('cfscan').onclick = () => { if (!pricing && !video) return say('Partage d\'abord l\'écran du jeu.'); pricing = !pricing; pseen = null; plast = []; say(pricing ? 'Cherche les ressources dans l\'HDV : leur prix moyen est noté dès qu\'il s\'affiche.' : 'Lecture des prix arrêtée.'); drawCraft(); pipDraw(); };
function craftCard() {
  const need = needRes(), c = craftSel ? craftCost(craftSel) : null;
  return `<div class="adv ${need.length ? '' : 'done'}"><div class="eyebrow">Prix des ressources · ${esc(server)}</div><div class="big">${need.length ? esc(need[0]) : 'Tout est à jour'}</div><p>${need.length ? 'Cherche cette ressource dans l\'HDV.' : 'Tu peux revenir à l\'appli.'}</p>${need.length > 1 ? `<p class="mut">Ensuite : ${esc(need.slice(1, 5).join(', '))}${need.length > 5 ? ` et ${need.length - 5} autres` : ''}</p>` : ''}${c ? `<p>${esc(craftSel)} : ${c.missing.length ? `${c.missing.length} prix manquants` : `<b>${fmt(c.total)}</b> à fabriquer`}</p>` : ''}<p class="mut">${pseen === 0 ? 'Je ne vois pas de liste de prix. Garde l\'overlay à côté de l\'HDV.' : plast.length ? 'Lus : ' + esc(plast.slice(0, 3).join(', ')) : ''}</p></div>`;
}
