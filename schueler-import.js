// © 2026 Christopher Korting, FahrSync (fahrsync.de). Alle Rechte vorbehalten.
// Kopieren, Veraendern und Weiterverwenden ohne schriftliche Zustimmung untersagt. Siehe LICENSE.
//
// Schuelerliste importieren: liest eine CSV-Datei (Excel "Speichern unter ->
// CSV") oder aus Excel kopierte Zellen (Tabulator) und macht daraus
// Schueler-Zeilen fuer die Vorschau. Speichert selbst NICHTS - das Anlegen
// macht index.html (neuenSchuelerAnlegen), erst nach Bestaetigung.
// Reine Funktionen, getestet in tests/import.test.mjs.

export const IMPORT_MAX = 500;
export const IMPORT_KLASSEN = ['B', 'B-Auto', 'B197', 'BE', 'A'];

// Spaltennamen, die erkannt werden (klein, ohne Sonderzeichen)
const SPALTEN = {
  vorname: ['vorname', 'rufname', 'firstname', 'vname'],
  nachname: ['nachname', 'familienname', 'zuname', 'lastname', 'nname'],
  name: ['name', 'schueler', 'schuler', 'fahrschueler', 'fahrschuler', 'vollstaendigername'],
  geburt: ['geburtsdatum', 'geburt', 'geboren', 'gebdatum', 'gebdat', 'geb', 'geburtstag'],
  strasse: ['strasse', 'str', 'strassehausnummer', 'strassenr', 'anschrift', 'adresse'],
  plz: ['plz', 'postleitzahl'],
  ort: ['ort', 'wohnort', 'stadt'],
  klasse: ['klasse', 'fuehrerscheinklasse', 'fsklasse', 'fahrerlaubnisklasse', 'kl'],
};

const norm = (t) => String(t || '').toLowerCase()
  .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
  .replace(/[^a-z0-9]/g, '');

// Eine Zeile CSV zerlegen - mit Anfuehrungszeichen ("Mueller; Hans")
export function zeileZerlegen(zeile, trenner) {
  const felder = []; let feld = ''; let inQ = false;
  for (let i = 0; i < zeile.length; i++) {
    const c = zeile[i];
    if (inQ) {
      if (c === '"' && zeile[i + 1] === '"') { feld += '"'; i++; }
      else if (c === '"') inQ = false;
      else feld += c;
    } else if (c === '"' && feld.trim() === '') { inQ = true; feld = ''; }
    else if (c === trenner) { felder.push(feld.trim()); feld = ''; }
    else feld += c;
  }
  felder.push(feld.trim());
  return felder;
}

export function trennerErkennen(zeilen) {
  const probe = zeilen.slice(0, 5).join('\n');
  const zaehle = (z) => probe.split(z).length - 1;
  const kandidaten = [['\t', zaehle('\t')], [';', zaehle(';')], [',', zaehle(',')]];
  kandidaten.sort((a, b) => b[1] - a[1]);
  return kandidaten[0][1] > 0 ? kandidaten[0][0] : ';';
}

// 03.04.2007 | 3.4.07 | 2007-04-03 | 03/04/2007 -> 2007-04-03 ('' wenn unklar)
export function datumLesen(t) {
  const s = String(t || '').trim();
  if (!s) return '';
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  let j, mo, d;
  if (m) { j = +m[1]; mo = +m[2]; d = +m[3]; }
  else {
    m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})$/);
    if (!m) return '';
    d = +m[1]; mo = +m[2]; j = +m[3];
    if (m[3].length === 2) {
      const jetzt = new Date().getFullYear() % 100;
      j += j > jetzt ? 1900 : 2000;
    }
  }
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || j < 1900 || j > 2100) return '';
  const pruef = new Date(j, mo - 1, d);
  if (pruef.getMonth() !== mo - 1) return '';
  return `${j}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

// "B", "b automatik", "B78", "B 197", "BE", "A2" -> Klasse in FahrSync
export function klasseLesen(t) {
  const s = String(t || '').toUpperCase().replace(/\s+/g, '');
  if (!s) return { klasse: 'B', erkannt: true };
  if (s === 'B') return { klasse: 'B', erkannt: true };
  if (/^B(-?AUTO(MATIK)?|78|A)$/.test(s)) return { klasse: 'B-Auto', erkannt: true };
  if (/^B-?197$/.test(s)) return { klasse: 'B197', erkannt: true };
  if (s === 'BE' || s === 'B+E') return { klasse: 'BE', erkannt: true };
  if (/^A(1|2)?$/.test(s)) return { klasse: 'A', erkannt: true };
  if (/^(B|BF17|B17)/.test(s)) return { klasse: 'B', erkannt: false };
  return { klasse: 'B', erkannt: false };
}

// "Mueller, Hans" -> Hans / Mueller ; "Hans Mueller" -> Hans / Mueller
export function nameTeilen(t) {
  const s = String(t || '').trim().replace(/\s+/g, ' ');
  if (!s) return { vorname: '', nachname: '' };
  if (s.includes(',')) {
    const [nach, ...vor] = s.split(',');
    return { vorname: vor.join(',').trim(), nachname: nach.trim() };
  }
  const teile = s.split(' ');
  if (teile.length === 1) return { vorname: '', nachname: teile[0] };
  return { vorname: teile.slice(0, -1).join(' '), nachname: teile[teile.length - 1] };
}

function kopfErkennen(felder) {
  const zuordnung = {};
  felder.forEach((f, i) => {
    const n = norm(f);
    for (const [ziel, namen] of Object.entries(SPALTEN)) {
      if (zuordnung[ziel] === undefined && namen.includes(n)) { zuordnung[ziel] = i; break; }
    }
  });
  const istKopf = zuordnung.vorname !== undefined || zuordnung.nachname !== undefined || zuordnung.name !== undefined;
  return istKopf ? zuordnung : null;
}

// Standard ohne Kopfzeile: Vorname; Nachname; Geburtsdatum; Strasse; PLZ; Ort; Klasse
const STANDARD = { vorname: 0, nachname: 1, geburt: 2, strasse: 3, plz: 4, ort: 5, klasse: 6 };

// Text -> { zeilen:[{vorname,nachname,geburt,strasse,plz,ort,klasse,hinweise[],status}], kopf, zuViele }
// status: 'neu' | 'doppelt' | 'fehler'
// vorhandene: [{vorname,nachname,geburt}] bereits in der Kartei (nicht geloescht)
export function listeLesen(text, vorhandene = []) {
  const roh = String(text || '').replace(/^﻿/, '').split(/\r\n|\n|\r/).filter((z) => z.trim() !== '');
  if (!roh.length) return { zeilen: [], kopf: false, zuViele: false };
  const trenner = trennerErkennen(roh);
  const ersteFelder = zeileZerlegen(roh[0], trenner);
  const kopf = kopfErkennen(ersteFelder);
  const spalten = kopf || STANDARD;
  let daten = (kopf ? roh.slice(1) : roh).map((z) => zeileZerlegen(z, trenner));
  const zuViele = daten.length > IMPORT_MAX;
  daten = daten.slice(0, IMPORT_MAX);

  const schluessel = (v, n, g) => `${norm(v)}|${norm(n)}|${g || ''}`;
  const schluesselOhneGeb = (v, n) => `${norm(v)}|${norm(n)}`;
  const bekannt = new Set(); const bekanntName = new Set();
  for (const s of vorhandene) {
    bekannt.add(schluessel(s.vorname, s.nachname, s.geburt));
    bekanntName.add(schluesselOhneGeb(s.vorname, s.nachname));
  }
  const inDatei = new Set();
  const feld = (f, ziel) => (spalten[ziel] !== undefined ? (f[spalten[ziel]] || '').trim() : '');

  const zeilen = daten.map((f) => {
    const hinweise = [];
    let vorname = feld(f, 'vorname'); let nachname = feld(f, 'nachname');
    if (!vorname && !nachname && spalten.name !== undefined) ({ vorname, nachname } = nameTeilen(feld(f, 'name')));
    else if (vorname && !nachname && kopf && spalten.nachname === undefined) ({ vorname, nachname } = nameTeilen(vorname));
    vorname = vorname.slice(0, 60); nachname = nachname.slice(0, 60);
    const gebRoh = feld(f, 'geburt');
    const geburt = datumLesen(gebRoh);
    if (gebRoh && !geburt) hinweise.push(`Geburtsdatum „${gebRoh.slice(0, 20)}“ nicht erkannt – bleibt leer`);
    const kl = klasseLesen(feld(f, 'klasse'));
    if (!kl.erkannt) hinweise.push(`Klasse „${feld(f, 'klasse').slice(0, 12)}“ → B (bitte prüfen)`);
    const z = {
      vorname, nachname, geburt,
      strasse: feld(f, 'strasse').slice(0, 100), plz: feld(f, 'plz').slice(0, 10), ort: feld(f, 'ort').slice(0, 60),
      klasse: kl.klasse, hinweise, status: 'neu',
    };
    if (!vorname || !nachname) { z.status = 'fehler'; z.hinweise = ['Vor- oder Nachname fehlt – wird übersprungen']; return z; }
    const k = schluessel(vorname, nachname, geburt);
    const istDoppelt = bekannt.has(k) || (!geburt && bekanntName.has(schluesselOhneGeb(vorname, nachname)));
    if (istDoppelt) { z.status = 'doppelt'; z.hinweise = ['Schon in der Kartei – wird übersprungen']; return z; }
    if (inDatei.has(k)) { z.status = 'doppelt'; z.hinweise = ['Steht doppelt in der Liste – nur einmal angelegt']; return z; }
    inDatei.add(k);
    return z;
  });
  return { zeilen, kopf: !!kopf, zuViele };
}

export const VORLAGE_CSV = '﻿Vorname;Nachname;Geburtsdatum;Straße;PLZ;Ort;Klasse\n'
  + 'Lena;Muster;03.04.2008;Musterstraße 1;12345;Musterstadt;B\n'
  + 'Tom;Beispiel;17.09.2007;Hauptstraße 5;12345;Musterstadt;B197\n';
