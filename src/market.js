// Étude de marché : lecture de l'HDV et verdict « est-ce que ça vaut le coup de FM ? »
const Market = (() => {
  const W = k => STATS[k].w, digits = t => { const d = (t || '').replace(/\D/g, ''); return d ? +d : null; };
  const same = (a, b) => { const x = Reader.norm(a), y = Reader.norm(b); return x === y || Reader.dist(x, y) <= Math.max(1, Math.floor(x.length / 8)); };

  // Réunit ce qu'on voit maintenant et ce qu'on a déjà vu en faisant défiler, sans compter deux fois une offre.
  function mergeOffers(old, cur) {
    const eq = (a, b) => a.price === b.price && a.lot === b.lot, n = old.length, m = cur.length; let best = null;
    for (let s = -m + 1; s < n; s++) { let ov = 0, ok = true; for (let i = 0; i < m && ok; i++) { const o = old[i + s]; if (o) eq(o, cur[i]) ? ov++ : ok = false; } if (ok && ov && (!best || ov > best.ov)) best = { s, ov }; }
    if (best && (best.ov >= 2 || m < 3 || n < 3)) {
      const at = cur.map((o, i) => old[i + best.s] || { ...o }); const list = best.s < 0 ? [...at.slice(0, -best.s), ...old] : [...old, ...at.slice(Math.max(0, n - best.s))]; return { list, at };
    }
    // Pas de raccord net (défilement trop rapide, offre vendue) : on complète offre par offre.
    const list = [...old], used = new Set(), at = cur.map(o => { let j = list.findIndex((x, k) => !used.has(k) && eq(x, o)); if (j < 0) j = list.push({ ...o }) - 1; used.add(j); return list[j]; });
    return { list: list.sort((a, b) => a.lot - b.lot || a.price - b.price), at };
  }

  // Retire les offres vendues : absentes d'une fenêtre où toutes les lignes sont lues.
  // haut : la liste vient d'être rouverte, donc rien de moins cher n'existe au-dessus.
  function prune(list, cur, haut) {
    const ys = cur.map(o => o.y); if (cur.length < 3 || ys.some(y => y == null)) return list;
    const gap = ys.slice(1).map((y, i) => y - ys[i]), mid = [...gap].sort((a, b) => a - b)[gap.length >> 1]; if (gap.some(g => g > mid * 1.5) || ys[0] > mid * 1.5) return list; // une ligne n'a pas été lue
    const cmp = (a, b) => a.lot - b.lot || a.price - b.price, first = cur[0], end = cur.at(-1), left = cur.map(o => o.lot + ':' + o.price), keep = new Set();
    for (const o of [...list].sort((a, b) => !!b.jet - !!a.jet)) { const inside = cmp(o, end) < 0 && (haut ? true : cmp(o, first) > 0), i = left.indexOf(o.lot + ':' + o.price); if (i >= 0) { left.splice(i, 1); keep.add(o); } else if (!inside) keep.add(o); }
    return list.filter(o => keep.has(o));
  }

  // ---------- Verdict (calcul pur) ----------
  // Qualité d'un jet, de 0 (tout au min) à 1 (tout au max), pondérée par le poids des stats.
  function quality(jet, tpl) {
    let got = 0, tot = 0; const special = [], kinds = [];
    for (const t of tpl) {
      const v = jet.find(j => j.key === t.key)?.val ?? 0, w = W(t.key);
      if (t.max > t.min) { tot += (t.max - t.min) * w; got += Math.max(0, Math.min(t.max, v) - t.min) * w; }
      // Un point de trop ne fait pas un over : il faut au moins 3 de poids au-dessus du max.
      if ((v - t.max) * w >= 3) { special.push(`over ${t.key} ${v}`); kinds.push({ t: 'over', key: t.key, val: v, max: t.max }); }
    }
    for (const j of jet) if (!tpl.some(t => t.key === j.key)) { special.push(STATS[j.key].unique ? 'arme de chasse' : `exo ${j.key} ${j.val}`); kinds.push({ t: 'exo', key: j.key, val: j.val, max: 0 }); }
    return { q: tot ? got / tot : 1, special, kinds };
  }
  // Un prix lu sans son premier chiffre (« 4 999 » → 999) : bien moins cher que le reste, et fin d'un autre prix.
  function suspects(offers) {
    const out = new Set(); for (const o of offers) {
      if (o.ok) continue; const rest = offers.filter(p => p !== o && p.lot === o.lot && !(p.price === o.price)), next = Math.min(...rest.map(p => p.price));
      if (rest.length && o.price < next * 0.5 && rest.some(p => String(p.price).endsWith(String(o.price)))) out.add(o);
    }
    return out;
  }
  const groupName = k => k.map(x => x.t === 'exo' ? STATS[x.key].unique ? 'Arme de chasse' : `Exo ${x.key}` : `Over ${x.key}`).sort().join(' + ');
  // Runes pour monter un jet jusqu'aux valeurs voulues : au plus juste (min), puis avec les échecs probables (spend).
  // Le nombre d'échecs est une estimation : il grandit avec la difficulté de l'item.
  function climb(jet, goals, prices, d) {
    let min = 0; const missing = []; for (const [key, goal] of goals) {
      const need = goal - (jet.find(j => j.key === key)?.val ?? 0); if (need <= 0) continue;
      const pp = STATS[key].runes.filter(([n]) => prices[n]).map(([n, a]) => prices[n] / a); if (pp.length) min += need * Math.min(...pp); else missing.push(key);
    }
    return { min: Math.round(min), spend: Math.round(min * (1.5 + 3 * d)), missing };
  }
  // Compare chaque exemplaire lu : achat + runes, face au prix de vente visé. Le plus gros bénéfice d'abord.
  function rankOffers({ plain, offers, tpl, target, prices, d }) {
    const goals = tpl.map(t => [t.key, Math.ceil(t.min + (t.max - t.min) * 0.85)]);
    const list = plain.filter(o => o.unit < target).map(o => { const c = climb(o.jet, goals, prices, d), total = o.unit + c.spend, gain = Math.round(target * Engine.TAX - total); return { ref: o.ref, unit: o.unit, q: o.q, ...c, total, gain, margin: gain / total }; });
    const full = list.filter(x => !x.missing.length).sort((a, b) => b.gain - a.gain || a.unit - b.unit), best = full[0] || null;
    // Une offre non survolée peut encore gagner si son prix seul laisse mieux, avec un jet parfait.
    return { full, best, missing: [...new Set(list.flatMap(x => x.missing))], unread: best ? offers.filter(o => !o.jet && target * Engine.TAX - o.unit > best.gain).length : 0 };
  }
  // Ce que rapporteraient les versions spéciales (over, exo) affichées en ce moment.
  function strategies({ rated, tpl, d, floor, median, prices }) {
    const plain = rated.filter(o => !o.kinds.length);
    const g = {}; for (const o of rated) if (o.kinds.length) (g[groupName(o.kinds)] ||= []).push(o);
    return Object.entries(g).map(([name, l]) => {
      const low = l.reduce((a, b) => b.unit < a.unit ? b : a), k = low.kinds;
      // Exemplaire de départ : achat + runes pour égaler le jet de cette version.
      const goals = tpl.map(t => [t.key, Math.min(t.max, low.jet.find(j => j.key === t.key)?.val ?? 0)]), c = plain.map(o => ({ o, ...climb(o.jet, goals, prices, d) })).filter(x => !x.missing.length).sort((a, b) => a.o.unit + a.spend - b.o.unit - b.spend)[0], from = c ? c.o.unit : floor, prep = c ? c.spend : 0;
      const room = Math.floor(low.unit * Engine.TAX - from), heavy = Math.max(...k.filter(x => x.t === 'exo').map(x => W(x.key)), 0);
      let runes = 0, miss = false; for (const x of k) { const R = STATS[x.key].runes.filter(([n]) => prices[n]).map(([n, a]) => prices[n] / a); if (R.length) runes += Math.min(...R) * (x.val - x.max); else miss = true; }
      const ease = heavy >= 30 ? ['loterie', 0.01] : k.length > 1 ? ['difficile', 0.1] : heavy ? heavy <= 6 ? ['jouable', 0.5] : ['difficile', 0.15] : ['selon l\'over', 0.25];
      return { ref: c?.o.ref, buy: from, prep, name, n: l.length, from: low.unit, kinds: k, room, budget: Math.max(0, Math.floor(room * 0.7)), runes: miss ? null : Math.round(runes), ease: ease[0], times: median ? low.unit / median : 0, score: (room - prep) * ease[1] / Math.max(1, median ? low.unit / median / 3 : 1) };
    }).sort((a, b) => b.score - a.score);
  }
  function assess(p) {
    const bad = suspects(p.offers || []), a = jetVerdict({ ...p, offers: (p.offers || []).filter(o => !bad.has(o)) }); a.suspects = bad;
    if (bad.size) a.notes.unshift(`${[...bad].map(o => o.price.toLocaleString('fr-FR')).join(', ')} : prix sans doute mal lu, non compté. Retire-le ou garde-le dans la liste.`);
    a.strats = a.floor && p.tpl?.length ? strategies({ rated: a.rated, tpl: p.tpl, d: Engine.difficulty(p.tpl, Engine.identify(p.tpl, p.name)?.level).d, floor: a.floor, median: p.sales?.median, prices: p.prices || {} }) : [];
    const s = a.strats.find(x => x.room > 0 && x.ease !== 'loterie');
    if (s && ['no', 'wait'].includes(a.level) && !a.todo.length && a.perDay >= (p.rules?.ventes ?? 10)) {
      const far = s.times > 3, jet = a.level === 'no' ? 'Le jet seul ne rapporte rien ici' : 'Aucun beau jet n\'est en vente';
      Object.assign(a, { level: 'maybe', title: `Vise plutôt : ${s.name}`, why: `${jet}, mais les versions « ${s.name} » sont affichées dès ${s.from.toLocaleString('fr-FR')}.${far ? ` C'est ${Math.round(s.times)} fois le prix médian vendu : peu d'acheteurs paient ce prix, teste avec un seul exemplaire.` : ''}`, target: s.from, budget: s.budget, buy: s.buy, minCost: s.runes, strat: s, rank: null, margin: null, gain: null });
    }
    return a;
  }
  // Prix conseillé : comparé aux offres de même version (jet normal, over, exo…), un acheteur prend la moins chère à jet au moins égal.
  function estimate({ jet, tpl, offers, median = 0 }) {
    const rate = j => { const r = quality(j, tpl); return { ...r, group: groupName(r.kinds) || '', s: r.q + r.kinds.reduce((x, k) => x + (k.val - k.max) * W(k.key), 0) / 10 }; };
    const me = rate(jet), all = offers.filter(o => o.lot === 1 && o.jet).map(o => ({ ...o, ...rate(o.jet) })), same = all.filter(o => o.group === me.group).sort((a, b) => a.unit - b.unit);
    const label = me.group || (me.q >= 0.85 ? 'Beau jet' : 'Jet normal'), base = { q: me.q, kinds: me.kinds, group: label, n: same.length, trust: same.length >= 6 ? 'Bonne' : same.length >= 3 ? 'Moyenne' : 'Faible' };
    const near = [...same].sort((a, b) => Math.abs(a.s - me.s) - Math.abs(b.s - me.s) || a.unit - b.unit).slice(0, 4), better = same.filter(o => o.s >= me.s - (me.kinds.length ? 0.15 : 0.05)), f = n => Math.round(n).toLocaleString('fr-FR');
    if (better.length) { const q = better[0].unit - 1, s = better[Math.min(2, better.length - 1)].unit - 1; return { ...base, near, quick: q, slow: s, why: `La moins chère au moins aussi bonne que la tienne est à ${f(better[0].unit)} : mets-la juste en dessous pour passer devant.${s > q ? ` Si celles-là partent, tu peux viser ${f(s)}.` : ''}` }; }
    if (same.length) { const top = near.slice(0, 3).map(o => o.unit).sort((a, b) => a - b), q = top[top.length >> 1]; return { ...base, near, quick: q, slow: Math.round(q * 1.2), why: 'Aucune offre relevée n\'est aussi bonne : tu peux demander au moins le prix des plus proches, un peu plus si tu n\'es pas pressé.' }; }
    const nice = all.filter(o => !o.group && o.q >= 0.7).sort((a, b) => a.unit - b.unit); if (!nice.length) return { ...base, near: [] };
    return { ...base, trust: 'Faible', near: nice.slice(0, 3), quick: nice[0].unit, slow: Math.round(nice[nice.length >> 1].unit * 1.5), why: `Aucune version « ${label} » en vente parmi les offres lues : le prix d'un bon jet sans over ni exo sert de minimum.` };
  }
  function jetVerdict({ rules = { ventes: 10, marge: 20 }, name, tpl, offers: all = [], sales, prices = {} }) {
    // On FM un exemplaire à la fois : les lots ne servent de référence qu'à défaut d'offre à l'unité.
    const singles = all.filter(o => o.lot === 1), lots = all.filter(o => o.lot > 1), offers = singles.length ? singles : all;
    const todo = [], notes = [];
    if (!tpl?.length) todo.push('Ouvre un item dans l\'HDV, ou choisis son nom ci-dessous s\'il n\'est pas reconnu.');
    if (!offers.length) todo.push('Ouvre l\'item pour afficher ses offres.');
    else if (offers.filter(o => o.jet).length < Math.min(3, offers.length)) todo.push('Survole au moins 3 offres, une à deux secondes chacune : des moins chères, puis fais défiler la liste et survole aussi des plus chères.');
    if (!sales) todo.push('Ouvre le « Cours du marché » (l\'icône de courbe) sur 30 jours.');
    const perDay = sales ? sales.sold / sales.days : null, floor = offers.length ? Math.min(...offers.map(o => o.unit)) : null;
    const rated = tpl?.length ? offers.filter(o => o.jet).map(o => ({ ...o, ref: o, ...quality(o.jet, tpl) })) : [];
    const base = { todo, notes, perDay, floor, rated };
    if (floor && sales && floor > sales.median * 1.25) notes.push(`Les offres sont ${Math.round((floor / sales.median - 1) * 100)} % au-dessus du prix médian vendu : le prix peut retomber.`);
    if (floor && sales && floor < sales.median * 0.8) notes.push(`La moins chère est ${Math.round((1 - floor / sales.median) * 100)} % sous le prix médian vendu : regarde son jet, c'est peut-être une bonne affaire.`);
    if (lots.length) notes.push(`Cet item se vend aussi par lots, dès ${Math.round(Math.min(...lots.map(o => o.unit))).toLocaleString('fr-FR')} l'unité : beaucoup d'acheteurs ne regardent sans doute pas le jet.`);
    if (todo.length) return { ...base, level: 'wait', title: 'Étude en cours', why: '' };
    if (perDay < rules.ventes) return { ...base, level: 'no', title: 'À éviter', why: `Il se vend environ ${perDay < 1 ? 'moins d\'une fois' : Math.round(perDay) + ' fois'} par jour, il en faut au moins ${rules.ventes} : tes kamas resteraient bloqués.` };
    if (perDay < rules.ventes * 2) notes.push(`Ventes justes : environ ${Math.round(perDay)} par jour.`);
    const plain = rated.filter(o => !o.special.length), good = plain.filter(o => o.q >= 0.85);
    if (!tpl.some(t => t.max > t.min)) return { ...base, level: 'no', title: 'Rien à améliorer', why: 'Toutes ses stats sont fixes : seul un over ou un exo changerait sa valeur.' };
    if (!good.length) return { ...base, level: 'wait', title: 'Aucun beau jet lu', why: 'Survole aussi les offres plus chères. S\'il n\'y a vraiment aucun beau jet en vente, le prix à viser est inconnu : teste avec un seul exemplaire.' };
    const target = Math.min(...good.map(o => o.unit)), n0 = n => Math.round(n).toLocaleString('fr-FR');
    if (target <= floor * 1.15) return { ...base, target, level: 'no', title: 'Ne le FM pas pour le jet', why: 'Un beau jet se vend presque au même prix que le moins cher. Tu paierais des runes pour rien. Seul un over ou un exo pourrait rapporter plus.' };
    if (target * Engine.TAX <= floor) return { ...base, target, level: 'no', title: 'À éviter', why: 'Après la taxe, il ne reste rien pour payer les runes.' };
    const item = Engine.identify(tpl, name), diff = Engine.difficulty(tpl, item?.level); notes.push(`Difficulté ${diff.label.toLowerCase()} : ${diff.why.join(', ')}.`);
    const rank = rankOffers({ plain, offers, tpl, target, prices, d: diff.d }), best = rank.best;
    if (!best) return { ...base, diff, target, rank, budget: Math.floor((target * Engine.TAX - floor) * 0.7), buy: floor, minCost: null, margin: null, gain: null, level: 'maybe', title: 'Possible, à chiffrer', why: 'L\'écart de prix est là, mais il manque des prix de runes pour comparer les exemplaires.' };
    const { margin, gain } = best, pc = Math.round(margin * 100), out = { ...base, diff, target, rank, margin, gain, spend: best.spend, budget: Math.max(0, Math.floor((target * Engine.TAX - best.unit) * 0.7)), buy: best.unit, minCost: best.min };
    if (gain < 0) return { ...out, level: 'no', title: 'Trop cher en runes', why: 'Même avec le meilleur exemplaire, les runes et les échecs probables mangeraient le bénéfice.' };
    if (margin * 100 < rules.marge) return { ...out, level: 'maybe', title: 'Rentable mais risqué', why: `Avec l'exemplaire à ${n0(best.unit)}, marge estimée à ${pc} % en comptant les échecs probables, sous les ${rules.marge} % visés.` };
    if (diff.label === 'Difficile') return { ...out, level: 'maybe', title: 'Rentable mais risqué', why: `Avec l'exemplaire à ${n0(best.unit)}, marge estimée à ${pc} %, mais cet item est difficile à FM.` };
    return { ...out, level: 'yes', title: 'Rentable', why: `Avec l'exemplaire à ${n0(best.unit)}, marge estimée à ${pc} % en comptant les échecs probables.` };
  }

  // ---------- Lecture ----------
  // Liste de l'HDV runes : nom + prix moyen, plusieurs runes d'un coup. at = position de « Nom ».
  const plainName = n => Reader.norm(n.replace(/^\s*rune\s*(de\s+(?=chasse))?/i, '')).replace(/l/g, 'i');
  let runeIndex = null;
  function findRune(n) {
    runeIndex ||= Object.fromEntries(Object.values(STATS).flatMap(s => s.runes.map(([r]) => [plainName(r), r])));
    return runeIndex[plainName(n)] || null;
  }
  // Tout nom connu de l'HDV (rune, ressource, équipement), malgré une petite erreur de lecture.
  const plain = n => n.toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/[^a-z0-9]/g, '').replace(/l/g, 'i').replace(/0/g, 'o');
  let names = null, keys = null; const memo = {};
  function findName(t) {
    if (!names) { names = {}; for (const n of [...RECETTES.ing, ...ITEMS.map(i => i[0]), ...Object.values(STATS).flatMap(s => s.runes.map(([r]) => r === 'Chasse' ? 'Rune de chasse' : 'Rune ' + r))]) names[plain(n)] ??= n; keys = Object.keys(names); }
    const k = plain(t); if (names[k]) return names[k]; if (k in memo) return memo[k]; let hit = null;
    if (/(\.\.|…)\s*$/.test(t) && k.length >= 12) { const c = keys.filter(x => x.startsWith(k)); hit = c.length === 1 ? names[c[0]] : null; }
    else if (k.length >= 8) { const max = k.length >= 18 ? 2 : 1; let b = max + 1, n = 0; for (const x of keys) if (Math.abs(x.length - k.length) <= max) { const d = Reader.dist(k, x); if (d < b) { b = d; n = 1; hit = names[x]; } else if (d === b && b <= max) n++; } if (b > max || n > 1) hit = null; }
    return memo[k] = hit;
  }
  // Encyclopédie : une ligne par objet, nom à gauche et prix moyen à droite.
  async function readEncy(src, at) {
    const { x, y, U, H, cat, prix, niv } = at, k = 2.6 / U, top = y + 15 * U, h = Math.min(H - top, 672 * U), mid = l => (l.bbox.y0 + l.bbox.y1) / 2 / k, hgt = l => l.bbox.y1 - l.bbox.y0;
    const names = await Reader.ocr(Reader.crop(src, x + 2 * U, top, Math.min(430 * U, cat - x - 38 * U), h, k, true), 6), pr = await Reader.ocr(Reader.crop(src, niv + 48 * U, top, prix - niv + 30 * U, h, k, true, true), 6, '0123456789 ');
    const hs = pr.lines.map(hgt).sort((a, b) => a - b), hm = hs[hs.length >> 1] || 0, out = [];
    for (const l of names.lines) {
      const t = l.text.replace(/^[^A-Za-zÀ-ÿ"«]+/, '').trim(), p = pr.lines.find(p => Math.abs(mid(p) - mid(l)) < 12 * U && hgt(p) > hm * 0.75), price = p && digits(p.text); if (t.length < 3 || !price) continue;
      const name = findName(t); if (name) out.push({ name, rune: /^Rune /.test(name) ? findRune(name) : null, price });
    }
    return out;
  }
  async function readList(src, at) {
    if (at.cat) return readEncy(src, at);
    const { x, y, U, H } = at, k = 2.6 / U, top = y + 15 * U, h = Math.min(H - top, 628 * U), mid = l => (l.bbox.y0 + l.bbox.y1) / 2 / k;
    const names = await Reader.ocr(Reader.crop(src, x - 5 * U, top, 215 * U, h, k, true), 6), pr = await Reader.ocr(Reader.crop(src, x + 285 * U, top, 122 * U, h, k, true, true), 6, '0123456789 ');
    const out = [];
    for (const l of names.lines) {
      const t = l.text.replace(/^[^A-Za-zÀ-ÿ"«]+/, '').trim(); if (t.length < 3 || /^rune de (?!chasse)/i.test(t)) continue;
      const p = pr.lines.find(p => mid(p) - mid(l) > 2 * U && mid(p) - mid(l) < 19 * U), price = p && digits(p.text);
      if (!price) continue; const name = findName(t); if (name) out.push({ name, rune: /^Rune /.test(name) ? findRune(name) : null, price });
    }
    return out;
  }
  const cutter = (src, U) => (x, y, w, h, line, noY) => Reader.crop(src, x, y, w, h, 2.6 / U, line, noY);
  const cleanT = t => t.replace(/[^A-Za-zÀ-ÿ0-9'’" -]/g, '').trim();
  async function titleAt(src, U, x, y, w = 330) { return cleanT((await Reader.ocr(cutter(src, U)(x - 5 * U, y - 13 * U, w * U, 26 * U), 7)).text); }
  const wordsOf = (lines, z, dx = 0, dy = 0) => lines.map(l => ({ t: l.text.trim(), x: l.bbox.x0 / z + dx, y: (l.bbox.y0 + l.bbox.y1) / 2 / z + dy, words: l.words.map(w => ({ t: w.text, n: Reader.norm(w.text), x: w.bbox.x0 / z + dx, y: (w.bbox.y0 + w.bbox.y1) / 2 / z + dy })) }));
  const flatWords = L => L.flatMap(l => l.words.map((w, i) => ({ ...w, next: l.words[i + 1]?.n || '' })));

  // Panneau des offres, à partir de la position de « Lot ».
  async function readOffers(src, lot, U, H0) {
    const cut = cutter(src, U), top = lot.y + 14 * U, h = Math.min(H0 - top, 700 * U), k = 2.6 / U, mid = l => (l.bbox.y0 + l.bbox.y1) / 2 / k, out = { offers: [] };
    const lots = await Reader.ocr(cut(lot.x + 4 * U, top, 46 * U, h, true), 6, '01 '), pr = await Reader.ocr(cut(lot.x + 100 * U, top, 134 * U, h, true, true), 6, '0123456789 ');
    const g = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); g.canvas.width = 1; g.canvas.height = Math.ceil(h);
    g.drawImage(src, lot.x + 92 * U, top, 12 * U, h, 0, 0, 1, g.canvas.height); const px = g.getImageData(0, 0, 1, g.canvas.height).data;
    const hs = pr.lines.map(l => l.bbox.y1 - l.bbox.y0).sort((a, b) => a - b), hm = hs[hs.length >> 1] || 0;
    for (const l of pr.lines) {
      const y = mid(l), price = digits(l.text), m = lots.lines.find(o => Math.abs(mid(o) - y) < 12 * U), n = m && digits(m.text);
      if (!price || ![1, 10, 100, 1000].includes(n) || l.bbox.y1 - l.bbox.y0 < hm * 0.75) continue; // ligne coupée par le défilement
      const i = Math.round(y) * 4; out.offers.push({ lot: n, price, unit: price / n, y: Math.round(y / U), lum: px[i] + px[i + 1] + px[i + 2] });
    }
    const s = out.offers.map(o => o.lum).sort((a, b) => a - b), med = s[s.length >> 1]; out.hover = out.offers.findIndex(o => o.lum > med + 45);
    // Le nom est plus ou moins haut selon l'item : on garde la hauteur où on lit un item connu.
    for (const dy of [118, 136, 127, 145, 154, 109, 100, 172]) { const t = await titleAt(src, U, lot.x + 24 * U, lot.y - dy * U), n = t.length > 2 && !/^niv/i.test(t) && findName(t); if (n) { out.name = n; break; } }
    return out;
  }
  // Infobulle : titre « EFFETS » seul, fermée par le titre suivant (CONDITIONS, POIDS…).
  async function readTip(src, L, U) {
    const words = flatWords(L);
    for (const e of words.filter(w => /^EFFETS?$/.test(w.t) && !/^de?$/.test(w.next))) {
      const end = L.filter(l => l.y > e.y + 10 * U && Math.abs(l.x - e.x) < 16 * U && /^[A-ZÀ-Ü' ]{5,}/.test(l.t)).sort((a, b) => a.y - b.y)[0];
      const lv = words.filter(w => /^niveau/.test(w.n) && w.y < e.y && w.x > e.x && w.x - e.x < 160 * U).sort((a, b) => b.y - a.y)[0]; if (!lv) continue;
      const top = e.y + 16 * U, h = (end ? end.y - 14 * U : e.y + 420 * U) - top; if (h < 15 * U) continue;
      const r = await Reader.ocr(cutter(src, U)(e.x + 38 * U, top, 300 * U, h), 6), stats = [], bad = []; let range = false;
      for (const l of r.lines) {
        const m = (Reader.CHASSE.test(l.text) ? '1 Arme de chasse' : l.text.trim()).match(/(-?\d+)\s*(?:[àa]\s*(-?\d+))?\s*(%?)\s*([^\d]{2,})/); if (!m) { if (/[A-Za-z]{4}/.test(l.text)) bad.push(l.text.trim()); continue; }
        const key = Reader.matchStat(m[3] + m[4]); if (!key) { bad.push(l.text.trim()); continue; }
        if (m[2]) range = true; if (!stats.some(s => s.key === key)) stats.push({ key, val: +m[1], min: +m[1], max: +(m[2] ?? m[1]) });
      }
      if (!stats.length) continue;
      let name = ''; for (const dy of [20, 38, 29, 11]) { const t = await titleAt(src, U, lv.x, lv.y - dy * U, 260), n = t.length > 2 && !/^niv/i.test(t) && findName(t); if (n) { name = n; break; } }
      return { name, stats, range, bad };
    }
    return null;
  }
  // Lecture rapide pendant qu'on survole ou défile : le panneau connu et la zone d'à côté.
  async function quick(src, at, W0, H0) {
    const U = at.U, out = await readOffers(src, at, U, H0); if (!out.offers.length) return null; out.lotAt = at;
    const z = 1.3 / U; for (const x of [at.x + 340 * U, at.x - 480 * U]) {
      const x0 = Math.max(0, x), w = Math.min(W0 - x0, 470 * U + (x - x0)); if (w < 200 * U) continue;
      const c = document.createElement('canvas'); c.width = Math.round(w); c.height = H0; c.getContext('2d').drawImage(src, x0, 0, w, H0, 0, 0, c.width, H0);
      const { lines } = await Reader.ocr(Reader.screen(c, c.width, H0, z), 11); out.tip = await readTip(src, wordsOf(lines, z, x0), U); if (out.tip) break;
    }
    return out;
  }
  async function read(src, W0, H0) {
    const z = Math.max(1, Math.min(2, 3200 / W0)), full = await Reader.ocr(Reader.screen(src, W0, H0, z), 11), U = H0 / 1440, out = {};
    const L = wordsOf(full.lines, z), words = flatWords(L), cut = cutter(src, U), title = (x, y, w) => titleAt(src, U, x, y, w);
    const nom = words.find(w => w.n === 'nom' && words.some(p => /^niveau/.test(p.n) && Math.abs(p.y - w.y) < 9 * U && p.x - w.x > 150 * U && p.x - w.x < 290 * U));
    if (nom) { out.listAt = { x: nom.x, y: nom.y, U, H: H0, W: W0 }; out.list = await readList(src, out.listAt); }
    const row = w => words.filter(p => Math.abs(p.y - w.y) < 9 * U), enc = words.find(w => w.n === 'nom' && row(w).some(p => /^categorie/.test(p.n) && p.x > w.x + 300 * U));
    if (enc && !nom) { const r = row(enc), f = n => r.find(p => n.test(p.n))?.x; const c = f(/^categorie/), n = f(/^niveau/), p = f(/^prix/); if (n && p) { out.listAt = { x: enc.x, y: enc.y, U, H: H0, W: W0, cat: c, niv: n, prix: p }; out.list = await readList(src, out.listAt); } }
    // Panneau des offres : en-tête « Lot … Prix »
    const lot = words.find(w => w.n === 'lot' && words.some(p => p.n === 'prix' && Math.abs(p.y - w.y) < 9 * U && p.x - w.x > 150 * U && p.x - w.x < 290 * U));
    if (lot) { Object.assign(out, await readOffers(src, lot, U, H0)); out.lotAt = { x: lot.x, y: lot.y, U, W: W0, H: H0 }; }
    out.tip = await readTip(src, L, U) || undefined;
    // Cours du marché : onglets « 24 heures / 30 jours / 360 jours »
    const tab = L.find(l => /24\s*heures?/i.test(l.t) && /360/.test(l.t)) || L.find(l => /^24\s*heures?/i.test(l.t));
    if (tab) {
      const x = tab.words.find(w => /^24/.test(w.t))?.x ?? tab.x, y = tab.y, r = await Reader.ocr(cut(x + 505 * U, y - 13 * U, 575 * U, 26 * U, false, true), 7), t = r.text;
      const g = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); g.canvas.width = 210; g.canvas.height = 20; g.drawImage(src, x, y - 10 * U, 210 * U, 20 * U, 0, 0, 210, 20);
      const d = g.getImageData(0, 0, 210, 20).data, yellow = (a, b) => { let n = 0; for (let j = 0; j < 20; j++) for (let i = a; i < b; i++) { const q = (j * 210 + i) * 4; if (d[q] > 170 && d[q + 1] > 170 && d[q + 2] < 120) n++; } return n; };
      const c = [[1, yellow(0, 66)], [30, yellow(76, 133)], [360, yellow(144, 209)]].sort((a, b) => b[1] - a[1])[0];
      const med = t.match(/m.dian\D*([\d ]+)/i), avg = t.match(/moyen\D*([\d ]+)/i), sold = t.match(/([\d ]+)\s*art/i);
      if (med && sold && c[1] > 5) out.sales = { median: digits(med[1]), mean: digits(avg?.[1]), sold: digits(sold[1]), days: c[0] };
      out.salesName = await title(x + 116 * U, y - 126 * U, 500);
      // Jour survolé sur la courbe : date, prix, « N objets vendus »
      const o = words.find(w => /^objet/.test(w.n) && /^vendu/.test(w.next) && w.y > y), row = o && L.find(l => l.words.some(w => w.x === o.x) && Math.abs(l.y - o.y) < 6 * U);
      if (row) {
        const x0 = row.words.filter(w => w.x < o.x).map(w => w.x).sort((a, b) => a - b)[0] ?? o.x - 32 * U, rd = async (x, y, w) => (await Reader.ocr(cut(x, y - 13 * U, w * U, 26 * U, false, true), 7)).text;
        const sold = digits((await rd(x0 - 6 * U, o.y, 145)).split(/ob/i)[0]), price = digits(await rd(x0 - 6 * U, o.y - 26 * U, 120)), date = (await rd(x0 - 60 * U, o.y - 68 * U, 60)).match(/\d\d\/\d\d/)?.[0];
        if (date && sold != null && price) out.day = { date, price, sold };
      }
    }
    return out;
  }
  return { rankOffers, prune, estimate, suspects, groupName, findName, quick, mergeOffers, read, readList, findRune, assess, quality, same };
})();
if (typeof module !== "undefined") module.exports = Market;
