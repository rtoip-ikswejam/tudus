// Przegląd dostępności w prawdziwej przeglądarce (opcjonalny): kontrast tekstu (WCAG 1.4.3) i nazwy kontrolek
// dla trzech skórek × jasny/ciemny tryb × ekrany (Dzisiaj, Do zrobienia, Zrobione, Statystyki, Ustawienia, Pomoc).
// Wymaga pakietu playwright (nie jest w package.json):  npm i --no-save playwright && npx playwright install chromium
// Użycie:  cd tools && node a11y.mjs [test|.]        Gdy playwright jest niedostępny, skrypt się pomija (kod wyjścia 0).
// Zmienna PW_CHROMIUM może wskazać własny plik wykonywalny Chromium.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = process.argv[2] || 'test', DIRP = DIR === '.' ? '' : DIR + '/';
let chromium;
try { ({ chromium } = await import('playwright')); } catch { console.log('a11y.mjs: pominięto (brak pakietu playwright; zob. komentarz na początku pliku).'); process.exit(0); }

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
});
await new Promise(r => server.listen(0, r));
const URLBASE = `http://localhost:${server.address().port}/${DIRP}index.html`;

const SCAN = () => {
  const out = { contrast: [], names: [] };
  const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true });
  const parse = c => { if (!c || c === 'transparent') return null; let m = c.match(/^rgba?\(([^)]+)\)$/); if (m) { const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; }
    cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data;
    let a = 1; const am = c.match(/\/\s*([\d.]+%?)\s*\)$/); if (am) a = am[1].endsWith('%') ? parseFloat(am[1]) / 100 : parseFloat(am[1]); return { r: d[0], g: d[1], b: d[2], a }; };
  const over = (f, b) => ({ r: f.r * f.a + b.r * (1 - f.a), g: f.g * f.a + b.g * (1 - f.a), b: f.b * f.a + b.b * (1 - f.a), a: 1 });
  const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c.r) + .7152 * f(c.g) + .0722 * f(c.b); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const effBg = el => { const chain = []; let e = el, grad = false; while (e && e.nodeType === 1) { const cs = getComputedStyle(e);
      if (/gradient/.test(cs.backgroundImage || '')) grad = true; const c = parse(cs.backgroundColor); if (c && c.a > 0.001) chain.push(c); if (c && c.a >= 1) break; e = e.parentElement; }
    let base = { r: 255, g: 255, b: 255, a: 1 }; for (let i = chain.length - 1; i >= 0; i--) base = over(chain[i], base); return { c: base, grad }; };
  const opac = el => { let o = 1, e = el; while (e && e.nodeType === 1) { o *= parseFloat(getComputedStyle(e).opacity); e = e.parentElement; } return o; };
  const shown = el => { const r = el.getBoundingClientRect(), cs = getComputedStyle(el); if (!(r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none')) return false;
    const det = el.closest('details'); return !(det && !det.open && !el.closest('summary')); };
  const sel = el => { let s = el.tagName.toLowerCase(); if (el.id) s += '#' + el.id; if (typeof el.className === 'string' && el.className.trim()) s += '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.'); return s; };
  const seen = new Set();
  document.querySelectorAll('body *').forEach(el => {
    if (!shown(el)) return;
    const own = [...el.childNodes].filter(n => n.nodeType === 3 && n.textContent.trim()).map(n => n.textContent.trim()).join(' ');
    if (!own || /^TEST$|trybie testowym|Wróć do wersji produkcyjnej|Odśwież kopię z produkcji|Awaryjny powrót/.test(own)) return;
    if (el.matches(':disabled,[aria-disabled="true"]') || el.closest('button:disabled')) return; // WCAG 1.4.3: nieaktywne kontrolki są wyłączone z wymogu kontrastu
    const cs = getComputedStyle(el), fg = parse(cs.color); if (!fg) return;
    const bg = effBg(el), fgc = over({ ...fg, a: fg.a * opac(el) }, bg.c), r = ratio(fgc, bg.c);
    const px = parseFloat(cs.fontSize), large = px >= 24 || (px >= 18.66 && parseInt(cs.fontWeight) >= 700), need = large ? 3 : 4.5;
    if (r < need) { const key = sel(el) + cs.color + JSON.stringify(bg.c); if (!seen.has(key)) { seen.add(key); out.contrast.push({ sel: sel(el), text: own.slice(0, 30), ratio: Math.round(r * 100) / 100, need, grad: bg.grad }); } }
  });
  document.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea,summary,[role=button],[data-a]').forEach(el => {
    if (!shown(el) || el.matches('details,section,main,div,span,li,label') && !el.matches('[data-a]')) return;
    const nm = (el.getAttribute('aria-label') || el.getAttribute('title') || el.innerText || el.value || el.placeholder || '').trim();
    if (!nm && !(el.labels && el.labels.length)) out.names.push({ sel: sel(el), html: el.outerHTML.slice(0, 80) });
  });
  return out;
};

const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
let bad = 0, scans = 0; const lines = [];
for (const scheme of ['light', 'dark']) for (const th of ['basic', 'square', 'cyberpunk']) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 760 }, isMobile: true, hasTouch: true, colorScheme: scheme });
  const pg = await ctx.newPage();
  await pg.addInitScript(`localStorage.setItem('kanban-lang','pl');localStorage.setItem('kanban-theme','${th}')`);
  await pg.goto(URLBASE); await pg.waitForTimeout(1700);
  await pg.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
  for (const t of ['Napisać raport', 'Kupić chleb']) { await pg.fill('#qi', t); await pg.click('[data-a=qa]'); await pg.waitForTimeout(120); }
  const check = async view => { await pg.waitForTimeout(250); const r = await pg.evaluate(SCAN); scans++;
    for (const c of r.contrast) { bad++; lines.push(`KONTRAST ${scheme}/${th} [${view}] ${c.sel} ${JSON.stringify(c.text)} ${c.ratio}:1 (min ${c.need})${c.grad ? ' (gradient)' : ''}`); }
    for (const n of r.names) { bad++; lines.push(`NAZWA    ${scheme}/${th} [${view}] ${n.sel} ${n.html}`); } };
  await check('Dzisiaj');
  for (const [tab, name] of [['todo', 'Do zrobienia'], ['done', 'Zrobione'], ['stat', 'Statystyki']]) { await pg.click(`.tab[data-tab="${tab}"]`); await check(name); }
  await pg.click('.gear'); await pg.waitForTimeout(300); await pg.evaluate(() => document.querySelectorAll('.set details').forEach(d => d.open = true)); await check('Ustawienia');
  await pg.click('.tab[data-tab="prog"]');
  if (await pg.evaluate("typeof sprintPause==='function'")) { await pg.evaluate("sprintStart(S.tasks[0],10)"); await pg.waitForTimeout(400); await check('Sprint');
    await pg.click('#sppz'); await pg.waitForTimeout(250); await check('Sprint (pauza)');
    await pg.click('#sprh'); await pg.waitForTimeout(250); await check('Sprint ukryty (znaczek ⏸)');
    await pg.evaluate("sprintRun()"); await pg.waitForTimeout(200); await pg.click('#spcn'); await pg.waitForTimeout(150); await pg.evaluate("S.sprint=null;save();sprClose()"); await pg.waitForTimeout(200); }
  if (await pg.$('#fq')) { await pg.click('#fq'); await pg.waitForTimeout(500);
    for (const t of ['Dobrze mi idzie, gdy mam krótką listę.', 'Wciągnęło mnie, bo zacząłem od ciekawego fragmentu.']) { await pg.fill('#fnew', t); await pg.click('#fadd'); await pg.waitForTimeout(150); }
    await pg.click('#flst [data-f="ed"]'); await pg.waitForTimeout(150); await check('Strefa Flow (edycja)');
    await pg.click('#flst [data-f="no"]'); await pg.click('#flst [data-f="dl"]'); await pg.waitForTimeout(150); await check('Strefa Flow (usuwanie)');
    await pg.click('#flst [data-f="no"]'); await check('Strefa Flow'); await pg.click('#fcsvb'); await pg.waitForTimeout(150); await check('Strefa Flow (eksport CSV)'); await pg.click('#fq'); await pg.waitForTimeout(200); }
  if (await pg.$('#hq')) { await pg.click('#hq'); await pg.waitForTimeout(700); await pg.evaluate("helpGo('zamknij')"); await pg.waitForTimeout(400); await check('Pomoc'); }
  await ctx.close();
}
await browser.close(); server.close();
lines.forEach(l => console.log(l));
console.log(`\na11y.mjs (${DIR}): ${scans} przeglądów, ${bad} naruszeń`);
process.exit(bad ? 1 : 0);
