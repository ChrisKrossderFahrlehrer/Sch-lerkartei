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
  async paypalErstatten(sale, cent) {
    if (paypalKaputt) throw new Error('PayPal nicht erreichbar');
    aufrufe.push(cent == null ? `paypal:${sale}` : `paypal:${sale}:${cent}`);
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
await pruefe('Guthaben begrenzt auf den Beitrag des Geworbenen (9,99 statt 12,99 EUR), danach nichts mehr offen', async () => {
  aufrufe = [];
  const r = await E.gutschriftenAnwenden(db, W, anbieter, RECHNUNG_PLANS);
  gleich(r.ergebnis, 'stripe-guthaben', 'Ergebnis');
  gleich(aufrufe.length, 1, 'Aufrufe');
  if (!aufrufe[0].startsWith('stripe:sub_werber:999:')) throw new Error(aufrufe[0]);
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

console.log('\nKORREKTUREN AUS DER PRUEFUNG');
await pruefe('Gegenseitiges Werben wird abgewiesen', async () => {
  await db.doc('users/ga').set({ abo: 'free' }); await db.doc('users/gb').set({ abo: 'free' });
  const A = { billingColl: 'users', billingId: 'ga' }, Bz = { billingColl: 'users', billingId: 'gb' };
  const ca = await E.eigenerCode(db, A), cb = await E.eigenerCode(db, Bz);
  gleich((await E.einloesen(db, A, cb)).ergebnis, 'eingeloest', 'A loest B ein');
  gleich((await E.einloesen(db, Bz, ca)).ergebnis, 'gegenseitig', 'B loest A ein');
});
await pruefe('Geloeschter Werber: kein Dokument wird neu angelegt, Neukunde bekommt seinen Monat', async () => {
  await db.doc('users/weg').set({ abo: 'free' }); await db.doc('users/neu3').set({ abo: 'free' });
  const cw = await E.eigenerCode(db, { billingColl: 'users', billingId: 'weg' });
  await E.einloesen(db, { billingColl: 'users', billingId: 'neu3' }, cw);
  await db.doc('empfehlungen/weg').delete();
  const ziele = await E.zahlungEingegangen(db, 'neu3', 'r9', 9.99);
  gleich((await db.doc('empfehlungen/weg').get()).exists, false, 'Werber-Dokument');
  gleich(ziele.length, 1, 'Ziele');
  gleich((await lies('empfehlungen/neu3')).gutschriftenOffen, 1, 'Neukunde offen');
});
await pruefe('Stripe-Fehler: Wiederholung nutzt denselben Idempotenz-Schluessel', async () => {
  await db.doc('fahrschulen/stripe2').set({ abo: 'solo', aboStatus: 'aktiv', aboZahlungsart: 'stripe', aboSubscriptionId: 'sub_2' });
  await db.doc('empfehlungen/stripe2').set({ gutschriftenOffen: 1 });
  const Z = { billingColl: 'fahrschulen', billingId: 'stripe2' };
  stripeKaputt = true;
  try { await E.gutschriftenAnwenden(db, Z, anbieter, RECHNUNG_PLANS); } catch (e) {}
  stripeKaputt = false; aufrufe = [];
  await E.gutschriftenAnwenden(db, Z, anbieter, RECHNUNG_PLANS);
  if (!aufrufe[0] || !aufrufe[0].endsWith(':empfehlung-stripe2-1')) throw new Error(aufrufe[0]);
});
await pruefe('Haengengebliebene PayPal-Erstattung wird nachgeholt, nie doppelt', async () => {
  await db.doc('empfehlungen/pp2').set({ gutschriftenOffen: 0 });
  await db.doc('paypalErstattungen/S-HAENGT').set({ billingId: 'pp2', status: 'laeuft', am: Date.now() - 60 * 60 * 1000 });
  aufrufe = [];
  const r = await E.paypalZahlungVerrechnen(db, 'pp2', 'S-HAENGT', 9.99, 9.99, anbieter);
  gleich(r.erstattet, true, 'erstattet'); gleich(aufrufe.join(), 'paypal:S-HAENGT', 'Aufrufe');
  gleich((await lies('paypalErstattungen/S-HAENGT')).status, 'erstattet', 'Merker');
  aufrufe = [];
  await E.paypalZahlungVerrechnen(db, 'pp2', 'S-HAENGT', 9.99, 9.99, anbieter);
  gleich(aufrufe.length, 0, 'zweiter Aufruf');
});

console.log('\nBEGRENZUNG');
await pruefe('Neukunden-Monat ist nicht begrenzt (eigener Tarif)', async () => {
  await db.doc('fahrschulen/nk').set({ abo: 'unbegrenzt', aboStatus: 'aktiv', aboZahlungsart: 'stripe', aboSubscriptionId: 'sub_nk' });
  await db.doc('empfehlungen/nk').set({ gutschriftenOffen: 1, offeneGutschriften: [{ deckelCent: null, grund: 'neukunde' }] });
  aufrufe = [];
  await E.gutschriftenAnwenden(db, { billingColl: 'fahrschulen', billingId: 'nk' }, anbieter, RECHNUNG_PLANS);
  if (!aufrufe[0].startsWith('stripe:sub_nk:3499:')) throw new Error(aufrufe[0]);
});
await pruefe('Trick mit Zweitkonto: Unbegrenzt-Werber bekommt nur 9,99 EUR', async () => {
  await db.doc('fahrschulen/gross').set({ abo: 'unbegrenzt', aboStatus: 'aktiv', aboZahlungsart: 'stripe', aboSubscriptionId: 'sub_gross' });
  await db.doc('users/zweit').set({ abo: 'free' });
  const cg = await E.eigenerCode(db, { billingColl: 'fahrschulen', billingId: 'gross' });
  await E.einloesen(db, { billingColl: 'users', billingId: 'zweit' }, cg);
  await E.zahlungEingegangen(db, 'zweit', 'rz', 9.99, Date.now(), 999);
  aufrufe = [];
  await E.gutschriftenAnwenden(db, { billingColl: 'fahrschulen', billingId: 'gross' }, anbieter, RECHNUNG_PLANS);
  if (!aufrufe[0].startsWith('stripe:sub_gross:999:')) throw new Error(aufrufe[0]);
});
await pruefe('PayPal: begrenzte Gutschrift wird als Teilbetrag erstattet, Rest wird abgerechnet', async () => {
  await db.doc('empfehlungen/ppt').set({ gutschriftenOffen: 1, offeneGutschriften: [{ deckelCent: 999, grund: 'empfehlung' }] });
  aufrufe = [];
  const r = await E.paypalZahlungVerrechnen(db, 'ppt', 'S-TEIL', 12.99, 12.99, anbieter);
  gleich(r.erstattet, false, 'voll erstattet'); gleich(r.teilCent, 999, 'Teilbetrag');
  gleich(aufrufe.join(), 'paypal:S-TEIL:999', 'Aufrufe');
  gleich((await lies('empfehlungen/ppt')).gutschriftenOffen, 0, 'offen');
});
await pruefe('PayPal: erneut zugestellte Meldung - gleiches Ergebnis, keine zweite Erstattung', async () => {
  aufrufe = [];
  const r = await E.paypalZahlungVerrechnen(db, 'ppt', 'S-TEIL', 12.99, 12.99, anbieter);
  gleich(r.teilCent, 999, 'Teilbetrag'); gleich(aufrufe.length, 0, 'Aufrufe');
});
await pruefe('PayPal-Fehler bei Teilerstattung: Gutschrift samt Deckel bleibt erhalten', async () => {
  await db.doc('empfehlungen/ppf').set({ gutschriftenOffen: 1, offeneGutschriften: [{ deckelCent: 500, grund: 'empfehlung' }] });
  paypalKaputt = true;
  const r = await E.paypalZahlungVerrechnen(db, 'ppf', 'S-F', 9.99, 9.99, anbieter);
  paypalKaputt = false;
  gleich(r.erstattet, false, 'erstattet'); gleich(r.teilCent, undefined, 'kein Teilbetrag');
  const d = await lies('empfehlungen/ppf');
  gleich(d.gutschriftenOffen, 1, 'offen'); gleich(d.offeneGutschriften[0].deckelCent, 500, 'Deckel');
});

console.log(`\n${ok} bestanden, ${schlecht} fehlgeschlagen`);
process.exit(schlecht ? 1 : 0);
