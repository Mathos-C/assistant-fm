// ---------- Compagnon de FM : plans au départ, question quand l'item est presque prêt, conseil d'argent à chaque rune ----------
const about = n => { const p = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, n))) - 1); return fmt(Math.round(n / p) * p); }; // deux chiffres suffisent pour une estimation
const chance10 = p => p >= 0.95 ? 'très probable' : p >= 0.05 ? `environ ${Math.max(1, Math.round(p * 10))} fois sur 10` : 'très rare';
const trust = () => { const n = Plan.learn(tries).n; return n >= 100 ? `Basé sur la formule de DoFocus et tes ${fmt(n)} runes.` : n ? `Basé sur la formule de DoFocus, corrigée par tes ${n} runes.` : 'Basé sur la formule de DoFocus (225 896 clics filmés). Tes propres runes la corrigeront peu à peu.'; };
// Prix de vente estimé d'un jet, d'après les offres relevées. Même jet, même réponse : gardé en mémoire.
function valuer(name) {
  const memo = new Map(), n = canon(name || ''); if (!marche[n]) return () => null;
  const f = Plan.habits(hist).factor; // tes ventes passées : souvent un peu sous le prix conseillé, ou au-dessus
  return lines => { const L = lines.filter(l => l.val), k = L.map(l => l.key + l.val).join(); if (!memo.has(k)) memo.set(k, Math.round((estimate(n, L.map(l => ({ ...l }))).quick || 0) * f) || null); return memo.get(k); };
}
// Simulation en arrière-plan, par tranches de 8 ms, pour ne pas gêner la lecture de l'écran.
const thinking = {};
function think(key, jobs, done, ms = 260) {
  const me = thinking[key] = {}; let i = 0, spent = 0; const { fix } = Plan.learn(tries), R = jobs.map(j => Plan.runner(j.s, { prices, fix, ...j.opt }));
  const slice = () => { if (thinking[key] !== me) return; const t = performance.now(); while (performance.now() - t < 8) R[i++ % R.length].step(); spent += performance.now() - t; if ((spent < ms || i < R.length * 12) && i < R.length * 80) setTimeout(slice, 4); else done(R.map(r => r.result())); };
  setTimeout(slice, 0);
}

// 1. Les plans conseillés, avant de commencer.
let plans = [], plansFor = '';
function stratsOf(name) {
  const n = canon(name || ''), m = marche[n], tpl = tplOf(n); if (!m || !tpl.length) return [];
  return Market.assess({ name: n, tpl, prices, rules: regles, fix: Plan.learn(tries).fix, offers: m.o.map(([price, lot, j]) => ({ price, lot, unit: price / lot, jet: j.map(([k, val]) => ({ key: statKeys[k], val })) })), sales: m.d == null ? null : { median: m.m, sold: m.d * 30, days: 30 } }).strats.sort((a, b) => b.room - a.room);
}
function makePlans() {
  if (!S || S.started) { plans = []; return drawPlans(); }
  const key = JSON.stringify([S.name, S.level, S.reliquat, S.cost, S.lines.map(l => [l.key, l.val, l.min, l.max])]); if (key === plansFor && plans.length) return drawPlans(); plansFor = key;
  const value = valuer(S.name), lines = S.lines.map(({ key, val, min, max }) => ({ key, val, min, max })); plans = Plan.candidates({ lines, level: S.level }, stratsOf(S.name)); drawPlans(); if (!plans.length) return;
  think('plans', plans.map(p => ({ s: { ...p, level: S.level, reliquat: S.reliquat || 0 }, opt: { value: (l, ok) => value(l) } })), r => {
    r.forEach((x, i) => { plans[i].r = x; plans[i].gain = x.net == null ? null : x.net - (S?.cost || 0); });
    // « Revente rapide » n'a d'intérêt que si elle coûte nettement moins cher que le beau jet.
    const rv = plans.find(p => p.id === 'revente'), bj = plans.find(p => p.id === 'beau'); if (rv && bj && rv.r.mean > bj.r.mean * 0.8 && (rv.gain == null || rv.gain <= bj.gain * 1.05)) plans = plans.filter(p => p !== rv);
    // Bénéfice estimé d'abord ; sans prix de vente connu, la réussite au meilleur coût.
    const known = plans.every(p => p.gain != null); plans.sort((a, b) => known ? b.gain - a.gain : b.r.ok / (b.r.mean + 1) - a.r.ok / (a.r.mean + 1)); plans = plans.slice(0, 3); plans.known = known; drawPlans();
  }, 700);
}
function drawPlans() {
  const on = !!S && plans.length > 0; $('plansc').hidden = !on; if (!on) return; const done = plans.every(p => p.r);
  $('plans').innerHTML = plans.map((p, i) => { const r = p.r, keep = p.lines.filter(l => l.role === 'garder' && l.max > 0).map(l => l.key), lose = p.lines.filter(l => l.role === 'sacrifier').map(l => l.key), best = done && plans.known && !i && p.gain > 0, sp = p.specs?.map(x => `${x.target} ${x.key}`).join(', ');
    return `<div class="plan ${best ? 'best' : ''} ${S.plan === p.id ? 'on' : ''}"><div class="row"><b class="pn">${esc(p.name)}</b>${best ? '<span class="pill bonne">Conseillé</span>' : ''}</div><p>${esc(p.why)}</p>${sp ? `<p>Viser : <b>${esc(sp)}</b></p>` : ''}<p class="mut">Garder : ${esc(keep.join(', '))}${lose.length ? `<br>Sacrifier : ${esc(lose.join(', '))}` : ''}</p>
    ${r ? `<div class="foot"><div><span>Runes</span><b>${r.noPrice ? '—' : `${about(r.cost)} à ${about(Math.max(r.high, r.cost))}`}</b></div><div><span>Réussite</span><b>${chance10(r.ok)}</b></div><div><span>Bénéfice estimé</span><b class="${p.gain == null ? '' : p.gain >= 0 ? 'pos' : 'neg'}">${p.gain == null ? '—' : (p.gain >= 0 ? '+' : '−') + about(Math.abs(p.gain))}</b></div></div>` : '<p class="mut">Calcul en cours…</p>'}
    <button data-plan="${esc(p.id)}" ${best ? 'class="main"' : ''} ${S.plan === p.id ? 'aria-pressed="true"' : ''}>${S.plan === p.id ? '✓ Plan choisi' : 'Choisir ce plan'}</button></div>`; }).join('');
  const miss = done && plans.some(p => p.r.missing), no = done && !plans.known, lose = done && plans.known && plans.every(p => p.gain <= 0);
  $('planinfo').innerHTML = `${lose ? '<p class="warn">Aucun plan ne semble rentable à ces prix. Revends l\'item tel quel, ou choisis-en un autre.</p>' : ''}${no ? '<p class="warn">Prix de vente inconnu : étudie cet item dans l\'HDV pour comparer les bénéfices.</p>' : ''}${miss ? '<p class="warn">Il manque des prix de runes : le coût est approché.</p>' : ''}${done && plans.known && !S.cost ? '<p class="warn">Note le prix d\'achat plus bas : sans lui, le bénéfice est trop beau.</p>' : ''}${costHint()}<p class="mut">${trust()} Tu peux tout modifier ensuite.</p>`;
}
$('plans').addEventListener('click', e => {
  const p = plans.find(p => p.id === e.target.dataset.plan); if (!p) return;
  S.goal = p.goal; S.lines = p.lines.map(l => ({ ...l })); S.specs = p.specs?.map(x => ({ ...x })); S.plan = p.id; delete S.hold; delete S.asked; drawSetup(); drawPlans(); say(`Plan « ${p.name} » choisi. Vérifie les stats, puis continue.`);
});

// 2 et 3. Pendant la FM : faut-il continuer, passer à la suite, vendre ?
let money = null, ask = null, moneyFor = '';
const specName = () => Plan.pending(S).map(x => `${x.t === 'over' ? 'l\'over' : 'l\'exo'} ${x.key}`).slice(0, 2).join(' puis ');
function advise() {
  if (!S?.started) { money = ask = null; delete thinking.live; return; }
  const c = Plan.choice({ ...S, prices }), key = JSON.stringify([S.lines, S.reliquat, S.goal, S.specs, S.hold, S.asked, S.fall, S.cost, S.spent, S.resale, S.budget]); ask = c ? { stat: c.stat, share: Plan.ready(S) } : null; if (key === moneyFor) return; moneyFor = key;
  const s = { ...S, prices: {}, budget: 0, style: fallStyle() }, value = valuer(S.name), now = value(S.lines), opt = { value, runes: 250 }, jobs = [{ s, opt }]; if (c) jobs.push({ s: { ...s, hold: Plan.holdOf(S) }, opt });
  if (advice?.kind !== 'rune' || advice.bonus) { delete thinking.live; money = finish(now); return; } // un calcul lancé avant cette rune ne compte plus
  think('live', jobs, r => { if (!S?.started) return; if (ask) { ask.a = r[0]; ask.b = r[1]; } money = judge(r[1] && r[1].net > r[0].net ? r[1] : r[0], now); draw(); });
}
// PA, PM, PO ou invocation tombé : les deux choix sont simulés, le meilleur est conseillé et suivi en attendant la réponse.
let fall = null, fallFor = '';
const fallStyle = () => S.fall || (fall?.best ? fall.best === 'now' ? 'prudent' : 'risque' : S.style);
function fallCheck() {
  if (!S?.started) { fall = null; return; } const heavy = S.lines.some(l => l.role === 'garder' && l.max > 0 && Engine.W(l.key) >= 30 && l.val < l.target);
  if (!heavy) delete S.fall; // reposée : la prochaine chute reposera la question
  const f = !S.fall && !['prudent', 'risque'].includes(S.style) ? Plan.fallen({ ...S, prices }) : null; if (!f) { fall = null; fallFor = ''; delete thinking.fall; return; }
  const key = JSON.stringify([S.lines, S.reliquat, S.goal, S.specs]); if (key === fallFor && fall) return; fallFor = key; fall = f;
  const s = { ...S, prices: {}, budget: 0 }, opt = { value: valuer(S.name), runes: 250 };
  think('fall', [{ s: { ...s, style: 'prudent' }, opt }, { s: { ...s, style: 'risque' }, opt }], ([a, b]) => { if (!S?.started || fall !== f) return; const r = Plan.better(a, b); Object.assign(f, { a, b, best: r.first ? 'now' : 'later', tie: r.tie, by: r.by }); advice = Engine.next({ ...S, prices, style: fallStyle() }); moneyFor = ''; advise(); draw(); }, 700);
}
function fallHtml() {
  if (!fall || pause) return ''; const f = fall, name = { PA: 'le PA', PM: 'le PM', 'Portée': 'la PO', Invocations: 'l\'invocation' }[f.key] || f.key, rel = String(S.reliquat).replace('.', ','), tag = k => f.best === k && !f.tie ? '<em>Conseillé</em>' : '';
  const nums = r => r ? `<small>Réussite ${chance10(r.ok)}${r.noPrice ? '' : `, ≈ ${about(r.cost)} de runes`}</small>` : '<small>Calcul…</small>';
  const gap = { net: 'devrait rapporter plus', ok: 'réussit plus souvent', cost: 'coûte moins cher' }[f.by];
  const why = !f.best ? 'Je compare les deux sur ton item…' : f.tie ? 'Les deux se valent ici : choisis selon ton envie.' : f.best === 'now' ? `Ça ${gap} : l'item est encore léger, et tes ${rel} de reliquat paient une bonne partie de la rune.` : `Ça ${gap} : tes ${rel} de reliquat paient d'abord les autres runes, et tu reposes ${name} à la fin.`;
  return `<div class="ask"><b>${name[0].toUpperCase() + name.slice(1)} est tombé${/^(la|l')/.test(name) ? 'e' : ''}.</b> On fait quoi ?<div class="row"><button data-act="poser" class="${f.best === 'now' && !f.tie ? 'main' : ''}">${tag('now')}Reposer tout de suite${nums(f.a)}</button><button data-act="vider" class="${f.best === 'later' && !f.tie ? 'main' : ''}">${tag('later')}Vider le reliquat d'abord${nums(f.b)}</button></div><p class="askw">${esc(why)}</p></div>`;
}
const finish = now => now ? { k: now * TAX > invested() ? 'sell' : 'wait', t: 'Vends maintenant', x: `Vers ${fmt(now)} : ${now * TAX >= invested() ? 'gain' : 'perte'} d'environ ${about(Math.abs(now * TAX - invested()))}.` } : null;
function judge(r, now) {
  const inv = invested(), gain = v => `${v >= 0 ? '+' : '−'}${about(Math.abs(v))}`;
  if (r.noPrice) return null;
  if (now && r.net != null) { // l'argent déjà dépensé ne compte plus : on compare seulement la suite
    const stay = now * TAX, d = r.net - stay, big = Math.max(stay * 0.08, 200);
    if (d > big) return { k: 'go', t: 'Continue', x: `Environ ${about(r.cost)} de runes encore, bénéfice final estimé ${gain(r.net - inv)}.` };
    if (stay >= inv) return { k: 'sell', t: 'Vends maintenant', x: `Vers ${fmt(now)}, tu gagnes environ ${about(stay - inv)}. Continuer ne devrait pas rapporter plus.` };
    return { k: 'stop', t: 'Arrête les frais', x: `Vends vers ${fmt(now)} : perte d'environ ${about(inv - stay)}. Continuer la creuserait sans doute.` };
  }
  if (!S.resale) return null; const left = S.resale * TAX - inv - r.cost;
  return left > 0 ? { k: 'go', t: 'Continue', x: `Environ ${about(r.cost)} de runes encore. Vendu ${fmt(S.resale)}, il te reste environ ${gain(left)}.` } : { k: 'stop', t: 'Attention', x: `Encore ${about(r.cost)} de runes environ : même vendu ${fmt(S.resale)}, tu perdrais environ ${about(-left)}.` };
}
// Conseil fondé sur des offres de plus de deux jours : on le dit.
const oldMarket = () => { const m = marche[canon(S.name || '')]; return m && Date.now() - m.t > 2 * DAY ? ` <small>Prix relevés ${ago(m.t)} : à revérifier.</small>` : ''; };
const moneyHtml = () => money && !pause ? `<p class="money ${money.k}"><b>${esc(money.t)}</b> ${esc(money.x)}${oldMarket()}</p>` : '';
function askHtml() {
  if (fall) return fallHtml();
  if (!ask || pause) return ''; const f = r => r ? `<small>${r.noPrice ? '' : `≈ ${about(r.cost)} de runes, `}réussite ${chance10(r.ok)}</small>` : '', a = ask.a, b = ask.b, over = a && b && (a.net != null && b.net != null ? b.net > a.net : b.ok / (b.mean + 1) > a.ok / (a.mean + 1));
  return `<div class="ask"><b>Ton item est à ${Math.round(ask.share * 100)} % du jet visé.</b> On fait quoi ?<div class="row"><button data-act="suite" class="${over ? 'main' : ''}">Passer à ${esc(specName())}${f(b)}</button><button data-act="stats" class="${a && !over ? 'main' : ''}">Finir les stats${f(a)}</button></div></div>`;
}
// Changer d'avis reste possible à tout moment.
const switchHtml = () => S.fall ? `<button class="link" data-act="${S.fall === 'prudent' ? 'vider' : 'poser'}">${S.fall === 'prudent' ? 'Plutôt vider le reliquat d\'abord' : 'Plutôt reposer la grosse rune maintenant'}</button>` : S.hold ? '<button class="link" data-act="stats">Remonter encore les stats</button>' : S.asked && Plan.pending(S).length && Plan.ready(S) >= 0.6 && advice?.kind === 'rune' && !Plan.pending(S).some(x => x.key === advice.line) ? `<button class="link" data-act="suite">Passer à ${esc(specName())}</button>` : '';
