# System kar: zasady ustalone z użytkownikiem (1.24.0, zmiana modelu w 1.25.1, tylko w `test/`)

Terminologia z futbolu: **żółta kartka**, **druga żółta (ostatnie ostrzeżenie)**, **czerwona kartka**, **karna ławka**. Zero wyjątków kalendarzowych poza **Pauzą**. Opt-in, bez autoironii. Kary pisze użytkownik; w kodzie nie ma żadnej stałej kary.

## Zasady (stan: 1.25.1)
1. **Zakres:** tylko szablony zadań cyklicznych (codziennie, wybrane dni tygodnia, raz w tygodniu) z włączonym polem „Zobowiązanie” (formularz zadania, czerwony wykrzyknik **!** przy zadaniu). Licznik jest przypięty do szablonu (`S.cm[idSzablonu]`), nie do dziennej kopii.
2. **Początek liczenia:** **od dnia zaznaczenia zobowiązania.** Niezrobienie zadania tego dnia to porażka rozliczana następnego ranka.
3. **Porażka:** wystąpienie zadania bez wykonania do końca dnia (sprawdzane następnego dnia, także dni bez otwarcia aplikacji) albo świadomie zapisana porażka (k=f). **Odłożenie (k=p) nie jest porażką** (także na inną datę) i nie zeruje licznika. Wykonane > porażka > samo odłożenie. Dzień bez śladu = porażka.
4. **Próg:** 3 porażki z rzędu dla danego zadania, niezależnie od częstotliwości (pn/śr/pt: po trzecim niewykonanym wystąpieniu; raz w tygodniu: po 3 tygodniach). 1. = żółta, 2. = druga żółta (ostatnie ostrzeżenie), 3. = czerwona. Każde wykonanie zeruje licznik.
5. **Czerwona kartka** pada rano dnia po 3. porażce: losuje się karę z listy użytkownika i zaczyna się **karna ławka** zadania.
6. **Ławka trwa, dopóki zadanie nie zostanie wykonane** (licznik stoi na 3). **Każdy kolejny dzień, w którym zadanie znowu nie zostało wykonane, daje rano nową karę** (losowanie bez zwracania; po wyczerpaniu puli odblokowują się wszystkie). Dzień z samym odłożeniem kary nie daje. **Kara jest jedna dziennie, niezależnie od liczby zadań na ławce** (liczniki rosną osobno); każdego dnia inna, aż pula się wyczerpie. Zadania, które ją wywołały, są wymienione w historii.
7. **Wykonanie zadania zdejmuje jego ławkę i zeruje licznik; od razu wraca normalny tryb.** **Nie ma oddechu** (od 1.25.1): niewykonane zadania mają zbierać porażki, dopóki użytkownik się nie zmusi do działania. Inne zadania mają własne liczniki i własne ławki; szarość trwa, dopóki jakiekolwiek zadanie jest na ławce.
8. **Kara** to dodatek: wykonuje się ją tego samego dnia, **bez odhaczania**; liczy się wykonanie zadania. Brak kary za karę.
9. **Nieotwarte dni:** liczą się do kartek i do początku ławki, ale **kar za dni minione nie losuje się** (tylko za dzisiejszy poranek, jeśli wczoraj zadanie było niewykonane).
10. **Pauza:** zamraża liczniki (dni pauzy nie są porażkami) i kary (w pauzie listy nie ma ani czerwonej kartki, ani nowych kar); w pauzie listy zadania szarość jest zdjęta, ławka czeka.
11. **Lista kar:** własna, 0–6 pozycji, **domyślnie pusta**; zobowiązanie wymaga co najmniej 1 kary. Tylko tekst (np. „50 pompek”). Kary nie blokujesz sam. Kary obowiązującej dziś nie edytujesz i nie usuwasz (jutro tak); ostatniej kary nie usuniesz, dopóki są zobowiązania. Ostrzeżenie o bolesnych/szkodliwych karach i odpowiedzialności w ustawieniach.
12. **Wyłączanie:** zobowiązanie wyłączysz tylko przy liczniku 0 i bez ławki (czyli po wykonaniu zadania). Osobnego przycisku „wyłącz system kar” nie ma. Zadania ze zobowiązaniem nie da się zarchiwizować, zmienić na niepowtarzalne ani usunąć razem z listą.
13. **Furtka odkładania** (odłóż wciąż na kolejny dzień) zostaje na uczciwości.
14. **Wygląd:** na ławce szarość całej aplikacji (`html.bench`), stała karta „Kartki i kara dnia” tylko w „Zrobione”, nad saldem monet (w „Dzisiaj” jej nie ma: zawalone zadania widać po znaczkach 🟨/🟥 i wykrzykniku) (kara na dziś, zadania na ławce, żółte kartki z licznikami; ukryta, gdy nie ma czego pokazać), szczegóły w arkuszu, doodle wyłączony. Znaczki 🟨/🟨🟨/🟥 obok wykrzyknika.

## Dane
`S.cm={idSzablonu:{from,n,rc,bs,pd,pid}}` (od kiedy, porażki z rzędu, dzień 3. porażki, początek ławki, dzień i id ostatniej kary), `S.pn=[{id,t,u}]`, `S.pen={h,ev,chk}` (historia wylosowanych kar ≤100, komunikaty, ostatni rozliczony dzień). Dane z 1.24/1.25 (`pen.b`, oddech) migrują się przy starcie. Migawka cofania w wpisie dziennika (`cs`), ważna tylko tego samego dnia. Schemat bez zmian (3), pola opcjonalne.

## Kod
Blok `PEN-BEGIN/END` w `index.html` (czyste funkcje), testy `tools/pen.test.mjs` i sekcje `[P1]–[P6]` w `smoke.mjs`. Rozliczenie: `penRun` w `roll()` po wygasaniu zadań, przed generowaniem cyklicznych. Wygasanie kopii zadań ze zobowiązaniem działa jak „wygasające” (porażka k=f, monety jak przy wygasaniu).

## Do sprawdzenia na telefonie (jsdom tego nie widzi)
Szarość całej aplikacji razem z oknami dialogowymi i paskiem u dołu, wyłączenie doodla, czytelność banera, działanie po północy przy otwartej aplikacji.
