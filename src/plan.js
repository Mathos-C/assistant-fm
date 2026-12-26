// Le compagnon : joue la suite de la FM en simulation pour estimer coût, réussite et bénéfice.
// Les chances de départ sont des estimations ; tes propres résultats les remplacent peu à peu.
if (typeof module !== 'undefined') { globalThis.Engine ||= require('./engine.js'); }
const Plan = (() => {
  const W = k => STATS[k].w, HEAVY = 30;
  // Part de runes qui passent, par niveau de chance annoncé, puis part de critiques parmi celles qui passent.
  // Chaque estimation compte comme quelques essais fictifs : tes vrais essais prennent peu à peu le dessus.
  const PRIOR = { bonne: 0.88, moyenne: 0.7, faible: 0.44 }, PSEUDO = 25, CRIT = 0.62;
  const EXO = { petit: [0.12, 25, w => w < 10], moyen: [0.04, 50, w => w >= 10 && w < 50], gros: [0.01, 200, w => w >= 50] };
  const mix = (p, k, s) => (s.ok + p * k) / (s.n + k), exoKind = w => Object.keys(EXO).find(k => EXO[k][2](w));
  // stats : réussites par niveau. tries : détail de chaque rune. Les exos (max à 0) sont comptés à part.
  function learn(stats = {}, tries = []) {
    const nat = Object.fromEntries(Object.keys(PRIOR).map(k => [k, { ok: stats[k]?.ok || 0, n: stats[k]?.n || 0 }])), exo = Object.fromEntries(Object.keys(EXO).map(k => [k, { ok: 0, n: 0 }])), crit = { ok: 0, n: 0 };
    for (const t of tries) { const ok = t.res !== 'EC'; if ((t.max || 0) <= 0) { const e = exo[exoKind(t.poids)]; e.n++; if (ok) e.ok++; if (t.poids < 50 && nat.faible.n > 0) { nat.faible.n--; if (ok && nat.faible.ok > 0) nat.faible.ok--; } } else if (ok) { crit.n++; if (t.res === 'SC') crit.ok++; } }
    return { nat, exo, crit, rates: { ...Object.fromEntries(Object.entries(PRIOR).map(([k, p]) => [k, mix(p, PSEUDO, nat[k])])), crit: mix(CRIT, PSEUDO, crit), exo: Object.fromEntries(Object.entries(EXO).map(([k, [p, n]]) => [k, mix(p, n, exo[k])])) }, n: [...Object.values(nat), ...Object.values(exo)].reduce((a, s) => a + s.n, 0) };
  }
  // Prix conseillé contre prix vraiment obtenu, et runes prévues contre runes dépensées. h = historique.
  const median = a => { const s = [...a].sort((x, y) => x - y), i = s.length >> 1; return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2; };
  function habits(hist) {
    const sale = hist.filter(h => h.status === 'vendu' && h.sold > 0 && h.est > 0).map(h => h.sold / h.est), cost = hist.filter(h => h.done && h.prev?.c > 0 && h.spent > 0).map(h => h.spent / h.prev.c);
    const s = sale.length ? median(sale) : null; return { sale: s, nSale: sale.length, cost: cost.length ? median(cost) : null, nCost: cost.length, factor: s == null ? 1 : Math.max(0.5, Math.min(1.3, (s * sale.length + 3) / (sale.length + 3))) };
  }

  // Une rune posée : critique (rien ne tombe), passée (le poids se paie ailleurs) ou échec.
  function cast(s, l, rune, rates, R) {
    const p = (l.max || 0) <= 0 ? rates.exo[exoKind(rune.w)] : rates[Engine.odds(s.lines, l, rune, s.level).level] ?? 0.44, x = R();
    if (x < p) l.val += rune.amt; if (x < p * rates.crit) return;
    let d = rune.w - s.reliquat; if (d <= 1e-6) { s.reliquat = -d; return; }
    while (d > 1e-6) {
      let c = s.lines.filter(y => y !== l && y.val > Math.max(0, y.max || 0)); if (!c.length) c = s.lines.filter(y => y !== l && y.val > 0); if (!c.length) break;
      const y = c[R() * c.length | 0], n = Math.min(y.val, Math.ceil(d / W(y.key))); y.val -= n; d -= n * W(y.key);
    }
    s.reliquat = Math.max(0, Math.round(-d * 100) / 100);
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
      cost += o.price.of(a.rune); cast(s, l, a.rune, o.rates, R); if (cost > o.cap) return { ok: false, cost, lines: s.lines, n: i + 1 };
    }
    return { ok: false, cost, lines: s.lines, n: o.runes };
  }
  const rng = () => { let x = 20011; return () => (x = x * 48271 % 2147483647) / 2147483647; };
  // Simulation par petits morceaux : la page et la lecture de l'écran gardent la main.
  // value(lignes, réussi) → prix de vente estimé, ou null s'il est inconnu.
  function runner(s, { prices = {}, stats = {}, tries = [], rates = learn(stats, tries).rates, value = () => null, cap = Infinity, runes = 400 } = {}) {
    const R = rng(), o = { rates, price: pricer(prices), cap, runes }, out = [];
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

  // Lignes qu'on lâche en premier pour alléger l'item (tuto : « il faut oser sacrifier »).
  const MINOR = [/^(Pods|Initiative|Prospection|Dommages Renvoyés)$/, /^Résistances /, /^(Fuite|Tacle|Esquive|Retrait|Soins)/, /Pièges/, /^(Résistance|Dommages) (Critiques|Poussée)/, /^% Résistance/, /^% Critique/, /^Sagesse$/];
  const minor = k => { const i = MINOR.findIndex(r => r.test(k)); return i < 0 ? 99 : i; };
  const MAIN = ['Vitalité', 'Force', 'Intelligence', 'Chance', 'Agilité', 'Puissance'];
  // Plans possibles pour cet item. strats : versions over/exo vues en vente (Market.assess).
  function candidates({ lines, level }, strats = []) {
    const raw = lines.filter(l => l.max > 0 || l.min < 0 || l.val), mk = (goal, x = {}) => ({ goal, lines: Engine.defaults(raw, goal, level), specs: undefined, style: 'prudent', ...x }), out = [], f = n => Math.round(n).toLocaleString('fr-FR');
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
  return { PRIOR, EXO, CRIT, exoKind, learn, habits, runner, simulate, ready, holdOf, pending, choice, candidates };
})();
if (typeof module !== 'undefined') module.exports = Plan;
