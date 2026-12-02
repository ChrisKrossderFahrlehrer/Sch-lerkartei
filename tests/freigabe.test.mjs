// Automatische Freischaltung (functions/freigabe.js) - gegen den Emulator.
// Geprueft: nur mit bestaetigter E-Mail, nur das eigene Konto, nur
// 'ausstehend' -> 'aktiv'; gesperrte Konten und Beitritte zu fremden
// Fahrschulen bleiben unberuehrt.

import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const hier = dirname(fileURLToPath(import.meta.url));
process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8089';
process.env.GCLOUD_PROJECT = 'fahrsync-freigabe';
const ausFunctions = createRequire(join(hier, '..', 'functions', 'package.json'));
const { initializeApp } = ausFunctions('firebase-admin/app');
const { getFirestore } = ausFunctions('firebase-admin/firestore');
initializeApp({ projectId: 'fahrsync-freigabe' });
const db = getFirestore();
const { kontoSelbstFreischalten } = require(join(hier, '..', 'functions', 'freigabe.js'));

let ok = 0, schlecht = 0;
async function pruefe(text, fn) {
  try { await fn(); ok++; console.log('  ✓', text); }
  catch (e) { schlecht++; console.log('  ✗', text, '\n      ->', String(e.message).split('\n')[0]); }
}
const gleich = (a, b, was) => { if (a !== b) throw new Error(`${was}: ${JSON.stringify(a)} statt ${JSON.stringify(b)}`); };
const status = async (p) => ((await db.doc(p).get()).data() || {}).status;
const T = (bestaetigt) => ({ email_verified: bestaetigt, firebase: { sign_in_provider: 'password' } });

await db.doc('users/schule').set({ typ: 'fahrschule', fahrschuleId: 'schule', status: 'ausstehend' });
await db.doc('fahrschulen/schule').set({ adminUid: 'schule', status: 'ausstehend' });
await db.doc('users/solo').set({ typ: 'fahrlehrer', fahrschuleId: 'solo', status: 'ausstehend' });
await db.doc('users/beitritt').set({ typ: 'fahrlehrer', fahrschuleId: 'schule', status: 'ausstehend' });
await db.doc('users/gesperrt').set({ typ: 'fahrschule', fahrschuleId: 'gesperrt', status: 'ausstehend' });
await db.doc('fahrschulen/gesperrt').set({ adminUid: 'gesperrt', status: 'gesperrt' });
await db.doc('users/zahlung').set({ typ: 'fahrlehrer', fahrschuleId: 'zahlung', status: 'zahlung_offen' });

console.log('\nFREIGABE');
await pruefe('Ohne bestaetigte E-Mail passiert nichts', async () => {
  gleich((await kontoSelbstFreischalten(db, 'schule', T(false))).grund, 'email-unbestaetigt', 'Grund');
  gleich(await status('fahrschulen/schule'), 'ausstehend', 'Schule');
});
await pruefe('Anonyme Sitzung (Schueler) wird abgewiesen', async () => {
  gleich((await kontoSelbstFreischalten(db, 'schule', { email_verified: true, firebase: { sign_in_provider: 'anonymous' } })).ok, false, 'ok');
});
await pruefe('Fahrschul-Inhaber: Profil und Fahrschule werden aktiv', async () => {
  const r = await kontoSelbstFreischalten(db, 'schule', T(true));
  gleich(r.geaendert, true, 'geaendert');
  gleich(await status('users/schule'), 'aktiv', 'Profil');
  gleich(await status('fahrschulen/schule'), 'aktiv', 'Schule');
});
await pruefe('Zweiter Aufruf aendert nichts mehr', async () => {
  gleich((await kontoSelbstFreischalten(db, 'schule', T(true))).geaendert, false, 'geaendert');
});
await pruefe('Eigenstaendiger Fahrlehrer wird aktiv', async () => {
  await kontoSelbstFreischalten(db, 'solo', T(true));
  gleich(await status('users/solo'), 'aktiv', 'Profil');
});
await pruefe('Beitritt zu fremder Fahrschule bleibt ausstehend', async () => {
  gleich((await kontoSelbstFreischalten(db, 'beitritt', T(true))).grund, 'fremde-fahrschule', 'Grund');
  gleich(await status('users/beitritt'), 'ausstehend', 'Profil');
});
await pruefe('Gesperrte Fahrschule bleibt gesperrt', async () => {
  await kontoSelbstFreischalten(db, 'gesperrt', T(true));
  gleich(await status('fahrschulen/gesperrt'), 'gesperrt', 'Schule');
});
await pruefe('Offene Zahlung bleibt offen', async () => {
  await kontoSelbstFreischalten(db, 'zahlung', T(true));
  gleich(await status('users/zahlung'), 'zahlung_offen', 'Profil');
});
await pruefe('Ohne Profil: nichts', async () => {
  gleich((await kontoSelbstFreischalten(db, 'gibtsnicht', T(true))).grund, 'kein-profil', 'Grund');
});

await pruefe('Gesperrtes Profil: Fahrschule wird nicht freigeschaltet', async () => {
  await db.doc('users/sperrprofil').set({ typ: 'fahrschule', fahrschuleId: 'sperrprofil', status: 'gesperrt' });
  await db.doc('fahrschulen/sperrprofil').set({ adminUid: 'sperrprofil', status: 'ausstehend' });
  gleich((await kontoSelbstFreischalten(db, 'sperrprofil', T(true))).ok, false, 'ok');
  gleich(await status('fahrschulen/sperrprofil'), 'ausstehend', 'Schule');
});

console.log(`\n${ok} bestanden, ${schlecht} fehlgeschlagen`);
process.exit(schlecht ? 1 : 0);
