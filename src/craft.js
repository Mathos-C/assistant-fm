// ---------- Coût de fabrication, utilisé par l'étude, la banque et le brisage ----------
const RES_OLD = 3 * DAY; let res = cleanRes(load('res', {}));
function cleanRes(o) { return Object.fromEntries(Object.entries(o || {}).filter(([, v]) => Array.isArray(v) && num(v[0]) > 0).map(([k, v]) => [k, [num(v[0]), num(v[1]), ['moyen', 'exact', 'main'].includes(v[2]) ? v[2] : 'moyen']])); }
function setRes(name, val, src) {
  const o = res[name]; if (src === 'moyen' && o && o[2] !== 'moyen' && Date.now() - o[1] < DAY) return false;
  if (val > 0) { res[name] = [val, Date.now(), src]; if (itemIndex[flatN(name)]) note('item', name, { a: val }); } else delete res[name]; save('res', res); return true;
}
const runeOf = n => /^Rune /.test(n) ? Market.findRune(n) : null;
const recipe = n => { const r = RECETTES.r[n]; return r && { job: RECETTES.jobs[r[0]] || '', level: r[1], ing: r[2].flatMap((v, i) => i % 2 ? [] : [[RECETTES.ing[v], r[2][i + 1]]]) }; };
// Un prix de ressource de plus de 7 jours ne sert plus au calcul.
const buyable = n => { const r = runeOf(n); return r ? prices[r] || 0 : res[n] && Date.now() - res[n][1] < 7 * DAY ? res[n][0] : 0; };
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
const buyRef = n => { const c = carnet[n]; return c?.floor && Date.now() - c.t < RES_OLD ? c.floor : res[n]?.[0] || c?.floor || 0; };
$('cflist2').innerHTML = ITEMS.map(i => `<option value="${esc(i[0])}">`).join('');
