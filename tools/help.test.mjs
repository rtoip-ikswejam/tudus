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
async function boot(lang, { hide = [], cfg = null, seed = null } = {}) {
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
      if (seed) w.localStorage.setItem(DIR === '.' ? 'kanban-help' : 'kanban-help-test', JSON.stringify(seed));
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
  const kary = d.getElementById('h-karyzasady').textContent;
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
  const rel = d.querySelector('#h-lawka .hsee a[data-hl="kary"]');
  ok(!!rel, '„Zobacz też” zawiera chip do kar');
  rel.click(); await tick();
  ok(d.getElementById('h-kary').open, 'klik w powiązany temat rozwija go');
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


console.log('\n[H6] Ścieżka nauki, Dalej, Zobacz też, Wróć do, przeczytane');
try {
  const KEY = DIR === '.' ? 'kanban-help' : 'kanban-help-test';
  const a = await boot('pl'), { d, w } = a;
  d.getElementById('hq').click(); await sleep(900);
  const map = w.HELPMAP, total = map.length;
  const appKey = DIR === '.' ? 'kanban-v1' : 'kanban-v1-test', appBefore = w.localStorage.getItem(appKey);
  ok(d.getElementById('hpt').textContent === `Przeczytano 0 z ${total}`, 'licznik na górze: 0 przeczytanych', d.getElementById('hpt').textContent);
  ok(/Kontynuuj: Czym jest Tuduś/.test(d.querySelector('.hcont').textContent), 'przycisk „Kontynuuj” wskazuje pierwszy temat ścieżki');
  ok(d.querySelector('#h-zapisz .hstep').textContent === 'Krok 3 z 10', 'temat ścieżki pokazuje „Krok 3 z 10”');
  ok(!d.querySelector('#h-prywatnosc .hstep') && !d.querySelector('#h-lawka .hstep'), 'tematy spoza ścieżek (prywatność, ławka) nie mają numeru kroku');
  ok(!!d.querySelector('#h-czym .hnext') && !d.querySelector('#h-kopia .hnext'), 'przycisk „Dalej” jest w ścieżce, a na jej końcu go nie ma');
  ok(d.querySelector('#h-czym .hnext').textContent.startsWith('Dalej: Instalacja'), 'etykieta „Dalej: <następny temat>”');
  ok(!d.querySelector('#h-zamknij .hsee a.hchip[data-hl="monety"]') && !!d.querySelector('#h-zamknij .hsee a.hchip'), '„Zobacz też” nie prowadzi do innego kroku ścieżki');
  ok(!!d.querySelector('.hg[data-g="start"] .hgc') && d.querySelector('.hg[data-g="start"] .hgc').textContent === '0/10', 'licznik grupy: 0/10');
  // Dalej
  d.getElementById('h-czym').open = true;
  d.querySelector('#h-czym .hnext').click(); await tick();
  ok(d.getElementById('h-czym').classList.contains('read'), 'Dalej oznacza bieżący temat jako przeczytany');
  ok(d.getElementById('h-czym').open === false && d.getElementById('h-instalacja').open === true, 'Dalej zwija bieżący i otwiera następny temat');
  ok(JSON.parse(w.localStorage.getItem(KEY) || '[]').includes('czym'), 'przeczytane zapisane w osobnym kluczu ' + KEY);
  ok(/Kontynuuj: Instalacja/.test(d.querySelector('.hcont').textContent), '„Kontynuuj” przesunęło się na kolejny nieprzeczytany');
  ok(d.getElementById('hpt').textContent === `Przeczytano 1 z ${total}`, 'licznik: 1 przeczytany');
  ok(!!d.querySelector('#h-czym .hsr') && d.querySelector('#h-czym .hsr').textContent.includes('przeczytane'), 'czytniki ekranu dostają tekst „przeczytane”, nie tylko ✓');
  ok(w.localStorage.getItem(appKey) === appBefore && !w.localStorage.getItem('kanban-v1' + (DIR === '.' ? '-test' : '')), 'oznaczanie przeczytanych nie zmienia danych aplikacji ani klucza drugiego środowiska');
  // ręczne oznaczanie
  const mk = d.querySelector('#h-zapisz .hmark');
  mk.click(); await tick();
  ok(d.getElementById('h-zapisz').classList.contains('read') && /nieprzeczytane/.test(d.querySelector('#h-zapisz .hmark').textContent), 'ręczne „Oznacz jako przeczytane” działa i zmienia etykietę');
  d.querySelector('#h-zapisz .hmark').click(); await tick();
  ok(!d.getElementById('h-zapisz').classList.contains('read'), 'ponowne dotknięcie cofa oznaczenie');
  // chip + Wróć do
  w.eval("helpGo('zamknij')"); await tick();
  d.querySelector('#h-zamknij .hsee a.hchip').click(); await tick();
  const tgt = d.querySelector('#h-dzis .hback');
  ok(!tgt.hidden && /Wróć do: Zamknij zadanie/.test(tgt.textContent), 'po skoku z chipa temat pokazuje pasek „Wróć do: …”');
  d.querySelector('#h-dzis .hbk').click(); await tick();
  ok(d.getElementById('h-zamknij').classList.contains('hit') && d.querySelector('#h-dzis .hback').hidden, 'powrót wraca do tematu wyjściowego i chowa pasek');
  // automatyczne przeczytanie po czasie
  w.HELP.readDelay = 60;
  const t = d.getElementById('h-monety'); t.open = true; t.dispatchEvent(new w.Event('toggle')); await sleep(250);
  ok(t.classList.contains('read'), 'temat otwarty dłużej niż próg liczy się jako przeczytany');
  // wyszukiwarka nie oznacza
  const sq = d.getElementById('hsq'); sq.value = 'wirujaca'; sq.dispatchEvent(new w.Event('input', { bubbles: true })); await sleep(250);
  const vis = [...d.querySelectorAll('#help details')].filter(x => !x.hidden);
  ok(vis.length > 0 && vis.length <= 3 && vis.every(x => x.open) && vis.filter(x => x.id !== 'h-monety').every(x => !x.classList.contains('read')), 'rozwinięcie przez wyszukiwarkę nie oznacza tematów jako przeczytanych', vis.map(x => x.id + ':' + x.classList.contains('read')).join(','));
  sq.value = ''; sq.dispatchEvent(new w.Event('input', { bubbles: true })); await tick();
  // czyszczenie z potwierdzeniem
  const before = JSON.parse(w.localStorage.getItem(KEY) || '[]').length;
  d.querySelector('[data-clr="ask"]').click(); await tick();
  ok(!!d.querySelector('[data-clr="yes"]') && /Usunąć wszystkie/.test(d.getElementById('hpa').textContent), 'czyszczenie pyta o potwierdzenie w stronie');
  d.querySelector('[data-clr="no"]').click(); await tick();
  ok(JSON.parse(w.localStorage.getItem(KEY)).length === before && before > 0, 'Anuluj nic nie usuwa');
  d.querySelector('[data-clr="ask"]').click(); await tick(); d.querySelector('[data-clr="yes"]').click(); await tick();
  ok(JSON.parse(w.localStorage.getItem(KEY)).length === 0 && d.querySelectorAll('#help details.read').length === 0, 'Tak, wyczyść: brak oznaczeń i pusty zapis');
  ok(d.getElementById('hpt').textContent === `Przeczytano 0 z ${total}` && !d.querySelector('[data-clr="ask"]'), 'po czyszczeniu licznik 0 i brak przycisku czyszczenia');
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
  // zapis z poprzedniej sesji i ukończona ścieżka
  const ids = []; { let c = map.find(m => m.start); while (c) { ids.push(c.id); c = map.find(m => m.id === c.next); } }
  const b = await boot('pl', { seed: ids }); b.d.getElementById('hq').click(); await sleep(900);
  ok(b.d.querySelectorAll('#help details.read').length === ids.length && /Kontynuuj: Zadanie z krokami/.test(b.d.querySelector('.hcont').textContent), 'zapisane przeczytane wracają po ponownym uruchomieniu; po pierwszej ścieżce „Kontynuuj” prowadzi do początku drugiej');
  const all = []; for (const st0 of map.filter(m => m.start)) { let c = st0; while (c) { all.push(c.id); c = map.find(m => m.id === c.next); } }
  const b2 = await boot('pl', { seed: all }); b2.d.getElementById('hq').click(); await sleep(900);
  ok(/Wszystkie lekcje przeczytane/.test(b2.d.getElementById('hpa').textContent) && !b2.d.querySelector('.hcont'), 'po przeczytaniu wszystkich ścieżek „Kontynuuj” zastępuje napis „Wszystkie lekcje przeczytane”');
  const c = await boot('en'); c.d.getElementById('hq').click(); await sleep(900);
  ok(/^Read 0 of/.test(c.d.getElementById('hpt').textContent) && /Continue: What is Tuduś/.test(c.d.querySelector('.hcont').textContent) && c.d.querySelector('#h-czym .hnext').textContent.startsWith('Next:'), 'wersja angielska: licznik, Continue i Next');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack).split('\n').slice(0, 3).join(' / ')); }


console.log('\n[H7] Druga ścieżka: Inne typy zadań');
try {
  const a = await boot('pl'), { d, w } = a;
  d.getElementById('hq').click(); await sleep(900);
  const typy = ['kroki', 'powtarzanie', 'licznik', 'data', 'godzina', 'kolejnosc', 'sprint'];
  ok(typy.every(id => !!d.getElementById('h-' + id)), 'wszystkie 7 tematów grupy „Inne typy zadań” jest na liście');
  ok(d.querySelector('#h-kroki .hstep').textContent === 'Krok 1 z 7' && d.querySelector('#h-sprint .hstep').textContent === 'Krok 7 z 7', 'druga ścieżka liczy własne kroki (1 z 7 … 7 z 7)');
  ok(d.querySelector('#h-zapisz .hstep').textContent === 'Krok 3 z 10', 'pierwsza ścieżka nadal liczy 10 kroków');
  ok(d.querySelector('#h-kolejnosc .hnext').textContent.startsWith('Dalej: Sprint') && !d.querySelector('#h-sprint .hnext'), '„Dalej” łączy tematy drugiej ścieżki, a sprint jest jej końcem');
  ok(d.querySelector('.hg[data-g="typy"] .hgc').textContent === '0/7' && d.querySelector('.hg[data-g="typy"] span').textContent === 'Inne typy zadań', 'grupa ma własny tytuł i licznik 0/7');
  ok(!/\{\{|\}\}/.test(d.getElementById('help').textContent), 'żadna nazwa interfejsu nie została niepodstawiona ({{ }})');
  const sp = d.getElementById('h-sprint').textContent;
  ok(/Kolejny sprint/.test(sp) && /Zadanie zrobione/.test(sp) && /Ukryj/.test(sp) && /Pauza/.test(sp) && /Wznów/.test(sp) && /⏸/.test(sp), 'lekcja o sprincie używa nazw z interfejsu (Kolejny sprint, Zadanie zrobione, Ukryj, Pauza, Wznów) i opisuje znaczek ⏸');
  ok(/Termin i powtarzanie/.test(d.getElementById('h-powtarzanie').textContent) && /Pokaż w Dzisiaj od dnia/.test(d.getElementById('h-data').textContent) && /Liczenie/.test(d.getElementById('h-licznik').textContent), 'lekcje używają nazw grup i pól formularza');
  ok(!!d.querySelector('#h-oznaczenia a[data-hl="sprint"]'), 'w tabeli oznaczeń ⏱ jest link do sprintu');
  ok(!d.querySelector('#h-kroki .hsee a[data-hl="powtarzanie"]'), '„Zobacz też” nie przeskakuje w obrębie ścieżki');
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
  const b = await boot('en'); b.d.getElementById('hq').click(); await sleep(900);
  ok(b.d.querySelector('#h-sprint summary .ht').textContent === 'Sprint: a countdown' && /Another sprint/.test(b.d.getElementById('h-sprint').textContent), 'wersja angielska grupy (tytuł i nazwy z interfejsu: Another sprint)');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack).split('\n').slice(0, 3).join(' / ')); }


console.log('\n[H8] Trzecia ścieżka: Przegląd i motywacja');
try {
  const a = await boot('pl'), { d, w } = a;
  d.getElementById('hq').click(); await sleep(900);
  const ids3 = ['przyczyny', 'zrobione', 'statystyki', 'bilans', 'doodle', 'flow', 'pauza'];
  ok(ids3.every(id => !!d.getElementById('h-' + id)), 'wszystkie 7 tematów grupy „Przegląd i motywacja” jest na liście');
  ok(d.querySelector('#h-przyczyny .hstep').textContent === 'Krok 1 z 7' && d.querySelector('#h-pauza .hstep').textContent === 'Krok 7 z 7' && !d.querySelector('#h-pauza .hnext'), 'trzecia ścieżka liczy 1 z 7 … 7 z 7, a pauza jest jej końcem');
  ok(d.querySelector('.hg[data-g="przeglad"] span').textContent === 'Przegląd i motywacja' && d.querySelector('.hg[data-g="przeglad"] .hgc').textContent === '0/7', 'grupa ma tytuł i licznik 0/7');
  const T = id => d.getElementById('h-' + id).textContent;
  ok(/Bez przyczyny \(uzupełnię później\)/.test(T('przyczyny')) && /Lista przyczyn/.test(T('przyczyny')) && /Listy i przyczyny/.test(T('przyczyny')), 'przyczyny: nazwy z okna porażki i z Ustawień');
  ok(/4 tygodnie/.test(T('statystyki')) && /13 tygodni/.test(T('statystyki')) && /Często odkładane/.test(T('statystyki')), 'statystyki: okresy i lista „Często odkładane”');
  ok(/Bilans list/.test(T('bilans')) && /Zobacz doodle dnia/.test(T('doodle')) && /Wygląd i język/.test(T('doodle')), 'bilans i doodle używają nazw z interfejsu');
  ok(/Zaplanuj pauzę/.test(T('pauza')) && /Zakończ teraz/.test(T('pauza')) && /Listy objęte pauzą/.test(T('pauza')) && /wszystkie listy/.test(T('pauza')), 'pauza: nazwy z ekranu pauzy');
  ok(!/\{\{|\}\}/.test(d.getElementById('help').textContent), 'żadna nazwa interfejsu nie została niepodstawiona');
  ok(!d.querySelector('#h-pauza .hsee a.hchip[data-hl="statystyki"]') && ['lawka', 'losowanie'].every(id => !!d.querySelector(`#h-pauza .hsee a.hchip[data-hl="${id}"]`)), '„Zobacz też” z pauzy prowadzi do tematów spoza ścieżki (ławka, losowanie)');
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
  const map = w.HELPMAP, firsts = map.filter(m => m.start).map(m => m.id);
  const seedTwo = []; for (const st0 of map.filter(m => m.start).slice(0, 2)) { let c = st0; while (c) { seedTwo.push(c.id); c = map.find(m => m.id === c.next); } }
  const b = await boot('pl', { seed: seedTwo }); b.d.getElementById('hq').click(); await sleep(900);
  ok(/Kontynuuj: Przyczyny porażek/.test(b.d.querySelector('.hcont').textContent), 'po dwóch przeczytanych ścieżkach „Kontynuuj” prowadzi do trzeciej');
  const c = await boot('en'); c.d.getElementById('hq').click(); await sleep(900);
  ok(c.d.querySelector('#h-pauza summary .ht').textContent === 'Pause: holiday, illness, a trip' && /End now/.test(c.d.getElementById('h-pauza').textContent) && /Failure reasons/.test(c.d.getElementById('h-przyczyny').textContent), 'wersja angielska grupy (nazwy z interfejsu: End now, Failure reasons)');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack).split('\n').slice(0, 3).join(' / ')); }


console.log('\n[H9] Czwarta ścieżka: Losowanie i kary');
try {
  const a = await boot('pl'), { d, w } = a;
  d.getElementById('hq').click(); await sleep(900);
  const ids4 = ['losuj', 'karyintro', 'zobowiazanie', 'kartki', 'kary'];
  ok(ids4.every(id => !!d.getElementById('h-' + id)) && !!d.getElementById('h-lawka'), 'lekcje losowania i kar oraz temat o ławce są na liście');
  ok(d.querySelector('#h-losuj .hstep').textContent === 'Krok 1 z 5' && d.querySelector('#h-kary .hstep').textContent === 'Krok 5 z 5' && !d.querySelector('#h-kary .hnext'), 'czwarta ścieżka liczy 1 z 5 … 5 z 5, a lekcja o karze i ławce jest jej końcem');
  ok(d.querySelector('#h-zobowiazanie .hnext').textContent.startsWith('Dalej: Kartki: ostrzeżenia') && d.querySelector('#h-kartki .hnext').textContent.startsWith('Dalej: Kara i karna ławka'), 'przyciski „Dalej” łączą zobowiązanie, kartki i kary w kolejności');
  ok(!d.querySelector('#h-lawka .hnext') && !!d.querySelector('#h-lawka .hsee a.hchip[data-hl="kary"]'), 'temat „Jestem na karnej ławce” stoi poza ścieżką i linkuje do kar');
  ok(d.querySelector('.hg[data-g="kary"] span').textContent === 'Losowanie i kary' && d.querySelector('.hg[data-g="kary"] .hgc').textContent === '0/7', 'grupa „Losowanie i kary” ma licznik 0/7');
  ok(d.querySelector('#h-losowanie summary .ht').textContent === 'Losowanie: wszystkie zasady' && !!d.querySelector('#h-losuj .hsee a.hchip[data-hl="losowanie"]'), 'lekcja o losowaniu linkuje do pełnych zasad');
  const T = id => d.getElementById('h-' + id).textContent;
  ok(/Losowań tygodniowo/.test(T('losuj')) && /Nie losuj tego zadania/.test(T('losuj')) && /Karna ławka/.test(T('karyintro')), 'lekcje używają nazw z interfejsu (Losowań tygodniowo, Nie losuj tego zadania, Karna ławka)');
  ok(/nie są bolesne ani szkodliwe/.test(T('karyintro')) && /nie włączaj zobowiązania/.test(T('karyintro')), 'wstęp do kar zawiera ostrzeżenie o doborze kar i informację, że to opcja');
  ok(!!d.querySelector('#h-powtarzanie a[data-hl="karyintro"]'), 'lekcja o powtarzaniu linkuje do wstępu o zobowiązaniach');
  ok(!/\{\{|\}\}/.test(d.getElementById('help').textContent), 'żadna nazwa interfejsu nie została niepodstawiona');
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
  const c = await boot('en'); c.d.getElementById('hq').click(); await sleep(900);
  ok(c.d.querySelector('#h-losuj summary .ht').textContent === 'Drawing: Tuduś picks for you' && /Penalty box/.test(c.d.getElementById('h-karyintro').textContent) && c.d.querySelector('.hg[data-g="kary"] span').textContent === 'Draws and penalties', 'wersja angielska grupy (tytuły, Penalty box)');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack).split('\n').slice(0, 3).join(' / ')); }


console.log('\n[H10] Dla ciekawych i uproszczone lekcje o karach');
try {
  const a = await boot('pl'), { d, w } = a;
  d.getElementById('hq').click(); await sleep(900);
  const T = id => d.getElementById('h-' + id).textContent;
  const ids5 = ['aktualizacje', 'diagnostyka', 'piaskownica', 'wirtualne', 'komputer'];
  ok(ids5.every(id => !!d.getElementById('h-' + id)), 'pięć tematów grupy „Dla ciekawych” jest na liście');
  ok(d.querySelector('#h-aktualizacje .hstep').textContent === 'Krok 1 z 5' && d.querySelector('#h-komputer .hstep').textContent === 'Krok 5 z 5' && !d.querySelector('#h-komputer .hnext'), 'piąta ścieżka liczy 1 z 5 … 5 z 5, a podgląd z komputera jest jej końcem');
  ok(d.querySelector('.hg[data-g="ciekawe"] span').textContent === 'Dla ciekawych' && d.querySelector('.hg[data-g="ciekawe"] .hgc').textContent === '0/5', 'grupa ma tytuł i licznik 0/5');
  ok(/Środowisko testowe \(piaskownica\)/.test(T('piaskownica')) && /Przejdź na test/.test(T('piaskownica')) && /Wróć do wersji produkcyjnej/.test(T('piaskownica')) && /Odśwież kopię z produkcji/.test(T('piaskownica')), 'tryb testowy używa nazw przycisków z interfejsu');
  ok(/Zamknij dobę/.test(T('wirtualne')) && /Zapisz zrzut/.test(T('wirtualne')) && /Przywróć zrzut/.test(T('wirtualne')) && /Wirtualne dni \(tylko test\)/.test(T('wirtualne')), 'wirtualne dni używają nazw przycisków z interfejsu');
  ok(/Phone Link/.test(T('komputer')) && /scrcpy/.test(T('komputer')) && /dane są tylko w telefonie/.test(T('komputer')) && !!d.querySelector('#h-komputer a[data-hl="kopia"]'), 'podgląd z komputera: tylko nazwy rozwiązań, ostrzeżenie o danych i link do kopii');
  ok(/nie ma|Osobnego „trybu szkoleniowego”/.test(T('piaskownica')), 'temat o teście mówi wprost, że osobnego trybu szkoleniowego nie ma');
  // uproszczone lekcje
  const len = id => T(id).length;
  ok(len('zobowiazanie') < 900 && len('kartki') < 800 && len('kary') < 900, 'lekcje o zobowiązaniu, kartkach i karach są krótkie', [len('zobowiazanie'), len('kartki'), len('kary')].join('/'));
  ok(/Zobowiązanie: 3 niewykonania z rzędu to kara/.test(T('zobowiazanie')) && /Karna ławka/.test(T('zobowiazanie')), 'lekcja o zobowiązaniu podaje dokładną nazwę pola z formularza');
  ok(!!d.getElementById('h-karyzasady') && /jedną dziennie/.test(T('karyzasady')) && /archiwizować/.test(T('karyzasady')) && /nie są bolesne ani szkodliwe/.test(T('karyzasady')), 'pełne zasady są w osobnym temacie (jedna kara dziennie, archiwizacja, ostrzeżenie)');
  ok(['zobowiazanie', 'kartki', 'kary'].every(id => !!d.querySelector(`#h-${id} .hsee a.hchip[data-hl="karyzasady"]`)), 'każda z trzech lekcji linkuje do pełnych zasad');
  ok(!!d.querySelector('#h-kary a[data-hl="lawka"]') && !d.querySelector('#h-karyzasady .hstep'), 'lekcja o karach linkuje do ławki, a pełne zasady stoją poza ścieżką');
  ok(!/\{\{|\}\}/.test(d.getElementById('help').textContent), 'żadna nazwa interfejsu nie została niepodstawiona');
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
  const b = await boot('en'); b.d.getElementById('hq').click(); await sleep(900);
  ok(b.d.querySelector('#h-piaskownica summary .ht').textContent === 'Test mode: practise without risk' && /Close the day/.test(b.d.getElementById('h-wirtualne').textContent) && /Commitment: 3 misses in a row mean a penalty/.test(b.d.getElementById('h-zobowiazanie').textContent) && b.d.querySelector('.hg[data-g="ciekawe"] span').textContent === 'For the curious', 'wersja angielska grupy (nazwy z interfejsu: Close the day, nazwa pola zobowiązania)');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack).split('\n').slice(0, 3).join(' / ')); }


console.log('\n[H11] Wygląd i porządek, Diagnostyka i poprawki z przeglądu pokrycia funkcji');
try {
  const a = await boot('pl'), { d, w } = a;
  d.getElementById('hq').click(); await sleep(900);
  const T = id => d.getElementById('h-' + id).textContent;
  const ids6 = ['skorki', 'ustawienia', 'archiwum', 'szukanie'];
  ok(ids6.every(id => !!d.getElementById('h-' + id)) && !!d.getElementById('h-diagnostyka'), 'nowe tematy (skórki, Ustawienia, archiwum, szukanie, diagnostyka) są na liście');
  ok(d.querySelector('#h-skorki .hstep').textContent === 'Krok 1 z 4' && d.querySelector('#h-szukanie .hstep').textContent === 'Krok 4 z 4' && !d.querySelector('#h-szukanie .hnext'), 'ścieżka „Wygląd i porządek” liczy 1 z 4 … 4 z 4');
  ok(d.querySelector('.hg[data-g="wyglad"] span').textContent === 'Wygląd i porządek' && d.querySelector('.hg[data-g="wyglad"] .hgc').textContent === '0/4', 'grupa ma tytuł i licznik 0/4');
  ok(/Basic \(Klasyczny\)/.test(T('skorki')) && /Kwadratowy \(Precyzyjny\)/.test(T('skorki')) && /Cyberpunk 2077 \(Neon\)/.test(T('skorki')) && /Wybierz skórkę/.test(T('skorki')) && /Wygląd i język/.test(T('skorki')), 'skórki: trzy nazwy skórek i ścieżka Ustawienia → Wygląd i język → Wybierz skórkę');
  ok(/ciemny zawsze/.test(T('skorki')) && /same przełączają się/.test(T('skorki')), 'skórki: wyjaśniają jasny/ciemny tryb (Cyberpunk zawsze ciemny)');
  const groups = ['Listy i przyczyny', 'Monety i sklepik', 'Pauza', 'Karna ławka', 'Wygląd i język', 'Dane', 'Aplikacja i diagnostyka'];
  ok(groups.every(g => T('ustawienia').includes(g)), 'mapa Ustawień wymienia wszystkie siedem grup');
  ok(/Anuluj \(do archiwum\)/.test(T('archiwum')) && /Przywróć/.test(T('archiwum')) && /Zadanie idzie do archiwum/.test(T('archiwum')) && /Do zrobienia/.test(T('archiwum')), 'archiwum: anulowanie, przywracanie i decyzja po porażce, nazwy z interfejsu');
  ok(/Szukaj zadań/.test(T('szukanie')) && /Szukaj pomysłów/.test(T('szukanie')), 'szukanie: oba pola wyszukiwania');
  ok(['Ochrona przed usunięciem', 'Sprawdź spójność', 'Kopiuj raport', 'Zapisz raport', 'Ostatnie zdarzenia', 'Wyczyść dziennik'].every(x => T('diagnostyka').includes(x)) && d.querySelector('#h-aktualizacje .hnext').textContent.startsWith('Dalej: Diagnostyka'), 'diagnostyka: nazwy ekranu i przycisków, a „Aktualizacje” prowadzą do niej');
  // poprawki w istniejących lekcjach
  ok(/Zadanie idzie do archiwum/.test(T('nieudane')) && !!d.querySelector('#h-nieudane a[data-hl="archiwum"]'), 'lekcja „Nie zdążyłem” mówi, co dzieje się z zadaniem po porażce, i linkuje do archiwum');
  ok(/Skuteczność/.test(T('zrobione')) && /czy wraca do/.test(T('zrobione')), '„Zrobione”: skuteczność i dokąd wraca Cofnij');
  ok(/Tempo animacji/.test(T('doodle')) && /Pokazuj raz dziennie/.test(T('doodle')), 'doodle: tempo animacji i przełącznik „Pokazuj raz dziennie”');
  ok(/Kup/.test(T('monety')) && /Sklepik/.test(T('monety')), 'monety: potwierdzenie zakupu');
  ok(['aktualizacje', 'kontakt', 'piaskownica'].every(id => /Aplikacja i diagnostyka/.test(T(id))), 'ścieżki do Diagnostyki i trybu testowego zawierają grupę „Aplikacja i diagnostyka”');
  ok(!/\{\{|\}\}/.test(d.getElementById('help').textContent), 'żadna nazwa interfejsu nie została niepodstawiona');
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
  const b = await boot('en'); b.d.getElementById('hq').click(); await sleep(900);
  ok(b.d.querySelector('#h-skorki summary .ht').textContent === 'Skins: change how Tuduś looks' && /Square \(Crisp Grid\)/.test(b.d.getElementById('h-skorki').textContent) && /Cancel \(to archive\)/.test(b.d.getElementById('h-archiwum').textContent) && b.d.querySelector('.hg[data-g="wyglad"] span').textContent === 'Look and order', 'wersja angielska: skórki, nazwa przycisku anulowania i grupa');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack).split('\n').slice(0, 3).join(' / ')); }

console.log(`\nWynik: ${pass} ok, ${fail} błędów`);
process.exit(fail ? 1 : 0);
