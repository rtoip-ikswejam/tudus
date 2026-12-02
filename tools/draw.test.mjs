// Testy losowania zadania na dziś (blok DRAW-BEGIN..DRAW-END w index.html), bez DOM.
// Uruchomienie:  node tools/draw.test.mjs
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
  const agg = g(/\/\* AGG-BEGIN[\s\S]*?\/\* AGG-END \*\//), pz = g(/\/\* PAUSE-BEGIN[\s\S]*?\/\* PAUSE-END \*\//), dr = g(/\/\* DRAW-BEGIN[\s\S]*?\/\* DRAW-END \*\//);
  if (!agg || !pz || !dr) return null;
  return new Function(agg[0] + pz[0] + dr[0] + '\nreturn{drawPick,drawPlan,drawBlocked,drawDays,drawWk,drawN,drawG,drawInit,DRAW_SKIP,aAdd,aDt};')();
}
const mk = seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;

const P = load('test/index.html');
if (!P) { console.log('Brak bloku DRAW w test/index.html'); process.exit(1); }
const td = '2026-07-10';
const T = (id, extra = {}) => ({ id, area: 'a1', t: 'Zadanie ' + id, st: 'todo', rep: { k: 'none', days: [] }, ...extra });
const ALL = [0, 1, 2, 3, 4, 5, 6];
const S = (tasks, extra = {}) => ({ tasks, log: [], pauses: [], areas: [{ id: 'a1', dy: ALL }, { id: 'a2', dy: ALL }], ...extra });
const ids = (s, n = 400, seed = 1) => { const r = mk(seed), got = new Set(); for (let i = 0; i < n; i++) { const t = P.drawPick(s, td, r); got.add(t ? t.id : null); } return [...got].sort(); };

console.log('\n=== losowanie zadania na dziś ===');
ok(P.drawPick(S([]), td) === null, 'pusta lista: brak losowania');
ok(P.drawPick(S([T('a', { st: 'prog', date: td })]), td) === null, 'zadania już w „Dzisiaj” nie są losowane');
ok(ids(S([T('a'), T('b'), T('c')])).join() === 'a,b,c', 'losuje spośród wszystkich kwalifikujących się (400 losowań dotyka każde)');
{
  const r = mk(9), s = S([T('a'), T('b'), T('c'), T('d')]), cnt = { a: 0, b: 0, c: 0, d: 0 };
  for (let i = 0; i < 4000; i++) cnt[P.drawPick(s, td, r).id]++;
  ok(Object.values(cnt).every(v => v > 800 && v < 1200), 'rozkład z grubsza równy', JSON.stringify(cnt));
}
// wykluczenia
ok(ids(S([T('a'), T('i', { st: 'idea' })])).join() === 'a', 'pomysły nie są losowane');
ok(ids(S([T('a'), T('s', { at: '2026-07-20' })])).join() === 'a', 'zadania z datą w przyszłości nie są losowane');
ok(ids(S([T('a'), T('n', { nd: 1 })])).join() === 'a', 'zadania oznaczone „nie losuj” (nd) nie są losowane');
ok(P.drawPick(S([T('n', { nd: 1 }), T('m', { nd: 1 })]), td, mk(1)) === null, 'same oznaczone: brak losowania');
ok(ids(S([T('a'), T('p', { pw: 'Tadeusz na zwolnieniu' })])).join() === 'a', 'zadania z powodem odłożenia (czekają na kogoś) nie są losowane');
ok(ids(S([T('a'), T('t', { rep: { k: 'daily', days: [] } }), T('x', { tpl: 't' })])).join() === 'a', 'zadania cykliczne i ich kopie nie są losowane');
ok(ids(S([T('a'), T('z', { st: 'arch' }), T('d', { st: 'done' }), T('c', { st: 'closed' })])).join() === 'a', 'archiwum, zrobione i zamknięte nie są losowane');
// niedawne odłożenie
{
  const lg = (id, date, k) => ({ id: 'l' + id + date, tid: id, date, res: 'fail', k });
  const s = S([T('a'), T('r1'), T('r3'), T('r4'), T('f1')], { log: [lg('r1', '2026-07-09', 'p'), lg('r3', '2026-07-07', 'p'), lg('r4', '2026-07-06', 'p'), lg('f1', '2026-07-09', 'f')] });
  const got = ids(s);
  ok(!got.includes('r1') && !got.includes('r3') && got.includes('r4') && got.includes('a'), 'odłożone w ciągu ostatnich 3 dni (do 07.07 włącznie) pomijane, starsze wracają', got.join());
  ok(got.includes('f1'), 'porażka (nie odłożenie) nie wyklucza z losowania');
}
// pauza listy
{
  const s = S([T('a', { area: 'a1' }), T('b', { area: 'a2' })], { pauses: [{ id: 'p', from: '2026-07-05', to: '2026-07-15', areas: ['a1'] }] });
  ok(ids(s).join() === 'b', 'lista z aktywną pauzą pomijana');
  const all = S([T('a')], { pauses: [{ id: 'p', from: '2026-07-05', to: '2026-07-15', areas: null }] });
  ok(P.drawPick(all, td) === null, 'pauza wszystkich list: brak losowania');
  const over = S([T('a')], { pauses: [{ id: 'p', from: '2026-06-01', to: '2026-07-01', areas: null }] });
  ok(P.drawPick(over, td) !== null, 'zakończona pauza nie blokuje');
}
// przełom miesiąca/roku dla okna 3 dni
{
  const s = S([T('r'), T('a')], { log: [{ id: 'l1', tid: 'r', date: '2026-12-30', res: 'fail', k: 'p' }] });
  const r = mk(2), got = new Set();
  for (let i = 0; i < 200; i++) got.add(P.drawPick(s, '2027-01-02', r).id);
  ok(!got.has('r'), 'okno 3 dni liczone przez przełom roku (30.12 → 02.01 jeszcze wyklucza)');
  const got2 = new Set(); for (let i = 0; i < 200; i++) got2.add(P.drawPick(s, '2027-01-03', r).id);
  ok(got2.has('r'), '03.01 zadanie odłożone 30.12 już wraca');
}
// wejście nie jest mutowane
{
  const s = S([T('a'), T('b')]), j = JSON.stringify(s); P.drawPick(s, td, mk(1)); ok(JSON.stringify(s) === j, 'drawPick nie zmienia danych');
}

// ---------- dni tygodnia per lista ----------
console.log('\n=== dni tygodnia per lista ===');
{
  const sat = '2026-07-11', fri = '2026-07-10', sun = '2026-07-12';
  const work = [{ id: 'a1', dy: ALL }, { id: 'a2', dy: [1, 2, 3, 4, 5] }];
  const s = S([T('p', { area: 'a1' }), T('z', { area: 'a2' })], { areas: work });
  const set = (day, n = 300) => { const r = mk(4), g = new Set(); for (let i = 0; i < n; i++) { const x = P.drawPick(s, day, r); g.add(x ? x.id : null); } return [...g].sort().join(); };
  ok(set(fri) === 'p,z', 'w piątek losują obie listy');
  ok(set(sat) === 'p' && set(sun) === 'p', 'w weekend tylko lista prywatna (zawodowa pominięta)');
  const only = S([T('z', { area: 'a2' })], { areas: work });
  ok(P.drawPick(only, sat, mk(1)) === null, 'w weekend, gdy czekają tylko zadania służbowe: brak losowania');
  ok(P.drawDays({ id: 'x' }).join() === '1,2,3,4,5' && P.drawDays(undefined).join() === '1,2,3,4,5' && P.drawDays({ dy: [] }).length === 0, 'domyślnie pon–pt; pusta lista dni = lista nie bierze udziału');
  ok(P.drawDays({ dy: [1, 9, -1, 'x', 3.5, 0] }).join() === '1,0', 'drawDays odrzuca niepoprawne dni');
  const def = { tasks: [T('a', { area: 'a1' })], log: [], pauses: [], areas: [{ id: 'a1' }] };
  ok(P.drawPick(def, sat, mk(1)) === null && P.drawPick(def, fri, mk(1)) !== null, 'domyślne ustawienie (bez dy): sobota nie, piątek tak');
}
// ---------- waga wieku ----------
console.log('\n=== starsze częściej ===');
{
  const r = mk(21), s = S([T('stare', { cr: '2026-04-10' }), T('nowe', { cr: td })]); let st = 0;
  for (let i = 0; i < 4000; i++) if (P.drawPick(s, td, r).id === 'stare') st++;
  ok(st > 3400 && st < 3800, 'zadanie sprzed 13 tygodni (waga 9) wybierane ok. 90% razy wobec świeżego', String(st));
  const old = S([T('prastare', { cr: '2025-07-01' }), T('nowe', { cr: td })]); let pr = 0; const r0 = mk(17);
  for (let i = 0; i < 4000; i++) if (P.drawPick(old, td, r0).id === 'prastare') pr++;
  ok(pr > 3400 && pr < 3800, 'waga ograniczona (9): rok czekania nie daje więcej niż ok. 90%', String(pr));
  const q = S([T('a', { cr: '2026-07-03' }), T('b', { cr: td })]); let a = 0; const r2 = mk(5);
  for (let i = 0; i < 4000; i++) if (P.drawPick(q, td, r2).id === 'a') a++;
  ok(a > 2300 && a < 2900, 'tydzień czekania: waga 2 wobec 1 (ok. 67%)', String(a));
  const u = S([T('x'), T('y')]); let x = 0; const r3 = mk(8); for (let i = 0; i < 4000; i++) if (P.drawPick(u, td, r3).id === 'x') x++;
  ok(x > 1800 && x < 2200, 'bez znacznika wieku wagi równe');
  const v = S([T('f', { cr: '2027-01-01' }), T('g', { cr: td })]); let f = 0; const r4 = mk(3); for (let i = 0; i < 2000; i++) if (P.drawPick(v, td, r4).id === 'f') f++;
  ok(f > 800 && f < 1200, 'data utworzenia z przyszłości nie daje przewagi');
}
// ---------- bezpiecznik zmęczenia (per lista) ----------
console.log('\n=== bezpiecznik zmęczenia ===');
{
  const pr = (i, area = 'a1') => T('p' + i + area, { st: 'prog', date: td, area });
  const A1 = (extra = {}) => ({ id: 'a1', dy: ALL, ...extra }), A2 = (extra = {}) => ({ id: 'a2', dy: ALL, ...extra });
  const bl = (tasks, a, s2 = {}) => P.drawBlocked(S(tasks, { areas: [a, A2()], ...s2 }), a);
  ok(!bl([pr(1), pr(2), pr(3), pr(4)], A1()) && bl([pr(1), pr(2), pr(3), pr(4), pr(5)], A1()), 'domyślnie 5: cztery jednorazowe czekają → losuje; pięć → blokada');
  ok(!bl([pr(1), pr(2), pr(3), pr(4), pr(5), pr(6)], A1({ dg: 0 })), 'dg=0: bez limitu');
  ok(bl([pr(1)], A1({ dg: 1 })) && !bl([], A1({ dg: 1 })), 'dg=1: jedno czekające blokuje');
  ok(!bl([pr(1), pr(2), pr(3), pr(4), pr(1, 'a2'), pr(2, 'a2')], A1()), 'zadania innej listy nie liczą się do bezpiecznika tej listy (4 + 2 u sąsiada, limit 5)');
  ok(bl([pr(1), pr(2), pr(3), pr(4), pr(5), pr(1, 'a2')], A1()), 'ale własne pięć blokuje');
  ok(!bl([pr(1), pr(2), pr(3), T('c', { st: 'prog', date: td, tpl: 'x' }), T('d', { st: 'todo' })], A1({ dg: 4 })), 'kopie cykliczne i „Do zrobienia” nie liczą się do limitu');
  { const tk = [pr(1), pr(2), pr(3), pr(1, 'a2'), pr(2, 'a2'), pr(3, 'a2')], s2 = S(tk, { areas: [A1({ dg: 3 }), A2({ dg: 4 })] });
    ok(P.drawBlocked(s2, s2.areas[0]) && !P.drawBlocked(s2, s2.areas[1]), 'limity są niezależne: lista z limitem 3 zablokowana, lista z limitem 4 (te same trzy zadania) nie'); }
  const a = A1();
  ok(P.drawG(a) === 5 && P.drawG({ dg: 99 }) === 30 && P.drawG({ dg: -4 }) === 0 && P.drawN(a) === 3 && P.drawN({ dn: 99 }) === 7 && P.drawN({ dn: 0 }) === 0 && P.drawN(undefined) === 3, 'wartości domyślne (3 losowania, bezpiecznik 5) i obcięcie do zakresu');
}
// ---------- plan tygodnia (per lista) ----------
console.log('\n=== plan tygodnia ===');
{
  const mon = '2026-07-06', wed = '2026-07-08', fri = '2026-07-10', sat = '2026-07-11', sun = '2026-07-12', nextMon = '2026-07-13';
  const L5 = (dn, extra = {}) => ({ id: 'a1', dy: [1, 2, 3, 4, 5], dn, ...extra });
  const mkS = a => ({ tasks: [], log: [], pauses: [], areas: [a] });
  const plan = (a, td, seed = 1) => P.drawPlan(mkS(a), a, td, mk(seed));
  const gap = d => d.slice(1).map((x, i) => Math.round((P.aDt(x) - P.aDt(d[i])) / 864e5));
  ok(P.drawWk(wed) === mon && P.drawWk(mon) === mon && P.drawWk(sun) === mon && P.drawWk(nextMon) === nextMon, 'początek tygodnia = poniedziałek (także dla niedzieli)');
  ok(plan(L5(3), mon).days.join() === [mon, wed, fri].join(), '3 losowania w tygodniu pon–pt: jedyny układ bez sąsiednich dni to pon, śr, pt');
  { let bad = ''; for (let seed = 1; seed <= 100; seed++) { const p = plan(L5(2), mon, seed); if (p.days.length !== 2 || gap(p.days)[0] < 2) bad = 'seed ' + seed + ' ' + p.days.join(); } ok(!bad, '2 losowania: zawsze dwa dni z odstępem co najmniej 2 dni', bad); }
  ok(plan(L5(7), mon).days.length === 5, 'dn=7, ale lista tylko pon–pt: najwyżej 5 dni losowania');
  ok(plan(L5(3), wed).days.join() === [wed, '2026-07-09', fri].join(), 'plan zaczęty w środę: tylko środa–piątek');
  ok(plan(L5(3), sat).days.length === 0, 'w sobotę przy liście pon–pt: w tym tygodniu nie ma już losowań');
  ok(plan({ id: 'a1', dy: [6, 0], dn: 2 }, mon).days.join() === [sat, sun].join(), 'lista tylko na weekend: losowania sobota i niedziela');
  ok(plan({ id: 'a1', dy: [], dn: 1 }, mon).days.length === 0, 'lista bez dni: brak losowań');
  ok(plan(L5(0), mon).days.length === 0, 'dn=0: lista nie losuje');
  ok(plan(L5(undefined), mon).days.length === 3, 'brak ustawienia = domyślnie 3 w tygodniu');
  { const a = L5(3), s = mkS(a), p1 = P.drawPlan(s, a, mon, mk(1)), p2 = P.drawPlan(s, a, wed, mk(99)); ok(p1 === p2 && p2.days.join() === [mon, wed, fri].join(), 'plan jest stały w tygodniu (kolejne wywołania go nie zmieniają)'); }
  { const a = L5(3), s = mkS(a); P.drawPlan(s, a, mon, mk(1)); a.dp.done = 1; a.dl = wed; a.dn = 2; const p = P.drawPlan(s, a, wed, mk(7));
    ok(p.done === 1 && p.days.length === 1 && p.days[0] > wed, 'zmiana ustawień w środku tygodnia: zostaje 2−1 losowań, od jutra (dzisiejsze już było)', JSON.stringify(p)); }
  { const a = L5(3), s = mkS(a); P.drawPlan(s, a, mon, mk(1)); a.dp.done = 2; const p = P.drawPlan(s, a, nextMon, mk(1)); ok(p.w === nextMon && p.done === 0 && p.days.length === 3, 'nowy tydzień zeruje licznik wykonanych losowań'); }
  { const a = L5(3), s = mkS(a); P.drawPlan(s, a, mon, mk(1)); a.dy = [1, 2, 3]; const p = P.drawPlan(s, a, mon, mk(2)); ok(p.days.length === 3 && p.days.every(d => ['2026-07-06', '2026-07-07', '2026-07-08'].includes(d)), 'zmiana dni listy przelicza plan'); }
  { // listy niezależne: osobne plany i osobne liczniki
    const a1 = L5(1), a2 = { id: 'a2', dy: [1, 2, 3, 4, 5, 6, 0], dn: 5 }, s = { tasks: [], log: [], pauses: [], areas: [a1, a2] };
    P.drawPlan(s, a1, mon, mk(1)); P.drawPlan(s, a2, mon, mk(1)); ok(a1.dp.days.length === 1 && a2.dp.days.length === 5 && a1.dp !== a2.dp, 'każda lista ma własny plan i własną liczbę losowań');
    a1.dp.done = 1; ok(!a2.dp.done, 'liczniki list są niezależne'); }
  { let bad = ''; for (let seed = 1; seed <= 200 && !bad; seed++) { const k = 1 + seed % 5, a = { id: 'a1', dy: [1, 2, 3, 4, 5, 6, 0], dn: k }, p = plan(a, mon, seed); if (p.days.length !== k || new Set(p.days).size !== k || p.days.some(d => d < mon || d > sun)) bad = 'seed ' + seed; } ok(!bad, 'losowe plany: właściwa liczba różnych dni w obrębie tygodnia', bad); }
  { const a = L5(3), s = mkS(a), j = JSON.stringify({ ...s, areas: [{ ...a, dp: undefined }] }); P.drawPlan(s, a, mon, mk(1)); const k = JSON.stringify({ ...s, areas: [{ ...a, dp: undefined }] }); ok(j === k, 'plan zmienia tylko pole dp listy'); }
}
// ---------- losowanie per lista ----------
console.log('\n=== losowanie niezależnie dla każdej listy ===');
{
  const s = S([T('p1', { area: 'a1' }), T('p2', { area: 'a1' }), T('z1', { area: 'a2' })]);
  const only = (id, n = 200) => { const r = mk(6), g = new Set(); for (let i = 0; i < n; i++) { const x = P.drawPick(s, td, r, id); g.add(x ? x.id : null); } return [...g].sort().join(); };
  ok(only('a1') === 'p1,p2' && only('a2') === 'z1', 'losowanie z listy bierze tylko jej zadania');
  ok(only('a3') === '', 'lista bez zadań: brak losowania');
  const all = (() => { const r = mk(6), g = new Set(); for (let i = 0; i < 300; i++) g.add(P.drawPick(s, td, r).id); return [...g].sort().join(); })();
  ok(all === 'p1,p2,z1', 'bez wskazania listy losuje ze wszystkich (zgodność wsteczna)');
}
// ---------- migracja ustawień globalnych (1.28 → per lista) ----------
console.log('\n=== migracja ===');
{
  const s = { areas: [{ id: 'a1' }, { id: 'a2', dn: 1 }], dn: 5, dg: 7, dp: { w: 'x' }, draw: { d: td, id: 'q' } };
  P.drawInit(s);
  ok(s.areas[0].dn === 5 && s.areas[0].dg === 7 && s.areas[1].dn === 1 && s.areas[1].dg === 7, 'zmienione globalne ustawienia kopiują się na listy bez własnych (własne zostają)');
  ok(!('dn' in s) && !('dg' in s) && !('dp' in s) && !('draw' in s), 'stare pola globalne usunięte');
  const j = JSON.stringify(s); P.drawInit(s); ok(JSON.stringify(s) === j, 'migracja idempotentna');
  const fresh = { areas: [{ id: 'a1' }] }; P.drawInit(fresh); ok(fresh.areas[0].dn === undefined && P.drawN(fresh.areas[0]) === 3 && P.drawG(fresh.areas[0]) === 5, 'bez zmienionych ustawień: domyślnie 3 losowania i bezpiecznik 5');
  ok(P.drawInit({}) && true, 'brak list nie przeszkadza');
}
console.log(`\nWynik: ${pass} ok, ${fail} błędów`);
process.exit(fail ? 1 : 0);
