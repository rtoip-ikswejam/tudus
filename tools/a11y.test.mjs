// Testy dostępności (jsdom): stany ARIA kart i list, obszar komunikatów dla czytników ekranu, rozmiar pól wyboru.
// Kontrast kolorów sprawdzają check.py (tokeny skórek) i opcjonalnie a11y.mjs (przeglądarka).
// Uruchomienie:  cd tools && node a11y.test.mjs        (test)
//                cd tools && TUDUS_DIR=. node a11y.test.mjs   (produkcja)
import pkg from 'jsdom';
const { JSDOM, ResourceLoader, VirtualConsole } = pkg;
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ORIGIN = 'https://example.test', BASE = '/tudus/';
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
async function boot(lang) {
  const errors = [], vc = new VirtualConsole();
  vc.on('jsdomError', e => errors.push(String(e.message || e)));
  const html = fs.readFileSync(path.join(ROOT, DIR, 'index.html'), 'utf8');
  const dom = new JSDOM(html, {
    url: ORIGIN + BASE + DIRP, runScripts: 'dangerously', resources: new Loader(), pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      w.localStorage.setItem('kanban-lang', lang);
      w.matchMedia = w.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
      w.scrollTo = () => {}; w.scrollBy = () => {};
      w.Element.prototype.scrollIntoView = function () {};
      w.fetch = () => Promise.resolve({ ok: false });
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
const tick = () => sleep(200);

console.log('\n[A1] Karty: aria-current');
try {
  const { d, w, errors } = await boot('pl');
  const cur = () => [...d.querySelectorAll('header [data-tab]')].filter(t => t.getAttribute('aria-current') === 'page').map(t => t.dataset.tab);
  ok(cur().length === 1, 'dokładnie jedna karta ma aria-current="page"', cur().join(','));
  const tabs = [...d.querySelectorAll('.tab')].map(t => t.dataset.tab);
  for (const t of tabs) { d.querySelector(`.tab[data-tab="${t}"]`).click(); await tick(); ok(cur().length === 1 && cur()[0] === t && d.querySelector(`.tab[data-tab="${t}"]`).classList.contains('on'), `karta „${t}”: aria-current zgadza się ze stanem „on”`, cur().join(',')); }
  d.querySelector('.gear').click(); await tick();
  ok(cur().join(',') === 'set', 'zębatka (Ustawienia) dostaje aria-current, gdy są otwarte', cur().join(','));
  ok(errors.length === 0, 'brak błędów skryptu', errors.join(' | '));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[A2] Listy: aria-pressed');
try {
  const { d, w } = await boot('pl');
  const pr = () => [...d.querySelectorAll('#ab .ar')].map(b => b.getAttribute('aria-pressed') + ':' + b.classList.contains('on'));
  ok(d.querySelectorAll('#ab .ar').length >= 2 && [...d.querySelectorAll('#ab .ar')].every(b => b.hasAttribute('aria-pressed')), 'każda pigułka listy ma aria-pressed');
  ok(pr().every(x => x === 'true:true' || x === 'false:false'), 'aria-pressed zgadza się ze stanem „on”', pr().join(' '));
  const other = [...d.querySelectorAll('#ab .ar')].find(b => !b.classList.contains('on')); other.click(); await tick();
  ok(pr().every(x => x === 'true:true' || x === 'false:false') && d.querySelectorAll('#ab .ar[aria-pressed="true"]').length === 1, 'po przełączeniu listy dokładnie jedna jest „pressed”', pr().join(' '));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[A3] Komunikaty dla czytników ekranu');
try {
  const { d, w } = await boot('pl');
  const live = d.getElementById('live');
  ok(!!live && live.getAttribute('role') === 'status' && live.getAttribute('aria-live') === 'polite', 'jest stały obszar #live (role=status, aria-live=polite)');
  w.eval("toast('Odłożono do jutra')"); await sleep(150);
  ok(live.textContent === 'Odłożono do jutra', 'zwykły komunikat toast() trafia do obszaru #live', live.textContent);
  w.eval("toast('Drugi komunikat')"); await sleep(150);
  ok(live.textContent === 'Drugi komunikat', 'kolejny komunikat zastępuje poprzedni', live.textContent);
  const u = (() => { w.eval("toastU('Zrobione',1,2)"); return d.querySelector('.toast[role="status"]'); })();
  ok(!!u, 'komunikat z przyciskiem Cofnij nadal ma role=status');
  const vis = w.getComputedStyle(live);
  ok(/\.sr\{[^}]*clip:rect/.test(d.documentElement.innerHTML) && live.classList.contains('sr'), 'obszar #live jest ukryty wizualnie (klasa .sr)');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[A4] Cele dotykowe i kontrast w stylach');
try {
  const html = fs.readFileSync(path.join(ROOT, DIR, 'index.html'), 'utf8');
  const m = html.match(/label\.ck input\{width:(\d+)px;height:(\d+)px/);
  ok(!!m && +m[1] >= 24 && +m[2] >= 24, 'pola wyboru mają co najmniej 24×24 px (WCAG 2.5.8)', m ? m[0] : 'brak reguły');
  ok(/\.balchip\{[^}]*color:var\(--fg\)/.test(html) && !/\.balchip\{[^}]*background:var\(--ln\)/.test(html), 'etykiety bilansu używają koloru tekstu --fg i nie leżą na tle --ln');
  ok(/\.sr\{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect/.test(html), 'klasa .sr (tylko dla czytników ekranu) jest zdefiniowana');
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack).split('\n').slice(0, 3).join(' / ')); }

console.log(`\nWynik: ${pass} ok, ${fail} błędów`);
process.exit(fail ? 1 : 0);
