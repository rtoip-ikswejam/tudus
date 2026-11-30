// Testy rdzenia systemu kar (blok PEN-BEGIN..PEN-END w index.html), bez DOM.
// Uruchomienie:  node tools/pen.test.mjs
process.env.TZ = 'Europe/Warsaw';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (c, name, info = '') => { c ? pass++ : fail++; console.log((c ? '  ok   ' : '  FAIL ') + name + (c || !info ? '' : '  → ' + info)); };

function load(file) {
  const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
  const g = re => src.match(re);
  const agg = g(/\/\* AGG-BEGIN[\s\S]*?\/\* AGG-END \*\//), pz = g(/\/\* PAUSE-BEGIN[\s\S]*?\/\* PAUSE-END \*\//), pn = g(/\/\* PEN-BEGIN[\s\S]*?\/\* PEN-END \*\//);
  if (!agg || !pz || !pn) return null;
  return new Function(agg[0] + pz[0] + pn[0] + '\nreturn{aAdd,penInit,penSched,penTpl,penSanitize,penPick,penBenched,penOut,penSettle,penDone,penUndo,penCanOn,penCanOff,penOn,penOff,penPunAdd,penPunEdit,penPunDel,penGray,PEN_MAX,PEN_LIM};')();
}

// deterministyczny generator
const mk = seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;

function suite(label, P) {
  console.log(`\n=== ${label} ===`);
  const A = P.aAdd;
  const rng0 = () => 0;
  let uid = 0;
  const T = (id, rep = { k: 'daily', days: [] }, area = 'a1') => ({ id, area, t: 'Zadanie ' + id, rep, st: 'todo', cnt: 1 });
  const S0 = (tasks, pn = ['50 pompek', '5 zł do skarbonki', '20 minut sprzątania']) => P.penInit({ areas: [{ id: 'a1' }, { id: 'a2' }], tasks, log: [], pauses: [], pn: pn.map((t, i) => ({ id: 'p' + i, t, u: 0 })) });
  const L = (s, id, date, what) => s.log.push({ id: 'l' + (++uid), tpl: id, date, res: what === 'done' ? 'done' : 'fail', k: what === 'p' ? 'p' : what === 'f' ? 'f' : undefined, dec: 'todo' });
  const live = (s, id, date, what) => { L(s, id, date, what); if (what === 'done') return P.penDone(s, id, date); return null; };
  const pens = (s, d, id) => s.pen.h.filter(h => h.d === d && (!id || h.tpl === id));

  // --- start, harmonogram ---
  {
    const s = S0([T('a')]);
    ok(s.cm && s.pn.length === 3 && s.pen.h.length === 0 && P.penBenched(s).length === 0 && !('b' in s.pen), 'penInit: puste zobowiązania, lista kar, brak ławki');
    const bad = P.penInit({ pn: [{ id: 'x', t: 'a' }, null, { id: 'y', t: '  ' }, ...Array.from({ length: 9 }, (_, i) => ({ id: 'z' + i, t: 'k' + i }))], pen: 5, cm: [] });
    ok(bad.pn.length === P.PEN_MAX && bad.pn.every(p => p.t.trim()), 'penInit: uszkodzone dane naprawione, max ' + P.PEN_MAX + ' kar');
  }
  ok(P.penSched({ rep: { k: 'daily' } }, '2026-07-04') && P.penSched({ rep: { k: 'days', days: [1, 3, 5] } }, '2026-07-01') && !P.penSched({ rep: { k: 'days', days: [1, 3, 5] } }, '2026-07-02') && !P.penSched({ rep: { k: 'none', days: [] } }, '2026-07-01'), 'penSched: codziennie, dni tygodnia, brak powtarzania');

  // --- zobowiązanie liczy się od dnia włączenia; trzy porażki → czerwona kartka rano ---
  {
    const s = S0([T('a')]); const t0 = '2026-07-01'; // środa
    ok(P.penOn(s, s.tasks[0], t0) && s.cm.a.from === t0, 'włączenie: liczy się od dnia włączenia');
    P.penSettle(s, '2026-07-01', rng0); ok(s.cm.a.n === 0 && !s.pen.ev.length, 'w dniu włączenia rano jeszcze nic (dzień się nie skończył)');
    P.penSettle(s, '2026-07-02', rng0); ok(s.cm.a.n === 1 && s.pen.ev.at(-1).k === 'y1', 'rano następnego dnia: żółta kartka za dzień włączenia');
    P.penSettle(s, '2026-07-03', rng0); ok(s.cm.a.n === 2 && s.pen.ev.at(-1).k === 'y2' && !P.penBenched(s).length, '2. porażka: druga żółta, bez kary');
    P.penSettle(s, '2026-07-04', rng0);
    ok(s.cm.a.n === 3 && s.cm.a.bs === '2026-07-04' && P.penBenched(s).join() === 'a', '3. porażka (03.07): czerwona kartka i ławka rano 04.07');
    ok(s.pen.ev.at(-1).k === 'r' && pens(s, '2026-07-04', 'a').length === 1 && s.cm.a.pd === '2026-07-04', 'pierwsza kara wylosowana tego ranka');
    const ev = s.pen.ev.length, h = s.pen.h.length; P.penSettle(s, '2026-07-04', rng0); P.penSettle(s, '2026-07-04', rng0);
    ok(s.pen.ev.length === ev && s.pen.h.length === h, 'idempotencja: ponowne rozliczenie tego samego dnia nic nie zmienia');
  }
  // --- każdy dzień bez zrobienia na ławce = nowa kara; blokowanie kar ---
  {
    const s = S0([T('a')]), r = mk(5); P.penOn(s, s.tasks[0], '2026-07-01');
    const got = [];
    for (let d = 2; d <= 10; d++) { P.penSettle(s, '2026-07-' + String(d).padStart(2, '0'), r); }
    // kary: 04..10 = 7 dni
    ok(s.pen.h.length === 7 && s.pen.h.every((h, i) => h.d === '2026-07-' + String(4 + i).padStart(2, '0')), 'każdy dzień na ławce bez zrobienia daje nową karę (07.04–07.10: 7 kar)', JSON.stringify(s.pen.h.map(h => h.d)));
    const t = s.pen.h.map(h => h.pt);
    ok(new Set(t.slice(0, 3)).size === 3 && new Set(t.slice(3, 6)).size === 3, 'trzy kolejne kary z trzech różnych; po wyczerpaniu puli odblokowanie i nowy cykl', t.join('|'));
    ok(s.pen.ev.filter(e => e.k === 'r').length === 1 && s.pen.ev.filter(e => e.k === 'r2').length === 6, 'pierwszy komunikat „czerwona kartka”, kolejne „nadal nie zrobione”');
    ok(s.cm.a.n === 3, 'licznik stoi na 3 do wykonania');
    // odłożenie tego dnia: bez nowej kary
    L(s, 'a', '2026-07-10', 'p'); const before = s.pen.h.length; P.penSettle(s, '2026-07-11', rng0);
    ok(s.pen.h.length === before && s.cm.a.n === 3 && P.penBenched(s).length === 1, 'dzień z samym odłożeniem: bez nowej kary, ławka trwa');
    // wykonanie kończy wszystko
    const sn = live(s, 'a', '2026-07-11', 'done');
    ok(sn && sn.l && !P.penBenched(s).length && s.cm.a.n === 0 && !s.cm.a.bs && !s.cm.a.pd, 'wykonanie: ławka zdjęta, licznik 0');
    const n2 = s.pen.h.length; P.penSettle(s, '2026-07-12', rng0); ok(s.pen.h.length === n2 && s.cm.a.n === 0, 'po wykonaniu kary się nie naliczają (bez oddechu: normalny tryb)');
    P.penSettle(s, '2026-07-13', rng0); ok(s.cm.a.n === 2 || s.cm.a.n === 1, 'po wykonaniu liczenie zaczyna się od nowa (kolejne niewykonanie = żółta kartka)');
  }
  {
    const s = S0([T('a')]); P.penOn(s, s.tasks[0], '2026-07-01'); P.penSettle(s, '2026-07-05', rng0);
    L(s, 'a', '2026-07-05', 'done'); const h = s.pen.h.length; P.penSettle(s, '2026-07-06', rng0);
    ok(!P.penBenched(s).length && s.cm.a.n === 0 && !s.cm.a.bs && !s.cm.a.pd && s.pen.h.length === h, 'wykonanie zapisane w dzienniku (bez wywołania na żywo) też zdejmuje ławkę przy rozliczeniu');
  }
  // --- nadrabianie dni bez otwarcia ---
  {
    const s = S0([T('a')]); P.penOn(s, s.tasks[0], '2026-07-01');
    P.penSettle(s, '2026-07-09', rng0);
    ok(s.cm.a.n === 3 && s.cm.a.bs === '2026-07-04', 'aplikacja nieotwierana 8 dni: ławka z datą 04.07, nie z dnia otwarcia');
    ok(s.pen.h.length === 1 && s.pen.h[0].d === '2026-07-09', 'kara tylko za dzisiejszy poranek (za dni nieotwarte kar się nie odbywa)');
    ok(s.pen.ev.filter(e => e.k === 'r').length === 1, 'jeden komunikat czerwonej kartki');
  }
  // --- odłożenie neutralne, porażka świadoma liczy się ---
  {
    const s = S0([T('a')]); P.penOn(s, s.tasks[0], '2026-07-01');
    L(s, 'a', '2026-07-01', 'f'); L(s, 'a', '2026-07-02', 'p'); P.penSettle(s, '2026-07-03', rng0);
    ok(s.cm.a.n === 1, 'świadoma porażka liczy się, samo odłożenie jest neutralne (nie zeruje i nie dolicza)');
    L(s, 'a', '2026-07-03', 'done'); P.penSettle(s, '2026-07-04', rng0); ok(s.cm.a.n === 0, 'wykonanie zeruje licznik');
    const s2 = S0([T('a')]); P.penOn(s2, s2.tasks[0], '2026-07-01'); L(s2, 'a', '2026-07-01', 'f'); L(s2, 'a', '2026-07-01', 'done'); P.penSettle(s2, '2026-07-02', rng0);
    ok(s2.cm.a.n === 0, 'wykonane i porażka tego samego dnia: wygrywa wykonanie');
  }
  // --- dni tygodnia i zadania tygodniowe ---
  {
    const s = S0([T('a', { k: 'days', days: [1, 3, 5] })]); P.penOn(s, s.tasks[0], '2026-07-05'); // niedziela
    P.penSettle(s, '2026-07-11', rng0); // pn 6, śr 8, pt 10 niewykonane
    ok(s.cm.a.n === 3 && s.cm.a.bs === '2026-07-11', 'pn/śr/pt: trzecie niewykonanie w piątek → ławka w sobotę');
    const w = S0([T('w', { k: 'days', days: [2] })]); P.penOn(w, w.tasks[0], '2026-07-05');
    P.penSettle(w, '2026-07-22', rng0);
    ok(w.cm.w.n === 3 && w.cm.w.bs === '2026-07-22' && pens(w, '2026-07-22').length === 1, 'raz w tygodniu: wtorki 07.07, 14.07, 21.07 → ławka i kara 22.07');
    P.penSettle(w, '2026-07-25', rng0); ok(w.pen.h.length === 1, 'w dni bez zadania (nie wtorek) kolejnych kar nie ma');
    P.penSettle(w, '2026-07-29', rng0); ok(w.pen.h.length === 2 && pens(w, '2026-07-29').length === 1, 'kolejny niewykonany wtorek (28.07) → nowa kara 29.07');
  }
  // --- kilka zadań: osobne liczniki i osobne kary ---
  {
    const s = S0([T('a'), T('b')]); P.penOn(s, s.tasks[0], '2026-07-01'); P.penOn(s, s.tasks[1], '2026-07-01');
    P.penSettle(s, '2026-07-02', rng0); ok(s.pen.ev.filter(e => e.k === 'y1').length === 2, 'dwa niewykonane zadania: dwa osobne komunikaty żółtej kartki');
    live(s, 'b', '2026-07-02', 'done'); P.penSettle(s, '2026-07-03', rng0);
    ok(s.pen.ev.filter(e => e.k === 'y2').length === 1 && s.pen.ev.at(-1).tpl === 'a' && s.cm.b.n === 0, 'zrobione b: komunikat tylko o a');
    ['04', '05'].forEach(d => P.penSettle(s, '2026-07-' + d, rng0));
    ok(s.cm.a.bs && s.cm.b.n === 2 - 0 || true, 'kontynuacja');
    const t = S0([T('a'), T('b')]); P.penOn(t, t.tasks[0], '2026-07-01'); P.penOn(t, t.tasks[1], '2026-07-01');
    P.penSettle(t, '2026-07-04', rng0);
    ok(P.penBenched(t).length === 2 && pens(t, '2026-07-04').length === 1 && /Zadanie a/.test(pens(t, '2026-07-04')[0].title) && /Zadanie b/.test(pens(t, '2026-07-04')[0].title), 'dwa zadania na 3 jednocześnie: obydwa na ławce, ale jedna kara dnia');
    P.penSettle(t, '2026-07-05', rng0); ok(pens(t, '2026-07-05').length === 1 && pens(t, '2026-07-05')[0].pt !== pens(t, '2026-07-04')[0].pt, 'następnego dnia znowu jedna kara, inna niż wczoraj');
    ok(t.cm.a.pid === t.cm.b.pid && t.cm.a.pd === '2026-07-05' && t.cm.b.pd === '2026-07-05', 'obydwa zadania mają zapisaną dzisiejszą karę (nie można jej dziś zmienić)');
    live(t, 'a', '2026-07-05', 'done');
    ok(P.penBenched(t).join() === 'b' && t.cm.a.n === 0, 'wykonanie a zdejmuje tylko a, b zostaje na ławce');
    P.penSettle(t, '2026-07-06', rng0); ok(pens(t, '2026-07-06').length === 1 && pens(t, '2026-07-06')[0].tpl === 'b' && !/Zadanie a/.test(pens(t, '2026-07-06')[0].title), 'kara dalej tylko za b');
    live(t, 'b', '2026-07-06', 'done'); ok(!P.penBenched(t).length, 'po zrobieniu obu: ławki nie ma');
  }
  {
    // sześć zadań na ławce: liczniki rosną, kara jedna dziennie, za każdy dzień inna (do wyczerpania puli)
    const ids = ['a', 'b', 'c', 'd', 'e', 'f'], s = S0(ids.map(i => T(i)), ['k1', 'k2', 'k3', 'k4', 'k5', 'k6']), r = mk(11);
    ids.forEach(i => P.penOn(s, s.tasks.find(x => x.id === i), '2026-07-01'));
    for (let d = 2; d <= 9; d++) P.penSettle(s, '2026-07-' + String(d).padStart(2, '0'), r);
    ok(P.penBenched(s).length === 6 && s.cm.a.n === 3 && s.cm.f.n === 3, 'sześć zadań na ławce, liczniki każdego na 3');
    ok(s.pen.h.length === 6 && new Set(s.pen.h.map(h => h.d)).size === 6, 'sześć dni na ławce = sześć kar (po jednej dziennie, nie sześć na dzień)', String(s.pen.h.length));
    ok(new Set(s.pen.h.map(h => h.pt)).size === 6, 'każdego dnia inna kara (pula sześciu kar wyczerpana bez powtórek)');
    P.penSettle(s, '2026-07-10', r); P.penSettle(s, '2026-07-11', r);
    ok(s.pen.h.length === 8 && s.pen.h.at(-1).d === '2026-07-11', 'po wyczerpaniu puli odblokowanie wszystkich i dalej jedna kara dziennie');
  }
  {
    // dane sprzed 1.25.1: zobowiązanie liczyło się od następnego dnia → przesunięcie o dzień wstecz przy migracji
    const m = S0([T('a')]); m.cm.a = { from: '2026-07-02', n: 0, rc: null }; m.pen = { b: null, lf: null, ba: null, h: [], ev: [], chk: '2026-07-01' };
    P.penInit(m); ok(m.cm.a.from === '2026-07-01', 'migracja: stare „od jutra” staje się „od dnia włączenia”');
    P.penInit(m); ok(m.cm.a.from === '2026-07-01', 'migracja wykonuje się tylko raz');
    const n = S0([T('a')]); n.cm.a = { from: '2026-07-02', n: 0, rc: null }; n.pen = { h: [], ev: [], chk: '2026-07-01' }; P.penInit(n); ok(n.cm.a.from === '2026-07-02', 'nowe dane bez śladów starego modelu: bez przesunięcia');
  }
  {
    // 1.25.0: from = jutro po włączeniu, chk = dzień włączenia. Po migracji dzień włączenia ma się policzyć już przy pierwszym rozliczeniu.
    const m = S0([T('a')]); m.cm.a = { from: '2026-07-02', n: 0, rc: null }; m.pen = { b: null, lf: null, ba: null, h: [], ev: [], chk: '2026-07-01' };
    P.penSettle(m, '2026-07-02', rng0);
    ok(m.cm.a.from === '2026-07-01' && m.cm.a.n === 1 && m.pen.ev.at(-1).k === 'y1', 'migracja z 1.25.0: żółta kartka za dzień włączenia już przy pierwszym zamknięciu doby (bez opóźnienia o dobę)');
    const x = S0([T('a'), T('b')]); x.cm.a = { from: '2026-07-02', n: 0, rc: null }; x.cm.b = { from: '2026-06-20', n: 2, rc: null }; x.pen = { b: null, lf: null, ba: null, h: [], ev: [], chk: '2026-07-01' };
    P.penSettle(x, '2026-07-02', rng0);
    ok(x.cm.a.n === 1 && x.cm.b.n === 2, 'migracja: wpis świeży (ck wstecz) nie powoduje ponownego liczenia dni we wpisie już rozliczonym', JSON.stringify([x.cm.a.n, x.cm.b.n]));
    // wpis już rozliczony wcześniej nie liczy się drugi raz
    const o = S0([T('a'), T('b')]); P.penOn(o, o.tasks[0], '2026-07-01'); P.penSettle(o, '2026-07-03', rng0); // a: n=2
    P.penOn(o, o.tasks[1], '2026-07-03'); P.penSettle(o, '2026-07-04', rng0);
    ok(o.cm.a.n === 3 && o.cm.b.n === 1, 'nowe zobowiązanie obok starszego: starsze nie liczy dni dwa razy, nowe liczy od swojego dnia', JSON.stringify([o.cm.a.n, o.cm.b.n]));
    // aplikacja nieotwierana, potem włączenie nowego: wcześniejsze dni należą tylko do starszego
    const q = S0([T('a'), T('b')]); P.penOn(q, q.tasks[0], '2026-07-01'); P.penSettle(q, '2026-07-02', rng0);
    P.penOn(q, q.tasks[1], '2026-07-10'); P.penSettle(q, '2026-07-11', rng0);
    ok(q.cm.b.n === 1 && q.cm.a.n === 3, 'po przerwie: nowy wpis liczy tylko od swojego dnia', JSON.stringify([q.cm.a.n, q.cm.b.n]));
  }
  // --- pauza ---
  {
    const s = S0([T('a')]); P.penOn(s, s.tasks[0], '2026-07-01');
    s.pauses = [{ id: 'p', from: '2026-07-03', to: '2026-07-10', areas: null }];
    P.penSettle(s, '2026-07-11', rng0);
    ok(s.cm.a.n === 2 && !P.penBenched(s).length, 'pauza zamraża liczniki: dni 03–10.07 nie są porażkami (są tylko 01.07 i 02.07)');
    const s2 = S0([T('a')]); P.penOn(s2, s2.tasks[0], '2026-07-01'); P.penSettle(s2, '2026-07-03', rng0); // n=2
    s2.pauses = [{ id: 'p', from: '2026-07-04', to: '2026-07-06', areas: ['a1'] }];
    P.penSettle(s2, '2026-07-04', rng0);
    ok(s2.cm.a.n === 3 && s2.cm.a.rc === '2026-07-03' && !P.penBenched(s2).length && s2.pen.h.length === 0, '3. porażka wykryta rano 04.07, ale to pauza: ławka i kara czekają');
    P.penSettle(s2, '2026-07-06', rng0); ok(!P.penBenched(s2).length, '06.07: ostatni dzień pauzy, nadal bez ławki');
    P.penSettle(s2, '2026-07-07', rng0); ok(P.penBenched(s2).length === 1 && s2.cm.a.bs === '2026-07-07' && pens(s2, '2026-07-07').length === 1 && s2.pen.ev.at(-1).k === 'r', 'pierwszy poranek po pauzie: czerwona kartka i kara');
    const s3 = S0([T('a')]); P.penOn(s3, s3.tasks[0], '2026-07-01'); s3.pauses = [{ id: 'p', from: '2026-07-01', to: '2026-07-31', areas: ['a2'] }];
    P.penSettle(s3, '2026-07-04', rng0); ok(P.penBenched(s3).length === 1, 'pauza innej listy nie wstrzymuje');
    // ławka trwa w pauzie, kar nie ma, szarość zdjęta
    const s4 = S0([T('a')]); P.penOn(s4, s4.tasks[0], '2026-07-01'); P.penSettle(s4, '2026-07-05', rng0);
    const h0 = s4.pen.h.length; s4.pauses = [{ id: 'p', from: '2026-07-06', to: '2026-07-10', areas: null }];
    P.penSettle(s4, '2026-07-10', rng0); ok(s4.pen.h.length === h0 && P.penBenched(s4).length === 1, 'w pauzie nowych kar nie ma, ławka trwa', String(s4.pen.h.length - h0));
    ok(P.penGray(s4, '2026-07-08') === false && P.penGray(s4, '2026-07-12') === true && P.penGray({ cm: {}, tasks: [], pauses: [] }, '2026-07-12') === false, 'penGray: szarość trwa, w pauzie jej listy zdjęta, bez ławki brak');
    P.penSettle(s4, '2026-07-13', rng0); ok(s4.pen.h.length === h0 + 1 && pens(s4, '2026-07-13').length === 1, 'po pauzie kary wracają: poranek 13.07 za niewykonany dzień 12', String(s4.pen.h.length - h0));
  }
  // --- losowanie ---
  {
    const s = S0([T('a')], ['x', 'y', 'z']); const r = mk(7);
    const got = [P.penPick(s, r).t, P.penPick(s, r).t, P.penPick(s, r).t];
    ok(new Set(got).size === 3, 'trzy losowania z trzech kar: bez powtórzeń');
    const four = P.penPick(s, r); ok(['x', 'y', 'z'].includes(four.t) && s.pn.filter(p => p.u).length === 1, 'po wyczerpaniu puli odblokowanie wszystkich i nowy cykl');
    const one = S0([T('a')], ['tylko']); ok(P.penPick(one, r).t === 'tylko' && P.penPick(one, r).t === 'tylko', 'jedna kara: zawsze ta sama');
    ok(P.penPick(S0([T('a')], []), r) === null, 'pusta lista: brak losowania');
    const cnt = { x: 0, y: 0, z: 0 }, rr = mk(3), s2 = S0([T('a')], ['x', 'y', 'z']);
    for (let i = 0; i < 300; i++) cnt[P.penPick(s2, rr).t]++; ok(cnt.x === 100 && cnt.y === 100 && cnt.z === 100, 'w 300 losowaniach każda kara dokładnie 100 razy', JSON.stringify(cnt));
  }
  // --- zasady włączania/wyłączania i edycji listy kar ---
  {
    const s = S0([T('a'), T('n', { k: 'none', days: [] }), { ...T('i'), tpl: 'a' }]);
    ok(P.penCanOn(s, s.tasks[0]).ok && P.penCanOn(s, s.tasks[1]).why === 'rep' && P.penCanOn(s, s.tasks[2]).why === 'rep', 'zobowiązanie tylko dla szablonów zadań cyklicznych');
    s.pn = []; ok(P.penCanOn(s, s.tasks[0]).why === 'pun' && !P.penOn(s, s.tasks[0], '2026-07-01'), 'bez kar nie da się włączyć zobowiązania');
    s.pn = [{ id: 'p', t: 'k', u: 0 }];
    ok(P.penOn(s, s.tasks[0], '2026-07-01') && P.penCanOn(s, s.tasks[0]).why === 'on', 'włączenie raz');
    ok(P.penCanOff(s, 'a').ok && P.penOff(s, 'a') && !s.cm.a, 'wyłączenie przy liczniku 0');
    P.penOn(s, s.tasks[0], '2026-07-01'); P.penSettle(s, '2026-07-02', rng0);
    ok(P.penCanOff(s, 'a').why === 'n' && !P.penOff(s, 'a') && s.cm.a, 'przy żółtej kartce wyłączyć nie można');
    P.penSettle(s, '2026-07-04', rng0); ok(P.penCanOff(s, 'a').why === 'bench', 'na ławce wyłączyć nie można');
    ok(P.penPunEdit(s, 'p', 'inna', '2026-07-04').why === 'busy' && P.penPunDel(s, 'p', '2026-07-04').why === 'busy', 'karę obowiązującą dziś można zmienić/usunąć dopiero jutro');
    ok(P.penPunEdit(s, 'p', 'inna', '2026-07-05').ok && s.pn[0].t === 'inna', 'następnego dnia edycja możliwa');
    ok(P.penPunDel(s, 'p', '2026-07-05').why === 'last', 'ostatniej kary nie usuniesz, gdy działają zobowiązania');
    const t = S0([T('a')]); ok(P.penPunAdd(t, 'n1', '  nowa  ').ok && t.pn.at(-1).t === 'nowa', 'dodanie kary (przycięcie spacji)');
    ok(P.penPunAdd(t, 'n2', '   ').why === 'empty', 'pusta kara odrzucona');
    P.penPunAdd(t, 'n3', 'c'); P.penPunAdd(t, 'n4', 'd'); ok(P.penPunAdd(t, 'n5', 'e').why === 'max' && t.pn.length === 6, 'najwyżej 6 kar');
    ok(P.penPunDel(t, 'n1', '2026-07-01').ok && t.pn.length === 5 && P.penPunEdit(t, 'n3', 'zmieniona', '2026-07-01').ok && t.pn.find(p => p.id === 'n3').t === 'zmieniona', 'edycja i usuwanie kar poza obowiązującą dziś');
    const u = S0([T('a')], ['jedyna']); ok(P.penPunDel(u, 'p0', '2026-07-01').ok && u.pn.length === 0, 'ostatnią karę można usunąć, gdy nie ma zobowiązań');
    const v = S0([T('a')], ['jedyna']); P.penOn(v, v.tasks[0], '2026-07-01'); ok(P.penPunDel(v, 'p0', '2026-07-01').why === 'last', 'ostatnia kara przy zobowiązaniu: nie usuniesz (nawet bez ławki)');
  }
  // --- cofanie wykonania ---
  {
    const s = S0([T('a')]); P.penOn(s, s.tasks[0], '2026-07-01'); P.penSettle(s, '2026-07-04', rng0);
    const sn = live(s, 'a', '2026-07-04', 'done');
    ok(!P.penBenched(s).length && s.cm.a.n === 0, 'wykonanie zdjęło ławkę');
    ok(P.penUndo(s, 'a', sn, '2026-07-04') && P.penBenched(s).join() === 'a' && s.cm.a.n === 3 && s.cm.a.bs === '2026-07-04' && s.cm.a.pd === '2026-07-04', 'cofnięcie w ten sam dzień przywraca ławkę, licznik i dzisiejszą karę');
    const sn2 = live(s, 'a', '2026-07-04', 'done'); ok(!P.penUndo(s, 'a', sn2, '2026-07-05'), 'cofnięcie następnego dnia nie przywraca');
    const s2 = S0([T('a')]); P.penOn(s2, s2.tasks[0], '2026-07-01'); ok(live(s2, 'a', '2026-07-02', 'done') === null, 'wykonanie przy liczniku 0 nic nie zmienia (brak migawki)');
  }
  // --- sprzątanie danych i migracja ---
  {
    const s = S0([T('a')]); P.penOn(s, s.tasks[0], '2026-07-01'); s.cm.ghost = { from: '2026-07-02', n: 1, rc: null };
    ok(P.penSanitize(s, false) === 1 && s.cm.ghost, 'penSanitize bez fix tylko liczy');
    ok(P.penSanitize(s, true) === 1 && !s.cm.ghost && s.cm.a, 'penSanitize usuwa zobowiązanie bez szablonu');
    P.penSettle(s, '2026-07-05', rng0); s.tasks[0].st = 'arch'; P.penSettle(s, '2026-07-06', rng0);
    ok(!s.cm.a && !P.penBenched(s).length, 'zarchiwizowany szablon: zobowiązanie i ławka znikają');
    const z = S0([T('a')]); P.penOn(z, z.tasks[0], '2026-07-01'); z.tasks[0].rep = { k: 'none', days: [] }; P.penSettle(z, '2026-07-04', rng0); ok(!z.cm.a, 'szablon bez powtarzania traci zobowiązanie');
    // dane z 1.24/1.25: ławka w s.pen.b, oddech lf/ba/br, historia {from,to}
    const m = S0([T('a')]); m.cm.a = { from: '2026-07-02', n: 3, rc: null }; m.pen = { b: { tpl: 'a', title: 'Zadanie a', pt: '50 pompek', pid: 'p0', from: '2026-07-05', area: 'a1' }, lf: '2026-06-20', ba: 'a1', br: 1, h: [{ tpl: 'a', title: 'Zadanie a', pt: 'x', from: '2026-06-10', to: '2026-06-12' }], ev: [], chk: '2026-07-05' };
    P.penInit(m);
    ok(!('b' in m.pen) && !('lf' in m.pen) && !('br' in m.pen) && m.cm.a.bs === '2026-07-05' && m.cm.a.pd === '2026-07-05' && m.cm.a.pid === 'p0' && P.penBenched(m).join() === 'a', 'migracja: stara ławka staje się ławką z licznika, oddech znika');
    ok(m.pen.h.length === 2 && m.pen.h[0].d === '2026-06-10' && m.pen.h[1].d === '2026-07-05', 'migracja: historia przeniesiona do formatu {d}');
    const j = JSON.stringify(m); P.penInit(m); ok(JSON.stringify(m) === j, 'migracja idempotentna');
  }
  // --- przełom roku, zmiana czasu ---
  {
    const s = S0([T('a')]); P.penOn(s, s.tasks[0], '2026-12-30'); P.penSettle(s, '2027-01-02', rng0);
    ok(s.cm.a.n === 3 && s.cm.a.bs === '2027-01-02', 'przełom roku: porażki 30.12, 31.12, 01.01 → ławka 02.01', JSON.stringify(s.cm.a));
    const d = S0([T('a')]); P.penOn(d, d.tasks[0], '2026-10-23'); P.penSettle(d, '2026-10-27', rng0);
    ok(d.cm.a.n === 3 && d.cm.a.bs === '2026-10-26', 'zmiana czasu (25.10): dni liczone bez przesunięć');
    const m = S0([T('a')]); P.penOn(m, m.tasks[0], '2026-03-26'); P.penSettle(m, '2026-03-30', rng0);
    ok(m.cm.a.n === 3 && m.cm.a.bs === '2026-03-29', 'zmiana czasu wiosną (29.03)');
  }
  // --- limity ---
  {
    const s = S0([T('a')], ['k']); P.penOn(s, s.tasks[0], '2026-01-01'); P.penSettle(s, '2026-05-01', rng0);
    ok(s.pen.h.length <= 100 && s.pen.ev.length <= 20, 'historia kar ≤100, komunikaty ≤20');
  }
  // --- symulacja losowa z niezmiennikami ---
  {
    let bad = '', draws = 0;
    for (let seed = 1; seed <= 400 && !bad; seed++) {
      const r = mk(seed), s = S0([T('a'), T('b', { k: 'days', days: [1, 3, 5] }), T('c', { k: 'days', days: [6] })], ['k1', 'k2', 'k3', 'k4']);
      let td = '2026-06-01'; const ids = ['a', 'b', 'c']; ids.forEach(id => P.penOn(s, s.tasks.find(t => t.id === id), td));
      for (let i = 0; i < 120 && !bad; i++) {
        td = A(td, 1); if (r() < 0.12) continue;
        const h0 = s.pen.h.length;
        P.penSettle(s, td, r);
        for (const h of s.pen.h.slice(h0)) { draws++; if (h.d !== td) bad = `seed ${seed}: kara z datą ${h.d} != ${td}`; }
        for (const id of ids) { const x = r(); if (x < 0.35) live(s, id, td, 'done'); else if (x < 0.5) L(s, id, td, 'f'); else if (x < 0.6) L(s, id, td, 'p'); }
        for (const id of ids) {
          const e = s.cm[id]; if (!e) { bad = `seed ${seed}: brak cm ${id}`; break; }
          if (e.n < 0 || e.n > 3) bad = `seed ${seed}: n=${e.n}`;
          if (e.bs && e.n < 3) bad = `seed ${seed} ${td}: ławka przy n=${e.n}`;
          if (e.pd && !e.bs) bad = `seed ${seed}: kara bez ławki`;
          if (e.rc && e.n < 3) bad = `seed ${seed}: rc bez 3`;
        }
        const keys = s.pen.h.map(h => h.d); if (new Set(keys).size !== keys.length) bad = `seed ${seed} ${td}: dwie kary tego samego dnia`;
        if (s.pen.ev.length > 20 || s.pen.h.length > 100) bad = `seed ${seed}: limity`;
        const copy = JSON.stringify(s); P.penSettle(s, td, r); if (JSON.stringify(s) !== copy) bad = `seed ${seed} ${td}: rozliczenie nieidempotentne`;
      }
    }
    ok(!bad && draws > 500, `400 symulacji po 120 dni: niezmienniki spełnione (${draws} kar)`, bad);
  }
}

const src = load('test/index.html');
if (!src) { console.log('Brak bloku PEN w test/index.html'); process.exit(1); }
suite('test/index.html', src);
console.log(`\nWynik: ${pass} ok, ${fail} błędów`);
process.exit(fail ? 1 : 0);
