const assert = require('node:assert/strict');
const fs = require('node:fs');
const parsePlan = new Function(fs.readFileSync(__dirname+'/../src/plan-model.js','utf8')+';return parsePlan;')();
const tests = [
  ['',{}],
  ['Plane ein Fußballturnier für zwölf Teams auf zwei Plätzen, je 10 Minuten mit 3 Minuten Pause, ab 09:30 Uhr, in Wien. Gruppenspiele mit anschließender K.-o.-Runde.',{count:12,fields:2,pause:3,duration:10,time:'09:30',sport:'Fußball',place:'Wien',mode:'groups'}],
  ['16 Teams ab 13:15 Uhr, KO Modus',{count:16,time:'13:15',mode:'ko'}],
  ['Turnier mit 12 Teams in drei Gruppen',{count:12,groups:3,mode:'groups'}],
  ['8 Mannschaften ohne Pause, 10 min Spiele',{count:8,pause:0,duration:10}],
  ['6 Manschaften, jeder gegeb jeden, 1 Platz, 10 Min pro Spiel, Start 11 Uhr.',{count:6,fields:1,duration:10,time:'11:00',mode:'league'}],
  ['Jede Mannschaft soll mindestens drei Spiele haben, anschließend spielen die Gruppensieger.',{mode:'groups'}],
  ['Jedes Team ein Spiel gegen jedes andere',{mode:'league'}],
  ['Die Verlierer fliegen sofort raus.',{mode:'ko'}],
  ['Eine Niederlage und man ist draußen.',{mode:'ko'}],
  ['Kurzes Turnier wenig Zeit wenige Spiele',{mode:'ko'}],
  ['Jeder gegen jeden ohne Gruppen',{mode:'league'}],
  ['Fussbal Turnier mit 10 Manschaften auf 2 Felder, 12 Minuten + 2 Minuten Pause, Grupenphase',{count:10,fields:2,pause:2,duration:12,sport:'Fußball',mode:'groups'}],
  ['Futsal mit zehn Teams, jeder gegen jeden, ab 14 Uhr, 10 min pro Spiel und 5 Minuten Pause',{count:10,pause:5,duration:10,time:'14:00',sport:'Futsal',mode:'league'}],
  ['Ich möchte schnell einen Sieger finden, 16 Teams, 8 Felder, 10 Minuten',{count:16,fields:8,duration:10,mode:'ko'}],
  ['Bitte plane den Wiener Sommercup 2026 mit acht Teams, 2 Plätzen und K.o.-Runde.',{name:'Wiener Sommercup 2026', count:8,fields:2,mode:'ko'}],
  ['Teams: Rot, Blau, Grün und Gelb',{teams:['Rot','Blau','Grün','Gelb'],count:4}],
  ['Teams: FC Bayern, 1. FC Köln, SC Blau, Rapid Wien. Ab 14 Uhr, 10 Minuten, Liga',{teams:['FC Bayern','1. FC Köln','SC Blau','Rapid Wien'],count:4,duration:10,time:'14:00',mode:'league'}],
  ['Teams: FC Rot\nFC Blau\nSV Grün\nTSV Gold',{teams:['FC Rot','FC Blau','SV Grün','TSV Gold'], count:4}],
  ['Basketballturnier am 03.03.2027 in Graz um 19:00, 6 Teams, 2 Felder',{count:6,fields:2,date:'2027-03-03',time:'19:00',sport:'Basketball',place:'Graz'}],
  ['Wiener Sommercup: 12 Mannschaften, Start 09:30, 15 Minuten pro Spiel, drei Minuten Wechselpause, 2 Spielfelder.',{count:12,fields:2,pause:3,duration:15,time:'09:30',name:'Wiener Sommercup'}],
  ['K.o.-System mit 8 Teams',{count:8,mode:'ko'}],
  ['Vier Gruppen mit je vier Teams',{count:16,groups:4,mode:'groups'}],
  ['Gruppenphase + K.o. ab 10 Uhr',{mode:'groups',time:'10:00'}],
  ['Ein K.O.-Turnier mit 16 Teams, zwei Plätzen, je 15 Minuten und 3 Minuten Pause ab 9 Uhr.',{count:16,fields:2,pause:3,duration:15,time:'09:00',mode:'ko'}],
  ['Volleyball mit zwei Feldern, sieben Teams im Ligamodus. Wir wollen, dass alle gegeneinander spielen',{count:7,fields:2,sport:'Volleyball',mode:'league'}],
  ['U12 Sommercup mit 12 Teams in Graz am 23.06.2027, Beginn 9.30 Uhr, 5min Wechselzeit',{count:12,pause:5,date:'2027-06-23',time:'09:30',name:'U12 Sommercup',place:'Graz'}],
  ['Spielort: Sportpark Wien, 17. Mai 2027, Spielzeit: 15 Minuten, Pause: 3 Minuten',{pause:3,duration:15,date:'2027-05-17',place:'Sportpark Wien'}],
  ['Ich will ein Turnier mit 10 Teams spielen.',{count:10}],
  ['Turnier mit 8 Teams ab 09:30 bis 14:00 Uhr',{count:8,time:'09:30'}]
];
let failed=0;
console.time('model-check');
for (const [q,want] of tests) {
  const got=parsePlan(q);
  try {assert.deepEqual(got,want)} catch(e) {failed++; console.log('FAIL',q,got,'expected',want);}
}
console.log(tests.length-failed,'of',tests.length,'passed');
console.timeEnd('model-check');
if (failed) process.exitCode = 1;
