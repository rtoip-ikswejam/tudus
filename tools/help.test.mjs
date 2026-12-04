// Test pomocy (test/help): przełącznik ? / ←, kotwice, wyszukiwarka, powrót, język EN, fallback.
// Uruchomienie:  cd tools && node help.test.mjs        (test)
//                cd tools && TUDUS_DIR=. node help.test.mjs   (produkcja)
import pkg from 'jsdom';
const { JSDOM, ResourceLoader, VirtualConsole } = pkg;
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ORIGIN = 'https://example.test', BASE = '/tudus/';
// Katalog aplikacji: domyślnie test; TUDUS_DIR=. sprawdza produkcję (korzeń).
const DIR = process.env.TUDUS_DIR || 'test', DIRP = DIR === '.' ? '' : DIR + '/';
class Loader extends ResourceLoader {
  fetch(url) {
    const u = new URL(url);
    if (!u.pathname.startsWith(BASE)) return Promise.resolve(Buffer.from(''));
    const rel = decodeURIComponent(u.pathname.slice(BASE.length)) || 'index.html';
    try { return Promise.resolve(fs.readFileSync(path.join(ROOT, rel))); } catch { return Promise.reject(new Error('404 ' + rel)); }
  }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function boot(lang, { hide = [], cfg = null } = {}) {
  const errors = [], vc = new VirtualConsole();
  vc.on('jsdomError', e => errors.push(String(e.message || e)));
  const html = fs.readFileSync(path.join(ROOT, DIR, 'index.html'), 'utf8');
  const dom = new JSDOM(html, {
    url: ORIGIN + BASE + DIRP, runScripts: 'dangerously', resources: new (class extends Loader {
      fetch(url) {
        if (hide.some(h => url.endsWith(h))) return Promise.reject(new Error('404 ' + url));
        if (cfg && url.endsWith('help/map.js')) return super.fetch(url).then(b => Buffer.from(String(b).replace(/window\.HELPCFG=\{[^}]*\}/, 'window.HELPCFG=' + JSON.stringify(cfg))));
        return super.fetch(url);
      }
    })(), pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      w.localStorage.setItem('kanban-lang', lang);
      w.matchMedia = w.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
      w.scrollTo = () => {}; w.scrollBy = () => {};
      w.Element.prototype.scrollIntoView = function () {};
      w.fetch = () => Promise.resolve({ ok: false });
      w.URL.createObjectURL = () => 'blob:test'; w.URL.revokeObjectURL = () => {};
      const D = w.HTMLDialogElement.prototype;
      D.showModal = function () { this.setAttribute('open', ''); }; D.close = function () { this.removeAttribute('open'); };
      w.addEventListener('error', e => errors.push('window.error: ' + (e.message || e.error)));
    },
  });
  await new Promise(r => dom.window.addEventListener('load', r));
  await sleep(1500);
  return { w: dom.window, d: dom.window.document, errors };
}
let pass = 0, fail = 0;
const ok = (c, n, i = '') => { c ? pass++ : fail++; console.log((c ? '  ok   ' : '  FAIL ') + n + (c || !i ? '' : '  → ' + i)); };
const tick = () => sleep(250);

console.log('\n[H1] Przycisk ? i otwarcie pomocy (PL)');
try {
  const a = await boot('pl'), { d, w } = a, q = d.getElementById('hq');
  ok(!!q && q.textContent === '?', 'przycisk ? jest w pasku z listami');
  ok(!!d.querySelector('header .abw #ab') && d.querySelector('header .abw').contains(q), 'przycisk stoi obok pigułek list');
  ok(!w.HELP, 'moduł pomocy nie jest wczytany przy starcie');
  ok(!d.getElementById('help'), 'brak kontenera pomocy przy starcie');
  q.click(); await tick();
  ok(!!w.HELP, 'moduł wczytany po pierwszym dotknięciu');
  ok(d.body.classList.contains('help-on'), 'tryb pomocy włączony');
  ok(q.textContent === '←', 'przycisk zmienił się w ←');
  ok(w.getComputedStyle(d.getElementById('main')).display === 'none' && w.getComputedStyle(d.getElementById('bar')).display === 'none', 'widok aplikacji i pasek dolny schowane');
  ok(d.querySelectorAll('#help details').length === w.HELPMAP.length, w.HELPMAP.length + ' tematów wyrenderowanych', String(d.querySelectorAll('#help details').length));
  ok(!!d.querySelector('header') && w.getComputedStyle(d.querySelector('header')).display !== 'none', 'pasek z listami i kartami nadal widoczny');
  const kary = d.getElementById('h-kary').textContent;
  ok(kary.includes('Karna ławka') && !kary.includes('{{'), 'nazwy z interfejsu podstawione, brak {{ }}');
  ok(d.querySelectorAll('#help .hb b').length > 5, 'pogrubienia wyrenderowane');
  q.click(); await tick();
  ok(!d.body.classList.contains('help-on'), 'drugi dotyk zamyka pomoc');
  ok(q.textContent === '?', 'przycisk wrócił do ?');
  ok(w.getComputedStyle(d.getElementById('main')).display !== 'none', 'widok aplikacji wrócił');
  q.click(); await tick();
  ok(d.body.classList.contains('help-on') && d.querySelectorAll('#help details').length === w.HELPMAP.length, 'ponowne otwarcie bez dublowania treści');
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[H2] Kotwice, powiązania, wyszukiwarka');
try {
  const a = await boot('pl'), { d, w } = a;
  w.eval("helpGo('kary')"); await sleep(400);
  ok(d.body.classList.contains('help-on'), 'otwarcie z kotwicą');
  ok(d.getElementById('h-kary').open === true, 'temat kary rozwinięty');
  ok(d.getElementById('h-kary').classList.contains('hit'), 'temat podświetlony');
  w.eval("helpGo('kopia')"); await tick();
  ok(d.getElementById('h-kopia').open && !d.getElementById('h-kary').classList.contains('hit'), 'przeskok do innego tematu przy otwartej pomocy');
  ok(d.body.classList.contains('help-on'), 'pomoc pozostała otwarta po przeskoku');
  const rel = d.querySelector('#h-zobowiazanie .hr a[data-hl="kartki"]');
  ok(!!rel, 'lista „Powiązane” zawiera link do kartek');
  rel.click(); await tick();
  ok(d.getElementById('h-kartki').open, 'klik w powiązany temat rozwija go');
  const s = d.getElementById('hsq');
  s.value = 'zolta'; s.dispatchEvent(new w.Event('input', { bubbles: true })); await tick();
  const vis = [...d.querySelectorAll('#help details')].filter(x => !x.hidden).map(x => x.id);
  ok(vis.includes('h-kartki') && vis.length < w.HELPMAP.length, 'wyszukiwarka znajduje „zolta” (bez polskich znaków) i zawęża listę', vis.join(','));
  ok(d.getElementById('h-kartki').open, 'mało wyników: temat rozwinięty automatycznie');
  s.value = 'xyzxyz'; s.dispatchEvent(new w.Event('input', { bubbles: true })); await tick();
  ok(d.getElementById('hnone').hidden === false, 'brak wyników: komunikat');
  s.value = ''; s.dispatchEvent(new w.Event('input', { bubbles: true })); await tick();
  ok([...d.querySelectorAll('#help details')].every(x => !x.hidden), 'wyczyszczenie filtra przywraca listę');
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[H3] Przełączanie kart i list zamyka pomoc');
try {
  const a = await boot('pl'), { d } = a;
  d.getElementById('hq').click(); await tick();
  d.querySelector('.tab[data-tab="todo"]').click(); await tick();
  ok(!d.body.classList.contains('help-on'), 'zmiana karty zamyka pomoc');
  ok(d.body.dataset.tab === 'todo', 'karta faktycznie się przełączyła');
  ok(d.getElementById('hq').textContent === '?', 'przycisk wrócił do ?');
  d.getElementById('hq').click(); await tick();
  d.querySelector('#ab .ar').click(); await tick();
  ok(!d.body.classList.contains('help-on'), 'zmiana listy zamyka pomoc');
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[H4] Język angielski i fallback');
try {
  const a = await boot('en'), { d } = a;
  d.getElementById('hq').click(); await tick();
  ok(d.querySelector('#help .hs').placeholder === 'Search help…', 'interfejs pomocy po angielsku');
  ok(d.querySelector('#h-czym summary').textContent.includes('What is Tuduś'), 'tytuł tematu po angielsku');
  ok(d.getElementById('h-zobowiazanie').textContent.includes('Penalty box'), 'nazwy z interfejsu przetłumaczone ({{Karna ławka}} → Penalty box)');
  ok(d.getElementById('hq').getAttribute('aria-label') === 'Back to the app', 'etykieta przycisku po angielsku');
  const b = await boot('en', { hide: ['help/en.js'] }); b.d.getElementById('hq').click(); await tick();
  ok(b.d.body.classList.contains('help-on') && b.d.querySelector('#h-czym summary .hf'), 'brak en.js: pokazuje polską wersję z etykietą [PL]');
  const c = await boot('pl', { hide: ['help/pl.js'] }); c.d.getElementById('hq').click(); await tick();
  ok(!c.d.body.classList.contains('help-on'), 'brak pl.js: pomoc się nie otwiera');
  ok(!!c.d.querySelector('.toast'), 'brak pl.js: komunikat o błędzie wczytania');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack).split('\n').slice(0, 3).join(' / ')); }


console.log('\n[H5] Kod QR, adresy autora, ramka, tryb kary');
try {
  const a = await boot('pl', { cfg: { app: 'https://autor.github.io/tudus/', repo: 'https://github.com/autor/tudus', mail: 'kontakt@example.com' } }), { d, w } = a;
  d.getElementById('hq').click(); await sleep(900);
  const qr = d.querySelector('#h-instalacja .hqr');
  ok(!!qr && !!qr.querySelector('svg'), 'w temacie instalacji narysowany kod QR (SVG)');
  ok(!!qr && qr.querySelector('a') && qr.querySelector('a').textContent === 'https://autor.github.io/tudus/', 'pod kodem widać adres aplikacji z konfiguracji');
  ok(!!qr && qr.querySelectorAll('svg path').length === 1 && qr.querySelector('svg').getAttribute('viewBox'), 'SVG jest skalowalny (viewBox)');
  const kt = d.getElementById('h-kontakt');
  ok(!!kt.querySelector('a[href="https://github.com/autor/tudus/issues/new"]'), 'kontakt: link do zgłoszeń w repozytorium');
  ok(!!kt.querySelector('a[href="mailto:kontakt@example.com"]'), 'kontakt: link mailto');
  ok(!!d.querySelector('#h-oapp a[href="https://github.com/autor/tudus"]'), 'o aplikacji: link do repozytorium autora');
  ok(!/@(qr|repo|issues|mail)|\u0001/.test(d.getElementById('help').textContent), 'brak niepodstawionych znaczników @… w treści');
  ok(d.getElementById('help-css').textContent.includes('border:5px solid var(--fg)'), 'pomoc ma grubą ramkę (5px) w stylu');
  d.getElementById('hq').click(); await tick();
  d.documentElement.classList.add('bench');
  d.getElementById('hq').click(); await tick();
  ok(d.body.classList.contains('help-on') && d.querySelectorAll('#help details').length === w.HELPMAP.length, 'pomoc otwiera się w trybie kary (html.bench)');
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
  const b = await boot('pl', { cfg: { app: '', repo: '', mail: '' } }); b.d.getElementById('hq').click(); await sleep(900);
  const kt2 = b.d.getElementById('h-kontakt').textContent;
  ok(!/mailto|e-mailem/.test(b.d.getElementById('h-kontakt').innerHTML + kt2), 'bez adresu e-mail wiersz z mailem znika');
  ok(!!b.d.querySelector('#h-instalacja .hqr svg'), 'bez konfiguracji QR używa adresu bieżącej kopii');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack).split('\n').slice(0, 3).join(' / ')); }

console.log(`\nWynik: ${pass} ok, ${fail} błędów`);
process.exit(fail ? 1 : 0);
