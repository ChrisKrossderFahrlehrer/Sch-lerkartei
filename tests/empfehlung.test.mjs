// Empfehlungsprogramm (functions/empfehlung.js) - gegen den Emulator.
// Stripe und PayPal sind Attrappen: es wird nie echtes Geld bewegt.
//
// Geprueft wird vor allem:
//   - jeder hat genau EINEN Code, der sich nicht aendert
//   - eigener / unbekannter Code und Nachtragen nach der ersten Zahlung
//     werden abgewiesen
//   - die Belohnung gibt es erst bei echter Zahlung und genau einmal
//   - Stripe: Guthaben in Hoehe des Monatspreises, scheitert Stripe, bleibt
//     der Gratismonat offen
//   - PayPal: genau eine Zahlung wird erstattet, eine erneut zugestellte
//     Meldung erstattet nicht doppelt, Zahlungen mit Einrichtungsgebuehr
//     bleiben unangetastet
//
// Starten:  cd tests && npm test   (laeuft in der Emulator-Kette mit)

import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const hier = dirname(fileURLToPath(import.meta.url));

process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8089';
process.env.GCLOUD_PROJECT = 'fahrsync-empfehlung';

const ausFunctions = createRequire(join(hier, '..', 'functions', 'package.json'));
const { initializeApp } = ausFunctions('firebase-admin/app');
const { getFirestore } = ausFunctions('firebase-admin/firestore');
initializeApp({ projectId: 'fahrsync-empfehlung' });
const db = getFirestore();

const E = require(join(hier, '..', 'functions', 'empfehlung.js'));
const { RECHNUNG_PLANS } = require(join(hier, '..', 'functions', 'rechnung.js'));

let ok = 0, schlecht = 0;
async function pruefe(text, fn) {
  try { await fn(); ok++; console.log('  ✓', text); }
  catch (e) { schlecht++; console.log('  ✗', text, '\n      ->', String(e.message).split('\n')[0]); }
}
const gleich = (a, b, was) => { if (a !== b) throw new Error(`${was}: ${JSON.stringify(a)} statt ${JSON.stringify(b)}`); };
const lies = async (p) => (await db.doc(p).get()).data() || {};

let aufrufe = [];
let stripeKaputt = false, paypalKaputt = false;
const anbieter = {
  async stripeGuthaben(sub, cent, schluessel) {
    if (stripeKaputt) throw new Error('Stripe nicht erreichbar');
    aufrufe.push(`stripe:${sub}:${cent}:${schluessel}`);
  },
  async paypalErstatten(sale) {
    if (paypalKaputt) throw new Error('PayPal nicht erreichbar');
    aufrufe.push(`paypal:${sale}`);
  },
};

// Werber: Fahrschule mit Stripe-Abo (bis5 = 12,99 €)
await db.doc('fahrschulen/werber').set({ name: 'Werber', abo: 'bis5', aboStatus: 'aktiv', aboZahlungsart: 'stripe', aboSubscriptionId: 'sub_werber' });
// Neukunde 1: eigenstaendiger Fahrlehrer, spaeter PayPal (solo = 9,99 €)
await db.doc('users/neu1').set({ name: 'Neu 1', abo: 'free' });
// Neukunde 2: hat schon bezahlt
await db.doc('users/altkunde').set({ name: 'Alt', abo: 'solo', aboStatus: 'aktiv' });
await db.doc('rechnungen/r_alt').set({ empfaengerId: 'altkunde', betrag: 9.99 });

const W = { billingColl: 'fahrschulen', billingId: 'werber' };
const N1 = { billingColl: 'users', billingId: 'neu1' };
let code;

console.log('\nCODE');
await pruefe('Code wird angelegt, hat das richtige Format', async () => {
  code = await E.eigenerCode(db, W);
  if (!E.codeGueltigesFormat(code)) throw new Error('Format: ' + code);
  gleich((await lies('empfehlungsCodes/' + code)).billingId, 'werber', 'Zuordnung');
});
await pruefe('Zweiter Aufruf liefert denselben Code', async () => {
  gleich(await E.eigenerCode(db, W), code, 'Code');
});
await pruefe('Zufallstreffer auf belegten Code -> neuer Code', async () => {
  const folge = [Buffer.from(code.split('').map(z => E.CODE_ZEICHEN.indexOf(z))), Buffer.from([0, 1, 2, 3, 4, 5])];
  const c2 = await E.eigenerCode(db, { billingColl: 'users', billingId: 'kollision' }, Date.now(), () => folge.shift());
  gleich(c2, 'ABCDEF', 'Ausweichcode');
});
await pruefe('Stand zeigt Code und Link', async () => {
  const s = await E.stand(db, W);
  gleich(s.code, code, 'Code'); gleich(s.link, E.LINK_BASIS + code, 'Link');
});

console.log('\nEINLOESEN');
await pruefe('Eigener Code wird abgewiesen', async () => {
  gleich((await E.einloesen(db, W, code)).ergebnis, 'eigener', 'Ergebnis');
});
await pruefe('Unbekannter Code / falsches Format', async () => {
  gleich((await E.einloesen(db, N1, 'ZZZZZZ')).ergebnis, 'unbekannt', 'unbekannt');
  gleich((await E.einloesen(db, N1, 'AB')).ergebnis, 'format', 'format');
});
await pruefe('Nach der ersten Zahlung nicht mehr nachtragbar', async () => {
  gleich((await E.einloesen(db, { billingColl: 'users', billingId: 'altkunde' }, code)).ergebnis, 'schon-kunde', 'Ergebnis');
});
await pruefe('Neukunde loest ein (Kleinbuchstaben und Leerzeichen egal)', async () => {
  gleich((await E.einloesen(db, N1, ' ' + code.toLowerCase().slice(0, 3) + '-' + code.toLowerCase().slice(3))).ergebnis, 'eingeloest', 'Ergebnis');
  gleich((await lies('empfehlungen/werber')).geworben, 1, 'geworben');
});
await pruefe('Zweites Einloesen zaehlt nicht doppelt', async () => {
  gleich((await E.einloesen(db, N1, code)).ergebnis, 'schon-eingeloest', 'Ergebnis');
  gleich((await lies('empfehlungen/werber')).geworben, 1, 'geworben');
});

console.log('\nBELOHNUNG');
await pruefe('Rechnung ueber 0 EUR loest nichts aus', async () => {
  gleich((await E.zahlungEingegangen(db, 'neu1', 'r0', 0)).length, 0, 'Ziele');
  gleich((await lies('empfehlungen/werber')).gutschriftenOffen || 0, 0, 'offen');
});
await pruefe('Erste echte Zahlung: Werber und Neukunde je 1 Gratismonat', async () => {
  const ziele = await E.zahlungEingegangen(db, 'neu1', 'r1', 9.99);
  gleich(ziele.length, 2, 'Ziele');
  const w = await lies('empfehlungen/werber'), n = await lies('empfehlungen/neu1');
  gleich(w.gutschriftenOffen, 1, 'Werber offen'); gleich(w.belohnt, 1, 'belohnt');
  gleich(n.gutschriftenOffen, 1, 'Neukunde offen'); gleich(n.bonusErteilt, true, 'Merker');
});
await pruefe('Zweite Zahlung: keine weitere Belohnung', async () => {
  gleich((await E.zahlungEingegangen(db, 'neu1', 'r2', 9.99)).length, 0, 'Ziele');
  gleich((await lies('empfehlungen/werber')).gutschriftenOffen, 1, 'Werber offen');
});
await pruefe('Zahlung ohne Empfehlung: nichts passiert', async () => {
  gleich((await E.zahlungEingegangen(db, 'altkunde', 'r3', 9.99)).length, 0, 'Ziele');
});

console.log('\nSTRIPE');
await pruefe('Stripe nicht erreichbar: Gratismonat bleibt offen', async () => {
  aufrufe = []; stripeKaputt = true;
  let fehler = false;
  try { await E.gutschriftenAnwenden(db, W, anbieter, RECHNUNG_PLANS); } catch (e) { fehler = true; }
  stripeKaputt = false;
  gleich(fehler, true, 'Fehler gemeldet');
  gleich((await lies('empfehlungen/werber')).gutschriftenOffen, 1, 'offen');
});
await pruefe('Guthaben = Monatspreis (12,99 EUR), danach nichts mehr offen', async () => {
  aufrufe = [];
  const r = await E.gutschriftenAnwenden(db, W, anbieter, RECHNUNG_PLANS);
  gleich(r.ergebnis, 'stripe-guthaben', 'Ergebnis');
  gleich(aufrufe.length, 1, 'Aufrufe');
  if (!aufrufe[0].startsWith('stripe:sub_werber:1299:')) throw new Error(aufrufe[0]);
  gleich((await lies('empfehlungen/werber')).gutschriftenOffen, 0, 'offen');
});
await pruefe('Zweiter Lauf bucht nichts doppelt', async () => {
  aufrufe = [];
  gleich((await E.gutschriftenAnwenden(db, W, anbieter, RECHNUNG_PLANS)).ergebnis, 'nichts-offen', 'Ergebnis');
  gleich(aufrufe.length, 0, 'Aufrufe');
});
await pruefe('Ohne Stripe-Abo wartet der Gratismonat', async () => {
  aufrufe = [];
  gleich((await E.gutschriftenAnwenden(db, N1, anbieter, RECHNUNG_PLANS)).ergebnis, 'wartet', 'Ergebnis');
  gleich((await lies('empfehlungen/neu1')).gutschriftenOffen, 1, 'offen');
  gleich(aufrufe.length, 0, 'Aufrufe');
});

console.log('\nPAYPAL');
await pruefe('Zahlung mit Einrichtungsgebuehr bleibt unangetastet', async () => {
  aufrufe = [];
  const r = await E.paypalZahlungVerrechnen(db, 'neu1', 'S-SETUP', 52.98, 9.99, anbieter);
  gleich(r.erstattet, false, 'erstattet'); gleich(aufrufe.length, 0, 'Aufrufe');
});
await pruefe('PayPal nicht erreichbar: normale Rechnung, Gratismonat bleibt', async () => {
  paypalKaputt = true;
  const r = await E.paypalZahlungVerrechnen(db, 'neu1', 'S-KAPUTT', 9.99, 9.99, anbieter);
  paypalKaputt = false;
  gleich(r.erstattet, false, 'erstattet');
  gleich((await lies('empfehlungen/neu1')).gutschriftenOffen, 1, 'offen');
  gleich((await db.doc('paypalErstattungen/S-KAPUTT').get()).exists, false, 'kein Merker');
});
await pruefe('Monatszahlung wird erstattet', async () => {
  aufrufe = [];
  const r = await E.paypalZahlungVerrechnen(db, 'neu1', 'S-1', 9.99, 9.99, anbieter);
  gleich(r.erstattet, true, 'erstattet'); gleich(aufrufe.join(), 'paypal:S-1', 'Aufrufe');
  gleich((await lies('empfehlungen/neu1')).gutschriftenOffen, 0, 'offen');
  gleich((await lies('paypalErstattungen/S-1')).status, 'erstattet', 'Merker');
});
await pruefe('Erneut zugestellte Meldung: keine zweite Erstattung, keine Rechnung', async () => {
  aufrufe = [];
  const r = await E.paypalZahlungVerrechnen(db, 'neu1', 'S-1', 9.99, 9.99, anbieter);
  gleich(r.erstattet, true, 'keine Rechnung'); gleich(aufrufe.length, 0, 'Aufrufe');
});
await pruefe('Naechste Zahlung ohne offenen Gratismonat: normal', async () => {
  aufrufe = [];
  const r = await E.paypalZahlungVerrechnen(db, 'neu1', 'S-2', 9.99, 9.99, anbieter);
  gleich(r.erstattet, false, 'erstattet'); gleich(aufrufe.length, 0, 'Aufrufe');
});

console.log(`\n${ok} bestanden, ${schlecht} fehlgeschlagen`);
process.exit(schlecht ? 1 : 0);
