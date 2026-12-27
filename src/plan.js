// Le compagnon : joue la suite de la FM en simulation pour estimer coût, réussite et bénéfice.
// Les chances viennent de la formule du moteur ; tes propres résultats la corrigent peu à peu.
if (typeof module !== 'undefined') { globalThis.Engine ||= require('./engine.js'); }
const Plan = (() => {
  const W = k => STATS[k].w, HEAVY = 30;
  // La formule est-elle juste chez toi ? Pour chaque essai noté, on compare ce qu'elle prévoyait à ce qui est arrivé.
  // K essais fictifs « comme prévu » évitent de tout changer après trois coups de malchance.
  const ZONES = ['bonne', 'moyenne', 'faible', 'loterie'], K = 40, AMT = Object.fromEntries(Object.values(STATS).flatMap(s => s.runes.map(([n, a]) => [n, [a, s.w]])));
  function forecast(t, by) {
    const r = AMT[t.rune]; if (!r || t.val == null) return null; const [a, p] = r, max = Math.max(0, t.max || 0), full = (t.poidsMax || 0) - max * p, q = full > 0 ? Math.min(1, Math.max(0, (t.poidsItem || 0) - Math.max(0, t.val) * p) / full) : 0;
    const c = Engine.formula({ v: t.val, min: Math.min(t.min || 0, max), max, a, p, level: t.niveau, q, unique: t.rune === 'Chasse', ...(by ? { by } : {}) }); return { ...c, z: Engine.zone(c, max, p) };
  }
  // Laquelle des deux formules explique le mieux tes essais ? On ne quitte la formule publiée que si l'autre est nettement meilleure.
  function arbiter(tries = []) {
    let d = 0, n = 0; for (const t of tries) { if (t.off || (t.max || 0) <= 0) continue; const a = forecast(t, 'publiee'), b = forecast(t, 'simulateur'); if (!a) continue; const p = c => Math.max(0.01, t.res === 'SC' ? c.sc : t.res === 'SN' ? c.sn : 1 - c.sc - c.sn); n++; d += Math.log(p(b) / p(a)); }
    return { by: n >= 40 && d > 4 ? 'simulateur' : 'publiee', n, lead: d };
  }
  function learn(tries = []) {
    const zones = Object.fromEntries(ZONES.map(z => [z, { n: 0, ok: 0, sc: 0, pok: 0, psc: 0 }]));
    for (const t of tries) { const f = !t.off && forecast(t); if (!f) continue; const s = zones[f.z]; s.n++; s.pok += f.sc + f.sn; s.psc += f.sc; if (t.res !== 'EC') s.ok++; if (t.res === 'SC') s.sc++; }
    const fix = (got, want, n) => { const m = n ? want / n : 1; return m ? (got + K * m) / (want + K * m) : 1; };
    return { zones, fix: Object.fromEntries(ZONES.map(z => { const s = zones[z]; return [z, { sc: fix(s.sc, s.psc, s.n), ok: fix(s.ok, s.pok, s.n) }]; })), n: Object.values(zones).reduce((a, s) => a + s.n, 0) };
  }
  const adjust = (c, f) => { const ok = Math.min(0.98, (c.sc + c.sn) * f.ok); return { sc: Math.min(ok, c.sc * f.sc), ok }; };
  // Prix conseillé contre prix vraiment obtenu, et runes prévues contre runes dépensées. h = historique.
  const median = a => { const s = [...a].sort((x, y) => x - y), i = s.length >> 1; return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2; };
  function habits(hist) {
    const sale = hist.filter(h => h.status === 'vendu' && h.sold > 0 && h.est > 0).map(h => h.sold / h.est), cost = hist.filter(h => h.done && h.prev?.c > 0 && h.spent > 0).map(h => h.spent / h.prev.c);
    const s = sale.length ? median(sale) : null; return { sale: s, nSale: sale.length, cost: cost.length ? median(cost) : null, nCost: cost.length, factor: s == null ? 1 : Math.max(0.5, Math.min(1.3, (s * sale.length + 3) / (sale.length + 3))) };
  }

  // Une rune posée : critique (rien ne tombe), passée (le poids se paie ailleurs) ou échec. Ordre des pertes d'après DoFocus :
  // les overs et exos d'abord, même s'il reste du reliquat, puis le reliquat, puis les autres lignes.
  const natural = l => (l.max || 0) > 0 || (l.min || 0) < 0, hit = x => Math.min(1, 0.75 * Math.max(0, x) ** 0.85);
  function cast(s, l, rune, fix, R) {
    const o = Engine.odds(s.lines, l, rune, s.level), c = adjust(o, fix[o.level]), x = R(), ok = x < c.ok; if (ok) l.val += rune.amt; if (x < c.sc) return;
    let d = l.val + (ok ? 0 : rune.amt) < 0 ? rune.w / 2 : rune.w; const top = y => natural(y) ? Math.max(0, y.max) : 0, extra = y => y.val > top(y);
    const chip = (y, k) => { const w = W(y.key); if (R() >= hit(d / w) * k) return; const n = Math.min(y.val, Math.max(1, Math.ceil(d / w - 1e-9))); y.val -= n; d -= n * w; };
    for (const y of s.lines.filter(y => y !== l && extra(y)).sort(() => R() - 0.5)) { if (d <= 1e-9) break; chip(y, 1); }
    if (d > 0) { const u = Math.min(s.reliquat, d); s.reliquat -= u; d -= u; }
    if (d > 1e-9 && !ok && extra(l)) chip(l, 1 / 3);
    while (d > 1e-9) {
      const C = s.lines.filter(y => (y !== l || !ok) && natural(y) && y.val > 0); if (!C.length) break;
      // Plus la stat est lourde par rapport au poids à payer, plus elle est épargnée : un PA saute rarement.
      const p = C.map(y => Math.min(1, d / W(y.key)) * (y === l ? 1 / 60 : 1)); let r = R() * p.reduce((a, b) => a + b, 0), i = 0; while (i < C.length - 1 && (r -= p[i]) >= 0) i++;
      const y = C[i], w = W(y.key), most = Math.min(y.val, Math.max(1, Math.ceil(d / w - 1e-9))); let n = most === 1 ? 1 : 1 + Math.floor(R() * most);
      if (w < 1 && n === most && y.val > n && R() < 0.29) n++; // la Vitalité perd parfois un point de trop
      y.val -= n; d -= n * w;
    }
    if (d < 0) s.reliquat -= d; s.reliquat = Math.min(100, Math.max(0, Math.round(s.reliquat * 100) / 100));
  }
  // Prix manquant : prix moyen au poids des runes connues, pour rester comparable.
  function pricer(prices) {
    const u = Object.values(STATS).flatMap(s => s.runes.filter(([n]) => prices[n] > 0).map(([n, a]) => prices[n] / (a * s.w))).sort((a, b) => a - b), mid = u[u.length >> 1] || 0; let missing = false;
    return { of: r => prices[r.name] > 0 ? prices[r.name] : (missing = true, mid * r.w), missing: () => missing, none: !u.length };
  }
  function once(s0, o, R) {
    const s = { ...s0, budget: 0, cost: 0, spent: 0, resale: 0, lines: s0.lines.map(l => ({ ...l })) }; let cost = 0;
    for (let i = 0; i < o.runes; i++) {
      const a = Engine.next(s); if (a.kind !== 'rune' || a.bonus) return { ok: a.kind === 'done' || !!a.bonus, cost, lines: s.lines, n: i };
      let l = s.lines.find(l => l.key === a.line); if (!l) s.lines.push(l = { key: a.line, val: 0, min: 0, max: 0, target: 1, role: 'garder' });
      cost += o.price.of(a.rune); cast(s, l, a.rune, o.fix, R); if (cost > o.cap) return { ok: false, cost, lines: s.lines, n: i + 1 };
    }
    return { ok: false, cost, lines: s.lines, n: o.runes };
  }
  const rng = () => { let x = 20011; return () => (x = x * 48271 % 2147483647) / 2147483647; };
  // Simulation par petits morceaux : la page et la lecture de l'écran gardent la main.
  // value(lignes, réussi) → prix de vente estimé, ou null s'il est inconnu.
  function runner(s, { prices = {}, tries = [], fix = learn(tries).fix, value = () => null, cap = Infinity, runes = 400 } = {}) {
    const R = rng(), o = { fix, price: pricer(prices), cap, runes }, out = [];
    return { step() { const r = once(s, o, R); r.value = value(r.lines, r.ok); out.push(r); }, n: () => out.length, result() {
      const N = out.length, c = out.map(r => r.cost).sort((a, b) => a - b), mean = f => out.reduce((t, r) => t + f(r), 0) / N, known = out.every(r => r.value != null);
      return { n: N, ok: mean(r => r.ok ? 1 : 0), cost: c[N >> 1], mean: mean(r => r.cost), high: c[Math.floor(N * 0.8)], runes: mean(r => r.n), net: known ? mean(r => r.value * Engine.TAX - r.cost) : null, missing: o.price.missing(), noPrice: o.price.none };
    } };
  }
  function simulate(s, opt = {}, N = 60) { const r = runner(s, opt); for (let i = 0; i < N; i++) r.step(); return r.result(); }

  // Où en est l'item par rapport au jet visé, de 0 à 1. Une grosse rune absente : pas prêt.
  function ready(s) {
    const L = s.lines.filter(l => l.role === 'garder' && l.max > 0 && l.target > 0); if (!L.length || L.some(l => W(l.key) >= HEAVY && l.val < l.target || l.val < l.target * 0.6)) return 0;
    return L.reduce((t, l) => t + Math.min(l.val, l.target) * W(l.key), 0) / L.reduce((t, l) => t + l.target * W(l.key), 0);
  }
  // « Passer à la suite » : les stats actuelles deviennent le niveau à tenir.
  const holdOf = s => Object.fromEntries(s.lines.filter(l => l.role === 'garder' && l.max > 0 && l.val > 0 && W(l.key) < HEAVY).map(l => [l.key, Math.min(l.val, l.target)]));
  const pending = s => Engine.specsOf(s).filter(x => (x.line?.val || 0) < x.goal);
  // Faut-il poser la question ? Seulement si passer à l'over changerait vraiment la prochaine rune.
  function choice(s, seuil = 0.9) {
    if (s.hold || s.asked || !pending(s).length || ready(s) < seuil) return null;
    const a = Engine.next(s), b = Engine.next({ ...s, hold: holdOf(s) }); return a.kind === 'rune' && b.kind === 'rune' && a.line !== b.line && !a.safe ? { next: b, stat: a.line } : null;
  }

  // Une grosse stat (PA, PM, PO, invocation) vient de tomber : la reposer tout de suite, ou vider le reliquat d'abord ?
  // On ne demande que si les deux choix mènent vraiment à une rune différente.
  function fallen(s) {
    const l = s.lines.find(l => l.role === 'garder' && l.max > 0 && W(l.key) >= HEAVY && l.val < l.target); if (!l || (s.reliquat || 0) < 1) return null;
    const a = Engine.next({ ...s, budget: 0, style: 'prudent' }), b = Engine.next({ ...s, budget: 0, style: 'risque' }); return a.kind === 'rune' && b.kind === 'rune' && a.line === l.key && b.line !== l.key ? { key: l.key, now: a, later: b } : null;
  }
  // Le meilleur des deux : le bénéfice s'il est connu, sinon la réussite, puis le coût. tie : ils se valent.
  function better(a, b) {
    if (a.net != null && b.net != null) { const d = a.net - b.net, ref = Math.max(200, 0.05 * Math.max(Math.abs(a.net), Math.abs(b.net))); return { first: d >= 0, tie: Math.abs(d) < ref, by: 'net' }; }
    const d = a.ok - b.ok; if (Math.abs(d) >= 0.08) return { first: d > 0, tie: false, by: 'ok' }; const c = (b.mean - a.mean) / Math.max(1, a.mean, b.mean); return { first: c >= 0, tie: Math.abs(c) < 0.1, by: 'cost' };
  }

  // Lignes qu'on lâche en premier pour alléger l'item (tuto : « il faut oser sacrifier »).
  const MINOR = [/^(Pods|Initiative|Prospection|Dommages Renvoyés)$/, /^Résistances /, /^(Fuite|Tacle|Esquive|Retrait|Soins)/, /Pièges/, /^(Résistance|Dommages) (Critiques|Poussée)/, /^% Résistance/, /^% Critique/, /^Sagesse$/];
  const minor = k => { const i = MINOR.findIndex(r => r.test(k)); return i < 0 ? 99 : i; };
  const MAIN = ['Vitalité', 'Force', 'Intelligence', 'Chance', 'Agilité', 'Puissance'];
  // Plans possibles pour cet item. strats : versions over/exo vues en vente (Market.assess).
  function candidates({ lines, level }, strats = []) {
    const raw = lines.filter(l => l.max > 0 || l.min < 0 || l.val), mk = (goal, x = {}) => ({ goal, lines: Engine.defaults(raw, goal, level), specs: undefined, style: 'auto', ...x }), out = [], f = n => Math.round(n).toLocaleString('fr-FR');
    const real = raw.filter(l => l.max > l.min), heavy = raw.some(l => l.max > 0 && W(l.key) >= HEAVY), d = Engine.difficulty(raw.map(l => ({ ...l, role: 'garder' })), level);
    if (real.length) { out.push({ id: 'revente', name: 'Revente rapide', why: 'Un jet correct sans payer les derniers points, les plus chers.', ...mk('revente') }); out.push({ id: 'beau', name: 'Beau jet', why: d.label === 'Difficile' ? 'Le maximum partout. Sur cet item, c\'est difficile : beaucoup de runes et de patience.' : 'Le maximum sur toutes les stats. L\'item s\'y prête.', ...mk('beau') }); }
    const drop = (keep, n) => { const c = raw.filter(l => l.max > 0 && !keep.includes(l.key) && W(l.key) < HEAVY && minor(l.key) < 99).sort((a, b) => minor(a.key) - minor(b.key)).slice(0, n).map(l => l.key); return c; };
    for (const s of strats.filter(s => !s.kinds.some(k => k.t === 'exo' && W(k.key) >= 50) && s.kinds.every(k => STATS[k.key])).slice(0, 2)) {
      const kinds = [...new Set(s.kinds.map(k => k.t))], goal = kinds.length > 1 ? 'mixte' : kinds[0], p = mk(goal, { specs: s.kinds.map(k => ({ key: k.key, target: k.val })) }), ref = s.jet || [];
      // On vise le jet de l'offre qui sert de prix, pas mieux.
      p.lines = p.lines.map(l => { if (!(l.max > 0)) return l; const v = ref.find(j => j.key === l.key)?.val ?? 0; return W(l.key) >= HEAVY ? l : v < l.min * 0.5 ? { ...l, role: 'sacrifier' } : ref.length ? { ...l, target: Math.max(1, Math.min(l.max, v)) } : l; });
      out.push({ id: 'marche-' + s.name, name: s.name, why: `${s.n} offre${s.n > 1 ? 's' : ''} de cette version en vente, dès ${f(s.from)}.`, market: true, ...p });
    }
    if (!out.some(p => /^marche-.*Over/.test(p.id))) {
      const c = raw.filter(l => MAIN.includes(l.key) && l.max > 0 && Engine.cap(l) >= l.max * 1.2).sort((a, b) => b.max * W(b.key) - a.max * W(a.key))[0], n = c ? drop([c.key], raw.length >= 6 ? 3 : 2) : [];
      if (c && (heavy || n.length)) { const p = mk('over', { specs: [{ key: c.key, target: Math.min(Engine.cap(c), Math.round(c.max * 1.3)) }] }); p.lines = p.lines.map(l => n.includes(l.key) ? { ...l, role: 'sacrifier' } : l); out.push({ id: 'over', name: `Over ${c.key}`, why: `${n.length ? `Lâcher ${n.join(', ')} allège l'item : les runes ${c.key} passent mieux.` : ''}${heavy ? ' Sa grosse rune donne du reliquat quand elle tombe.' : ''} Aucune offre pareille relevée : prix de revente à vérifier.`.trim(), ...p }); }
    }
    return out;
  }
  return { cast, arbiter, ZONES, forecast, learn, habits, runner, simulate, ready, holdOf, pending, choice, fallen, better, candidates };
})();
if (typeof module !== 'undefined') module.exports = Plan;
