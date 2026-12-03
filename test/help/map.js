/* Struktura pomocy (niezależna od języka): kolejność, grupy, powiązania.
   Identyfikatory tematów (id) są kotwicami: nie zmieniać nazw. */
window.HELPMAP=[
 {id:'start',g:'start',rel:['listy','dzis']},
 {id:'listy',g:'start',rel:['start','losowanie']},
 {id:'dzis',g:'start',rel:['losowanie','kroki']},
 {id:'kroki',g:'zadania',rel:['dzis']},
 {id:'losowanie',g:'zadania',rel:['listy','dzis']},
 {id:'zobowiazanie',g:'kary',rel:['kary','kartki']},
 {id:'kartki',g:'kary',rel:['zobowiazanie','kary']},
 {id:'kary',g:'kary',rel:['zobowiazanie','kartki']},
 {id:'kopia',g:'dane',rel:[]}
];
