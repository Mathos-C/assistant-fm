// ---------- Mes sources : stuffs et guides ajoutés à la main (gardés dans ce navigateur) ----------
var sources = cleanSources(load('sources', []));
function cleanSources(a) { return (Array.isArray(a) ? a : []).filter(s => s && Array.isArray(s.items)).map(s => ({ id: String(s.id || Math.random().toString(36).slice(2)), name: String(s.name || 'Source').slice(0, 60), url: /^https?:\/\//.test(s.url || '') ? String(s.url) : '', date: num(s.date), checked: num(s.checked) || num(s.date), items: [...new Set(s.items.filter(n => itemIndex[flatN(String(n))]).map(n => itemIndex[flatN(String(n))][0]))] })); }
var citedMap = {}; function indexSources() { citedMap = {}; for (const s of sources) for (const n of s.items) { const l = citedMap[n] ||= []; if (!l.includes(s.name)) l.push(s.name); } for (const k in pools) delete pools[k]; }
const citedBy = n => [...new Set([...(GUIDE[n] ? ['Guidactik'] : []), ...(citedMap[n] || [])])];
const spaced = t => ' ' + t.toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
// Mots seuls qui désignent aussi autre chose qu'un équipement.
const VAGUE = new Set(['pandawa', 'ecaflip', 'eniripsa', 'iop', 'cra', 'feca', 'sacrieur', 'sadida', 'osamodas', 'enutrof', 'sram', 'xelor', 'roublard', 'zobal', 'steamer', 'eliotrope', 'huppermage', 'ouginak', 'forgelance'].map(x => ` ${x} `));
let nameList = null;
// Équipements et panoplies entières cités dans un texte. Le nom le plus long l'emporte (« Cape du Tofu Fou » avant « Cape du Tofu »).
function findItems(text) {
  let t = spaced(text); nameList ||= [...ITEMS.map(i => ({ k: spaced(i[0]), items: [i[0]] })), ...Object.entries(bank.reduce((g, x) => { if (x.set) (g[x.set] ||= []).push(x.name); return g; }, {})).map(([s, items]) => ({ k: spaced(s), items, set: s }))].filter(x => x.k.length > 5).sort((a, b) => b.k.length - a.k.length);
  const out = new Map(); for (const x of nameList) if (t.includes(x.k)) { t = t.split(x.k).join(' | '); for (const n of x.items) if (!out.has(n)) out.set(n, { name: n, set: x.set || '', sure: !VAGUE.has(x.k) }); }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}
let draft = null, editing = '';
// Une source ajoutée ou vérifiée avant le 1er du mois est à revoir.
const monthStart = (t = Date.now()) => { const d = new Date(t); return +new Date(d.getFullYear(), d.getMonth(), 1); };
const needCheck = s => s.checked < monthStart();
// Une source pas revue depuis deux mois compte moitié moins dans le classement.
// Plusieurs pages du même nom comptent pour une seule source.
const sourceWeight = n => { const w = {}; for (const s of sources) if (s.items.includes(n)) w[s.name] = Math.max(w[s.name] || 0, Date.now() - s.checked > 61 * DAY ? 0.5 : 1); return Object.values(w).reduce((a, b) => a + b, 0); };
// Ce que la source a donné : items étudiés sur ce serveur, et ceux qui valent le coup.
const sourceScore = s => { const st = s.items.filter(n => carnet[n]?.t > 0 && !part(carnet[n])); return { n: st.length, good: st.filter(n => ['rentable', 'risque', 'over'].includes(statut(n)?.k)).length }; };
// Tes sources en tête des idées : tous niveaux, les plus citées d'abord, sans ce qui ne se vend pas.
const M = { id: '', n: 8 };
function mineList() {
  const names = [...new Set(sources.filter(s => !M.id || s.name === M.id).flatMap(s => s.items))], all = names.map(potential).filter(Boolean), ok = all.filter(x => x.sale);
  const rank = x => { const i = ST_ORDER.indexOf(statut(x.name)?.k); return i < 0 ? 3 : i; }; // à étudier : au milieu
  return { hidden: all.length - ok.length, list: ok.map(x => ({ ...x, w: sourceWeight(x.name), r: rank(x) })).sort((a, b) => (a.r > 3) - (b.r > 3) || b.w - a.w || a.r - b.r || (1.25 - b.d.d) * Math.min(60, b.span + 10) - (1.25 - a.d.d) * Math.min(60, a.span + 10)) };
}
function drawMine2() {
  const names = [...new Set(sources.map(s => s.name))]; if (M.id && !names.includes(M.id)) M.id = ''; const { list, hidden } = mineList(), sel = list.slice(0, M.n); $('mine').hidden = false;
  $('minechips').innerHTML = names.length > 1 ? [['', 'Toutes'], ...names.map(n => [n, n])].map(([k, t]) => `<button data-ms="${esc(k)}" aria-pressed="${k === M.id}">${esc(t)}</button>`).join('') : '';
  $('minet').hidden = !sel.length; $('minerows').innerHTML = sel.map(x => { const st = statut(x.name); return `<tr><td><b>${esc(x.name)}</b><br><span class="mut">${esc(x.type)}, niveau ${x.level}</span></td><td>${citedMap[x.name].map(n => `<span class="pill srcp ${sources.some(s => s.name === n && s.items.includes(x.name) && !needCheck(s)) ? '' : 'old'}">${esc(n)}</span>`).join(' ')}</td><td>${stPill(st)}${st ? `<br><span class="mut">${esc(st.why)}</span>` : ''}</td><td><span class="pill ${{ Facile: 'bonne', Moyenne: 'moyenne', Difficile: 'faible' }[x.d.label]}">${x.d.label}</span></td><td>${followBtn(x.name)}</td></tr>`; }).join('');
  $('mineinfo').innerHTML = sources.length ? `${list.length} item${list.length > 1 ? 's' : ''} de tes sources, tous niveaux.${hidden ? ` ${hidden} autre${hidden > 1 ? 's' : ''} ne se vend${hidden > 1 ? 'ent' : ''} pas à l'HDV, donc caché${hidden > 1 ? 's' : ''}.` : ''}` : 'Ajoute un guide ou un stuff trouvé ailleurs : ses items s\'afficheront ici, avant les autres.';
  $('minemore').hidden = list.length <= M.n; $('minemore').textContent = `Afficher plus (${list.length - sel.length} restants)`; const todo = sel.filter(x => !carnet[x.name]).length; $('mineall').hidden = !todo; $('mineall').textContent = `Suivre ces ${todo} item${todo > 1 ? 's' : ''}`;
}
$('mine').addEventListener('click', e => {
  const d = e.target.dataset, id = e.target.id; if (d.ms != null) { M.id = d.ms; M.n = 8; } else if (id === 'minemore') M.n += 20; else if (id === 'mineall') { for (const x of mineList().list.slice(0, M.n)) follow(x.name); say('Ajoutés à ton carnet : relève leurs prix dans l\'HDV.'); } else if (id === 'mineadd') { $('sname').scrollIntoView({ block: 'center' }); return $('sname').focus(); } else if (d.fol) follow(d.fol); else return; drawIdeas();
});
function drawSources() {
  $('sprev').hidden = !draft; if (draft) { $('sfound').innerHTML = draft.map((x, i) => `<label class="ck"><input type="checkbox" data-s="${i}" ${x.sure ? 'checked' : ''}><span>${esc(x.name)} <span class="mut">${itemIndex[flatN(x.name)][3]}, niveau ${itemIndex[flatN(x.name)][1]}${x.set ? `, ${esc(x.set)}` : ''}</span></span></label>`).join(''); $('scount').textContent = `${draft.length} équipement${draft.length > 1 ? 's' : ''} reconnu${draft.length > 1 ? 's' : ''}. Décoche ceux qui sont là par erreur.`; }
  $('slist').innerHTML = sources.map(s => { const due = needCheck(s), k = sourceScore(s); return `<tr class="${due ? 'due' : ''}"><td><b>${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.name)}</a>` : esc(s.name)}</b><br><span class="mut">${s.items.length} item${s.items.length > 1 ? 's' : ''}${k.n ? `, ${k.n} étudié${k.n > 1 ? 's' : ''} dont ${k.good} intéressant${k.good > 1 ? 's' : ''}` : ''}</span></td><td class="${due ? 'warn' : 'mut'}">Vérifiée ${ago(s.checked)}</td><td class="act">${due ? `<button class="main" data-sok="${esc(s.id)}">Toujours bonne</button>` : ''}<button data-sup="${esc(s.id)}">Mettre à jour</button><button data-sren="${esc(s.id)}">Renommer</button><button class="link" data-sdel="${esc(s.id)}">Retirer</button></td></tr>`; }).join('');
  const due = sources.filter(needCheck).length; $('sdue').hidden = !due; $('sdue').innerHTML = `<b>Nouveau mois : ${due} source${due > 1 ? 's' : ''} à vérifier.</b> Ouvre la page : si rien n'a changé, clique sur « Toujours bonne ». Sinon, « Mettre à jour » et recolle son texte.`;
  $('ssave').textContent = editing ? 'Remplacer cette source' : 'Enregistrer cette source';
}
$('sread').onclick = () => {
  const t = $('stext').value.trim(); if (!t) return say('Colle d\'abord le texte de la page.');
  if (/^https?:\/\/\S+$/.test(t)) { $('surl').value = t; $('stext').value = ''; return say('C\'est un lien : je l\'ai noté. Ouvre la page, copie son texte (Ctrl + A puis Ctrl + C) et colle-le ici.'); }
  draft = findItems(t); if (!draft.length) { draft = null; say('Aucun équipement reconnu dans ce texte. Vérifie que les noms des items y sont écrits.'); } else say(`${draft.length} équipements reconnus : vérifie la liste, puis enregistre.`); drawSources();
};
$('ssave').onclick = () => {
  const items = draft.filter((x, i) => $('sfound').querySelector(`[data-s="${i}"]`).checked).map(x => x.name); if (!items.length) return say('Coche au moins un équipement.');
  let host = ''; try { host = new URL($('surl').value).hostname.replace(/^www\./, ''); } catch { /* pas de lien */ }
  // Même lien ou mise à jour demandée : on remplace, pour ne pas compter deux fois la même page.
  const url = $('surl').value.trim(), old = sources.find(s => s.id === editing) || url && sources.find(s => s.url === url), now = Date.now(), neu = { ...(old || {}), name: $('sname').value.trim() || old?.name || host || 'Ma source', url, date: old?.date || now, checked: now, items };
  const plus = old ? items.filter(n => !old.items.includes(n)).length : 0, moins = old ? old.items.filter(n => !items.includes(n)).length : 0;
  sources = cleanSources(old ? sources.map(s => s === old ? neu : s) : [neu, ...sources]); save('sources', sources); draft = null; editing = ''; for (const k of ['sname', 'surl', 'stext']) $(k).value = ''; indexSources(); drawIdeas();
  say(old ? `« ${neu.name} » mise à jour : ${plus} item${plus > 1 ? 's' : ''} en plus, ${moins} en moins.` : `Source ajoutée : ${items.length} équipements. Ils sont en haut des idées d'items.`);
};
$('scancel').onclick = () => { draft = null; editing = ''; drawSources(); };
$('slist').addEventListener('click', e => {
  const { sok, sup, sren } = e.target.dataset, s = sources.find(x => x.id === (sok || sup || sren)); if (!s) return;
  if (sren) { const n = prompt('Nom de cette source (les pages du même nom sont regroupées) :', s.name)?.trim(); if (n) { s.name = n.slice(0, 60); save('sources', sources); indexSources(); drawIdeas(); } return; }
  if (sok) { s.checked = Date.now(); save('sources', sources); drawIdeas(); say(`« ${s.name} » vérifiée pour ce mois-ci.`); }
  else { editing = s.id; $('sname').value = s.name; $('surl').value = s.url; $('stext').value = ''; draft = null; drawSources(); $('stext').focus(); say(`Recolle le texte à jour de « ${s.name} », puis clique sur « Trouver les équipements ».`); }
});
$('slist').addEventListener('click', e => { const d = e.target.dataset.sdel; if (d) { sources = sources.filter(s => s.id !== d); save('sources', sources); indexSources(); drawIdeas(); } });
indexSources();
