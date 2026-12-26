// ---------- Garde-fous : ce qui vieillit, ce qui manque, et les saisies bizarres ----------
const dayOf = t => { const m = String(t || '').match(/(\d+)\/(\d+)\/(\d+)/); return m ? +new Date(+m[3], m[2] - 1, +m[1]) : 0; }, many = (n, a, b) => n > 1 ? b : a;
// Version du jeu déjà vue : à chaque nouvelle version, les items du carnet qu'elle modifie sont à étudier de nouveau.
let gameSeen = load('version', null); if (gameSeen?.v !== PATCH.live) { gameSeen = { v: PATCH.live, t: gameSeen ? Date.now() : 0 }; save('version', gameSeen); }
const changedByPatch = () => { const names = new Set((PATCH.prec?.items || []).map(o => o.nom)); return Object.values(carnet).filter(c => c.t > 0 && c.t < gameSeen.t && names.has(c.name)); };
// Tout ce qui est à vérifier, le plus important d'abord : [nombre, texte, page, important ?]
function checks() {
  const now = Date.now(), due = sources.filter(needCheck).length, sell = hist.filter(h => h.srv === server && h.status === 'vente'), long = sell.filter(h => h.date && now - h.date > 7 * DAY).length, patch = changedByPatch().length;
  const saved = load('sauve', 0), worth = hist.length + sources.length > 0 || tries.length > 20, old = ALL.filter(r => !fresh(r.name)).length, need = toSurvey().length, beta = PATCH.live !== PATCH.beta ? PATCH.items.length : 0, data = Math.floor((now - dayOf(META.date)) / DAY);
  return [
    [due, `${many(due, 'source', 'sources')} à vérifier ce mois-ci`, 'src', true],
    [patch, `${many(patch, 'item du carnet modifié', 'items du carnet modifiés')} par la mise à jour ${PATCH.live} : à réétudier`, 'notebook', true],
    [long, `${many(long, 'item', 'items')} en vente depuis plus d'une semaine : baisse le prix, ou note la vente`, 'dash', true],
    [worth && now - saved > 14 * DAY ? (saved ? Math.floor((now - saved) / DAY) : '!') : 0, saved ? 'jours depuis ta dernière sauvegarde' : 'Aucune sauvegarde : si tu vides ton navigateur, tu perds tout', 'dash', true],
    [data > 4 ? data : 0, 'jours sans mise à jour automatique des données du jeu : préviens-moi', 'majs', true],
    [old, `prix de ${many(old, 'rune', 'runes')} à mettre à jour`, 'prix'],
    [need, `${many(need, 'item', 'items')} du carnet à relever`, 'notebook'],
    [sell.length - long, `${many(sell.length - long, 'item', 'items')} en vente : ${many(sell.length - long, 'vendu', 'vendus')} ?`, 'dash'],
    [beta, 'items changent dans la bêta', 'majs'],
  ].filter(x => x[0]);
}
const checksHtml = () => checks().map(([k, x, v, imp]) => `<button class="hd ${imp ? 'imp' : ''}" ${v === 'src' ? 'data-src="1"' : `data-tab="${v}"`}><b>${typeof k === 'number' ? fmt(k) : k}</b><span>${esc(x)}</span></button>`).join('') || '<p>Tout est à jour. Bonne forge !</p>';
$('intro').addEventListener('click', e => { if (!e.target.closest('[data-src]')) return; view('idees'); $('sdue').scrollIntoView({ block: 'center' }); });
$('export').addEventListener('click', () => save('sauve', Date.now()));
// Saisies à la main : une faute de frappe (un zéro de trop) se voit tout de suite.
let before = 0;
document.addEventListener('focusin', e => { if (e.target.dataset?.p) before = prices[e.target.dataset.p] || 0; });
document.addEventListener('change', e => {
  const n = e.target.dataset?.p, v = +e.target.value; if (n && v > 0 && before > 0 && (v > before * 5 || v < before / 5)) say(`Attention, ${n} passe de ${fmt(before)} à ${fmt(v)} : vérifie qu'il n'y a pas un chiffre en trop ou en moins.`);
  const h = e.target.id === 'bsold' ? last : e.target.dataset?.hf === 'sold' ? hist[e.target.dataset.h] : null; if (h?.est > 0 && v > 0 && (v > h.est * 5 || v < h.est / 5)) say(`Attention, ${fmt(v)} est très loin du prix conseillé (${fmt(h.est)}) : vérifie le nombre de chiffres.`);
});
