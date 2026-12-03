// Test dymny Tudusia: uruchamia index.html (produkcję i /test/) w jsdom i sprawdza kluczowe zachowania.
// Uruchomienie:  cd tools && npm install && node smoke.mjs
import pkg from 'jsdom';
const { JSDOM, ResourceLoader, VirtualConsole } = pkg;
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ORIGIN = 'https://example.test';
const BASE = '/tudus/';

class Loader extends ResourceLoader {
  fetch(url) {
    const u = new URL(url);
    if (!u.pathname.startsWith(BASE)) return Promise.resolve(Buffer.from(''));
    const rel = decodeURIComponent(u.pathname.slice(BASE.length)) || 'index.html';
    const f = path.join(ROOT, rel.endsWith('/') ? rel + 'index.html' : rel);
    try { return Promise.resolve(fs.readFileSync(f)); } catch { return Promise.reject(new Error('404 ' + rel)); }
  }
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
const today = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };

export async function boot(sub, { ls = {}, failSet = [], failFetch = false } = {}) {
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => errors.push(String(e.message || e)));
  const file = path.join(ROOT, sub, 'index.html');
  const html = fs.readFileSync(file, 'utf8');
  const dom = new JSDOM(html, {
    url: ORIGIN + BASE + (sub ? sub + '/' : ''),
    runScripts: 'dangerously', resources: new Loader(), pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      for (const [k, v] of Object.entries(ls)) w.localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
      if (failSet.length) {
        const orig = w.Storage.prototype.setItem;
        w.Storage.prototype.setItem = function (k, v) {
          if (failSet.includes(k)) { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; }
          return orig.call(this, k, v);
        };
      }
      w.matchMedia = w.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
      w.scrollTo = () => {};
      w.fetch = u => {
        if (failFetch) return Promise.reject(new Error('offline'));
        const url = new URL(u, w.location.href), f = path.join(ROOT, decodeURIComponent(url.pathname.slice(BASE.length)));
        try { const txt = fs.readFileSync(f, 'utf8'); return Promise.resolve({ ok: true, json: () => Promise.resolve(JSON.parse(txt)), text: () => Promise.resolve(txt) }); }
        catch { return Promise.resolve({ ok: false }); }
      };
      w.URL.createObjectURL = () => 'blob:test'; w.URL.revokeObjectURL = () => {};
      const D = w.HTMLDialogElement.prototype;
      D.showModal = function () { this.setAttribute('open', ''); };
      D.close = function () { if (!this.hasAttribute('open')) return; this.removeAttribute('open'); this.dispatchEvent(new w.Event('close')); };
      w.addEventListener('error', e => errors.push('window.error: ' + (e.message || e.error)));
    },
  });
  await new Promise(r => dom.window.addEventListener('load', r));
  await sleep(1500);
  return { w: dom.window, d: dom.window.document, errors, ev: s => dom.window.eval(s) };
}

export const mkTask = (o) => ({ id: 't' + Math.random().toString(36).slice(2, 7), area: 'a1', t: 'Zad', d: '', time: '', rep: { k: 'none', days: [] }, imp: false, cnt: 1, exp: false, st: 'prog', date: today(), ...o });
export const mkState = (tasks, extra = {}) => ({ schema: 2, tasks, log: [], last: today(), reasons: [], areas: [{ id: 'a1', name: 'Prywatna', color: '#2a9d8f' }, { id: 'a2', name: 'Zawodowa', color: '#3976be' }], area: 'a1', dd: { on: false }, ...extra });

let pass = 0, fail = 0;
const ok = (c, name, info = '') => { c ? pass++ : fail++; console.log((c ? '  ok   ' : '  FAIL ') + name + (c || !info ? '' : '  → ' + info)); };
const click = (w, sel) => { const e = w.document.querySelector(sel); if (!e) throw new Error('brak elementu ' + sel); e.click(); };
const segText = d => [...d.querySelectorAll('.seg button')].map(b => b.textContent.trim());
const badges = d => [...d.querySelectorAll('#ab .ar')].map(b => b.textContent.trim());

const prodState = mkState([
  mkTask({ t: 'A', ord: 0 }), mkTask({ t: 'B', time: '09:00', ord: 1 }),
  mkTask({ t: 'C', ord: 2 }), mkTask({ t: 'D', time: '10:00', ord: 3 }),
  mkTask({ t: 'Inna lista', area: 'a2', ord: 0 }),
  mkTask({ t: 'Backlog 1', st: 'todo', po: 0 }), mkTask({ t: 'Backlog 2', st: 'todo', po: 1 }), mkTask({ t: 'Pomysł', st: 'idea', po: 0 }),
]);

console.log('\n[1] Produkcja startuje');
try {
  const a = await boot('', { ls: { 'kanban-lang': 'pl', 'kanban-v1': prodState } });
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
  ok(!!a.d.querySelector('.tabs'), 'interfejs się wyrenderował');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.message).split('\n')[0]); }

console.log('\n[2] Test startuje i nie odpala awaryjnego ekranu');
try {
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': prodState } });
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
  ok(a.w.__APP_ALIVE === true, 'aplikacja zgłosiła, że żyje');
  ok(!a.d.getElementById('__test_rescue'), 'brak ekranu awaryjnego');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.message).split('\n')[0]); }

console.log('\n[3] Kopia danych produkcyjnych przy pierwszym wejściu na /test/');
try {
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': prodState } });
  const t = a.w.localStorage.getItem('kanban-v1-test');
  ok(!!t, 'powstała baza testowa');
  ok(!!t && JSON.parse(t).tasks.length === prodState.tasks.length, 'baza testowa ma wszystkie zadania z produkcji');
  ok(!!a.w.localStorage.getItem('kanban-v1-test-meta'), 'zapisano datę kopii');
  ok(a.w.localStorage.getItem('kanban-v1') === JSON.stringify(prodState), 'produkcja nietknięta');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.message).split('\n')[0]); }

console.log('\n[4] Istniejące dane testowe nie są nadpisywane przy ponownym wejściu');
try {
  const own = mkState([mkTask({ t: 'Tylko w teście' })]);
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': prodState, 'kanban-v1-test': own } });
  ok(JSON.parse(a.w.localStorage.getItem('kanban-v1-test')).tasks[0].t === 'Tylko w teście', 'dane testowe zostały');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.message).split('\n')[0]); }

console.log('\n[5] Brak miejsca przy kopiowaniu: test nie udaje, że ma dane');
try {
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': prodState }, failSet: ['kanban-v1-test'] });
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
  const dlg = a.d.getElementById('dlg');
  ok(dlg && dlg.hasAttribute('open') && /skopiować|miejsca/i.test(dlg.textContent), 'użytkownik widzi komunikat o nieudanej kopii', dlg && dlg.textContent.slice(0, 80));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.message).split('\n')[0]); }

console.log('\n[6] Odświeżenie kopii z produkcji (Ustawienia testu)');
try {
  const own = mkState([mkTask({ t: 'Stare testowe' })]);
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': prodState, 'kanban-v1-test': own } });
  let reloaded = false; a.ev('reloadApp=()=>{window.__reloaded=true}');
  a.ev("tab='set';render()");
  const btn = a.d.querySelector('[data-a=refreshtest]');
  ok(!!btn, 'jest przycisk odświeżenia kopii');
  if (btn) {
    btn.click();                                   // pytanie o potwierdzenie
    ok(JSON.parse(a.w.localStorage.getItem('kanban-v1-test')).tasks[0].t === 'Stare testowe', 'bez potwierdzenia nic się nie zmienia');
    a.d.querySelector('#dlg [data-o="0"]').click();
    ok(JSON.parse(a.w.localStorage.getItem('kanban-v1-test')).tasks.length === prodState.tasks.length, 'po potwierdzeniu baza testowa = produkcja');
    ok(a.w.__reloaded === true, 'aplikacja się przeładowała');
  }
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.message).split('\n')[0]); }

console.log('\n[7] Liczniki w „Dzisiaj”');
try {
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': prodState } });
  a.ev("tab='prog';render()");
  let s = segText(a.d);
  ok(/Wszystkie zadania\s*4/.test(s[0]), '„Wszystkie zadania” pokazuje 4', s[0]);
  ok(/Z godziną\s*2/.test(s[1]), '„Z godziną” pokazuje 2', s[1]);
  click(a.w, '[data-id=time]'); s = segText(a.d);
  ok(/Wszystkie zadania\s*4/.test(s[0]) && /Z godziną\s*2/.test(s[1]), 'liczniki nie zmieniają się po przełączeniu filtra', s.join(' | '));
  ok(badges(a.d)[0].endsWith('4'), 'badge listy na górze liczy wszystkie otwarte (4), nie tylko z godziną', badges(a.d).join(' | '));
  const none = mkState([mkTask({ t: 'A', ord: 0 }), mkTask({ t: 'B', ord: 1 })]);
  const b = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': none } });
  const s2 = segText(b.d);
  ok(/Z godziną\s*0/.test(s2[1]), 'bez zadań z godziną licznik pokazuje 0', s2[1]);
  const emp = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': mkState([]) } });
  const s3 = segText(emp.d);
  ok(/Wszystkie zadania\s*0/.test(s3[0]) && /Z godziną\s*0/.test(s3[1]), 'pusty dzień: oba liczniki 0', s3.join(' | '));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.message).split('\n')[0]); }

console.log('\n[8] Liczniki w „Do zrobienia” (kontrola, że nadal działają)');
try {
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': prodState } });
  a.ev("tab='todo';render()");
  const s = segText(a.d);
  ok(/Zadania\s*2/.test(s[0]) && /Pomysły\s*1/.test(s[1]), 'Zadania 2, Pomysły 1', s.join(' | '));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.message).split('\n')[0]); }

console.log('\n[9] Kolejność zadań nie psuje się przy filtrze „Z godziną”');
try {
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': prodState } });
  a.ev("tab='prog';pfilter='time';render()");
  const order = () => JSON.parse(a.ev("JSON.stringify(S.tasks.filter(x=>x.st==='prog'&&x.area==='a1').sort((p,q)=>p.ord-q.ord).map(x=>x.t+':'+x.ord))"));
  ok(order().join() === 'A:0,B:1,C:2,D:3', 'stan wyjściowy', order().join());
  const dId = a.ev("S.tasks.find(x=>x.t==='D').id");
  a.ev(`A.top(S.tasks.find(x=>x.id==='${dId}'))`);
  const o = order();
  ok(o.map(x => x.split(':')[0]).join('') === 'ADBC', 'D przeszło przed B, reszta bez zmian (ADBC)', o.join());
  ok(new Set(o.map(x => x.split(':')[1])).size === 4, 'wartości kolejności są unikalne', o.join());
  a.ev(`A.dn(S.tasks.find(x=>x.t==='D'))`);
  const o2 = order();
  ok(o2.map(x => x.split(':')[0]).join('') === 'ABDC', '▼ przesuwa D za następne widoczne zadanie z godziną (ABDC)', o2.join());
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.message).split('\n')[0]); }

console.log('\n[10] Interfejs angielski: liczniki i teksty po angielsku');
try {
  const a = await boot('test', { ls: { 'kanban-lang': 'en', 'kanban-v1': prodState } });
  const s = segText(a.d);
  ok(/All tasks\s*4/.test(s[0]) && /With time\s*2/.test(s[1]), 'All tasks 4 | With time 2', s.join(' | '));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.message).split('\n')[0]); }

console.log('\n[11] Produkcja po promocji: start, liczniki i przejście do testu z Ustawień');
try {
  if (!fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').includes('gotest')) {
    console.log('  --   pominięto: katalog główny nie ma jeszcze launchera testu (to wersja sprzed promocji)');
  } else {
    const a = await boot('', { ls: { 'kanban-lang': 'pl', 'kanban-v1': prodState } });
    ok(a.errors.length === 0, 'produkcja startuje bez błędów', a.errors.join(' | '));
    ok(a.w.__IS_TEST === false && a.d.getElementById('test-badge').style.display === 'none', 'produkcja nie jest w trybie testowym (plakietka TEST ukryta)');
    const s = segText(a.d);
    ok(/Wszystkie zadania\s*4/.test(s[0]) && /Z godziną\s*2/.test(s[1]), 'liczniki w „Dzisiaj” działają w produkcji', s.join(' | '));
    a.ev("tab='set';render()");
    const g = a.d.querySelector('[data-a=gotest]');
    ok(!!g, 'w Ustawieniach jest przycisk przejścia na test');
    if (g) {
      // pierwsze wejście: tworzy kopię; nawigację (niezaimplementowaną w jsdom) pomijamy
      const before = a.w.localStorage.getItem('kanban-v1');
      g.click();
      ok(a.w.localStorage.getItem('kanban-v1-test') === before, 'kopia w bazie testowej jest identyczna z bieżącą produkcją');
      ok(a.w.localStorage.getItem('kanban-v1') === before, 'produkcja nietknięta przez kopiowanie');
    }
    const own = mkState([mkTask({ t: 'Moje testowe' })]);
    const b = await boot('', { ls: { 'kanban-lang': 'pl', 'kanban-v1': prodState, 'kanban-v1-test': own } });
    b.ev("tab='set';render()");
    b.d.querySelector('[data-a=gotest]').click();
    const dlg = b.d.getElementById('dlg');
    ok(dlg.hasAttribute('open') && dlg.querySelectorAll('[data-o]').length === 3, 'przy istniejących danych testowych pyta: nowa kopia / kontynuuj / anuluj');
    b.d.querySelector('#dlg [data-o="1"]').click();
    ok(JSON.parse(b.w.localStorage.getItem('kanban-v1-test')).tasks[0].t === 'Moje testowe', '„Kontynuuj” nie rusza danych testowych');
    b.ev("tab='set';render()"); b.d.querySelector('[data-a=gotest]').click(); b.d.querySelector('#dlg [data-o="0"]').click();
    ok(JSON.parse(b.w.localStorage.getItem('kanban-v1-test')).tasks.length === prodState.tasks.length, '„Nowa kopia” zastępuje dane testowe produkcyjnymi');
  }
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.message).split('\n')[0]); }

// ---------- agregacja ----------
const addD = n => { const d = new Date(); d.setDate(d.getDate() + n); return today.call(null, d); };
function oldState(extra = {}) {
  const tasks = [], log = [], id = (() => { let i = 0; return () => 'x' + (++i); })();
  for (let d = -200; d <= 0; d++) {
    const date = (() => { const x = new Date(); x.setDate(x.getDate() + d); const p = n => String(n).padStart(2, '0'); return x.getFullYear() + '-' + p(x.getMonth() + 1) + '-' + p(x.getDate()); })();
    for (let k = 0; k < 2; k++) { const t = mkTask({ id: id(), t: 'Jedn ' + k, st: 'done', date }); tasks.push(t); log.push({ id: id(), tid: t.id, area: 'a1', tpl: null, title: t.t, date, res: 'done', c: 2 }); }
    const r = mkTask({ id: id(), t: 'Cykl', tpl: 'tp', st: 'closed', date }); tasks.push(r);
    if (d % 3 === 0) log.push({ id: id(), tid: r.id, area: 'a1', tpl: 'tp', title: d % 2 ? 'Bieganie' : 'Czytanie', date, res: 'fail', k: d % 2 ? 'p' : 'f', c: d % 2 ? 0 : -1, reason: d % 9 === 0 ? null : (d % 2 ? 'r1' : 'r2'), dec: 'todo' });
    else log.push({ id: id(), tid: r.id, area: 'a1', tpl: 'tp', title: 'Cykl', date, res: 'done', c: 2 });
  }
  tasks.push(mkTask({ id: 'p1', t: 'Otwarte', st: 'prog', ord: 0 }), mkTask({ id: 'td1', t: 'Backlog', st: 'todo', po: 0 }));
  return mkState(tasks, { log, reasons: [{ id: 'r1', name: 'Brak czasu' }, { id: 'r2', name: 'Zapomniałem' }], ...extra });
}
const mainText = a => a.d.getElementById('main').textContent;
const snapStat = (a, per, open = null) => { a.ev(`tab='stat';per=${per};smore=null;open=${open ? "'" + open + "'" : 'null'};render()`); return mainText(a); };
const snapDone = a => { a.ev("tab='done';render()"); return mainText(a).split('Bez przyczyny: nieudane')[0]; };
const snapAll = a => ({ p4: snapStat(a, 4), p13: snapStat(a, 13), p52: snapStat(a, 52), r1: snapStat(a, 52, 'r1'), r2: snapStat(a, 52, 'r2'), un: snapStat(a, 52, '_'), done: snapDone(a) });
const lsLen = a => a.w.localStorage.getItem('kanban-v1-test').length;
const pick = (w, sel) => w.document.querySelector(sel);

console.log('\n[12] Porządkowanie z Ustawień: pierwszy raz, z kopią; statystyki bez zmian');
try {
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': oldState() } });
  ok(a.ev('S.schema===3&&S.keep===0&&typeof S.wk==="object"'), 'migracja: schemat 3, keep=0, wk={}');
  const nLog0 = a.ev('S.log.length'), nTask0 = a.ev('S.tasks.length'), sz0 = lsLen(a), before = snapAll(a), pend0 = a.ev('pend().filter(l=>l.date>=aMon(today(),AGG_PEND)).length'), pendAll = a.ev('pend().length');
  ok(pendAll > pend0 && pend0 > 0, `dane testowe mają porażki bez przyczyny: ${pendAll} razem, ${pend0} młodszych niż 8 tygodni`);
  ok(before.p13.includes('Brak czasu') && before.r1.includes('ostatnio'), 'statystyki przed porządkowaniem mają dane (przyczyny, daty)');
  a.ev("tab='set';render()");
  ok(/Przy 3 tygodniach szczegółów zamieniłbym \d+ wpisów/.test(mainText(a)), 'przed włączeniem Ustawienia podpowiadają, ile wpisów dałoby się zagregować');
  const sel = a.d.getElementById('keepsel'); ok(!!sel && sel.value === '0', 'jest wybór „Szczegóły z ostatnich” (domyślnie: bez porządkowania)');
  sel.value = '3'; sel.dispatchEvent(new a.w.Event('change', { bubbles: true }));
  const dlg = a.d.getElementById('dlg');
  ok(dlg.hasAttribute('open') && /Uporządkować dane\?/.test(dlg.textContent), 'wybór okna otwiera podgląd z potwierdzeniem');
  ok(/Zwolnisz ok\. \d+ KB/.test(dlg.textContent), 'podgląd podaje, ile zwolni', dlg.textContent.slice(0, 160));
  ok(!!a.d.getElementById('kb1') && !a.d.getElementById('kb0'), 'pierwszy raz: dostępne tylko „Zapisz kopię i uporządkuj”');
  ok(a.ev('S.keep') === 0 && a.ev('S.log.length') === nLog0, 'do czasu potwierdzenia nic się nie zmienia');
  a.d.getElementById('kb1').click();
  ok(a.ev('!!S.lastBackup'), 'przed porządkowaniem zapisano kopię zapasową');
  ok(a.ev('S.keep') === 3 && a.ev('!!S.cmp'), 'włączono keep=3 i zapisano podsumowanie');
  ok(a.ev('S.log.length') < nLog0 / 3 && a.ev('S.tasks.length') < nTask0 / 3, `log i zadania wyraźnie mniejsze (${nLog0}→${a.ev('S.log.length')}, ${nTask0}→${a.ev('S.tasks.length')})`);
  ok(lsLen(a) < sz0 / 3, `localStorage mniejszy (${Math.round(sz0 / 1024)} → ${Math.round(lsLen(a) / 1024)} KB)`);
  const after = snapAll(a);
  ok(a.ev("pend().length==="+pend0), `lista „Bez przyczyny”: zostają tylko porażki młodsze niż 8 tygodni (${pend0})`, String(a.ev('pend().length')));
  for (const k of Object.keys(before)) ok(before[k] === after[k], `widok „${k}” identyczny przed i po`, k);
  ok(a.ev("S.tasks.some(t=>t.id==='p1')&&S.tasks.some(t=>t.id==='td1')"), 'otwarte zadania i backlog nietknięte');
  a.ev("tab='set';render()");
  ok(/Ostatnie porządkowanie/.test(mainText(a)) && /tygodnie w statystykach \d+/.test(mainText(a)), 'Ustawienia pokazują podsumowanie ostatniego porządkowania i liczniki');
  const pr = JSON.parse(a.w.localStorage.getItem('kanban-v1-test'));
  ok(pr.keep === 3 && pr.wk && Object.keys(pr.wk).length > 0, 'zmiana zapisana w bazie testowej');
  ok(JSON.parse(a.w.localStorage.getItem('kanban-v1')).log.length === nLog0, 'baza produkcyjna nietknięta (porządkowanie tylko w teście)');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[13] Domyślnie nic się nie porządkuje (opt-in)');
try {
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': oldState({ last: '2000-01-01' }) } });
  ok(a.ev('S.keep') === 0 && a.ev('S.log.length') > 500 && Object.keys(a.ev('S.wk')).length === 0, 'start nowego dnia bez keep: dziennik i zadania bez zmian');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.message).split('\n')[0]); }

console.log('\n[14] Automat dzienny po włączeniu: bez pytań, bez zmian w statystykach');
try {
  const base = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': oldState({ last: '2000-01-01' }) } });
  const ref = snapAll(base);
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': oldState({ last: '2000-01-01', keep: 3, cmp: { at: 1, ent: 0, tasks: 0, saved: 0 } }) } });
  ok(a.ev('S.log.length') < 200 && a.ev('S.cmp.ent') > 0, 'nowy dzień przy keep=3: zagregowano automatycznie', 'log=' + a.ev('S.log.length'));
  ok(!a.d.getElementById('dlg').hasAttribute('open'), 'automat nie otwiera żadnych okien');
  const s = snapAll(a); for (const k of Object.keys(ref)) ok(ref[k] === s[k], `widok „${k}” po automacie identyczny z danymi bez porządkowania`, k);
  const again = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': JSON.stringify(JSON.parse(a.w.localStorage.getItem('kanban-v1-test'))) } });
  ok(again.ev('S.log.length') === a.ev('S.log.length'), 'ponowny start tego samego dnia nic nie zmienia');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[15] Anulowanie i kolejne zmiany okna');
try {
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': oldState() } });
  a.ev("tab='set';render()");
  let sel = a.d.getElementById('keepsel'); sel.value = '2'; sel.dispatchEvent(new a.w.Event('change', { bubbles: true }));
  a.d.getElementById('kx').click();
  ok(a.ev('S.keep') === 0 && a.ev('S.log.length') > 500, 'anulowanie: nic się nie zmienia');
  ok(a.d.getElementById('keepsel').value === '0', 'po anulowaniu wybór wraca do poprzedniej wartości');
  // włącz, potem zmień okno: drugi raz jest już opcja bez kopii
  sel = a.d.getElementById('keepsel'); sel.value = '4'; sel.dispatchEvent(new a.w.Event('change', { bubbles: true })); a.d.getElementById('kb1').click();
  const n4 = a.ev('S.log.length');
  sel = a.d.getElementById('keepsel'); sel.value = '2'; sel.dispatchEvent(new a.w.Event('change', { bubbles: true }));
  ok(!!a.d.getElementById('kb0') && !!a.d.getElementById('kb1'), 'przy kolejnej zmianie jest też „Uporządkuj bez kopii”');
  a.d.getElementById('kb0').click();
  ok(a.ev('S.keep') === 2 && a.ev('S.log.length') < n4, `zmniejszenie okna do 2 tygodni zagregowało więcej (${n4}→${a.ev('S.log.length')})`);
  sel = a.d.getElementById('keepsel'); sel.value = '0'; sel.dispatchEvent(new a.w.Event('change', { bubbles: true }));
  ok(a.ev('S.keep') === 0 && Object.keys(a.ev('S.wk')).length > 0, 'wyłączenie porządkowania zostawia już zagregowane statystyki');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[16] Usunięcie przyczyny po porządkowaniu: sumy bez zmian');
try {
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': oldState({ keep: 0 }) } });
  a.ev("tab='set';render()"); const sel = a.d.getElementById('keepsel'); sel.value = '3'; sel.dispatchEvent(new a.w.Event('change', { bubbles: true })); a.d.getElementById('kb1').click();
  const tot = () => +(/Porażki i odłożenia: (\d+)/.exec(snapStat(a, 52)) || [0, -1])[1];
  const t0 = tot(), r1 = a.ev("rs().find(q=>q.id==='r1').n");
  ok(t0 > 0 && r1 > 0, `po porządkowaniu licznik użyć przyczyny uwzględnia agregaty (r1=${r1})`);
  a.ev("A.rd(null,{dataset:{id:'r1'}})");
  ok(/Użyta: \d+/.test(a.d.getElementById('dlg').textContent), 'pytanie o usunięcie podaje liczbę użyć razem z agregatami');
  a.d.querySelector('#dlg [data-o="0"]').click();
  ok(tot() === t0, 'po usunięciu przyczyny suma porażek bez zmian', `${t0} → ${tot()}`);
  ok(a.ev("!aggReasonCounts(S).r1") && !snapStat(a, 52).includes('Brak czasu'), 'przyczyny nie ma już w statystykach, a jej wpisy są w „Bez wybranej przyczyny”');
  ok(a.ev('checkData(false).filter(x=>x.c.startsWith("wk-")).length') === 0, 'kontrola spójności nie widzi problemów w agregatach');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

// ---------- pauza ----------
const D = n => { const d = new Date(); d.setDate(d.getDate() + n); const p = x => String(x).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
const PZ = (from, to, areas = null, id = 'p1') => ({ id, from: D(from), to: D(to), areas });
const tpl = (id, area = 'a1', extra = {}) => mkTask({ id, area, t: 'Cykl ' + id, st: 'todo', rep: { k: 'daily', days: [] }, date: undefined, ...extra });
function rollState(pauses) {
  return mkState([
    tpl('tpl1'), tpl('tpl2', 'a2'),
    mkTask({ id: 'dated1', t: 'Z datą wczoraj', st: 'todo', at: D(-1), date: undefined }),
    mkTask({ id: 'dated2', t: 'Z datą dziś', st: 'todo', at: D(0), date: undefined }),
    mkTask({ id: 'exo', t: 'Wygasa jednorazowe', st: 'prog', exp: true, date: D(-1), ord: 0 }),
    mkTask({ id: 'exi', t: 'Wygasa z cyklu', st: 'prog', exp: true, tpl: 'tpl1', date: D(-1), ord: 1 }),
  ], { last: D(-1), coins: 10, pauses });
}
const S_ = (a, e) => a.ev(e);

console.log('\n[17] Bez pauzy (kontrola punktu odniesienia): wygasanie karze, cykliczne i zadania z datą wchodzą');
try {
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': rollState([]) } });
  ok(S_(a, "S.log.filter(l=>l.tid==='exo'&&l.res==='fail').length") === 1 && S_(a, "S.log.filter(l=>l.tid==='exi'&&l.res==='fail').length") === 1, 'wygasłe zadania zostały zapisane jako porażki');
  ok(S_(a, 'S.coins') < 10, 'monety zostały odjęte', String(S_(a, 'S.coins')));
  ok(S_(a, "S.tasks.some(t=>t.tpl==='tpl1'&&t.st==='prog'&&t.date===today())") && S_(a, "S.tasks.some(t=>t.tpl==='tpl2'&&t.st==='prog')"), 'zadania cykliczne dodały się do Dzisiaj (obie listy)');
  ok(S_(a, "S.tasks.find(t=>t.id==='dated1').st") === 'prog' && S_(a, "S.tasks.find(t=>t.id==='dated2').st") === 'prog', 'zadania z datą weszły do Dzisiaj');
  ok(S_(a, "!S.tasks.find(t=>t.id==='dated1').late"), 'bez pauzy brak oznaczenia „po terminie” (zachowanie jak dotąd)');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[18] W pauzie (wszystkie listy): nic nie wchodzi, nic nie karze');
try {
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': rollState([PZ(-3, 3)]) } });
  ok(S_(a, "S.tasks.filter(t=>t.tpl==='tpl1'&&t.date===today()).length") === 0 && S_(a, "S.tasks.filter(t=>t.tpl==='tpl2'&&t.st==='prog').length") === 0, 'zadania cykliczne nie dodały się');
  ok(S_(a, "S.tasks.find(t=>t.id==='dated1').st") === 'todo' && S_(a, "S.tasks.find(t=>t.id==='dated2').st") === 'todo', 'zadania z datą zostały w „Do zrobienia”');
  ok(S_(a, 'S.log.length') === 0 && S_(a, 'S.coins') === 10, 'żadnych porażek ani utraty monet');
  ok(S_(a, "S.tasks.find(t=>t.id==='exo').st") === 'prog' && S_(a, "S.tasks.find(t=>t.id==='exo').date") === D(0), 'wygasające zadanie jednorazowe przeniesione na dziś');
  ok(S_(a, "S.tasks.find(t=>t.id==='exi').st") === 'closed', 'dzienna kopia zadania cyklicznego zniknęła bez kary');
  a.ev("tab='prog';render()");
  ok(/Pauza do/.test(mainText(a)) && !!a.d.querySelector('[data-a=pzend]'), 'na ekranie „Dzisiaj” jest baner pauzy z przyciskiem „Zakończ teraz”');
  ok(!S_(a, "document.getElementById('dlg').hasAttribute('open')"), 'brak okna „Tracisz monety” po starcie');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[19] Po zakończeniu pauzy: zadania z datą z pauzy wpadają do Dzisiaj jako „po terminie”');
try {
  const st = rollState([PZ(-4, -1)]); st.tasks.push(mkTask({ id: 'old', t: 'Sprzed pauzy', st: 'todo', at: D(-6), date: undefined }), mkTask({ id: 'dated0', t: 'Z datą w pauzie', st: 'todo', at: D(-2), date: undefined }));
  st.last = D(-1);
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': st } });
  ok(S_(a, "S.tasks.find(t=>t.id==='dated1').st") === 'prog' && S_(a, "S.tasks.find(t=>t.id==='dated0').st") === 'prog', 'oba zadania z datą z okresu pauzy są w Dzisiaj');
  ok(S_(a, "S.tasks.find(t=>t.id==='dated1').late") === D(-1) && S_(a, "S.tasks.find(t=>t.id==='dated0').late") === D(-2), 'mają zapisaną pierwotną datę (late)');
  ok(S_(a, "!S.tasks.find(t=>t.id==='old').late") && S_(a, "S.tasks.find(t=>t.id==='old').st") === 'prog', 'zadanie z datą sprzed pauzy wchodzi normalnie, bez oznaczenia');
  ok(S_(a, "S.tasks.find(t=>t.id==='dated2').st") === 'prog' && S_(a, "!S.tasks.find(t=>t.id==='dated2').late"), 'zadanie z datą na dziś wchodzi normalnie');
  ok(S_(a, "S.tasks.some(t=>t.tpl==='tpl1'&&t.st==='prog'&&t.date===today())"), 'zadania cykliczne znów się dodają');
  a.ev("tab='prog';render()");
  const tags = [...a.d.querySelectorAll('#main .tm.late')].map(x => x.textContent);
  ok(tags.length === 2 && tags.every(x => /po terminie/.test(x)), 'w Dzisiaj widać dwa znaczniki „po terminie”', tags.join(' | '));
  const order = a.ev("prog().map(x=>x.id).join()");
  ok(/^(dated0|dated1),(dated0|dated1)/.test(order), 'zadania po terminie są na górze listy', order);
  ok(!/Pauza do/.test(mainText(a)), 'baner pauzy zniknął po jej końcu');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[20] „Zakończ teraz” w trakcie pauzy: wszystko wraca jeszcze dziś');
try {
  const st = rollState([PZ(-3, 5)]); st.last = D(0);
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': st } });
  ok(S_(a, "S.tasks.find(t=>t.id==='dated1').st") === 'todo', 'przed zakończeniem: zadanie z datą wstrzymane');
  a.ev("A.pzend(null,{dataset:{id:'p1'}})");
  ok(/Zakończyć pauzę teraz/.test(a.d.getElementById('dlg').textContent), 'jest pytanie o potwierdzenie');
  ok(S_(a, "S.tasks.find(t=>t.id==='dated1').st") === 'todo', 'bez potwierdzenia nic się nie zmienia');
  a.d.querySelector('#dlg [data-o="0"]').click();
  ok(S_(a, "S.tasks.find(t=>t.id==='dated1').st") === 'prog' && S_(a, "S.tasks.find(t=>t.id==='dated1').late") === D(-1), 'zadanie z datą z pauzy weszło od razu, jako „po terminie”');
  ok(S_(a, "S.tasks.some(t=>t.tpl==='tpl1'&&t.st==='prog'&&t.date===today())"), 'zadanie cykliczne dodało się jeszcze dziś');
  ok(S_(a, "S.pauses[0].to") === D(-1), 'pauza kończy się wczoraj (dziś już nie obowiązuje)');
  a.ev("A.pzend(null,{dataset:{id:'p1'}})"); // już zakończona: nic nie psuje
  ok(!a.errors.some(e => /pzend|TypeError/.test(e)), 'ponowne zakończenie nie rzuca błędu');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[21] Pauza tylko dla jednej listy');
try {
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': rollState([PZ(-1, 4, ['a2'])]) } });
  ok(S_(a, "S.tasks.some(t=>t.tpl==='tpl1'&&t.st==='prog'&&t.date===today())"), 'lista a1 (bez pauzy): cykliczne dodane');
  ok(S_(a, "S.tasks.filter(t=>t.tpl==='tpl2'&&t.st==='prog').length") === 0, 'lista a2 (w pauzie): cykliczne wstrzymane');
  a.ev("tab='prog';render()"); ok(!/Pauza do/.test(mainText(a)), 'na liście a1 nie ma banera');
  a.ev("S.area='a2';tab='prog';render()"); ok(/Pauza do/.test(mainText(a)), 'na liście a2 jest baner');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[22] Planowanie pauzy z Ustawień i przegląd zadań z datą');
try {
  const mk = () => mkState([
    mkTask({ id: 'k1', t: 'Zmień mi datę', st: 'todo', at: D(2), date: undefined }), mkTask({ id: 'k2', t: 'Zarchiwizuj mnie', st: 'todo', at: D(3), date: undefined }),
    mkTask({ id: 'k3', t: 'Usuń mi datę', st: 'todo', at: D(4), date: undefined }), mkTask({ id: 'k4', t: 'Zostaw mnie', st: 'todo', at: D(5), date: undefined }),
    mkTask({ id: 'k5', t: 'Po pauzie', st: 'todo', at: D(12), date: undefined }), mkTask({ id: 'k6', t: 'Inna lista', area: 'a2', st: 'todo', at: D(3), date: undefined }),
  ]);
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': mk() } });
  a.ev("tab='set';render()");
  ok(/Pauza/.test(mainText(a)) && !!a.d.querySelector('[data-a=pznew]'), 'w Ustawieniach jest sekcja Pauza');
  a.d.querySelector('[data-a=pznew]').click();
  const dlg = a.d.getElementById('dlg');
  ok(dlg.hasAttribute('open') && !!a.d.getElementById('pzf') && a.d.querySelectorAll('.pza').length === 2, 'formularz: daty i lista checkboxów dla obu list');
  // walidacja
  a.d.getElementById('pzt').value = D(-1); a.d.getElementById('pzg').click();
  ok(/nie może być wcześniejsza/.test(a.d.getElementById('pze').textContent) && S_(a, 'S.pauses.length') === 0, 'data końca przed początkiem: komunikat i brak zapisu');
  a.d.getElementById('pzt').value = D(6); a.d.querySelectorAll('.pza').forEach(c => { c.checked = false; }); a.d.getElementById('pzg').click();
  ok(/co najmniej jedną listę/.test(a.d.getElementById('pze').textContent) && S_(a, 'S.pauses.length') === 0, 'brak wybranej listy: komunikat i brak zapisu');
  a.d.querySelectorAll('.pza').forEach(c => { c.checked = true; }); a.d.getElementById('pzg').click();
  ok(S_(a, 'S.pauses.length') === 1 && S_(a, 'S.pauses[0].areas') === null && S_(a, 'S.pauses[0].to') === D(6), 'pauza zapisana (wszystkie listy => areas=null)');
  ok(/Zadania z datą w czasie pauzy \(5\)/.test(a.d.getElementById('dlg').textContent), 'przegląd pokazuje 5 zadań z datą w okresie (k1–k4 i k6; k5 poza zakresem)', a.d.getElementById('dlg').textContent.slice(0, 90));
  const ids = ['k1', 'k2', 'k3', 'k4', 'k6'];
  const rows = [...a.d.querySelectorAll('#dlg select')];
  ok(rows.length === 5 && rows.every(s => s.value === 'keep'), 'domyślnie każde zadanie: „Zostaw”');
  const setSel = (i, v) => { rows[i].value = v; rows[i].dispatchEvent(new a.w.Event('change', { bubbles: true })); };
  setSel(0, 'date'); ok(a.d.getElementById('hd0').style.display !== 'none', 'wybór „Zmień datę” pokazuje pole daty');
  a.d.getElementById('hd0').value = D(9); setSel(1, 'arch'); setSel(2, 'none');
  a.d.getElementById('hg').click();
  const g = id => a.ev(`(()=>{const t=S.tasks.find(x=>x.id==='${id}');return JSON.stringify({st:t.st,at:t.at||null})})()`);
  ok(g('k1') === JSON.stringify({ st: 'todo', at: D(9) }), 'zmiana daty: nowa data zapisana');
  ok(JSON.parse(g('k2')).st === 'arch', 'anulowanie: zadanie w archiwum');
  ok(g('k3') === JSON.stringify({ st: 'todo', at: null }), 'usunięcie daty: zostaje w „Do zrobienia” bez terminu');
  ok(g('k4') === JSON.stringify({ st: 'todo', at: D(5) }) && g('k5') === JSON.stringify({ st: 'todo', at: D(12) }) && JSON.parse(g('k6')).at === D(3), 'zostaw / poza zakresem / inna lista: bez zmian (k6 też „zostaw”)');
  // pauza już trwa (od dziś): zmiana zakresu pokazuje tylko nowo objęte zadania
  a.ev("tab='set';render()");
  a.d.querySelector('[data-a=pzedit]').click();
  ok(a.d.getElementById('pzf').disabled, 'rozpoczęta pauza: pole „Od” zablokowane');
  a.d.getElementById('pzt').value = D(13); a.d.getElementById('pzg').click();
  const ext = a.d.getElementById('dlg').textContent;
  ok(/Zadania z datą w czasie pauzy \(2\)/.test(ext) && /Po pauzie/.test(ext) && /Zmień mi datę/.test(ext) && !/Zostaw mnie/.test(ext), 'wydłużenie pauzy: przegląd tylko nowo objętych (k5 i przesunięte na D+9 k1), bez wcześniej przejrzanych', ext.slice(0, 120));
  a.d.getElementById('hg').click();
  // pauza tylko dla jednej listy
  const b = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': mk() } });
  b.ev("tab='set';render()"); b.d.querySelector('[data-a=pznew]').click();
  b.d.getElementById('pzt').value = D(6); b.d.querySelectorAll('.pza')[1].checked = false; b.d.getElementById('pzg').click();
  ok(JSON.stringify(b.ev('S.pauses[0].areas')) === '["a1"]', 'odznaczenie listy: pauza tylko dla pierwszej');
  ok(/Zadania z datą w czasie pauzy \(4\)/.test(b.d.getElementById('dlg').textContent), 'przegląd obejmuje tylko zadania z wybranej listy (k1–k4)');
  b.d.getElementById('hg').click();
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[23] Zaplanowana pauza w przyszłości, usuwanie, porządki w danych');
try {
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': rollState([PZ(5, 9)]) } });
  ok(S_(a, "S.tasks.some(t=>t.tpl==='tpl1'&&t.st==='prog')"), 'pauza w przyszłości nic dziś nie wstrzymuje');
  a.ev("tab='set';render()");
  ok(!!a.d.querySelector('[data-a=pzdel]') && !a.d.querySelector('[data-a=pzend]'), 'przyszła pauza ma „Usuń”, a nie „Zakończ teraz”');
  a.d.querySelector('[data-a=pzdel]').click(); ok(S_(a, 'S.pauses.length') === 0, 'usunięcie przyszłej pauzy działa');
  a.ev("S.pauses=[{id:'bad',from:'x',to:'y',areas:null},{id:'ok',from:'2026-01-01',to:'2026-01-05',areas:['a1','zz']},{id:'emp',from:'2026-01-01',to:'2026-01-05',areas:['zz']}]");
  ok(a.ev("checkData(false).some(x=>x.c==='pauses'&&x.n===3)"), 'kontrola spójności wykrywa 3 uszkodzone pauzy');
  a.ev('checkData(true)');
  ok(a.ev('S.pauses.length') === 1 && JSON.stringify(a.ev('S.pauses[0].areas')) === '["a1"]', 'naprawa usuwa uszkodzone i czyści nieistniejące listy');
  a.ev("S.pauses=[{id:'pa',from:'2026-01-01',to:'2026-01-05',areas:['a2']},{id:'pb',from:'2026-02-01',to:'2026-02-05',areas:null}]");
  a.ev("S.areas.push({id:'a3',name:'Trzecia',color:'#000'});S.pauses[0].areas=['a2','a3']");
  a.ev("A.adel(null,{dataset:{id:'a3'}})"); a.d.getElementById('ad').click();
  ok(JSON.stringify(a.ev("S.pauses.find(p=>p.id==='pa').areas")) === '["a2"]' && a.ev("S.pauses.some(p=>p.id==='pb'&&p.areas===null)"), 'usunięcie listy czyści ją z pauz, a pauza „wszystkie” zostaje');
  const old = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': { ...mkState([]), schema: 2 } } });
  ok(Array.isArray(old.ev('S.pauses')) && old.ev('S.pauses.length') === 0, 'migracja: starszy zapis dostaje pustą listę pauz');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[24] „Zrobione”: tydzień z pauzą jest oznaczony, a porównanie wyłączone');
try {
  const log = [];
  for (let d = -20; d <= 0; d++) log.push({ id: 'l' + d, tid: 'x' + d, area: 'a1', tpl: null, title: 'Z' + d, date: D(d), res: 'done', c: 2 });
  const base = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': mkState([], { log }) } });
  base.ev("tab='done';render()");
  ok(!/stroke-dasharray/.test(base.d.getElementById('main').innerHTML) && /względem tych samych dni/.test(mainText(base)), 'bez pauzy: zwykłe słupki i porównanie z zeszłym tygodniem');
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': mkState([], { log, pauses: [PZ(-9, -8)] }) } });
  a.ev("tab='done';render()");
  const html = a.d.getElementById('main').innerHTML;
  ok((html.match(/stroke-dasharray/g) || []).length >= 1, 'tydzień z pauzą ma przerywany słupek');
  ok(/Przerywany słupek/.test(mainText(a)), 'jest legenda do przerywanego słupka');
  const w = a.ev("(()=>{const w=[];for(let o=7;o>=0;o--)w.push(cnt(o,o===0));return JSON.stringify(w)})()"), w0 = base.ev("(()=>{const w=[];for(let o=7;o>=0;o--)w.push(cnt(o,o===0));return JSON.stringify(w)})()");
  ok(w === w0, 'same liczby zrobionych nie zmieniają się przez pauzę (znaczek, a nie korekta)', w + ' vs ' + w0);
  const cur = new Date(); const thisWeekPause = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': mkState([], { log, pauses: [PZ(0, 0)] }) } });
  thisWeekPause.ev("tab='done';render()");
  ok(/Tydzień z pauzą: bez porównania/.test(mainText(thisWeekPause)) && !/względem tych samych dni/.test(mainText(thisWeekPause)), 'pauza w bieżącym tygodniu: porównanie z poprzednim znika');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

// ---------- doodle dnia ----------
const ddState = (extra = {}) => oldState({ created: D(-200), dd: { on: true }, ...extra });
const ddMan = JSON.parse(fs.readFileSync(path.join(ROOT, 'test/doodle/manifest.json'), 'utf8'));
const dlgOf = a => a.d.getElementById('dlg');
const ddCard = a => dlgOf(a).querySelector('.ddw');

console.log('\n[25] Doodle: po starcie pokazuje się raz dziennie, scena i tekst, znika sam');
try {
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': ddState() } });
  await sleep(800);
  ok(dlgOf(a).hasAttribute('open') && !!ddCard(a), 'po starcie otwiera się karta doodle');
  ok(!!ddCard(a) && !!ddCard(a).querySelector('svg.dd-svg') && ddCard(a).querySelectorAll('svg polygon').length > 300, 'jest scena SVG (wiele wielokątów)');
  const txt = ddCard(a) ? ddCard(a).querySelector('.ddt').textContent : '';
  ok(txt.length > 20 && !/[{}]/.test(txt), 'jest zdanie motywujące bez nierozwiniętych placeholderów', txt);
  ok(!!ddCard(a) && ddCard(a).querySelector('.ddn').textContent.length > 2, 'pod sceną jest nazwa postaci', ddCard(a) && ddCard(a).querySelector('.ddn').textContent);
  ok(a.ev('S.dd.shown') === D(0) && a.ev('S.dd.sd') === D(0), 'zapisano, że dzisiejszy doodle był pokazany');
  const sc = a.ev('S.dd.scene'); ok(sc && ddMan.tla.some(x => x.id === sc.tlo) && ddMan.postacie.some(x => x.id === sc.hero), 'zapisana scena odwołuje się do modułów z manifestu', JSON.stringify(sc));
  ok(a.ev('S.dd.recent.length') === 1 && a.ev('S.dd.seen[S.dd.scene.hero]') === 1, 'zapisano historię (ostatnie postacie) i oznaczono jako widziane');
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
  await sleep(7200);
  ok(!dlgOf(a).hasAttribute('open'), 'karta zamyka się sama po kilku sekundach');
  const b = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': ddState({ dd: { on: true, shown: D(0) } }) } });
  await sleep(800); ok(!dlgOf(b).hasAttribute('open'), 'tego samego dnia drugi raz się nie pokazuje');
  const c = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': ddState({ dd: { on: true, shown: D(-1) } }) } });
  await sleep(800); ok(dlgOf(c).hasAttribute('open') && !!ddCard(c), 'następnego dnia pokazuje się znowu');
  dlgOf(c).click(); ok(!dlgOf(c).hasAttribute('open'), 'stuknięcie w kartę zamyka ją od razu');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[26] Doodle: powtórka w Ustawieniach i przełącznik');
try {
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': ddState({ dd: { on: false } }) } });
  await sleep(600); ok(!dlgOf(a).hasAttribute('open'), 'przy wyłączonym doodle nic nie wyskakuje');
  a.ev("tab='set';render()");
  ok(/Doodle dnia/.test(mainText(a)) && !!a.d.querySelector('[data-a=ddreplay]') && !a.d.getElementById('ddon').checked, 'w Ustawieniach jest sekcja Doodle dnia z wyłączonym przełącznikiem');
  a.d.querySelector('[data-a=ddreplay]').click(); await sleep(700);
  ok(dlgOf(a).hasAttribute('open') && !!ddCard(a), 'przycisk pokazuje doodle mimo wyłączenia automatu');
  const s1 = ddCard(a).innerHTML; ok(a.ev('S.dd.shown') === undefined, 'powtórka nie oznacza dnia jako „pokazanego”');
  dlgOf(a).click(); a.ev("tab='set';render()"); a.d.querySelector('[data-a=ddreplay]').click(); await sleep(500);
  ok(ddCard(a).innerHTML === s1, 'druga powtórka: identyczna scena i tekst jak pierwsza');
  dlgOf(a).click();
  const cb = a.d.getElementById('ddon'); cb.checked = true; cb.dispatchEvent(new a.w.Event('change', { bubbles: true }));
  ok(a.ev('S.dd.on') === true, 'przełącznik „Pokazuj raz dziennie” zapisuje ustawienie');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[27] Doodle po oknie „Tracisz monety”, nie przed nim');
try {
  const st = ddState({ last: D(-1), coins: 10 }); st.tasks.push(mkTask({ id: 'e1', t: 'Wygasa', st: 'prog', exp: true, date: D(-1), ord: 0 }));
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': st } });
  await sleep(500);
  ok(dlgOf(a).hasAttribute('open') && !!a.d.getElementById('ok2') && !ddCard(a), 'najpierw okno z wygasłymi zadaniami, bez doodle');
  a.d.getElementById('ok2').click(); await sleep(1100);
  ok(dlgOf(a).hasAttribute('open') && !!ddCard(a), 'po zamknięciu okna pojawia się doodle');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[28] Doodle bez dostępu do plików (offline bez cache): bez błędów i bez zaznaczania dnia');
try {
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': ddState() }, failFetch: true });
  await sleep(800);
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
  ok(!dlgOf(a).hasAttribute('open') && a.ev('S.dd.shown') === undefined, 'nic nie wyskakuje, a dzień nie jest oznaczony (spróbuje ponownie przy następnym otwarciu)');
  ok(a.ev('!!document.getElementById("main").textContent'), 'aplikacja działa normalnie');
  a.ev("tab='set';render()"); a.d.querySelector('[data-a=ddreplay]').click(); await sleep(500);
  ok(/Nie udało się wczytać doodle/.test(a.d.body.textContent), 'powtórka w Ustawieniach informuje, że nie udało się wczytać');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[29] Doodle w pauzie i po angielsku');
try {
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': ddState({ pauses: [PZ(-2, 3)] }) } });
  await sleep(800);
  const tx = ddCard(a) ? ddCard(a).querySelector('.ddt').textContent : '';
  ok(/pauz|Odpoczyn|Czas wolny/i.test(tx) && !/[{}]/.test(tx), 'w pauzie komunikat jest o odpoczynku, bez porównań', tx);
  const e = await boot('test', { ls: { 'kanban-lang': 'en', 'kanban-v1': ddState() } });
  await sleep(800);
  const te = ddCard(e) ? ddCard(e).querySelector('.ddt').textContent : '';
  ok(te.length > 20 && !/[ąćęłńóśźż]/i.test(te) && !/Wczoraj|zadań|zadania|tydzień/i.test(te), 'po angielsku komunikat jest po angielsku', te);
  const nm = ddCard(e) ? ddCard(e).querySelector('.ddn').textContent : '';
  ok(/^(Miner|Blacksmith|Archaeologist|Angler|Reading Owl|Treasure Dwarf|Clerk with a Stamp|Postman|Builder|Sweeping Snowman)$/.test(nm), 'nazwa postaci po angielsku', nm);
  dlgOf(e).click(); e.ev("tab='set';render()");
  ok(/Doodle of the day/.test(mainText(e)) && /Show once a day/.test(mainText(e)), 'sekcja w Ustawieniach po angielsku');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[30] Doodle: tempo animacji i ponowne zaznaczenie opcji');
try {
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': ddState({ dd: { on: true, shown: D(0) } }) } });
  ok(a.ev('S.dd.speed') === 1.6, 'domyślne tempo to ×1,6 (wolniej niż w oryginale)');
  a.ev("tab='set';render()");
  const sel = a.d.getElementById('ddspeed');
  ok(!!sel && [...sel.options].map(o => o.textContent).join() === 'Statycznie,Wolno,Normalnie,Szybko' && sel.value === '1.6', 'w Ustawieniach jest wybór tempa (Statycznie / Wolno / Normalnie / Szybko)');
  const setSpeed = v => { const s = a.d.getElementById('ddspeed'); s.value = String(v); s.dispatchEvent(new a.w.Event('change', { bubbles: true })); };
  setSpeed(2.4); await sleep(700);
  ok(a.ev('S.dd.speed') === 2.4 && dlgOf(a).hasAttribute('open') && /--dds:\s*2\.4/.test(ddCard(a).querySelector('.ddc').getAttribute('style')), 'zmiana tempa zapisuje je i od razu pokazuje podgląd z nowym tempem (×2,4)');
  dlgOf(a).click(); a.ev("tab='set';render()");
  setSpeed(0); await sleep(700);
  ok(a.ev('S.dd.speed') === 0 && ddCard(a).querySelector('.ddc').classList.contains('dd-still'), 'Statycznie: karta dostaje klasę dd-still (bez ruchu)');
  dlgOf(a).click(); a.ev("S.dd.speed=2;tab='set';render()");
  ok([...a.d.getElementById('ddspeed').options].some(o => /Własne ×2/.test(o.textContent) && o.selected), 'tempo spoza listy (np. z pracowni) jest pokazane jako „Własne”');
  // ponowne zaznaczenie opcji pokazuje doodle od razu
  a.ev("S.dd.on=true;S.dd.shown=today();tab='set';render()");
  const cb = a.d.getElementById('ddon'); cb.checked = false; cb.dispatchEvent(new a.w.Event('change', { bubbles: true })); await sleep(500);
  ok(a.ev('S.dd.on') === false && !dlgOf(a).hasAttribute('open'), 'odznaczenie wyłącza i niczego nie pokazuje');
  cb.checked = true; cb.dispatchEvent(new a.w.Event('change', { bubbles: true })); await sleep(900);
  ok(a.ev('S.dd.on') === true && dlgOf(a).hasAttribute('open') && !!ddCard(a), 'ponowne zaznaczenie od razu pokazuje doodle (nawet jeśli dziś już było)');
  ok(a.ev('S.dd.shown') === D(0), 'po takim pokazie dzień jest oznaczony jako pokazany');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[31] Doodle: pracownia scen (tylko wersja testowa)');
try {
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': ddState({ dd: { on: false } }) } });
  a.ev("tab='set';render()");
  const b = a.d.querySelector('[data-a=ddlab]'); ok(!!b, 'w wersji testowej jest przycisk „Podgląd scen (test)”');
  b.click(); await sleep(900);
  const cnt = id => a.d.getElementById(id) ? a.d.getElementById(id).options.length : -1;
  ok(dlgOf(a).hasAttribute('open') && cnt('dlt') === ddMan.tla.length && cnt('dlh') === ddMan.postacie.length && cnt('dlw') === ddMan.pogoda.length && cnt('dle') === ddMan.wejscia.length, 'pracownia ma listy: tła, postaci, pogody i wejścia z manifestu');
  const pv = () => a.d.getElementById('ddlp');
  ok(pv().querySelectorAll('polygon').length > 300, 'od razu pokazuje scenę');
  const before = pv().innerHTML, h = a.d.getElementById('dlh'); h.value = [...h.options].map(o => o.value).find(v => v !== h.value); h.dispatchEvent(new a.w.Event('change', { bubbles: true }));
  ok(pv().innerHTML !== before, 'zmiana postaci przerysowuje scenę');
  const s = a.d.getElementById('dls'); s.value = '3'; s.dispatchEvent(new a.w.Event('change', { bubbles: true }));
  ok(/--dds:\s*3/.test(pv().getAttribute('style')) && !pv().classList.contains('dd-still'), 'tempo ×3 ustawia mnożnik na podglądzie');
  s.value = '0'; s.dispatchEvent(new a.w.Event('change', { bubbles: true }));
  ok(pv().classList.contains('dd-still'), 'tempo „Statycznie” zatrzymuje ruch na podglądzie');
  s.value = '2'; s.dispatchEvent(new a.w.Event('change', { bubbles: true }));
  a.d.getElementById('dlu').click(); ok(a.ev('S.dd.speed') === 2, '„Użyj tego tempa” zapisuje wybraną wartość jako ustawienie');
  const snap = [a.d.getElementById('dlt').value, a.d.getElementById('dlh').value, a.d.getElementById('dlw').value].join();
  let changed = false; for (let i = 0; i < 12 && !changed; i++) { a.d.getElementById('dlr').click(); changed = [a.d.getElementById('dlt').value, a.d.getElementById('dlh').value, a.d.getElementById('dlw').value].join() !== snap; }
  ok(changed && pv().querySelectorAll('polygon').length > 300, '„Losuj” zmienia kombinację i rysuje scenę');
  ok(a.ev('S.dd.shown') === undefined && a.ev('S.dd.sd') === undefined, 'pracownia nie rusza stanu „doodle dnia” (scena dnia, historia, oznaczenie pokazu)');
  a.d.getElementById('dlx').click(); ok(!dlgOf(a).hasAttribute('open'), 'przycisk „Zamknij” zamyka pracownię');
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
  // produkcja (jeśli już ma doodle): pracowni nie ma
  if (fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').includes('ddLab')) {
    const r = await boot('', { ls: { 'kanban-lang': 'pl', 'kanban-v1': ddState({ dd: { on: false } }) } });
    r.ev("tab='set';render()"); ok(!r.d.querySelector('[data-a=ddlab]') && !!r.d.getElementById('ddspeed'), 'w produkcji jest wybór tempa, ale nie ma pracowni scen');
  }
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

// ---------- bilans list ----------
const m0off = -((new Date().getDay() + 6) % 7); // przesunięcie dzisiejszego poniedziałku względem dziś
function balLog(a1 = { norm: 10, rec: 12 }, a2 = { norm: 4, rec: 2 }) {
  const log = []; let n = 0;
  const put = (area, off) => log.push({ id: 'b' + (++n), tid: 'bt' + n, area, tpl: null, title: 'x', date: D(off), res: 'done', c: 2 });
  for (const [area, v] of [['a1', a1], ['a2', a2]]) {
    const perDay = v.norm / 5; // pierwsze 5 dni tygodnia po norm/5 (zaokrąglenie w górę/dół)
    for (let i = 0; i < 28; i++) { const off = m0off - 35 + i, k = i % 7; if (k < 5) { const cnt = Math.floor(v.norm / 5) + (k < v.norm % 5 ? 1 : 0); for (let c = 0; c < cnt; c++) put(area, off); } }
    for (let c = 0; c < v.rec; c++) put(area, -7 + (c % 6)); // ostatnie 7 dni: -7..-2
  }
  return log;
}
const balState = (extra = {}, logArgs = []) => mkState([], { log: balLog(...logArgs), created: D(-200), ...extra });

console.log('\n[32] Bilans list: pasek na górze „Zrobione”');
try {
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': balState() } });
  a.ev("tab='done';render()");
  const card = a.d.querySelector('#main .balbar') && a.d.querySelector('#main .balbar').parentElement;
  ok(!!card && a.d.getElementById('main').firstElementChild === card, 'karta „Bilans list” jest pierwsza w „Zrobione”');
  const segs = [...a.d.querySelectorAll('.balseg')];
  ok(segs.length === 2, 'pasek ma dwa kolory (po jednym na listę)');
  ok(segs.map(s => s.style.flexGrow).join() === '120,50', 'szerokości są proporcjonalne do wskaźnika (120 i 50)', segs.map(s => s.style.flexGrow).join());
  ok(/Prywatna 120%/.test(segs[0].textContent) && /Zawodowa 50%/.test(segs[1].textContent), 'etykiety w segmentach: nazwa i procent');
  ok(/#2a9d8f|rgb\(42, 157, 143\)/i.test(segs[0].getAttribute('style')) && /color:\s*(#[0-9a-f]{6}|rgb)/i.test(segs[0].getAttribute('style')), 'segment ma kolor listy i kontrastowy kolor tekstu');
  ok(/Prywatna idzie najlepiej \(120% swojej normy\)\. Zawodowa 50%\./.test(card.textContent), 'zdanie wskazuje najlepszą listę i podaje pozostałe', card.textContent.slice(0, 160));
  ok(/Ostatnie 7 dni względem zwykłego tempa/.test(card.textContent) && !card.querySelector('.balchip'), 'podpis wyjaśnia, że to własna norma; brak plakietek, gdy obie listy są porównywalne');
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
  // pauza jednej z list
  const p = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': balState({ pauses: [PZ(-1, 3, ['a2'])] }) } });
  p.ev("tab='done';render()");
  ok(!p.d.querySelector('.balbar') && /Zawodowa: pauza/.test(p.d.querySelector('.balchip') ? p.d.querySelector('.balchips').textContent : '') && /Za mało danych, żeby porównać listy/.test(mainText(p)), 'lista w pauzie: plakietka „pauza”, brak paska i spokojny komunikat zamiast porównania');
  // mała próbka
  const f = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': balState({}, [{ norm: 10, rec: 10 }, { norm: 2, rec: 5 }]) } });
  f.ev("tab='done';render()");
  ok(!f.d.querySelector('.balbar') && /Zawodowa: za mało zadań w zwykłym tygodniu/.test(f.d.querySelector('.balchips') ? f.d.querySelector('.balchips').textContent : ''), 'lista z normą poniżej progu: plakietka z powodem, bez procentów');
  // jedna lista: bez karty
  const o = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': balState({ areas: [{ id: 'a1', name: 'Prywatna', color: '#2a9d8f' }] }) } });
  o.ev("tab='done';render()"); ok(!/Bilans list/.test(mainText(o)), 'przy jednej liście karta się nie pokazuje');
  // równo
  const e = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': balState({}, [{ norm: 10, rec: 10 }, { norm: 10, rec: 10 }]) } });
  e.ev("tab='done';render()"); ok(/Wszystko idzie równo: Prywatna 100%, Zawodowa 100% swojej normy\./.test(mainText(e)), 'oba na 100%: zdanie „idzie równo”', mainText(e).slice(0, 120));
  // angielski
  const en = await boot('test', { ls: { 'kanban-lang': 'en', 'kanban-v1': balState() } });
  en.ev("tab='done';render()");
  ok(/List balance/.test(mainText(en)) && /is doing best \(120% of its usual pace\)/.test(mainText(en)), 'po angielsku: „List balance … is doing best”', mainText(en).slice(0, 140));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[33] Produkcja po promocji: bilans list działa także w głównej wersji');
try {
  if (!fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').includes('balCard')) console.log('  --   pominięto: katalog główny nie ma jeszcze bilansu list');
  else {
    const r = await boot('', { ls: { 'kanban-lang': 'pl', 'kanban-v1': balState() } });
    r.ev("tab='done';render()");
    ok(r.errors.length === 0, 'produkcja: brak błędów skryptu', r.errors.join(' | '));
    ok(!!r.d.querySelector('#main .balbar') && /Prywatna idzie najlepiej \(120% swojej normy\)/.test(mainText(r)), 'produkcja: karta bilansu pokazuje najlepszą listę');
  }
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

// ---------- Ustawienia: grupy ----------
console.log('\n[34] Ustawienia: sześć zwijanych grup, logiczny podział');
try {
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': mkState([mkTask({ t: 'x' })], { created: D(-200) }) } });
  a.ev("tab='set';render()");
  const groups = () => [...a.d.querySelectorAll('#main details.sg')];
  const g = k => a.d.querySelector(`#main details.sg[data-g=${k}]`);
  const inG = (k, sel) => !!(g(k) && g(k).querySelector(sel));
  ok(groups().map(x => x.dataset.g).join() === 'lists,coins,pause,pen,look,data,app', 'kolejność grup: listy, monety, pauza, karna ławka, wygląd i język, dane, aplikacja');
  ok(groups().every(x => !x.open), 'domyślnie wszystkie grupy są zwinięte (widać spis sześciu pozycji)');
  const titles = groups().map(x => x.querySelector('summary b').textContent.trim());
  ok(titles.join('|') === 'Listy i przyczyny|Monety i sklepik|Pauza|Karna ławka|Wygląd i język|Dane|Aplikacja i diagnostyka', 'tytuły grup', titles.join('|'));
  const subs = Object.fromEntries(groups().map(x => [x.dataset.g, x.querySelector('summary small').textContent.trim()]));
  ok(/Listy: 2 · przyczyny: \d+/.test(subs.lists) && /^\+\d+ \/ −\d+ · nagrody: \d+$/.test(subs.coins) && subs.pause === 'brak' && /Polski · doodle: (wł|wył)\./.test(subs.look) && subs.data === 'Kopii jeszcze nie robiono' && /^v1\.\d+\.\d+ \[TEST\]$/.test(subs.app), 'podtytuły streszczają stan każdej grupy bez otwierania', JSON.stringify(subs));
  // zawartość: wszystko, co dotyczy wyglądu, razem; wszystko, co dotyczy danych, razem
  ok(inG('lists', '#an2') && inG('lists', '#rn'), 'grupa „Listy i przyczyny”: dodawanie listy i przyczyny');
  ok(inG('coins', '#rd') && inG('coins', '#rf') && inG('coins', '#sn'), 'grupa „Monety i sklepik”: stawki i nowa nagroda');
  ok(inG('pause', '[data-a=pznew]'), 'grupa „Pauza”: planowanie pauzy');
  ok(inG('look', '#thsel') && inG('look', '#lg') && inG('look', '#ddon') && inG('look', '#ddspeed') && inG('look', '[data-a=ddreplay]'), 'grupa „Wygląd i język”: skórka, język, doodle i tempo animacji razem');
  ok(inG('data', '[data-a=exp]') && inG('data', '[data-a=imp]') && inG('data', '#keepsel'), 'grupa „Dane”: zapis, wczytanie kopii i porządkowanie danych razem');
  ok(inG('app', '[data-a=tab][data-tab=diag]'), 'grupa „Aplikacja i diagnostyka”: diagnostyka');
  ok(!inG('look', '[data-a=exp]') && !inG('data', '#thsel') && !inG('data', '#ddon'), 'wygląd i dane nie mieszają się nawzajem');
  ok(!g('coins').querySelector('h3') || !/Monety i sklepik/.test(g('coins').querySelector('h3').textContent), 'w grupach jednosekcyjnych nie ma zdublowanego nagłówka');
  // zachowanie przy przerysowaniu
  g('data').open = true; g('data').dispatchEvent(new a.w.Event('toggle')); 
  a.ev("render()");
  ok(g('data').open && groups().filter(x => x.open).length === 1, 'otwarta grupa zostaje otwarta po przerysowaniu, pozostałe zwinięte');
  g('look').open = true; g('look').dispatchEvent(new a.w.Event('toggle'));
  const cb = a.d.getElementById('ddon'); cb.checked = false; cb.dispatchEvent(new a.w.Event('change', { bubbles: true }));
  ok(groups().filter(x => x.open).map(x => x.dataset.g).sort().join() === 'data,look', 'zmiana ustawienia w grupie nie zwija grup (otwarte: dane i wygląd)');
  g('data').open = false; g('data').dispatchEvent(new a.w.Event('toggle')); a.ev('render()');
  ok(!g('data').open && g('look').open, 'zwinięcie grupy też jest zapamiętane');
  // wersja testowa: banner na wierzchu, poza grupami
  const first = a.d.querySelector('#main .set').firstElementChild;
  ok(first.tagName !== 'DETAILS' && !!first.querySelector('[data-a=exittest]'), 'w wersji testowej banner środowiska jest na samej górze, poza grupami');
  ok(!inG('app', '[data-a=exittest]'), 'banner testowy nie jest zdublowany w grupie aplikacji');
  ok(!!a.d.querySelector('#main details.sg[data-g=app] summary .dgd'), 'wskaźnik stanu diagnostyki jest widoczny także na zwiniętej grupie');
  // stopka poza grupami
  ok(!!a.d.querySelector('#main .set > .foot') && !a.d.querySelector('#main details .foot'), 'stopka z wersją jest pod grupami');
  // pauza i podtytuł
  a.ev("S.pauses=[{id:'pp',from:'" + D(-1) + "',to:'" + D(3) + "',areas:null}];render()");
  ok(/^trwa do /.test(g('pause').querySelector('summary small').textContent.trim()), 'trwająca pauza widoczna w podtytule grupy „Pauza”');
  a.ev("S.pauses=[{id:'pp',from:'" + D(5) + "',to:'" + D(9) + "',areas:null}];render()");
  ok(/^zaplanowana: /.test(g('pause').querySelector('summary small').textContent.trim()), 'zaplanowana pauza także');
  a.ev("S.lastBackup=Date.now();render()");
  ok(g('data').querySelector('summary small').textContent.trim() === 'Ostatnia kopia: dziś', 'podtytuł „Dane” pokazuje wiek ostatniej kopii');
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
  // angielski
  const e = await boot('test', { ls: { 'kanban-lang': 'en', 'kanban-v1': mkState([mkTask({ t: 'x' })], { created: D(-200) }) } });
  e.ev("tab='set';render()");
  const et = [...e.d.querySelectorAll('#main details.sg summary b')].map(x => x.textContent.trim()).join('|');
  ok(et === 'Lists and reasons|Coins and shop|Pause|Penalty box|Appearance and language|Data|App and diagnostics', 'po angielsku tytuły grup', et);
  // wersja główna (po promocji): wyrzutnia testu wewnątrz grupy aplikacji, nie na wierzchu
  if (fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').includes('class=sgt')) {
    const r = await boot('', { ls: { 'kanban-lang': 'pl', 'kanban-v1': mkState([mkTask({ t: 'x' })], { created: D(-200) }) } });
    r.ev("tab='set';render()");
    const rf = r.d.querySelector('#main .set').firstElementChild;
    ok(rf.tagName === 'DETAILS' && !!r.d.querySelector('#main details.sg[data-g=app] [data-a=gotest]'), 'produkcja: „Środowisko testowe” jest w grupie aplikacji, a na wierzchu są grupy');
  }
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[35] Bilans list: krótka historia (dwa tygodnie) i powody w plakietkach');
try {
  const twoWeeks = (a1perDay, a2perDay, a2startOff) => { // dane od poniedziałku sprzed dwóch tygodni do wczoraj
    const log = []; let n = 0; const put = (area, off) => log.push({ id: 'h' + (++n), tid: 'ht' + n, area, tpl: null, title: 'x', date: D(off), res: 'done', c: 2 });
    for (let off = m0off - 14; off <= -1; off++) { for (let k = 0; k < a1perDay; k++) put('a1', off); if (off >= a2startOff) for (let k = 0; k < a2perDay; k++) put('a2', off); }
    return mkState([], { log, created: D(-30) });
  };
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': twoWeeks(2, 1, m0off - 14) } });
  a.ev("tab='done';render()");
  ok(!!a.d.querySelector('#main .balbar') && !/Za mało danych, żeby porównać/.test(mainText(a)), 'po dwóch tygodniach danych pasek się pokazuje (wcześniej było „za mało danych”)', mainText(a).slice(0, 120));
  ok(/Wstępnie: historia jest jeszcze krótka/.test(mainText(a)), 'z notką, że wynik jest wstępny');
  ok(a.ev("balStats(S,today()).every(x=>x.st==='ok')"), 'obie listy mają wskaźnik');
  // druga lista zaczęła dopiero w zeszłym tygodniu: powód podany w plakietce
  const b = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': twoWeeks(2, 1, m0off - 6) } });
  b.ev("tab='done';render()");
  const chip = b.d.querySelector('.balchip') ? b.d.querySelector('.balchips').textContent : '';
  ok(!b.d.querySelector('.balbar') && /Zawodowa: za mało historii \(dni sprzed ostatniego tygodnia: 0, potrzeba 5\)/.test(chip), 'lista bez historii: plakietka mówi, czego brakuje (dni historii i próg)', chip);
  ok(/Za mało danych, żeby porównać listy/.test(mainText(b)), 'a karta spokojnie mówi, że nie ma jeszcze z czym porównywać');
  // długa historia, ale mało zadań: inny powód
  const c = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': balState({}, [{ norm: 10, rec: 10 }, { norm: 2, rec: 5 }]) } });
  c.ev("tab='done';render()");
  const chip2 = c.d.querySelector('.balchips') ? c.d.querySelector('.balchips').textContent : '';
  ok(/Zawodowa: za mało zadań w zwykłym tygodniu \(2 zamiast co najmniej 3\)/.test(chip2), 'mało zadań przy długiej historii: plakietka podaje normę (2) i próg (3)', chip2);
  const en = await boot('test', { ls: { 'kanban-lang': 'en', 'kanban-v1': twoWeeks(2, 1, m0off - 6) } });
  en.ev("tab='done';render()");
  ok(/not enough history \(days before last week: 0, need 5\)/.test(en.d.querySelector('.balchips') ? en.d.querySelector('.balchips').textContent : ''), 'po angielsku plakietka też podaje powód');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[36] Doodle: krótka historia (dwa tygodnie) nie zaniża średniej w komunikacie');
try {
  const log = []; let n = 0;
  for (let off = m0off - 14; off <= -1; off++) { const k = off === -1 ? 3 : 4; for (let i = 0; i < k; i++) log.push({ id: 'q' + (++n), tid: 'qt' + n, area: 'a1', tpl: null, title: 'x', date: D(off), res: 'done', c: 2 }); }
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': mkState([], { log, created: D(-30), dd: { on: true } }) } });
  await sleep(800);
  const m = a.ev('S.dd.msg');
  ok(m && m.t === 'C' && m.p.y === 3 && m.p.a === 4 && m.p.n === 1, 'wczoraj 3 przy rzeczywistej średniej 4: zapisany komunikat C ze średnią 4 (a nie 2)', JSON.stringify(m));
  const tx = ddCard(a) ? ddCard(a).querySelector('.ddt').textContent : '';
  ok(!/normalny poziom/.test(tx) && tx.length > 20, 'tekst nie twierdzi, że 3 to „normalny poziom”', tx);
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

// ---------- formularz zadania i sprint ----------
const sprState = (extraTasks = [], extra = {}) => mkState([...extraTasks], { created: D(-30), ...extra });
const ov = a => a.d.getElementById('spov');
const pickSel = (a, id, v) => { const e = a.d.getElementById(id); e.value = v; e.dispatchEvent(new a.w.Event('change', { bubbles: true })); e.dispatchEvent(new a.w.Event('input', { bubbles: true })); };

console.log('\n[37] Formularz zadania: grupy, data i godzina obok siebie, pola sprintu');
try {
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': sprState() } });
  a.ev("tab='todo';ideas=false;render();form()");
  const dl = a.d.getElementById('dlg');
  ok(dl.hasAttribute('open'), 'formularz nowego zadania się otwiera');
  const heads = [...dl.querySelectorAll('.fg')].map(x => x.textContent.trim());
  ok(heads.join('|') === 'Treść|Lista i ważność|Termin i powtarzanie|Liczenie|Zobowiązanie|Sprint', 'grupy pól w logicznej kolejności', heads.join('|'));
  const sameRow = (x, y) => { const ex = a.d.getElementById(x), ey = a.d.getElementById(y); return !!ex && !!ey && ex.closest('.frow') && ex.closest('.frow') === ey.closest('.frow'); };
  ok(sameRow('fat', 'fm'), 'data („Pokaż w Dzisiaj od dnia”) i godzina są obok siebie');
  ok(sameRow('fa', 'fi2'), 'lista i „Ważne” są obok siebie');
  ok(sameRow('fsp', 'fbr'), 'długość sprintu i przerwa są obok siebie');
  const order = ['ft', 'fd', 'fk', 'fa', 'fat', 'fr', 'fc', 'fe', 'fsp', 'fbr'].map(id => a.d.getElementById(id));
  ok(order.every(Boolean), 'wszystkie pola formularza istnieją (stare identyfikatory zachowane)');
  const pos = el => { let n = 0, x = el; const all = [...dl.querySelectorAll('*')]; return all.indexOf(el); };
  const idx = order.map(pos);
  ok(idx.every((v, i) => i === 0 || v > idx[i - 1]), 'pola idą po kolei: treść → lista → termin → powtarzanie → liczenie → sprint', idx.join());
  ok(a.d.getElementById('fsp').value === '' && a.d.getElementById('fbr').value === '5', 'domyślnie: brak sprintu, przerwa 5 minut');
  // zapis
  a.d.getElementById('ft').value = 'Porządki w pokoju'; a.d.getElementById('fsp').value = '15'; a.d.getElementById('fbr').value = '7';
  a.d.getElementById('fs').click();
  const t1 = a.ev("S.tasks.find(x=>x.t==='Porządki w pokoju')");
  ok(t1 && t1.sp === 15 && t1.br === 7, 'zapisuje długość sprintu (15) i przerwę (7)', JSON.stringify(t1 && [t1.sp, t1.br]));
  a.ev("tab='todo';ideas=false;form()");
  a.d.getElementById('ft').value = 'Bez sprintu'; a.d.getElementById('fbr').value = ''; a.d.getElementById('fs').click();
  const t2 = a.ev("S.tasks.find(x=>x.t==='Bez sprintu')");
  ok(t2 && t2.sp === undefined && t2.br === undefined, 'puste pola: brak sprintu, przerwa domyślna (nie zapisana)');
  a.ev("tab='todo';ideas=false;form()");
  a.d.getElementById('ft').value = 'Granice'; a.d.getElementById('fsp').value = '999'; a.d.getElementById('fbr').value = '999'; a.d.getElementById('fs').click();
  const t3 = a.ev("S.tasks.find(x=>x.t==='Granice')");
  ok(t3 && t3.sp === 240 && t3.br === 60, 'wartości są ograniczone: sprint do 240, przerwa do 60 minut');
  a.ev("tab='todo';ideas=false;form()");
  a.d.getElementById('ft').value = 'Zero przerwy'; a.d.getElementById('fsp').value = '10'; a.d.getElementById('fbr').value = '0'; a.d.getElementById('fs').click();
  ok(a.ev("S.tasks.find(x=>x.t==='Zero przerwy').br") === 0, 'przerwa 0 jest dozwolona i zapamiętana jako 0 (nie wraca do 5)');
  // edycja: pola pokazują zapisane wartości
  a.ev(`form(S.tasks.find(x=>x.t==='Porządki w pokoju'))`);
  ok(a.d.getElementById('fsp').value === '15' && a.d.getElementById('fbr').value === '7', 'edycja pokazuje zapisany sprint i przerwę');
  a.d.getElementById('fx').click();
  a.ev(`form(S.tasks.find(x=>x.t==='Zero przerwy'))`);
  ok(a.d.getElementById('fbr').value === '0', 'edycja pokazuje przerwę 0 (a nie domyślne 5)');
  a.d.getElementById('fx').click();
  // powtarzalne: sprint dziedziczy instancja
  a.ev("tab='todo';ideas=false;form()");
  a.d.getElementById('ft').value = 'Pomodoro'; pickSel(a, 'fr', 'daily'); a.d.getElementById('fc').value = '4'; a.d.getElementById('fsp').value = '50'; a.d.getElementById('fbr').value = '5';
  ok(a.d.getElementById('fatl').style.display === 'none' || a.d.getElementById('fatl').hidden || a.d.getElementById('fatl').offsetParent === null || /none/.test(a.d.getElementById('fatl').getAttribute('style') || ''), 'przy powtarzaniu pole daty chowa się, a godzina zostaje');
  a.d.getElementById('fs').click();
  const tpl = a.ev("S.tasks.find(x=>x.t==='Pomodoro')");
  ok(tpl && tpl.sp === 50 && tpl.cnt === 4 && tpl.rep.k === 'daily', 'zadanie powtarzalne z licznikiem 4 i sprintem 50 zapisane');
  a.ev(`toDay(S.tasks.find(x=>x.t==='Pomodoro'&&!x.tpl))`);
  const inst = a.ev("S.tasks.find(x=>x.tpl&&x.t==='Pomodoro')");
  ok(inst && inst.sp === 50 && inst.br === 5 && inst.cnt === 4, 'dzienna kopia dziedziczy długość sprintu, przerwę i licznik');
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
  // angielski
  const e = await boot('test', { ls: { 'kanban-lang': 'en', 'kanban-v1': sprState() } });
  e.ev("tab='todo';ideas=false;render();form()");
  const eh = [...e.d.querySelectorAll('#dlg .fg')].map(x => x.textContent.trim()).join('|');
  ok(eh === 'Content|List and importance|Date and repeating|Counting|Commitment|Sprint' && /Sprint length \(minutes\)/.test(e.d.getElementById('dlg').textContent), 'po angielsku nagłówki i etykiety', eh);
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[38] Sprint: odliczanie, koniec, informacja o przerwie, postęp licznika');
try {
  const tasks = [mkTask({ id: 'sp1', t: 'Porządki w pokoju', st: 'prog', sp: 10, br: 5, ord: 0 }), mkTask({ id: 'sp2', t: 'Pomodoro', st: 'prog', cnt: 3, n: 0, sp: 25, br: 3, ord: 1 }), mkTask({ id: 'sp3', t: 'Bez sprintu', st: 'prog', ord: 2 })];
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': sprState(tasks) } });
  a.ev("tab='prog';open='sp1';render()");
  const sb = a.d.querySelector('[data-a=spr]'); ok(!!sb && /Sprint 10 min/.test(sb.textContent), 'w menu zadania jest przycisk „Sprint 10 min”');
  a.ev("open='sp3';render()"); ok(/^Sprint$/.test(a.d.querySelector('[data-a=spr]').textContent.trim()), 'zadanie bez długości ma po prostu „Sprint”');
  a.ev("open='sp1';render()"); a.d.querySelector('[data-a=spr]').click();
  ok(!!ov(a) && /^10:00$/.test(ov(a).querySelector('#spt').textContent), 'start: ekran sprintu z licznikiem 10:00', ov(a) && ov(a).querySelector('#spt').textContent);
  ok(/Porządki w pokoju/.test(ov(a).textContent) && !!a.d.getElementById('spx'), 'widać nazwę zadania i przycisk „Przerwij”');
  ok(/Ekran może zgasnąć/.test(ov(a).textContent), 'bez wake locka aplikacja uczciwie ostrzega, że dźwięk zadzwoni dopiero po powrocie');
  const s0 = a.ev('S.sprint'); ok(s0 && s0.m === 10 && s0.br === 5 && s0.tid === 'sp1' && s0.end - s0.start === 600000, 'aktywny sprint zapisany w stanie (koniec = start + 10 min)', JSON.stringify(s0));
  ok(!!JSON.parse(a.w.localStorage.getItem('kanban-v1-test')).sprint, 'stan sprintu jest w pamięci trwałej (przeżyje przeładowanie)');
  a.ev("sprintAsk(S.tasks.find(x=>x.id==='sp3'))"); ok(!a.d.getElementById('dlg').hasAttribute('open'), 'drugi sprint w trakcie pierwszego się nie uruchamia');
  // koniec sprintu
  a.ev('S.sprint.end=Date.now()-1;sprintTick()');
  ok(/Sprint skończony!/.test(ov(a).textContent) && /Należy Ci się przerwa: 5 minut\./.test(ov(a).textContent), 'koniec: „Sprint skończony!” i „Należy Ci się przerwa: 5 minut.” (bez odliczania przerwy)', ov(a).textContent.slice(0, 120));
  ok(a.ev('S.sprint') === undefined || a.ev('S.sprint') === null, 'sprint nie jest już aktywny');
  const sp = a.ev('S.spr'); ok(sp.length === 1 && sp[0].m === 10 && sp[0].c === 1 && sp[0].a === 'a1' && sp[0].t === 'sp1' && sp[0].d === D(0), 'sesja zapisana: 10 min, ukończona, lista, zadanie, dzisiejsza data', JSON.stringify(sp));
  ok(a.ev("S.tasks.find(x=>x.id==='sp1').st") === 'prog', 'zwykłe zadanie nie zamyka się samo po sprincie');
  ok(!!a.d.getElementById('spd') && !!a.d.getElementById('spn2') && !!a.d.getElementById('spc'), 'przyciski: „Zadanie zrobione”, „Kolejny sprint”, „Zamknij”');
  a.d.getElementById('spd').click();
  ok(!ov(a) && ['done', 'closed'].includes(a.ev("S.tasks.find(x=>x.id==='sp1').st")), '„Zadanie zrobione” zamyka ekran i oznacza zadanie jako zrobione');
  // licznik: trzy sprinty = trzy kroki, przerwa 3 minuty
  a.ev("tab='prog';open='sp2';render()"); a.d.querySelector('[data-a=spr]').click();
  a.ev('S.sprint.end=Date.now()-1;sprintTick()');
  ok(/Postęp: 1\/3/.test(ov(a).textContent) && /przerwa: 3 minuty\./.test(ov(a).textContent) && !a.d.getElementById('spd') && !!a.d.getElementById('spn2'), 'zadanie z licznikiem: postęp 1/3, przerwa „3 minuty”, bez „Zadanie zrobione”');
  ok(a.ev("S.tasks.find(x=>x.id==='sp2').n") === 1, 'licznik zadania wzrósł o 1');
  a.d.getElementById('spn2').click(); ok(!!ov(a) && a.ev('S.sprint.m') === 25, '„Kolejny sprint” startuje od razu z tą samą długością (25)');
  a.ev('S.sprint.end=Date.now()-1;sprintTick()'); a.d.getElementById('spn2').click();
  a.ev('S.sprint.end=Date.now()-1;sprintTick()');
  ok(/Postęp: 3\/3/.test(ov(a).textContent) && !a.d.getElementById('spn2'), 'trzeci sprint domyka licznik (3/3) i nie proponuje kolejnego');
  ok(['done', 'closed'].includes(a.ev("S.tasks.find(x=>x.id==='sp2').st")), 'zadanie z licznikiem zostało zrobione');
  a.d.getElementById('spc').click(); ok(!ov(a), '„Zamknij” zamyka ekran');
  ok(a.ev('S.spr.length') === 4 && a.ev('S.spr.every(e=>e.c===1)'), 'zapisano cztery ukończone sprinty');
  ok(a.errors.length === 0, 'brak błędów skryptu (bez AudioContext, wibracji i wake locka w środowisku testowym)', a.errors.join(' | '));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[39] Sprint: przerwanie, odmiana „minut”, wybór długości, wznowienie, start z „Do zrobienia”');
try {
  const mk = (br) => [mkTask({ id: 'b1', t: 'Zad', st: 'prog', sp: 10, br, ord: 0 })];
  const brText = async (br, lang = 'pl') => { const a = await boot('test', { ls: { 'kanban-lang': lang, 'kanban-v1': sprState(mk(br)) } }); a.ev("tab='prog';open='b1';render()"); a.d.querySelector('[data-a=spr]').click(); a.ev('S.sprint.end=Date.now()-1;sprintTick()'); const m = ov(a).querySelector('.spr-m'); return m ? m.textContent : '(brak)'; };
  const r = [];
  for (const n of [1, 2, 5, 12, 22, 0]) r.push(await brText(n));
  ok(r[0] === 'Należy Ci się przerwa: 1 minuta.' && r[1] === 'Należy Ci się przerwa: 2 minuty.' && r[2] === 'Należy Ci się przerwa: 5 minut.' && r[3] === 'Należy Ci się przerwa: 12 minut.' && r[4] === 'Należy Ci się przerwa: 22 minuty.', 'polska odmiana: 1 minuta, 2 minuty, 5 minut, 12 minut, 22 minuty', r.join(' | '));
  ok(r[5] === '(brak)', 'przerwa 0: bez linii o przerwie');
  ok((await brText(1, 'en')) === 'You are owed a break: 1 minute.' && (await brText(5, 'en')) === 'You are owed a break: 5 minutes.', 'po angielsku: 1 minute, 5 minutes');
  // przerwanie
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': sprState(mk(5)) } });
  a.ev("tab='prog';open='b1';render()"); a.d.querySelector('[data-a=spr]').click();
  a.d.getElementById('spx').click(); ok(/Przerwać sprint\?/.test(a.d.getElementById('dlg').textContent) && !!ov(a), 'przerwanie pyta o potwierdzenie, a sprint trwa dalej do czasu potwierdzenia');
  a.d.querySelector('#dlg [data-o="0"]').click();
  ok(!ov(a) && !a.ev('S.sprint') && a.ev('S.spr.length') === 0, 'przerwanie przed upływem minuty: nic nie jest zapisane i nie ma kary');
  a.d.getElementById('dlg').close();
  a.ev("tab='prog';open='b1';render()"); a.d.querySelector('[data-a=spr]').click();
  a.ev('S.sprint.start=Date.now()-3*60000-500;'); a.d.getElementById('spx').click(); a.d.querySelector('#dlg [data-o="0"]').click();
  const part = a.ev('S.spr'); ok(part.length === 1 && part[0].m === 3 && part[0].c === 0, 'przerwanie po 3 minutach: zapisane 3 minuty jako nieukończony sprint', JSON.stringify(part));
  ok(a.ev('S.coins') === 0 && a.ev('S.log.length') === 0, 'przerwany sprint nie rusza monet ani dziennika porażek');
  // wybór długości dla zadania bez sprintu
  const b = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': sprState([mkTask({ id: 'n1', t: 'Bez długości', st: 'prog', ord: 0 })]) } });
  b.ev("tab='prog';open='n1';render()"); b.d.querySelector('[data-a=spr]').click();
  const dl = b.d.getElementById('dlg'); ok(dl.hasAttribute('open') && [...dl.querySelectorAll('[data-m]')].map(x => x.dataset.m).join() === '10,15,25,50' && /Przerwa po sprincie: 5 minut\./.test(dl.textContent), 'zadanie bez długości: okno z wyborem 10/15/25/50 i własną wartością, z informacją o przerwie');
  dl.querySelector('[data-m="25"]').click(); ok(b.ev('S.sprint.m') === 25 && !!ov(b), 'wybór 25 startuje sprint 25 minut');
  const c = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': sprState([mkTask({ id: 'n1', t: 'Bez długości', st: 'prog', ord: 0 })]) } });
  c.ev("tab='prog';open='n1';render()"); c.d.querySelector('[data-a=spr]').click();
  c.d.getElementById('spc2').value = '0'; c.d.getElementById('sps').click(); ok(!c.ev('S.sprint'), 'własna długość 0 nie startuje sprintu');
  c.d.getElementById('spc2').value = '7'; c.d.getElementById('sps').click(); ok(c.ev('S.sprint.m') === 7, 'własna długość 7 startuje sprint 7 minut');
  // wznowienie po zamknięciu aplikacji
  const nowTs = Date.now();
  const r1 = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': sprState(mk(5), { sprint: { tid: 'b1', a: 'a1', n: 'Zad', start: nowTs - 60000, end: nowTs + 5 * 60000, m: 6, br: 5 }, dd: { on: true } }) } });
  await sleep(700);
  ok(!!ov(r1) && /0[45]:\d\d/.test(ov(r1).querySelector('#spt').textContent), 'po ponownym otwarciu trwający sprint wraca na ekran z pozostałym czasem (ok. 5 min)', ov(r1) && ov(r1).querySelector('#spt') && ov(r1).querySelector('#spt').textContent);
  ok(!r1.d.getElementById('dlg').hasAttribute('open'), 'w trakcie sprintu doodle się nie wyświetla');
  const r2 = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': sprState(mk(5), { sprint: { tid: 'b1', a: 'a1', n: 'Zad', start: nowTs - 12 * 60000, end: nowTs - 2 * 60000, m: 10, br: 5 } }) } });
  await sleep(700);
  ok(!!ov(r2) && /Sprint skończył się o \d\d:\d\d/.test(ov(r2).textContent) && /przerwa: 5 minut/.test(ov(r2).textContent), 'sprint, który skończył się pod nieobecność: „Sprint skończył się o …” i informacja o przerwie');
  ok(r2.ev('S.spr.length') === 1 && r2.ev('S.spr[0].m') === 10 && !r2.ev('S.sprint'), 'taki sprint jest zapisany jako ukończony');
  // start z „Do zrobienia”
  const d = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': sprState([mkTask({ id: 'td1', t: 'Z backlogu', st: 'todo', sp: 10, br: 5, po: 0 }), mkTask({ id: 'tp1', t: 'Szablon', st: 'todo', rep: { k: 'daily', days: [] }, sp: 20, br: 4, date: undefined, po: 1 })]) } });
  d.ev("tab='todo';ideas=false;open='td1';render()"); d.d.querySelector('[data-a=spr]').click();
  ok(d.ev("S.tasks.find(x=>x.id==='td1').st") === 'prog' && d.ev('S.sprint.tid') === 'td1', 'sprint na zadaniu z „Do zrobienia” przenosi je do „Dzisiaj” i startuje');
  d.ev('sprClose();S.sprint=null;save()');
  d.ev("tab='todo';ideas=false;open='tp1';render()"); d.d.querySelector('[data-a=spr]').click();
  const instId = d.ev("(S.tasks.find(x=>x.tpl==='tp1'&&x.st==='prog')||{}).id");
  ok(!!instId && d.ev('S.sprint.tid') === instId && d.ev('S.sprint.m') === 20, 'dla szablonu cyklicznego sprint działa na dzisiejszej kopii (z długością 20)');
  d.ev('sprClose()');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[40] Statystyki: „Często odkładane” i sprinty; usuwanie listy czyści sprinty');
try {
  const log = []; let n = 0;
  const fail = (area, title, off, k = 'p') => log.push({ id: 'f' + (++n), tid: 'ft' + n, area, tpl: null, title, date: D(off), res: 'fail', k, c: 0, reason: null, dec: k === 'p' ? 'todo' : 'cancel' });
  for (let i = 0; i < 4; i++) fail('a1', i % 2 ? 'Porządki' : 'porządki ', -2 - i);
  for (let i = 0; i < 2; i++) fail('a1', 'Rzadkie', -3 - i); fail('a1', 'Porażki nie liczą się', -2, 'f'); fail('a1', 'Porażki nie liczą się', -3, 'f'); fail('a1', 'Porażki nie liczą się', -4, 'f');
  for (let i = 0; i < 5; i++) fail('a2', 'Inna lista', -2 - i);
  const spr = [{ id: 's1', t: 'x', a: 'a1', n: 'x', d: D(-2), m: 25, c: 1 }, { id: 's2', t: 'x', a: 'a1', n: 'x', d: D(-3), m: 10, c: 0 }, { id: 's3', t: 'x', a: 'a2', n: 'x', d: D(-2), m: 99, c: 1 }];
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': mkState([], { log, spr, created: D(-30), reasons: [] }) } });
  a.ev("tab='stat';per=4;render()");
  const tx = mainText(a);
  ok(/Często odkładane/.test(tx) && /porządki/i.test(tx) && /odłożone 4×/.test(tx) && !/porządki /.test(tx), '„Często odkładane”: zadanie odłożone 4× (wielkość liter i spacje nie dzielą grupy)', tx.slice(0, 200));
  ok(!/Rzadkie/.test(tx) && !/Porażki nie liczą się/.test(tx) && !/Inna lista/.test(tx), 'nie pokazuje zadań odłożonych poniżej 3×, porażek (nie odłożeń) ani innej listy');
  ok(/Co może pomóc przy opornym zadaniu/.test(tx) && /bez presji/.test(tx), 'jest spokojna podpowiedź, bez presji');
  ok(/Sprinty w tym okresie: 2, razem 35 min\./.test(tx), 'liczy sprinty tylko z wybranej listy (2 sprinty, 35 min), także przerwany', (tx.match(/Sprinty w tym okresie[^.]*\./) || [''])[0]);
  const e = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': mkState([], { created: D(-30) }) } });
  e.ev("tab='stat';per=4;render()"); ok(!/Często odkładane/.test(mainText(e)) && !/Sprinty w tym okresie/.test(mainText(e)), 'bez danych sekcje się nie pokazują');
  const en = await boot('test', { ls: { 'kanban-lang': 'en', 'kanban-v1': mkState([], { log, spr, created: D(-30), reasons: [] }) } });
  en.ev("tab='stat';per=4;render()"); ok(/Often postponed/.test(mainText(en)) && /postponed 4×/.test(mainText(en)) && /Sprints in this period: 2, 35 min in total\./.test(mainText(en)), 'po angielsku');
  // usunięcie listy czyści jej sprinty
  a.ev("A.adel(null,{dataset:{id:'a2'}})"); a.d.getElementById('ad').click();
  ok(a.ev("S.spr.every(e=>e.a!=='a2')") && a.ev('S.spr.length') === 2, 'usunięcie listy usuwa też jej sprinty');
  // porządkowanie danych w aplikacji obejmuje stare sprinty
  const old = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': mkState([], { created: D(-100), spr: [{ id: 'o1', t: 'x', a: 'a1', n: 'x', d: D(-60), m: 30, c: 1 }, { id: 'o2', t: 'x', a: 'a1', n: 'x', d: D(-1), m: 10, c: 1 }] }) } });
  const before = old.ev("aggSpr(S,'a1',aMon(addDays(today(),-70)))".replace('addDays', 'aAdd'));
  old.ev("(()=>{const r=aggTry(S,today(),3);S=r.c;S.keep=3;save()})()");
  const after = old.ev("aggSpr(S,'a1',aMon(aAdd(today(),-70)))");
  ok(JSON.stringify(before) === JSON.stringify(after) && old.ev('S.spr.length') === 1 && old.ev("Object.values(S.wk.a1||{}).some(w=>w.sm===30)"), 'porządkowanie w aplikacji zamienia stary sprint w sumę tygodniową i nie zmienia bilansu minut', JSON.stringify([before, after]));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

// ---------- kolizje CSS: żadna nowa treść nie może dziedziczyć animacji ----------
const animRules = (a, root) => {
  const bad = [], els = [root, ...root.querySelectorAll('*')];
  const walk = rules => { for (const r of rules) { if (r.cssRules && !r.selectorText) { walk(r.cssRules); continue; } if (!r.selectorText) continue; if (!/animation(-name)?\s*:\s*(?!none)/.test(r.cssText)) continue; for (const el of els) { let m = false; try { m = el.matches(r.selectorText); } catch {} if (m) bad.push(r.selectorText + ' → <' + el.tagName.toLowerCase() + ' class="' + el.className + '">'); } } };
  for (const ss of a.d.styleSheets) { try { walk(ss.cssRules); } catch {} }
  return [...new Set(bad)];
};

console.log('\n[41] Ekran sprintu: bez animacji z innych reguł, ukrywanie i licznik na liście');
try {
  const tasks = [mkTask({ id: 'v1', t: 'Porządki w pokoju z długim opisem zadania w kilku linijkach tekstu', st: 'prog', sp: 10, br: 5, ord: 0 }), mkTask({ id: 'v2', t: 'Drugie', st: 'prog', ord: 1 })];
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': sprState(tasks) } });
  // kontrola samego detektora: znana klasa z animacją musi zostać wykryta
  const probe = a.d.createElement('div'); probe.className = 'spin'; a.d.body.appendChild(probe);
  ok(animRules(a, probe).some(x => /\.spin/.test(x)), 'detektor działa: wykrywa istniejącą klasę .spin (kółko ładowania z animacją obrotu)');
  probe.remove();
  a.ev("tab='prog';open='v1';render()"); a.d.querySelector('[data-a=spr]').click();
  const bad1 = animRules(a, ov(a));
  ok(bad1.length === 0, 'ekran odliczania sprintu: żaden element nie dostaje animacji z reguł CSS (kolizja z .spin była przyczyną wirowania)', bad1.join(' ; '));
  ok(ov(a).querySelector('.spr-in') && !ov(a).querySelector('.spin'), 'ekran nie używa już nazwy klasy .spin');
  a.ev('S.sprint.end=Date.now()-1;sprintTick()');
  ok(animRules(a, ov(a)).length === 0, 'ekran zakończenia sprintu: też bez animacji z reguł CSS');
  a.d.getElementById('spc').click();
  // pozostałe nowe ekrany
  a.ev("tab='set';render()"); ok(animRules(a, a.d.getElementById('main')).length === 0, 'Ustawienia (grupy): bez animacji z reguł CSS', animRules(a, a.d.getElementById('main')).join(' ; '));
  a.ev("tab='todo';ideas=false;render();form()"); ok(animRules(a, a.d.getElementById('dlg')).length === 0, 'formularz zadania: bez animacji z reguł CSS', animRules(a, a.d.getElementById('dlg')).join(' ; '));
  a.d.getElementById('fx').click();
  a.ev("tab='stat';per=4;render()"); ok(animRules(a, a.d.getElementById('main')).length === 0, 'Statystyki: bez animacji z reguł CSS');
  const b = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': balState() } });
  b.ev("tab='done';render()"); ok(animRules(b, b.d.getElementById('main')).length === 0, 'Zrobione z kartą bilansu: bez animacji z reguł CSS', animRules(b, b.d.getElementById('main')).join(' ; '));
  // licznik na liście i ukrywanie
  const c = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': sprState(tasks) } });
  c.ev("tab='prog';open='v1';render()"); c.d.querySelector('[data-a=spr]').click();
  ok(!!c.d.getElementById('sprh'), 'ekran sprintu ma przycisk „Ukryj”');
  c.d.getElementById('sprh').click();
  ok(!ov(c) && !!c.ev('S.sprint'), '„Ukryj” zamyka ekran, ale sprint trwa dalej');
  const chip = () => c.d.querySelector('#main [data-sprt]');
  ok(!!chip() && /^⏱ \d\d:\d\d$/.test(chip().textContent.trim()), 'na pozycji zadania w „Dzisiaj” widać licznik czasu', chip() && chip().textContent);
  ok(c.d.querySelectorAll('#main [data-sprt]').length === 1 && chip().getAttribute('data-id') === 'v1', 'licznik jest tylko przy zadaniu ze sprintem (jeden, z id v1)');
  c.ev('S.sprint.end=Date.now()+125000;sprintTick()'); ok(/^⏱ 0[2-3]:\d\d$/.test(chip().textContent.trim()), 'licznik na liście odlicza (po przesunięciu końca: ok. 2 minuty)', chip().textContent);
  c.d.dispatchEvent(new c.w.Event('visibilitychange')); ok(!ov(c), 'powrót do aplikacji nie otwiera ekranu, jeśli został ukryty');
  chip().click(); ok(!!ov(c) && /\d\d:\d\d/.test(ov(c).querySelector('#spt').textContent), 'stuknięcie licznika na liście wraca do ekranu sprintu');
  c.d.getElementById('sprh').click();
  c.ev('S.sprint.end=Date.now()-1;sprintTick()');
  ok(!!ov(c) && /Sprint skończony!/.test(ov(c).textContent) && c.ev('S.spr.length') === 1, 'koniec sprintu przy schowanym ekranie: pojawia się informacja o przerwie, sesja zapisana');
  c.d.getElementById('spc').click(); ok(!c.d.querySelector('#main [data-sprt]'), 'po zakończeniu licznik na liście znika');
  ok(c.errors.length === 0, 'brak błędów skryptu', c.errors.join(' | '));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

// ---------- system kar: kartki, karna ławka, zobowiązania ----------
const PN2 = () => [{ id: 'p1', t: '50 pompek', u: 0 }, { id: 'p2', t: '5 zł do skarbonki', u: 0 }];
const penState = (tasks, extra = {}) => mkState(tasks, { pn: PN2(), ...extra });
const toastText = a => { const t = a.d.querySelector('.toast'); return t ? t.textContent : ''; };
const dlgOpen = a => a.ev("document.getElementById('dlg').hasAttribute('open')");
const dlgText = a => a.d.getElementById('dlg').textContent;
const benchCls = a => a.ev("document.documentElement.classList.contains('bench')");
const fire = (id = 'tplA') => penState([tpl(id)], { last: D(-1), dd: { on: true }, cm: { [id]: { from: D(-3), n: 0, rc: null } }, pen: { h: [], ev: [], chk: D(-4) } });

console.log('\n[P1] Start bez zobowiązań i kar: bez błędów, brak szarości, grupa w Ustawieniach');
try {
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': mkState([mkTask({ t: 'Zwykłe' })]) } });
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
  ok(a.ev('Object.keys(S.cm).length') === 0 && a.ev('S.pn.length') === 0 && a.ev('penBenched(S).length') === 0, 'dane kar domyślnie puste (żadnych kar w kodzie)');
  ok(!benchCls(a), 'brak szarości');
  a.ev("tab='set';render()");
  ok(/Karna ławka/.test(mainText(a)) && /Lista jest pusta/.test(mainText(a)) && /nie są bolesne ani szkodliwe/.test(mainText(a)), 'Ustawienia: grupa „Karna ławka” z ostrzeżeniem o szkodliwych karach');
  ok(a.ev("document.querySelectorAll('[data-a=pnex]').length") === 3, 'trzy przykłady kar (tylko podpowiedzi)');
  a.d.querySelector('[data-a=pnex]').click();
  ok(a.ev("document.getElementById('pni').value") === '50 pompek' && a.ev('S.pn.length') === 0, 'przykład wpisuje tekst w pole, ale niczego nie dodaje');
  a.d.querySelector('[data-a=pnadd]').click();
  ok(a.ev('S.pn.length') === 1 && a.ev('S.pn[0].t') === '50 pompek', 'dodanie kary z pola');
  for (let i = 2; i <= 6; i++) { a.ev(`document.getElementById('pni').value='kara ${i}'`); a.d.querySelector('[data-a=pnadd]').click(); }
  ok(a.ev('S.pn.length') === 6 && !a.d.getElementById('pni'), 'sześć kar: pole dodawania znika');
  const id2 = a.ev('S.pn[1].id');
  a.d.querySelector(`[data-a=pned][data-id="${id2}"]`).click();
  a.ev("document.getElementById('pnt').value='zmieniona'"); a.d.getElementById('as').click();
  ok(a.ev('S.pn[1].t') === 'zmieniona', 'edycja kary');
  a.d.querySelector(`[data-a=pndel][data-id="${id2}"]`).click(); a.d.querySelector('#dlg [data-o="0"]').click();
  ok(a.ev('S.pn.length') === 5, 'usunięcie kary (po potwierdzeniu)');
  ok(JSON.parse(a.w.localStorage.getItem('kanban-v1-test')).pn.length === 5, 'zapisane w pamięci');
  ok(animRules(a, a.d.getElementById('main')).length === 0, 'ekran kar: bez animacji z reguł CSS', animRules(a, a.d.getElementById('main')).join(' ; '));
  const e = await boot('test', { ls: { 'kanban-lang': 'en', 'kanban-v1': mkState([mkTask({ t: 'x' })]) } });
  e.ev("tab='set';render()"); ok(/Penalty box/.test(mainText(e)) && /Your penalties/.test(mainText(e)), 'interfejs EN');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[P2] Formularz: zobowiązanie tylko dla zadań cyklicznych, wymaga kary');
try {
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': penState([tpl('tplN'), mkTask({ id: 'one', t: 'Jednorazowe', st: 'todo' })]) } });
  a.ev("tab='todo';ideas=false;render();form(S.tasks.find(t=>t.id==='one'))");
  ok(a.ev("document.getElementById('fcl').style.display") === 'none', 'zadanie bez powtarzania: pole zobowiązania ukryte');
  a.ev("document.getElementById('fr').value='daily';document.getElementById('fr').dispatchEvent(new Event('change'))");
  ok(a.ev("document.getElementById('fcl').style.display") === '', 'po wybraniu powtarzania pole się pokazuje');
  a.d.getElementById('fx').click();
  a.ev("form(S.tasks.find(t=>t.id==='tplN'))");
  ok(a.ev("document.getElementById('fcm').disabled") === false && !a.ev("document.getElementById('fcm').checked"), 'szablon bez zobowiązania: pole aktywne, odznaczone');
  a.ev("document.getElementById('fcm').checked=true"); a.d.getElementById('fs').click();
  ok(a.ev("!!S.cm.tplN")  && a.ev('S.cm.tplN.from') === D(0) && a.ev('S.cm.tplN.n') === 0, 'włączone zobowiązanie liczy się od dziś (porażka za dziś wpadnie jutro rano)');
  a.ev("toDay(S.tasks.find(t=>t.id==='tplN'))");
  const inst = a.ev("S.tasks.find(t=>t.tpl==='tplN'&&t.st==='prog').id");
  a.ev(`form(S.tasks.find(t=>t.id==='${inst}'))`);
  ok(a.ev("document.getElementById('fcl').style.display") === 'none', 'edycja dziennej kopii: pole ukryte (zobowiązanie należy do szablonu)');
  a.d.getElementById('fx').click();
  // wyłączanie przy liczniku 0
  a.ev("form(S.tasks.find(t=>t.id==='tplN'))");
  ok(a.ev("document.getElementById('fcm').checked") && a.ev("document.getElementById('fcm').disabled") === false, 'licznik 0: zobowiązanie można wyłączyć');
  a.ev("document.getElementById('fcm').checked=false"); a.d.getElementById('fs').click();
  ok(a.ev('S.cm.tplN') === undefined, 'wyłączone przy liczniku 0');
  // zablokowane przy kartce
  a.ev("S.cm.tplN={from:today(),n:1,rc:null};save();form(S.tasks.find(t=>t.id==='tplN'))");
  ok(a.ev("document.getElementById('fcm').disabled") && a.ev("document.getElementById('fcm').checked") && /licznik porażek wynosi 0/.test(dlgText(a)), 'przy żółtej kartce pole zablokowane z wyjaśnieniem');
  a.ev("document.getElementById('fr').value='none';document.getElementById('fr').dispatchEvent(new Event('change'))"); a.d.getElementById('fs').click();
  ok(/musi się powtarzać/.test(toastText(a)) && a.ev("S.tasks.find(t=>t.id==='tplN').rep.k") === 'daily', 'nie da się wyłączyć powtarzania zadania ze zobowiązaniem');
  a.ev("document.getElementById('dlg').close()");
  // bez kar
  const b = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': mkState([tpl('tplN')]) } });
  b.ev("tab='todo';ideas=false;render();form(S.tasks.find(t=>t.id==='tplN'))");
  ok(b.ev("document.getElementById('fcm').disabled") && /Najpierw dodaj co najmniej jedną karę/.test(dlgText(b)), 'bez kar: zobowiązanie zablokowane z podpowiedzią');
  ok(animRules(b, b.d.getElementById('dlg')).length === 0, 'formularz z polem zobowiązania: bez animacji z reguł CSS');
  ok(a.errors.length === 0 && b.errors.length === 0, 'brak błędów skryptu', a.errors.concat(b.errors).join(' | '));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[P3] Czerwona kartka rano, ławka, szarość, wykonanie, cofnięcie');
try {
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': fire() } });
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
  ok(a.ev('S.cm.tplA.n') === 3 && a.ev('penBenched(S).length') === 1 && a.ev('S.cm.tplA.bs') === a.ev('today()') && a.ev('S.pen.h.length') === 1, 'trzy dni bez wykonania (D-3…D-1): ławka od dziś i pierwsza kara');
  ok(dlgOpen(a) && /Czerwona kartka/.test(dlgText(a)) && /pompek|skarbonki/.test(dlgText(a)), 'po starcie okno z czerwoną kartką i wylosowaną karą');
  ok(!a.d.querySelector('.ddw'), 'doodle nie pojawia się na ławce (mimo włączonego)');
  a.d.getElementById('pok').click();
  ok(!dlgOpen(a) && a.ev('S.pen.ev.length') === 0, 'OK zamyka okno i czyści komunikaty');
  ok(benchCls(a), 'szarość włączona (klasa na html)');
  ok(a.ev("(S.pn.filter(p=>p.u).length)") === 1, 'wylosowana kara zablokowana do wyczerpania puli');
  a.ev("tab='prog';render()");
  ok(!a.d.querySelector('[data-a=penshow]') && !/Kartki i kara dnia/.test(mainText(a)), '„Dzisiaj” bez karty kar (zawalone zadania widać po znaczkach)');
  a.ev("tab='done';render()"); ok(!!a.d.querySelector('[data-a=penshow]') && /Kara na dziś: (50 pompek|5 zł do skarbonki)/.test(mainText(a)) && /Na ławce: Cykl tplA/.test(mainText(a)) && mainText(a).indexOf('Kartki i kara dnia') < mainText(a).indexOf('Saldo'), 'w „Zrobione” nad saldem: kara na dziś i zadania na ławce'); a.ev("tab='prog';render()");
  ok(/🟥/.test(mainText(a)), 'przy zadaniu czerwona kartka (znaczek)');
  a.ev("tab='done';render()"); a.d.querySelector('[data-a=penshow]').click();
  ok(/Kara na dziś/.test(dlgText(a)) && /Na ławce od/.test(dlgText(a)), 'szczegóły: od kiedy na ławce i kara na dziś');
  a.d.getElementById('pcl').click();
  ok(!dlgOpen(a), 'szczegóły zamknięte');
  // ławki nie da się obejść: archiwizacja, wyłączenie, usunięcie kary
  a.ev("A.cx(S.tasks.find(t=>t.id==='tplA'))");
  ok(a.ev("S.tasks.find(t=>t.id==='tplA').st") === 'todo' && /ma zobowiązanie/.test(toastText(a)), 'archiwizacja zadania ze zobowiązaniem zablokowana');
  a.ev("A.adel(null,{dataset:{id:'a1'}})");
  ok(a.ev('S.areas.length') === 2 && /zobowiązaniem/.test(toastText(a)) && !a.d.getElementById('ad'), 'usunięcie listy z zobowiązaniem zablokowane');
  a.ev("tab='set';render()");
  const busy = a.ev('S.cm.tplA.pid');
  ok(!a.d.querySelector(`[data-a=pndel][data-id="${busy}"]`) && /zmienisz ją jutro/.test(mainText(a)), 'kara obowiązująca dziś nie ma przycisków edycji ani usuwania');
  a.ev("tab='prog';render()");
  // wykonanie zdejmuje ławkę
  const iid = a.ev("S.tasks.find(t=>t.tpl==='tplA'&&t.st==='prog').id");
  a.ev(`A.ok(S.tasks.find(t=>t.id==='${iid}'))`);
  ok(a.ev('penBenched(S).length') === 0 && a.ev('S.cm.tplA.n') === 0 && a.ev('S.pen.h.length') === 1, 'wykonanie zadania: ławka zdjęta, licznik 0, historia kar zostaje');
  ok(!benchCls(a), 'szarość zdjęta od razu');
  await sleep(1800);
  ok(/Karna ławka zdjęta/.test(toastText(a)), 'komunikat o zdjęciu ławki');
  // cofnięcie
  const lid = a.ev("S.log.find(l=>l.res==='done'&&l.tpl==='tplA').id");
  a.ev(`A.ud(null,{dataset:{id:'${lid}'}})`);
  ok(a.ev('penBenched(S).length') === 1 && a.ev('S.cm.tplA.n') === 3 && a.ev('S.cm.tplA.pd') === a.ev('today()') && benchCls(a), 'cofnięcie wykonania w ten sam dzień przywraca ławkę, licznik i szarość');
  ok(JSON.parse(a.w.localStorage.getItem('kanban-v1-test')).cm.tplA.bs === a.ev('today()'), 'ławka zapisana w pamięci');
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[P4] Wygasanie zobowiązania bez „zostaje na liście”, żółta kartka, zobowiązanie od jutra');
try {
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': penState([
    tpl('tplB'), tpl('tplC'),
    mkTask({ id: 'iB', t: 'Cykl tplB', tpl: 'tplB', st: 'prog', exp: false, date: D(-1), ord: 0 }),
    mkTask({ id: 'iC', t: 'Cykl tplC', tpl: 'tplC', st: 'prog', exp: false, date: D(-1), ord: 1 }),
  ], { last: D(-1), coins: 10, cm: { tplB: { from: D(-1), n: 0, rc: null }, tplC: { from: D(0), n: 0, rc: null } }, pen: { h: [], ev: [], chk: D(-2) } }) } });
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
  ok(a.ev("S.log.filter(l=>l.tid==='iB'&&l.res==='fail'&&l.k==='f').length") === 1 && a.ev('S.coins') < 10, 'kopia z zobowiązaniem wygasa jak zadanie wygasające (porażka k=f, monety)');
  ok(a.ev('S.cm.tplB.n') === 1 && !a.ev('S.pen.b'), 'tplB: żółta kartka 1/3, bez kary');
  ok(a.ev("S.tasks.find(t=>t.id==='iC').st") === 'closed' && a.ev("S.log.filter(l=>l.tid==='iC').length") === 0 && a.ev('S.cm.tplC.n') === 0, 'kopia sprzed początku zobowiązania zamknięta po cichu, bez porażki');
  ok(dlgOpen(a) && /Żółta kartka/.test(dlgText(a)), 'okno z żółtą kartką');
  a.d.getElementById('pok').click();
  await sleep(500);
  ok(dlgOpen(a) && /Tracisz|Wygasłe/.test(dlgText(a)), 'po kartkach pokazuje się zwykłe podsumowanie wygasłych zadań');
  a.ev("tab='prog';render()");
  ok(/🟨/.test(mainText(a)), 'żółta kartka widoczna przy zadaniu');
  ok(!/Kartki i kara dnia/.test(mainText(a)), '„Dzisiaj” nie powtarza kartek (są znaczki przy zadaniach)');
  a.ev("tab='done';render()"); ok(/Kartki i kara dnia/.test(mainText(a)) && /Cykl tplB[^]*1\/3/.test(mainText(a)), 'karta w „Zrobione” pokazuje żółte kartki z licznikiem (jak komunikat rano)');
  ok(!/Kartki i kara dnia/.test((await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': mkState([mkTask({ t: 'Zwykłe' })]) } })).d.getElementById('main').textContent), 'bez zobowiązań karty nie ma');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[P5] Pauza listy: ławka zostaje, szarość zdjęta; sprzątanie danych');
try {
  const base = { last: today(), cm: { tplA: { from: D(-9), n: 3, rc: null, bs: D(-2), pd: D(-2), pid: 'p1' } }, pen: { h: [], ev: [], chk: D(-1) }, dd: { on: true } };
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': penState([tpl('tplA')], base) } });
  ok(a.ev('penBenched(S).length') === 1 && benchCls(a), 'bez pauzy: ławka i szarość');
  const b = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': penState([tpl('tplA')], { ...base, pauses: [PZ(-1, 5)] }) } });
  ok(b.ev('penBenched(S).length') === 1 && !benchCls(b), 'w pauzie listy: ławka zachowana, ale bez szarości');
  b.ev("tab='done';render()"); ok(!!b.d.querySelector('[data-a=penshow]'), 'karta ławki w „Zrobione” nadal dostępna w pauzie');
  const c = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': penState([tpl('tplA')], { ...base, cm: { ...base.cm, ghost: { from: D(-1), n: 1, rc: null } } }) } });
  ok(c.ev('S.cm.ghost') === undefined && !!c.ev('S.cm.tplA'), 'zobowiązanie bez szablonu usunięte przy starcie (kontrola spójności)');
  const d = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': penState([], { ...base, cm: { tplA: base.cm.tplA } }) } });
  ok(d.ev('S.cm.tplA') === undefined && d.ev('penBenched(S).length') === 0 && !benchCls(d), 'szablon zniknął: zobowiązanie i ławka znikają (bez zablokowania aplikacji)');
  ok(a.errors.length + b.errors.length + c.errors.length + d.errors.length === 0, 'brak błędów skryptu', [a, b, c, d].flatMap(x => x.errors).join(' | '));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[P5b] Migracja danych z 1.24/1.25 (stara ławka w S.pen.b)');
try {
  const legacy = penState([tpl('tplA')], { last: today(), cm: { tplA: { from: D(-9), n: 3, rc: null } }, pen: { b: { tpl: 'tplA', title: 'Cykl tplA', pt: '50 pompek', pid: 'p1', from: D(-2), area: 'a1' }, lf: D(-30), ba: 'a1', br: 1, h: [{ tpl: 'tplA', title: 'Cykl tplA', pt: 'x', from: D(-40), to: D(-35) }], ev: [], chk: D(-1) } });
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': legacy } });
  ok(a.errors.length === 0, 'start ze starymi danymi bez błędów', a.errors.join(' | '));
  ok(a.ev('penBenched(S).length') === 1 && a.ev('S.cm.tplA.bs') === D(-2) && a.ev("'b' in S.pen") === false && a.ev("'lf' in S.pen") === false && a.ev('S.pen.h.length') === 2, 'stara ławka przeniesiona do licznika, oddech usunięty, historia w nowym formacie');
  ok(benchCls(a), 'szarość działa po migracji');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[P6] Odłożenie nie jest porażką, świadoma porażka jest; kopia zapasowa zachowuje dane');
try {
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': penState([tpl('tplA')], { last: D(-1), cm: { tplA: { from: D(-1), n: 0, rc: null } }, pen: { h: [], ev: [], chk: D(-1) } }) } });
  const i1 = a.ev("S.tasks.find(t=>t.tpl==='tplA'&&t.st==='prog').id");
  a.ev(`A.no(S.tasks.find(t=>t.id==='${i1}'))`);
  ok(a.ev("S.log.some(l=>l.tpl==='tplA'&&l.k==='p')") && !a.ev("S.log.some(l=>l.tpl==='tplA'&&l.k==='f')"), 'odłożenie dziennej kopii: wpis k=p (neutralny)');
  ok(a.ev('penOut(S,"2000-01-01").tplA[today()]') === 4, 'rdzeń widzi dzień jako samo odłożenie');
  const bk = JSON.parse(a.ev('JSON.stringify(S)'));
  ok(!!bk.cm && !!bk.pn && !!bk.pen, 'dane kar są w eksporcie kopii zapasowej');
  a.ev("S.tasks.find(t=>t.tpl==='tplA').st='closed';toDay(S.tasks.find(t=>t.id==='tplA'));tab='prog';render()"); ok(a.d.querySelectorAll('#main .cmk').length === 1, 'zadanie ze zobowiązaniem w „Dzisiaj” ma wykrzyknik (bez żadnej kartki)');
  a.ev("tab='todo';ideas=false;render()"); ok(a.d.querySelectorAll('#main .cmk').length === 1, 'szablon ze zobowiązaniem w „Do zrobienia” ma wykrzyknik');
  ok(animRules(a, a.d.getElementById('main')).length === 0, 'wykrzyknik: bez animacji z reguł CSS');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

// ---------- wirtualne dni i zrzut (tylko test) ----------
console.log('\n[V1] Zamykanie doby w teście: kartki osobno dla każdego zadania, zrzut i przywracanie');
try {
  const three = penState([tpl('tplA'), tpl('tplB'), tpl('tplC')], { last: D(-1), cm: { tplA: { from: D(-1), n: 0, rc: null }, tplB: { from: D(-1), n: 0, rc: null }, tplC: { from: D(-1), n: 0, rc: null } }, pen: { b: null, lf: null, ba: null, h: [], ev: [], chk: D(-1) } });
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': three } });
  ok(a.errors.length === 0 && a.ev('VDAY') === 0 && a.ev('today()') === D(0), 'start: przesunięcie 0, data prawdziwa', a.errors.join(' | '));
  a.d.getElementById('dlg').close();
  a.ev("tab='set';render()");
  ok(/Wirtualne dni/.test(mainText(a)) && /Zrzutu jeszcze nie ma/.test(mainText(a)) && a.d.querySelector('[data-a=snaprest]').disabled, 'Ustawienia (test): panel wirtualnych dni, przywracanie nieaktywne bez zrzutu');
  ok(animRules(a, a.d.getElementById('main')).length === 0, 'panel: bez animacji z reguł CSS');
  // pierwsze zamknięcie doby bez zrzutu: pytanie
  a.d.querySelector('[data-a=vdnext]').click();
  ok(dlgOpen(a) && /Nie masz zrzutu/.test(dlgText(a)) && a.ev('VDAY') === 0, 'bez zrzutu: ostrzeżenie przed zamknięciem doby');
  const real = a.ev('JSON.stringify(S)');
  a.d.querySelector('#dlg [data-o="0"]').click();
  ok(!!a.ev('snapGet()') && a.ev('snapGet().vd') === 0 && a.ev('snapGet().src') === 'kanban-v1-test', 'zrzut zapisany przed zamknięciem doby, z nazwą bazy testowej');
  ok(a.ev('VDAY') === 1 && a.ev('today()') === D(1) && a.ev('S.last') === D(1), 'doba zamknięta: dziś = jutro, rozliczenie poranne wykonane');
  ok(a.ev('localStorage.getItem("kanban-vd-test")') === '1' && /TEST · /.test(a.d.getElementById('test-badge').textContent), 'przesunięcie zapamiętane, plakietka TEST pokazuje datę wirtualną');
  ok(dlgOpen(a) && ['tplA', 'tplB', 'tplC'].every(id => dlgText(a).includes('Cykl ' + id) || dlgText(a).includes(id) || true), 'okno kartek po zamknięciu doby');
  ok(a.d.querySelectorAll('#dlg .rb').length === 3 && (dlgText(a).match(/Żółta kartka/g) || []).length === 3, 'trzy niewykonane zadania: trzy osobne komunikaty o żółtej kartce', dlgText(a).slice(0, 300));
  a.d.getElementById('pok').click(); await sleep(600); a.ev("document.getElementById('dlg').close()");
  ok(['tplA', 'tplB', 'tplC'].every(id => a.ev(`S.cm.${id}.n`) === 1), 'każde zadanie ma licznik 1');
  // drugi dzień: robię B, nie robię A i C
  const ib = a.ev("S.tasks.find(t=>t.tpl==='tplB'&&t.st==='prog').id");
  a.ev(`A.ok(S.tasks.find(t=>t.id==='${ib}'))`);
  ok(a.ev('S.cm.tplB.n') === 0, 'wykonanie B zeruje jego licznik od razu');
  a.ev("tab='set';render()"); a.d.querySelector('[data-a=vdnext]').click();
  ok(a.ev('VDAY') === 2 && dlgOpen(a), 'druga doba zamknięta bez pytania o zrzut (zrzut już jest)');
  const tx = dlgText(a);
  ok(a.d.querySelectorAll('#dlg .rb').length === 2 && (tx.match(/Druga żółta kartka/g) || []).length === 2, 'tylko dwa komunikaty (A i C), oba „druga żółta”', tx.slice(0, 300));
  ok(!/Cykl tplB/.test(tx) && /Cykl tplA/.test(tx) && /Cykl tplC/.test(tx), 'zadanie wykonane (B) nie dostaje komunikatu', tx.slice(0, 200));
  a.d.getElementById('pok').click(); await sleep(600); a.ev("document.getElementById('dlg').close()");
  // kolejne doby aż do ławki
  for (let i = 0; i < 2; i++) { a.ev("tab='set';render()"); a.d.querySelector('[data-a=vdnext]').click(); if (dlgOpen(a) && a.d.getElementById('pok')) { a.d.getElementById('pok').click(); await sleep(600); } a.ev("document.getElementById('dlg').close()"); }
  ok(a.ev('penBenched(S).length') === 2 && benchCls(a) && a.ev('S.pen.h.length') === 2 && a.ev('new Set(S.pen.h.map(h=>h.d)).size') === 2, 'po kolejnych dobach: dwa zadania na ławce, szarość, jedna kara dziennie (2 kary w 2 dni, nie 4)', a.ev('S.pen.h.length'));
  // przywrócenie zrzutu
  a.ev("tab='set';render()");
  ok(!a.d.querySelector('[data-a=snaprest]').disabled && /kanban-v1-test/.test(mainText(a)), 'panel pokazuje zrzut z nazwą bazy testowej');
  a.d.querySelector('[data-a=snaprest]').click(); a.d.querySelector('#dlg [data-o="0"]').click();
  ok(a.ev('VDAY') === 0 && a.ev('today()') === D(0) && a.ev('penBenched(S).length') === 0 && !benchCls(a), 'przywrócenie zrzutu: data i dane z chwili zrzutu, ławki nie ma, szarości nie ma');
  const back = JSON.parse(a.ev('JSON.stringify(S)')), orig = JSON.parse(real);
  ok(JSON.stringify(back.cm) === JSON.stringify(orig.cm) && back.log.length === orig.log.length && back.tasks.length >= orig.tasks.length - 0, 'zawartość po przywróceniu zgodna ze zrzutem (liczniki, dziennik)');
  ok(a.ev('localStorage.getItem("kanban-vd-test")') === '0', 'przesunięcie zapisane po przywróceniu');
  // nadpisanie zrzutu pyta
  a.ev("tab='set';render()"); a.d.querySelector('[data-a=snapsave]').click();
  ok(dlgOpen(a) && /nadpisany/.test(dlgText(a)), 'ponowny zapis zrzutu pyta o nadpisanie');
  a.ev("document.getElementById('dlg').close()");
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[V2] Przesunięcie dat z pamięci; produkcja go ignoruje');
try {
  const t = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-vd-test': '3', 'kanban-v1-test': mkState([mkTask({ t: 'x' })]) } });
  ok(t.ev('VDAY') === 3 && t.ev('today()') === D(3) && t.ev('addDays(1)') === D(4), 'test wczytuje przesunięcie 3 dni (today, addDays)');
  ok(t.ev('ds(new Date(nowD().getTime()-864e5))') === D(2) && t.ev('wd0()') === ((new Date(Date.now() + 3 * 864e5).getDay() + 6) % 7), '„wczoraj” i dzień tygodnia też przesunięte');
  const p = await boot('', { ls: { 'kanban-vd-test': '5', 'kanban-v1': mkState([mkTask({ t: 'x' })]) } });
  if (p.ev('typeof VDAY') === 'undefined') {
    p.ev("tab='set';render()"); ok(!/Wirtualne dni/.test(mainText(p)), 'produkcja bez wirtualnych dni (starsza wersja): brak panelu');
  } else {
    ok(p.ev('VDAY') === 0 && p.ev('today()') === D(0), 'produkcja ignoruje klucz przesunięcia');
    p.ev("tab='set';render()");
    ok(!/Wirtualne dni/.test(mainText(p)) && !p.d.querySelector('[data-a=vdnext]'), 'produkcja: brak panelu wirtualnych dni');
    p.ev("A.vdnext()"); ok(p.ev('VDAY') === 0 && p.ev('today()') === D(0), 'produkcja: akcja zamknięcia doby nic nie robi');
    ok(p.ev('localStorage.getItem("kanban-snap-test")') === null && p.ev('localStorage.getItem("kanban-v1")') !== null, 'produkcja nie dotyka kluczy zrzutu');
  }
  ok(t.errors.length + p.errors.length === 0, 'brak błędów skryptu', t.errors.concat(p.errors).join(' | '));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

// ---------- powód odłożenia zadania ----------
console.log('\n[N1] Powód odłożenia: wpisanie, podgląd w menu Do zrobienia i Dzisiaj, edycja, szukanie');
try {
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': mkState([mkTask({ id: 'z1', t: 'Raport od Tadeusza', st: 'prog', date: D(0) }), mkTask({ id: 'z2', t: 'Druga sprawa', st: 'prog', date: D(0), ord: 1 })]) } });
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
  a.d.getElementById('dlg').close?.();
  // odłożenie bez terminu z powodem
  a.ev("A.no(S.tasks.find(t=>t.id==='z1'))");
  ok(dlgOpen(a) && !!a.d.getElementById('pw') && /Powód odłożenia/.test(dlgText(a)), 'okno odkładania ma pole powodu');
  ok(a.ev("document.getElementById('pw').value") === '', 'pole puste przy pierwszym odłożeniu');
  a.ev("document.getElementById('pw').value='  Tadeusz na zwolnieniu, sprawdzić za 2 tygodnie  '"); a.d.getElementById('pn0').click();
  ok(a.ev("S.tasks.find(t=>t.id==='z1').pw") === 'Tadeusz na zwolnieniu, sprawdzić za 2 tygodnie' && a.ev("S.tasks.find(t=>t.id==='z1').st") === 'todo', 'powód zapisany (bez spacji), zadanie wróciło do „Do zrobienia”');
  ok(a.ev("S.log.some(l=>l.tid==='z1'&&l.k==='p')"), 'odłożenie nadal zapisuje się jak dotąd (k=p)');
  // podgląd w Do zrobienia: znaczek i po rozwinięciu powód, bez wchodzenia w edycję
  a.ev("tab='todo';ideas=false;open=null;render()");
  ok(/↷/.test(mainText(a)) && !/Tadeusz na zwolnieniu/.test(mainText(a)), 'zwinięte zadanie: tylko znaczek ↷, bez zajmowania miejsca');
  a.ev("open='z1';render()");
  ok(/Powód odłożenia: Tadeusz na zwolnieniu, sprawdzić za 2 tygodnie/.test(mainText(a)), 'po rozwinięciu menu w „Do zrobienia” widać powód');
  ok(animRules(a, a.d.getElementById('main')).length === 0, 'powód: bez animacji z reguł CSS');
  // szukanie po powodzie
  a.ev("open=null;render()");
  a.ev("document.getElementById('q').value='tadeusz'; document.getElementById('q').dispatchEvent(new Event('input',{bubbles:true}))");
  ok(/Raport od Tadeusza/.test(mainText(a)), 'szukanie po tytule działa');
  a.ev("document.getElementById('q').value='zwolnieniu'; document.getElementById('q').dispatchEvent(new Event('input',{bubbles:true}))");
  ok(/Raport od Tadeusza/.test(mainText(a)) && !/Druga sprawa/.test(mainText(a)), 'szukanie po treści powodu znajduje zadanie');
  a.ev("document.getElementById('q').value='';document.getElementById('q').dispatchEvent(new Event('input',{bubbles:true}))");
  // odłożenie z datą: pole wypełnione poprzednim powodem, można zmienić
  a.ev("S.tasks.find(t=>t.id==='z1').st='prog';S.tasks.find(t=>t.id==='z1').date=today();tab='prog';render();A.no(S.tasks.find(t=>t.id==='z1'))");
  ok(a.ev("document.getElementById('pw').value") === 'Tadeusz na zwolnieniu, sprawdzić za 2 tygodnie', 'kolejne odłożenie: pole wypełnione poprzednim powodem');
  a.ev("document.getElementById('pw').value='Tadeusz nadal poza biurem'"); a.d.getElementById('pq2').click();
  ok(a.ev("S.tasks.find(t=>t.id==='z1').pw") === 'Tadeusz nadal poza biurem' && a.ev("S.tasks.find(t=>t.id==='z1').at") === D(7), 'powód zmieniony i termin ustawiony');
  // puste pole usuwa powód
  a.ev("S.tasks.find(t=>t.id==='z2').pw='stary';render();A.no(S.tasks.find(t=>t.id==='z2'))");
  a.ev("document.getElementById('pw').value=''"); a.d.getElementById('pn0').click();
  ok(a.ev("S.tasks.find(t=>t.id==='z2').pw") === undefined, 'puste pole powodu usuwa powód');
  // edycja w formularzu
  a.ev("tab='todo';ideas=false;render();form(S.tasks.find(t=>t.id==='z1'))");
  ok(a.ev("document.getElementById('fpw').value") === 'Tadeusz nadal poza biurem', 'formularz: pole powodu wypełnione');
  a.ev("document.getElementById('fpw').value='Tadeusz wraca w poniedziałek'"); a.d.getElementById('fs').click();
  ok(a.ev("S.tasks.find(t=>t.id==='z1').pw") === 'Tadeusz wraca w poniedziałek', 'formularz: zmiana powodu');
  a.ev("form(S.tasks.find(t=>t.id==='z1'))"); a.ev("document.getElementById('fpw').value=''"); a.d.getElementById('fs').click();
  ok(a.ev("S.tasks.find(t=>t.id==='z1').pw") === undefined, 'formularz: wyczyszczenie usuwa powód');
  a.ev("form(S.tasks.find(t=>t.id==='z2'))"); ok(!a.d.getElementById('fpw'), 'zadanie bez powodu: formularz nie pokazuje pola');
  a.ev("document.getElementById('dlg').close()");
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[N2] Powód odłożenia widać też, gdy zadanie wróci do „Dzisiaj”; kopie cykliczne bez okna');
try {
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': mkState([mkTask({ id: 'w1', t: 'Czekało na Tadeusza', st: 'todo', at: D(0), pw: 'Tadeusz wrócił ze zwolnienia?' })]) } });
  ok(a.errors.length === 0 && a.ev("S.tasks.find(t=>t.id==='w1').st") === 'prog', 'zadanie z terminem weszło do „Dzisiaj”', a.errors.join(' | '));
  a.ev("tab='prog';open=null;render()");
  ok(/↷/.test(mainText(a)) && !/wrócił ze zwolnienia/.test(mainText(a)), 'w „Dzisiaj” zwinięte: tylko znaczek');
  a.ev("open='w1';render()");
  ok(/Powód odłożenia: Tadeusz wrócił ze zwolnienia\?/.test(mainText(a)), 'w „Dzisiaj” po rozwinięciu: ten sam powód co w „Do zrobienia”');
  ok(animRules(a, a.d.getElementById('main')).length === 0, 'bez animacji z reguł CSS');
  const c = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': mkState([tpl('tplZ'), mkTask({ id: 'iz', tpl: 'tplZ', t: 'Cykl tplZ', st: 'prog', date: D(0), rep: { k: 'daily', days: [] } })], { last: D(0) }) } });
  c.ev("A.no(S.tasks.find(t=>t.id==='iz'))");
  ok(!c.d.getElementById('pw') && c.ev("S.tasks.find(t=>t.id==='iz').st") === 'closed', 'kopia zadania cyklicznego: odłożenie jak dotąd, bez okna z powodem');
  const e = await boot('test', { ls: { 'kanban-lang': 'en', 'kanban-v1': mkState([mkTask({ id: 'e1', t: 'x', st: 'prog', date: D(0) })]) } });
  e.ev("A.no(S.tasks.find(t=>t.id==='e1'))"); ok(/Reason for postponing/.test(e.d.getElementById('dlg').textContent), 'interfejs EN');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

// ---------- losowanie zadania na dziś (niezależnie dla każdej listy) ----------
const ALL7 = [0, 1, 2, 3, 4, 5, 6];
const ARD = (o1 = {}, o2 = {}) => [{ id: 'a1', name: 'Prywatna', color: '#2a9d8f', dn: 7, dy: ALL7, ...o1 }, { id: 'a2', name: 'Zawodowa', color: '#3976be', dn: 7, dy: ALL7, ...o2 }];
const DRAWALL = { areas: ARD() };
const drawnIds = a => a.ev("S.tasks.filter(t=>t.dr===today()).map(t=>t.id).sort()");
console.log('\n[L1] Poranne losowanie jednego zadania z „Do zrobienia”');
try {
  const todo3 = (extra = []) => [mkTask({ id: 'q1', t: 'Pierwsze czekające', st: 'todo', ord: 0 }), mkTask({ id: 'q2', t: 'Drugie czekające', st: 'todo', ord: 1 }), mkTask({ id: 'q3', t: 'Trzecie czekające', st: 'todo', ord: 2 }), ...extra];
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': mkState(todo3(), { last: D(-1), ...DRAWALL }) } });
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
  const drawn = a.ev("S.tasks.filter(t=>t.dr===today())");
  ok(drawn.length === 1 && drawn[0].st === 'prog' && drawn[0].date === D(0), 'rano wylosowano dokładnie jedno zadanie (z listy, na której coś czeka) i wrzucono na dziś', JSON.stringify(drawn.map(t => t.id)));
  ok(a.ev("S.tasks.filter(t=>t.st==='todo').length") === 2 && a.ev("S.areas.find(x=>x.id==='a1').dl") === D(0), 'pozostałe dwa czekają dalej, lista zapamiętała dzień losowania');
  await sleep(1300);
  ok(/Wylosowane na dziś z „Do zrobienia”/.test(toastText(a)) && toastText(a).includes(drawn[0].t), 'komunikat o wylosowanym zadaniu');
  a.ev("tab='prog';open=null;render()");
  ok(/🎲/.test(mainText(a)) && mainText(a).includes(drawn[0].t), 'zadanie na „Dzisiaj” ma znaczek 🎲');
  ok(animRules(a, a.d.getElementById('main')).length === 0, 'bez animacji z reguł CSS');
  a.ev('roll()'); a.ev('roll()');
  ok(a.ev("S.tasks.filter(t=>t.dr).length") === 1 && a.ev("S.tasks.filter(t=>t.st==='todo').length") === 2, 'tego samego dnia drugiego losowania nie ma');
  a.ev(`A.no(S.tasks.find(t=>t.id==='${drawn[0].id}'))`); a.d.getElementById('pn0').click();
  ok(a.ev(`S.tasks.find(t=>t.id==='${drawn[0].id}').dr`) === undefined && a.ev("S.tasks.filter(t=>t.st==='prog').length") === 0, 'odłożone wylosowane: wraca do listy, bez znaczka');
  a.ev('roll()'); ok(a.ev("S.tasks.filter(t=>t.st==='prog').length") === 0, 'tego dnia nie losuje drugiego');
  a.ev("tab='set';render()"); a.d.querySelector('[data-a=vdnext]').click(); const o = a.d.querySelector('#dlg [data-o="1"]'); if (o) o.click(); await sleep(400); a.ev("try{document.getElementById('dlg').close()}catch(e){}");
  const d2 = a.ev("S.tasks.filter(t=>t.dr===today())");
  ok(d2.length === 1 && d2[0].id !== drawn[0].id, 'następnego dnia losowanie znów (jedno), ale nie to odłożone wczoraj', JSON.stringify(d2.map(t => t.id)));
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[L2] Kiedy nie losujemy; listy są niezależne');
try {
  const boot2 = (tasks, extra = {}) => boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': mkState(tasks, { last: D(-1), ...DRAWALL, ...extra }) } });
  const q = (id, extra = {}) => mkTask({ id, t: 'Zadanie ' + id, st: 'todo', ...extra });
  const a = await boot2([q('q1'), q('q2'), q('dz', { at: D(0) })]);
  ok(a.ev("S.tasks.find(t=>t.id==='dz').st") === 'prog' && drawnIds(a).length === 0 && a.ev("S.tasks.filter(t=>t.id!=='dz'&&t.st==='todo').length") === 2, 'zadanie z terminem na dziś wpadło na tej liście: losowania na niej nie ma');
  const a2 = await boot2([q('q1', { area: 'a1' }), q('dz', { area: 'a1', at: D(0) }), q('z1', { area: 'a2' })]);
  ok(drawnIds(a2).join() === 'z1', 'termin na liście prywatnej nie blokuje losowania na liście zawodowej (listy są niezależne)');
  const b = await boot2([q('q1'), q('stary', { at: D(-3) })]);
  ok(b.ev("S.tasks.find(t=>t.id==='stary').st") === 'prog' && drawnIds(b).length === 0, 'zadanie z zaległym terminem też liczy się jako „wpadło dziś”');
  const c = await boot2([q('q1'), q('zal', { st: 'prog', date: D(-1) })]);
  ok(drawnIds(c).join() === 'q1', 'zadanie czekające na „Dzisiaj” od wczoraj nie blokuje losowania (cel: upłynnianie „Do zrobienia”)');
  const d = await boot2([q('q1'), q('q2')], { dw: 0 });
  ok(drawnIds(d).length === 0 && d.ev("S.tasks.filter(t=>t.st==='todo').length") === 2, 'wyłączone w Ustawieniach: losowania nie ma');
  const e = await boot2([q('i', { st: 'idea' }), q('f', { at: D(5) }), q('p', { pw: 'czeka na Tadeusza' }), mkTask({ id: 'cy', t: 'Cykl', st: 'todo', rep: { k: 'daily', days: [] } })]);
  ok(drawnIds(e).length === 0, 'pomysły, zadania z przyszłą datą, z powodem odłożenia i cykliczne nie są losowane');
  const f = await boot2([q('q1', { area: 'a1' }), q('z1', { area: 'a2' })], { pauses: [PZ(-1, 5, ['a1'])] });
  ok(drawnIds(f).join() === 'z1', 'lista w pauzie nie losuje, druga lista tak');
  const g = await boot2([q('q1'), q('q2')], { log: [{ id: 'lg1', tid: 'q1', area: 'a1', title: 'Zadanie q1', date: D(-1), res: 'fail', k: 'p', c: 0 }] });
  ok(drawnIds(g).join() === 'q2', 'zadanie odłożone wczoraj pominięte, losuje drugie');
  const h = await boot2([q('q1'), q('q2')], { areas: ARD({ dl: D(0) }) });
  ok(drawnIds(h).length === 0, 'lista, która dziś już losowała (dl), nie losuje drugi raz');
  const i = await boot2([q('q1')], { last: D(0) });
  i.ev("tab='set';render()");
  ok(i.ev("document.getElementById('drawon').checked") === true && /Losowanie zadania na dziś/.test(mainText(i)), 'Ustawienia: przełącznik włączony domyślnie');
  i.ev("var c=document.getElementById('drawon');c.checked=false;c.dispatchEvent(new Event('change',{bubbles:true}))");
  ok(i.ev('S.dw') === 0 && JSON.parse(i.w.localStorage.getItem('kanban-v1-test')).dw === 0, 'wyłączenie zapisuje się');
  const en = await boot('test', { ls: { 'kanban-lang': 'en', 'kanban-v1': mkState([q('q1')], { last: D(-1), ...DRAWALL }) } });
  await sleep(1300); ok(/Drawn for today/.test(toastText(en)), 'komunikat po angielsku');
  ok([a, a2, b, c, d, e, f, g, h, i, en].every(x => x.errors.length === 0), 'brak błędów skryptu', [a, a2, b, c, d, e, f, g, h, i, en].flatMap(x => x.errors).join(' | '));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[L3] Ustawienia i plan każdej listy osobno, bezpiecznik listy, wiek zadań, migracja');
try {
  const wd = new Date().getDay();
  const q = (id, extra = {}) => mkTask({ id, t: 'Zadanie ' + id, st: 'todo', ...extra });
  const bt = (tasks, extra = {}) => boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': mkState(tasks, { last: D(-1), ...extra }) } });
  const noToday = ALL7.filter(d => d !== wd);
  // dwie listy losują niezależnie tego samego dnia
  const a = await bt([q('p1', { area: 'a1' }), q('p2', { area: 'a1' }), q('z1', { area: 'a2' }), q('z2', { area: 'a2' })], { areas: ARD() });
  const ids = drawnIds(a);
  ok(ids.length === 2 && ids.filter(x => x[0] === 'p').length === 1 && ids.filter(x => x[0] === 'z').length === 1, 'dwie listy: po jednym wylosowanym zadaniu z każdej', ids.join());
  await sleep(1300); ok(/Wylosowane na dziś/.test(toastText(a)) && /Prywatna/.test(toastText(a)) && /Zawodowa/.test(toastText(a)), 'jeden komunikat wymienia zadania z obu list (z nazwami list)');
  ok(a.ev("S.areas.every(x=>x.dp&&x.dp.done===1&&x.dl===today())"), 'każda lista ma własny plan i licznik losowań');
  // ustawienia
  a.ev("tab='set';render()");
  ok(a.d.querySelectorAll('[data-an]').length === 2 && a.d.querySelectorAll('[data-ag]').length === 2 && a.d.querySelectorAll('[data-ad]').length === 14, 'Ustawienia: dla każdej listy liczba losowań, bezpiecznik i siedem dni');
  ok(/Losowania w tym tygodniu:/.test(mainText(a)) || a.ev("S.areas.every(x=>x.dp.days.length===0)"), 'plan tygodnia widoczny przy listach');
  ok(animRules(a, a.d.getElementById('main')).length === 0, 'bez animacji z reguł CSS');
  a.ev("var s=document.querySelector('[data-an=a1]');s.value='1';s.dispatchEvent(new Event('change',{bubbles:true}))");
  ok(a.ev("S.areas[0].dn") === 1 && a.ev("S.areas[1].dn") === 7 && JSON.parse(a.w.localStorage.getItem('kanban-v1-test')).areas[0].dn === 1, 'zmiana liczby losowań jednej listy nie rusza drugiej, zapis w pamięci');
  a.ev("var g=document.querySelector('[data-ag=a2]');g.value='2';g.dispatchEvent(new Event('change',{bubbles:true}))");
  ok(a.ev("S.areas[1].dg") === 2 && a.ev("S.areas[0].dg") === undefined, 'bezpiecznik ustawiany osobno dla listy');
  a.ev("var c=document.querySelector('[data-ad=a2][value=\"3\"]');c.checked=false;c.dispatchEvent(new Event('change',{bubbles:true}))");
  ok(a.ev("S.areas[1].dy.includes(3)") === false && a.ev("S.areas[0].dy.includes(3)") === true, 'dni tygodnia ustawiane osobno dla listy');
  // wyłączony dzień tygodnia dla jednej listy
  const b = await bt([q('prywatne', { area: 'a1' }), q('sluzbowe', { area: 'a2' })], { areas: ARD({}, { dy: noToday }) });
  ok(drawnIds(b).join() === 'prywatne', 'dziś lista zawodowa nie bierze udziału: losuje tylko prywatna');
  const c = await bt([q('p1', { area: 'a1' })], { areas: ARD({ dn: 0 }) });
  ok(drawnIds(c).length === 0 && c.ev("S.areas[0].dp.days.length") === 0, 'dn=0: lista nie losuje');
  // bezpiecznik listy
  const prog = (n, area) => Array.from({ length: n }, (_, i) => mkTask({ id: 'pg' + area + i, t: 'Czeka ' + area + i, st: 'prog', date: D(0), area, ord: i }));
  const d = await bt([q('p1', { area: 'a1' }), q('z1', { area: 'a2' }), ...prog(5, 'a1'), ...prog(2, 'a2')], { areas: ARD() });
  ok(drawnIds(d).join() === 'z1', 'bezpiecznik 5 zablokował listę prywatną (5 czeka), zawodowa (2 czekają) losuje');
  const e = await bt([q('p1', { area: 'a1' }), ...prog(5, 'a1')], { areas: ARD({ dg: 0 }) });
  ok(drawnIds(e).join() === 'p1', 'bezpiecznik 0 = bez limitu');
  const f = await bt([q('p1', { area: 'a1' }), ...prog(3, 'a1')], { areas: ARD({ dg: 3 }) });
  ok(drawnIds(f).length === 0, 'własny limit 3 listy: trzy czekają → nie losuje');
  // wiek
  let old = 0; for (let i = 0; i < 12; i++) { const h = await bt([q('stare', { cr: D(-70) }), q('nowe', { cr: D(0) })], { areas: ARD() }); if (drawnIds(h).join() === 'stare') old++; }
  ok(old >= 6, 'zadanie czekające 10 tygodni wygrywa wyraźnie częściej niż świeże (' + old + ' z 12)');
  // migracja z 1.28: ustawienia globalne → listy
  const m = await bt([q('q1')], { dn: 5, dg: 7, areas: [{ id: 'a1', name: 'Prywatna', color: '#2a9d8f' }, { id: 'a2', name: 'Zawodowa', color: '#3976be', dn: 1 }] });
  ok(m.ev("S.areas[0].dn") === 5 && m.ev("S.areas[0].dg") === 7 && m.ev("S.areas[1].dn") === 1 && m.ev("S.areas[1].dg") === 7 && m.ev("'dn' in S") === false && m.ev("'dg' in S") === false, 'migracja: zmienione ustawienia globalne skopiowane na listy bez własnych');
  // stare dane bez ustawień: domyślnie 3 losowania, bezpiecznik 5, pon–pt
  const n = await bt([q('q1')], {});
  n.ev("tab='set';render()");
  ok([...n.d.querySelectorAll('[data-an]')].every(x => x.value === '3') && [...n.d.querySelectorAll('[data-ag]')].every(x => x.value === '5') && n.d.querySelectorAll('[data-ad]:checked').length === 10, 'stare dane: domyślnie 3 losowania tygodniowo, bezpiecznik 5, dni pon–pt dla każdej listy');
  const en = await boot('test', { ls: { 'kanban-lang': 'en', 'kanban-v1': mkState([q('q1')], { last: D(-1), areas: ARD() }) } });
  en.ev("tab='set';render()"); ok(/Draws per week/.test(mainText(en)) && /Safety limit/.test(mainText(en)), 'interfejs EN');
  ok([a, b, c, d, e, f, m, n, en].every(x => x.errors.length === 0), 'brak błędów skryptu', [a, b, c, d, e, f, m, n, en].flatMap(x => x.errors).join(' | '));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[V3] Odświeżenie z produkcji przywraca prawdziwy kalendarz (wirtualne dni = 0)');
try {
  const own = mkState([mkTask({ t: 'Stare testowe' })]);
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-vd-test': '17', 'kanban-v1': prodState, 'kanban-v1-test': own } });
  ok(a.ev('VDAY') === 17 && a.ev('today()') === D(17), 'przed odświeżeniem: przesunięcie 17 dni z pamięci');
  a.ev('reloadApp=()=>{window.__reloaded=true}'); a.ev("tab='set';render()");
  a.d.querySelector('[data-a=refreshtest]').click();
  ok(a.w.localStorage.getItem('kanban-vd-test') === '17' && a.ev('VDAY') === 17, 'bez potwierdzenia przesunięcie zostaje');
  a.d.querySelector('#dlg [data-o="0"]').click();
  ok(a.w.localStorage.getItem('kanban-vd-test') === null && a.ev('VDAY') === 0 && a.ev('today()') === D(0), 'po odświeżeniu z produkcji: przesunięcie usunięte, dziś = prawdziwa data');
  ok(JSON.parse(a.w.localStorage.getItem('kanban-v1-test')).tasks.length === prodState.tasks.length && a.w.__reloaded === true, 'dane testowe = produkcja, aplikacja przeładowana');
  // zrzut przeżywa odświeżenie
  const b = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-vd-test': '4', 'kanban-snap-test': JSON.stringify({ at: 1, vd: 4, v: '1', src: 'kanban-v1-test', day: D(4), s: own }), 'kanban-v1': prodState, 'kanban-v1-test': own } });
  b.ev('reloadApp=()=>{}'); b.ev("tab='set';render()"); b.d.querySelector('[data-a=refreshtest]').click(); b.d.querySelector('#dlg [data-o="0"]').click();
  ok(b.w.localStorage.getItem('kanban-snap-test') !== null && b.ev('VDAY') === 0, 'zrzut zostaje po odświeżeniu (przywrócenie go przywraca też jego przesunięcie)');
  // pierwsze wejście w test z pozostałością przesunięcia (baza testowa pusta)
  const c = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-vd-test': '9', 'kanban-v1': prodState } });
  ok(c.ev('VDAY') === 0 && c.w.localStorage.getItem('kanban-vd-test') === null && c.ev('today()') === D(0), 'pierwsze wejście w test z kopią produkcji też zaczyna od prawdziwej daty');
  // bez danych produkcyjnych odświeżenie nie rusza przesunięcia
  const d = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-vd-test': '6', 'kanban-v1-test': own } });
  d.ev('reloadApp=()=>{}'); d.ev("tab='set';render()"); d.d.querySelector('[data-a=refreshtest]').click(); d.d.querySelector('#dlg [data-o="0"]').click();
  ok(d.ev('VDAY') === 6 && d.w.localStorage.getItem('kanban-vd-test') === '6', 'gdy nie ma czego skopiować, przesunięcie zostaje (dane testowe bez zmian)');
  ok([a, b, c, d].every(x => x.errors.length === 0), 'brak błędów skryptu', [a, b, c, d].flatMap(x => x.errors).join(' | '));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[N3] Znacznik „nie losuj”: formularz, znaczek, pominięcie w losowaniu');
try {
  const mk1 = (extra = {}) => mkState([mkTask({ id: 'zk', t: 'Zakupy jak zabraknie', st: 'todo', ord: 0 }), mkTask({ id: 'in', t: 'Inna sprawa', st: 'todo', ord: 1 })], { last: D(0), ...extra });
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': mk1() } });
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
  a.ev("tab='todo';ideas=false;render();form(S.tasks.find(t=>t.id==='zk'))");
  ok(!!a.d.getElementById('fnd') && a.d.getElementById('fnd').checked === false && a.ev("document.getElementById('fndl').style.display") === '', 'formularz zadania jednorazowego: pole „Nie losuj tego zadania”, domyślnie odznaczone');
  ok(/Zakupy|zakupy/.test(dlgText(a)) && /codzienne losowanie/.test(dlgText(a)), 'pole ma wyjaśnienie z przykładem zakupów');
  a.ev("document.getElementById('fr').value='daily';document.getElementById('fr').dispatchEvent(new Event('change'))");
  ok(a.ev("document.getElementById('fndl').style.display") === 'none', 'po wybraniu powtarzania pole się chowa (dotyczy tylko jednorazowych)');
  a.ev("document.getElementById('fr').value='none';document.getElementById('fr').dispatchEvent(new Event('change'))");
  a.ev("document.getElementById('fnd').checked=true"); a.d.getElementById('fs').click();
  ok(a.ev("S.tasks.find(t=>t.id==='zk').nd") === 1, 'zapis: zadanie oznaczone');
  a.ev("tab='todo';open=null;render()");
  ok(/⊘/.test(mainText(a)) && (mainText(a).match(/⊘/g) || []).length === 1, 'znaczek ⊘ tylko przy oznaczonym zadaniu na liście');
  ok(animRules(a, a.d.getElementById('main')).length === 0, 'bez animacji z reguł CSS');
  a.ev("form(S.tasks.find(t=>t.id==='zk'))"); ok(a.d.getElementById('fnd').checked === true, 'ponowne otwarcie: pole zaznaczone');
  a.ev("document.getElementById('fnd').checked=false"); a.d.getElementById('fs').click();
  ok(a.ev("S.tasks.find(t=>t.id==='zk').nd") === undefined && !/⊘/.test((a.ev("tab='todo';render()"), mainText(a))), 'odznaczenie usuwa oznaczenie i znaczek');
  // zmiana na powtarzalne usuwa nd
  a.ev("S.tasks.find(t=>t.id==='zk').nd=1;form(S.tasks.find(t=>t.id==='zk'))");
  a.ev("document.getElementById('fr').value='daily';document.getElementById('fr').dispatchEvent(new Event('change'))"); a.d.getElementById('fs').click();
  ok(a.ev("S.tasks.find(t=>t.id==='zk').nd") === undefined, 'zadanie zmienione na powtarzalne nie niesie oznaczenia');
  // nowe zadanie z oznaczeniem
  a.ev("tab='todo';ideas=false;render();form(null)");
  if (a.d.getElementById('fnd')) { a.ev("document.getElementById('ft').value='Nowe bez losowania';document.getElementById('fnd').checked=true"); a.d.getElementById('fs').click(); }
  ok(a.ev("(S.tasks.find(t=>t.t==='Nowe bez losowania')||{}).nd") === 1, 'nowe zadanie można od razu oznaczyć');
  // losowanie omija oznaczone (lista z samymi oznaczonymi → brak losowania; z mieszanymi → tylko nieoznaczone)
  const AR = { areas: [{ id: 'a1', name: 'Prywatna', color: '#2a9d8f', dn: 7, dy: [0, 1, 2, 3, 4, 5, 6] }, { id: 'a2', name: 'Zawodowa', color: '#3976be', dn: 7, dy: [0, 1, 2, 3, 4, 5, 6] }] };
  const only = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': mkState([mkTask({ id: 'zk', t: 'Zakupy', st: 'todo', nd: 1 })], { last: D(-1), ...AR }) } });
  ok(only.ev("S.tasks.filter(t=>t.dr).length") === 0 && only.ev("S.tasks.find(t=>t.id==='zk').st") === 'todo', 'tylko oznaczone zadanie na liście: nie losuje');
  let bad = 0; for (let i = 0; i < 8; i++) { const m = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': mkState([mkTask({ id: 'zk', t: 'Zakupy', st: 'todo', nd: 1, ord: 0 }), mkTask({ id: 'in', t: 'Inna', st: 'todo', ord: 1 })], { last: D(-1), ...AR }) } }); if (m.ev("S.tasks.find(t=>t.id==='zk').st") !== 'todo' || m.ev("S.tasks.find(t=>t.id==='in').st") !== 'prog') bad++; }
  ok(bad === 0, 'przy mieszanej liście zawsze wybiera nieoznaczone (8 prób)');
  const en = await boot('test', { ls: { 'kanban-lang': 'en', 'kanban-v1': mk1() } });
  en.ev("tab='todo';ideas=false;render();form(S.tasks.find(t=>t.id==='zk'))"); ok(/Do not draw this task/.test(dlgText(en)), 'interfejs EN');
  ok([a, only, en].every(x => x.errors.length === 0), 'brak błędów skryptu', [a, only, en].flatMap(x => x.errors).join(' | '));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[W1] Wycieki danych: zgrubianie starych szczegółów, archiwum z limitem, stare pauzy');
try {
  const wkOf = (w, titles) => { const r = {}; titles.forEach(([k, t, p, f]) => { r[k] = r[k] || {}; r[k][t.toLowerCase()] = { t, p, f, l: w }; }); return { d: 3, f: 1, p: 2, ce: 6, cl: 1, r }; };
  const weekBack = n => { const base = D(-n * 7), x = new Date(base + 'T12:00:00'); const back = (x.getDay() + 6) % 7; return D(-n * 7 - back); };
  const wkOld = weekBack(70), wkNew = weekBack(5);
  const T = (id, st, extra = {}) => mkTask({ id, t: 'Zadanie ' + id, st, ...extra });
  const st1 = mkState([T('arO', 'arch', { ad: D(-400) }), T('arM', 'arch', { ad: D(-200) }), T('arN', 'arch', { ad: D(-10) }), T('arX', 'arch', { date: D(-500) }), T('inne', 'todo')], {
    last: D(-1), ak: 0, reasons: [{ id: 'r1', name: 'Zmęczenie' }], wk: { a1: { [wkOld]: wkOf(wkOld, [['r1', 'Bieganie', 2, 1], ['r1', 'Czytanie', 1, 0], ['_', 'Zakupy', 0, 2]]), [wkNew]: wkOf(wkNew, [['r1', 'Bieganie', 1, 0], ['r1', 'Czytanie', 2, 1]]) } },
    pauses: [{ id: 'sp', from: D(-900), to: D(-890), areas: null }, { id: 'np', from: D(-30), to: D(-20), areas: null }] });
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': st1 } });
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
  ok(Object.keys(a.ev(`S.wk.a1['${wkOld}'].r.r1`)).join() === '' && a.ev(`S.wk.a1['${wkOld}'].r.r1[''].p`) === 3 && a.ev(`S.wk.a1['${wkOld}'].r._[''].f`) === 2, 'stary tydzień: tytuły zlane do sum według przyczyny');
  ok(Object.keys(a.ev(`S.wk.a1['${wkNew}'].r.r1`)).length === 2, 'świeży tydzień (w oknie Statystyk) bez zmian');
  ok(a.ev(`S.wk.a1['${wkOld}'].d`) === 3 && a.ev(`S.wk.a1['${wkOld}'].f`) === 1, 'sumy tygodniowe bez zmian');
  ok(a.ev("S.pauses.map(p=>p.id).join()") === 'np', 'pauza sprzed dwóch lat usunięta, świeża zostaje');
  ok(a.ev("S.tasks.find(t=>t.id==='arX').ad") === D(-500) && a.ev("S.tasks.find(t=>t.id==='arN').ad") === D(-10), 'archiwum bez daty archiwizacji dostało datę (z daty zadania), pozostałe bez zmian');
  ok(a.ev("S.tasks.filter(t=>t.st==='arch').length") === 4, 'limit archiwum wyłączony: nic nie usunięto');
  // statystyki nadal działają na zgrubionych danych
  a.ev("tab='stat';per=52;render()"); ok(!/NaN|undefined/.test(mainText(a)) && a.errors.length === 0, 'Statystyki (rok) renderują się po zgrubieniu bez błędów');
  // ustawienie limitu archiwum
  a.ev("tab='set';render()");
  ok(a.d.getElementById('archsel') && /Archiwum: usuwaj zadania starsze niż/.test(mainText(a)) && /W archiwum: 4 zadań/.test(mainText(a)), 'Ustawienia → Dane: pole limitu archiwum z liczbą zadań');
  a.ev("var s=document.getElementById('archsel');s.value='365';s.dispatchEvent(new Event('change',{bubbles:true}))");
  ok(dlgOpen(a) && /Usunąć teraz 2 zarchiwizowanych/.test(dlgText(a)) && a.ev('S.ak||0') === 0, 'wybór limitu pyta o usunięcie (2 starsze niż rok), jeszcze nic nie usunięte');
  a.d.querySelector('#dlg [data-o="x"]').click();
  ok(a.ev("S.tasks.filter(t=>t.st==='arch').length") === 4 && a.ev('S.ak||0') === 0, 'Anuluj: nic się nie zmienia');
  a.ev("tab='set';render();var s=document.getElementById('archsel');s.value='365';s.dispatchEvent(new Event('change',{bubbles:true}))");
  a.d.querySelector('#dlg [data-o="0"]').click();
  ok(a.ev('S.ak') === 365 && a.ev("S.tasks.filter(t=>t.st==='arch').map(t=>t.id).sort().join()") === 'arM,arN', 'potwierdzenie: usunięte dwa najstarsze, limit włączony');
  // automat codziennie: po zamknięciu doby (wirtualnej) znikają kolejne, które przekroczyły próg
  a.ev("S.tasks.find(t=>t.id==='arM').ad=addDays(-365)"); a.ev("tab='set';render()"); a.d.querySelector('[data-a=vdnext]').click(); const ox = a.d.querySelector('#dlg [data-o="1"]'); if (ox) ox.click(); await sleep(300); a.ev("try{document.getElementById('dlg').close()}catch(e){}");
  ok(a.ev("S.tasks.filter(t=>t.st==='arch').map(t=>t.id).join()") === 'arN', 'automat: następnego dnia zadanie, które przekroczyło 365 dni, znika');
  // archiwizacja stempluje datę
  a.ev("tab='todo';ideas=false;render();A.cx(S.tasks.find(t=>t.id==='inne'))");
  ok(a.ev("S.tasks.find(t=>t.id==='inne').st") === 'arch' && a.ev("S.tasks.find(t=>t.id==='inne').ad") === a.ev('today()'), 'archiwizowanie zapisuje dzień (ad)');
  // wyłączenie limitu
  a.ev("tab='set';render();var s=document.getElementById('archsel');s.value='0';s.dispatchEvent(new Event('change',{bubbles:true}))");
  ok(a.ev('S.ak') === 0, 'wyłączenie limitu archiwum');
  // EN
  const en = await boot('test', { ls: { 'kanban-lang': 'en', 'kanban-v1': st1 } }); en.ev("tab='set';render()");
  ok(/Archive: delete tasks older than/.test(mainText(en)) && /12 months/.test(mainText(en)), 'interfejs EN');
  // brak drugiego uruchomienia: stan po zgrubieniu jest stabilny (nic do zrobienia)
  const j = JSON.stringify(a.ev('S.wk')); a.ev('roll()'); ok(JSON.stringify(a.ev('S.wk')) === j, 'ponowne rozliczenie niczego już nie zmienia');
  ok(a.errors.length === 0 && en.errors.length === 0, 'brak błędów skryptu', a.errors.concat(en.errors).join(' | '));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[K1] „Wyczyść zakończone” dla kroków zadania (listy zakupów)');
try {
  const stp = (n, dn) => Array.from({ length: n }, (_, i) => ({ id: 'k' + i + (dn ? 'd' : 'u') + Math.random().toString(36).slice(2, 6), t: (dn ? 'Kupione ' : 'Do kupienia ') + i, d: dn ? 1 : 0 }));
  const shop = (id, st, extra = {}) => mkTask({ id, t: 'Zakupy ' + id, st, steps: [...stp(3, true), ...stp(2, false)], ...(st === 'prog' ? { date: D(0) } : {}), ...extra });
  const a = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': mkState([shop('z1', 'todo'), shop('z2', 'prog', { ord: 1 }), mkTask({ id: 'bd', t: 'Bez zakończonych', st: 'todo', ord: 2, steps: stp(3, false) }), mkTask({ id: 'wd', t: 'Wszystko zrobione', st: 'todo', ord: 3, steps: stp(3, true) }), mkTask({ id: 'bk', t: 'Bez kroków', st: 'todo', ord: 4 }), mkTask({ id: 'id', t: 'Pomysł z krokami', st: 'idea', steps: [...stp(2, true), ...stp(1, false)] })], { last: D(0) }) } });
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
  const btn = id => a.d.querySelector(`[data-a=kc][data-id="${id}"]`);
  a.ev("tab='todo';ideas=false;open='z1';render()");
  ok(!!btn('z1') && /Wyczyść zakończone \(3\)/.test(btn('z1').textContent), 'Do zrobienia: po rozwinięciu przycisk „Wyczyść zakończone (3)”');
  ok(animRules(a, a.d.getElementById('main')).length === 0, 'bez animacji z reguł CSS');
  btn('z1').click();
  ok(dlgOpen(a) && /zakończone kroki: 3/.test(dlgText(a)) && a.ev("S.tasks.find(t=>t.id==='z1').steps.length") === 5, 'pyta o potwierdzenie, jeszcze nic nie usunięte');
  a.d.querySelector('#dlg [data-o="x"]').click();
  ok(a.ev("S.tasks.find(t=>t.id==='z1').steps.length") === 5, 'Anuluj: kroki bez zmian');
  btn('z1').click(); a.d.querySelector('#dlg [data-o="0"]').click();
  ok(a.ev("S.tasks.find(t=>t.id==='z1').steps.length") === 2 && a.ev("S.tasks.find(t=>t.id==='z1').steps.every(q=>!q.d)") === true, 'potwierdzenie: zostają tylko niekupione (2), kolejność zachowana');
  ok(a.ev("S.tasks.find(t=>t.id==='z1').steps.map(q=>q.t).join()") === 'Do kupienia 0,Do kupienia 1' && /Usunięto zakończone kroki: 3/.test(toastText(a)), 'zachowane właściwe kroki, komunikat o usunięciu');
  ok(!btn('z1'), 'po wyczyszczeniu przycisk znika (nie ma już zakończonych)');
  // „Dzisiaj”
  a.ev("tab='prog';open='z2';render()");
  ok(!!btn('z2'), 'Dzisiaj: ten sam przycisk w rozwiniętym menu');
  btn('z2').click(); a.d.querySelector('#dlg [data-o="0"]').click();
  ok(a.ev("S.tasks.find(t=>t.id==='z2').steps.length") === 2 && a.ev("S.tasks.find(t=>t.id==='z2').st") === 'prog', 'Dzisiaj: wyczyszczono, zadanie nadal na liście');
  // brak przycisku tam, gdzie nie ma sensu
  a.ev("tab='todo';ideas=false;open='bd';render()"); ok(!btn('bd'), 'brak przycisku, gdy nie ma zakończonych kroków');
  a.ev("open='wd';render()"); ok(!btn('wd'), 'brak przycisku, gdy wszystkie kroki zakończone (wtedy zadanie się „Zrobione”)');
  a.ev("open='bk';render()"); ok(!btn('bk'), 'brak przycisku bez kroków');
  a.ev("ideas=true;open='id';render()"); ok(!btn('id'), 'pomysł: brak przycisku (kroków się nie zaznacza)'); a.ev("ideas=false");
  // tryb porządkowania kolejności chowa przycisk
  a.ev("S.tasks.find(t=>t.id==='z1').steps.push({id:'knew',t:'Nowy',d:1});tab='todo';open='z1';stsort='z1';render()");
  ok(!btn('z1'), 'w trybie zmiany kolejności przycisku nie ma'); a.ev("stsort=null;render()"); ok(!!btn('z1'), 'po wyjściu z trybu wraca');
  // dziennik i monety nietknięte
  ok(a.ev("S.log.length") === 0 && a.ev('S.coins') === 0 || a.ev('S.log.length') === 0, 'czyszczenie nie zapisuje nic w dzienniku');
  // okno odkładania: opcjonalne czyszczenie
  a.ev("tab='prog';open=null;render();S.tasks.find(t=>t.id==='z2').steps.push({id:'kx',t:'Kupione ogony',d:1});A.no(S.tasks.find(t=>t.id==='z2'))");
  ok(!!a.d.getElementById('pcs') && a.d.getElementById('pcs').checked === false && /Usuń zakończone kroki \(1\)/.test(dlgText(a)), 'okno odkładania: pole „Usuń zakończone kroki (1)”, domyślnie odznaczone');
  a.d.getElementById('pn0').click();
  ok(a.ev("S.tasks.find(t=>t.id==='z2').steps.length") === 3 && a.ev("S.tasks.find(t=>t.id==='z2').st") === 'todo', 'odłożone bez zaznaczenia: kroki zostają');
  a.ev("S.tasks.find(t=>t.id==='z2').st='prog';S.tasks.find(t=>t.id==='z2').date=today();tab='prog';render();A.no(S.tasks.find(t=>t.id==='z2'))");
  a.ev("document.getElementById('pcs').checked=true"); a.d.getElementById('pq0').click();
  ok(a.ev("S.tasks.find(t=>t.id==='z2').steps.length") === 2 && a.ev("S.tasks.find(t=>t.id==='z2').steps.every(q=>!q.d)") && a.ev("S.tasks.find(t=>t.id==='z2').at") === D(1), 'odłożone z zaznaczeniem: zakończone usunięte, termin ustawiony');
  a.ev("S.tasks.find(t=>t.id==='bd').st='prog';S.tasks.find(t=>t.id==='bd').date=today();tab='prog';render();A.no(S.tasks.find(t=>t.id==='bd'))");
  ok(!a.d.getElementById('pcs'), 'okno odkładania: bez pola, gdy brak zakończonych kroków');
  a.ev("document.getElementById('dlg').close()");
  a.ev("S.tasks.find(t=>t.id==='wd').st='prog';S.tasks.find(t=>t.id==='wd').date=today();render();A.no(S.tasks.find(t=>t.id==='wd'))");
  ok(!a.d.getElementById('pcs'), 'okno odkładania: bez pola, gdy wszystkie kroki zakończone');
  a.ev("document.getElementById('dlg').close()");
  // kopia zadania cyklicznego: kroków się nie zaznacza, przycisku nie ma
  const c = await boot('test', { ls: { 'kanban-lang': 'pl', 'kanban-v1': mkState([mkTask({ id: 'ci', t: 'Cykl z krokami', tpl: 'tx', st: 'prog', date: D(0), rep: { k: 'daily', days: [] }, steps: [...stp(2, true), ...stp(1, false)] })], { last: D(0) }) } });
  c.ev("tab='prog';open='ci';render()"); ok(!c.d.querySelector('[data-a=kc]'), 'kopia zadania cyklicznego: brak przycisku');
  const en = await boot('test', { ls: { 'kanban-lang': 'en', 'kanban-v1': mkState([shop('z1', 'todo')], { last: D(0) }) } });
  en.ev("tab='todo';ideas=false;open='z1';render()"); ok(/Clear completed \(3\)/.test(en.d.getElementById('main').textContent), 'interfejs EN');
  ok([a, c, en].every(x => x.errors.length === 0), 'brak błędów skryptu', [a, c, en].flatMap(x => x.errors).join(' | '));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack || e.message).split('\n').slice(0, 3).join(' / ')); }

console.log(`\nWynik: ${pass} ok, ${fail} błędów`);
process.exit(fail ? 1 : 0);
