// © 2026 Christopher Korting, FahrSync (fahrsync.de). Alle Rechte vorbehalten.
// Kopieren, Veraendern und Weiterverwenden ohne schriftliche Zustimmung untersagt. Siehe LICENSE.
// Empfehlungsprogramm: Fahrschulen werben Fahrschulen.
//
// So funktioniert es (Entscheidung des Betreibers):
//   - Jede zahlende Einheit (Fahrschul-Inhaber bzw. eigenstaendiger
//     Fahrlehrer, siehe abrechnungsZiel) hat einen eigenen Empfehlungscode,
//     z. B. "K7M2QX", und einen Link fahrsync.de/start.html?ref=K7M2QX.
//   - Wer sich mit dem Code registriert (oder ihn vor der ersten Zahlung
//     nachtraegt) und dann zum ersten Mal WIRKLICH bezahlt, loest die
//     Belohnung aus: Der Werber bekommt einen Gratismonat, der Geworbene
//     ebenfalls einen (BONUS_*_MONATE unten).
//   - Erst bei echter Zahlung, nicht schon bei der Registrierung: Sonst
//     liessen sich mit Wegwerf-Konten beliebig viele Gratismonate erzeugen.
//
// Begrenzung (Entscheidung des Betreibers): Der Gratismonat des WERBERS ist
// hoechstens so viel wert wie ein Monatsbeitrag der geworbenen Fahrschule.
// Sonst liesse sich mit einem guenstigen Zweitkonto (Solo, 9,99 EUR) ein
// Monat des teuersten Tarifs (bis 40,99 EUR) freischalten. Jede offene
// Gutschrift traegt deshalb ihre Obergrenze (offeneGutschriften[].deckelCent;
// null = keine, z. B. der eigene Neukunden-Monat).
//
// Wie der Gratismonat ankommt:
//   - Stripe: als Guthaben im Kundenkonto. Stripe verrechnet es von selbst
//     mit der naechsten Monatsrechnung (die dann 0 EUR betraegt - es wird
//     nichts abgebucht und keine Rechnung erzeugt).
//   - PayPal: PayPal kennt kein Guthaben. Die naechste Monatszahlung wird
//     deshalb sofort vollstaendig erstattet; fuer sie entsteht keine
//     Rechnung, weil das Geld zurueckgeht.
//   - Noch kein bezahltes Abo: Der Gratismonat wartet und wird beim
//     Abschluss (Stripe) bzw. bei der ersten Monatszahlung (PayPal) verrechnet.
//
// Datenhaltung - beides NUR serverseitig (keine Firestore-Regel, also fuer
// keinen Browser lesbar oder schreibbar; die App fragt den Stand ueber die
// Function ab):
//   empfehlungsCodes/{CODE}     -> wem gehoert der Code
//   empfehlungen/{billingId}    -> eigener Code, wer hat mich geworben,
//                                  Zaehler, offene Gratismonate, Verlauf
//   paypalErstattungen/{saleId} -> Merker, damit eine erneut zugestellte
//                                  PayPal-Meldung nie doppelt erstattet
// Der Werber sieht von den Geworbenen nur Zahlen, keine Namen.
//
// Fehler im Empfehlungsprogramm duerfen NIE Zahlung, Rechnung oder
// Freischaltung stoeren - die Aufrufer fangen alles ab.

const { FieldValue } = require('firebase-admin/firestore');

const BONUS_WERBER_MONATE = 1;
const BONUS_NEUKUNDE_MONATE = 1;
// Ohne Verwechsler (0/O, 1/I/L) - der Code wird auch abgetippt.
const CODE_ZEICHEN = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LAENGE = 6;
const VERLAUF_MAX = 30;
const LINK_BASIS = 'https://fahrsync.de/start.html?ref=';
// Ab wann eine PayPal-Erstattung im Zustand 'laeuft' als haengengeblieben
// gilt (laenger als jede Function-Laufzeit).
const PAYPAL_HAENGT_MS = 15 * 60 * 1000;

function codeNormalisieren(eingabe) {
  return String(eingabe || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);
}
function codeGueltigesFormat(code) {
  return code.length === CODE_LAENGE && [...code].every(z => CODE_ZEICHEN.includes(z));
}
function zufallsCode(zufall = require('crypto').randomBytes) {
  const b = zufall(CODE_LAENGE);
  let s = '';
  for (let i = 0; i < CODE_LAENGE; i++) s += CODE_ZEICHEN[b[i] % CODE_ZEICHEN.length];
  return s;
}

const verlaufEintrag = (am, art, extra) => ({ am, art, ...(extra || {}) });

// Offene Gutschriften als Liste. Massgeblich ist die Anzahl
// gutschriftenOffen; Eintraege aus der Zeit vor der Begrenzung haben keinen
// Deckel.
function offeneListe(d) {
  const n = Math.max(0, d.gutschriftenOffen || 0);
  const liste = Array.isArray(d.offeneGutschriften) ? d.offeneGutschriften.slice(0, n) : [];
  while (liste.length < n) liste.push({ deckelCent: null, grund: 'alt' });
  return liste;
}
// Wert einer Gutschrift: ein Monatsbeitrag, hoechstens der Deckel.
function gutschriftCent(eintrag, preisCent) {
  const deckel = eintrag && typeof eintrag.deckelCent === 'number' ? eintrag.deckelCent : null;
  return deckel === null ? preisCent : Math.max(0, Math.min(preisCent, deckel));
}
function verlaufAnhaengen(alt, eintrag) {
  const v = Array.isArray(alt) ? alt.slice() : [];
  v.push(eintrag);
  return v.slice(-VERLAUF_MAX);
}

// Eigenen Code holen - beim ersten Mal anlegen. Wiederholt aufrufbar, legt
// nie einen zweiten Code an.
async function eigenerCode(db, ziel, jetzt = Date.now(), zufall) {
  const { billingColl, billingId } = ziel;
  const ref = db.doc(`empfehlungen/${billingId}`);
  const vorhanden = await ref.get();
  if (vorhanden.exists && vorhanden.data().code) return vorhanden.data().code;
  for (let versuch = 0; versuch < 8; versuch++) {
    const code = zufallsCode(zufall);
    const codeRef = db.doc(`empfehlungsCodes/${code}`);
    const erg = await db.runTransaction(async (tx) => {
      const [eigen, belegt] = await Promise.all([tx.get(ref), tx.get(codeRef)]);
      if (eigen.exists && eigen.data().code) return eigen.data().code; // parallel angelegt
      if (belegt.exists) return null;                                 // Zufallstreffer
      tx.create(codeRef, { billingId, billingColl, angelegtAm: jetzt });
      tx.set(ref, { code, billingColl, angelegtAm: jetzt }, { merge: true });
      return code;
    });
    if (erg) return erg;
  }
  throw new Error('Kein freier Empfehlungscode gefunden');
}

// Hat dieses Konto schon einmal wirklich bezahlt?
async function hatBezahlt(db, billingId) {
  const r = await db.collection('rechnungen').where('empfaengerId', '==', billingId).limit(1).get();
  return !r.empty;
}

// Was die App anzeigt. Keine Namen anderer Kunden.
async function stand(db, ziel, jetzt = Date.now(), zufall) {
  const code = await eigenerCode(db, ziel, jetzt, zufall);
  const d = (await db.doc(`empfehlungen/${ziel.billingId}`).get()).data() || {};
  const geworbenVon = !!(d.geworbenVon && d.geworbenVon.billingId);
  return {
    code,
    link: LINK_BASIS + code,
    geworben: d.geworben || 0,
    belohnt: d.belohnt || 0,
    gratisMonateOffen: d.gutschriftenOffen || 0,
    gratisMonateGesamt: d.gutschriftenGesamt || 0,
    geworbenVon,
    // Nachtragen geht nur, solange noch nie bezahlt wurde.
    kannCodeEingeben: !geworbenVon && !(await hatBezahlt(db, ziel.billingId)),
    bonusWerber: BONUS_WERBER_MONATE,
    bonusNeukunde: BONUS_NEUKUNDE_MONATE,
  };
}

// Code eines anderen einloesen (bei der Registrierung oder spaeter, aber
// vor der ersten Zahlung). Ergebnis als Kennwort, die Aufrufer uebersetzen.
async function einloesen(db, ziel, eingabe, jetzt = Date.now()) {
  const code = codeNormalisieren(eingabe);
  if (!codeGueltigesFormat(code)) return { ergebnis: 'format' };
  const codeSnap = await db.doc(`empfehlungsCodes/${code}`).get();
  if (!codeSnap.exists) return { ergebnis: 'unbekannt' };
  const werber = codeSnap.data();
  if (werber.billingId === ziel.billingId) return { ergebnis: 'eigener' };
  if (await hatBezahlt(db, ziel.billingId)) return { ergebnis: 'schon-kunde' };

  const eigenRef = db.doc(`empfehlungen/${ziel.billingId}`);
  const werberRef = db.doc(`empfehlungen/${werber.billingId}`);
  return db.runTransaction(async (tx) => {
    const [eigen, werberSnap] = await Promise.all([tx.get(eigenRef), tx.get(werberRef)]);
    const e = eigen.exists ? eigen.data() : {};
    if (e.geworbenVon && e.geworbenVon.billingId) {
      return { ergebnis: e.geworbenVon.code === code ? 'schon-eingeloest' : 'schon-anderer' };
    }
    // Gegenseitiges Werben (A wirbt B, B wirbt A) ergaebe doppelte
    // Gratismonate fuer dieselben zwei Konten - abweisen.
    const w = werberSnap.exists ? werberSnap.data() : {};
    if (w.geworbenVon && w.geworbenVon.billingId === ziel.billingId) {
      return { ergebnis: 'gegenseitig' };
    }
    tx.set(eigenRef, {
      billingColl: ziel.billingColl,
      geworbenVon: { billingId: werber.billingId, billingColl: werber.billingColl, code, am: jetzt },
    }, { merge: true });
    tx.set(werberRef, { geworben: FieldValue.increment(1) }, { merge: true });
    return { ergebnis: 'eingeloest' };
  });
}

// Neue Rechnung = echte Zahlung. War das die erste Zahlung eines
// Geworbenen, gibt es die Belohnung - genau einmal (Merker bonusErteilt).
// Liefert die Konten zurueck, deren Gratismonate jetzt verrechnet werden
// sollen.
// deckelCent: Monatsbeitrag der geworbenen Fahrschule in Cent (Obergrenze
// fuer den Gratismonat des Werbers). Fehlt er, gilt der gezahlte Betrag.
async function zahlungEingegangen(db, billingId, rechnungId, betrag, jetzt = Date.now(), deckelCent = null) {
  if (!billingId || !(Number(betrag) > 0)) return [];
  const deckel = (typeof deckelCent === 'number' && deckelCent > 0) ? Math.round(deckelCent) : Math.round(Number(betrag) * 100);
  const eigenRef = db.doc(`empfehlungen/${billingId}`);
  return db.runTransaction(async (tx) => {
    const eigen = await tx.get(eigenRef);
    if (!eigen.exists) return [];
    const e = eigen.data();
    const von = e.geworbenVon;
    if (!von || !von.billingId || e.bonusErteilt) return [];
    const werberRef = db.doc(`empfehlungen/${von.billingId}`);
    const werber = await tx.get(werberRef);
    // Kein Dokument mehr = Konto des Werbers wurde geloescht
    // (loeschen.js). Dann nichts fuer ihn neu anlegen.
    const werberDa = werber.exists;
    const w = werberDa ? werber.data() : {};

    if (werberDa) {
      tx.set(werberRef, {
        belohnt: FieldValue.increment(1),
        gutschriftenOffen: FieldValue.increment(BONUS_WERBER_MONATE),
        gutschriftenGesamt: FieldValue.increment(BONUS_WERBER_MONATE),
        offeneGutschriften: offeneListe(w).concat(
          Array.from({ length: BONUS_WERBER_MONATE }, () => ({ deckelCent: deckel, grund: 'empfehlung', am: jetzt }))),
        verlauf: verlaufAnhaengen(w.verlauf, verlaufEintrag(jetzt, 'gutgeschrieben', { monate: BONUS_WERBER_MONATE, grund: 'empfehlung', deckelCent: deckel })),
      }, { merge: true });
    }
    const eigenNeu = { bonusErteilt: true, bonusAm: jetzt, bonusRechnung: rechnungId || null };
    if (BONUS_NEUKUNDE_MONATE > 0) {
      eigenNeu.gutschriftenOffen = FieldValue.increment(BONUS_NEUKUNDE_MONATE);
      eigenNeu.gutschriftenGesamt = FieldValue.increment(BONUS_NEUKUNDE_MONATE);
      eigenNeu.offeneGutschriften = offeneListe(e).concat(
        Array.from({ length: BONUS_NEUKUNDE_MONATE }, () => ({ deckelCent: null, grund: 'neukunde', am: jetzt })));
      eigenNeu.verlauf = verlaufAnhaengen(e.verlauf, verlaufEintrag(jetzt, 'gutgeschrieben', { monate: BONUS_NEUKUNDE_MONATE, grund: 'neukunde' }));
    }
    tx.set(eigenRef, eigenNeu, { merge: true });
    const ziele = werberDa ? [{ billingColl: von.billingColl, billingId: von.billingId }] : [];
    if (BONUS_NEUKUNDE_MONATE > 0) ziele.push({ billingColl: e.billingColl || null, billingId });
    return ziele;
  });
}

// Monatspreis des laufenden Tarifs (ohne Einrichtungsgebuehr).
function monatspreis(b, plans) {
  const p = plans[b.abo];
  if (!p) return 0;
  return b.aboPlaner ? p.pricePlaner : p.price;
}

// Offene Gratismonate bei Stripe als Guthaben einbuchen. Bei PayPal passiert
// hier nichts - dort wird die naechste Zahlung erstattet
// (paypalZahlungVerrechnen). Ohne laufendes Stripe-Abo bleiben sie offen.
//
// Reihenfolge: erst in der Datenbank als verrechnet vermerken, dann Stripe
// beauftragen (mit festem Idempotenz-Schluessel, eine Wiederholung bucht
// nicht doppelt). Scheitert Stripe, wird der Vermerk zurueckgenommen.
async function gutschriftenAnwenden(db, ziel, anbieter, plans, jetzt = Date.now()) {
  const { billingId } = ziel;
  const coll = ziel.billingColl || 'fahrschulen';
  let bSnap = await db.doc(`${coll}/${billingId}`).get();
  if (!bSnap.exists && !ziel.billingColl) bSnap = await db.doc(`users/${billingId}`).get();
  if (!bSnap.exists) return { ergebnis: 'kein-konto' };
  const b = bSnap.data();
  if (b.aboZahlungsart !== 'stripe' || !b.aboSubscriptionId || b.aboStatus === 'gekuendigt') {
    return { ergebnis: 'wartet' };
  }
  const preis = monatspreis(b, plans);
  if (!(preis > 0)) return { ergebnis: 'wartet' };

  const ref = db.doc(`empfehlungen/${billingId}`);
  const reserviert = await db.runTransaction(async (tx) => {
    const s = await tx.get(ref);
    const d = s.exists ? s.data() : {};
    const liste = offeneListe(d);
    const n = liste.length;
    if (n < 1) return null;
    const lauf = (d.stripeBuchungen || 0) + 1;
    tx.set(ref, {
      gutschriftenOffen: 0,
      offeneGutschriften: [],
      stripeBuchungen: lauf,
      verlauf: verlaufAnhaengen(d.verlauf, verlaufEintrag(jetzt, 'verrechnet-stripe', { monate: n })),
    }, { merge: true });
    return { n, lauf, liste };
  });
  if (!reserviert) return { ergebnis: 'nichts-offen' };

  const preisCent = Math.round(preis * 100);
  const cent = reserviert.liste.reduce((summe, e) => summe + gutschriftCent(e, preisCent), 0);
  try {
    await anbieter.stripeGuthaben(b.aboSubscriptionId, cent, `empfehlung-${billingId}-${reserviert.lauf}`,
      `FahrSync Empfehlungsprogramm: ${reserviert.n} Gratismonat${reserviert.n === 1 ? '' : 'e'}`);
    return { ergebnis: 'stripe-guthaben', monate: reserviert.n, cent };
  } catch (err) {
    await db.runTransaction(async (tx) => {
      const s = await tx.get(ref);
      const d = s.exists ? s.data() : {};
      const zurueck = {
        gutschriftenOffen: FieldValue.increment(reserviert.n),
        offeneGutschriften: reserviert.liste.concat(offeneListe(d)),
        verlauf: verlaufAnhaengen(d.verlauf, verlaufEintrag(Date.now(), 'stripe-fehlgeschlagen', { monate: reserviert.n })),
      };
      // Laufnummer zuruecknehmen: Der naechste Versuch nutzt dann denselben
      // Idempotenz-Schluessel. Hatte Stripe trotz Fehlermeldung (z. B.
      // Zeitueberschreitung) schon gebucht, bucht die Wiederholung nicht
      // ein zweites Mal.
      if ((d.stripeBuchungen || 0) === reserviert.lauf) zurueck.stripeBuchungen = reserviert.lauf - 1;
      tx.set(ref, zurueck, { merge: true });
    });
    throw err;
  }
}

// PayPal-Monatszahlung eingegangen: Ist ein Gratismonat offen, wird genau
// diese Zahlung erstattet. Rueckgabe { erstattet: true } heisst fuer den
// Webhook: KEINE Rechnung anlegen (das Geld geht zurueck).
// Ist die Gutschrift kleiner als der Monatsbeitrag (Begrenzung, siehe oben),
// wird nur dieser Teil erstattet: { erstattet: false, teilCent } - der
// Webhook stellt dann eine Rechnung ueber den Rest aus.
//
// Nur reine Monatszahlungen in Hoehe des Monatspreises - eine Zahlung mit
// Einrichtungsgebuehr bleibt unangetastet, der Gratismonat wartet auf die
// naechste.
async function paypalZahlungVerrechnen(db, billingId, saleId, betrag, preis, anbieter, jetzt = Date.now()) {
  if (!billingId || !saleId || !(preis > 0)) return { erstattet: false };
  if (Math.abs(Number(betrag) - Number(preis)) > 0.005) return { erstattet: false };
  const preisCent = Math.round(Number(preis) * 100);
  const ref = db.doc(`empfehlungen/${billingId}`);
  const merkerRef = db.doc(`paypalErstattungen/${saleId}`);

  const r = await db.runTransaction(async (tx) => {
    const [s, merker] = await Promise.all([tx.get(ref), tx.get(merkerRef)]);
    if (merker.exists) {
      const m = merker.data() || {};
      // Haengengebliebene Reservierung (Absturz/Zeitueberschreitung zwischen
      // Reservierung und Erstattung): Erstattung erneut versuchen. PayPal
      // erstattet dieselbe Zahlung nie zweimal voll.
      const haengt = m.status === 'laeuft' && (jetzt - (m.am || 0)) > PAYPAL_HAENGT_MS;
      const mCent = typeof m.cent === 'number' ? m.cent : preisCent;
      return haengt ? { nachholen: true, cent: mCent } : { schon: true, cent: mCent };
    }
    const d = s.exists ? s.data() : {};
    const liste = offeneListe(d);
    if (liste.length < 1) return { nichts: true };
    const eintrag = liste[0];
    const cent = gutschriftCent(eintrag, preisCent);
    tx.create(merkerRef, { billingId, betrag: Number(betrag), cent, eintrag, status: 'laeuft', am: jetzt });
    tx.set(ref, { gutschriftenOffen: FieldValue.increment(-1), offeneGutschriften: liste.slice(1) }, { merge: true });
    return { reserviert: true, cent, eintrag };
  });
  // Ergebnis fuer den Webhook: voll erstattet -> keine Rechnung; teilweise
  // -> Rechnung ueber den Rest.
  const ergebnis = (cent, extra) => (cent >= preisCent
    ? { erstattet: true, ...extra }
    : { erstattet: false, teilCent: cent, ...extra });
  // Erneut zugestellte Meldung zu einer bereits erstatteten Zahlung: dasselbe
  // Ergebnis wie beim ersten Mal - und schon gar keine zweite Erstattung.
  if (r.schon) return ergebnis(r.cent, { wiederholung: true });
  if (r.nichts) return { erstattet: false };

  try {
    await anbieter.paypalErstatten(saleId, r.cent >= preisCent ? null : r.cent);
  } catch (err) {
    if (r.nachholen) {
      // Ob die erste Erstattung durchging, ist unklar (PayPal lehnt eine
      // zweite Vollerstattung ab). Keine Rechnung, aber laut protokollieren,
      // damit der Betreiber die Zahlung von Hand prueft.
      console.error('Empfehlung: Erstattung von PayPal-Zahlung', saleId, 'fuer', billingId,
        'unklar - bitte von Hand pruefen:', String((err && err.message) || err));
      return ergebnis(r.cent, { wiederholung: true, unklar: true });
    }
    // Erstattung gescheitert: Gratismonat zurueck, normal weiter (Rechnung).
    await db.runTransaction(async (tx) => {
      const s = await tx.get(ref);
      const d = s.exists ? s.data() : {};
      tx.delete(merkerRef);
      tx.set(ref, {
        gutschriftenOffen: FieldValue.increment(1),
        offeneGutschriften: [r.eintrag].concat(offeneListe(d)),
      }, { merge: true });
    });
    return { erstattet: false, fehler: String((err && err.message) || err) };
  }
  // Das Geld ist zurueck. Scheitert ab hier nur noch die Buchfuehrung, darf
  // der Aufrufer trotzdem KEINE Rechnung anlegen - also nicht werfen.
  try {
    await db.runTransaction(async (tx) => {
      const s = await tx.get(ref);
      const d = s.exists ? s.data() : {};
      tx.update(merkerRef, { status: 'erstattet', erstattetAm: Date.now() });
      tx.set(ref, {
        verlauf: verlaufAnhaengen(d.verlauf, verlaufEintrag(Date.now(), 'verrechnet-paypal', { monate: 1, saleId, cent: r.cent })),
      }, { merge: true });
    });
  } catch (err) {
    console.error('Empfehlung: PayPal-Zahlung', saleId, 'erstattet, Vermerk aber nicht gespeichert:', String((err && err.message) || err));
  }
  return ergebnis(r.cent);
}

module.exports = {
  BONUS_WERBER_MONATE, BONUS_NEUKUNDE_MONATE, CODE_ZEICHEN, CODE_LAENGE, LINK_BASIS,
  codeNormalisieren, codeGueltigesFormat, zufallsCode,
  eigenerCode, stand, einloesen, zahlungEingegangen, gutschriftenAnwenden,
  paypalZahlungVerrechnen, monatspreis, offeneListe, gutschriftCent,
};
