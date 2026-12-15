// © 2026 Christopher Korting, FahrSync (fahrsync.de). Alle Rechte vorbehalten.
// Kopieren, Veraendern und Weiterverwenden ohne schriftliche Zustimmung untersagt. Siehe LICENSE.
//
// Online-Anmeldung bei einer Fahrschule (anmeldung.html?fs=FAHRSCHUL_ID).
// Liest das oeffentliche Profil (fahrschulProfil/{fs}) und legt die
// Anmeldung in anmeldungen/{zufallsId} an - beides ueber die
// Firestore-REST-Schnittstelle, ohne Firebase-Bibliothek. Die Grenzen hier
// entsprechen den Firestore-Regeln (match /anmeldungen/{id}).
(function () {
  'use strict';
  var PROJEKT = 'fahrschule-ebc65';
  var SCHLUESSEL = 'AIzaSyD490kLzTOq3h3VdQ9ZqWZd_aXcDRfxBOs';
  var BASIS = 'https://firestore.googleapis.com/v1/projects/' + PROJEKT + '/databases/(default)/documents';
  var KLASSEN = { 'B': 'Klasse B (Schaltwagen)', 'B-Auto': 'Klasse B (Automatik)', 'B197': 'Klasse B197 (Automatik mit Schaltschulung)', 'BE': 'Klasse BE (Anhänger)', 'A': 'Klasse A / A1 / A2 (Motorrad)' };

  function sauber(t, max) {
    return String(t == null ? '' : t).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().replace(/[ \t]+/g, ' ').slice(0, max);
  }

  // Liefert { ok:true, daten } oder { ok:false, fehler }.
  function anmeldungPruefen(roh, erlaubteKlassen) {
    var d = {
      vorname: sauber(roh.vorname, 60), nachname: sauber(roh.nachname, 60),
      geburt: sauber(roh.geburt, 10),
      email: sauber(roh.email, 120).toLowerCase(), telefon: sauber(roh.telefon, 40),
      strasse: sauber(roh.strasse, 100), plz: sauber(roh.plz, 10), ort: sauber(roh.ort, 60),
      klasse: roh.klasse, nachricht: String(roh.nachricht == null ? '' : roh.nachricht).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, 1000),
    };
    var klassen = (erlaubteKlassen && erlaubteKlassen.length) ? erlaubteKlassen : Object.keys(KLASSEN);
    if (roh.webseite) return { ok: false, fehler: 'falle' };
    if (!d.vorname || !d.nachname) return { ok: false, fehler: 'Bitte gib Vor- und Nachnamen an.' };
    if (d.geburt && !/^\d{4}-\d{2}-\d{2}$/.test(d.geburt)) return { ok: false, fehler: 'Bitte prüfe das Geburtsdatum.' };
    if (d.geburt) {
      var j = +d.geburt.slice(0, 4), jetzt = new Date().getFullYear();
      if (j < jetzt - 90 || j > jetzt - 14) return { ok: false, fehler: 'Bitte prüfe das Geburtsdatum.' };
    }
    if (!d.email && !d.telefon) return { ok: false, fehler: 'Bitte gib eine E-Mail-Adresse oder Telefonnummer an, damit sich die Fahrschule melden kann.' };
    if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email)) return { ok: false, fehler: 'Bitte prüfe die E-Mail-Adresse.' };
    if (d.telefon && !/^[0-9 +()\/-]{4,40}$/.test(d.telefon)) return { ok: false, fehler: 'Die Telefonnummer enthält ungültige Zeichen.' };
    if (d.plz && !/^[0-9]{4,5}$/.test(d.plz)) return { ok: false, fehler: 'Bitte prüfe die Postleitzahl.' };
    if (klassen.indexOf(d.klasse) < 0) return { ok: false, fehler: 'Bitte wähle eine Führerscheinklasse.' };
    if (!roh.einwilligung) return { ok: false, fehler: 'Bitte bestätige die Einwilligung zur Datenverarbeitung.' };
    return { ok: true, daten: d };
  }

  function fsIdAusUrl(search) {
    var m = /[?&]fs=([A-Za-z0-9]{10,40})(?:&|$)/.exec(search || '');
    return m ? m[1] : '';
  }

  // REST-Werte -> einfaches Objekt (nur die Typen, die das Profil hat)
  function profilLesen(doc) {
    var f = (doc && doc.fields) || {};
    var s = function (k) { return (f[k] && f[k].stringValue) || ''; };
    var liste = (f.klassen && f.klassen.arrayValue && f.klassen.arrayValue.values) || [];
    return {
      name: s('name'), ort: s('ort'), hinweis: s('hinweis'),
      aktiv: !!(f.anmeldungAktiv && f.anmeldungAktiv.booleanValue === true),
      klassen: liste.map(function (v) { return v.stringValue; }).filter(function (k) { return KLASSEN[k]; }),
    };
  }

  function zufallsId() {
    var z = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    var a = new Uint8Array(20); window.crypto.getRandomValues(a);
    var s = ''; for (var i = 0; i < a.length; i++) s += z[a[i] % z.length];
    return s;
  }

  function senden(fsId, d) {
    var str = function (v) { return { stringValue: v }; };
    var felder = { fahrschuleId: str(fsId), status: str('neu') };
    ['vorname', 'nachname', 'geburt', 'email', 'telefon', 'strasse', 'plz', 'ort', 'klasse', 'nachricht'].forEach(function (k) { felder[k] = str(d[k]); });
    return fetch(BASIS + ':commit?key=' + SCHLUESSEL, {
      method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ writes: [{
        update: { name: 'projects/' + PROJEKT + '/databases/(default)/documents/anmeldungen/' + zufallsId(), fields: felder },
        currentDocument: { exists: false },
        updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
      }] }),
    }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); });
  }

  if (typeof window !== 'undefined') {
    window.anmeldungPruefen = anmeldungPruefen;
    window.fsIdAusUrl = fsIdAusUrl;
    window.profilLesen = profilLesen;
  }
  if (typeof document === 'undefined') return;

  function esc(t) { return String(t || '').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function start() {
    var fsId = fsIdAusUrl(location.search);
    var kopf = document.getElementById('fs-name');
    var form = document.getElementById('anm-form');
    var zu = document.getElementById('anm-zu');
    var zeigeZu = function (text) { form.hidden = true; zu.hidden = false; zu.textContent = text; };
    if (!fsId) { kopf.textContent = 'Online-Anmeldung'; zeigeZu('Dieser Link ist unvollständig. Bitte frag deine Fahrschule nach dem richtigen Anmeldelink.'); return; }
    fetch(BASIS + '/fahrschulProfil/' + fsId + '?key=' + SCHLUESSEL, { credentials: 'omit' })
      .then(function (r) { if (r.status === 404) return null; if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (doc) {
        if (!doc) { kopf.textContent = 'Online-Anmeldung'; zeigeZu('Diese Fahrschule wurde nicht gefunden. Bitte frag deine Fahrschule nach dem richtigen Anmeldelink.'); return; }
        var p = profilLesen(doc);
        kopf.textContent = p.name || 'Deine Fahrschule';
        document.title = 'Anmeldung – ' + (p.name || 'Fahrschule');
        if (p.ort) document.getElementById('fs-ort').textContent = p.ort;
        if (p.hinweis) { var h = document.getElementById('fs-hinweis'); h.textContent = p.hinweis; h.hidden = false; }
        if (!p.aktiv) { zeigeZu('Die Online-Anmeldung ist bei dieser Fahrschule gerade geschlossen. Bitte melde dich direkt bei der Fahrschule.'); return; }
        var klassen = p.klassen.length ? p.klassen : Object.keys(KLASSEN);
        document.getElementById('anm-klasse').innerHTML = klassen.map(function (k) { return '<option value="' + esc(k) + '">' + esc(KLASSEN[k]) + '</option>'; }).join('');
        form.hidden = false;
        var meldung = document.getElementById('anm-meldung');
        var knopf = document.getElementById('anm-senden');
        var zeige = function (art, text) { meldung.className = 'meldung ' + art; meldung.textContent = text; };
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          var f = form.elements;
          var erg = anmeldungPruefen({
            vorname: f.vorname.value, nachname: f.nachname.value, geburt: f.geburt.value, email: f.email.value,
            telefon: f.telefon.value, strasse: f.strasse.value, plz: f.plz.value, ort: f.ort.value,
            klasse: f.klasse.value, nachricht: f.nachricht.value, webseite: f.webseite.value, einwilligung: f.einwilligung.checked,
          }, klassen);
          if (!erg.ok && erg.fehler === 'falle') { form.hidden = true; document.getElementById('anm-fertig').hidden = false; return; }
          if (!erg.ok) { zeige('fehler', erg.fehler); return; }
          knopf.disabled = true; knopf.textContent = 'Wird gesendet…';
          senden(fsId, erg.daten).then(function () {
            form.hidden = true;
            document.getElementById('anm-fertig').hidden = false;
            window.scrollTo(0, 0);
          }).catch(function () {
            zeige('fehler', 'Das hat leider nicht geklappt. Bitte versuch es gleich noch einmal.');
            knopf.disabled = false; knopf.textContent = 'Anmeldung absenden';
          });
        });
      })
      .catch(function () { kopf.textContent = 'Online-Anmeldung'; zeigeZu('Die Seite konnte gerade nicht geladen werden. Bitte versuch es in einem Moment noch einmal.'); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
