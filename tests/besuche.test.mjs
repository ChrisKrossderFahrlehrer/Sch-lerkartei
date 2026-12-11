// Besucherzaehler (zaehler-besuche.js + Regeln match /besuche/{tag}) - gegen
// den Firestore-Emulator.
//
// Jeder Browser darf ohne Anmeldung pro Aufruf genau drei Zahlen um 1
// erhoehen (gesamt, eine Seite, eine Quelle) - sonst nichts: nicht lesen,
// nicht loeschen, nicht verfaelschen, keine fremden Felder, kein Tag in
// ferner Zukunft. Lesen darf nur der Betreiber. Geprueft wird auch genau
// die REST-Anfrage, die zaehler-besuche.js im Browser schickt.
//
// Starten:  cd tests && npm test

import {
  initializeTestEnvironment, assertSucceeds, assertFails,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, increment } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const hier = dirname(fileURLToPath(import.meta.url));
const REGELN = process.env.REGELN || join(hier, '..', 'firestore.rules');
const PROJEKT = 'fahrsync-besuche';
const ADMIN = 'betreiber-uid';

const testEnv = await initializeTestEnvironment({
  projectId: PROJEKT,
  firestore: { rules: readFileSync(REGELN, 'utf8'), host: '127.0.0.1', port: 8089 },
});
await testEnv.clearFirestore();
await testEnv.withSecurityRulesDisabled(async (ctx) => {
  await setDoc(doc(ctx.firestore(), `users/${ADMIN}`), { rolle: 'superadmin', status: 'aktiv' });
});

let ok = 0, schlecht = 0;
async function pruefe(text, fn) {
  try { await fn(); ok++; console.log('  ✓', text); }
  catch (e) { schlecht++; console.log('  ✗', text, '\n      ->', String(e.message).split('\n')[0]); }
}
const gleich = (a, b, was) => { if (a !== b) throw new Error(`${was}: ${a} statt ${b}`); };

const berlin = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const HEUTE = berlin(new Date());
const MORGEN = berlin(new Date(Date.now() + 86400000));
const ZUKUNFT = berlin(new Date(Date.now() + 10 * 86400000));
const ALT = berlin(new Date(Date.now() - 10 * 86400000));

const gast = testEnv.unauthenticatedContext().firestore();
const admin = testEnv.authenticatedContext(ADMIN).firestore();
const stand = async (tag) => {
  let d;
  await testEnv.withSecurityRulesDisabled(async (ctx) => { d = (await getDoc(doc(ctx.firestore(), `besuche/${tag}`))).data(); });
  return d || {};
};

// Genau die Anfrage aus zaehler-besuche.js (ohne Anmeldung, an den Emulator)
async function rest(tag, felder) {
  const r = await fetch(`http://127.0.0.1:8089/v1/projects/${PROJEKT}/databases/(default)/documents:commit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ writes: [{ transform: {
      document: `projects/${PROJEKT}/databases/(default)/documents/besuche/${tag}`,
      fieldTransforms: felder.map((f) => ({ fieldPath: f, increment: { integerValue: '1' } })),
    } }] }),
  });
  return r.status;
}

console.log('Besucherzaehler');

await pruefe('erster Aufruf des Tages legt das Dokument an (REST wie im Browser)', async () => {
  gleich(await rest(HEUTE, ['gesamt', 's_start', 'q_direkt']), 200, 'HTTP');
  const d = await stand(HEUTE);
  gleich(d.gesamt, 1, 'gesamt'); gleich(d.s_start, 1, 's_start'); gleich(d.q_direkt, 1, 'q_direkt');
});
await pruefe('weitere Aufrufe zaehlen weiter hoch', async () => {
  gleich(await rest(HEUTE, ['gesamt', 's_app', 'q_intern']), 200, 'HTTP');
  gleich(await rest(HEUTE, ['gesamt', 's_start', 'q_instagram']), 200, 'HTTP');
  const d = await stand(HEUTE);
  gleich(d.gesamt, 3, 'gesamt'); gleich(d.s_start, 2, 's_start'); gleich(d.s_app, 1, 's_app'); gleich(d.q_instagram, 1, 'q_instagram');
});
await pruefe('Morgen (Zeitzone) ist erlaubt', async () => {
  gleich(await rest(MORGEN, ['gesamt', 's_portal', 'q_suche']), 200, 'HTTP');
});
await pruefe('Client-SDK mit increment(1) geht ebenfalls', async () => {
  await assertSucceeds(setDoc(doc(gast, `besuche/${HEUTE}`), { gesamt: increment(1), s_buchung: increment(1), q_flyer: increment(1) }, { merge: true }));
});

await pruefe('verboten: um mehr als 1 erhoehen', async () => {
  await assertFails(setDoc(doc(gast, `besuche/${HEUTE}`), { gesamt: increment(5), s_start: increment(1), q_direkt: increment(1) }, { merge: true }));
});
await pruefe('verboten: Zahl zuruecksetzen', async () => {
  await assertFails(updateDoc(doc(gast, `besuche/${HEUTE}`), { gesamt: 0, s_start: 0, q_direkt: 0 }));
});
await pruefe('verboten: ohne gesamt', async () => {
  gleich(await rest(HEUTE, ['s_start', 'q_direkt', 'q_suche']), 403, 'HTTP');
});
await pruefe('verboten: zwei Seiten auf einmal', async () => {
  gleich(await rest(HEUTE, ['gesamt', 's_start', 's_app']), 403, 'HTTP');
});
await pruefe('verboten: mehr als drei Felder', async () => {
  gleich(await rest(HEUTE, ['gesamt', 's_start', 'q_direkt', 'q_suche']), 403, 'HTTP');
});
await pruefe('verboten: fremdes Feld', async () => {
  gleich(await rest(HEUTE, ['gesamt', 's_start', 'boese']), 403, 'HTTP');
});
await pruefe('verboten: Text statt Zahl', async () => {
  await assertFails(setDoc(doc(gast, `besuche/${ZUKUNFT}`), { gesamt: 1, s_start: 1, q_direkt: 'x' }));
});
await pruefe('verboten: Tag in der Zukunft', async () => {
  gleich(await rest(ZUKUNFT, ['gesamt', 's_start', 'q_direkt']), 403, 'HTTP');
});
await pruefe('verboten: Tag in der Vergangenheit', async () => {
  gleich(await rest(ALT, ['gesamt', 's_start', 'q_direkt']), 403, 'HTTP');
});
await pruefe('verboten: falscher Dokumentname', async () => {
  gleich(await rest('hallo', ['gesamt', 's_start', 'q_direkt']), 403, 'HTTP');
});
await pruefe('verboten: Gast liest Zahlen', async () => {
  await assertFails(getDoc(doc(gast, `besuche/${HEUTE}`)));
});
await pruefe('verboten: Gast loescht', async () => {
  await assertFails(deleteDoc(doc(gast, `besuche/${HEUTE}`)));
});
await pruefe('verboten: angemeldeter Fahrlehrer liest Zahlen', async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'users/lehrer'), { rolle: 'fahrlehrer', status: 'aktiv' });
  });
  await assertFails(getDoc(doc(testEnv.authenticatedContext('lehrer').firestore(), `besuche/${HEUTE}`)));
});
await pruefe('erlaubt: Betreiber liest Zahlen', async () => {
  await assertSucceeds(getDoc(doc(admin, `besuche/${HEUTE}`)));
});
await pruefe('nach den verbotenen Versuchen stimmen die Zahlen noch', async () => {
  const d = await stand(HEUTE);
  gleich(d.gesamt, 4, 'gesamt'); gleich(d.s_start, 2, 's_start'); gleich(d.q_direkt, 1, 'q_direkt');
});

await testEnv.cleanup();
console.log(`\n${ok} ok, ${schlecht} fehlgeschlagen`);
process.exit(schlecht ? 1 : 0);
