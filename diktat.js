// © 2026 Christopher Korting, FahrSync (fahrsync.de). Alle Rechte vorbehalten.
// Kopieren, Veraendern und Weiterverwenden ohne schriftliche Zustimmung untersagt. Siehe LICENSE.
//
// Protokoll per Sprache (index.html, Mikrofon an der Notiz): Aus dem
// diktierten Text die passenden Maengel-Chips finden.
//
// Vorsichtig statt eifrig: Ein Chip wird nur markiert, wenn im SELBEN
// Satzteil auch ein Hinweis auf Uebungsbedarf steht ("ueben", "vergessen",
// "unsicher", "nicht" ...). "Spurwechsel war gut" markiert also nichts,
// "Schulterblick vergessen" schon. Was gesagt wurde, steht ohnehin
// vollstaendig in der Notiz. Reine Funktionen, getestet in
// tests/diktat.test.mjs.

// Stichworte je Chip (ohne Emoji, klein). Der Chip-Text selbst zaehlt immer.
const STICHWORTE = {
  'einparken': ['einparken', 'parken', 'parklücke', 'längs parken', 'quer parken'],
  'umkehren': ['umkehren', 'wenden', 'drehen'],
  'rückwärtsfahren': ['rückwärts'],
  'anfahren/anhalten': ['anfahren', 'anhalten', 'abwürgen', 'abgewürgt', 'anfahren am berg', 'berganfahren'],
  'spurwechsel': ['spurwechsel', 'spur wechseln', 'fahrstreifenwechsel', 'einfädeln'],
  'abbiegen': ['abbiegen', 'links abbiegen', 'rechts abbiegen', 'abgebogen'],
  'vorfahrt': ['vorfahrt', 'rechts vor links', 'vorrang'],
  'abstand halten': ['abstand', 'auffahren', 'zu dicht'],
  'geschwindigkeit': ['geschwindigkeit', 'zu schnell', 'zu langsam', 'tempo'],
  'nachtfahrt': ['nachtfahrt', 'dunkelheit', 'licht', 'fernlicht', 'abblendlicht'],
  'autobahn': ['autobahn'],
  'überland': ['überland', 'landstraße', 'bundesstraße'],
  'kreisverkehr': ['kreisverkehr', 'kreisel'],
  'ampelverhalten': ['ampel', 'rot gefahren', 'gelb gefahren'],
  'schulterblick': ['schulterblick', 'schulter', 'toter winkel', 'toten winkel'],
  'bremstechnik': ['bremsen', 'bremse', 'gebremst', 'bremstechnik', 'vollbremsung'],
  'schalten': ['schalten', 'gang', 'kupplung', 'geschaltet'],
  'lenken & spurhalten': ['lenken', 'spurhalten', 'spur halten', 'lenkrad', 'mittellinie', 'zu weit rechts', 'zu weit links'],
  'fußgänger beachten': ['fußgänger', 'zebrastreifen', 'fußgängerüberweg', 'radfahrer', 'radfahrerin'],
};

// Woerter, die Uebungsbedarf anzeigen
const HINWEISE = ['üben', 'übung', 'nochmal', 'noch mal', 'vergessen', 'vergisst', 'unsicher', 'nicht', 'kein ',
  'fehler', 'falsch', 'schlecht', 'schwierig', 'probleme', 'problem', 'verbessern', 'achten', 'aufpassen',
  'zu schnell', 'zu langsam', 'zu spät', 'zu früh', 'zu dicht', 'zu weit', 'abgewürgt', 'abwürgen', 'missachtet', 'wackelig', 'holprig'];

function chipSchluessel(chip) {
  return String(chip || '').replace(/^[^A-Za-zÄÖÜäöüß]+/, '').replace(/&amp;/g, '&').trim().toLowerCase();
}

// Stichwort muss am WORTANFANG stehen: Sonst steckt "licht" in
// "Pflichtfahrt" und "gang" in "Uebergang".
function wortBeginnt(text, wort) {
  const w = wort.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp('(^|[^a-zäöüß])' + w).test(text);
}

// text: diktierter Text; chips: data-m-Werte der Maengel-Knoepfe.
// Liefert die Chips (Originalschreibweise), die markiert werden sollen.
export function erkenneMaengel(text, chips) {
  const satzteile = String(text || '').toLowerCase()
    .split(/[.,;!?\n]+|\s+(?:und|aber|sonst|dann)\s+/)
    .map(t => ' ' + t.trim() + ' ')
    .filter(t => t.trim());
  const treffer = [];
  for (const chip of chips || []) {
    const k = chipSchluessel(chip);
    const worte = [k, ...(STICHWORTE[k] || [])];
    const gefunden = satzteile.some(t => worte.some(w => wortBeginnt(t, w)) && HINWEISE.some(h => wortBeginnt(t, h)));
    if (gefunden && !treffer.includes(chip)) treffer.push(chip);
  }
  return treffer;
}

// Neuen Text an die vorhandene Notiz haengen (mit Satzzeichen dazwischen)
export function notizAnhaengen(alt, neu) {
  const a = String(alt || '').trimEnd();
  let n = String(neu || '').trim();
  if (!n) return a;
  n = n.charAt(0).toUpperCase() + n.slice(1);
  if (!/[.!?]$/.test(n)) n += '.';
  if (!a) return n;
  return a + (/[.!?]$/.test(a) ? ' ' : '. ') + n;
}
