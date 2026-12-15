// Kontaktformular, oeffentliches Fahrschul-Profil und Online-Anmeldung -
// Firestore-Regeln gegen den Emulator. Geschickt wird teils genau die
// REST-Anfrage, die kontakt-formular.js / anmeldung-formular.js im Browser
// abschicken (ohne Anmeldung).
//
// Grundsatz: Fremde duerfen nur ANLEGEN - nie lesen, aendern oder loeschen.
// Anmeldungen sieht nur die Fahrschule, an die sie gerichtet sind.
//
// Starten:  cd tests && npm test

import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, collection, query, where, serverTimestamp } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const hier = dirname(fileURLToPath(import.meta.url));
const PROJEKT = 'fahrsync-formulare';
const ADMIN = 'betreiberUid0000000001';
const SCHULE = 'inhaberUid00000000000001';   // Fahrschul-ID = UID des Inhabers
const ZU = 'inhaberUid00000000000002';       // Fahrschule mit geschlossener Anmeldung
const FREMD = 'fremderUid0000000000001';

const testEnv = await initializeTestEnvironment({
  projectId: PROJEKT,
  firestore: { rules: readFileSync(process.env.REGELN || join(hier, '..', 'firestore.rules'), 'utf8'), host: '127.0.0.1', port: 8089 },
});
await testEnv.clearFirestore();
await testEnv.withSecurityRulesDisabled(async (ctx) => {
  const db = ctx.firestore();
  await setDoc(doc(db, `users/${ADMIN}`), { rolle: 'superadmin', status: 'aktiv' });
  for (const u of [SCHULE, ZU, FREMD]) await setDoc(doc(db, `users/${u}`), { rolle: 'fahrlehrer', status: 'aktiv', fahrschuleId: u });
  await setDoc(doc(db, `fahrschulProfil/${ZU}`), { name: 'Zu', ort: '', anmeldungAktiv: false, klassen: ['B'], bewertungLink: '', hinweis: '', geaendertAm: 1 });
});

let ok = 0, schlecht = 0;
async function pruefe(text, fn) {
  try { await fn(); ok++; console.log('  ✓', text); }
  catch (e) { schlecht++; console.log('  ✗', text, '\n      ->', String(e.message).split('\n')[0]); }
}
const gleich = (a, b, was) => { if (a !== b) throw new Error(`${was}: ${a} statt ${b}`); };

const gast = testEnv.unauthenticatedContext().firestore();
const als = (uid) => testEnv.authenticatedContext(uid, { firebase: { sign_in_provider: 'password' } }).firestore();
const zid = () => Array.from({ length: 20 }, () => 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJ0123456789'[Math.floor(Math.random() * 46)]).join('');

// Genau die Anfrage aus den Browser-Skripten
async function rest(sammlung, id, felder) {
  const str = (v) => ({ stringValue: v });
  const f = {}; for (const [k, v] of Object.entries(felder)) f[k] = str(v);
  const r = await fetch(`http://127.0.0.1:8089/v1/projects/${PROJEKT}/databases/(default)/documents:commit`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ writes: [{
      update: { name: `projects/${PROJEKT}/databases/(default)/documents/${sammlung}/${id}`, fields: f },
      currentDocument: { exists: false },
      updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
    }] }),
  });
  return r.status;
}

const KONTAKT = { name: 'Max Muster', email: 'max@example.de', telefon: '', fahrschule: '', art: 'demo', nachricht: 'Ich hätte gern eine Vorführung.', status: 'neu' };

console.log('Kontaktformular');
const kid = zid();
await pruefe('Gast legt Anfrage an (REST wie im Browser)', async () => gleich(await rest('kontaktanfragen', kid, KONTAKT), 200, 'HTTP'));
await pruefe('verboten: fremdes Feld', async () => gleich(await rest('kontaktanfragen', zid(), { ...KONTAKT, boese: 'x' }), 403, 'HTTP'));
await pruefe('verboten: Nachricht zu kurz', async () => gleich(await rest('kontaktanfragen', zid(), { ...KONTAKT, nachricht: 'hi' }), 403, 'HTTP'));
await pruefe('verboten: Nachricht zu lang', async () => gleich(await rest('kontaktanfragen', zid(), { ...KONTAKT, nachricht: 'x'.repeat(2001) }), 403, 'HTTP'));
await pruefe('verboten: keine E-Mail-Adresse', async () => gleich(await rest('kontaktanfragen', zid(), { ...KONTAKT, email: 'keine-adresse' }), 403, 'HTTP'));
await pruefe('verboten: Status schon "erledigt"', async () => gleich(await rest('kontaktanfragen', zid(), { ...KONTAKT, status: 'erledigt' }), 403, 'HTTP'));
await pruefe('verboten: unbekannte Art', async () => gleich(await rest('kontaktanfragen', zid(), { ...KONTAKT, art: 'werbung' }), 403, 'HTTP'));
await pruefe('verboten: falsche Dokument-ID', async () => gleich(await rest('kontaktanfragen', 'kurz', KONTAKT), 403, 'HTTP'));
await pruefe('verboten: vorhandene Anfrage ueberschreiben', async () => gleich(await rest('kontaktanfragen', kid, KONTAKT), 409, 'HTTP'));
await pruefe('verboten: selbst gesetztes Datum', async () => {
  await assertFails(setDoc(doc(gast, `kontaktanfragen/${zid()}`), { ...KONTAKT, createdAt: new Date(2020, 0, 1) }));
});
await pruefe('erlaubt: Client-SDK mit serverTimestamp', async () => {
  await assertSucceeds(setDoc(doc(gast, `kontaktanfragen/${zid()}`), { ...KONTAKT, createdAt: serverTimestamp() }));
});
await pruefe('verboten: Gast liest Anfrage', async () => assertFails(getDoc(doc(gast, `kontaktanfragen/${kid}`))));
await pruefe('verboten: Fahrlehrer liest Anfrage', async () => assertFails(getDoc(doc(als(SCHULE), `kontaktanfragen/${kid}`))));
await pruefe('verboten: Gast loescht Anfrage', async () => assertFails(deleteDoc(doc(gast, `kontaktanfragen/${kid}`))));
await pruefe('erlaubt: Betreiber liest alle Anfragen', async () => assertSucceeds(getDocs(collection(als(ADMIN), 'kontaktanfragen'))));
await pruefe('erlaubt: Betreiber setzt "erledigt"', async () => assertSucceeds(updateDoc(doc(als(ADMIN), `kontaktanfragen/${kid}`), { status: 'erledigt' })));
await pruefe('verboten: Betreiber aendert die Nachricht', async () => assertFails(updateDoc(doc(als(ADMIN), `kontaktanfragen/${kid}`), { nachricht: 'anders als geschrieben' })));

console.log('Fahrschul-Profil');
const PROFIL = { name: 'Fahrschule Test', ort: 'Köln', anmeldungAktiv: true, klassen: ['B', 'B-Auto'], bewertungLink: 'https://g.page/r/abc/review', hinweis: '', geaendertAm: Date.now() };
await pruefe('Inhaber legt sein Profil an', async () => assertSucceeds(setDoc(doc(als(SCHULE), `fahrschulProfil/${SCHULE}`), PROFIL)));
await pruefe('jeder darf das Profil lesen (auch ohne Anmeldung)', async () => assertSucceeds(getDoc(doc(gast, `fahrschulProfil/${SCHULE}`))));
await pruefe('verboten: fremdes Profil schreiben', async () => assertFails(setDoc(doc(als(FREMD), `fahrschulProfil/${SCHULE}`), { ...PROFIL, name: 'Gekapert' })));
await pruefe('verboten: Gast schreibt Profil', async () => assertFails(setDoc(doc(gast, `fahrschulProfil/${FREMD}`), PROFIL)));
await pruefe('verboten: anonyme Anmeldung schreibt Profil', async () => {
  const anon = testEnv.authenticatedContext(FREMD, { firebase: { sign_in_provider: 'anonymous' } }).firestore();
  await assertFails(setDoc(doc(anon, `fahrschulProfil/${FREMD}`), PROFIL));
});
await pruefe('verboten: Bewertungslink ohne https', async () => assertFails(setDoc(doc(als(SCHULE), `fahrschulProfil/${SCHULE}`), { ...PROFIL, bewertungLink: 'javascript:alert(1)' })));
await pruefe('verboten: unbekannte Klasse', async () => assertFails(setDoc(doc(als(SCHULE), `fahrschulProfil/${SCHULE}`), { ...PROFIL, klassen: ['C'] })));
await pruefe('verboten: Zusatzfeld', async () => assertFails(setDoc(doc(als(SCHULE), `fahrschulProfil/${SCHULE}`), { ...PROFIL, abo: 'pro' })));
await pruefe('verboten: fremdes Profil loeschen', async () => assertFails(deleteDoc(doc(als(FREMD), `fahrschulProfil/${SCHULE}`))));

console.log('Online-Anmeldung');
const ANM = { fahrschuleId: SCHULE, vorname: 'Lena', nachname: 'Neu', geburt: '2008-04-03', email: 'lena@example.de', telefon: '', strasse: '', plz: '', ort: '', klasse: 'B', nachricht: '', status: 'neu' };
const aid = zid();
await pruefe('Gast meldet sich an (REST wie im Browser)', async () => gleich(await rest('anmeldungen', aid, ANM), 200, 'HTTP'));
await pruefe('verboten: Anmeldung bei geschlossener Fahrschule', async () => gleich(await rest('anmeldungen', zid(), { ...ANM, fahrschuleId: ZU }), 403, 'HTTP'));
await pruefe('verboten: Fahrschule ohne Profil', async () => gleich(await rest('anmeldungen', zid(), { ...ANM, fahrschuleId: FREMD }), 403, 'HTTP'));
await pruefe('verboten: weder E-Mail noch Telefon', async () => gleich(await rest('anmeldungen', zid(), { ...ANM, email: '', telefon: '' }), 403, 'HTTP'));
await pruefe('erlaubt: nur Telefon', async () => gleich(await rest('anmeldungen', zid(), { ...ANM, email: '', telefon: '0171 1234567' }), 200, 'HTTP'));
await pruefe('verboten: Geburtsdatum falsch geschrieben', async () => gleich(await rest('anmeldungen', zid(), { ...ANM, geburt: '03.04.2008' }), 403, 'HTTP'));
await pruefe('verboten: unbekannte Klasse', async () => gleich(await rest('anmeldungen', zid(), { ...ANM, klasse: 'C' }), 403, 'HTTP'));
await pruefe('verboten: Status schon "uebernommen"', async () => gleich(await rest('anmeldungen', zid(), { ...ANM, status: 'uebernommen' }), 403, 'HTTP'));
await pruefe('verboten: Zusatzfeld', async () => gleich(await rest('anmeldungen', zid(), { ...ANM, studentId: 'x' }), 403, 'HTTP'));
await pruefe('verboten: Gast liest Anmeldung', async () => assertFails(getDoc(doc(gast, `anmeldungen/${aid}`))));
await pruefe('verboten: andere Fahrschule liest Anmeldung', async () => assertFails(getDoc(doc(als(FREMD), `anmeldungen/${aid}`))));
await pruefe('verboten: andere Fahrschule listet fremde Anmeldungen', async () =>
  assertFails(getDocs(query(collection(als(FREMD), 'anmeldungen'), where('fahrschuleId', '==', SCHULE)))));
await pruefe('erlaubt: Fahrschule listet ihre Anmeldungen', async () => {
  const snap = await assertSucceeds(getDocs(query(collection(als(SCHULE), 'anmeldungen'), where('fahrschuleId', '==', SCHULE))));
  gleich(snap.size, 2, 'Anzahl');
});
await pruefe('erlaubt: Fahrschule setzt "uebernommen" + studentId', async () =>
  assertSucceeds(updateDoc(doc(als(SCHULE), `anmeldungen/${aid}`), { status: 'uebernommen', studentId: 'abc' })));
await pruefe('verboten: Fahrschule aendert die Angaben', async () =>
  assertFails(updateDoc(doc(als(SCHULE), `anmeldungen/${aid}`), { vorname: 'Anders' })));
await pruefe('verboten: andere Fahrschule aendert Status', async () =>
  assertFails(updateDoc(doc(als(FREMD), `anmeldungen/${aid}`), { status: 'abgelehnt' })));
await pruefe('erlaubt: Fahrschule loescht eine Anmeldung', async () => assertSucceeds(deleteDoc(doc(als(SCHULE), `anmeldungen/${aid}`))));

await testEnv.cleanup();
console.log(`\n${ok} ok, ${schlecht} fehlgeschlagen`);
process.exit(schlecht ? 1 : 0);
