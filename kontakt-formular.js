// © 2026 Christopher Korting, FahrSync (fahrsync.de). Alle Rechte vorbehalten.
// Kopieren, Veraendern und Weiterverwenden ohne schriftliche Zustimmung untersagt. Siehe LICENSE.
//
// Kontaktformular der Startseite (start.html, #kontakt-form).
// Legt die Anfrage ueber die Firestore-REST-Schnittstelle in
// kontaktanfragen/{zufallsId} an - ohne Firebase-Bibliothek, damit die
// Startseite schlank bleibt. Was erlaubt ist, pruefen die Firestore-Regeln
// (match /kontaktanfragen/{id}); dieselben Grenzen stehen hier, damit der
// Besucher eine verstaendliche Meldung bekommt statt "Fehler 403".
// Die Mail an den Betreiber verschickt functions/kontakt.js.
(function () {
  'use strict';
  var PROJEKT = 'fahrschule-ebc65';
  var SCHLUESSEL = 'AIzaSyD490kLzTOq3h3VdQ9ZqWZd_aXcDRfxBOs';
  var ARTEN = ['frage', 'demo', 'hilfe', 'sonstiges'];

  function sauber(t, max) {
    return String(t == null ? '' : t).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
  }

  // Prueft die Eingaben. Liefert { ok:true, daten } oder { ok:false, fehler }.
  function kontaktPruefen(roh) {
    var d = {
      name: sauber(roh.name, 80).replace(/\s+/g, ' '),
      email: sauber(roh.email, 120).toLowerCase(),
      telefon: sauber(roh.telefon, 40).replace(/\s+/g, ' '),
      fahrschule: sauber(roh.fahrschule, 100).replace(/\s+/g, ' '),
      art: ARTEN.indexOf(roh.art) >= 0 ? roh.art : 'frage',
      nachricht: sauber(roh.nachricht, 2000),
    };
    if (roh.webseite) return { ok: false, fehler: 'falle' };
    if (d.name.length < 2) return { ok: false, fehler: 'Bitte gib deinen Namen an.' };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email)) return { ok: false, fehler: 'Bitte gib eine gültige E-Mail-Adresse an.' };
    if (d.telefon && !/^[0-9 +()\/-]{4,40}$/.test(d.telefon)) return { ok: false, fehler: 'Die Telefonnummer enthält ungültige Zeichen.' };
    if (d.nachricht.length < 10) return { ok: false, fehler: 'Bitte schreib uns ein paar Worte mehr (mindestens 10 Zeichen).' };
    if (!roh.einwilligung) return { ok: false, fehler: 'Bitte bestätige die Einwilligung zur Datenverarbeitung.' };
    return { ok: true, daten: d };
  }

  function zufallsId() {
    var z = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    var a = new Uint8Array(20); (window.crypto || window.msCrypto).getRandomValues(a);
    var s = ''; for (var i = 0; i < a.length; i++) s += z[a[i] % z.length];
    return s;
  }

  function senden(d) {
    var pfad = 'projects/' + PROJEKT + '/databases/(default)/documents/kontaktanfragen/' + zufallsId();
    var str = function (v) { return { stringValue: v }; };
    return fetch('https://firestore.googleapis.com/v1/projects/' + PROJEKT + '/databases/(default)/documents:commit?key=' + SCHLUESSEL, {
      method: 'POST',
      credentials: 'omit',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ writes: [{
        update: { name: pfad, fields: {
          name: str(d.name), email: str(d.email), telefon: str(d.telefon), fahrschule: str(d.fahrschule),
          art: str(d.art), nachricht: str(d.nachricht), status: str('neu'),
        } },
        currentDocument: { exists: false },
        updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
      }] }),
    }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); });
  }

  if (typeof window !== 'undefined') window.kontaktPruefen = kontaktPruefen;
  if (typeof document === 'undefined') return;

  function start() {
    var form = document.getElementById('kontakt-form');
    if (!form) return;
    var meldung = document.getElementById('kontakt-meldung');
    var knopf = document.getElementById('kontakt-senden');
    var zeige = function (art, text) { meldung.className = 'meldung ' + art; meldung.textContent = text; };
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = form.elements;
      var erg = kontaktPruefen({
        name: f.name.value, email: f.email.value, telefon: f.telefon.value, fahrschule: f.fahrschule.value,
        art: f.art.value, nachricht: f.nachricht.value, webseite: f.webseite.value, einwilligung: f.einwilligung.checked,
      });
      // Falle fuer Spam-Programme: so tun, als waere alles gut gegangen.
      if (!erg.ok && erg.fehler === 'falle') { form.reset(); zeige('ok', 'Danke! Deine Nachricht ist angekommen.'); return; }
      if (!erg.ok) { zeige('fehler', erg.fehler); return; }
      knopf.disabled = true; knopf.textContent = 'Wird gesendet…';
      senden(erg.daten).then(function () {
        form.reset();
        zeige('ok', 'Danke! Deine Nachricht ist angekommen. Wir melden uns so schnell wie möglich.');
      }).catch(function () {
        zeige('fehler', 'Das hat leider nicht geklappt. Bitte versuch es gleich noch einmal oder schreib an kontakt@fahrsync.de.');
      }).then(function () { knopf.disabled = false; knopf.textContent = 'Nachricht senden'; });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
