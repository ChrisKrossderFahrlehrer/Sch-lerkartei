// © 2026 Christopher Korting, FahrSync (fahrsync.de). Alle Rechte vorbehalten.
// Kopieren, Veraendern und Weiterverwenden ohne schriftliche Zustimmung untersagt. Siehe LICENSE.
// Amtlicher Ausbildungsnachweis (Anlage 3 zu § 6 Abs. 1 DV-FahrlG) -
// EINE Vorlage fuer Kalender (kalender.html) und Kartei (index.html).
// Vorher stand sie nur im Kalender; die Kartei bot lediglich die
// ADK-Uebersicht. Ausgelagert statt kopiert, damit eine Korrektur am
// amtlichen Muster beide Stellen erreicht.

function escHtml(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}

// Auf dem Ausbildungsnachweis wird das Thema per amtlicher Nummer
// eingetragen, nicht als Freitext. Grundstoff 1-12 gilt fuer alle
// Klassen; der Zusatzstoff ist klassenspezifisch (B: 2 Themen,
// A/A1/A2: 4 Themen, AM: 2 aus den A-Themen).
export const THEORIE_GRUNDSTOFF = [
  // Amtliche Titel nach Anlage 1 FahrschAusbO (Grundstoff)
  { nr: '1',  titel: 'Persönliche Voraussetzungen' },
  { nr: '2',  titel: 'Risikofaktor Mensch' },
  { nr: '3',  titel: 'Rechtliche Rahmenbedingungen' },
  { nr: '4',  titel: 'Straßenverkehrssystem und seine Nutzung' },
  { nr: '5',  titel: 'Vorfahrt und Verkehrsregelungen' },
  { nr: '6',  titel: 'Verkehrszeichen und Verkehrseinrichtungen sowie Bahnübergänge' },
  { nr: '7',  titel: 'Andere Teilnehmer im Straßenverkehr' },
  { nr: '8',  titel: 'Geschwindigkeit, Abstand und umweltschonende Fahrweise' },
  { nr: '9',  titel: 'Verkehrsverhalten bei Fahrmanövern, Verkehrsbeobachtung' },
  { nr: '10', titel: 'Ruhender Verkehr' },
  { nr: '11', titel: 'Verhalten in besonderen Situationen, Folgen von Verstößen gegen Verkehrsvorschriften' },
  { nr: '12', titel: 'Lebenslanges Lernen' },
];
// Klassenspezifischer Zusatzstoff, amtliche Titel und Reihenfolge:
// Klasse B nach Anlage 2.2, Klassen A/A2/A1/AM nach Anlage 2.1 FahrschAusbO.
// ACHTUNG: Bis 11/2026 standen A2 und A4 vertauscht drin. Alte Eintraege
// ordnet der Ausbildungsnachweis am gespeicherten Titel um (nwThemaNr).
export const THEORIE_ZUSATZ = {
  B: [
    { nr: 'B1', titel: 'Technische Bedingungen, Personen- und Güterbeförderung – umweltbewusster Umgang mit Kraftfahrzeugen' },
    { nr: 'B2', titel: 'Fahren mit Solokraftfahrzeugen und Zügen' },
  ],
  A: [
    { nr: 'A1', titel: 'Fahrer/Beifahrer, Fahrzeug' },
    { nr: 'A2', titel: 'Besonderes Verhalten beim Motorradfahren' },
    { nr: 'A3', titel: 'Besondere Schwierigkeiten und Gefahren' },
    { nr: 'A4', titel: 'Fahrtechnik und Fahrphysik' },
  ],
};

// Amtliche Kategorien fuer besondere Ausbildungsfahrten (Anlage 3 zu § 6 Abs. 1
// DV-FahrlG). Gemeinsame Liste, damit Dropdown und spaetere PDF-Erzeugung
// konsistent dieselben Codes/Bezeichnungen verwenden.
export const AN_KATEGORIEN = [
  { code: 'Üst', label: 'Übungsstunden i.g.O./a.g.O.' },
  { code: 'Gf',  label: 'Grundfahraufgaben' },
  { code: 'Uw',  label: 'Unterweisung am Ausbildungsfahrzeug' },
  { code: 'UL',  label: 'Überlandfahrt' },
  { code: 'AB',  label: 'Autobahn' },
  { code: 'NF',  label: 'Fahrstunden bei Dunkelheit' },
  { code: 'SN',  label: 'Schaltnachweis (§5a FahrschAusbO)' },
];

// ══ AUSBILDUNGSNACHWEIS (§ 31 Abs. 1 FahrlG, § 6 Abs. 2 FahrschAusbO) ══
// Amtliches Muster: Anlage 3 zu § 6 Abs. 1 der Durchfuehrungsverordnung zum
// Fahrlehrergesetz (DV-FahrlG). (Nicht die Anlage 3 der FahrschAusbO - das
// ist der Ausbildungsplan fuer die Praxis.) Abweichungen vom Muster sind bei
// maschineller Erstellung zulaessig, die Inhalte muessen aber drin sein:
// Fahrschule, Fahrschueler mit Anschrift und Geburtsdatum, beantragte
// Klasse(n), Vorbesitz, Theorie je Termin (Datum, Thema, Minuten, Fahrlehrer),
// Praxis je Termin (Datum, Art und Inhalt, Beginn, Minuten, Fahrlehrer),
// ggf. Kooperation, Unterschrift Inhaber/verantwortliche Leitung und
// Fahrschueler.
// Nur fuer Inhaber der Fahrschule und eigenstaendige Fahrlehrer: Der
// Nachweis wird von der Fahrschule ausgestellt, angestellte Fahrlehrer
// sehen den Menuepunkt nicht. Gefahrene Stunden kommen aus den Terminen
// (vergangen, nicht als Fehlstunde markiert), Theorie aus theorieStunden.
// Anschrift und Geburtsdatum kommen aus der verknuepften Kartei-Akte bzw.
// bei eindeutigem Namen aus der Kartei und koennen korrigiert werden.
// Ausgabe als Druckansicht - "Als PDF sichern" im Druckdialog.
export const AN_TYP_FALLBACK = { ueberlandfahrt:'UL', autobahnfahrt:'AB', nachtfahrt:'NF', normal:'Üst' };
// Mindestumfang besondere Ausbildungsfahrten je 45 Min. (Anlage 4 FahrschAusbO):
// Ueberland / Autobahn / Dunkelheit. AM hat keine.
export const AN_PFLICHT = {
  B:{UL:5,AB:4,NF:3}, B197:{UL:5,AB:4,NF:3},
  A:{UL:5,AB:4,NF:3}, A2:{UL:5,AB:4,NF:3}, A1:{UL:5,AB:4,NF:3},
  BE:{UL:3,AB:1,NF:1},
};
// Erweiterung A1 -> A2 bzw. A2 -> A vor Ablauf von 2 Jahren: 3 / 2 / 1
export const AN_PFLICHT_AUFSTIEG = {UL:3,AB:2,NF:1};
// Zusatzstoff-Liste je Klasse (Anlage 2.1 fuer A/A2/A1/AM, 2.2 fuer B)
export function nwZusatzThemen(klasse){
  if (/^(A|AM)/.test(klasse)) return THEORIE_ZUSATZ.A;
  if (klasse==='B' || klasse==='B197') return THEORIE_ZUSATZ.B;
  return [];
}
// Vor der Korrektur der Motorrad-Themen (11/2026) waren A2 und A4
// vertauscht gespeichert. Alte Eintraege werden am gespeicherten Titel
// erkannt und der amtlichen Nummer zugeordnet.
export function nwThemaNr(t){
  const titel=String(t.themaTitel||'');
  if (t.thema==='A2' && /Fahrtechnik/.test(titel)) return 'A4';
  if (t.thema==='A4' && /Besonderes Verhalten/.test(titel)) return 'A2';
  return String(t.thema||'');
}

export function nachweisHtml(d){
  const e=escHtml;
  const TZ={timeZone:'Europe/Berlin'};
  const datum=t=>t?new Date(t).toLocaleDateString('de-DE',{...TZ,day:'2-digit',month:'2-digit',year:'numeric'}):'';
  const uhr=t=>new Date(t).toLocaleTimeString('de-DE',{...TZ,hour:'2-digit',minute:'2-digit'});
  // Theorie-Datum ist ein Text 'JJJJ-MM-TT' - alles escapen, auch Unerwartetes
  const isoDatum=s=>{ if(!s)return ''; const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s)); return e(m?`${m[3]}.${m[2]}.${m[1]}`:s); };
  const zahl=x=>{ const n=Number(x); return Number.isFinite(n)&&n>0?Math.round(n):0; };
  const katLabel=c=>{ if(c==='?')return 'Kategorie fehlt – bitte im Termin wählen'; const k=AN_KATEGORIEN.find(x=>x.code===c); return k?k.label:c; };
  const lehrer=uid=>e(d.lehrerNamen[uid]||'');
  // Theorie: eine Zeile je Termin; Themen ohne Termin bleiben als leere Zeile
  // stehen, damit sofort sichtbar ist, was noch fehlt.
  const theorieMitNr=d.theorie.map(t=>({...t,_nr:nwThemaNr(t)}));
  const themenTabelle=liste=>liste.map(t=>{
    const eintr=theorieMitNr.filter(x=>x._nr===t.nr);
    if(!eintr.length) return `<tr><td class="c">${e(t.nr)}</td><td>${e(t.titel)}</td><td></td><td class="c"></td><td></td></tr>`;
    return eintr.map(x=>`<tr><td class="c">${e(t.nr)}</td><td>${e(t.titel)}</td><td class="c">${isoDatum(x.datum)}</td><td class="c">${zahl(x.minuten)||''}</td><td>${lehrer(x.lehrerUid)}</td></tr>`).join('');
  }).join('');
  const zusatz=nwZusatzThemen(d.klasse);
  const bekannt=new Set([...THEORIE_GRUNDSTOFF,...zusatz].map(t=>t.nr));
  const weitere=theorieMitNr.filter(x=>!bekannt.has(x._nr));
  const summe={}; d.fahrten.forEach(f=>{summe[f.kat]=(summe[f.kat]||0)+f.min;});
  const gesamtMin=d.fahrten.reduce((s,f)=>s+f.min,0);
  const pflicht = d.aufstieg==='ab2' ? null : (d.aufstieg==='unter2' ? AN_PFLICHT_AUFSTIEG : AN_PFLICHT[d.klasse]);
  const pflichtTxt=pflicht?Object.entries(pflicht).map(([k,n])=>{
    const ist=Math.floor((summe[k]||0)/45);
    return `<tr><td>${e(katLabel(k))} (${k})</td><td class="c">${n} × 45 Min.</td><td class="c">${summe[k]||0} Min. (${ist} × 45)</td><td class="c">${ist>=n?'✓':'offen'}</td></tr>`;
  }).join(''):'';
  // Ueberland: davon mindestens eine Fahrt mit 2 x 45 Min. am Stueck
  const langeUL=d.fahrten.some(f=>f.kat==='UL'&&f.min>=90);
  const ulZeile=pflicht&&pflicht.UL?`<tr><td colspan="2">davon eine Überlandfahrt mit mind. 2 × 45 Min. am Stück</td><td class="c">${langeUL?'vorhanden':'nicht erfasst'}</td><td class="c">${langeUL?'✓':'offen'}</td></tr>`:'';
  const b197Zeile=d.klasse==='B197'?`<tr><td>${e(katLabel('SN'))} (SN, § 5a FahrschAusbO)</td><td class="c">10 × 45 Min.</td><td class="c">${summe.SN||0} Min.</td><td class="c">${(summe.SN||0)>=450?'✓':'offen'}</td></tr>`:'';
  const linie=(img,label,text)=>`<div class="sig">${img?`<img src="${img}" alt="">`:(text?`<div class="sigtxt">${text}</div>`:'<div style="height:52px"></div>')}<div class="sl">${label}</div></div>`;
  const ortDatum=(d.fs.ort?e(d.fs.ort)+', ':'')+datum(Date.now());
  const koopTxt=d.koop?`<div class="box" style="min-height:0;margin-top:10px"><b>Kooperation</b>${d.koop==='gebend'?'Auftrag gebende':'Auftrag nehmende'} Fahrschule${d.koopName?' · Partner: '+e(d.koopName):''}</div>`:'';
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Ausbildungsnachweis ${e(d.schueler.nachname)}, ${e(d.schueler.vorname)}</title>
<style>
@page{size:A4;margin:14mm 13mm}
*{box-sizing:border-box}body{font:10pt/1.35 Arial,Helvetica,sans-serif;color:#111;margin:0;padding:16px}
h1{font-size:15pt;margin:0 0 2px}h2{font-size:11pt;margin:16px 0 6px;border-bottom:1.5px solid #111;padding-bottom:2px}
.sub{font-size:8.5pt;color:#444;margin-bottom:12px}
.kopf{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.box{border:1px solid #111;padding:7px 9px;min-height:74px}.box b{display:block;font-size:8pt;text-transform:uppercase;letter-spacing:.04em;color:#444;margin-bottom:3px}
.zeile{font-size:9pt;margin-top:4px}
table{width:100%;border-collapse:collapse;font-size:9pt}th,td{border:1px solid #111;padding:3px 5px;text-align:left;vertical-align:top}th{background:#eee;font-size:8.5pt}
thead{display:table-header-group}
.c{text-align:center;white-space:nowrap}tr{page-break-inside:avoid;break-inside:avoid}
.schluss{break-inside:avoid;page-break-inside:avoid}
.sigs{display:grid;grid-template-columns:1fr 1.3fr 1.3fr;gap:18px;margin-top:22px}
.sig img{height:52px;max-width:100%;display:block}.sigtxt{height:52px;display:flex;align-items:flex-end;padding-bottom:3px}.sl{border-top:1px solid #111;font-size:8.5pt;padding-top:3px}
.fuss{font-size:7.5pt;color:#555;margin-top:14px}
.leiste{position:sticky;top:0;background:#fff;padding:8px 0 12px;display:flex;gap:8px}
.leiste button{font:600 11pt Arial;padding:9px 16px;border-radius:8px;border:1px solid #111;background:#ffd454;cursor:pointer}
@media print{.leiste{display:none}body{padding:0}}
</style></head><body>
${d.ohneLeiste?'':'<div class="leiste"><button onclick="window.print()">🖨️ Drucken / Als PDF sichern</button><button onclick="window.close()" style="background:#fff">Schließen</button></div>'}
<h1>Ausbildungsnachweis für Klasse ${e(d.klasse)}</h1>
<div class="sub">gemäß § 31 Absatz 1 Fahrlehrergesetz und § 6 Absatz 2 Fahrschüler-Ausbildungsordnung · Muster nach Anlage 3 zu § 6 Absatz 1 DV-FahrlG · erstellt am ${datum(Date.now())}</div>
<div class="kopf">
  <div class="box"><b>Fahrschule</b>${e(d.fs.name)}<br>${e(d.fs.strasse)}<br>${e(d.fs.plz)} ${e(d.fs.ort)}${d.flnr?`<div class="zeile">Fahrlehrer-Nr.: ${e(d.flnr)}</div>`:''}</div>
  <div class="box"><b>Fahrschüler/in</b>${e(d.schueler.nachname)}, ${e(d.schueler.vorname)}<br>geb. ${isoDatum(d.schueler.geb)||'__________'}<br>${e(d.schueler.strasse)}<br>${e(d.schueler.plz)} ${e(d.schueler.ort)}</div>
</div>
<div class="kopf" style="margin-top:10px">
  <div class="box" style="min-height:0"><b>Beantragte Klasse(n)</b>${e(d.beantragt||d.klasse)}</div>
  <div class="box" style="min-height:0"><b>Vorbesitz der Klasse(n)</b>${e(d.vorbesitz)||'—'}</div>
</div>
${koopTxt}
<h2>1. Theoretischer Grundunterricht</h2>
<table><thead><tr><th class="c">Nr.</th><th>Thema</th><th class="c">Datum</th><th class="c">Minuten</th><th>Fahrlehrer/in</th></tr></thead><tbody>${themenTabelle(THEORIE_GRUNDSTOFF)}</tbody></table>
<h2>2. Klassenspezifischer Unterricht</h2>
<table><thead><tr><th class="c">Nr.</th><th>Thema</th><th class="c">Datum</th><th class="c">Minuten</th><th>Fahrlehrer/in</th></tr></thead><tbody>${themenTabelle(zusatz)}${weitere.map(x=>`<tr><td class="c">${e(x._nr)}</td><td>${e(x.themaTitel||'')}</td><td class="c">${isoDatum(x.datum)}</td><td class="c">${zahl(x.minuten)||''}</td><td>${lehrer(x.lehrerUid)}</td></tr>`).join('')}${(!zusatz.length&&!weitere.length)?'<tr><td colspan="5" class="c">Keine Einträge.</td></tr>':''}</tbody></table>
<h2>3. Praktische Ausbildung</h2>
<table><thead><tr><th class="c">Nr.</th><th class="c">Datum</th><th>Art und Inhalt</th><th class="c">Beginn</th><th class="c">Minuten</th><th>Fahrlehrer/in</th></tr></thead><tbody>
${d.fahrten.length?d.fahrten.map((f,i)=>`<tr><td class="c">${i+1}</td><td class="c">${f.datumText?e(f.datumText):datum(f.start)}</td><td>${e(f.kat)} – ${e(katLabel(f.kat))}</td><td class="c">${f.ohneUhrzeit?'':(f.beginnText?e(f.beginnText):uhr(f.start))}</td><td class="c">${f.min}</td><td>${lehrer(f.lehrer)}</td></tr>`).join(''):'<tr><td colspan="6" class="c">Noch keine gefahrenen Stunden erfasst.</td></tr>'}
</tbody></table>
<div style="font-size:7.5pt;color:#555;margin-top:3px">Gf = Grundfahraufgaben · Uw = Unterweisung am Ausbildungsfahrzeug · SN = Schaltnachweis (§ 5a FahrschAusbO) · Üst = Übungsstunden i.g.O./a.g.O. · UL = Überlandfahrt · AB = Autobahn · NF = Dunkelheit</div>
<h2>4. Zusammenfassung</h2>
<table><thead><tr><th>Ausbildungsinhalt</th><th class="c">Minuten</th></tr></thead><tbody>
${Object.keys(summe).map(k=>`<tr><td>${e(k)} – ${e(katLabel(k))}</td><td class="c">${summe[k]}</td></tr>`).join('')}
<tr><th>Gesamt praktische Ausbildung</th><th class="c">${gesamtMin} Min. (${(gesamtMin/45).toFixed(1).replace('.',',')} × 45)</th></tr></tbody></table>
${(pflicht||b197Zeile)?`<h2>5. Besondere Ausbildungsfahrten (Mindestumfang nach Anlage 4 FahrschAusbO)</h2>
<table><thead><tr><th>Art</th><th class="c">Mindestens</th><th class="c">Absolviert</th><th class="c">Status</th></tr></thead><tbody>${pflichtTxt}${ulZeile}${b197Zeile}</tbody></table>`:(d.aufstieg==='ab2'?'<p style="font-size:8.5pt;margin-top:10px">Erweiterung bei Vorbesitz ab 2 Jahren: keine Pflichtfahrten.</p>':'')}
<div class="schluss">
<p style="font-size:8.5pt;margin-top:14px">Die Richtigkeit der Angaben wird bestätigt.</p>
<div class="sigs">
  ${linie(null,'Ort, Datum',ortDatum)}
  ${linie(d.sigLehrer,'Unterschrift Fahrschulinhaber/in bzw. verantwortliche Leitung')}
  ${linie(d.sigSchueler,'Unterschrift Fahrschüler/in')}
</div>
<div class="fuss">${e(d.schueler.nachname)}, ${e(d.schueler.vorname)} · Klasse ${e(d.klasse)} · maschinell erstellt mit FahrSync</div>
</div>
</body></html>`;
}

// Druckansicht innerhalb der Seite (statt eines neuen Fensters): Neue
// Fenster sind in der iPhone-App vom Startbildschirm unzuverlaessig, und mit
// 'noopener' kommt gar kein Inhalt an. "PDF" oeffnet den Druckdialog, dort
// auch "Als PDF sichern" bzw. Teilen.
export function zeigeDruckansicht(html, titel) {
  const alt = document.getElementById('druckansicht');
  if (alt) alt.remove();
  const box = document.createElement('div');
  box.id = 'druckansicht';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', titel);
  box.style.cssText = 'position:fixed;inset:0;z-index:10000;background:#e9ecef;display:flex;flex-direction:column';
  const knopf = 'font:700 15px/1 system-ui,-apple-system,Segoe UI,Arial,sans-serif;min-height:42px;padding:0 16px;border-radius:12px;cursor:pointer;white-space:nowrap';
  box.innerHTML = '<div style="display:flex;align-items:center;gap:8px;padding:calc(10px + env(safe-area-inset-top,0px)) 12px 10px;background:#161b22;border-bottom:1px solid #30363d">'
    + '<div style="flex:1;min-width:0;font:800 15px/1.2 system-ui,-apple-system,Segoe UI,Arial,sans-serif;color:#eef1f4;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + escHtml(titel) + '</div>'
    + '<button type="button" id="druckansicht-drucken" aria-label="Drucken oder als PDF sichern" style="' + knopf + ';background:#f0b429;color:#16191e;border:0">🖨️ PDF</button>'
    + '<button type="button" id="druckansicht-zu" aria-label="Schließen" style="' + knopf + ';background:#21262d;color:#eef1f4;border:1px solid #30363d">✕</button></div>'
    + '<iframe id="druckansicht-rahmen" style="flex:1;width:100%;border:0;background:#fff"></iframe>';
  box.querySelector('#druckansicht-rahmen').setAttribute('title', titel);
  document.body.appendChild(box);
  const rahmen = box.querySelector('#druckansicht-rahmen');
  rahmen.srcdoc = html;
  box.querySelector('#druckansicht-zu').onclick = () => box.remove();
  box.querySelector('#druckansicht-drucken').onclick = () => {
    try { rahmen.contentWindow.focus(); rahmen.contentWindow.print(); }
    catch (e) { console.warn('Drucken:', e); window.print(); }
  };
}
