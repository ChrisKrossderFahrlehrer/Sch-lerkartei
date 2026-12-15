// Schuelerliste importieren (schueler-import.js): CSV/Excel einlesen,
// Doppelte erkennen, nichts Falsches anlegen.
//
// Starten:  cd tests && npm test

import { listeLesen, datumLesen, klasseLesen, nameTeilen, zeileZerlegen, IMPORT_MAX, VORLAGE_CSV } from '../schueler-import.js';

let ok = 0, schlecht = 0;
const pruefe = (text, bed) => { if (bed) { ok++; console.log('  ✓', text); } else { schlecht++; console.log('  ✗', text); } };
const neu = (r) => r.zeilen.filter((z) => z.status === 'neu');

console.log('Schuelerliste importieren');

// Datum
pruefe('Datum 03.04.2007', datumLesen('03.04.2007') === '2007-04-03');
pruefe('Datum 3.4.07', datumLesen('3.4.07') === '2007-04-03');
pruefe('Datum 2007-04-03', datumLesen('2007-04-03') === '2007-04-03');
pruefe('Datum 31.02.2007 ungueltig', datumLesen('31.02.2007') === '');
pruefe('Datum Text ungueltig', datumLesen('irgendwann') === '');
pruefe('Datum leer', datumLesen('') === '');

// Klasse
pruefe('Klasse b -> B', klasseLesen('b').klasse === 'B');
pruefe('Klasse B Automatik -> B-Auto', klasseLesen('B Automatik').klasse === 'B-Auto');
pruefe('Klasse B78 -> B-Auto', klasseLesen('B78').klasse === 'B-Auto');
pruefe('Klasse B 197 -> B197', klasseLesen('B 197').klasse === 'B197');
pruefe('Klasse BE', klasseLesen('BE').klasse === 'BE');
pruefe('Klasse A2 -> A', klasseLesen('A2').klasse === 'A');
pruefe('Klasse leer -> B, ohne Hinweis', klasseLesen('').klasse === 'B' && klasseLesen('').erkannt);
pruefe('Klasse CE -> B mit Hinweis', klasseLesen('CE').klasse === 'B' && !klasseLesen('CE').erkannt);

// Name
pruefe('Name "Mueller, Hans"', nameTeilen('Müller, Hans').vorname === 'Hans' && nameTeilen('Müller, Hans').nachname === 'Müller');
pruefe('Name "Anna Lena Schmidt"', nameTeilen('Anna Lena Schmidt').vorname === 'Anna Lena' && nameTeilen('Anna Lena Schmidt').nachname === 'Schmidt');

// CSV
pruefe('Anfuehrungszeichen mit Trenner', JSON.stringify(zeileZerlegen('"Weg 1; Hinterhaus";12345', ';')) === '["Weg 1; Hinterhaus","12345"]');

// Vorlage (Excel-CSV mit BOM und Semikolon)
const v = listeLesen(VORLAGE_CSV);
pruefe('Vorlage: 2 neue Schueler mit Kopfzeile', v.kopf && neu(v).length === 2);
pruefe('Vorlage: Felder richtig', neu(v)[1].vorname === 'Tom' && neu(v)[1].klasse === 'B197' && neu(v)[0].geburt === '2008-04-03' && neu(v)[0].ort === 'Musterstadt');

// Aus Excel kopiert (Tabulator), andere Spaltenreihenfolge
const tab = listeLesen('Nachname\tVorname\tKlasse\nSchulz\tMia\tB\nKlein\tJonas\tA');
pruefe('Excel-Zellen (Tabulator), Spalten vertauscht', neu(tab).length === 2 && neu(tab)[0].vorname === 'Mia' && neu(tab)[1].klasse === 'A');

// Nur eine Spalte "Name"
const nur = listeLesen('Name,Geburtsdatum\n"Bauer, Lena",01.02.2006\nPeter Pan,');
pruefe('Spalte "Name" wird geteilt', neu(nur).length === 2 && neu(nur)[0].vorname === 'Lena' && neu(nur)[1].nachname === 'Pan');

// Ohne Kopfzeile: Standard-Reihenfolge
const ohne = listeLesen('Max;Muster;01.01.2007;Weg 2;12345;Ort;BE');
pruefe('ohne Kopfzeile: Standard-Reihenfolge', !ohne.kopf && neu(ohne)[0].nachname === 'Muster' && neu(ohne)[0].klasse === 'BE');

// Doppelte und Fehler
const vorhanden = [{ vorname: 'Lena', nachname: 'Muster', geburt: '2008-04-03' }, { vorname: 'Ali', nachname: 'Ohne', geburt: '' }];
const d = listeLesen('Vorname;Nachname;Geburtsdatum\nLena;Muster;03.04.2008\nlena;muster;03.04.2008\nAli;Ohne;\n;Nurnach;\nNeu;Person;\nNeu;Person;', vorhanden);
pruefe('schon in der Kartei -> doppelt (auch klein geschrieben)', d.zeilen[0].status === 'doppelt' && d.zeilen[1].status === 'doppelt');
pruefe('gleicher Name ohne Geburtsdatum -> doppelt', d.zeilen[2].status === 'doppelt');
pruefe('Vorname fehlt -> Fehler', d.zeilen[3].status === 'fehler');
pruefe('in der Liste doppelt -> nur einmal', d.zeilen[4].status === 'neu' && d.zeilen[5].status === 'doppelt');
pruefe('Namensvetter mit ANDEREM Geburtsdatum ist neu', listeLesen('Lena;Muster;01.01.2009', vorhanden).zeilen[0].status === 'neu');

// Hinweise
const h = listeLesen('Vorname;Nachname;Geburtsdatum;Klasse\nA;B;gestern;C1E');
pruefe('unklares Datum/Klasse: trotzdem neu, mit Hinweisen', h.zeilen[0].status === 'neu' && h.zeilen[0].hinweise.length === 2 && h.zeilen[0].geburt === '');

// Grenzen
const viele = listeLesen('Vorname;Nachname\n' + Array.from({ length: IMPORT_MAX + 20 }, (_, i) => `V${i};N${i}`).join('\n'));
pruefe(`hoechstens ${IMPORT_MAX} Zeilen, Hinweis "zu viele"`, viele.zeilen.length === IMPORT_MAX && viele.zuViele);
pruefe('leere Eingabe', listeLesen('').zeilen.length === 0 && listeLesen('\n\n').zeilen.length === 0);
pruefe('Windows-Zeilenenden', neu(listeLesen('Vorname;Nachname\r\nA;B\r\nC;D\r\n')).length === 2);
pruefe('lange Namen werden gekuerzt', listeLesen('Vorname;Nachname\n' + 'x'.repeat(200) + ';y').zeilen[0].vorname.length === 60);

console.log(`\n${ok} ok, ${schlecht} fehlgeschlagen`);
process.exit(schlecht ? 1 : 0);
