/* Struktura pomocy (niezależna od języka): kolejność, grupy, ścieżka nauki i powiązania.
   start:1 = początek ścieżki nauki (może być kilka: po jednej na grupę), next = następny temat ścieżki (przycisk „Dalej”),
   rel = „Zobacz też” (opcjonalne odnośniki, najwyżej 2-3).
   Identyfikatory tematów (id) są kotwicami: nie zmieniać nazw. */
/* Adresy autora. app: adres aplikacji w kodzie QR (puste = adres, pod którym działa ta kopia);
   repo: repozytorium autora (puste = z adresu github.io); mail: adres do kontaktu (puste = bez wiersza z e-mailem). */
window.HELPCFG={app:'https://rtoip-ikswejam.github.io/tudus/',repo:'https://github.com/rtoip-ikswejam/tudus',mail:'rtoip.ikswejam@gmail.com'};
window.HELPMAP=[
 {id:'czym',g:'start',start:1,next:'instalacja',rel:['prywatnosc','motywacja']},
 {id:'instalacja',g:'start',next:'zapisz',rel:['prywatnosc']},
 {id:'zapisz',g:'start',next:'zamknij',rel:['zadanie']},
 {id:'zamknij',g:'start',next:'nieudane',rel:['dzis']},
 {id:'nieudane',g:'start',next:'pozniej',rel:['dzis']},
 {id:'pozniej',g:'start',next:'pomysly',rel:['losowanie','zadanie']},
 {id:'pomysly',g:'start',next:'listy',rel:['zadanie']},
 {id:'listy',g:'start',next:'monety',rel:['losowanie']},
 {id:'monety',g:'start',next:'kopia',rel:['motywacja']},
 {id:'kopia',g:'start',rel:['prywatnosc']},
 {id:'kroki',g:'typy',start:1,next:'powtarzanie',rel:['zadanie']},
 {id:'powtarzanie',g:'typy',next:'licznik',rel:['zobowiazanie','zadanie']},
 {id:'licznik',g:'typy',next:'data',rel:['zadanie']},
 {id:'data',g:'typy',next:'godzina',rel:['zadanie','losowanie']},
 {id:'godzina',g:'typy',next:'kolejnosc',rel:['zadanie']},
 {id:'kolejnosc',g:'typy',next:'sprint',rel:['dzis']},
 {id:'sprint',g:'typy',rel:['oznaczenia']},
 {id:'prywatnosc',g:'poznaj',rel:['kopia','pamiec']},
 {id:'pamiec',g:'poznaj',rel:['prywatnosc','kopia']},
 {id:'motywacja',g:'poznaj',rel:['monety','losowanie','kary']},
 {id:'jezyki',g:'poznaj',rel:[]},
 {id:'zadanie',g:'zadania',rel:['oznaczenia','dzis']},
 {id:'dzis',g:'zadania',rel:['nieudane','monety','oznaczenia']},
 {id:'oznaczenia',g:'zadania',rel:['zobowiazanie','losowanie','kartki']},
 {id:'losowanie',g:'zadania',rel:['pozniej','oznaczenia']},
 {id:'lawka',g:'kary',rel:['kary','kartki','zobowiazanie']},
 {id:'zobowiazanie',g:'kary',rel:['kartki','kary','lawka']},
 {id:'kartki',g:'kary',rel:['zobowiazanie','kary','lawka']},
 {id:'kary',g:'kary',rel:['lawka','zobowiazanie','kartki']},
 {id:'aktualizacje',g:'o',rel:['kontakt']},
 {id:'kontakt',g:'o',rel:['aktualizacje','oapp']},
 {id:'oapp',g:'o',rel:['kontakt']}
];
