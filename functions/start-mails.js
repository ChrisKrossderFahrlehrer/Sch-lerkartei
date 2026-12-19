// © 2026 Christopher Korting, FahrSync (fahrsync.de). Alle Rechte vorbehalten.
// Kopieren, Veraendern und Weiterverwenden ohne schriftliche Zustimmung untersagt. Siehe LICENSE.
'use strict';
// Hilfe beim Start fuer NEUE Konten per E-Mail.
//
//   1. Willkommen: sobald ein eigenes Konto freigeschaltet ist (nach der
//      bestaetigten E-Mail, functions/freigabe.js).
//   2. Tag 3 bis 6: noch keine einzige Fahrstunde eingetragen -> Angebot,
//      beim Einrichten zu helfen.
//   3. Tag 10 bis 12: Testzeit endet bald (nur Konten ohne Abo).
//   4. Tag 13 bis 14: Testzeit endet morgen/heute (nur Konten ohne Abo).
//
// Grundsaetze:
//   - Nur Konten ab START_HILFE_AB. Bestehende Kunden bekommen nichts.
//   - Nur der Konto-Inhaber (Fahrschule oder eigenstaendiger Fahrlehrer),
//     nie ein Fahrlehrer, der einer Fahrschule beigetreten ist.
//   - Empfaenger und Registrierungsdatum kommen aus Firebase Auth (bestaetigte
//     Anmelde-Adresse, Anlegezeit des Logins) - NICHT aus users/{uid}: Diese
//     Felder kann der Kontoinhaber selbst aendern und so Mails des Betreibers
//     an fremde Adressen umleiten.
//   - Jede Mail hoechstens einmal. Der Vermerk steht in startMailsVersand/{uid}
//     - eine Sammlung ohne Eintrag in den Firestore-Regeln, also nur fuer den
//     Server. Klappt der Versand nicht (Tagesgrenze, Mailserver), wird der
//     Vermerk wieder freigegeben und es am naechsten Tag erneut versucht.
//   - Hoechstens eine Mail je Konto und Lauf.
//   - Abschaltbar in der App (users.startMailsAus) oder per Antwort "Stopp".
//   - Ohne eingerichtetes Postfach passiert nichts (kein Fehler).

const { mailEinstellungenLaden, mailVerschicken, smtpSenden, mailAdresseOk, nameSauber } = require('./mail');
const { KONTAKT_AN } = require('./kontakt');

// 20.12.2026 00:00 UTC - gleicher Stichtag wie in index.html (START_HILFE_AB)
const START_HILFE_AB = 1797724800000;
const TAG = 86400000;
const TESTTAGE = 14;
const MAX_JE_LAUF = 150;
const APP = 'https://fahrsync.de/index.html';

function istInhaber(u, uid) {
  return u.typ === 'fahrschule' || !u.fahrschuleId || u.fahrschuleId === uid;
}

// Grundvoraussetzungen fuer JEDE Start-Mail.
// a = Angaben aus Firebase Auth: { email, emailVerified, erstellt (ms) }
function kommtInFrage(u, uid, a) {
  if (!u || typeof u !== 'object' || !a) return false;
  if (u.rolle === 'superadmin') return false;
  if (u.status !== 'aktiv') return false;
  if (u.startMailsAus === true) return false;
  if (u.loeschungAm) return false;
  if (a.emailVerified !== true || !mailAdresseOk(a.email)) return false;
  if (!(Number(a.erstellt) >= START_HILFE_AB)) return false;
  return istInhaber(u, uid);
}

// Firebase-Auth-Nutzer -> { email, emailVerified, erstellt }
function authAngaben(rec) {
  if (!rec) return null;
  const erstellt = Date.parse(rec.metadata && rec.metadata.creationTime);
  return { email: rec.email || '', emailVerified: rec.emailVerified === true, erstellt: Number.isFinite(erstellt) ? erstellt : 0 };
}
async function authLaden(holeNutzer, uid) {
  try { return authAngaben(await holeNutzer(uid)); } catch (e) { return null; }
}

function vorname(u) {
  const n = nameSauber(u.name || '', 60);
  // Bei einer Fahrschule steht im Namen oft der Firmenname - dann neutral.
  if (!n || u.typ === 'fahrschule') return '';
  return n.split(' ')[0];
}
function anrede(u) { const v = vorname(u); return v ? `Hallo ${v},` : 'Hallo,'; }

const FUSS = [
  '',
  '--',
  'Christopher Korting · FahrSync',
  'Fahrlehrer und Entwickler von FahrSync',
  'https://fahrsync.de',
  '',
  'Du bekommst diese E-Mail, weil du dich bei FahrSync registriert hast. Keine Start-Tipps mehr? '
    + 'In der App unter ⚙️ Einstellungen → „E-Mail-Tipps zum Start“ abschalten oder einfach mit „Stopp“ antworten.',
].join('\n');

function texte(stufe, u, restTage) {
  const a = anrede(u);
  if (stufe === 'willkommen') return {
    betreff: 'Willkommen bei FahrSync – so startest du in 5 Minuten',
    text: [
      a, '',
      'schön, dass du FahrSync ausprobierst! Ich bin selbst Fahrlehrer und habe die App für meinen eigenen Alltag gebaut.', '',
      'In deiner Kartei wartet schon „Lena Beispiel“ – eine Übungsschülerin. Damit kannst du gefahrlos alles ausprobieren:',
      '  1. Bei Lena auf „＋ Fahrstunde“ tippen und eine Stunde eintragen',
      '  2. In ihrer Akte die Prüfungsampel und die Pflichtfahrten ansehen',
      '  3. Über ⚙️ → „📄 Amtlicher Ausbildungsnachweis“ das PDF öffnen', '',
      'Danach legst du über das grüne ＋ deine echten Schüler an – einzeln oder als ganze Liste aus Excel. '
        + 'Lena löschst du mit einem Tipp in ihrer Akte.', '',
      'Keine Lust, deine Schüler abzutippen? Antworte einfach auf diese Mail und häng deine Liste an (Excel, Foto vom Zettel, egal) – ich trage sie dir kostenlos ein.', '',
      `Zur App: ${APP}`,
      FUSS,
    ].join('\n'),
  };
  if (stufe === 'tag3') return {
    betreff: 'Kann ich dir beim Einrichten helfen?',
    text: [
      a, '',
      'du hast dich vor ein paar Tagen bei FahrSync angemeldet – bisher ist aber noch keine Fahrstunde eingetragen. Das ist völlig okay, der Alltag ist voll.', '',
      'Damit der Start leichter wird, biete ich dir zwei Dinge an:',
      '  • Schick mir deine Schülerliste als Antwort auf diese Mail – ich trage sie dir ein.',
      '  • Oder wir telefonieren 10 Minuten und ich zeige dir alles direkt am Handy. Schreib mir einfach, wann es dir passt.', '',
      'Am schnellsten siehst du den Nutzen, wenn du nach der nächsten Fahrstunde einmal auf „＋ Fahrstunde“ tippst – das dauert keine Minute.', '',
      `Zur App: ${APP}`,
      FUSS,
    ].join('\n'),
  };
  if (stufe === 'tag10') return {
    betreff: `Noch ${restTage} Tage Testzeit bei FahrSync`,
    text: [
      a, '',
      `deine kostenlose Testzeit bei FahrSync läuft noch ${restTage} Tage.`, '',
      'Wenn dir FahrSync gefällt, kannst du in der App oben über „⭐ Pro“ einen Tarif wählen – ab 9,99 € im Monat '
        + '(Endpreis, nach § 19 UStG ohne Umsatzsteuer), monatlich kündbar. Deine Schüler und Einträge bleiben dabei genau so, wie sie sind.', '',
      'Fehlt dir noch etwas oder hakt etwas? Antworte einfach auf diese Mail – ich lese jede Nachricht selbst.', '',
      `Zur App: ${APP}`,
      FUSS,
    ].join('\n'),
  };
  if (stufe === 'tag13') return {
    betreff: restTage <= 0 ? 'Deine Testzeit bei FahrSync endet heute' : 'Deine Testzeit bei FahrSync endet morgen',
    text: [
      a, '',
      `deine kostenlose Testzeit bei FahrSync endet ${restTage <= 0 ? 'heute' : 'morgen'}.`, '',
      'Damit es ohne Unterbrechung weitergeht, wähle in der App oben über „⭐ Pro“ einen Tarif – ab 9,99 € im Monat, monatlich kündbar. '
        + 'Deine Daten bleiben vollständig erhalten.', '',
      'Du bist dir noch nicht sicher oder brauchst mehr Zeit? Antworte kurz auf diese Mail, dann finden wir eine Lösung.', '',
      `Zur App: ${APP}`,
      FUSS,
    ].join('\n'),
  };
  return null;
}

// Welche Erinnerung ist heute faellig? (reine Funktion, getestet)
// info: { hatFahrstunde: bool, ohneAbo: bool }, schon: Versandvermerke
function faelligeStufe(u, uid, jetzt, info, a, schon = {}) {
  if (!kommtInFrage(u, uid, a)) return null;
  const tage = Math.floor((jetzt - Number(a.erstellt)) / TAG);
  if (tage >= 13 && tage <= 14 && info.ohneAbo && !schon.tag13) return 'tag13';
  if (tage >= 10 && tage <= 12 && info.ohneAbo && !schon.tag10) return 'tag10';
  if (tage >= 3 && tage <= 6 && !info.hatFahrstunde && !schon.tag3) return 'tag3';
  return null;
}

function restTage(a, jetzt) {
  return Math.max(0, TESTTAGE - Math.floor((jetzt - Number(a.erstellt)) / TAG));
}

function nachricht(stufe, u, uid, jetzt, a) {
  const t = texte(stufe, u, restTage(a, jetzt));
  if (!t) return null;
  // Antworten gehen an das Kontakt-Postfach - die Mails laden ausdruecklich
  // dazu ein. Tagesgrenze je Konto (lehrerUid), nicht eine gemeinsame fuer
  // alle Start-Mails - sonst fielen an einem vollen Tag Mails einfach aus.
  return { an: a.email, antwortAn: KONTAKT_AN, lehrerUid: uid, absenderName: 'Christopher von FahrSync', betreff: t.betreff, text: t.text };
}

// Hat das Konto ein Abo (oder ist es ein Geschenk-Konto)? Dann keine
// Testzeit-Mails. Bei einer Fahrschule zaehlt das Abo am Fahrschul-Dokument.
async function ohneAbo(db, u, uid) {
  let src = u;
  if (u.typ === 'fahrschule') {
    const fs = await db.doc(`fahrschulen/${uid}`).get();
    if (fs.exists) {
      const f = fs.data();
      src = (f.abo && f.abo !== 'free') ? f : { ...f, ...u, abo: (u.abo && u.abo !== 'free') ? u.abo : f.abo, werbefrei: u.werbefrei || f.werbefrei };
    }
  }
  if (src.werbefrei) return false;
  return !src.abo || src.abo === 'free';
}

// Gibt es schon eine echte Fahrstunde? Ueber die Fahrschule gesucht (auch
// Stunden angestellter Fahrlehrer zaehlen), nur Fahrstunden (keine
// Planungen), die Beispielschuelerin (2 Eintraege) zaehlt nicht.
async function hatFahrstunde(db, uid) {
  const q = await db.collection('protokoll').where('fahrschuleId', '==', uid).where('typ', '==', 'fahrstunde').limit(5).get();
  return q.docs.some(d => d.data().beispiel !== true);
}

// Versandvermerk reservieren (Transaktion: nie zwei gleichzeitig) und bei
// Misserfolg wieder freigeben.
const vermerkRef = (db, uid) => db.doc(`startMailsVersand/${uid}`);
async function vermerkReservieren(db, uid, stufe, jetzt) {
  return db.runTransaction(async (tx) => {
    const s = await tx.get(vermerkRef(db, uid));
    const d = s.exists ? s.data() : {};
    if (d[stufe]) return false;
    tx.set(vermerkRef(db, uid), { [stufe]: jetzt }, { merge: true });
    return true;
  });
}
async function vermerkFreigeben(db, uid, stufe) {
  try { await vermerkRef(db, uid).set({ [stufe]: null }, { merge: true }); } catch (e) { /* egal */ }
}
async function vermerkeLaden(db, uid) {
  const s = await vermerkRef(db, uid).get();
  return s.exists ? (s.data() || {}) : {};
}

// Willkommens-Mail nach der Freischaltung. Ausgeloest ueber einen Auftrag
// (willkommenAuftraege/{uid}), damit die Freischaltung nicht auf den
// Mailserver warten muss. Wirft nie.
async function willkommenSenden(db, uid, holeNutzer, senden = smtpSenden, jetzt = Date.now()) {
  try {
    const snap = await db.doc(`users/${uid}`).get();
    if (!snap.exists) return false;
    const u = snap.data();
    const a = await authLaden(holeNutzer, uid);
    if (!kommtInFrage(u, uid, a)) return false;
    const cfg = await mailEinstellungenLaden(db);
    if (!cfg) return false;
    if (!(await vermerkReservieren(db, uid, 'willkommen', jetzt))) return false;
    const ok = await mailVerschicken(db, cfg, nachricht('willkommen', u, uid, jetzt, a), senden, jetzt);
    if (!ok) await vermerkFreigeben(db, uid, 'willkommen');
    return ok;
  } catch (e) { console.warn('Willkommens-Mail:', e && e.message); return false; }
}

// Taeglicher Lauf. Rueckgabe: Anzahl gesendet. Holt auch Willkommens-Mails
// nach, die beim ersten Versuch nicht rausgingen.
async function erinnerungenStartSenden(db, holeNutzer, senden = smtpSenden, jetzt = Date.now()) {
  const cfg = await mailEinstellungenLaden(db);
  if (!cfg) return 0;
  // Vorauswahl ueber users.createdAt (grosszuegig), entschieden wird mit
  // dem Anlegedatum aus Firebase Auth.
  const ab = Math.max(START_HILFE_AB, jetzt - 17 * TAG);
  const snap = await db.collection('users').where('createdAt', '>=', ab).limit(500).get();
  let n = 0;
  for (const d of snap.docs) {
    if (n >= MAX_JE_LAUF) break;
    const u = d.data();
    if (u.status !== 'aktiv' || u.startMailsAus === true || !istInhaber(u, d.id)) continue;
    try {
      const a = await authLaden(holeNutzer, d.id);
      if (!kommtInFrage(u, d.id, a)) continue;
      const schon = await vermerkeLaden(db, d.id);
      let stufe = null;
      if (!schon.willkommen && jetzt - a.erstellt <= 3 * TAG) stufe = 'willkommen';
      else stufe = faelligeStufe(u, d.id, jetzt,
        { hatFahrstunde: await hatFahrstunde(db, d.id), ohneAbo: await ohneAbo(db, u, d.id) }, a, schon);
      if (!stufe) continue;
      if (!(await vermerkReservieren(db, d.id, stufe, jetzt))) continue;
      if (await mailVerschicken(db, cfg, nachricht(stufe, u, d.id, jetzt, a), senden, jetzt)) n++;
      else await vermerkFreigeben(db, d.id, stufe);
    } catch (e) { console.warn('Start-Erinnerung:', e && e.message); }
  }
  return n;
}

module.exports = {
  START_HILFE_AB, kommtInFrage, faelligeStufe, texte, nachricht, restTage, authAngaben,
  willkommenSenden, erinnerungenStartSenden,
};
