// Testy Strefy Flow (jsdom): przycisk ✦, ładowanie na żądanie, zapisywanie, edycja, usuwanie, szukanie, trwałość,
// kopia zapasowa, kontrola spójności, współpraca z Pomocą i przyciskiem Wstecz.
// Uruchomienie:  cd tools && node flow.test.mjs        (test)
//                cd tools && TUDUS_DIR=. node flow.test.mjs   (produkcja)
import pkg from 'jsdom';
const { JSDOM, ResourceLoader, VirtualConsole } = pkg;
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ORIGIN = 'https://example.test', BASE = '/tudus/';
const DIR = process.env.TUDUS_DIR || 'test', DIRP = DIR === '.' ? '' : DIR + '/';
const KEY = DIR === '.' ? 'kanban-v1' : 'kanban-v1-test';
class Loader extends ResourceLoader {
  fetch(url) {
    const u = new URL(url);
    if (!u.pathname.startsWith(BASE)) return Promise.resolve(Buffer.from(''));
    const rel = decodeURIComponent(u.pathname.slice(BASE.length)) || 'index.html';
    try { return Promise.resolve(fs.readFileSync(path.join(ROOT, rel))); } catch { return Promise.reject(new Error('404 ' + rel)); }
  }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function boot(lang, { raw = null } = {}) {
  const errors = [], vc = new VirtualConsole();
  vc.on('jsdomError', e => errors.push(String(e.message || e)));
  const html = fs.readFileSync(path.join(ROOT, DIR, 'index.html'), 'utf8');
  const blobs = [];
  const dom = new JSDOM(html, {
    url: ORIGIN + BASE + DIRP, runScripts: 'dangerously', resources: new Loader(), pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      w.localStorage.setItem('kanban-lang', lang);
      if (raw) w.localStorage.setItem(KEY, raw);
      w.matchMedia = w.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
      w.scrollTo = () => {}; w.scrollBy = () => {};
      w.Element.prototype.scrollIntoView = function () {};
      w.fetch = () => Promise.resolve({ ok: false });
      w.URL.createObjectURL = b => { blobs.push(b); return 'blob:test'; }; w.URL.revokeObjectURL = () => {};
      w.HTMLAnchorElement.prototype.click = function () {};
      const D = w.HTMLDialogElement.prototype;
      D.showModal = function () { this.setAttribute('open', ''); }; D.close = function () { this.removeAttribute('open'); };
      w.addEventListener('error', e => errors.push('window.error: ' + (e.message || e.error)));
    },
  });
  await new Promise(r => dom.window.addEventListener('load', r));
  await sleep(1500);
  return { w: dom.window, d: dom.window.document, errors, blobs };
}
let pass = 0, fail = 0;
const ok = (c, n, i = '') => { c ? pass++ : fail++; console.log((c ? '  ok   ' : '  FAIL ') + n + (c || !i ? '' : '  → ' + i)); };
const tick = () => sleep(200);
const type = (d, w, id, v) => { const e = d.getElementById(id); e.value = v; e.dispatchEvent(new w.Event('input', { bubbles: true })); };
const add = async (d, w, text) => { type(d, w, 'fnew', text); d.getElementById('fadd').click(); await tick(); };
const saved = w => JSON.parse(w.localStorage.getItem(KEY) || '{}');

console.log('\n[F1] Przycisk ✦ i ładowanie na żądanie');
try {
  const a = await boot('pl'), { d, w } = a, q = d.getElementById('fq');
  ok(!!q && q.textContent === '✦', 'przycisk ✦ jest w pasku z listami');
  ok(d.querySelector('.abw').firstElementChild === q && d.querySelector('.abw').lastElementChild.id === 'hq', '✦ stoi po lewej, a ? po prawej stronie pigułek list');
  ok(q.getAttribute('aria-label') === 'Strefa Flow' && q.getAttribute('aria-pressed') === 'false', 'przycisk ma nazwę „Strefa Flow” i stan aria-pressed');
  ok(!w.FLOW && !d.getElementById('flow'), 'moduł Strefy Flow nie jest wczytany przy starcie');
  q.click(); await sleep(500);
  ok(!!w.FLOW && d.body.classList.contains('flow-on'), 'moduł wczytany po pierwszym dotknięciu, widok otwarty');
  ok(q.textContent === '←' && q.getAttribute('aria-pressed') === 'true' && q.getAttribute('aria-label') === 'Wróć do aplikacji', 'przycisk zmienił się w ←');
  ok(w.getComputedStyle(d.getElementById('main')).display === 'none', 'widok aplikacji schowany pod Strefą Flow');
  ok(/Strefa Flow/.test(d.querySelector('#flow h2').textContent), 'nagłówek „Strefa Flow”');
  ok(d.getElementById('fadd').disabled === true, 'przycisk „Zapisz” jest nieaktywny przy pustym polu');
  const PH = ['Dobrze mi idzie, gdy…', 'Łatwiej zaczynam, kiedy…', 'Wciągnęło mnie, bo…', 'Pomaga mi, że…', 'Zauważyłem, że…'];
  ok(PH.includes(d.getElementById('fnew').placeholder), 'podpowiedź jest jedną z pięciu zachęt', d.getElementById('fnew').placeholder);
  ok(/Na razie pusto/.test(d.getElementById('flst').textContent) && d.getElementById('fcnt').textContent === 'Zapiski: 0', 'pusta lista pokazuje komunikat, licznik 0');
  q.click(); await tick();
  ok(!d.body.classList.contains('flow-on') && q.textContent === '✦', 'drugi dotyk zamyka Strefę Flow, przycisk wraca do ✦');
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[F2] Zapisywanie, edycja, usuwanie, szukanie');
let raw1 = null;
try {
  const a = await boot('pl'), { d, w } = a;
  d.getElementById('fq').click(); await sleep(500);
  type(d, w, 'fnew', '   '); ok(d.getElementById('fadd').disabled, 'same spacje nie odblokowują „Zapisz”');
  const t0 = Date.now();
  await add(d, w, 'Dobrze mi idzie, gdy mam krótką listę.');
  const arts = () => [...d.querySelectorAll('#flst article')];
  ok(arts().length === 1 && /krótką listę/.test(arts()[0].textContent), 'zapisek pojawia się na liście');
  const tm = arts()[0].querySelector('time');
  ok(!!tm && !isNaN(Date.parse(tm.getAttribute('datetime'))) && Math.abs(Date.parse(tm.getAttribute('datetime')) - t0) < 5000 && tm.textContent.length > 6, 'zapisek ma datę i godzinę (element time) z chwili zapisu', tm && tm.textContent);
  ok(d.getElementById('fnew').value === '' && d.getElementById('fadd').disabled && d.getElementById('fcnt').textContent === 'Zapiski: 1', 'pole się czyści, licznik 1');
  ok((saved(w).flow || []).length === 1 && /krótką listę/.test(JSON.stringify(saved(w).flow)), 'zapisek trafia do zapisanych danych aplikacji (S.flow)');
  await sleep(8); await add(d, w, 'Wciągnęło mnie, bo zacząłem od ciekawego fragmentu.'); await sleep(8);
  await add(d, w, '<img src=x onerror=alert(1)> słuchanie muzyki pomaga');
  ok(arts().length === 3 && !d.querySelector('#flst img'), 'tekst jest wstawiany jako tekst (brak wstrzyknięcia HTML)');
  ok(/muzyki pomaga/.test(arts()[0].textContent) && /listę/.test(arts()[2].textContent), 'lista jest od najnowszego do najstarszego');
  // szukanie
  type(d, w, 'fsq', 'sluchanie'); await tick();
  ok(arts().length === 1 && /muzyki/.test(arts()[0].textContent), 'szukanie działa bez polskich znaków („sluchanie” znajduje „słuchanie”)');
  type(d, w, 'fsq', 'zzzz'); await tick();
  ok(arts().length === 0 && /Brak wyników/.test(d.getElementById('flst').textContent), 'brak wyników: komunikat');
  type(d, w, 'fsq', ''); await tick();
  ok(arts().length === 3, 'wyczyszczenie szukania przywraca listę');
  // edycja
  const oldest = () => arts()[2];
  const ts0 = saved(w).flow.find(x => /krótką listę/.test(x.t)).ts;
  oldest().querySelector('[data-f="ed"]').click(); await tick();
  const ta = d.getElementById('fte');
  ok(!!ta && ta.value === 'Dobrze mi idzie, gdy mam krótką listę.', 'edycja otwiera pole z dotychczasowym tekstem');
  ta.value = 'Dobrze mi idzie, gdy mam krótką listę zadań.';
  oldest().querySelector('[data-f="ok"]').click(); await tick();
  const ent = saved(w).flow.find(x => /listę zadań/.test(x.t));
  ok(!!ent && ent.ts === ts0 && typeof ent.ed === 'number', 'zmiana tekstu zachowuje datę zapisu i dodaje znacznik edycji');
  ok(/zmieniono/.test(oldest().textContent), 'przy zmienionym zapisku widać „zmieniono”');
  oldest().querySelector('[data-f="ed"]').click(); await tick();
  d.getElementById('fte').value = 'coś innego'; oldest().querySelector('[data-f="no"]').click(); await tick();
  ok(/listę zadań/.test(oldest().textContent) && !/coś innego/.test(d.getElementById('flst').textContent), 'Anuluj w edycji nie zmienia tekstu');
  // usuwanie
  oldest().querySelector('[data-f="dl"]').click(); await tick();
  ok(/na stałe/.test(oldest().textContent) && !!oldest().querySelector('[data-f="dy"]') && saved(w).flow.length === 3, 'Usuń pyta o potwierdzenie i niczego jeszcze nie kasuje');
  oldest().querySelector('[data-f="no"]').click(); await tick();
  ok(saved(w).flow.length === 3 && arts().length === 3, 'Anuluj przy usuwaniu zostawia zapisek');
  oldest().querySelector('[data-f="dl"]').click(); await tick(); oldest().querySelector('[data-f="dy"]').click(); await tick();
  ok(arts().length === 2 && saved(w).flow.length === 2 && !/listę zadań/.test(w.localStorage.getItem(KEY)), 'potwierdzone usunięcie kasuje zapisek na stałe (także z zapisanych danych)');
  raw1 = w.localStorage.getItem(KEY);
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[F3] Trwałość, kopia zapasowa, spójność');
try {
  const b = await boot('pl', { raw: raw1 }), { d, w } = b;
  d.getElementById('fq').click(); await sleep(500);
  ok(d.querySelectorAll('#flst article').length === 2 && d.getElementById('fcnt').textContent === 'Zapiski: 2', 'zapiski wracają po ponownym uruchomieniu aplikacji');
  // kopia zapasowa
  w.eval('A.exp()'); await tick();
  const text = await new Promise(res => { const fr = new w.FileReader(); fr.onload = () => res(String(fr.result)); fr.onerror = () => res(''); fr.readAsText(b.blobs[b.blobs.length - 1]); });
  let bj = null; try { bj = JSON.parse(text); } catch {}
  ok(!!bj && Array.isArray(bj.flow) && bj.flow.length === 2 && /muzyki pomaga/.test(text), 'plik kopii zapasowej zawiera zapiski', text.slice(0, 80));
  // uszkodzone dane
  const bad = JSON.parse(raw1); bad.flow = [{ id: 'a', t: 'zostaje', ts: 1 }, { id: 'b' }, null, 5, { id: 'c', t: 'bez daty' }];
  const c = await boot('pl', { raw: JSON.stringify(bad) }), cd = c.d;
  ok(JSON.stringify(c.w.eval('S.flow.map(q=>q.id)')) === '["a"]', 'migracja odrzuca uszkodzone wpisy i zostawia poprawne', JSON.stringify(c.w.eval('S.flow')));
  const bad2 = JSON.parse(raw1); bad2.flow = 'zepsute';
  const e2 = await boot('pl', { raw: JSON.stringify(bad2) });
  ok(Array.isArray(e2.w.eval('S.flow')) && e2.w.eval('S.flow.length') === 0 && e2.errors.length === 0, 'pole flow niebędące tablicą daje pustą listę bez błędów');
  const old = JSON.parse(raw1); delete old.flow;
  const f2 = await boot('pl', { raw: JSON.stringify(old) });
  ok(Array.isArray(f2.w.eval('S.flow')) && f2.w.eval('S.flow.length') === 0, 'dane sprzed Strefy Flow (bez pola) wczytują się poprawnie');
  const r = w.eval("S.flow=[null,{id:'x'},{id:'y',t:'ok',ts:5}];checkData(true).filter(x=>x.c==='flow').length");
  ok(r === 1 && JSON.stringify(w.eval('S.flow.map(q=>q.id)')) === '["y"]', 'kontrola spójności naprawia uszkodzone zapiski');
  ok(b.errors.length === 0, 'brak błędów skryptu', b.errors.join(' | '));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[F4] Współpraca z Pomocą, kartami i przyciskiem Wstecz');
try {
  const a = await boot('pl'), { d, w } = a;
  d.getElementById('hq').click(); await sleep(900);
  ok(d.body.classList.contains('help-on'), 'Pomoc otwarta');
  d.getElementById('fq').click(); await sleep(600);
  ok(d.body.classList.contains('flow-on') && !d.body.classList.contains('help-on') && d.getElementById('hq').textContent === '?', 'otwarcie Strefy Flow zamyka Pomoc (przycisk ? wraca do „?”)');
  d.getElementById('hq').click(); await sleep(600);
  ok(d.body.classList.contains('help-on') && !d.body.classList.contains('flow-on') && d.getElementById('fq').textContent === '✦', 'otwarcie Pomocy zamyka Strefę Flow (przycisk ✦ wraca)');
  d.getElementById('fq').click(); await sleep(600);
  w.history.back(); await sleep(400);
  ok(!d.body.classList.contains('flow-on') && d.getElementById('fq').textContent === '✦', 'przycisk Wstecz zamyka Strefę Flow');
  d.getElementById('fq').click(); await sleep(400);
  d.querySelector('.tab[data-tab="todo"]').click(); await sleep(300);
  ok(!d.body.classList.contains('flow-on') && d.body.dataset.tab === 'todo', 'zmiana karty zamyka Strefę Flow i przechodzi na wybraną kartę');
  d.getElementById('fq').click(); await sleep(400);
  d.querySelector('#ab .ar:not(.on)').click(); await sleep(300);
  ok(!d.body.classList.contains('flow-on'), 'zmiana listy zamyka Strefę Flow');
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[F5] Dostępność i wersja angielska');
try {
  const a = await boot('pl'), { d, w } = a;
  d.getElementById('fq').click(); await sleep(500);
  await add(d, w, 'Jeden zapisek');
  const art = d.querySelector('#flst article');
  ok(d.getElementById('fnew').getAttribute('aria-label') === 'Napisz zapisek' && d.getElementById('fsq').getAttribute('aria-label') === 'Szukaj w zapiskach', 'pola mają nazwy dla czytników ekranu');
  ok(/^Edytuj zapisek z /.test(art.querySelector('[data-f="ed"]').getAttribute('aria-label')) && /^Usuń zapisek z /.test(art.querySelector('[data-f="dl"]').getAttribute('aria-label')), 'przyciski zapisku mają opisy z datą');
  ok(w.eval("document.getElementById('live').textContent") === 'Zapisek zapisany', 'zapisanie zapisku jest zapowiadane przez obszar komunikatów (#live)');
  const b = await boot('en'); b.d.getElementById('fq').click(); await sleep(500);
  ok(b.d.getElementById('fq').getAttribute('aria-label') === 'Back to the app' && /Flow Zone/.test(b.d.querySelector('#flow h2').textContent) && b.d.getElementById('fcnt').textContent === 'Notes: 0' && b.d.getElementById('fsq').placeholder === 'Search notes', 'wersja angielska: Flow Zone, Notes, Search notes');
  b.d.getElementById('fq').click(); await tick();
  ok(b.d.getElementById('fq').getAttribute('aria-label') === 'Flow Zone', 'po zamknięciu etykieta przycisku wraca do „Flow Zone”');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack).split('\n').slice(0, 3).join(' / ')); }

console.log(`\nWynik: ${pass} ok, ${fail} błędów`);
process.exit(fail ? 1 : 0);
