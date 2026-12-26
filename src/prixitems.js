// ---------- Prix moyen des équipements (HDV et Encyclopédie) ----------
const RES_OLD = 3 * DAY; let res = cleanRes(load('res', {}));
function cleanRes(o) { return Object.fromEntries(Object.entries(o || {}).filter(([k, v]) => itemIndex[flatN(k)] && Array.isArray(v) && num(v[0]) > 0).map(([k, v]) => [k, [num(v[0]), num(v[1]), ['moyen', 'exact', 'main'].includes(v[2]) ? v[2] : 'moyen']])); }
function setRes(name, val, src) {
  if (!itemIndex[flatN(name)]) return false; const o = res[name]; if (src === 'moyen' && o && o[2] !== 'moyen' && Date.now() - o[1] < DAY) return false;
  if (val > 0) { res[name] = [val, Date.now(), src]; note('item', name, { a: val }); } else delete res[name]; save('res', res); return true;
}
const craftable = new Set(RECETTES.f);
const buyRef = n => { const c = carnet[n]; return c?.floor && Date.now() - c.t < RES_OLD ? c.floor : res[n]?.[0] || c?.floor || 0; };
$('cflist2').innerHTML = ITEMS.map(i => `<option value="${esc(i[0])}">`).join('');
