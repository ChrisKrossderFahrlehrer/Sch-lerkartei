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
//   - Empfaenger ist ausschliesslich die E-Mail-Adresse des Kontos selbst.
//   - Jede Mail hoechstens einmal (users.startMails.<stufe>), hoechstens eine
//     Mail je Konto und Lauf.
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

// Grundvoraussetzungen fuer JEDE Start-Mail
function kommtInFrage(u, uid) {
  if (!u || typeof u !== 'object') return false;
  if (u.rolle === 'superadmin') return false;
  if (u.status !== 'aktiv') return false;
  if (u.startMailsAus === true) return false;
  if (u.loeschungAm) return false;
  if (!(Number(u.createdAt) >= START_HILFE_AB)) return false;
  if (!mailAdresseOk(u.email)) return false;
  return istInhaber(u, uid);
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
// info: { hatFahrstunde: bool, ohneAbo: bool }
function faelligeStufe(u, uid, jetzt, info) {
  if (!kommtInFrage(u, uid)) return null;
  const schon = (u.startMails && typeof u.startMails === 'object') ? u.startMails : {};
  const tage = Math.floor((jetzt - Number(u.createdAt)) / TAG);
  if (tage >= 13 && tage <= 14 && info.ohneAbo && !schon.tag13) return 'tag13';
  if (tage >= 10 && tage <= 12 && info.ohneAbo && !schon.tag10) return 'tag10';
  if (tage >= 3 && tage <= 6 && !info.hatFahrstunde && !schon.tag3) return 'tag3';
  return null;
}

function restTage(u, jetzt) {
  return Math.max(0, TESTTAGE - Math.floor((jetzt - Number(u.createdAt)) / TAG));
}

function nachricht(stufe, u, uid, jetzt) {
  const t = texte(stufe, u, restTage(u, jetzt));
  if (!t) return null;
  // Antworten gehen an das Kontakt-Postfach - die Mails laden ausdruecklich dazu ein.
  return { an: u.email, antwortAn: KONTAKT_AN, lehrerUid: 'startmails', absenderName: 'Christopher von FahrSync', betreff: t.betreff, text: t.text };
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

async function hatFahrstunde(db, uid) {
  const q = await db.collection('protokoll').where('uid', '==', uid).limit(10).get();
  return q.docs.some(d => { const p = d.data(); return p.typ !== 'planung' && p.beispiel !== true; });
}

// Willkommens-Mail direkt nach der Freischaltung. Wirft nie.
async function willkommenSenden(db, uid, senden = smtpSenden, jetzt = Date.now()) {
  try {
    const ref = db.doc(`users/${uid}`);
    const snap = await ref.get();
    if (!snap.exists) return false;
    const u = snap.data();
    if (!kommtInFrage(u, uid)) return false;
    if (u.startMails && u.startMails.willkommen) return false;
    const cfg = await mailEinstellungenLaden(db);
    if (!cfg) return false;
    // Erst vermerken, dann senden: lieber einmal keine Mail als zwei.
    await ref.set({ startMails: { willkommen: jetzt } }, { merge: true });
    return await mailVerschicken(db, cfg, nachricht('willkommen', u, uid, jetzt), senden, jetzt);
  } catch (e) { console.warn('Willkommens-Mail:', e && e.message); return false; }
}

// Taeglicher Lauf fuer die Erinnerungen. Rueckgabe: Anzahl gesendet.
async function erinnerungenStartSenden(db, senden = smtpSenden, jetzt = Date.now()) {
  const cfg = await mailEinstellungenLaden(db);
  if (!cfg) return 0;
  const ab = Math.max(START_HILFE_AB, jetzt - 16 * TAG);
  const snap = await db.collection('users').where('createdAt', '>=', ab).limit(500).get();
  let n = 0;
  for (const d of snap.docs) {
    if (n >= MAX_JE_LAUF) break;
    const u = d.data();
    if (!kommtInFrage(u, d.id)) continue;
    try {
      const info = { hatFahrstunde: await hatFahrstunde(db, d.id), ohneAbo: await ohneAbo(db, u, d.id) };
      const stufe = faelligeStufe(u, d.id, jetzt, info);
      if (!stufe) continue;
      await d.ref.set({ startMails: { [stufe]: jetzt } }, { merge: true });
      if (await mailVerschicken(db, cfg, nachricht(stufe, u, d.id, jetzt), senden, jetzt)) n++;
    } catch (e) { console.warn('Start-Erinnerung:', e && e.message); }
  }
  return n;
}

module.exports = {
  START_HILFE_AB, kommtInFrage, faelligeStufe, texte, nachricht, restTage,
  willkommenSenden, erinnerungenStartSenden,
};
