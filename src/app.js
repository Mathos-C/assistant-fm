const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
// Moteur OCR et dictionnaire collés devant le worker : rien à télécharger, et ça marche en file://
const ocrOptions = () => ({
  lang: 'fra', langPath: 'http://inclus', corePath: 'inclus.js', workerBlobURL: false, cacheMethod: 'none',
  workerPath: URL.createObjectURL(new Blob([bytes(OCR_FILES.core), `\n;self.TesseractCore=TesseractCore;const FRA="${OCR_FILES.fra}";self.fetch=async()=>new Response(Uint8Array.from(atob(FRA),c=>c.charCodeAt(0)));\n`, bytes(OCR_FILES.worker)], { type: 'text/javascript' })),
});
const TAX = Engine.TAX;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const fmt = n => Math.round(n || 0).toLocaleString('fr-FR');
// Prix des runes et carnet : un jeu de données par serveur. Le reste est commun.
const SERVERS = ['Dakal', 'Draconiros', 'Brial', 'Hell Mina', 'Imagiro', 'Kourial', 'Mikhal', 'Ombre', 'Orukam', 'Rafal', 'Salar', 'Tal Kasha', 'Tylezia'], SCOPED = ['prices', 'pdates', 'psrc', 'carnet', 'res', 'marche'];
let server = 'Dakal';
const skey = (k, srv = server) => 'fm.' + (SCOPED.includes(k) ? srv + '.' : '') + k;
const load = (k, d, srv) => { try { return JSON.parse(localStorage.getItem(skey(k, srv))) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(skey(k), JSON.stringify(v)); } catch { say('Impossible d\'enregistrer dans ce navigateur.'); } };
const GOALS = { revente: ['Revente', 'Un bon jet, à moindre coût. S\'arrête tôt.'], beau: ['Beau jet', 'Viser le maximum sur les stats à garder.'], over: ['Over', 'Dépasser le max d\'une stat, en sacrifiant les autres.'], exo: ['Exo', 'Ajouter une stat absente (PA, PM, PO…). On monte le reste juste sous 80 % : au-delà, ça coûte bien plus.'], mixte: ['Over + exo', 'Cumuler plusieurs overs et exos sur le même item.'] };
{ // Avant la version 1.11, tout était mélangé : ces données viennent de Dakal.
  const s = load('server'); if (SERVERS.includes(s)) server = s;
  else try { for (const k of SCOPED) { const v = localStorage.getItem('fm.' + k); if (v && !localStorage.getItem(skey(k, 'Dakal'))) localStorage.setItem(skey(k, 'Dakal'), v); } localStorage.setItem('fm.server', '"Dakal"'); } catch { /* stockage indisponible */ }
}
const regles = { ventes: 10, marge: 20, ...load('regles', {}) };
let S = null, prices = load('prices', {}), pdates = load('pdates', {}), hist = load('hist', []), stats = load('stats', {}), tries = load('tries', []);
// Les essais d'avant cette date étaient des FM de test, d'après le joueur : gardés, mais pas comptés. Réversible dans « Mes comptes ».
const dropTests = () => { for (const t of tries) if ((t.d || 0) < 1798390087071) t.off = true; };
if (!load('testsOff', false)) { dropTests(); save('tries', tries); save('testsOff', true); }
Engine.use(Plan.arbiter(tries).by);
let pricing = false, studying = false, study = null, studies = {}, plan = null;
let nbOn = false, nbTarget = ''; // relevé en cours dans le carnet, et item à chercher
let video = null, anchor = null, live = false, pip = null, advice = null, lastPrint = '', cand = null, busy = false, missing = 0;
const say = t => { $('status').textContent = t; };

// Horloge dans un « worker » : quand l'onglet est caché, Chrome ralentit les minuteries normales, pas celles-ci.
const beats = []; function beat(fn, ms) { beats.push({ fn, ms, t: 0 }); }
const pulse = () => { const n = Date.now(); for (const b of beats) if (n - b.t >= b.ms) { b.t = n; b.fn(); } };
// Le battement suivant n'est demandé qu'une fois le précédent traité : la page garde le temps d'afficher et de réagir.
try { const w = new Worker(URL.createObjectURL(new Blob(['onmessage = () => setTimeout(() => postMessage(0), 50); postMessage(0)']))); w.onmessage = () => { try { pulse(); } finally { w.postMessage(0); } }; } catch { setInterval(pulse, 50); }

// ---------- Capture ----------
$('cap').onclick = async () => {
  try {
    const st = await navigator.mediaDevices.getDisplayMedia({ video: { displaySurface: 'monitor', frameRate: 12 }, audio: false });
    video?.srcObject?.getTracks().forEach(t => t.stop());
    video = document.createElement('video'); video.muted = true; video.srcObject = st; await video.play();
    anchor = null; $('scan').disabled = true; say('Écran partagé. Chargement de la lecture…');
    st.getVideoTracks()[0].onended = () => { video = null; if (S?.started) setPause('Le partage d\'écran est arrêté.', true); $('scan').disabled = true; say('Partage arrêté : clique sur « Partager l\'écran du jeu » pour reprendre.'); };
    await Reader.init(ocrOptions()); $('scan').disabled = false; setPause(''); say('Écran partagé, lecture prête.');
  } catch (e) { say(e.name === 'NotAllowedError' ? 'Partage refusé ou annulé.' : 'Partage impossible : ' + e.message); }
};
function frame() {
  if (!video || !video.videoWidth) return null;
  const c = document.createElement('canvas'); c.width = video.videoWidth; c.height = video.videoHeight; c.getContext('2d').drawImage(video, 0, 0); return c;
}
async function look() {
  const f = frame(); if (!f) return { ok: false, reason: 'écran non partagé' };
  if (!anchor || anchor.W !== f.width || anchor.H !== f.height) anchor = await Reader.locate(f, f.width, f.height);
  if (!anchor) return { ok: false, reason: 'fenêtre Forgemager introuvable' };
  const r = await Reader.read(f, anchor); if (!r.ok) anchor = null; return r;
}
$('scan').onclick = async () => {
  if (S?.started) { if (!confirm(`La FM de « ${S.name || 'Item'} » est en cours. L'enregistrer et passer au nouvel item ?`)) return; record(); }
  live = false; say('Lecture de l\'item…'); for (let i = 0; busy && i < 100; i++) await new Promise(r => setTimeout(r, 100));
  busy = true;
  try {
    const r = await look();
    if (!r.ok) return say(`Lecture impossible (${r.reason}). Vérifie que la fenêtre est visible en entier et que rien ne la recouvre.`);
    const raw = r.lines.map(l => ({ ...l, min: l.min ?? 0, max: l.max ?? 0 })), known = Engine.identify(raw, r.name);
    // Le prix et l'objectif notés pendant l'étude ne valent que pour l'item étudié.
    let other = ''; if (plan?.name) { const T = tplOf(plan.name), full = T.length && T.every(t => raw.some(l => l.key === t.key && l.max === t.max)); if (!full && canon(r.name || known?.name || '') !== plan.name) { other = plan.name; plan = null; } if (plan) delete plan.name; }
    S = { name: r.name || known?.name || '', level: known?.level || 0, goal: 'revente', reliquat: r.reliquat ?? 0, lines: Engine.defaults(raw, plan?.goal || 'revente', known?.level).map((l, i, a) => plan && !plan.goal && l.max > l.min ? { ...l, target: Math.max(l.val, Engine.aim(a, plan.part || 0.85)[l.key] ?? l.target) } : l), spent: 0, journal: [], count: {}, style: 'auto', resale: lastSale(r.name || known?.name), ...(plan || {}) }; plan = null;
    S.notes = [...(other ? [`Ce n'est pas « ${other} » : je n'ai pas repris le prix et l'objectif notés pour lui.`] : []), ...(r.reliquat == null ? ['Reliquat non lu : saisis-le.'] : []), ...r.lines.filter(l => l.max == null).map(l => `${l.key} : max non lu. Laisse 0 si c'est un exo, sinon corrige.`), ...r.unknown.map(u => `Ligne non reconnue : « ${u} »`), ...(known && tplOf(known.name).length && Market.quality(raw.filter(l => l.val), tplOf(known.name)).kinds.some(k => k.t === 'draco') ? ['Cet item semble draconisé (son élément a été changé) : il ne peut plus être forgemagé.'] : [])];
    for (const k of ['gate', 'live', 'bilan']) reached.delete(k);
    showSetup(); say('Vérifie les valeurs lues avant de commencer.');
  } finally { busy = false; }
};

// ---------- Réglages ----------
function showSetup() {
  view('setup');
  $('name').value = S.name || ''; $('rel').value = S.reliquat; $('lvl').value = S.level || ''; for (const k of ['cost', 'budget', 'resale']) $(k).value = S[k] || '';
  $('serr').textContent = (S.notes || []).join(' '); drawSetup(); makePlans();
}
function runeList() {
  const keys = [...S.lines.filter(l => l.role === 'garder').map(l => l.key), ...Engine.specsOf(S).map(x => x.key)];
  return [...new Set(keys)].flatMap(k => Engine.runesOf(k));
}
// Stats possibles pour un over (dépassables) ou un exo (absentes de l'item).
const specKeys = t => t === 'over' ? S.lines.filter(l => l.max > 0 && Engine.cap(l) > l.max).map(l => l.key) : Object.keys(STATS).filter(k => !S.lines.some(l => l.key === k && l.max > 0));
const typeOf = k => S.lines.some(l => l.key === k && l.max > 0) ? 'over' : 'exo';
function newSpec(t) {
  const used = S.specs.map(x => x.key), c = specKeys(t).filter(k => !used.includes(k)); if (!c.length) return null;
  if (t === 'over') { const l = S.lines.find(l => l.key === c[0]); return { key: c[0], target: overGoal(l) }; }
  return { key: (S.goal === 'exo' && !used.length ? ['PA', 'PM', 'Portée'] : ['% Résistance Feu', '% Résistance Eau', '% Résistance Terre', '% Résistance Air', '% Résistance Neutre']).find(k => c.includes(k)) || c[0], target: 1 };
}
const overGoal = l => Math.min(Engine.cap(l), Math.ceil(l.max * 1.5));
// Les lignes d'overs et d'exos suivent l'objectif : overs seuls, exos seuls, ou les deux.
function syncSpecs() {
  const kinds = { over: ['over'], exo: ['exo'], mixte: ['over', 'exo'] }[S.goal]; if (!kinds) return '';
  S.specs = (S.specs || [S.over, S.exo]).filter((x, i, a) => x && kinds.includes(typeOf(x.key)) && specKeys(typeOf(x.key)).includes(x.key) && a.findIndex(y => y?.key === x.key) === i);
  for (const t of kinds) if (!S.specs.some(x => typeOf(x.key) === t)) { const n = newSpec(t); if (n) S.specs.push(n); }
  const T = Engine.specsOf(S), used = S.specs.map(x => x.key), row = (x, i) => { const t = typeOf(x.key), keys = specKeys(t).filter(k => k === x.key || !used.includes(k)); return `<div class="specl"><span class="pill spec">${t === 'over' ? 'Over' : 'Exo'}</span><label class="f">${t === 'over' ? 'Stat à dépasser' : 'Stat à ajouter'}<select data-sk="${i}">${keys.map(k => `<option ${k === x.key ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select></label><label class="f">Valeur visée<input data-st="${i}" type="number" min="1" value="${x.target}"></label><span class="mut">${t === 'over' ? `max naturel ${S.lines.find(l => l.key === x.key).max}, ` : ''}plafond ${T[i].top}</span>${S.specs.length > kinds.length ? `<button class="link" data-sx="${i}" aria-label="Retirer ${esc(x.key)}">Retirer</button>` : ''}</div>`; };
  const heavy = T.filter(x => x.heavy), sum = Math.round(T.reduce((n, x) => n + x.w, 0) * 10) / 10;
  return `<div class="specs">${S.specs.map(row).join('') || '<p class="warn">Aucune stat de cet item ne peut être dépassée.</p>'}<div class="row">${kinds.filter(t => newSpec(t)).map(t => `<button data-sa="${t}">+ Ajouter un ${t}</button>`).join('')}</div>
  ${sum > 101 ? `<p class="warn">Impossible ensemble : ${String(sum).replace('.', ',')} de poids en overs et exos, le maximum est 101 par item. ${heavy.length > 1 ? 'Garde un seul gros exo.' : heavy.length ? `Avec ${heavy[0].key}, il reste ${String(Math.round((101 - heavy[0].w) * 10) / 10).replace('.', ',')} de poids pour le reste.` : 'Baisse une valeur.'}</p>` : ''}${T.length > 1 ? `<p class="mut">Un échec casse d'abord les overs et les exos déjà posés. Ordre conseillé : ${heavy.length ? 'le gros exo, ' : ''}${T.some(x => x.t === 'over') ? 'les overs' : ''}${T.some(x => x.t === 'exo' && !x.heavy) ? `${T.some(x => x.t === 'over') ? ', puis ' : ''}les petits exos` : ''}.</p>` : ''}</div>`;
}
function drawSetup() {
  $('goals').innerHTML = Object.entries(GOALS).map(([k, [t, d]]) => `<button class="goal" data-goal="${k}" aria-pressed="${S.goal === k}"><b>${t}</b><span class="mut">${d}</span></button>`).join('');
  const heavy = S.lines.some(l => Engine.W(l.key) >= 30 && l.max > 0);
  let o = syncSpecs();
  if (heavy && !['over', 'mixte'].includes(S.goal)) o += `<label class="f">Si une grosse rune tombe<select id="sty"><option value="auto">Me demander à chaque fois (conseillé)</option><option value="prudent" ${S.style === 'prudent' ? 'selected' : ''}>La reposer tout de suite</option><option value="risque" ${S.style === 'risque' ? 'selected' : ''}>Vider le reliquat d'abord</option></select></label>`;
  $('opts').innerHTML = o; drawDiff(); keepFm();
  $('lines').innerHTML = S.lines.map((l, i) => `<tr><td>${esc(l.key)}</td>${['val', 'min', 'max', 'target'].map(f => `<td><input type="number" aria-label="${esc(l.key)} ${f}" data-i="${i}" data-f="${f}" value="${l[f]}"></td>`).join('')}<td><select aria-label="${esc(l.key)} rôle" data-i="${i}" data-f="role">${[['garder', 'À garder'], ['sacrifier', 'À sacrifier'], ['ignore', 'Ignorer']].map(([v, t]) => `<option value="${v}" ${l.role === v ? 'selected' : ''}>${t}</option>`).join('')}</select></td></tr>`).join('');
}
function drawDiff() { const d = Engine.goalDifficulty(S); $('diff').innerHTML = `<span class="pill ${{ Facile: 'bonne', Moyenne: 'moyenne', Difficile: 'faible', Loterie: 'loterie' }[d.label]}">${d.label === 'Loterie' ? 'Loterie' : `Difficulté ${d.label.toLowerCase()}`}</span> <span class="mut">${esc(d.why.join(', '))}.</span>`; }
$('setup').addEventListener('click', e => {
  const d = e.target.dataset; if (d.sa) { S.specs.push(newSpec(d.sa)); return drawSetup(); } if (d.sx) { S.specs.splice(+d.sx, 1); return drawSetup(); }
  const g = e.target.closest('[data-goal]'); if (!g) return;
  const roles = Object.fromEntries(S.lines.map(l => [l.key, l.role]));
  delete S.plan; delete S.hold; delete S.asked; S.goal = g.dataset.goal; S.lines = Engine.defaults(S.lines, S.goal, S.level).map(l => ({ ...l, role: roles[l.key] })); drawSetup();
});
$('setup').addEventListener('change', e => {
  const t = e.target, d = t.dataset;
  if (d.f) { const l = S.lines[d.i]; if (d.f === 'role') { l.role = t.value; drawSetup(); } else { l[d.f] = +t.value || 0; drawDiff(); } }
  else if (d.sk) { const l = S.lines.find(l => l.key === t.value && l.max > 0); S.specs[d.sk] = { key: t.value, target: l ? overGoal(l) : 1 }; drawSetup(); } else if (d.st) { S.specs[d.st].target = Math.max(1, Math.round(+t.value) || 1); drawSetup(); }
  else if (t.id === 'sty') S.style = t.value; else if (t.id === 'rel') S.reliquat = +t.value || 0; else if (t.id === 'name') S.name = t.value; else if (t.id === 'lvl') { S.level = +t.value || 0; drawDiff(); }
  else if (['cost', 'budget', 'resale'].includes(t.id)) S[t.id] = +t.value || 0;
  if (S.plan && (d.f === 'role' || d.f === 'target' || d.sk || d.st)) delete S.plan; if (['cost', 'rel', 'name', 'lvl'].includes(t.id) || ['val', 'min', 'max'].includes(d.f)) makePlans(); else if (plans.length) drawPlans();
  keepFm();
});
$('start').onclick = () => { S.notes = []; $('serr').textContent = ''; if (toUpdate().length) openGate(); else { startFm(); say('Prix des runes à jour. Pose la rune conseillée, l\'appli lit le résultat.'); } };
function startFm() {
  view('live'); live = S.started = true; foresee(); lastPrint = ''; cand = null;
  refresh(); say('Suivi en cours : pose la rune conseillée, l\'appli lit le résultat.');
}
$('edit').onclick = () => { live = false; showSetup(); };

// ---------- Suivi ----------
// La FM en cours est gardée à chaque changement : un rechargement ne perd plus rien.
function keepFm() { if (S?.started) save('encours', { server, path, S }); }
function refresh() {
  fallCheck(); advice = Engine.next({ ...S, prices, style: fallStyle() }); S.other = '';
  $('other').innerHTML = '<option value="">Je suis le conseil</option>' + S.lines.map(l => l.key).concat(Engine.specsOf(S).map(x => x.key)).filter((k, i, a) => a.indexOf(k) === i).map(k => `<optgroup label="${esc(k)}">${Engine.runesOf(k).map(r => `<option value="${esc(r.name)}">${esc(r.name)} (+${r.amt})</option>`).join('')}</optgroup>`).join('');
  advise(); draw(); keepFm();
}
// La rune que le joueur pose vraiment : le conseil, ou son propre choix.
function played() {
  if (S.other) for (const k of Object.keys(STATS)) { const r = Engine.runesOf(k).find(r => r.name === S.other); if (r) return r; }
  return advice?.kind === 'rune' ? advice.rune : null;
}
const invested = () => (S.cost || 0) + S.spent, breakEven = () => Math.ceil(invested() / TAX);
function lastSale(name) { return name ? hist.find(h => h.sold && h.name === name && h.srv === server)?.sold || 0 : 0; }
const FLOW = ['intro', 'scanv', 'setup', 'gate', 'live', 'bilan', 'etude'], VIEWS = [...FLOW, 'prix', 'dash', 'idees', 'notebook', 'majs', 'banque', 'suivi'];
const STEPS = [['etude', 'Marché'], ['scanv', 'Item'], ['setup', 'Objectif'], ['gate', 'Prix'], ['live', 'FM'], ['bilan', 'Bilan']];
// Réaction de la rune et du verdict : jouée une seule fois, juste après l'événement.
let fx = '', fxAt = 0, vtitle = '', vAt = 0; const lastW = {};
const STONE = '<svg viewBox="0 0 128 140" aria-hidden="true"><path class="s1" d="M36 8L92 4L122 52L104 124L44 136L6 78Z"/><path d="M36 8L92 4L78 50L30 58Z" fill="#fff" opacity=".35"/><path d="M78 50L122 52L104 124Z" opacity=".16"/><path d="M72 34L48 76H66L56 108L88 62H69Z" fill="#3a1c0c"/></svg>';
const stone = () => { const f = Date.now() - fxAt < 900 ? fx : ''; return `<div class="stone ${f === 'EC' ? 'ko' : f ? 'okk' : ''}">${STONE}${f && f !== 'EC' ? '<i></i><i></i><i></i><i></i><i></i><i></i>' : ''}</div>`; };
let flowView = 'intro', path = 'fm', popping = false;
// Étapes déjà vues : on peut y revenir, en arrière comme en avant, si leurs données existent encore.
const reached = new Set(), canGo = v => reached.has(v) && (v === 'bilan' ? !!last && !S : v === 'live' ? !!S?.started : ['setup', 'gate'].includes(v) ? !!S : true);
// Revenir à une étape sans rien perdre : bouton Retour, étapes cliquables et bouton Précédent du navigateur.
function goTo(v) {
  if (['setup', 'gate', 'live'].includes(v) && !S || v === 'live' && !S?.started || v === 'bilan' && !last) v = 'intro';
  if (v === 'etude') { path = 'marche'; view('etude'); drawStudy(); say('Étude reprise.'); }
  else if (v === 'setup') { live = false; showSetup(); } else if (v === 'gate') openGate(); else if (v === 'live') $('back').click(); else if (v === 'bilan') { view('bilan'); drawBilan(); } else view(v);
}
window.addEventListener('popstate', e => { popping = true; try { goTo(e.state?.v || 'intro'); } finally { popping = false; } });
document.addEventListener('click', e => { const g = e.target.closest?.('[data-go]')?.dataset.go; if (g) goTo(g); });
function view(v) {
  const flow = FLOW.includes(v); if (flow && v !== 'intro') flowView = v;
  studying = v === 'etude' || v === 'notebook' && nbOn; if (v === 'etude') $('etude').append($('epanel')); if (v !== 'gate') pricing = false;
  for (const k of VIEWS) $(k).hidden = k !== v; document.body.dataset.view = v;
  const tab = v === 'intro' ? 'intro' : flow ? 'flow' : v, grp = document.querySelector(`nav .sub [data-tab="${tab}"]`)?.parentElement;
  document.querySelectorAll('nav [data-tab], nav [data-top]').forEach(b => { if (b.dataset.tab === tab || grp && b.dataset.top === grp.id) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  document.querySelectorAll('nav .sub').forEach(d => { d.hidden = d !== grp; if (d === grp) d.dataset.last = tab; });
  const st = STEPS.slice(path === 'marche' ? 0 : 1), at = st.findIndex(s => s[0] === v);
  reached.add(v); const prev = st.slice(0, Math.max(0, at)).reverse().find(x => canGo(x[0])), next = st.slice(at + 1).find(x => canGo(x[0]));
  $('steps').hidden = !flow || v === 'intro'; $('steps').innerHTML = `<li class="prev"><button data-go="${prev ? prev[0] : 'intro'}">← ${prev ? 'Retour' : 'Accueil'}</button></li>` + st.map(([k, t], i) => `<li ${i === at ? 'aria-current="step"' : i < at ? 'class="ok"' : ''}>${i !== at && canGo(k) ? `<button class="link" data-go="${k}">${t}</button>` : t}</li>`).join('') + (next ? `<li class="next"><button data-go="${next[0]}">Suivant : ${next[1]} →</button></li>` : '');
  if (!popping && history.state?.v !== v) try { history[history.state ? 'pushState' : 'replaceState']({ v }, ''); } catch { /* sans historique */ }
  if (v === 'intro') drawHome();
  $('pip').hidden = !['live', 'etude', 'gate', 'prix', 'banque', 'notebook'].includes(v) || !('documentPictureInPicture' in window);
  if (v === 'prix') drawBank(); if (v === 'dash') drawDash(); if (v === 'idees') drawIdeas(); if (v === 'notebook') nbOn ? drawStudy() : drawCarnet(); if (v === 'majs') drawMaj(); if (v === 'banque') drawBanque(); if (v === 'suivi') drawSuivi(); if (v === 'scanv') $('planned').textContent = plan ? `Achat noté : ${fmt(plan.cost)} kamas. Prix visé : ${fmt(plan.resale)}.` : '';
  badge(); pipDraw();
}
document.addEventListener('click', e => { const g = e.target.closest?.('[data-top]')?.dataset.top, t = g ? $(g).dataset.last || $(g).firstElementChild.dataset.tab : e.target.closest?.('[data-tab]')?.dataset.tab; if (t === 'flow' && flowView === 'intro') return $('goFm').click(); if (t) { view(t === 'flow' ? flowView : t); if (t === 'flow' && flowView === 'etude') drawStudy(); if (t === 'flow' && flowView === 'gate') openGate(); } });
$('goFm').onclick = () => { reached.clear(); path = 'fm'; plan = null; view('scanv'); };
$('back').onclick = () => { live = true; lastPrint = ''; setPause(video ? '' : 'Partage l\'écran du jeu pour reprendre le suivi.', true); view('live'); refresh(); };
$('bnew').onclick = () => { flowView = 'intro'; view('intro'); };
// L'overlay montre toujours ce qui se passe : prix, étude ou FM.
function pipDraw() { if (pip) pip.document.body.innerHTML = pricing ? ($('banque').hidden ? priceCard() : bankCard()) : studying ? studyCard() : S && advice ? cardHtml() : '<div class="adv"><p>En attente.</p></div>'; }
// Pause visible partout, overlay compris, dès qu'elle dure (deux lectures de suite).
let pause = '', pauseN = 0;
function setPause(t, now) { pauseN = t ? pauseN + 1 : 0; const p = t && (now || pauseN > 1) ? t : t ? pause : ''; if (p !== pause) { pause = p; if (S && advice) draw(); } }
function cardHtml() {
  const a = advice, lim = S.budget, pct = lim ? Math.min(100, S.spent / lim * 100) : 0;
  const foot = `<div class="foot"><div><span>Dépensé</span><b>${fmt(S.spent)}</b></div><div><span>Limite</span><b>${lim ? fmt(lim) : 'aucune'}</b></div><div><span>Reliquat</span><b>${String(S.reliquat).replace('.', ',')}</b></div></div>${lim ? `<div class="meter"><i style="width:${pct}%"></i></div>` : ''}`;
  const w = (pause ? `<p class="pause"><b>En pause.</b> ${esc(pause)}</p>` : '') + a.warn.map(x => `<p class="warn">⚠ ${esc(x)}</p>`).join('');
  if (a.kind !== 'rune') {
    const btn = a.kind === 'budget' ? `<div class="row"><button data-act="plus">Continuer : +${fmt(a.step)} kamas</button><button data-act="libre">Continuer sans limite</button><button data-act="fin">Terminer l'item</button></div>` : '';
    return `<div class="adv ${a.kind}"><div class="big">${esc(a.title)}</div>${moneyHtml()}<p>${esc(a.why)}</p>${btn}${switchHtml()}${w}${foot}</div>`;
  }
  const pc = x => `${Math.round(x * 100)} %`, h = Plan.learn(tries).zones[a.odds.level], perso = h.n >= 20 ? `<span class="mut">Chez toi : ${Math.round(h.ok / h.n * 100)} % passent, sur ${h.n} essais</span>` : '', nums = `<div class="odds" title="Critique : passe sans rien casser. Passe : la rune passe, mais son poids est pris ailleurs."><i style="width:${a.odds.sc * 100}%"></i><i style="width:${a.odds.sn * 100}%"></i></div><p class="mut oddt">Critique <b>${pc(a.odds.sc)}</b> · passe <b>${pc(a.odds.sn)}</b> · échec <b>${pc(Math.max(0, 1 - a.odds.sc - a.odds.sn))}</b></p>`;
  return `<div class="adv rune ${(ask || fall) && !pause ? 'asking' : ''}">${stone()}${askHtml()}<div class="eyebrow">${a.bonus ? 'Bonus facultatif' : 'Prochaine rune'}</div><div class="big">${esc(a.rune.name)}</div><div class="gain">+${a.rune.amt} ${esc(a.line)}</div><div class="row tags">${a.safe ? '<span class="pill safe">Sans risque</span>' : ''}<span class="pill ${a.odds.level}">Chance ${esc(a.odds.txt)}</span>${perso}</div>${nums}${moneyHtml()}<p class="why">${esc(a.why)}</p>${ask || fall ? '' : `<p class="mut risk">${esc(a.risk)}</p>`}${switchHtml()}${w}${foot}</div>`;
}
const TYPES = { SC: ['Critique', 'ok'], SN: ['Passée', 'mid'], EC: ['Échec', 'bad'], 'EC?': ['Échec', 'bad'], '?': ['Plusieurs', ''] };
function bar(l) {
  const top = Math.max(l.max, l.val, l.target, 1), p = v => Math.max(0, v) / top * 100, over = l.val > l.max;
  const tag = !l.max ? 'exo' : over ? 'over' : l.role === 'sacrifier' ? 'à sacrifier' : '';
  return `<div class="stat ${l.role}"><div class="sl"><b>${esc(l.key)}</b>${tag ? `<em>${tag}</em>` : ''}<span>${l.val}<small> / ${l.max || '—'}</small></span></div><div class="bar"><i class="${over ? 'ov' : l.val >= l.target ? 'full' : ''}" style="--w0:${lastW[l.key] ?? p(l.val)}%;width:${lastW[l.key] = p(l.val)}%"></i>${l.role === 'garder' ? `<u style="left:${p(l.target)}%" title="Visé : ${l.target}"></u>` : ''}</div></div>`;
}
function draw() {
  const h = cardHtml(); $('adv').innerHTML = h; pipDraw();
  $('iname').textContent = S.name || 'Item'; $('state').innerHTML = S.lines.map(bar).join('');
  $('fix').value = S.spent; $('market').value = S.resale || '';
  const m = S.resale ? S.resale * TAX - invested() : null;
  $('profit').innerHTML = `<div><span>Investi</span><b>${fmt(invested())}</b></div><div><span>Vendre au moins</span><b>${fmt(breakEven())}</b></div><div><span>Bénéfice prévu</span><b class="${m == null ? '' : m >= 0 ? 'pos' : 'neg'}">${m == null ? '—' : fmt(m)}</b></div>`;
  const ev = estimate(S.name, S.lines); $('now').innerHTML = ev.quick ? `Valeur estimée maintenant : <b>${fmt(ev.quick)}</b>${ev.slow > ev.quick ? ` à <b>${fmt(ev.slow)}</b>` : ''} <span class="mut">(${esc(ev.group)}, fiabilité ${ev.trust.toLowerCase()})</span>` : '';
  $('journal').innerHTML = S.journal.slice(-60).reverse().map(j => `<div class="jr"><span class="dot ${TYPES[j.type][1]}">${TYPES[j.type][0]}</span><span>${esc(j.txt)}</span></div>`).join('') || '<span class="mut">Les résultats apparaîtront ici.</span>';
}
function apply(r) {
  if (r.name && !S.checked) { S.checked = true; if (!S.name) S.name = r.name; S.level ||= Engine.identify([], r.name)?.level || 0; }
  const seen = Object.fromEntries(r.lines.map(l => [l.key, l]));
  if (r.lines.filter(l => { const o = S.lines.find(x => x.key === l.key); return !o || (l.max != null && o.max !== l.max); }).length >= 2) { live = false; const t = 'Nouvel item détecté : termine l\'item en cours, puis clique sur « Scanner l\'item ».'; say(t); setPause(t, true); return; }
  const after = S.lines.map(l => ({ ...l, val: seen[l.key]?.val ?? 0 }));
  for (const l of r.lines) if (!S.lines.some(x => x.key === l.key)) after.push({ ...l, min: l.min ?? 0, max: l.max ?? 0, target: l.val, role: 'garder' });
  let exp = played(), ev = Engine.explain(S.lines, after, S.reliquat, r.reliquat, exp);
  // Question ouverte (PA, PM… tombé) et pas de réponse : la rune posée dit quel choix a été fait.
  if (ev && fall && !S.other) { const alt = [fall.now, fall.later].map(a => a.rune).find(x => x.name !== exp?.name), e2 = !ev.rune && alt && Engine.explain(S.lines, after, S.reliquat, r.reliquat, alt); if (e2?.rune) ev = e2; if (ev.rune) S.fall = ev.rune.key === fall.key ? 'prudent' : 'risque'; if (ev.rune && ev.rune.name === alt?.name) exp = alt; }
  if (!ev) { missing = 0; return; }
  const lostRows = S.lines.filter(l => l.val !== 0 && !seen[l.key]);
  if (lostRows.length && !Engine.confirmsDrop(ev)) {
    lastPrint = ''; say(`Ligne ${lostRows.map(l => l.key).join(', ')} illisible, j'attends avant de compter. Si elle est vraiment à 0, corrige-la dans « Modifier les réglages ».`); setPause(`Ligne ${lostRows.map(l => l.key).join(', ')} illisible.`); return;
  }
  // Changement inexpliqué : on relit avant d'y croire.
  if (!ev.rune && missing++ < 5) { lastPrint = ''; return; }
  missing = 0;
  let n = 1, cost = ev.rune ? prices[ev.rune.name] || 0 : 0, note = ev.rune ? ev.rune.name : '';
  if (!ev.rune) {
    n = Engine.countRunes(ev, exp);
    if (n >= 1) { cost = n * (prices[exp.name] || 0); note = `≈ ${n} × ${exp.name}`; } else { note = 'rune inconnue, dépense à corriger'; S.off = true; }
  } else if (exp && ev.rune.name !== exp.name) { // il pose autre chose que prévu : ses prochains échecs seraient notés sur la mauvaise rune
    S.off = true; say(`Tu as posé ${ev.rune.name}. Si tu suis ton instinct, choisis ta rune sous le conseil : la dépense restera juste.`);
  } else if (exp && S.off && !S.other) { if (ev.type !== 'EC') S.off = false; // de nouveau sur le conseil : on recommence à apprendre à la rune suivante
  } else if (exp) {
    const l = S.lines.find(l => l.key === exp.key) || { key: exp.key, val: 0, max: 0 }, lvl = Engine.odds(S.lines, l, exp, S.level).level;
    const s = stats[lvl] ||= { ok: 0, n: 0 }; s.n++; if (ev.type !== 'EC') s.ok++; save('stats', stats);
    tries.push({ d: Date.now(), item: S.name, niveau: S.level, lignes: S.lines.filter(x => x.max > 0).length, rune: exp.name, poids: exp.w, val: l.val, min: l.min, max: l.max, poidsItem: Math.round(Engine.weightOf(S.lines) * 10) / 10, poidsMax: Engine.weightOf(S.lines.map(x => ({ ...x, val: x.max }))), reliquat: S.reliquat, res: ev.type, conseil: !S.other });
    if (tries.length > 20000) tries.shift(); save('tries', tries); if (tries.length % 10 === 0) Engine.use(Plan.arbiter(tries).by);
  }
  const ch = [...ev.gains.map(g => `+${g.n} ${g.key}`), ...ev.losses.map(g => `−${g.n} ${g.key}`), ev.dRel ? `reliquat ${ev.dRel > 0 ? '+' : '−'}${Math.abs(ev.dRel)}` : ''].filter(Boolean).join(', ');
  fx = ev.type; fxAt = Date.now(); setTimeout(() => { if (Date.now() - fxAt > 850) pipDraw(); }, 950);
  S.count[ev.type] = (S.count[ev.type] || 0) + (ev.rune ? 1 : Math.max(1, n || 1));
  S.journal.push({ type: ev.type, txt: `${note} : ${ch}` }); S.spent += cost; S.lines = after; S.reliquat = r.reliquat; refresh();
}
async function tick() {
  if (!live || pricing || studying || busy || !video) return; busy = true;
  try {
    const f = frame(); if (!f) return;
    if (anchor) { const p = Reader.print(f, anchor); if (p === lastPrint) return; lastPrint = p; }
    const r = await look(); if (!live) return;
    if (!r.ok) { lastPrint = ''; say(`En pause : ${r.reason}.`); setPause(`${r.reason[0].toUpperCase() + r.reason.slice(1)}. Rends-la visible en entier, sans rien dessus.`); return; }
    if (r.unknown.length || r.reliquat == null) { lastPrint = ''; say('Lecture incertaine, je réessaie…'); setPause('Lecture incertaine : dégage la fenêtre Forgemager.'); return; }
    const sig = JSON.stringify([r.lines, r.reliquat]);
    if (sig !== cand) { cand = sig; lastPrint = ''; return; } // deux lectures identiques exigées
    say('Suivi en cours.'); const n0 = pauseN; apply(r); if (live && pauseN === n0) setPause('');
  } catch (e) { say('Erreur de lecture : ' + e.message); lastPrint = ''; } finally { busy = false; }
}
beat(tick, 200);
function act(e) {
  const a = e.target.closest?.('[data-act]')?.dataset.act; if (!a || !S) return;
  if (a === 'plus') { S.budget += advice.step || 0; refresh(); }
  if (a === 'libre') { S.budget = 0; refresh(); }
  if (a === 'fin') $('end').click();
  if (a === 'poser' || a === 'vider') { S.fall = a === 'poser' ? 'prudent' : 'risque'; refresh(); say(a === 'poser' ? 'On repose la grosse rune tout de suite.' : 'On vide le reliquat d\'abord.'); }
  if (a === 'suite') { S.hold = Plan.holdOf(S); refresh(); say(`On garde les stats du moment et on passe à ${specName()}.`); }
  if (a === 'stats') { delete S.hold; S.asked = true; refresh(); say('On finit d\'abord les stats.'); }
}
document.addEventListener('click', act);
$('other').onchange = e => { S.other = e.target.value; };
$('market').onchange = e => { S.resale = +e.target.value || 0; const o = S.other; refresh(); S.other = $('other').value = o; };
$('fix').onchange = e => { S.spent = +e.target.value || 0; refresh(); };
$('pip').onclick = async () => {
  // Ouvrir l'overlay depuis la base de prix lance aussi la lecture.
  if (!pricing && video) { if (!$('prix').hidden) $('pscan').click(); if (!$('banque').hidden) $('bscanp').click(); }
  if (pip) return pip.focus();
  pip = await documentPictureInPicture.requestWindow({ width: 380, height: 380 });
  pip.document.addEventListener('click', act); pip.document.head.append($('css').cloneNode(true)); pip.document.body.className = 'pip' + (document.body.classList.contains('calm') ? ' calm' : ''); pip.addEventListener('pagehide', () => { pip = null; }); pipDraw();
};

// ---------- Étude de marché ----------
$('hdv').onclick = () => { reached.clear(); path = 'marche'; live = false; view('etude'); say('Étude en cours : navigue normalement dans l\'HDV.'); drawStudy(); };
$('mquit').onclick = () => { if (!$('notebook').hidden) { nbOn = false; study = null; return view('notebook'); } flowView = 'intro'; view('intro'); };
$('mfix').onchange = e => { const it = itemIndex[flatN(e.target.value)]; if (!it) return say('Item introuvable : choisis un nom dans la liste.'); const old = study; study = getStudy(it[0]); study.forced = true; if (old && old !== study && !study.offers.length && !itemIndex[flatN(old.name)]) study.offers = old.offers; e.target.value = ''; drawStudy(); };
$('mreset').onclick = () => { if (study) delete studies[study.id]; study = nbOn && nbTarget ? getStudy(nbTarget) : null; drawStudy(); };
$('muse').onclick = () => {
  const a = assessStudy(), x = a.strat?.kinds, ks = x && [...new Set(x.map(k => k.t))]; plan = { name: canon(study.name), cost: Math.round(a.buy || a.floor || 0), resale: Math.round(a.target || 0), budget: a.budget || 0, part: a.strat ? 0 : a.part || 0, ...(x ? { goal: ks.length > 1 ? 'mixte' : ks[0], specs: x.map(k => ({ key: k.key, target: k.val })) } : {}) };
  path = 'marche'; reached.add('etude'); view('scanv'); say(`Achat, prix visé et limite notés pour « ${study.name} »${a.strat ? `, objectif ${a.strat.name}` : ''}. Pose l'item dans Forgemager, puis clique sur « Scanner l'item ».`);
};
// Un jet est accepté si toutes les stats de l'item sont lues, même quand l'infobulle contient d'autres lignes.
function goodJet(tip, tpl) { return tpl?.length ? tpl.filter(t => tip.stats.some(s => s.key === t.key)).length >= Math.max(1, tpl.length - (tip.bad.length ? 0 : 2)) : !tip.bad.length; }
function getStudy(name) {
  let s = Object.values(studies).find(s => Market.same(s.name, name));
  if (!s) { const it = itemIndex[flatN(name)]; s = { id: name, name, tpl: it ? it[2].map(([k, min, max]) => ({ key: statKeys[k], min, max })) : null, offers: [], sales: null, days: {} }; studies[name] = s; }
  return s;
}
function absorb(r) {
  absorbPrices(r);
  let name = r.name || r.salesName || r.tip?.name;
  if (r.offers?.length && !name) { // titre illisible : on garde l'item choisi à la main, ou celui dont on reconnaît les offres
    if (study && (study.forced || r.offers.some(o => study.offers.some(p => p.price === o.price && p.lot === o.lot)))) name = study.name; else say('Nom de l\'item non reconnu : choisis-le dans « Mauvais item ? ».');
  }
  if (!name || name.length < 3 || /^niv/i.test(name)) return false;
  if (/^rune /i.test(name)) return false;
  if (study && r.offers?.length && !Market.same(study.name, name)) study.away = 3;
  const s = study = getStudy(name);
  if (r.offers?.length) {
    // Une offre compte dès qu'elle est lue deux fois de suite, à deux agrandissements différents : pas de fausse ligne.
    const id = o => o.lot + ':' + o.price, known = new Set([...s.offers.map(id), ...(s.last || [])]), hov = r.offers[r.hover]; s.last = r.offers.map(id);
    const cur = r.offers.filter(o => !s.hide?.[id(o)]).filter(o => known.has(id(o)));
    // Liste rouverte : elle repart du haut. Deux lectures identiques, puis on retire ce qui a été vendu.
    const top = s.away >= 3 ? 2 : s.top || 0, w0 = s.last.join(); if (s.away >= 3 && Date.now() - s.at > 6e5) s.offers = s.offers.filter(o => s.last.includes(id(o))); s.away = 0; s.at = Date.now();
    const m = Market.mergeOffers(s.offers, cur.map(({ lot, price, unit }) => ({ lot, price, unit }))); s.offers = m.list;
    if (w0 === s.win) s.offers = Market.prune(s.offers, r.offers, top > 0); s.top = w0 === s.win ? 0 : top - 1; s.win = w0; const t0 = Date.now(); m.at.forEach(o => o.t = t0);
    // Un jet compte s'il est vu deux fois de suite sur la même ligne. En arrivant sur une ligne,
    // l'infobulle affichée est peut-être encore celle d'avant : elle doit changer, ou rester là un moment.
    const hid = hov ? r.hover + ':' + id(hov) : '', sig = hov && r.tip ? JSON.stringify(r.tip.stats) : '', twice = hid === s.hid && sig === s.hsig;
    if (hid !== s.hid) { s.hid = hid; s.ht = Date.now(); s.old = sig || null; } if (sig !== s.old) s.old = null; s.hsig = sig; let read = null;
    if (hov && r.tip && twice && r.tip.sure !== false && (s.old == null || Date.now() - s.ht > 350) && !r.tip.range && (!r.tip.name || Market.same(r.tip.name, s.name)) && goodJet(r.tip, s.tpl) && cur.includes(hov)) { read = m.at[cur.indexOf(hov)]; read.jet = r.tip.stats.map(({ key, val }) => ({ key, val })); }
    setGlance(!hov ? null : read ? { ok: true, t: `Lu : ${fmt(read.price)}${s.tpl ? `, ${Math.round(Market.quality(read.jet, s.tpl).q * 100)} % du jet` : ''}. Tu peux passer à la suivante.` } : Date.now() - s.ht > 1200 ? { t: 'Pas sûr : reste dessus, et vérifie que rien ne cache l\'infobulle.' } : { wait: true, t: 'Lecture…' });
  }
  if (r.tip?.range && !r.tip.bad.length && Market.same(r.tip.name, s.name) && !itemIndex[flatN(s.name)]) s.tpl = r.tip.stats.map(({ key, min, max }) => ({ key, min, max }));
  if (r.sales && (!r.salesName || Market.same(r.salesName, s.name))) { s.sales = r.sales; if (r.day) s.days[r.day.date] = r.day; }
  return true;
}
// État de la lecture, affiché en direct dans l'overlay.
let glance = null; function setGlance(g) { if (g?.t === glance?.t) return; glance = g; drawStudy(); }
const glanceHtml = () => glance ? `<p class="glance ${glance.ok ? 'ok' : glance.wait ? '' : 'no'}">${glance.ok ? '✓ ' : ''}${esc(glance.t)}</p>` : '';
const assessStudy = () => Market.assess({ ...(study || {}), prices, rules: regles, fix: Plan.learn(tries).fix });
const signedK = n => (n >= 0 ? '+' : '−') + fmt(Math.abs(n));
const bestLine = a => a.rank?.best ? `<p><b>Achète celle à ${fmt(a.rank.best.unit)}</b> (${Math.round(a.rank.best.q * 100)} % du jet parfait) : bénéfice estimé <b>${signedK(a.rank.best.gain)}</b>.</p>` : a.strat ? `<p><b>Pars de celle à ${fmt(a.buy)}</b>.</p>` : '';
// Quel exemplaire acheter : les cinq meilleurs, runes et échecs probables compris.
function drawBest(a) {
  const r = a.rank; $('mbestc').hidden = !r; if (!r) return; const b = r.best, low = r.full.reduce((x, y) => !x || y.unit < x.unit ? y : x, null);
  $('mbest').innerHTML = !b ? `<p>Il manque le prix des runes de : <b>${esc(r.missing.join(', '))}</b>.</p><button data-tab="prix">Mettre à jour les prix</button>`
    : `${b !== low ? `<p>La moins chère comparée (<b>${fmt(low.unit)}</b>) coûterait <b>${fmt(low.spend - b.spend)}</b> de plus en runes. En prenant celle à <b>${fmt(b.unit)}</b>, tu gagnes <b>${fmt(b.gain - low.gain)}</b> de plus.</p>` : '<p>Ici, la moins chère est aussi la plus rentable, runes comprises.</p>'}<div class="scroll"><table><thead><tr><th>Achat</th><th>Jet</th><th>Runes estimées</th><th>Réussite</th><th>Coût total</th><th>Bénéfice estimé</th></tr></thead><tbody>${r.full.slice(0, 5).map(x => `<tr class="${x === b ? 'on' : ''}"><td><b>${fmt(x.unit)}</b>${x === b ? '<br><span class="pill bonne">Meilleur achat</span>' : ''}</td><td>${Math.round(x.q * 100)} %</td><td>${fmt(x.spend)}</td><td>${x.ok == null ? '—' : chance10(x.ok)}</td><td>${fmt(x.total)}</td><td class="${x.gain >= 0 ? 'pos' : 'neg'}"><b>${signedK(x.gain)}</b></td></tr>`).join('')}</tbody></table></div>${r.unread ? `<p class="warn">${r.unread} offre${r.unread > 1 ? 's' : ''} pas encore survolée${r.unread > 1 ? 's' : ''} pourrai${r.unread > 1 ? 'en' : ''}t être encore mieux : survole-${r.unread > 1 ? 'les' : 'la'}.</p>` : ''}${study?.sales?.median && a.target > study.sales.median * 1.5 ? `<p class="warn">Prudence : ${fmt(a.target)} est un prix demandé, ${(a.target / study.sales.median).toFixed(1).replace('.', ',')} fois le prix médian vendu (${fmt(study.sales.median)}). Si le beau jet part moins cher, ton bénéfice baisse d'autant.</p>` : ''}${r.missing.length ? `<p class="warn">Certaines offres ne sont pas comparées : prix de runes manquants pour ${esc(r.missing.join(', '))}.</p>` : ''}<p class="mut">Pour un jet à ${Math.round((a.part || 0.85) * 100)} %, comme l'offre à ${fmt(a.target)} qui sert de prix, taxe comprise. Chaque FM est simulée avec la formule de DoFocus ; un essai raté est revendu au prix des offres de même jet.</p>`;
}
const k0 = n => n == null ? '—' : fmt(n);
function studyCard() {
  const a = assessStudy();
  const n = study ? study.offers.filter(o => o.jet).length : 0;
  if (a.title !== vtitle) { vtitle = a.title; vAt = Date.now(); }
  return `<div class="adv ${a.level} ${Date.now() - vAt < 600 ? 'pop' : ''}"><div class="eyebrow">${esc(study?.name || 'Étude de marché')} · ${esc(server)}</div><div class="big">${esc(a.title)}</div>${glanceHtml()}${a.why ? `<p>${esc(a.why)}</p>` : ''}${a.level === 'wait' && a.todo[0] ? `<p>${esc(a.todo[0])}</p>` : ''}
  <div class="foot"><div><span>Moins cher</span><b>${k0(a.floor)}</b></div><div><span>Médian vendu</span><b>${k0(study?.sales?.median)}</b></div><div><span>Ventes / jour</span><b>${a.perDay == null ? '—' : a.perDay < 10 ? a.perDay.toFixed(1).replace('.', ',') : fmt(a.perDay)}</b></div></div>
  ${a.target ? `<div class="foot"><div><span>${a.strat ? 'Affiché dès' : 'Beau jet dès'}</span><b>${fmt(a.target)}</b></div><div><span>Budget runes conseillé</span><b>${a.budget ? fmt(a.budget) : '—'}</b></div><div><span>Coût si tout passe</span><b>${k0(a.minCost)}</b></div></div>` : ''}${bestLine(a)}<p class="mut">${n} jet${n > 1 ? 's' : ''} lu${n > 1 ? 's' : ''} sur ${study?.offers.length || 0} offres</p>${nbOn && !$('notebook').hidden ? nbLine() : ''}${video ? '' : '<p class="warn">Partage d\'abord l\'écran du jeu.</p>'}</div>`;
}
let mfilter = '';
$('epanel').addEventListener('click', e => {
  const d = e.target.dataset; if (d.mk != null) mfilter = d.mk; else if (d.okoff) study.offers[+d.okoff].ok = true;
  else if (d.deloff) { const o = study.offers.splice(+d.deloff, 1)[0]; if (!study.offers.some(p => p.price === o.price && p.lot === o.lot)) (study.hide ||= {})[o.lot + ':' + o.price] = 1; noteStudy(); }
  else if (e.target.id === 'mundo') study.hide = {}; else return; drawStudy();
});
function drawStudy() {
  if (!$('notebook').hidden) drawCarnet();
  const a = assessStudy(), h = studyCard();
  $('verdict').innerHTML = h; pipDraw();
  $('mtodo').innerHTML = (a.todo.length ? '<ol>' + a.todo.map(t => `<li>${esc(t)}</li>`).join('') + '</ol>' : '<p>Tout est lu. Survole d\'autres offres pour affiner.</p>') + a.notes.map(t => `<p class="warn">${esc(t)}</p>`).join('');
  $('mhelp').hidden = !a.target || !a.budget; if (a.target && a.budget) { const left = Math.floor(a.target * TAX - (a.buy || a.floor)); $('mhelp').innerHTML = `<h2>Comprendre ces chiffres</h2><p><b>Coût si tout passe (${k0(a.minCost)})</b> : ${a.strat ? `le prix des runes pour ajouter « ${esc(a.strat.name)} », si aucune ne ratait` : 'le prix des runes pour amener l\'exemplaire conseillé à un beau jet, si aucune ne ratait'}. Ça n'arrive presque jamais : compte plusieurs fois ce montant.</p><p><b>Budget runes conseillé (${a.budget ? fmt(a.budget) : '—'})</b> : à ne pas dépasser. En revendant ${fmt(a.target)}, il te reste ${fmt(Math.max(0, left))} après l'achat et la taxe ; l'appli en garde 30 % comme bénéfice.</p>`; }
  const low = study?.offers.length && study.offers.filter(o => !a.suspects?.has(o)).reduce((x, y) => y.unit < x.unit ? y : x, { unit: 1e15 }), am = low?.t ? Math.floor((Date.now() - low.t) / 6e4) : 0;
  if (am >= 10) $('mtodo').innerHTML += `<p class="warn">La moins chère n'a pas été revue depuis ${am} minutes : rouvre l'item pour vérifier qu'elle est toujours en vente.</p>`;
  const us = study && usual('item', canon(study.name), 'f'); if (us && us.t !== 'Habituel') $('mtodo').innerHTML += `<p class="warn">La moins chère est ${Math.abs(Math.round(us.r * 100))} % ${us.r < 0 ? 'sous' : 'au-dessus de'} ton prix habituel (${fmt(us.med)}), d'après ton suivi.</p>`;
  $('mname').textContent = study?.name || 'Aucun item lu'; if (document.activeElement !== $('mfix')) $('mfix').value = ''; $('muse').disabled = !study?.offers.length;
  drawBest(a); const bestRef = a.rank?.best?.ref || a.strat?.ref;
  drawMine();
  const kindsAll = new Set(), offs = (study?.offers || []).map((o, i) => { const q = o.jet && study.tpl ? Market.quality(o.jet, study.tpl) : null, g = !o.jet ? 'À survoler' : q?.kinds.length ? Market.groupName(q.kinds) : q?.q >= 0.85 ? 'Beau jet' : 'Jet normal'; kindsAll.add(g); return { o, i, q, g }; });
  if (!kindsAll.has(mfilter)) mfilter = '';
  $('mkinds').innerHTML = kindsAll.size > 1 ? [['', `Toutes (${offs.length})`], ...[...kindsAll].map(g => [g, `${g} (${offs.filter(x => x.g === g).length})`])].map(([k, t]) => `<button data-mk="${esc(k)}" aria-pressed="${k === mfilter}">${esc(t)}</button>`).join('') : '';
  $('moffers').innerHTML = offs.filter(x => !mfilter || x.g === mfilter).map(({ o, i, q, g }) => { const sus = a.suspects?.has(o), sp = q?.kinds.length; return `<tr class="${sus ? 'sus' : ''}"><td><b>${fmt(o.unit)}</b></td><td>${o.lot}</td><td>${o === bestRef ? '<span class="pill bonne">Meilleur achat</span> ' : ''}${sus ? '<span class="pill faible">Prix douteux</span> ' : ''}${o.jet ? `<span class="pill ${sp ? 'spec' : g === 'Beau jet' ? 'bonne' : ''}">${esc(g)}</span>${q ? ` <b>${Math.round(q.q * 100)} %</b>` : ''}<br><span class="mut">${o.jet.map(j => { const k = q?.kinds.find(k => k.key === j.key), t = STATS[j.key].unique ? 'Arme de chasse' : `${j.val} ${j.key}`; return k ? `<b class="sp">${esc(t)}</b>` : esc(t); }).join(', ')}</span>` : '<span class="mut">à survoler</span>'}</td><td class="act">${sus ? `<button class="link" data-okoff="${i}">Garder</button>` : ''}<button class="link" data-deloff="${i}" aria-label="Retirer l'offre à ${fmt(o.unit)}">Retirer</button></td></tr>`; }).join('');
  const nh = Object.keys(study?.hide || {}).length; $('mundo').hidden = !nh; $('mundo').textContent = `Remettre les offres retirées (${nh})`;
  $('mstratc').hidden = !a.strats?.length; $('mstrat').innerHTML = (a.strats || []).map(s => `<tr><td><b>${esc(s.name)}</b><br><span class="mut">${s.n} offre${s.n > 1 ? 's' : ''}</span></td><td>${fmt(s.from)}</td><td class="${s.room > 0 ? 'pos' : 'neg'}">${signed(s.room)}</td><td>${s.runes == null ? '<span class="mut">à relever</span>' : fmt(s.runes)}</td><td>${s.ease}</td></tr>`).join('');
  const days = Object.values(study?.days || {}).sort((a, b) => a.date.slice(3).localeCompare(b.date.slice(3)) || a.date.localeCompare(b.date)); $('mdaysc').hidden = !days.length;
  $('mdays').innerHTML = days.map(d => `<tr><td>${esc(d.date)}</td><td>${fmt(d.price)}</td><td>${fmt(d.sold)}</td></tr>`).join('');
}
let lotAt = null, salesAt = null, salesSeen = '', movedAt = 0, fullAt = 0, fullBusy = false;
// Lecture complète de l'écran, sans bloquer la lecture rapide : elle trouve ce qui vient de s'ouvrir.
async function fullRead(f, then) { if (fullBusy) return; fullBusy = true; try { const r = await Market.read(f, f.width, f.height); fullAt = Date.now(); then(r); } finally { fullBusy = false; } }
function takeStudy(r) {
  if (r.salesAt) salesAt = r.salesAt;
  if (r.sales) { const g = JSON.stringify([r.sales, r.salesName]); if (g !== salesSeen) { salesSeen = g; delete r.sales; } } // deux lectures identiques exigées
  if (studying && absorb(r)) { noteStudy(); drawStudy(); }
}
async function studyTick() {
  if (!studying || pricing || busy || !video) return; busy = true;
  try {
    const f = frame(); if (!f) return; const now = Date.now(); let r = null;
    if (lotAt && lotAt.W === f.width) {
      const U = lotAt.U, x = Math.max(0, lotAt.x - 480 * U), y = Math.max(0, lotAt.y - 200 * U);
      if (Reader.moved(f, 'hdv', x, y, Math.min(f.width - x, 1300 * U), Math.min(f.height - y, 950 * U))) movedAt = now;
      if (now - movedAt < 1500) { r = await Market.quick(f, lotAt, f.width, f.height); if (!r || !r.name && !study?.forced && !r.offers.some(o => study?.offers.some(x => x.price === o.price && x.lot === o.lot))) lotAt = r = null; }
      if (r && salesAt && salesAt.W === f.width) { const c = await Market.readSales(f, salesAt); if (c) Object.assign(r, c); }
      // Rien de survolé : on cherche ailleurs sur l'écran (cours du marché, autre fenêtre).
      if (lotAt && (!r || r.hover < 0 || now - (study?.ht || 0) > 1500) && now - fullAt > (study?.sales ? 4000 : 1000)) fullRead(f, r => { delete r.offers; delete r.name; delete r.tip; if (r.sales || r.day) takeStudy(r); }).catch(() => {});
      if (r) { takeStudy(r); return; } if (lotAt) return;
    }
    if (now - fullAt < 300) return;
    await fullRead(f, r => { lotAt = r.offers?.length ? r.lotAt : null; movedAt = Date.now(); if (study && !r.offers?.length) { study.away = (study.away || 0) + 1; glance = null; } takeStudy(r); });
  } catch (e) { say('Erreur de lecture : ' + e.message); } finally { busy = false; }
}
beat(studyTick, 100);
