// Datensicherung (werkzeug/sicherung-einrichten.mjs): legt nur an, was
// fehlt - nie doppelt, nie etwas ueberschreiben.
//
// Starten:  cd tests && npm test

import { fehlendePlaene, PLAENE } from '../werkzeug/sicherung-einrichten.mjs';

let ok = 0, schlecht = 0;
const pruefe = (text, bed) => { if (bed) { ok++; console.log('  ✓', text); } else { schlecht++; console.log('  ✗', text); } };
const arten = (l) => l.map((p) => p.art).join(',');

console.log('Datensicherung');
pruefe('ohne Plaene: taeglich und woechentlich anlegen', arten(fehlendePlaene([])) === 'taeglich,woechentlich');
pruefe('ohne Antwort (undefined): beide anlegen', arten(fehlendePlaene(undefined)) === 'taeglich,woechentlich');
pruefe('taeglich vorhanden: nur woechentlich', arten(fehlendePlaene([{ dailyRecurrence: {}, retention: '86400s' }])) === 'woechentlich');
pruefe('woechentlich vorhanden: nur taeglich', arten(fehlendePlaene([{ weeklyRecurrence: { day: 'MONDAY' } }])) === 'taeglich');
pruefe('beide vorhanden (andere Aufbewahrung): nichts tun', fehlendePlaene([{ dailyRecurrence: {} }, { weeklyRecurrence: {} }]).length === 0);
const tage = (p) => parseInt(p.body.retention, 10) / 86400;
pruefe('taeglich: 7 Tage aufbewahrt', tage(PLAENE[0]) === 7);
pruefe('woechentlich: 12 Wochen aufbewahrt (Grenze 14 Wochen)', tage(PLAENE[1]) === 84 && tage(PLAENE[1]) <= 98);
pruefe('woechentlich am Sonntag', PLAENE[1].body.weeklyRecurrence.day === 'SUNDAY');

console.log(`\n${ok} ok, ${schlecht} fehlgeschlagen`);
process.exit(schlecht ? 1 : 0);
