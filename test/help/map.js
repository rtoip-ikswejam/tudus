/* Struktura pomocy (niezależna od języka): kolejność, grupy, powiązania.
   Identyfikatory tematów (id) są kotwicami: nie zmieniać nazw. */
/* Adresy autora. app: adres aplikacji w kodzie QR (puste = adres, pod którym działa ta kopia);
   repo: repozytorium autora (puste = z adresu github.io); mail: adres do kontaktu (puste = bez wiersza z e-mailem). */
window.HELPCFG={app:'https://rtoip-ikswejam.github.io/tudus/',repo:'https://github.com/rtoip-ikswejam/tudus',mail:'rtoip.ikswejam@gmail.com'};
window.HELPMAP=[
 {id:'czym',g:'poznaj',rel:['prywatnosc','motywacja','instalacja']},
 {id:'prywatnosc',g:'poznaj',rel:['kopia','pamiec']},
 {id:'pamiec',g:'poznaj',rel:['prywatnosc','kopia']},
 {id:'motywacja',g:'poznaj',rel:['monety','losowanie','kary']},
 {id:'jezyki',g:'poznaj',rel:[]},
 {id:'instalacja',g:'instalacja',rel:['kopia','listy']},
 {id:'listy',g:'pierwsze',rel:['zadanie','dzis']},
 {id:'zadanie',g:'pierwsze',rel:['dzis','oznaczenia','listy']},
 {id:'dzis',g:'pierwsze',rel:['monety','zadanie','oznaczenia']},
 {id:'monety',g:'pierwsze',rel:['dzis','motywacja']},
 {id:'kopia',g:'pierwsze',rel:['prywatnosc','instalacja']},
 {id:'oznaczenia',g:'pierwsze',rel:['zobowiazanie','losowanie','kartki']},
 {id:'kroki',g:'wiecej',rel:['dzis']},
 {id:'losowanie',g:'wiecej',rel:['listy','oznaczenia']},
 {id:'lawka',g:'kary',rel:['kary','kartki','zobowiazanie']},
 {id:'zobowiazanie',g:'kary',rel:['kartki','kary','lawka']},
 {id:'kartki',g:'kary',rel:['zobowiazanie','kary','lawka']},
 {id:'kary',g:'kary',rel:['lawka','zobowiazanie','kartki']},
 {id:'aktualizacje',g:'o',rel:['kontakt']},
 {id:'kontakt',g:'o',rel:['aktualizacje','oapp']},
 {id:'oapp',g:'o',rel:['kontakt']}
];
