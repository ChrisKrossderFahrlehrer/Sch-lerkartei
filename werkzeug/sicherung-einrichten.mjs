// © 2026 Christopher Korting, FahrSync (fahrsync.de). Alle Rechte vorbehalten.
// Kopieren, Veraendern und Weiterverwenden ohne schriftliche Zustimmung untersagt. Siehe LICENSE.
//
// Automatische Datensicherung der Firestore-Datenbank einrichten.
//
// Firestore legt dann selbst Sicherungen der gesamten Datenbank an
// (verwaltete Sicherungen, "backup schedules"):
//   - TAEGLICH, aufbewahrt 7 Tage
//   - WOECHENTLICH (Sonntag), aufbewahrt 12 Wochen
// Geht durch einen Fehler oder ein Versehen etwas verloren, laesst sich der
// Stand eines dieser Tage wiederherstellen (siehe SICHERUNG.md).
//
// Was das Skript tut - und was nicht:
//   - Es LEGT NUR AN. Gibt es schon einen taeglichen bzw. woechentlichen
//     Plan, bleibt er unveraendert. Es loescht oder aendert nie etwas -
//     weder Plaene noch Sicherungen noch Daten.
//   - Mehrfach ausfuehren ist harmlos (laeuft nach jedem Merge).
//
// Aufruf: automatisch in .github/workflows/pruefen-und-deployen.yml. Lokal:
//   GOOGLE_APPLICATION_CREDENTIALS=dienstkonto.json node werkzeug/sicherung-einrichten.mjs

import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { googleToken, PROJEKT } from './webhooks-einrichten.mjs';

const TAG = 24 * 60 * 60;
export const PLAENE = [
  { art: 'taeglich', body: { retention: `${7 * TAG}s`, dailyRecurrence: {} } },
  { art: 'woechentlich', body: { retention: `${12 * 7 * TAG}s`, weeklyRecurrence: { day: 'SUNDAY' } } },
];

// Welche Plaene fehlen noch? (reine Funktion, getestet in tests/sicherung.test.mjs)
export function fehlendePlaene(vorhanden) {
  const hat = (art) => (vorhanden || []).some((p) => (art === 'taeglich' ? p.dailyRecurrence : p.weeklyRecurrence));
  return PLAENE.filter((p) => !hat(p.art));
}

async function main() {
  const pfad = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (!pfad) throw new Error('GOOGLE_APPLICATION_CREDENTIALS fehlt.');
  const schluessel = JSON.parse(readFileSync(pfad, 'utf8'));
  const token = await googleToken(schluessel);
  const basis = `https://firestore.googleapis.com/v1/projects/${PROJEKT}/databases/(default)/backupSchedules`;
  const kopf = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

  const r = await fetch(basis, { headers: kopf });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 403) {
      throw new Error(`Keine Berechtigung (403). Dem Dienstkonto ${schluessel.client_email} die Rolle `
        + '"Cloud Datastore-Inhaber" (Cloud Datastore Owner) geben - siehe SICHERUNG.md.');
    }
    throw new Error(`Plaene lesen fehlgeschlagen (${r.status}): ${d.error?.message || ''}`);
  }
  const vorhanden = d.backupSchedules || [];
  for (const p of vorhanden) {
    console.log(`Vorhanden: ${p.dailyRecurrence ? 'taeglich' : 'woechentlich'}, aufbewahrt ${Math.round(parseInt(p.retention, 10) / TAG)} Tage`);
  }
  const fehlend = fehlendePlaene(vorhanden);
  if (!fehlend.length) { console.log('Sicherung ist eingerichtet - nichts zu tun.'); return; }
  for (const p of fehlend) {
    const a = await fetch(basis, { method: 'POST', headers: kopf, body: JSON.stringify(p.body) });
    const e = await a.json().catch(() => ({}));
    if (!a.ok) throw new Error(`Plan "${p.art}" anlegen fehlgeschlagen (${a.status}): ${e.error?.message || ''}`);
    console.log(`Angelegt: ${p.art}`);
  }
  console.log('Fertig - die erste Sicherung entsteht innerhalb von 24 Stunden.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.log(`::warning::Datensicherung: ${e.message}`); process.exit(1); });
}
