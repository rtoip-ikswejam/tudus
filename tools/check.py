#!/usr/bin/env python3
"""Kontrola przed wydaniem Tudusia. Uruchomienie z katalogu głównego repo:  python3 tools/check.py
Kod wyjścia 1 = jest błąd (nie wydawać). Ostrzeżenia nie blokują."""
import json, os, re, subprocess, sys, tempfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
errors, warns = [], []
def err(m): errors.append(m); print('  BŁĄD   ' + m)
def warn(m): warns.append(m); print('  uwaga  ' + m)
def ok(m): print('  ok     ' + m)
def rd(p): return open(os.path.join(ROOT, p), encoding='utf8').read()
def exists(p): return os.path.exists(os.path.join(ROOT, p))

def node_check(label, code):
    with tempfile.NamedTemporaryFile('w', suffix='.js', delete=False, encoding='utf8') as f:
        f.write(code); name = f.name
    try:
        r = subprocess.run(['node', '--check', name], capture_output=True, text=True)
    except FileNotFoundError:
        warn('brak node: pomijam sprawdzanie składni'); return None
    finally:
        os.unlink(name)
    if r.returncode: err(f'składnia JS: {label}: ' + r.stderr.strip().splitlines()[-1][:160] + '  | ' + (r.stderr.strip().splitlines()[1][:120] if len(r.stderr.strip().splitlines()) > 1 else ''))
    return r.returncode == 0

def check_dir(d):
    pre = d + '/' if d else ''
    name = d or 'produkcja (root)'
    print(f'\n== {name} ==')
    if not exists(pre + 'index.html') or not exists(pre + 'sw.js'):
        err(f'{name}: brak index.html lub sw.js'); return
    html, sw = rd(pre + 'index.html'), rd(pre + 'sw.js')

    # 1. wersje
    mv = re.search(r"const V='([^']+)'", html)
    ms = re.search(r"const VER\s*=\s*'([^']+)'", sw) or re.search(r"const C\s*=\s*'kanban-([^']+)'", sw)
    sp = re.search(r'id="spv">v([^<]+)<', html)
    if not mv or not ms: err(f'{name}: nie znaleziono wersji w index.html lub sw.js')
    else:
        if mv.group(1) != ms.group(1): err(f'{name}: wersja w index.html ({mv.group(1)}) != sw.js ({ms.group(1)})')
        elif sp and sp.group(1) != mv.group(1): err(f'{name}: wersja na splashu ({sp.group(1)}) != V ({mv.group(1)})')
        else: ok(f'wersja {mv.group(1)} spójna (index.html, sw.js, splash)')

    # 2. składnia JS
    scripts = re.findall(r'<script>(.*?)</script>', html, re.S)
    good = all(node_check(f'{pre}index.html <script #{i}>', s) is not False for i, s in enumerate(scripts))
    for f in ['sw.js', 'themes.js', 'lang/pl.js', 'lang/en.js']:
        if exists(pre + f): good = (node_check(pre + f, rd(pre + f)) is not False) and good
    if good: ok('składnia JS wszystkich skryptów')

    # 3. pliki w SW, skrypty, ikony
    lists = re.findall(r"const (?:NEED|OPT)\s*=\s*\[(.*?)\]", sw, re.S)
    files = [x for l in lists for x in re.findall(r"'([^']+)'", l)]
    miss = [f for f in files if f != './' and not exists(pre + f)]
    if miss: err(f'{name}: sw.js wymienia nieistniejące pliki: {miss}')
    else: ok(f'{len(files)} plików z listy service workera istnieje')
    miss = [s for s in re.findall(r'<script[^>]+src="([^"]+)"', html) if not exists(pre + s)]
    if miss: err(f'{name}: index.html ładuje nieistniejące skrypty: {miss}')
    if exists(pre + 'manifest.json'):
        try:
            icons = [i['src'] for i in json.loads(rd(pre + 'manifest.json')).get('icons', [])]
            miss = [i for i in icons if not exists(pre + i)]
            if miss: err(f'{name}: manifest.json wskazuje brakujące ikony: {miss}')
        except Exception as e: err(f'{name}: manifest.json nie jest poprawnym JSON: {e}')

    # 4. tłumaczenia
    if exists(pre + 'lang/en.js'):
        en = set(re.findall(r'^"((?:[^"\\]|\\.)*)"\s*:', rd(pre + 'lang/en.js'), re.M))
        pl = set(re.findall(r'^"((?:[^"\\]|\\.)*)"\s*:', rd(pre + 'lang/pl.js'), re.M)) if exists(pre + 'lang/pl.js') else en
        if en != pl: warn(f'{name}: lang/pl.js i lang/en.js mają różne klucze ({len(en ^ pl)} różnic)')
        used = set(re.findall(r"\btr\('((?:[^'\\]|\\.)*)'", html + (rd(pre + 'flow/flow.js') if exists(pre + 'flow/flow.js') else '')))
        used = {u.replace("\\'", "'").replace('\\\\', '\\') for u in used}
        unk = sorted(u for u in used if u.replace('"', '\\"') not in en and u not in en)
        if unk: warn(f'{name}: {len(unk)} tekstów w tr() bez tłumaczenia EN, np.: {unk[:3]}')
        else: ok('wszystkie teksty w tr() mają tłumaczenie EN')

    # 4b. blok agregacji (testowany osobno) musi mieć oba znaczniki
    if 'AGG-BEGIN' in html and 'AGG-END' not in html: err(f'{name}: blok AGG ma znacznik początku bez końca')
    if 'PAUSE-BEGIN' in html and ('PAUSE-END' not in html or 'AGG-BEGIN' not in html): err(f'{name}: blok PAUSE wymaga znacznika końca i bloku AGG')
    if 'DRAW-BEGIN' in html and ('DRAW-END' not in html or 'PAUSE-BEGIN' not in html): err(f'{name}: blok DRAW wymaga znacznika końca i bloku PAUSE')
    if 'PEN-BEGIN' in html and ('PEN-END' not in html or 'PAUSE-BEGIN' not in html): err(f'{name}: blok PEN wymaga znacznika końca i bloku PAUSE')
    if 'BALANCE-BEGIN' in html and ('BALANCE-END' not in html or 'PAUSE-BEGIN' not in html): err(f'{name}: blok BALANCE wymaga znacznika końca i bloku PAUSE')
    ms = re.search(r'SCHEMA=(\d+)', html)
    if 'AGG-BEGIN' in html and (not ms or int(ms.group(1)) < 3): err(f'{name}: agregacja wymaga SCHEMA>=3')

    # 4c. doodle: manifest wskazuje istniejące moduły, silnik i teksty
    if exists(pre + 'doodle/manifest.json'):
        try:
            man = json.loads(rd(pre + 'doodle/manifest.json'))
            fl = [man.get('engine', 'engine.js')] + [x['file'] for k in ('tla', 'postacie', 'pogoda') for x in man.get(k, [])] + ['teksty/pl.js', 'teksty/en.js']
            miss = [f for f in fl if not exists(pre + 'doodle/' + f)]
            if miss: err(f'{name}: manifest doodle wskazuje brakujące pliki: {miss}')
            else:
                good = all(node_check(pre + 'doodle/' + f, rd(pre + 'doodle/' + f)) is not False for f in fl)
                if good: ok(f'doodle: {len(fl)} plików modułów istnieje i ma poprawną składnię')
            for k in ('postacie', 'pogoda'):
                for x in man.get(k, []):
                    bad = [s for s in (x.get('seasons') or []) if s not in [t['id'] for t in man.get('tla', [])]]
                    if bad: err(f"{name}: doodle {k}/{x['id']} wymienia nieznane tła: {bad}")
            sw_t = rd(pre + 'sw.js')
            if 'doodle/manifest.json' not in sw_t: err(f'{name}: sw.js nie zapisuje w cache doodle/manifest.json')
        except Exception as e: err(f'{name}: doodle/manifest.json: {e}')

    # 4d. pomoc: struktura, teksty PL/EN, kotwice i nazwy z interfejsu
    if exists(pre + 'help/map.js'):
        try:
            hm = rd(pre + 'help/map.js')
            ids = re.findall(r"\{id:'([a-z0-9_-]+)'", hm)
            rel = [r for blk in re.findall(r"rel:\[([^\]]*)\]", hm) for r in re.findall(r"'([^']+)'", blk)]
            hf = ['help/help.js', 'help/map.js', 'help/pl.js', 'help/en.js', 'help/qr.js']
            miss = [f for f in hf if not exists(pre + f)]
            if miss: err(f'{name}: brakuje plików pomocy: {miss}')
            else:
                good = all(node_check(pre + f, rd(pre + f)) is not False for f in hf)
                swt = rd(pre + 'sw.js')
                nosw = [f for f in hf if f not in swt]
                if nosw: err(f'{name}: sw.js nie zapisuje w cache plików pomocy: {nosw}')
                if len(ids) != len(set(ids)): err(f'{name}: pomoc: powtórzone id tematów w map.js')
                langs = {}
                for l in ('pl', 'en'):
                    t = rd(pre + f'help/{l}.js')
                    langs[l] = t
                    have = set(re.findall(r"^([a-z0-9_-]+):\{q:", t, re.M))
                    if set(ids) - have: err(f'{name}: pomoc {l}.js nie ma tematów z map.js: {sorted(set(ids) - have)}')
                    if have - set(ids): warn(f'{name}: pomoc {l}.js ma tematy spoza map.js: {sorted(have - set(ids))}')
                ents = {m.group(1): m.group(2) for m in re.finditer(r"\{id:'([a-z0-9_-]+)'([^}]*)\}", hm)}
                starts = [i for i, b in ents.items() if re.search(r"\bstart:1\b", b)]
                nxt = {i: (re.search(r"next:'([a-z0-9_-]+)'", b) or [None, None])[1] for i, b in ents.items()}
                chains, used, bad = [], set(), None
                for st0 in starts:
                    seen, cur = [], st0
                    while cur and cur not in seen:
                        seen.append(cur); cur = nxt.get(cur)
                    if cur: bad = f'ścieżka (next) zapętla się na temacie {cur}'; break
                    if used & set(seen): bad = f'ścieżki się zlewają: {sorted(used & set(seen))}'; break
                    used |= set(seen); chains.append(seen)
                if not starts: err(f'{name}: pomoc: brak tematu start:1 (początku ścieżki nauki)')
                elif bad: err(f'{name}: pomoc: {bad}')
                elif any(n and n not in ents for n in nxt.values()): err(f'{name}: pomoc: next wskazuje nieistniejący temat')
                else:
                    off = [i for i, n in nxt.items() if n and i not in used]
                    if off: err(f'{name}: pomoc: tematy z next poza ścieżką od start:1: {off}')
                    else: ok(f'pomoc: {len(chains)} ścieżki nauki ({", ".join(str(len(c)) for c in chains)} tematów) bez pętli')
                if starts and not bad:
                    fwd = [(i, r) for i in used for r in re.findall(r"'([a-z0-9_-]+)'", (re.search(r"rel:\[([^\]]*)\]", ents[i]) or [0, ''])[1]) if r in used]
                    if fwd: warn(f'{name}: pomoc: „Zobacz też” w ścieżce wskazuje inny temat ścieżki (pomija kolejność): {fwd}')
                many = [i for i, b in ents.items() if len(re.findall(r"'[a-z0-9_-]+'", (re.search(r"rel:\[([^\]]*)\]", b) or [0, ''])[1])) > 3]
                if many: warn(f'{name}: pomoc: więcej niż 3 odnośniki „Zobacz też” w tematach: {many}')
                uis = {l: set(re.findall(r'(?:^|[,{])(\w+):"', re.search(r"^ui:\{(.*)\},$", langs[l], re.M).group(1))) for l in langs}
                if uis['pl'] != uis['en']: err(f'{name}: pomoc: różne klucze ui w pl.js i en.js: {sorted(uis["pl"] ^ uis["en"])}')
                bad = [r for r in rel if r not in ids]
                if bad: err(f'{name}: pomoc: powiązania (rel) wskazują nieistniejące tematy: {sorted(set(bad))}')
                # kotwice w aplikacji i w treści
                used = set(re.findall(r'data-topic="([a-z0-9_-]+)"', html)) | set(re.findall(r"data-topic=([a-z0-9_-]+)", html))
                bad = sorted(u for u in used if u not in ids)
                if bad: err(f'{name}: aplikacja wskazuje nieistniejące tematy pomocy (data-topic): {bad}')
                for l, t in langs.items():
                    lk = set(re.findall(r"\[\[([a-z0-9_-]+)", t))
                    bad = sorted(k for k in lk if k not in ids)
                    if bad: err(f'{name}: pomoc {l}.js: linki [[...]] do nieistniejących tematów: {bad}')
                # {{nazwy z interfejsu}} muszą istnieć w lang/pl.js (i mieć EN)
                if exists(pre + 'lang/pl.js'):
                    plk = set(re.findall(r'^"((?:[^"\\]|\\.)*)"\s*:', rd(pre + 'lang/pl.js'), re.M))
                    enk = set(re.findall(r'^"((?:[^"\\]|\\.)*)"\s*:', rd(pre + 'lang/en.js'), re.M)) if exists(pre + 'lang/en.js') else plk
                    for l, t in langs.items():
                        lab = set(re.findall(r"\{\{([^}]+)\}\}", t))
                        bad = sorted(k for k in lab if k not in plk or k not in enk)
                        if bad: err(f'{name}: pomoc {l}.js: {{{{nazwy}}}} bez wpisu w lang/pl.js lub en.js: {bad}')
                cfgt = re.search(r"HELPCFG=\{([^}]*)\}", hm)
                if cfgt:
                    for k in ('repo', 'mail'):
                        if not re.search(k + r":'[^']+'", cfgt.group(1)): warn(f'{name}: pomoc: HELPCFG.{k} jest puste (uzupełnij w help/map.js przed wydaniem)')
                for l, t in langs.items():
                    if ('@qr' in t) and 'qr.js' not in swt: err(f'{name}: pomoc używa @qr, a qr.js nie jest w sw.js')
                if good: ok(f'pomoc: {len(ids)} tematów, PL i EN kompletne, kotwice i nazwy z interfejsu istnieją')
        except Exception as e: err(f'{name}: kontrola pomocy: {e}')

    if pre == 'test/' or name.startswith('test'):
        if not exists('LICENSE'): err('brak pliku LICENSE w korzeniu repozytorium')
        else:
            lt = rd('LICENSE')
            if '[WPISZ' in lt: warn('LICENSE: uzupełnij imię lub nick autora w wierszu Copyright')
        if not exists('THIRD-PARTY.md'): err('brak pliku THIRD-PARTY.md (licencje składników innych autorów)')
    # 4e. kontrast kolorów skórek i palety bazowej (WCAG 1.4.3): tokeny tekstu i akcentów
    if exists(pre + 'themes.js'):
        try:
            def _rgb(h):
                h = h.strip().lstrip('#')
                if len(h) == 3: h = ''.join(c * 2 for c in h)
                return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
            def _lum(c):
                f = lambda v: v / 255 / 12.92 if v / 255 <= .03928 else ((v / 255 + .055) / 1.055) ** 2.4
                return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2])
            def _cr(a, b):
                x, y = sorted((_lum(a), _lum(b)), reverse=True)
                return (x + .05) / (y + .05)
            def _tok(block):
                return {k: _rgb(v) for k, v in re.findall(r"--([a-z]+):\s*(#[0-9a-fA-F]{3,6})\b", block)}
            # (para, minimum): akcenty mają zapas 5,0, bo na kartach i nagłówku tło jest lekko zabarwione akcentem
            PAIRS = [('fg', 'bg', 4.5), ('mu', 'bg', 4.5), ('mu', 'cd', 4.5), ('bad', 'bg', 4.5),
                     ('todo', 'bg', 5.0), ('prog', 'bg', 5.0), ('done', 'bg', 5.0), ('stat', 'bg', 5.0)]
            sets = []
            tj = rd(pre + 'themes.js')
            for sk in re.split(r"\n  \{\n    id:", tj)[1:]:
                sid = re.match(r"\s*'([a-z0-9_-]+)'", sk).group(1)
                blocks = re.findall(r":root\s*\{([^}]*)\}", sk[sk.index('css:'):])
                light = _tok(blocks[0]); sets.append((sid + ' (jasny)' if len(blocks) > 1 else sid, light))
                if len(blocks) > 1: sets.append((sid + ' (ciemny)', {**light, **_tok(blocks[1])}))
            bm = re.search(r":root\{([^}]*)\}", html); dm = re.search(r"prefers-color-scheme:dark\)\{:root\{([^}]*)\}", html)
            if bm:
                base = _tok(bm.group(1)); sets.append(('index.html (jasny)', base))
                if dm: sets.append(('index.html (ciemny)', {**base, **_tok(dm.group(1))}))
            bad = []
            for sid, T in sets:
                for a, b, mn in PAIRS:
                    if a in T and b in T:
                        r = _cr(T[a], T[b])
                        if r < mn: bad.append(f'{sid}: --{a} na --{b} = {r:.2f}:1 (min {mn})')
            if bad:
                # produkcja (korzeń) dostaje te poprawki dopiero z wydaniem, więc tam to ostrzeżenie; w test/ to błąd
                for b_ in bad: (warn if not pre else err)(f'{name}: kontrast kolorów: {b_}')
            else: ok(f'kontrast kolorów: {len(sets)} zestawów tokenów (skórki, jasny i ciemny, paleta bazowa) spełnia WCAG AA')
        except Exception as e: err(f'{name}: kontrola kontrastu kolorów: {e}')

    # 5. izolacja środowiska testowego
    if d == 'test':
        if "K=IS_TEST?'kanban-v1-test':'kanban-v1'" not in html: err('test: klucz danych K nie przełącza się na kanban-v1-test')
        if "LK=IS_TEST?'kanban-log-test':'kanban-log'" not in html: err('test: klucz dziennika LK nie przełącza się na kanban-log-test')
        if re.search(r"setItem\(\s*(?:'kanban-v1'|PK)\b", html) or re.search(r"removeItem\(\s*(?:'kanban-v1'|PK)\b", html):
            err('test: kod zapisuje lub usuwa klucz PRODUKCYJNY (kanban-v1)')
        else: ok('kod testowy nie zapisuje do klucza produkcyjnego')

# skrypty testowe: składnia (uszkodzony test nie może przejść niezauważony)
print('\n== tools/*.mjs ==')
import glob
bad = []
for f in sorted(glob.glob(os.path.join(ROOT, 'tools', '*.mjs'))):
    try:
        r = subprocess.run(['node', '--check', f], capture_output=True, text=True)
        if r.returncode: bad.append(os.path.basename(f) + ': ' + (r.stderr.strip().splitlines() or ['?'])[-1][:100])
    except FileNotFoundError:
        warn('brak node: pomijam sprawdzanie składni testów'); break
if bad: [err('składnia skryptu testowego: ' + b) for b in bad]
else: ok('składnia wszystkich skryptów w tools/*.mjs')

for d in ['', 'test']: check_dir(d)

print(f'\nWynik: {len(errors)} błędów, {len(warns)} uwag')
sys.exit(1 if errors else 0)
