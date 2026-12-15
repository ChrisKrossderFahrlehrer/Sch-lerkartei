// © 2026 Christopher Korting, FahrSync (fahrsync.de). Alle Rechte vorbehalten.
// Kopieren, Veraendern und Weiterverwenden ohne schriftliche Zustimmung untersagt. Siehe LICENSE.
'use strict';
// Kontaktformular der Startseite: neue Anfrage (kontaktanfragen/{id}) ->
// E-Mail an den Betreiber. Antworten geht direkt an den Absender (Reply-To).
//
//   - Empfaenger ist IMMER die feste Adresse des Betreibers - nie eine
//     Adresse aus dem Formular. So kann niemand ueber das Formular Mails an
//     Fremde verschicken; die Adresse des Absenders steht nur als Reply-To.
//   - Hoechstens MAX_PRO_TAG Mails am Tag aus dem Formular (eigener Zaehler
//     in mailZaehler/kontaktformular, zusaetzlich zur Grenze des Postfachs).
//   - Ohne eingerichtetes Postfach: keine Mail, die Anfrage steht trotzdem
//     im SuperAdmin-Bereich.

const { mailEinstellungenLaden, mailVerschicken, smtpSenden, eineZeile, mailAdresseOk } = require('./mail');

const KONTAKT_AN = 'kontakt@fahrsync.de';
const ARTEN = { frage: 'Frage zu FahrSync', demo: 'Vorführung oder Beratung', hilfe: 'Hilfe bei der Nutzung', sonstiges: 'Sonstiges' };

function mehrzeilig(t, max) {
  return String(t || '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').slice(0, max);
}

function kontaktMail(a) {
  const art = ARTEN[a.art] || ARTEN.frage;
  return {
    an: KONTAKT_AN,
    antwortAn: mailAdresseOk(a.email) ? a.email : '',
    lehrerUid: 'kontaktformular',
    absenderName: 'FahrSync Kontaktformular',
    betreff: `Kontakt: ${art} – ${eineZeile(a.name, 60)}`,
    text: [
      `Neue Anfrage über das Kontaktformular auf fahrsync.de`,
      ``,
      `Anliegen:   ${art}`,
      `Name:       ${eineZeile(a.name, 80)}`,
      `E-Mail:     ${eineZeile(a.email, 120)}`,
      `Telefon:    ${eineZeile(a.telefon, 40) || '–'}`,
      `Fahrschule: ${eineZeile(a.fahrschule, 100) || '–'}`,
      ``,
      `Nachricht:`,
      mehrzeilig(a.nachricht, 2000),
      ``,
      `—`,
      `Mit „Antworten“ geht die Antwort direkt an den Absender.`,
      `Alle Anfragen: SuperAdmin → Stats → Kontaktanfragen.`,
    ].join('\n'),
  };
}

// Wird vom Trigger aufgerufen. senden ist austauschbar (Tests). Wirft nie.
async function kontaktanfrageMelden(db, anfrage, senden = smtpSenden, jetzt = Date.now()) {
  if (!anfrage || anfrage.status !== 'neu') return false;
  const cfg = await mailEinstellungenLaden(db);
  if (!cfg) return false;
  return mailVerschicken(db, cfg, kontaktMail(anfrage), senden, jetzt);
}

module.exports = { kontaktanfrageMelden, kontaktMail, KONTAKT_AN };
