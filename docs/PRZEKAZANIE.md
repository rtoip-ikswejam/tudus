# Tuduś: przekazanie do nowej rozmowy (stan: produkcja 1.39.0 = test 1.39.0: pomoc w aplikacji z pięcioma ścieżkami nauki (44 tematy), kod QR, licencja MIT; wcześniej losowanie zadania na dziś, powód odłożenia, system kar, wirtualne dni w teście)

## Czym jest
Prywatna aplikacja do zadań (PWA) na GitHub Pages. Jeden plik `index.html` (cała logika), dane w `localStorage`, bez serwera. Interfejs po polsku, tłumaczenia EN w `lang/*.js` (funkcja `tr('polski tekst')`, każdy nowy tekst musi mieć wpis w `lang/pl.js` i `lang/en.js`; `tools/check.py` pilnuje).

## Układ repozytorium
- Katalog główny = **produkcja**: `index.html`, `sw.js`, `manifest.json`, `themes.js`, `lang/`, `doodle/`, ikony, `README.md`.
- `test/` = **wersja testowa**: te same pliki co w głównym. `index.html` i `sw.js` rozpoznają środowisko po ścieżce (`/test/` → klucz danych `kanban-v1-test`, osobny service worker). Wejście do testu kopiuje dane z produkcji (tylko w jedną stronę).
- `doodle/`: silnik izometrycznych scen (`engine.js`), moduły `tla/ postacie/ pogoda/`, `teksty/pl.js|en.js`, `manifest.json` (lista modułów, wagi, ograniczenia sezonów).
- `tools/`: testy i kontrole (patrz niżej). `.github/workflows/check.yml` uruchamia je po każdym wgraniu.

## Dane (`S`, klucz `kanban-v1`, schemat 3)
`tasks[]` (st: prog/todo/idea/done/closed/arch; pola m.in. `at`, `exp`, `rep`, `cnt`, `n`, `sp`, `br`, `late`), `log[]` (wpisy res: done/fail, k: p=odłożone, f=porażka), `wk{}` (tygodniowe agregaty na listę: d,f,p,ce,cl,r,sm,sn,sc), `reasons[]`, `areas[]`, `coins`, `rate`, `shop[]`, `pauses[]`, `dd{}` (doodle: on, speed, shown, scene, msg, recent, seen), `spr[]` (sprinty), `sprint{}` (aktywny), `keep` (0|2|3|4 tygodnie szczegółów), `cmp`, `last`, `created`.

## Funkcje (stan na 1.23.1)
Porządkowanie danych (agregacja do tygodni, transakcyjnie z weryfikacją sum), pauza (wakacje/choroba), doodle dnia (10 postaci, komunikaty A/B/C z danych), bilans list (wskaźnik względem własnej normy), Ustawienia w 6 zwijanych grupach, formularz zadania w grupach, sprint (minutnik, przerwa informacyjnie), „Często odkładane” w Statystykach.

## Kod w blokach z markerami (czyste funkcje, testowane osobno)
`AGG-BEGIN/END`, `PAUSE-BEGIN/END`, `PEN-BEGIN/END`, `DOODLE-BEGIN/END`, `BALANCE-BEGIN/END` w `index.html`.

## Proces pracy (ważne)
1. Zmiany robimy w `test/`, wersja w `V` (index.html), `VER` (sw.js) i na splashu (`id="spv"`).
2. Paczka **„zmiany”** (`test/` + `tools/`) → użytkownik wgrywa i testuje na telefonie.
3. Po jego zgodzie paczka **„produkcja”** (pliki z `test/` bajt w bajt do katalogu głównego + `doodle/` + `README.md` + `tools/`).
4. **Zawsze najpierw testy na katalogu roboczym, dopiero potem pakowanie**, a potem weryfikacja na czystym zrzucie (oryginał + poprzednia produkcja + zmiany + produkcja).
5. Po „zrób produkcję” użytkownik oczekuje: paczka zip + krótka instrukcja wgrania + opis zmian + jak cofnąć.

## Powód odłożenia (1.26.0)
Pole `x.pw` (tekst do 200 znaków) na zadaniu jednorazowym: wpisywane w oknie „Odłożyć do kiedy?” (`postponeSheet`), pokazywane jako znaczek ↷ (`badge`) i w rozwiniętym menu (`desc`, więc w „Do zrobienia” i w „Dzisiaj”), szukane w „Do zrobienia”, edytowane w formularzu (`fpw`). Kopie zadań cyklicznych bez powodu. Odłożenie w dzienniku bez zmian (k=p).

## Losowanie zadania na dziś (1.27.0, per lista od 1.29.0)
Blok `DRAW-BEGIN/END` (czyste funkcje: `drawPick`, `drawPlan`, `drawBlocked`, `drawDays`, `drawInit`). Globalnie tylko `S.dw` (0 = wyłączone). **Każda lista (`S.areas[i]`) losuje niezależnie** i ma własne: `dn` = losowań tygodniowo (0–7, domyślnie 3; 0 = nie losuje), `dy` = dni tygodnia (domyślnie pon–pt), `dg` = bezpiecznik (domyślnie 5; 0 = bez limitu), plan tygodnia `dp={w,sig,days,done}` (dni z odstępami, stały w tygodniu, przeliczany po zmianie ustawień listy; widoczny w Ustawieniach → Listy i przyczyny), `dl` = dzień ostatniego losowania. W `roll()` przy pierwszym otwarciu dnia: znacznik wieku `x.cr`, a potem dla każdej listy: jeśli dziś jest dniem z jej planu, `sched()` nie przeniósł jednorazowego z terminu **z tej listy**, bezpiecznik listy nie blokuje i lista dziś nie losowała → losowanie z wagą wieku (1+tygodnie, max 9) i `toDay`; jeden komunikat wymienia zadania ze wszystkich list. Zaległość z wczoraj nie blokuje (tylko bezpiecznik). Wykluczenia: pomysły, cykliczne, `at`, `pw`, `nd` (znacznik „Nie losuj tego zadania” w formularzu, znaczek ⊘; od 1.30.0), odłożone ≤3 dni temu, lista w pauzie. Znacznik `x.dr` (🎲). Migracja z 1.28 (`drawInit`): zmienione globalne `dn`/`dg` kopiują się na listy bez własnych, stare `S.dn/dg/dp/draw` znikają. Testy: `draw.test.mjs`, `smoke.mjs` [L1]–[L3].

## Dane: porządkowanie i wycieki (1.31.0)
Analiza 5-letniej symulacji (intensywne użycie, keep=2): bez łatek ok. 800 KB, po łatkach ok. 390 KB (310 KB z limitem archiwum). Drugie piętro agregacji w bloku AGG: `aggCoarseTry/aggCoarsen` zlewają tytuły w `wk[lista][tydzień].r[przyczyna]` do jednego wpisu `''` w tygodniach starszych niż `AGG_TITLES`=53 tyg. (okno Statystyk sięga 52), z weryfikacją sum (`aggTotalsR`); `aggPzPrune` usuwa pauzy zakończone >730 dni temu; `aggArchPurge` usuwa zarchiwizowane >N dni (`S.ak`: 0/365/180; `ad` = dzień archiwizacji, stemplowany w `cx` i dla starych wpisów z `date`). Wszystko w `roll()` przy pierwszym otwarciu dnia, poza `keep` (działa także przy keep=0). Zostaje przyrost ok. 27 KB/rok (wpisy tydzień×przyczyna). Rozmiar bazy już był pokazywany w Ustawieniach → Dane (`storagePct`, ostrzeżenie w diagnostyce od 80%). Testy: `agg.test.mjs` (sekcja „wycieki”), `smoke.mjs` [W1].

## Kroki: „Wyczyść zakończone” (1.32.0)
Przycisk `kc` w `stepsHtml` (menu zadania w „Do zrobienia” i „Dzisiaj”): tylko dla zadań jednorazowych (`can`), gdy są i zakończone, i niezakończone kroki, poza trybem zmiany kolejności; pyta o potwierdzenie, usuwa kroki z `d`. W oknie odkładania (`postponeSheet`) opcjonalne pole „Usuń zakończone kroki (n)” (domyślnie odznaczone) → `postpone(x,date,note,clr)`. Nic automatycznego. Testy: `smoke.mjs` [K1].

## Wirtualne dni i zrzut (tylko `test/`, od 1.25.0)
Ustawienia (test) → „Wirtualne dni”: **Zamknij dobę** (przesuwa datę o 1 dzień i uruchamia poranne rozliczenie: wygasanie, kartki, strzały, nagrody), **Zapisz zrzut** / **Przywróć zrzut** (jeden zrzut całej bazy testowej + przesunięcie dat, klucz `kanban-snap-test`; przesunięcie w `kanban-vd-test`). Zegar dni to `nowD()`; w produkcji przesunięcie jest zawsze 0. **Odświeżenie danych z produkcji i pierwsze wejście w test (`seedTest`) zerują przesunięcie** (od 1.29.1); zrzut zostaje (niesie własne przesunięcie). Cofnięcie kalendarza bez odświeżenia: tylko „Przywróć zrzut” zrobiony przy przesunięciu 0. Rzeczy na czasie rzeczywistym (sprint, timery) nie przesuwają się.

## Testy (`cd tools && npm ci`)
`python3 tools/check.py` (składnia, wersje, pliki, tłumaczenia, izolacja testu), `node agg.test.mjs`, `pause.test.mjs`, `doodle.test.mjs`, `balance.test.mjs` (rdzeń bez DOM), `pen.test.mjs`, `node smoke.mjs` (uruchamia aplikację w jsdom 24.1.3, ok. 390 asercji, ~2 min). Nowe funkcje dostają testy jednostkowe i dymne; warto robić „mutacje” (psuć kod i sprawdzać, czy testy zawodzą).

## Lekcje z błędów (nie powtarzać)
- Testy w jsdom **nie wykonują animacji CSS, dźwięku, wake locka ani wibracji**: te rzeczy sprawdza tylko użytkownik na telefonie. Kolizja klasy `.spin` (istniejące kółko ładowania) wirowała cały ekran sprintu; teraz test skanuje reguły CSS pod kątem animacji.
- Średnie liczone „z 4 tygodni” dawały zera sprzed używania aplikacji (bilans, doodle). Zawsze liczyć od pierwszego śladu aktywności i testować krótką historię (dwa tygodnie).
- Dane testowe z długą historią ukrywają błędy; prawdziwe dane są krótsze i nieregularne.

## Do zrobienia (lista zaległości)
Liczby osobiste w „Zrobione” (rekord tygodnia, seria, kamienie milowe), warianty kolorystyczne postaci, jednorożec, galeria odkrytych postaci, alarm w tle przez ntfy (opcjonalnie), eksport podsumowania do wklejenia asystentowi, układ repozytorium `main`/`dev`, ~~system kar~~ (wdrożony w `test/` 1.24.1, czeka na test na telefonie i zgodę na produkcję; patrz `SYSTEM-KAR.md`).

## Pomoc (1.39.0, test i produkcja)
Przycisk `?` (`#hq`, `data-a="hlp"`) w pasku z listami (`.abw`), po otwarciu zmienia się w `←`; zamknięcie też przy zmianie karty lub listy. W `index.html` tylko wyzwalacz (`helpGo`, akcja `hlp`, ok. 0,9 KB); reszta w `test/help/`: `help.js` (ładowany przy pierwszym dotknięciu: warstwa zamiast `main` i `#bar`, gruba ramka 5 px, wyszukiwarka bez polskich znaków, kotwice, historia przycisku Wstecz), `map.js`, `pl.js`/`en.js`, `qr.js` (qrcode-generator 2.0.4, MIT).
**Mechanika nauki (1.35.0):** `map.js` ma ścieżki nauki: `start:1` na pierwszym temacie ścieżki i `next:'id'` na kolejnych (ścieżek może być kilka, po jednej na grupę: „Zacznij tutaj” 10 tematów, „Inne typy zadań” 7, „Przegląd i motywacja” 6, „Losowanie i kary” 5 i „Dla ciekawych” 4; „Kontynuuj” prowadzi po kolei przez wszystkie) (przycisk „Dalej: …” na końcu tematu, numer „Krok n z N” liczony w obrębie swojej ścieżki). `rel` to „Zobacz też”: małe chipy z przerywaną ramką i znakiem ↪ (najwyżej 3; tematy ścieżki linkują tylko do tematów spoza ścieżki). Skok z chipa lub linku w tekście pokazuje w temacie docelowym pasek „← Wróć do: …”; „Dalej” go nie pokazuje. Przeczytane tematy: ✓ przy tytule (plus ukryty tekst „przeczytane” dla czytników ekranu), licznik przy grupie i na górze, przycisk „Kontynuuj” (pierwszy nieprzeczytany temat ścieżki), „Wyczyść zaznaczenia” z potwierdzeniem w stronie. Temat liczy się jako przeczytany po „Dalej”, po ręcznym „Oznacz jako przeczytane” albo gdy był otwarty co najmniej `HELP.readDelay` (4 s); rozwinięcie przez wyszukiwarkę się nie liczy. Zapis: osobny klucz `kanban-help` (test: `kanban-help-test`), poza kopią zapasową i poza danymi aplikacji.
**Układ treści:** grupy: Zacznij tutaj (ścieżka: czym, instalacja, zapisz, zamknij, nieudane, pozniej, pomysly, listy, monety, kopia), Inne typy zadań (ścieżka: kroki, powtarzanie, licznik, data, godzina, kolejnosc, sprint), Przegląd i motywacja (ścieżka: przyczyny, zrobione, statystyki, bilans, doodle, pauza), Losowanie i kary (ścieżka: losuj, karyintro, zobowiazanie, kartki, kary = krótkie lekcje; poza ścieżką `karyzasady` = pełne zasady zobowiązań, kartek i kar oraz `lawka` = „Jestem na karnej ławce”), Dla ciekawych (ścieżka: aktualizacje, piaskownica = tryb testowy, wirtualne = wirtualne dni, komputer = podgląd telefonu na komputerze, tylko wzmianka), Założenia aplikacji, Wszystko o zadaniach (zadanie, dzis, oznaczenia, losowanie = pełne zasady), O aplikacji (kontakt, oapp). **Osobnego „trybu szkoleniowego” w aplikacji nie ma**: rolę ćwiczeń pełni tryb testowy z wirtualnymi dniami (temat `piaskownica` mówi to wprost). Lekcje ścieżki opisują tylko najprostszą drogę; pełne opcje są w tematach „wszystkie opcje” (id: `zadanie`, `dzis`).
Znaczniki w tekstach: `{{Nazwa z interfejsu}}`, `[[id]]` / `[[id|etykieta]]`, `@qr`, `@repo`, `@issues`, `@mail` (adresy z `HELPCFG` w `map.js`). Kotwica z aplikacji: `data-a="hlp" data-topic="id"`.
Pomoc ma już komplet grup; kolejne tematy dopisujemy przy nowych funkcjach (każda nowa funkcja = lekcja w odpowiedniej ścieżce + wpis w `map.js`).
Licencja: MIT (`LICENSE`, autor Piotr Majewski; składniki cudze w `THIRD-PARTY.md`). `tools/check.py` pilnuje: tematów w map/pl/en, powiązań, `[[ ]]`, `{{ }}`, `data-topic`, ścieżek (każda od `start:1`, brak pętli i zlewania się ścieżek, brak osieroconych `next`), kluczy `ui` w obu językach, plików pomocy w `sw.js`, LICENSE i THIRD-PARTY. Testy: `node tools/help.test.mjs` (133 asercje; `TUDUS_DIR=.` testuje produkcję). Do sprawdzenia na telefonie: pasek przy wielu listach, przewijanie, przycisk Wstecz w Androidzie, skanowanie QR drugim telefonem, czytelność przy największej czcionce.
