// App-Sperre mit PIN (app-sperre.js): reine Funktionen.
// Starten:  cd tests && npm test
import { pinGueltig, sperreFaellig, pinPruefwert, SPERRE_MINUTEN } from '../app-sperre.js';

let ok = 0, schlecht = 0;
const pruefe = (text, bed) => { if (bed) { ok++; console.log('  ✓', text); } else { schlecht++; console.log('  ✗', text); } };

console.log('App-Sperre');
pruefe('PIN 4 Ziffern gültig', pinGueltig('4711'));
pruefe('PIN 6 Ziffern gültig', pinGueltig('123987'));
pruefe('PIN 3 Ziffern ungültig', !pinGueltig('123'));
pruefe('PIN 7 Ziffern ungültig', !pinGueltig('1234567'));
pruefe('PIN mit Buchstaben ungültig', !pinGueltig('12a4'));
pruefe('leere PIN ungültig', !pinGueltig(''));
pruefe('Sperre nach Ablauf fällig', sperreFaellig(Date.now() - 6 * 60000, Date.now(), 5));
pruefe('Sperre vor Ablauf nicht fällig', !sperreFaellig(Date.now() - 4 * 60000, Date.now(), 5));
pruefe('ohne letzte Aktivität sofort fällig (Neustart)', sperreFaellig(0, Date.now(), 30));
const salz = '00112233445566778899aabbccddeeff';
const a = await pinPruefwert('4711', salz);
pruefe('Prüfwert ist 64 Hex-Zeichen, nicht die PIN', /^[0-9a-f]{64}$/.test(a) && !a.includes('4711'));
pruefe('gleiche PIN + Salz -> gleicher Prüfwert', a === await pinPruefwert('4711', salz));
pruefe('andere PIN -> anderer Prüfwert', a !== await pinPruefwert('4712', salz));
pruefe('anderes Salz -> anderer Prüfwert', a !== await pinPruefwert('4711', 'ffeeddccbbaa99887766554433221100'));
pruefe('Zeiten zur Auswahl', JSON.stringify(SPERRE_MINUTEN) === '[1,5,15,30,60]');

console.log(`\n${ok} ok, ${schlecht} fehlgeschlagen`);
process.exit(schlecht ? 1 : 0);
