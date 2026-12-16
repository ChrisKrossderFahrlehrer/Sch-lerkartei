// Reine Funktionen der Neuerungen 12/2026 (ohne Emulator):
//   - diktat.js: Maengel aus gesprochenem Text (vorsichtig!)
//   - kontakt-formular.js / anmeldung-formular.js: Eingaben pruefen
//   - functions/kontakt.js: Mail an den Betreiber (Empfaenger fest)
//
// Starten:  cd tests && npm test

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';
import { erkenneMaengel, notizAnhaengen } from '../diktat.js';

const hier = dirname(fileURLToPath(import.meta.url));
const ausFunctions = createRequire(join(hier, '..', 'functions', 'package.json'));
const { kontaktMail, KONTAKT_AN } = ausFunctions('./kontakt.js');
const { registrierungsMail, passwortMail } = ausFunctions('./betreiber.js');

let ok = 0, schlecht = 0;
const pruefe = (text, bed) => { if (bed) { ok++; console.log('  ✓', text); } else { schlecht++; console.log('  ✗', text); } };
const gleichListe = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

// Browser-Skripte in einer Sandbox laden (ohne document)
function laden(datei) {
  const sandbox = { window: {}, crypto: globalThis.crypto };
  vm.runInNewContext(readFileSync(join(hier, '..', datei), 'utf8'), sandbox);
  return sandbox.window;
}

console.log('Protokoll per Sprache');
const CHIPS = ['🅿️ Einparken', '↩️ Umkehren', '🔀 Spurwechsel', '↗️ Abbiegen', '🛑 Vorfahrt', '👁️ Schulterblick',
  '🌙 Nachtfahrt', '⚙️ Schalten', '🎯 Lenken &amp; Spurhalten', '🚶 Fußgänger beachten', '🏎️ Geschwindigkeit'];
pruefe('"Schulterblick vergessen" -> Schulterblick', gleichListe(erkenneMaengel('Schulterblick vergessen', CHIPS), ['👁️ Schulterblick']));
pruefe('"Spurwechsel war gut" -> nichts', erkenneMaengel('Spurwechsel war gut', CHIPS).length === 0);
pruefe('mehrere Satzteile', gleichListe(erkenneMaengel('Abbiegen gut, Einparken nochmal üben und beim Spurwechsel unsicher', CHIPS), ['🅿️ Einparken', '🔀 Spurwechsel']));
pruefe('Lob und Kritik im selben Satz getrennt ("aber")', gleichListe(erkenneMaengel('Kreuzungen gut aber Vorfahrt missachtet', CHIPS), ['🛑 Vorfahrt']));
pruefe('"Pflichtfahrt" ist keine Nachtfahrt (Wortanfang)', erkenneMaengel('Pflichtfahrt noch offen, nicht vergessen', CHIPS).length === 0);
pruefe('"Übergang" ist kein Gang/Schalten', erkenneMaengel('Bahnübergang nicht sauber', CHIPS).every(c => c !== '⚙️ Schalten'));
pruefe('Stichwort "Kupplung" -> Schalten', erkenneMaengel('Kupplung zu schnell kommen lassen', CHIPS).includes('⚙️ Schalten'));
pruefe('"zu schnell" -> Geschwindigkeit', erkenneMaengel('In der 30-Zone zu schnell', CHIPS).includes('🏎️ Geschwindigkeit'));
pruefe('Chip mit &amp; wird erkannt', erkenneMaengel('Spur halten klappt noch nicht', CHIPS).includes('🎯 Lenken &amp; Spurhalten'));
pruefe('Zebrastreifen -> Fußgänger', erkenneMaengel('Am Zebrastreifen nicht angehalten', CHIPS).includes('🚶 Fußgänger beachten'));
pruefe('leerer Text -> nichts', erkenneMaengel('', CHIPS).length === 0);
pruefe('Notiz anhängen: Satzzeichen und Großschreibung', notizAnhaengen('Gute Stunde', 'einparken üben') === 'Gute Stunde. Einparken üben.');
pruefe('Notiz anhängen: leere Notiz', notizAnhaengen('', 'alles gut') === 'Alles gut.');
pruefe('Notiz anhängen: leerer neuer Text ändert nichts', notizAnhaengen('Alt.', '  ') === 'Alt.');

console.log('Kontaktformular');
const { kontaktPruefen } = laden('kontakt-formular.js');
const K = { name: 'Max Muster', email: 'Max@Example.de', telefon: '0221 123456', fahrschule: '', art: 'demo', nachricht: 'Bitte um Rückruf wegen Demo.', einwilligung: true };
const k1 = kontaktPruefen(K);
pruefe('gültige Anfrage', k1.ok && k1.daten.email === 'max@example.de' && k1.daten.art === 'demo');
pruefe('ohne Einwilligung abgelehnt', !kontaktPruefen({ ...K, einwilligung: false }).ok);
pruefe('Nachricht zu kurz abgelehnt', !kontaktPruefen({ ...K, nachricht: 'kurz' }).ok);
pruefe('falsche E-Mail abgelehnt', !kontaktPruefen({ ...K, email: 'max@' }).ok);
pruefe('Telefon mit Buchstaben abgelehnt', !kontaktPruefen({ ...K, telefon: 'ruf an' }).ok);
pruefe('Spam-Falle erkannt', kontaktPruefen({ ...K, webseite: 'http://spam' }).fehler === 'falle');
pruefe('unbekannte Art -> frage', kontaktPruefen({ ...K, art: 'werbung' }).daten.art === 'frage');
pruefe('Längen werden begrenzt', kontaktPruefen({ ...K, nachricht: 'x'.repeat(5000) }).daten.nachricht.length === 2000);

console.log('Online-Anmeldung');
const A = laden('anmeldung-formular.js');
const AN = { vorname: 'Lena', nachname: 'Neu', geburt: '2008-04-03', email: '', telefon: '0171 1234567', strasse: '', plz: '50667', ort: 'Köln', klasse: 'B', nachricht: '', einwilligung: true };
pruefe('gültige Anmeldung (nur Telefon)', A.anmeldungPruefen(AN, ['B', 'BE']).ok);
pruefe('weder E-Mail noch Telefon abgelehnt', !A.anmeldungPruefen({ ...AN, telefon: '' }, ['B']).ok);
pruefe('nicht angebotene Klasse abgelehnt', !A.anmeldungPruefen({ ...AN, klasse: 'A' }, ['B', 'BE']).ok);
pruefe('PLZ mit Buchstaben abgelehnt', !A.anmeldungPruefen({ ...AN, plz: '5066A' }, ['B']).ok);
pruefe('unplausibles Geburtsjahr abgelehnt', !A.anmeldungPruefen({ ...AN, geburt: '1900-01-01' }, ['B']).ok);
pruefe('ohne Einwilligung abgelehnt', !A.anmeldungPruefen({ ...AN, einwilligung: false }, ['B']).ok);
pruefe('Fahrschul-ID aus dem Link', A.fsIdAusUrl('?fs=AbC123def456GHI789jkl012MNo3') === 'AbC123def456GHI789jkl012MNo3');
pruefe('kaputter Link -> keine ID', A.fsIdAusUrl('?fs=../../etwas') === '' && A.fsIdAusUrl('') === '');
const p = A.profilLesen({ fields: { name: { stringValue: 'FS Test' }, anmeldungAktiv: { booleanValue: true }, klassen: { arrayValue: { values: [{ stringValue: 'B' }, { stringValue: 'X' }] } } } });
pruefe('Profil lesen: unbekannte Klassen fallen weg', p.name === 'FS Test' && p.aktiv === true && JSON.stringify(p.klassen) === '["B"]');
pruefe('Profil lesen: ohne Felder geschlossen', A.profilLesen({}).aktiv === false);

console.log('Mail an den Betreiber');
const m = kontaktMail({ name: 'Max\nBcc: boese@example.de', email: 'max@example.de', telefon: '', fahrschule: 'FS Max', art: 'hilfe', nachricht: 'Hallo,\nich brauche Hilfe.' });
pruefe('Empfänger ist IMMER der Betreiber', m.an === KONTAKT_AN && KONTAKT_AN === 'kontakt@fahrsync.de');
pruefe('Antworten geht an den Absender', m.antwortAn === 'max@example.de');
pruefe('kein Zeilenumbruch im Betreff (keine Kopfzeilen-Einschleusung)', !/[\r\n]/.test(m.betreff));
pruefe('Nachricht bleibt mehrzeilig lesbar', m.text.includes('Hallo,\nich brauche Hilfe.'));
pruefe('ungültige Absender-Adresse -> kein Reply-To', kontaktMail({ name: 'X', email: 'kaputt', art: 'frage', nachricht: '1234567890' }).antwortAn === '');

console.log('Betreiber-Mails (statt EmailJS)');
const r1 = registrierungsMail({ name: 'Fahrschule\nBcc: x@y.de', email: 'fs@example.de', username: 'fs1', typ: 'fahrschule' });
pruefe('Registrierung: Empfänger ist der Betreiber', r1.an === 'kontakt@fahrsync.de');
pruefe('Registrierung: Betreff einzeilig', !/[\r\n]/.test(r1.betreff) && r1.betreff.includes('Fahrschule'));
pruefe('Registrierung: eigener Tageszähler', r1.lehrerUid === 'betreiber');
const r2 = registrierungsMail({ name: 'Max', email: 'm@example.de', typ: 'fahrlehrer', fahrschuleName: 'FS Nord' });
pruefe('Registrierung: Fahrlehrer mit Fahrschule', r2.text.includes('Fahrlehrer (→ FS Nord)'));
const p1 = passwortMail({ username: 'max', kontakt: '0171 123' });
pruefe('Passwort-Anfrage: Empfänger ist der Betreiber, Kontakt im Text', p1.an === 'kontakt@fahrsync.de' && p1.text.includes('0171 123'));
pruefe('kein Reply-To an fremde Adressen', !r1.antwortAn && !p1.antwortAn);
const ohneEmailjs = ['index.html', 'adk-platform.html'].every(f => !/emailjs\.(send|init)|vendor\/emailjs/.test(readFileSync(join(hier, '..', f), 'utf8')));
pruefe('EmailJS ist aus App und Admin-Bereich entfernt', ohneEmailjs);

console.log(`\n${ok} ok, ${schlecht} fehlgeschlagen`);
process.exit(schlecht ? 1 : 0);
