# Narzędzia kontrolne

Dwie kontrole, które powinny przejść **przed** każdym wydaniem (na GitHubie robi to automatycznie `.github/workflows/check.yml`: czerwony krzyżyk przy commicie = nie wydawać).

| Co | Polecenie | Sprawdza |
|---|---|---|
| Kontrola statyczna | `python3 tools/check.py` | składnię JS, zgodność wersji (`V` w index.html = sw.js = splash), czy pliki z listy service workera istnieją, tłumaczenia EN, izolację środowiska testowego (kod `/test/` nie może pisać do klucza produkcyjnego) |
| Testy agregacji | `node tools/agg.test.mjs` | rdzeń porządkowania danych bez interfejsu: sumy przed = po (także niezależnym liczeniem tygodni), idempotencja, porażki bez przyczyny, czyszczenie zadań, granice tygodni (DST, przełom roku), pomiar rozmiaru |
| Testy pauzy | `node tools/pause.test.mjs` | rdzeń pauzy bez interfejsu: granice dat (DST, przełom roku), listy objęte pauzą, nakładanie się pauz, walidacja, wybór zadań z datą do przeglądu |
| Testy doodle | `node tools/doodle.test.mjs` | logika komunikatów A/B/C (warunki, liczby, wagi, pauza, nowy użytkownik), wybór sceny (ograniczenia, brak powtórek, bonus „nowość”), odmiana PL/EN, kompletność tekstów, poprawność każdej kombinacji sceny (SVG, id, rozmiar), brak plików spoza manifestu |
| Testy losowania | `node tools/draw.test.mjs` | rdzeń codziennego losowania zadania z „Do zrobienia”: wykluczenia (pomysły, cykliczne, przyszła data, powód odłożenia, pauza, odłożone w ostatnich 3 dniach), rozkład, przełom roku |
| Testy systemu kar | `node tools/pen.test.mjs` | rdzeń zobowiązań i karnej ławki bez interfejsu: próg 3 porażek, strzał rano po 3. porażce, nadrabianie dni bez otwarcia aplikacji, odłożenie neutralne, dni tygodnia i zadania tygodniowe, kolejka i oddech 2 dni, pauza, losowanie bez zwracania, blokady włączania/wyłączania/edycji, cofanie, przełom roku i zmiana czasu, 400 symulacji losowych z niezmiennikami |
| Wirtualne dni | w `smoke.mjs` ([V1], [V2]) | zamykanie doby, kartki osobno dla każdego zadania, zrzut i przywracanie, plakietka, produkcja ignoruje przesunięcie |
| Testy bilansu | `node tools/balance.test.mjs` | wskaźnik względem własnej normy, granice okna 7 dni, pauza, mała próbka, próg „równo”, niezależność od dnia tygodnia, zgodność po porządkowaniu danych |
| Test dymny | `cd tools && npm install && node smoke.mjs` | uruchamia aplikację (produkcję i `/test/`) w jsdom: start bez błędów, kopię danych prod → test, brak miejsca przy kopiowaniu, odświeżenie kopii, liczniki, kolejność zadań, interfejs EN |

Ograniczenia: jsdom nie ma service workera ani prawdziwego localStorage z limitem 5 MB, więc aktualizacje offline i przepełnienie trzeba nadal sprawdzić ręcznie na telefonie (Ustawienia → Diagnostyka).

## Przebieg wydania

1. Zmiany idą do `test/` (nowa wersja w `V`, `VER` w `test/sw.js` i na splashu).
2. Wejście na `/test/` kopiuje dane produkcyjne do osobnej bazy (`kanban-v1-test`). Kopia jest jednokierunkowa: prod → test.
3. Ręczny przegląd na telefonie, potem `tools/check.py` i `smoke.mjs` na zielono.
4. Promocja: zawartość `test/` (index.html, sw.js, lang/, themes.js) trafia do katalogu głównego. Pierwsza promocja koniecznie z nowym `sw.js` (stary kasuje cache testu).
5. Przed pierwszym uruchomieniem nowego schematu danych: kopia zapasowa (Ustawienia → Zapisz kopię).

- `node help.test.mjs`: pomoc (przełącznik ?/←, kotwice, wyszukiwarka, zamykanie przy zmianie karty, EN i fallback).
- `node a11y.test.mjs`: dostępność w jsdom (aria-current na kartach, aria-pressed na listach, obszar komunikatów #live, rozmiar pól wyboru).
- `node a11y.mjs [test|.]`: opcjonalny przegląd kontrastu i nazw kontrolek w prawdziwej przeglądarce (wymaga `npm i --no-save playwright` i Chromium; bez nich się pomija).
- `node flow.test.mjs`: Strefa Flow (✦, zapisywanie, edycja, usuwanie, szukanie, kopia zapasowa, spójność, współpraca z Pomocą i przyciskiem Wstecz).
- `node sprint.test.mjs`: pauza w sprincie (Pauza/Wznów, Ukryj ze znaczkiem ⏸, restart aplikacji, minuty bez pauzy, blokada ekranu).
