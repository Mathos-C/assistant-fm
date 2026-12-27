// ---------- Statuts : est-ce que ça se vend, est-ce que ça rapporte, est-ce que c'est faisable ? ----------
const STATUTS = {
  rentable: ['Rentable', 'st-ren', 'Marge confirmée par les offres relevées, difficulté facile ou moyenne.'],
  risque: ['Rentable mais risqué', 'st-ris', 'Marge confirmée, mais FM difficile ou budget runes serré.'],
  over: ['Over ou exo', 'st-ove', 'Jet presque fixe, ou un beau jet ne rapporte rien : seul un over ou un exo a du sens.'],
  etude: ['À étudier', 'st-etu', 'Cité par une source ou vu dans des stuffs, mais ses offres ne sont pas encore relevées.'],
  eviter: ['À éviter', 'st-evi', 'Se vend trop peu, ou marge négative.'],
};
const ST_ORDER = Object.keys(STATUTS);
function statut(name) {
  const x = byName[name]; if (!x) return null; const c = carnet[name], out = (k, why) => ({ k, t: STATUTS[k][0], cl: STATUTS[k][1], why });
  const seen1 = c?.t > 0 && c.level, old = seen1 && Date.now() - c.t > RES_OLD ? ` Prix relevés ${ago(c.t)}, à refaire.` : '';
  if (seen1 && c.level !== 'wait') {
    const slow = c.perDay != null && c.perDay < regles.ventes, just = !slow && c.perDay != null && c.perDay < regles.ventes * 2 ? ` Ventes justes : ${Math.round(c.perDay)} par jour.` : '';
    if (slow) return out('eviter', `Environ ${c.perDay < 1 ? 'moins d\'une' : Math.round(c.perDay)} vente${c.perDay >= 2 ? 's' : ''} par jour, il en faut ${regles.ventes}.${old}`);
    if (c.strat || /^Vise/.test(c.title || '')) return out('over', `${c.strat ? `Vise « ${c.strat} »` : 'Un over ou un exo'}, affiché dès ${fmt(c.target)}.${just}${old}`);
    if (c.level === 'yes') return out('rentable', `${c.margin ? `Marge estimée : ${Math.round(c.margin * 100)} %.` : 'Marge confirmée.'}${just}${old}`);
    if (c.level === 'maybe') return out('risque', `${c.margin != null ? `Marge estimée : ${Math.round(c.margin * 100)} %. ` : ''}${/risqué/i.test(c.title || '') ? c.margin != null && c.margin * 100 >= regles.marge ? 'L\'item est difficile à FM.' : `C'est sous les ${regles.marge} % visés.` : (c.title || '') + '.'}${just}${old}`);
    return out('eviter', `${c.title || 'Marge négative'}.${old}`);
  }
  if (popular(name) || seenIn(name).length) { const from = popular(name) ? citedMap[name] ? 'Cité par tes sources' : 'Cité par Guidactik' : 'Vu dans des stuffs en ligne'; return potential(name).kind === 'exo' ? out('over', `${from}, mais son jet est presque fixe. Prix à relever.`) : out('etude', seen1 ? 'Étude commencée : il manque des offres ou le cours du marché.' : `${from} : relève ses offres dans l'HDV.`); }
  return seen1 ? out('etude', 'Étude commencée : il manque des offres ou le cours du marché.') : null;
}
const stPill = s => s ? `<span class="pill ${s.cl}">${s.t}</span>` : '<span class="mut">—</span>';

for (const [id, k] of [['rvent', 'ventes'], ['rmarge', 'marge']]) { $(id).value = regles[k]; $(id).onchange = e => { regles[k] = Math.max(k === 'ventes' ? 1 : 0, num(e.target.value)); save('regles', regles); say('Réglage enregistré.'); }; }
$('stleg').innerHTML = ST_ORDER.map(k => `<li><span class="pill ${STATUTS[k][1]}">${STATUTS[k][0]}</span> <span class="mut">${STATUTS[k][2]}</span></li>`).join('');
