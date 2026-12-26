// ---------- Accueil « Atelier » : la forge, tes pistes, ta bourse et ce qu'il reste à faire ----------
const leads = n => ranked().filter(c => ['rentable', 'risque', 'over'].includes(statut(c.name)?.k) && c.budget > 0).slice(0, n);
const room = c => c.gain ?? Math.round(c.target * TAX - (c.buy || c.floor)); // bénéfice estimé, sinon marge avant runes
const wide = t => String(t).replace(/\u202f/g, '\u00a0'); // la police des titres n'a pas d'espace fine
function drawHome() {
  if ($('intro').hidden) return; const on = !!S?.started, r = on && advice?.kind === 'rune' ? advice.rune : null, top = leads(3);
  $('hleft').innerHTML = on ? `<div class="hk">Sur l'enclume</div><h2 class="ht">${esc(S.name || 'Ton item')}</h2>${S.lines.filter(l => l.max > 0 || l.val > 0).slice(0, 6).map(l => `<div class="hs"><span>${esc(l.key)}</span><span class="hb1"><i class="${l.val > l.max ? 'ov' : l.val >= l.target ? 'full' : ''}" style="width:${Math.max(3, Math.min(100, l.val / (Math.max(l.max, l.target) || 1) * 100))}%"></i></span><b>${l.val} / ${l.max || l.target}</b></div>`).join('')}`
    : `<div class="hk">Ton atelier sur ${esc(server)}</div><h2 class="ht">L'enclume est libre</h2><p>Pose un item à forgemager, ou cherche une bonne affaire dans l'hôtel de vente.</p>`;
  $('resume').hidden = !on; $('lead').hidden = on; $('rname').textContent = on ? S.name || 'Item' : '';
  if (on) $('hrune').innerHTML = r ? `<div class="hk">Prochaine rune</div><div class="hbig">${esc(r.name)}</div><p><b>+${r.amt} ${esc(advice.line)}</b>, chance ${esc(advice.odds.txt)}</p>` : `<div class="hk">Ta FM en cours</div><div class="hbig sm">${esc(advice?.title || 'Reprends où tu en étais')}</div>`;
  else { const c = top[0]; $('lead').innerHTML = c ? `<div class="hk">Meilleure piste</div><div class="hbig sm">${esc(c.name)}</div><p>Achat vers <b>${fmt(c.buy || c.floor)}</b>, à revendre dès <b>${fmt(c.target)}</b>. Relevé ${ago(c.t)}.</p><button class="main" data-lead="${esc(c.name)}">Étudier à nouveau</button>` : '<div class="hk">Pour commencer</div><ol><li>Partage l\'écran du jeu.</li><li>Lis les prix des runes dans l\'HDV.</li><li>Étudie un item : l\'appli te dit s\'il vaut le coup.</li></ol>'; }
  $('stone').setAttribute('aria-label', r ? `Rune ${r.name}` : 'Rune sur l\'enclume');
  $('hleads').innerHTML = top.map(c => { const s = statut(c.name); return `<button class="hl" data-lead="${esc(c.name)}"><i class="${s.cl}"></i><span><b>${esc(c.name)}</b>${s.t}${c.perDay ? `, ${fmt(c.perDay)} ventes par jour` : ''}</span><b class="hg">${signed(room(c))}</b></button>`; }).join('') + (top.length ? '<p class="mut">Bénéfice estimé, runes comprises. Pour un over ou un exo : marge avant runes.</p>' : '<p>Relève les offres de quelques items : les plus prometteurs s\'afficheront ici.</p>');
  const now = new Date(), v = hist.filter(h => h.srv === server && sold(h) && new Date(h.soldAt).getMonth() === now.getMonth() && new Date(h.soldAt).getFullYear() === now.getFullYear()).sort((a, b) => a.soldAt - b.soldAt); let t = 0; const ys = [0, ...v.map(h => t += gain(h))];
  const lo = Math.min(...ys), hi = Math.max(...ys), P = ys.map((y, i) => `${4 + i / (ys.length - 1 || 1) * 332},${104 - (y - lo) / (hi - lo || 1) * 92}`);
  $('hpurse').innerHTML = v.length ? `<div class="hsum ${t < 0 ? 'neg' : ''}">${wide(signed(t))}</div><p>kamas ce mois-ci, sur ${v.length} vente${v.length > 1 ? 's' : ''}</p>${v.length > 1 ? `<svg viewBox="0 0 340 110" role="img" aria-label="Gains cumulés du mois : ${signed(t)} kamas"><path d="M${P.join('L')}" fill="none" stroke="#ffc94a" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/></svg>` : ''}` : '<div class="hsum">0</div><p>vente notée ce mois-ci. Pense à noter tes prix de vente, même les pertes.</p>';
  const old = ALL.filter(r => !fresh(r.name)).length, need = toSurvey().length, sell = hist.filter(h => h.srv === server && h.status === 'vente').length, beta = PATCH.live !== PATCH.beta ? PATCH.items.length : 0;
  const T = [[old, `prix de rune${old > 1 ? 's' : ''} à mettre à jour`, 'prix'], [need, `item${need > 1 ? 's' : ''} du carnet à relever`, 'notebook'], [sell, `item${sell > 1 ? 's' : ''} en vente : vendu${sell > 1 ? 's' : ''} ?`, 'dash'], [beta, `items changent dans la bêta`, 'majs']].filter(x => x[0]);
  $('htodo').innerHTML = T.map(([k, x, v]) => `<button class="hd" data-tab="${v}"><b>${fmt(k)}</b><span>${x}</span></button>`).join('') || '<p>Tout est à jour. Bonne forge !</p>';
}
$('intro').addEventListener('click', e => { const n = e.target.closest('[data-lead]')?.dataset.lead; if (n) openNb(n); });
// Animations : visibles par défaut, à couper d'un clic.
function setAnim(on) { document.body.classList.toggle('calm', !on); if (pip) pip.document.body.classList.toggle('calm', !on); $('anim').textContent = on ? 'Couper les animations' : 'Activer les animations'; $('anim').setAttribute('aria-pressed', on); }
$('anim').onclick = () => { const on = document.body.classList.contains('calm'); save('anim', on); setAnim(on); };
setAnim(load('anim', true));
{ // Reprend la FM interrompue par un rechargement ou une fermeture.
  const f = load('encours'); if (f?.S?.started && Array.isArray(f.S.lines) && f.S.lines.length && f.S.lines.every(l => STATS[l.key]) && SERVERS.includes(f.server)) {
    if (f.server !== server) setServer(f.server); S = { ...f.S, journal: f.S.journal || [], count: f.S.count || {} }; path = f.path === 'marche' ? 'marche' : 'fm'; flowView = 'live'; for (const v of ['scanv', 'setup', 'live']) reached.add(v);
    pause = 'Partage l\'écran du jeu pour reprendre le suivi.'; refresh(); say(`FM de « ${S.name || 'ton item'} » retrouvée : partage l'écran, puis clique sur « Reprendre la FM ».`);
  }
}
view('intro');
