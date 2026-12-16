// © 2026 Christopher Korting, FahrSync (fahrsync.de). Alle Rechte vorbehalten.
// Kopieren, Veraendern und Weiterverwenden ohne schriftliche Zustimmung untersagt. Siehe LICENSE.
'use strict';
// Benachrichtigungen an den Betreiber (neue Registrierung, Passwort-Anfrage).
//
// Bis 12/2026 verschickte der Browser diese Mails ueber EmailJS - ein
// Dienst, der ggf. ausserhalb der EU verarbeitet, und der Browser legte
// selbst fest, was in der Mail steht. Jetzt loest eine neue Zeile in
// Firestore die Mail auf dem Server aus, ueber das eigene Postfach
// (serverEinstellungen/mail, IONOS):
//   - Empfaenger ist IMMER kontakt@fahrsync.de, nie eine Adresse von aussen.
//   - Hoechstens MAX_PRO_LEHRER_UND_TAG (40) solcher Mails am Tag
//     (Zaehler mailZaehler/betreiber) - ein Massen-Anlegen von Konten kann
//     das Postfach nicht fluten.
//   - Ohne eingerichtetes Postfach passiert nichts; die Eintraege stehen
//     ohnehin im SuperAdmin-Bereich.

const { mailEinstellungenLaden, mailVerschicken, smtpSenden, eineZeile } = require('./mail');
const { KONTAKT_AN } = require('./kontakt');

function registrierungsMail(u) {
  const typ = u.typ === 'fahrschule' ? 'Fahrschule' : (u.fahrschuleName ? `Fahrlehrer (→ ${eineZeile(u.fahrschuleName, 80)})` : 'Fahrlehrer (eigenständig)');
  return {
    an: KONTAKT_AN, lehrerUid: 'betreiber', absenderName: 'FahrSync',
    betreff: `Neue Registrierung: ${eineZeile(u.name, 60) || 'ohne Namen'} (${typ})`,
    text: [
      'Neue Registrierung bei FahrSync', '',
      `Art:          ${typ}`,
      `Name:         ${eineZeile(u.name, 80) || '–'}`,
      `E-Mail:       ${eineZeile(u.email, 120) || '–'}`,
      `Benutzername: ${eineZeile(u.username, 60) || '–'}`, '',
      'Freischalten und Details: https://fahrsync.de/adk-platform.html',
    ].join('\n'),
  };
}

function passwortMail(r) {
  return {
    an: KONTAKT_AN, lehrerUid: 'betreiber', absenderName: 'FahrSync',
    betreff: `Passwort-Anfrage: ${eineZeile(r.username, 60) || 'unbekannt'}`,
    text: [
      'Jemand hat in der App „Passwort vergessen“ gewählt.', '',
      `Benutzername: ${eineZeile(r.username, 60) || '–'}`,
      `Kontakt:      ${eineZeile(r.kontakt, 120) || '–'}`, '',
      'Bearbeiten: https://fahrsync.de/adk-platform.html',
      'Passwort zurücksetzen: Firebase-Konsole → Authentication → Nutzer suchen.',
    ].join('\n'),
  };
}

// senden ist austauschbar (Tests). Wirft nie.
async function betreiberMelden(db, nachricht, senden = smtpSenden, jetzt = Date.now()) {
  try {
    const cfg = await mailEinstellungenLaden(db);
    if (!cfg) return false;
    return await mailVerschicken(db, cfg, nachricht, senden, jetzt);
  } catch (e) { console.warn('Betreiber-Mail:', e && e.message); return false; }
}

module.exports = { registrierungsMail, passwortMail, betreiberMelden };
