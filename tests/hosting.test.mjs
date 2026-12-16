// Firebase Hosting (firebase.json -> hosting): Was wird veroeffentlicht?
//
// Die Webseite wird aus dem Hauptordner hochgeladen. Ohne die richtige
// ignore-Liste landeten dabei auch der Code der Cloud Functions, die Tests,
// die Firestore-Regeln, der Ablauf in .github und sogar der Ordner .git mit
// der ganzen Entwicklungsgeschichte oeffentlich im Netz - genau das, was ein
// privates Repo schuetzen soll. Geprueft wird mit derselben Funktion, die
// "firebase deploy --only hosting" zum Auflisten benutzt.
//
// Starten:  cd tests && npm test

import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const wurzel = join(dirname(fileURLToPath(import.meta.url)), '..');
const { listFiles } = require('firebase-tools/lib/listFiles.js');
const konfig = JSON.parse(readFileSync(join(wurzel, 'firebase.json'), 'utf8'));

let ok = 0, schlecht = 0;
const pruefe = (text, bed) => { if (bed) { ok++; console.log('  ✓', text); } else { schlecht++; console.log('  ✗', text); } };

console.log('Hosting: veroeffentlichte Dateien');
const dateien = listFiles(join(wurzel, konfig.hosting.public), konfig.hosting.ignore);

const VERBOTEN = [/^datenschutz-doku\//, /^\./, /\/\./, /^functions\//, /^tests\//, /^werkzeug\//, /node_modules\//,
  /^firebase\.json$/, /^firestore\.rules$/, /^firestore\.indexes\.json$/, /^storage\.rules$/, /\.log$/, /\.md$/];
const leck = dateien.filter((d) => VERBOTEN.some((r) => r.test(d)));
pruefe(`nichts Internes dabei${leck.length ? ': ' + leck.slice(0, 5).join(', ') : ''}`, leck.length === 0);

for (const pflicht of ['index.html', 'start.html', 'kalender.html', 'schueler-portal.html', 'datenschutz.html',
  'impressum.html', 'agb.html', 'avv.html', 'adk-platform.html', '404.html', 'sw.js', 'manifest.json',
  'nachweis.js', 'schueler-import.js', 'diktat.js', 'kontakt-formular.js', 'anmeldung-formular.js', 'anmeldung.html', 'zaehler-besuche.js', 'icon-192.png', 'logo/fahrsync-f.png', 'schriften/schriften.css',
  'vendor/qrcodejs-1.0.0.min.js', 'robots.txt', 'sitemap.xml']) {
  pruefe(`${pflicht} wird ausgeliefert`, dateien.includes(pflicht));
}
pruefe('Verkehrszeichen-Katalog dabei', dateien.some((d) => d.startsWith('verkehrszeichen-katalog/')));
pruefe('HTML wird nicht zwischengespeichert (no-cache)', konfig.hosting.headers.some((h) => /html/.test(h.source)
  && h.headers.some((k) => k.key === 'Cache-Control' && /no-cache/.test(k.value))));
// X-Frame-Options wuerde die Anmeldung gefaehrden: Firebase Auth bettet
// eine Seite von firebaseapp.com (= dieselbe Hosting-Seite) als iframe ein.
pruefe('kein X-Frame-Options (Anmeldung nutzt ein iframe)', !JSON.stringify(konfig.hosting.headers).includes('X-Frame-Options'));

console.log(`\n${ok} ok, ${schlecht} fehlgeschlagen`);
process.exit(schlecht ? 1 : 0);
