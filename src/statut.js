// ---------- Statuts : est-ce que ça se vend, est-ce que ça rapporte, est-ce que c'est faisable ? ----------
let brise = load('brise', {}); // items validés « à briser » par le joueur, sur ce serveur
const STATUTS = {
  rentable: ['Rentable', 'st-ren', 'Marge confirmée par les offres relevées, difficulté facile ou moyenne.'],
  risque: ['Rentable mais risqué', 'st-ris', 'Marge confirmée, mais FM difficile ou budget runes serré.'],
  over: ['Over ou exo', 'st-ove', 'Jet presque fixe, ou un beau jet ne rapporte rien : seul un over ou un exo a du sens.'],
  etude: ['À étudier', 'st-etu', 'Cité par une source ou vu dans des stuffs, mais ses offres ne sont pas encore relevées.'],
  pot: ['Potentiellement brisable', 'st-pot', 'Cité nulle part, avec des runes chères (hors PA et PM). À vérifier en jeu avec le coefficient.'],
  brise: ['À briser', 'st-bri', 'Validé par toi après avoir vu son coefficient.'],
  eviter: ['À éviter', 'st-evi', 'Se vend trop peu, ou marge négative.'],
};
const ST_ORDER = Object.keys(STATUTS);
// Stats dont les runes valent cher à poids égal : c'est le poids qui décide du nombre de runes au brisage.
const COSTLY0 = ['% Critique', 'Dommages Critiques', 'Dommages Neutre', 'Dommages Terre', 'Dommages Feu', 'Dommages Eau', 'Dommages Air'];
let costlySet = null, costlyKey = '';
function costly() {
  const key = server + JSON.stringify(prices).length + Object.values(prices).reduce((a, b) => a + b, 0); if (key === costlyKey) return costlySet; costlyKey = key;
  const v = statKeys.filter(k => !['PA', 'PM'].includes(k) && !STATS[k].unique).map(k => [k, runeValue(k) / Engine.runesOf(k)[0].w]).filter(x => x[1] > 0).sort((a, b) => a[1] - b[1]);
  return costlySet = new Set(v.length < 15 ? COSTLY0 : v.filter(x => x[1] >= v[v.length >> 1][1] * 1.5).map(x => x[0]));
}
function breakable(x) {
  if (popular(x.name) || seenIn(x.name).length || !(x.sale || craftable.has(x.name))) return null; const C = costly(), L = prom(x).filter(l => !['PA', 'PM'].includes(l.key)).map(l => [l.key, 3 * l.val * Engine.W(l.key) * x.level / 200 + 1]), all = L.reduce((s, l) => s + l[1], 0), top = L.filter(l => C.has(l[0])), t = top.reduce((s, l) => s + l[1], 0);
  return all >= 60 && t / all >= 0.35 ? top.sort((a, b) => b[1] - a[1]).map(l => l[0]) : null;
}
function statut(name) {
  const x = byName[name]; if (!x) return null; const c = carnet[name], out = (k, why) => ({ k, t: STATUTS[k][0], cl: STATUTS[k][1], why });
  if (brise[name]) return out('brise', `Validé le ${new Date(brise[name]).toLocaleDateString('fr-FR')}${coefs[name] ? `, coefficient noté ${coefs[name][0]} %` : ''}.`);
  const seen1 = c?.t > 0 && c.level, old = seen1 && Date.now() - c.t > RES_OLD ? ` Prix relevés ${ago(c.t)}, à refaire.` : '', br = breakable(x), pot = () => out('pot', `Cité nulle part, avec des runes chères : ${br.slice(0, 3).join(', ')}.${x.drop ? ' Il s\'obtient en combat, donc son coefficient est peut-être déjà bas.' : ''}`);
  if (seen1 && c.level !== 'wait') {
    const slow = c.perDay != null && c.perDay < regles.ventes, just = !slow && c.perDay != null && c.perDay < regles.ventes * 2 ? ` Ventes justes : ${Math.round(c.perDay)} par jour.` : '';
    if (slow) return br ? pot() : out('eviter', `Environ ${c.perDay < 1 ? 'moins d\'une' : Math.round(c.perDay)} vente${c.perDay >= 2 ? 's' : ''} par jour, il en faut ${regles.ventes}.${old}`);
    if (c.strat || /^Vise/.test(c.title || '')) return out('over', `${c.strat ? `Vise « ${c.strat} »` : 'Un over ou un exo'}, affiché dès ${fmt(c.target)}.${just}${old}`);
    if (c.level === 'yes') return out('rentable', `${c.margin ? `Marge estimée : ${Math.round(c.margin * 100)} %.` : 'Marge confirmée.'}${just}${old}`);
    if (c.level === 'maybe') return out('risque', `${c.margin != null ? `Marge estimée : ${Math.round(c.margin * 100)} %. ` : ''}${/risqué/i.test(c.title || '') ? c.margin != null && c.margin * 100 >= regles.marge ? 'L\'item est difficile à FM.' : `C'est sous les ${regles.marge} % visés.` : (c.title || '') + '.'}${just}${old}`);
    return br ? pot() : out('eviter', `${c.title || 'Marge négative'}.${old}`);
  }
  if (popular(name) || seenIn(name).length) { const from = popular(name) ? citedMap[name] ? 'Cité par tes sources' : 'Cité par Guidactik' : 'Vu dans des stuffs en ligne'; return potential(name).kind === 'exo' ? out('over', `${from}, mais son jet est presque fixe. Prix à relever.`) : out('etude', seen1 ? 'Étude commencée : il manque des offres ou le cours du marché.' : `${from} : relève ses offres dans l'HDV.`); }
  return br ? pot() : seen1 ? out('etude', 'Étude commencée : il manque des offres ou le cours du marché.') : null;
}
const stPill = s => s ? `<span class="pill ${s.cl}">${s.t}</span>` : '<span class="mut">—</span>';
function setBrise(n, on) { if (on) brise[n] = Date.now(); else delete brise[n]; save('brise', brise); }
const briseBtn = n => { const s = statut(n); return brise[n] ? `<button data-nobrise="${esc(n)}">Annuler « à briser »</button>` : s?.k === 'pot' || coefs[n] ? `<button data-brise="${esc(n)}">Valider : à briser</button>` : ''; };
for (const [id, k] of [['rvent', 'ventes'], ['rmarge', 'marge']]) { $(id).value = regles[k]; $(id).onchange = e => { regles[k] = Math.max(k === 'ventes' ? 1 : 0, num(e.target.value)); save('regles', regles); say('Réglage enregistré.'); }; }
$('stleg').innerHTML = ST_ORDER.map(k => `<li><span class="pill ${STATUTS[k][1]}">${STATUTS[k][0]}</span> <span class="mut">${STATUTS[k][2]}</span></li>`).join('');
