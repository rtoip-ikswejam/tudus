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
  return new Function(agg[0] + pz[0] + dr[0] + '\nreturn{drawPick,DRAW_SKIP,aAdd};')();
}
const mk = seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;

const P = load('test/index.html');
if (!P) { console.log('Brak bloku DRAW w test/index.html'); process.exit(1); }
const td = '2026-07-10';
const T = (id, extra = {}) => ({ id, area: 'a1', t: 'Zadanie ' + id, st: 'todo', rep: { k: 'none', days: [] }, ...extra });
const S = (tasks, extra = {}) => ({ tasks, log: [], pauses: [], areas: [{ id: 'a1' }, { id: 'a2' }], ...extra });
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
console.log(`\nWynik: ${pass} ok, ${fail} błędów`);
process.exit(fail ? 1 : 0);
