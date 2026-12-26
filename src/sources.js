// ---------- Mes sources : stuffs et guides ajoutés à la main (gardés dans ce navigateur) ----------
var sources = cleanSources(load('sources', []));
function cleanSources(a) { return (Array.isArray(a) ? a : []).filter(s => s && Array.isArray(s.items)).map(s => ({ id: String(s.id || Math.random().toString(36).slice(2)), name: String(s.name || 'Source').slice(0, 60), url: /^https?:\/\//.test(s.url || '') ? String(s.url) : '', date: num(s.date), items: [...new Set(s.items.filter(n => itemIndex[flatN(String(n))]).map(n => itemIndex[flatN(String(n))][0]))] })); }
var citedMap = {}; function indexSources() { citedMap = {}; for (const s of sources) for (const n of s.items) (citedMap[n] ||= []).push(s.name); for (const k in pools) delete pools[k]; }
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
let draft = null;
function drawSources() {
  $('sprev').hidden = !draft; if (draft) { $('sfound').innerHTML = draft.map((x, i) => `<label class="ck"><input type="checkbox" data-s="${i}" ${x.sure ? 'checked' : ''}><span>${esc(x.name)} <span class="mut">${itemIndex[flatN(x.name)][3]}, niveau ${itemIndex[flatN(x.name)][1]}${x.set ? `, ${esc(x.set)}` : ''}</span></span></label>`).join(''); $('scount').textContent = `${draft.length} équipement${draft.length > 1 ? 's' : ''} reconnu${draft.length > 1 ? 's' : ''}. Décoche ceux qui sont là par erreur.`; }
  $('slist').innerHTML = sources.map(s => `<tr><td><b>${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.name)}</a>` : esc(s.name)}</b></td><td>${s.items.length} item${s.items.length > 1 ? 's' : ''}</td><td class="mut">${s.date ? new Date(s.date).toLocaleDateString('fr-FR') : ''}</td><td><button class="link" data-sdel="${esc(s.id)}">Supprimer</button></td></tr>`).join('') || '<tr><td class="mut">Aucune source ajoutée pour l\'instant.</td></tr>';
}
$('sread').onclick = () => {
  const t = $('stext').value.trim(); if (!t) return say('Colle d\'abord le texte de la page.');
  if (/^https?:\/\/\S+$/.test(t)) { $('surl').value = t; $('stext').value = ''; return say('C\'est un lien : je l\'ai noté. Ouvre la page, copie son texte (Ctrl + A puis Ctrl + C) et colle-le ici.'); }
  draft = findItems(t); if (!draft.length) { draft = null; say('Aucun équipement reconnu dans ce texte. Vérifie que les noms des items y sont écrits.'); } else say(`${draft.length} équipements reconnus : vérifie la liste, puis enregistre.`); drawSources();
};
$('ssave').onclick = () => {
  const items = draft.filter((x, i) => $('sfound').querySelector(`[data-s="${i}"]`).checked).map(x => x.name); if (!items.length) return say('Coche au moins un équipement.');
  let host = ''; try { host = new URL($('surl').value).hostname.replace(/^www\./, ''); } catch { /* pas de lien */ }
  sources = cleanSources([{ name: $('sname').value.trim() || host || 'Ma source', url: $('surl').value.trim(), date: Date.now(), items }, ...sources]); save('sources', sources); draft = null; for (const k of ['sname', 'surl', 'stext']) $(k).value = ''; indexSources(); drawIdeas(); say(`Source ajoutée : ${items.length} équipements.`);
};
$('scancel').onclick = () => { draft = null; drawSources(); };
$('slist').addEventListener('click', e => { const d = e.target.dataset.sdel; if (d) { sources = sources.filter(s => s.id !== d); save('sources', sources); indexSources(); drawIdeas(); } });
indexSources();
