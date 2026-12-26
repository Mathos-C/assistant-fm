// Règles de forgemagie et choix de la prochaine rune. Aucune dépendance à l'écran.
// Règles : tuto de Kekax ; poids : DofusDB. Les « chances » sont des estimations.
if (typeof module !== 'undefined') { globalThis.STATS = require('./data.js').STATS; globalThis.ITEMS = require('./items.js').ITEMS; }
const Engine = (() => {
  const EPS = 0.05, HEAVY = 30, TAX = 0.98; // taxe de l'HDV estimée à 2 %
  // Seuils (en poids de ligne) où l'on passe aux runes Pa puis Ra ; réglés avec test/duel.js.
  const tune = { vita: [16, 40], autre: [25, 50] };
  const r1 = x => Math.round(x * 100) / 100;
  const W = k => STATS[k].w;
  const runesOf = k => STATS[k].runes.map(([name, amt]) => ({ key: k, name, amt, w: r1(amt * W(k)) }));
  const weightOf = lines => lines.reduce((s, l) => s + Math.max(0, l.val) * W(l.key), 0);
  // Une ligne au-dessus de son max naturel ne peut pas dépasser un poids de 101.
  const cap = l => STATS[l.key].unique ? 1 : Math.max(l.max || 0, Math.floor(101 / W(l.key) + 1e-9));
  const isOver = l => l.val > Math.max(0, l.max || 0);

  // Taille de rune adaptée à la valeur actuelle de la ligne.
  function bestSize(l, target) {
    const rs = runesOf(l.key), lw = Math.max(0, l.val) * W(l.key);
    const [a, b] = l.key === 'Vitalité' ? tune.vita : tune.autre;
    let i = Math.min(rs.length - 1, lw < a ? 0 : lw < b ? 1 : 2);
    // Ne pas dépasser la cible (sauf d'une miette) ni le plafond.
    while (i > 0 && (l.val + rs[i].amt > Math.max(target, 0) || l.val + rs[i].amt > cap(l))) i--;
    return rs[i];
  }

  // Compare deux lectures et déduit ce que la rune a fait.
  function explain(before, after, relB, relA, expected) {
    const B = Object.fromEntries(before.map(l => [l.key, l.val])), A = Object.fromEntries(after.map(l => [l.key, l.val]));
    const gains = [], losses = [];
    for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) {
      const d = (A[k] || 0) - (B[k] || 0);
      if (d > 0) gains.push({ key: k, n: d }); else if (d < 0) losses.push({ key: k, n: -d });
    }
    const dRel = r1(relA - relB);
    if (!gains.length && !losses.length && Math.abs(dRel) < EPS) return null;
    const lost = losses.reduce((s, l) => s + l.n * W(l.key), 0);
    const spent = r1(lost - dRel); // poids réellement payé par la tentative
    const near = (a, b) => Math.abs(a - b) < EPS;
    // La Vitalité peut perdre un point de trop (tuto) : le poids payé dépasse alors la rune de 0,2.
    const vit = losses.some(l => l.key === 'Vitalité') ? W('Vitalité') : 0, paid = w => near(spent, w) || vit > 0 && near(spent, w + vit);
    if (gains.length === 1) {
      const g = gains[0], rune = runesOf(g.key).find(r => r.amt === g.n);
      if (rune && !losses.length && near(dRel, 0)) return { type: 'SC', rune, gains, losses, dRel };
      if (rune && paid(rune.w)) return { type: 'SN', rune, gains, losses, dRel };
    }
    if (!gains.length) {
      if (expected && paid(expected.w)) return { type: 'EC', rune: expected, gains, losses, dRel };
      // Même poids qu'une autre rune : on ne sait pas laquelle.
      return { type: 'EC?', rune: null, weight: spent, gains, losses, dRel };
    }
    return { type: '?', rune: null, weight: spent, gains, losses, dRel };
  }

  // Plusieurs runes posées entre deux lectures : combien, au minimum ? 0 si les chiffres ne collent pas.
  function countRunes(ev, exp) {
    if (!ev || !exp || ev.rune || ev.gains.length > 1 || ev.gains.length && ev.gains[0].key !== exp.key || ev.weight < -EPS) return 0;
    const ok = ev.gains.length ? ev.gains[0].n / exp.amt : 0, paid = Math.floor((ev.weight + EPS) / exp.w), rest = ev.weight - paid * exp.w;
    if (!Number.isInteger(ok) || rest > EPS && !(ev.losses.some(l => l.key === 'Vitalité') && rest <= paid * W('Vitalité') + EPS)) return 0;
    return Math.max(ok, paid);
  }

  // Une ligne absente de la lecture est-elle vraiment tombée à 0 ? Seulement si les poids le
  // confirment (sa perte se retrouve dans le reliquat). Sinon, elle était juste illisible.
  function confirmsDrop(ev) {
    if (!ev) return false;
    if (ev.rune) return true;
    return ev.type === 'EC?' && ev.dRel > 0 && Object.keys(STATS).some(k => runesOf(k).some(r => Math.abs(r.w - ev.weight) < EPS));
  }

  // Overs et exos visés. type : over si la stat est naturelle sur l'item, exo sinon.
  function specsOf(s) {
    if (!['over', 'exo', 'mixte'].includes(s.goal)) return [];
    return (s.specs || [s[s.goal]]).filter(x => x && STATS[x.key]).map(x => {
      const l = s.lines.find(l => l.key === x.key), t = l && l.max > 0 ? 'over' : 'exo', top = cap(l || { key: x.key, max: 0 });
      const goal = Math.min(Math.max(1, x.target || 1), top); return { t, key: x.key, line: l, asked: x.target, top, goal, w: r1(Math.max(0, goal - (t === 'over' ? l.max : 0)) * W(x.key)), heavy: t === 'exo' && W(x.key) >= HEAVY };
    });
  }
  // La même chose, pour un objectif précis : un exo ou un over s'ajoute à la difficulté de l'item.
  function goalDifficulty(s) {
    const b = difficulty(s.lines, s.level), why = [...b.why], fin = (d, label) => { const x = Math.max(0, Math.min(1, d)); return { d: x, label: label || (x < 0.35 ? 'Facile' : x < 0.6 ? 'Moyenne' : 'Difficile'), why }; };
    if (s.goal === 'revente') { why.unshift('jet correct visé, pas le maximum'); return fin(b.d - 0.08); }
    const T = specsOf(s), fr = x => String(x).replace('.', ',');
    if (T.length) {
      for (const x of [...T].reverse()) why.unshift(x.heavy ? `exo ${x.key} : environ 1 chance sur 100 par essai, et l'item à remonter après chaque échec` : x.t === 'exo' ? `exo ${x.key} de ${fr(x.w)} de poids` : `over ${x.key} de ${fr(x.w)} de poids au-dessus du max`);
      return T.some(x => x.heavy) ? fin(1, 'Loterie') : fin(b.d + T.reduce((n, x) => n + x.w * (x.t === 'exo' ? 0.02 : 0.015), 0) + 0.08 * (T.length - 1));
    }
    return fin(b.d);
  }

  // Retrouve l'item (nom, niveau) par son nom, sinon par ses min/max. null si ambigu.
  const KEYS = Object.keys(STATS), flat = s => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
  function identify(lines, name) {
    if (name) { const n = flat(name), hit = ITEMS.find(i => flat(i[0]) === n); if (hit) return { name: hit[0], level: hit[1] }; }
    const sig = L => L.map(([k, a, b]) => `${k}:${a}:${b}`).sort().join('|');
    const HUNT = KEYS.indexOf('Arme de chasse'), mine = lines.filter(l => l.key !== 'Arme de chasse' && (l.max > 0 || l.min < 0)).map(l => [KEYS.indexOf(l.key), l.min, l.max]); if (mine.length < 2) return null;
    const m = sig(mine), hits = ITEMS.filter(i => sig(i[2].filter(x => x[0] !== HUNT)) === m);
    if (!hits.length || new Set(hits.map(h => h[1])).size > 1) return null;
    return { name: hits.length === 1 ? hits[0][0] : '', level: hits[0][1] };
  }
  // Difficulté de 0 à 1 : niveau, nombre de lignes, poids du jet parfait et stats à garder. Une grosse rune aide
  // un peu (sa chute donne du reliquat). Le sens vient du tuto ; le dosage est une estimation.
  function difficulty(lines, level) {
    const L = lines.filter(l => l.max > 0), clamp = x => Math.max(0, Math.min(1, x)), kept = L.filter(l => l.role !== 'sacrifier' && l.role !== 'ignore').length;
    const heavy = L.some(l => W(l.key) >= HEAVY), lv = level || 100;
    const P = L.reduce((s, l) => s + l.max * W(l.key), 0); // poids d'un jet parfait : nombre de lignes et runes lourdes comptent
    const d = clamp(0.35 * lv / 200 + 0.25 * clamp((L.length - 2) / 8) + 0.15 * clamp((kept - 2) / 6) + 0.25 * clamp((P - 30) / 620) - (heavy ? 0.06 : 0));
    const why = [level ? `niveau ${level}` : 'niveau inconnu', `${L.length} ligne${L.length > 1 ? 's' : ''}, dont ${kept} à garder`, `${Math.round(P)} de poids au maximum`, heavy ? 'une grosse rune, dont la chute donne du reliquat' : 'pas de grosse rune pour créer du reliquat'];
    return { d, label: d < 0.35 ? 'Facile' : d < 0.6 ? 'Moyenne' : 'Difficile', why };
  }

  // Estimation qualitative, volontairement pas chiffrée (Ankama ne publie pas la formule).
  function odds(lines, l, rune, level) {
    if ((l.max || 0) <= 0) return rune.w >= 50 ? { level: 'loterie', txt: 'environ 1 chance sur 100' } : { level: 'faible', txt: 'faible (exo)' };
    const full = lines.reduce((s, x) => s + Math.max(0, x.max || 0) * W(x.key), 0) || 1;
    let s = weightOf(lines) / full;
    if (l.val + rune.amt > l.max) s += 0.35 * Math.min(1.5, (l.val + rune.amt) / l.max - 0.6);
    if (rune.w >= HEAVY) s += 0.15;
    s += 0.35 * (difficulty(lines, level).d - 0.35);
    return s < 0.6 ? { level: 'bonne', txt: 'bonne' } : s < 0.95 ? { level: 'moyenne', txt: 'moyenne' } : { level: 'faible', txt: 'faible' };
  }

  // Cibles proposées selon l'objectif ; modifiables par le joueur.
  function defaults(lines, goal, level) {
    // En revente, on vise moins haut sur un item difficile : les derniers points coûtent trop cher.
    const d = difficulty(lines, level).d, part = d < 0.35 ? 0.85 : d < 0.6 ? 0.8 : 0.7;
    return lines.map(l => {
      const max = l.max || l.val, min = l.min || 0;
      const heavy = W(l.key) * max >= HEAVY && max <= 2 && W(l.key) >= HEAVY;
      const target = max <= 0 ? l.val : heavy || goal !== 'revente' ? max : Math.ceil(min + (max - min) * part);
      return { ...l, target, role: max <= 0 ? 'ignore' : 'garder' };
    });
  }

  /* s = { lines:[{key,val,min,max,target,role}], reliquat, goal, exo, over, style, prices, spent, budget, cost, resale }
     role : 'garder' | 'sacrifier' | 'ignore' */
  function next(s) {
    const L = s.lines.filter(l => STATS[l.key]), rel = s.reliquat || 0, warn = [];
    const price = r => +(s.prices || {})[r.name] || 0;
    const stop = (title, why, kind = 'stop') => ({ kind, title, why, warn });
    const invested = (s.cost || 0) + (s.spent || 0);
    if (s.resale && invested > s.resale * TAX) warn.push('Tu as déjà investi plus que le prix du marché : à la revente, continuer creuse la perte.');

    const diff = difficulty(L, s.level);
    if (diff.label === 'Difficile' && s.goal !== 'revente' && !L.some(l => l.role === 'sacrifier')) warn.push('Item difficile et aucune stat à sacrifier : le maximum partout est presque impossible. Sacrifie les stats les moins utiles.');

    const T = specsOf({ ...s, lines: L }), ov = new Map(T.filter(x => x.t === 'over').map(x => [x.line, x])), exos = T.filter(x => x.t === 'exo');
    // hold : le joueur a choisi de passer à l'over ou à l'exo, on tient seulement ses stats du moment.
    const goalOf = l => ov.has(l) ? ov.get(l).goal : Math.min(l.target, s.hold?.[l.key] ?? Infinity);
    for (const x of T) if (x.asked > x.top) warn.push(`${x.key} ne peut pas dépasser ${x.top} (règle des 101 de poids).`);
    const wanted = L.filter(l => l.role === 'garder' || ov.has(l));
    // À moins d'une petite rune de la cible (ex. 47/50 Vitalité), on considère que c'est bon.
    const gaps = wanted.filter(l => (l.max || 0) > 0).filter(l => { const g = goalOf(l) - l.val, a = runesOf(l.key)[0].amt; return g > 0 && (a === 1 || g >= a) && l.val + a <= cap(l); });
    const heavyGap = gaps.find(l => W(l.key) >= HEAVY);
    const others = gaps.filter(l => l !== heavyGap && !ov.has(l));
    const overs = L.filter(isOver);
    // Un exo tombé ne se repasse qu'une fois l'item remonté (étape 4), jamais dans la foulée.
    for (const l of wanted) if ((l.max || 0) <= 0 && l.val < l.target && !exos.some(x => x.key === l.key)) warn.push(`L'exo ${l.key} est tombé. Pour le retenter, remonte d'abord l'item, puis choisis l'objectif Exo.`);

    const go = (l, rune, why, extra = {}) => {
      const p = price(rune);
      if (s.budget && (s.spent || 0) + p > s.budget) return { step: Math.ceil(Math.max(s.budget / 4, (s.spent || 0) + p - s.budget)), ...stop('Limite atteinte', `La prochaine rune (${rune.name}) te ferait dépasser ta limite. L'item te convient comme ça, ou tu continues ?`, 'budget') };
      const o = odds(L, l, rune, s.level), free = rel + EPS >= rune.w, w2 = [...warn];
      const exposed = overs.filter(x => x.key !== l.key);
      let risk;
      if (free && !exposed.length) risk = 'Aucune stat ne peut tomber : le reliquat couvre la rune.';
      else if (exposed.length) risk = `Si ça ne passe pas en critique, c'est l'over/exo ${exposed.map(x => x.key).join(', ')} qui prend en premier.`;
      else risk = `Tu peux perdre environ ${r1(rune.w - Math.min(rel, rune.w))} de poids sur les autres stats.`;
      if (!p) w2.push(`Prix de la rune ${rune.name} manquant : la dépense sera sous-estimée.`);
      return { kind: 'rune', rune, line: l.key, why, risk, odds: o, safe: free && !exposed.length, price: p, warn: w2, ...extra };
    };
    const ratio = l => (l.val - Math.min(0, l.min || 0)) / Math.max(1, goalOf(l));
    const pick = list => [...list].sort((a, b) => ratio(a) - ratio(b))[0];

    // 1. Du reliquat à dépenser : c'est du poids gratuit.
    const fits = list => list.map(l => {
      const best = bestSize(l, goalOf(l));
      const rune = best.w <= rel + EPS ? best : runesOf(l.key).filter(r => r.w <= rel + EPS && r.amt <= best.amt).pop();
      return rune && { l, rune };
    }).filter(Boolean);
    const risky = s.style === 'risque' || ov.size > 0;

    // 2. La grosse rune (PA, PM, PO, invocation) est tombée.
    if (heavyGap && (!risky || rel < 1)) {
      return go(heavyGap, runesOf(heavyGap.key)[0], risky
        ? 'Le reliquat est utilisé : on repasse la grosse rune en dernier, en espérant un critique.'
        : 'On repasse la grosse rune tout de suite : l\'item est encore léger et le reliquat amortit la casse.');
    }
    if (rel >= 1 - EPS) {
      const f = fits(others.length ? others : gaps.filter(l => l !== heavyGap));
      if (f.length) {
        const b = f.sort((a, c) => ratio(a.l) - ratio(c.l))[0];
        return go(b.l, b.rune, `Tu as ${rel} de reliquat : on s'en sert pour remonter ${b.l.key} (${b.l.val} → ${goalOf(b.l)}).`);
      }
    }
    // 3. Remonter d'abord les stats à garder, puis pousser l'over.
    if (others.length) {
      const l = pick(others), rune = bestSize(l, goalOf(l));
      return go(l, rune, `${l.key} est la stat à garder la plus en retard (${l.val} sur ${goalOf(l)} visés).`);
    }
    // 4. Overs et exos, une fois l'item prêt. Un échec casse d'abord les overs et les exos déjà posés, donc :
    // l'exo « loterie » en premier (beaucoup d'échecs), les overs ensuite, les petits exos en dernier.
    const tryExo = x => {
      const l = x.line || { key: x.key, val: 0, min: 0, max: 0 }; if (l.val >= x.goal) return null; const rune = runesOf(l.key)[0];
      if (l.val + rune.amt > x.top) return stop('Exo impossible', `${l.key} dépasserait 101 de poids.`);
      if (rune.w >= 50) warn.push(price(rune) ? `En moyenne une centaine d'essais : environ ${Math.round(price(rune) * 100).toLocaleString('fr-FR')} kamas de runes, sans compter la remontée de l'item.` : 'En moyenne une centaine d\'essais, et l\'item à remonter après chaque échec.');
      return go(l, rune, T.length > 1 ? `L'item est prêt : tentative d'exo ${l.key}${x.heavy ? ', avant le reste, car il demande le plus d\'essais' : ', en dernier, car un seul échec suffit à le perdre'}.` : `L'item est prêt : tentative d'exo ${l.key}.`);
    }, light = (a, b) => b.w - a.w, big = exos.filter(x => x.heavy).sort(light).find(x => (x.line?.val || 0) < x.goal);
    if (big) return heavyGap ? go(heavyGap, runesOf(heavyGap.key)[0], 'Tout le reste est prêt : on repasse la grosse rune.') : tryExo(big);
    const push = gaps.filter(l => ov.has(l)).sort((a, b) => (goalOf(b) - b.val) * W(b.key) - (goalOf(a) - a.val) * W(a.key))[0];
    if (push) return go(push, bestSize(push, goalOf(push)), `Tes stats à garder sont en place : on pousse l'over ${push.key} (${push.val} → ${goalOf(push)}).`);
    if (heavyGap) return go(heavyGap, runesOf(heavyGap.key)[0], 'Tout le reste est prêt : on repasse la grosse rune.');
    for (const x of exos.filter(x => !x.heavy).sort(light)) { const r = tryExo(x); if (r) return r; }
    // 5. Objectif atteint : reliquat restant en bonus, sans risque.
    if (rel >= 1 - EPS && s.goal !== 'revente') {
      const pool = (overs.length ? overs.filter(() => overs.length === 1) : wanted).filter(l => l.role !== 'ignore' && W(l.key) < HEAVY);
      const c = pool.map(l => ({ l, r: runesOf(l.key).filter(r => r.w <= rel + EPS && l.val + r.amt <= cap(l)).pop() })).filter(x => x.r).sort((a, b) => price(a.r) - price(b.r))[0];
      if (c) return go(c.l, c.r, 'Objectif atteint ! Il reste du reliquat : cette rune est un bonus que tu peux tenter sans rien casser.', { bonus: true });
    }
    return stop('Objectif atteint : arrête-toi là 🎉', 'Chaque rune de plus risque de casser ce que tu viens de réussir.', 'done');
  }
  return { TAX, specsOf, identify, difficulty, goalDifficulty, tune, next, explain, countRunes, confirmsDrop, defaults, runesOf, weightOf, cap, odds, W };
})();
if (typeof module !== 'undefined') module.exports = Engine;
