// © 2026 Christopher Korting, FahrSync (fahrsync.de). Alle Rechte vorbehalten.
// Kopieren, Veraendern und Weiterverwenden ohne schriftliche Zustimmung untersagt. Siehe LICENSE.
// Neue Konten nach bestaetigter E-Mail automatisch freischalten.
//
// Bisher wartete JEDE Neuregistrierung auf dem Warte-Bildschirm, bis der
// Betreiber sie von Hand freischaltete - wer nur kurz testen wollte, sprang
// oft ab. Jetzt (Entscheidung des Betreibers): Wer seine E-Mail bestaetigt
// hat und sein EIGENES Konto anlegt (Fahrschul-Inhaber oder eigenstaendiger
// Fahrlehrer), ist sofort freigeschaltet.
//
// Bewusst NICHT automatisch:
//   - Fahrlehrer, die einer FREMDEN Fahrschule beitreten - die Kartei der
//     Schule bleibt hinter der Freigabe (firestore.rules, istFreigegeben).
//   - gesperrte Konten oder offene Zahlungen: Es wird ausschliesslich
//     'ausstehend' -> 'aktiv' umgestellt, nie ein anderer Status.
//
// Die Firestore-Regeln verbieten dem Browser zu Recht, den eigenen Status
// zu setzen. Deshalb laeuft es hier serverseitig, nach eigener Pruefung der
// bestaetigten E-Mail im Anmelde-Token (nicht der Angabe des Browsers).

async function kontoSelbstFreischalten(db, uid, token, jetzt = Date.now()) {
  if (!uid || !token) return { ok: false, grund: 'anmeldung' };
  if (token.firebase && token.firebase.sign_in_provider === 'anonymous') return { ok: false, grund: 'anmeldung' };
  if (token.email_verified !== true) return { ok: false, grund: 'email-unbestaetigt' };

  const uRef = db.doc(`users/${uid}`);
  const uSnap = await uRef.get();
  if (!uSnap.exists) return { ok: false, grund: 'kein-profil' };
  const u = uSnap.data();
  const fsId = u.fahrschuleId || uid;
  if (fsId !== uid) return { ok: false, grund: 'fremde-fahrschule' };
  // Profil gesperrt (oder Zahlung offen): auch die Fahrschule nicht
  // freischalten - der Betreiber hat hier bewusst entschieden.
  if (u.status && u.status !== 'ausstehend' && u.status !== 'aktiv') return { ok: false, grund: 'status' };

  let geaendert = false;
  if (u.status === 'ausstehend') {
    await uRef.update({ status: 'aktiv', freigeschaltetAm: jetzt, freigabeArt: 'automatisch' });
    geaendert = true;
  }
  const fsRef = db.doc(`fahrschulen/${uid}`);
  const fsSnap = await fsRef.get();
  if (fsSnap.exists && fsSnap.data().status === 'ausstehend') {
    await fsRef.update({ status: 'aktiv', statusUpdatedAt: jetzt, freigabeArt: 'automatisch' });
    geaendert = true;
  }
  return { ok: true, geaendert };
}

module.exports = { kontoSelbstFreischalten };
