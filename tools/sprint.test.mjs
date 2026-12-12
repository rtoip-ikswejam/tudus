// Testy pauzy w sprincie (jsdom): Pauza → Wznów, Ukryj ze znaczkiem ⏸, przeżycie restartu aplikacji, liczenie przepracowanych
// minut bez czasu pauzy, blokada ekranu, komunikat przy próbie startu drugiego sprintu.
// Uruchomienie:  cd tools && node sprint.test.mjs        (test)
//                cd tools && TUDUS_DIR=. node sprint.test.mjs   (produkcja)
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
  const errors = [], vc = new VirtualConsole(), lock = { req: 0, rel: 0 };
  vc.on('jsdomError', e => errors.push(String(e.message || e)));
  const html = fs.readFileSync(path.join(ROOT, DIR, 'index.html'), 'utf8');
  const dom = new JSDOM(html, {
    url: ORIGIN + BASE + DIRP, runScripts: 'dangerously', resources: new Loader(), pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      w.localStorage.setItem('kanban-lang', lang);
      if (raw) w.localStorage.setItem(KEY, raw);
      w.matchMedia = w.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
      w.scrollTo = () => {}; w.scrollBy = () => {};
      w.Element.prototype.scrollIntoView = function () {};
      w.fetch = () => Promise.resolve({ ok: false });
      Object.defineProperty(w.navigator, 'wakeLock', { value: { request: async () => { lock.req++; return { release: async () => { lock.rel++; }, addEventListener() {} }; } }, configurable: true });
      const D = w.HTMLDialogElement.prototype;
      D.showModal = function () { this.setAttribute('open', ''); }; D.close = function () { this.removeAttribute('open'); };
      w.addEventListener('error', e => errors.push('window.error: ' + (e.message || e.error)));
    },
  });
  await new Promise(r => dom.window.addEventListener('load', r));
  await sleep(1500);
  const dl = dom.window.document.getElementById('dlg'); if (dl && dl.hasAttribute('open')) dl.removeAttribute('open'); // okno startowe
  return { w: dom.window, d: dom.window.document, errors, lock, ev: c => dom.window.eval(c) };
}
let pass = 0, fail = 0;
const ok = (c, n, i = '') => { c ? pass++ : fail++; console.log((c ? '  ok   ' : '  FAIL ') + n + (c || !i ? '' : '  → ' + i)); };
const tick = () => sleep(200);
const addTask = async a => { a.d.getElementById('qi').value = 'Pisanie rozdziału'; a.d.querySelector('[data-a=qa]').click(); await tick(); };
const ov = a => a.d.getElementById('spov');
const clock = a => (a.d.getElementById('spt') || {}).textContent;

console.log('\n[P1] Pauza i wznowienie');
let rawPaused = null;
try {
  const a = await boot('pl'); await addTask(a);
  a.ev("sprintStart(S.tasks[0],10)"); await tick();
  ok(!!ov(a) && !!a.d.getElementById('sppz') && a.d.getElementById('sppz').textContent === 'Pauza' && !a.d.getElementById('spcn'), 'trwający sprint ma przycisk „Pauza” (i nie ma „Wznów”)');
  ok(a.lock.req >= 1, 'trwający sprint prosi o blokadę wygaszania ekranu');
  a.ev("S.sprint.start-=180000;S.sprint.end-=180000;sprintTick()");
  ok(clock(a) === '07:00', 'po 3 minutach zostaje 07:00', clock(a));
  const rel0 = a.lock.rel;
  a.d.getElementById('sppz').click(); await tick();
  const sp = a.ev('S.sprint');
  ok(typeof sp.pa === 'number' && sp.pa >= 418000 && sp.pa <= 421000 && typeof sp.pz === 'number', 'Pauza zapisuje pozostały czas (ok. 7 minut) i chwilę wstrzymania', JSON.stringify(sp));
  ok(a.ev('SPR.iv') === null, 'odliczanie (interwał) jest zatrzymane');
  ok(clock(a) === '07:00' && /Pauza od/.test(a.d.querySelector('.spr-u').textContent) && /wstrzymany/.test(a.d.getElementById('sph').textContent), 'panel pokazuje zatrzymane 07:00, „Pauza od …” i podpowiedź o wstrzymaniu');
  ok(!!a.d.getElementById('spcn') && a.d.getElementById('spcn').textContent === 'Wznów' && !a.d.getElementById('sppz') && !!a.d.getElementById('sprh') && !!a.d.getElementById('spx'), 'w pauzie są przyciski „Wznów”, „Ukryj” i „Przerwij” (bez „Pauza”)');
  ok(a.lock.rel > rel0, 'pauza zwalnia blokadę wygaszania (ekran może zgasnąć)');
  // godzina nieobecności: stary „end” nie kończy sprintu
  a.ev("S.sprint.end=Date.now()-3600000;S.sprint.pz-=3600000;sprintTick();sprintResume();"); await tick();
  ok(!!a.ev('S.sprint') && a.ev('S.spr.length') === 0 && clock(a) === '07:00' && !/skończy/.test(ov(a).textContent), 'po godzinie pauzy sprint nadal jest wstrzymany (nie kończy się sam), czas stoi na 07:00');
  a.ev("save()"); rawPaused = a.w.localStorage.getItem(KEY);
  // restart aplikacji w trakcie pauzy
  const b = await boot('pl', { raw: rawPaused });
  ok(!!ov(b) && !!b.d.getElementById('spcn') && clock(b) === '07:00' && b.ev('S.spr.length') === 0, 'po ponownym uruchomieniu aplikacji wstrzymany sprint wraca w pauzie (07:00, „Wznów”), nic się nie kończy');
  ok(b.lock.req === 0, 'wstrzymany sprint po starcie nie blokuje wygaszania ekranu');
  b.d.getElementById('spcn').click(); await tick();
  const s2 = b.ev('S.sprint'), left = s2.end - Date.now();
  ok(s2.pa === undefined && s2.pz === undefined && left > 418000 && left <= 421500, 'Wznów ustawia nowy koniec za ok. 7 minut i kasuje stan pauzy', JSON.stringify(s2));
  ok(s2.pt >= 3590000, 'czas pauzy (ok. godzina) jest sumowany w polu pt', String(s2.pt));
  ok(!!b.d.getElementById('sppz') && !b.d.getElementById('spcn') && b.ev('SPR.iv') !== null && clock(b) === '07:00', 'po wznowieniu wraca przycisk „Pauza”, odliczanie biegnie od 07:00');
  ok(b.lock.req >= 1, 'po wznowieniu ekran znów jest blokowany');
  b.ev("S.sprint.end=Date.now()-1;sprintTick()"); await tick();
  const spr = b.ev('S.spr');
  ok(spr.length === 1 && spr[0].m === 10 && spr[0].c === 1 && b.ev('S.sprint') === null, 'sprint po wznowieniu kończy się normalnie i zapisuje pełne 10 minut jako ukończony');
  ok(a.errors.length === 0 && b.errors.length === 0, 'brak błędów skryptu', a.errors.concat(b.errors).join(' | '));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[P2] Ukrycie wstrzymanego sprintu i znaczek ⏸');
try {
  const a = await boot('pl'); await addTask(a);
  a.ev("sprintStart(S.tasks[0],10)"); await tick();
  a.d.getElementById('sppz').click(); await tick();
  a.d.getElementById('sprh').click(); await tick();
  const mk = () => a.d.querySelector('[data-sprt]');
  ok(!ov(a) && !!mk() && /^⏸ 10:00/.test(mk().textContent) && mk().hasAttribute('data-sprp'), 'po ukryciu panelu przy zadaniu jest znaczek ⏸ z zatrzymanym czasem', mk() && mk().textContent);
  ok(/Sprint wstrzymany: zostało/.test(mk().getAttribute('aria-label') || ''), 'znaczek ⏸ ma opis dla czytników ekranu');
  a.ev('sprintTick()'); await tick();
  ok(/^⏸ 10:00/.test(mk().textContent), 'czas na znaczku stoi w miejscu (tick go nie rusza)');
  a.ev("sprintAsk(S.tasks[0])"); await tick();
  ok(/Sprint jest wstrzymany/.test(a.d.getElementById('live').textContent) && !a.d.getElementById('dlg').hasAttribute('open'), 'próba startu sprintu przy wstrzymanym mówi, że trzeba go wznowić lub przerwać');
  mk().click(); await tick();
  ok(!!ov(a) && !!a.d.getElementById('spcn'), 'dotknięcie znaczka ⏸ otwiera wstrzymany sprint');
  a.d.getElementById('spcn').click(); await tick(); a.d.getElementById('sprh').click(); await tick();
  ok(/^⏱ /.test(mk().textContent) && !mk().hasAttribute('data-sprp'), 'po wznowieniu i ukryciu znaczek wraca do ⏱ (czas biegnie)');
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[P3] Przepracowane minuty nie obejmują pauzy');
try {
  const a = await boot('pl'); await addTask(a);
  a.ev("sprintStart(S.tasks[0],25)"); await tick();
  a.ev("S.sprint.start-=600500;S.sprint.end-=600500;"); // minęło 10 min pracy
  a.d.getElementById('sppz').click(); await tick();
  a.ev("S.sprint.pz-=3600000;S.sprint.start-=3600000"); // pauza trwa godzinę (start cofnięty o tyle samo, żeby oś czasu była spójna)
  a.d.getElementById('spx').click(); a.d.querySelector('#dlg [data-o="0"]').click(); await tick();
  const l = a.ev('S.spr');
  ok(l.length === 1 && l[0].m === 10 && l[0].c === 0 && a.ev('S.sprint') === null && !ov(a), 'przerwanie w trakcie godzinnej pauzy zapisuje 10 przepracowanych minut (nie 25 ani 70) jako nieukończony sprint', JSON.stringify(l));
  const b = await boot('pl'); await addTask(b);
  b.ev("sprintStart(S.tasks[0],25)"); await tick();
  b.ev("S.sprint.start=Date.now()-5*60000"); b.d.getElementById('sppz').click(); await tick();
  b.ev("S.sprint.pz-=30*60000"); b.d.getElementById('spcn').click(); await tick();
  b.ev("S.sprint.start-=30*60000"); // te 30 minut upłynęło w pauzie
  b.d.getElementById('spx').click(); b.d.querySelector('#dlg [data-o="0"]').click(); await tick();
  const l2 = b.ev('S.spr');
  ok(l2.length === 1 && l2[0].m === 5, 'pauza, wznowienie i przerwanie: zapisane 5 minut pracy (pauza 30 minut nie liczy się)', JSON.stringify(l2));
  ok(a.errors.length === 0 && b.errors.length === 0, 'brak błędów skryptu', a.errors.concat(b.errors).join(' | '));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[P4] Przypadki brzegowe i brak regresji');
try {
  const a = await boot('pl'); await addTask(a);
  a.ev("sprintStart(S.tasks[0],10)"); await tick();
  a.ev("S.sprint.end=Date.now()-5"); a.ev("sprintPause()"); await tick();
  ok(a.ev('S.sprint') === null && a.ev('S.spr.length') === 1 && a.ev('S.spr[0].c') === 1, 'pauza po upływie czasu nie wstrzymuje, tylko kończy sprint');
  const b = await boot('pl'); await addTask(b);
  b.ev("sprintStart(S.tasks[0],10)"); await tick();
  b.d.getElementById('sppz').click(); await tick();
  const pa1 = b.ev('S.sprint.pa'); b.ev("sprintPause()"); ok(b.ev('S.sprint.pa') === pa1, 'drugie wywołanie pauzy niczego nie zmienia');
  b.d.getElementById('spcn').click(); await tick();
  const end1 = b.ev('S.sprint.end'); b.ev("sprintCont()"); ok(b.ev('S.sprint.end') === end1 && b.ev('S.sprint.pa') === undefined, 'wznowienie sprintu, który nie jest wstrzymany, niczego nie zmienia');
  // regresja: bez pauzy sprint, który skończył się w czasie nieobecności, kończy się po powrocie
  b.ev("S.sprint.end=Date.now()-1000;sprintResume()"); await tick();
  ok(b.ev('S.spr.length') === 1 && /Sprint skończył się o/.test(ov(b).textContent), 'bez pauzy sprint, który skończył się podczas nieobecności, nadal kończy się po powrocie (zachowanie dotychczasowe)');
  ok(a.errors.length === 0 && b.errors.length === 0, 'brak błędów skryptu', a.errors.concat(b.errors).join(' | '));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack).split('\n').slice(0, 3).join(' / ')); }

console.log('\n[P5] Wersja angielska');
try {
  const a = await boot('en'); a.d.getElementById('qi').value = 'Writing'; a.d.querySelector('[data-a=qa]').click(); await tick();
  a.ev("sprintStart(S.tasks[0],10)"); await tick();
  ok(a.d.getElementById('sppz').textContent === 'Pause', 'przycisk po angielsku: Pause');
  a.d.getElementById('sppz').click(); await tick();
  ok(a.d.getElementById('spcn').textContent === 'Resume' && /Paused since/.test(a.d.querySelector('.spr-u').textContent) && /Sprint paused/.test(a.d.getElementById('sph').textContent), 'po angielsku: Resume, „Paused since …”, podpowiedź o wstrzymaniu');
  a.d.getElementById('sprh').click(); await tick();
  ok(/Sprint paused: 10:00 left/.test(a.d.querySelector('[data-sprt]').getAttribute('aria-label')), 'opis znaczka ⏸ po angielsku');
  ok(a.errors.length === 0, 'brak błędów skryptu', a.errors.join(' | '));
} catch (e) { ok(false, 'sekcja przerwana wyjątkiem', String(e.stack).split('\n').slice(0, 3).join(' / ')); }

console.log(`\nWynik: ${pass} ok, ${fail} błędów`);
process.exit(fail ? 1 : 0);
