// Starthilfe fuer neue Konten: E-Mails (functions/start-mails.js) und die
// Stellen in der App, die bestehende Kunden nie betreffen duerfen.
// Starten:  cd tests && npm test
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const sm = require('../functions/start-mails.js');

let ok = 0, schlecht = 0;
const pruefe = (text, bed) => { if (bed) { ok++; console.log('  ✓', text); } else { schlecht++; console.log('  ✗', text); } };
const TAG = 86400000;
const AB = sm.START_HILFE_AB;

// ── Kleine Firestore-Attrappe (nur was start-mails/mail.js brauchen) ──
function fakeDb(start = {}) {
  const daten = new Map(Object.entries(start).map(([k, v]) => [k, structuredClone(v)]));
  const merge = (a, b) => { const o = { ...(a || {}) }; for (const [k, v] of Object.entries(b)) o[k] = (v && typeof v === 'object' && !Array.isArray(v) && o[k] && typeof o[k] === 'object') ? merge(o[k], v) : v; return o; };
  const ref = (pfad) => ({
    id: pfad.split('/').pop(), path: pfad,
    async get() { const d = daten.get(pfad); return { exists: d !== undefined, data: () => structuredClone(d), get: (f) => d && d[f], id: pfad.split('/').pop() }; },
    async set(v, opt) { daten.set(pfad, opt && opt.merge ? merge(daten.get(pfad), v) : structuredClone(v)); },
  });
  const sammlung = (name, filter = [], max = 1e9) => ({
    where(f, op, v) { return sammlung(name, [...filter, [f, op, v]], max); },
    limit(n) { return sammlung(name, filter, n); },
    async get() {
      const docs = [...daten.entries()].filter(([k]) => k.startsWith(name + '/') && k.split('/').length === 2)
        .filter(([, d]) => filter.every(([f, op, v]) => op === '==' ? d[f] === v : op === '>=' ? d[f] >= v : false))
        .slice(0, max).map(([k, d]) => ({ id: k.split('/')[1], ref: ref(k), data: () => structuredClone(d) }));
      return { docs, empty: !docs.length, size: docs.length };
    },
  });
  return {
    daten, doc: ref, collection: (n) => sammlung(n),
    async runTransaction(fn) { return fn({ get: (r) => r.get(), set: (r, v, o) => { r.set(v, o); } }); },
  };
}
const POSTFACH = { 'serverEinstellungen/mail': { aktiv: true, host: 'smtp.example.de', port: 465, benutzer: 'x', passwort: 'y', absender: 'kontakt@fahrsync.de' } };
const nutzer = (o = {}) => ({ name: 'Max Muster', email: 'max@example.de', status: 'aktiv', rolle: 'fahrlehrer', typ: 'fahrlehrer', createdAt: AB + TAG, ...o });

const A = (o = {}) => ({ email: 'max@example.de', emailVerified: true, erstellt: AB + TAG, ...o });
const holer = (map) => async (uid) => { const a = map[uid]; if (!a) throw new Error('kein Nutzer');
  return { email: a.email, emailVerified: a.emailVerified, metadata: { creationTime: new Date(a.erstellt).toUTCString() } }; };

console.log('Wer bekommt Start-Mails?');
pruefe('neues eigenes Konto: ja', sm.kommtInFrage(nutzer({ fahrschuleId: 'u1' }), 'u1', A()));
pruefe('BESTEHENDES Konto (Login vor Stichtag): nein', !sm.kommtInFrage(nutzer(), 'u1', A({ erstellt: AB - 1 })));
pruefe('createdAt im Profil gefälscht, Login alt: nein', !sm.kommtInFrage(nutzer({ createdAt: AB + TAG }), 'u1', A({ erstellt: AB - 10 * TAG })));
pruefe('E-Mail nicht bestätigt: nein', !sm.kommtInFrage(nutzer(), 'u1', A({ emailVerified: false })));
pruefe('ohne Auth-Angaben: nein', !sm.kommtInFrage(nutzer(), 'u1', null));
pruefe('Fahrlehrer einer fremden Fahrschule: nein', !sm.kommtInFrage(nutzer({ fahrschuleId: 'schule9' }), 'u1', A()));
pruefe('noch nicht freigeschaltet: nein', !sm.kommtInFrage(nutzer({ status: 'ausstehend' }), 'u1', A()));
pruefe('gesperrt: nein', !sm.kommtInFrage(nutzer({ status: 'gesperrt' }), 'u1', A()));
pruefe('abgeschaltet (startMailsAus): nein', !sm.kommtInFrage(nutzer({ startMailsAus: true }), 'u1', A()));
pruefe('Löschung beantragt: nein', !sm.kommtInFrage(nutzer({ loeschungAm: Date.now() + TAG }), 'u1', A()));
pruefe('ungültige Login-Adresse: nein', !sm.kommtInFrage(nutzer(), 'u1', A({ email: 'kaputt' })));
pruefe('Betreiber: nein', !sm.kommtInFrage(nutzer({ rolle: 'superadmin' }), 'u1', A()));
pruefe('Fahrschul-Inhaber: ja', sm.kommtInFrage(nutzer({ typ: 'fahrschule', rolle: 'fahrschul-admin', fahrschuleId: 'u1' }), 'u1', A()));
pruefe('Auth-Angaben werden richtig gelesen', (() => { const x = sm.authAngaben({ email: 'a@b.de', emailVerified: true, metadata: { creationTime: 'Sun, 20 Dec 2026 10:00:00 GMT' } }); return x.email === 'a@b.de' && x.emailVerified && x.erstellt === Date.UTC(2026, 11, 20, 10); })());

console.log('Welche Erinnerung ist fällig?');
const am = (tage) => AB + TAG + tage * TAG + 3600000;
const ohne = { hatFahrstunde: false, ohneAbo: true };
pruefe('Tag 1: nichts', sm.faelligeStufe(nutzer(), 'u1', am(1), ohne, A()) === null);
pruefe('Tag 3 ohne Fahrstunde: Hilfe-Angebot', sm.faelligeStufe(nutzer(), 'u1', am(3), ohne, A()) === 'tag3');
pruefe('Tag 3 MIT Fahrstunde: nichts', sm.faelligeStufe(nutzer(), 'u1', am(3), { hatFahrstunde: true, ohneAbo: true }, A()) === null);
pruefe('Tag 4, Hilfe schon gesendet: nichts', sm.faelligeStufe(nutzer(), 'u1', am(4), ohne, A(), { tag3: 1 }) === null);
pruefe('Tag 10 ohne Abo: Testzeit-Hinweis', sm.faelligeStufe(nutzer(), 'u1', am(10), ohne, A()) === 'tag10');
pruefe('Tag 10 MIT Abo: nichts', sm.faelligeStufe(nutzer(), 'u1', am(10), { hatFahrstunde: true, ohneAbo: false }, A()) === null);
pruefe('Tag 13: endet morgen', sm.faelligeStufe(nutzer(), 'u1', am(13), ohne, A(), { tag10: 1 }) === 'tag13');
pruefe('Tag 20: nichts mehr', sm.faelligeStufe(nutzer(), 'u1', am(20), ohne, A()) === null);
pruefe('Resttage an Tag 10 = 4', sm.restTage(A(), am(10)) === 4);

console.log('Texte');
for (const st of ['willkommen', 'tag3', 'tag10', 'tag13']) {
  const n = sm.nachricht(st, nutzer({ email: 'gefaelscht@opfer.de' }), 'u1', am(st === 'tag13' ? 13 : 10), A());
  pruefe(`${st}: an die BESTÄTIGTE Login-Adresse, nicht an users.email`, n.an === 'max@example.de');
  pruefe(`${st}: Betreff und Text vollständig`, n.betreff && !/undefined|null|NaN/.test(n.betreff + n.text));
  pruefe(`${st}: Antworten gehen ans Kontakt-Postfach`, n.antwortAn === 'kontakt@fahrsync.de');
  pruefe(`${st}: Tagesgrenze je Konto`, n.lehrerUid === 'u1');
  pruefe(`${st}: Abmelde-Hinweis enthalten`, n.text.includes('E-Mail-Tipps zum Start') && n.text.includes('Stopp'));
}
pruefe('Anrede mit Vorname', sm.nachricht('tag3', nutzer(), 'u1', am(3), A()).text.startsWith('Hallo Max,'));
pruefe('Fahrschule: neutrale Anrede (Firmenname)', sm.nachricht('tag3', nutzer({ typ: 'fahrschule', name: 'Fahrschule Muster GmbH' }), 'u1', am(3), A()).text.startsWith('Hallo,'));
pruefe('Name mit Link wird entschärft', !sm.nachricht('tag3', nutzer({ name: 'evil.example/x' }), 'u1', am(3), A()).text.includes('evil.example'));
pruefe('Preis als Endpreis mit § 19 UStG', sm.nachricht('tag10', nutzer(), 'u1', am(10), A()).text.includes('§ 19 UStG'));

console.log('Versand (Attrappe)');
{
  const db = fakeDb({ ...POSTFACH, 'users/u1': nutzer({ fahrschuleId: 'u1' }) });
  const gesendet = [];
  const senden = async (cfg, n) => { gesendet.push(n); };
  const h = holer({ u1: A() });
  pruefe('Willkommen wird gesendet', await sm.willkommenSenden(db, 'u1', h, senden, am(0)) === true && gesendet.length === 1);
  pruefe('… aber nur einmal', await sm.willkommenSenden(db, 'u1', h, senden, am(0)) === false && gesendet.length === 1);
  pruefe('… Vermerk in der Server-Sammlung, nicht im Profil', !!db.daten.get('startMailsVersand/u1').willkommen && !db.daten.get('users/u1').startMails);
  pruefe('Nutzer leert sein Profil: trotzdem keine zweite Mail', (db.daten.get('users/u1').startMails = {}, await sm.willkommenSenden(db, 'u1', h, senden, am(0)) === false));
}
{
  const db = fakeDb({ ...POSTFACH, 'users/u1': nutzer() });
  const ok1 = await sm.willkommenSenden(db, 'u1', holer({ u1: A() }), async () => { throw new Error('Mailserver weg'); }, am(0));
  pruefe('Versand scheitert: Vermerk wieder frei', ok1 === false && !db.daten.get('startMailsVersand/u1').willkommen);
  const g = [];
  const n = await sm.erinnerungenStartSenden(db, holer({ u1: A() }), async (c, m) => { g.push(m.betreff); }, am(1));
  pruefe('… und der Tageslauf holt die Willkommens-Mail nach', n === 1 && g[0].startsWith('Willkommen'));
}
{
  const db = fakeDb({ 'users/u1': nutzer() });
  pruefe('ohne eingerichtetes Postfach: nichts, kein Fehler', await sm.willkommenSenden(db, 'u1', holer({ u1: A() }), async () => { throw new Error('darf nicht'); }, am(0)) === false);
}
{
  const db = fakeDb({
    ...POSTFACH,
    'users/neu': nutzer({ fahrschuleId: 'neu' }),
    'users/aktiv': nutzer({}),
    'users/schule': nutzer({ typ: 'fahrschule', fahrschuleId: 'schule' }),
    'users/alt': nutzer({}),
    'users/kollege': nutzer({ fahrschuleId: 'schule9' }),
    'startMailsVersand/neu': { willkommen: 1 }, 'startMailsVersand/aktiv': { willkommen: 1 },
    'startMailsVersand/schule': { willkommen: 1 }, 'startMailsVersand/alt': { willkommen: 1 }, 'startMailsVersand/kollege': { willkommen: 1 },
    'protokoll/p1': { uid: 'aktiv', fahrschuleId: 'aktiv', typ: 'fahrstunde' },
    'protokoll/p2': { uid: 'neu', fahrschuleId: 'neu', typ: 'fahrstunde', beispiel: true },
    'protokoll/p3': { uid: 'angestellt', fahrschuleId: 'schule', typ: 'fahrstunde' },
    'protokoll/p4': { uid: 'neu', fahrschuleId: 'neu', typ: 'planung' },
  });
  const h = holer({ neu: A({ email: 'neu@example.de' }), aktiv: A({ email: 'aktiv@example.de' }), schule: A({ email: 'schule@example.de' }),
    alt: A({ email: 'alt@example.de', erstellt: AB - 10 * TAG }), kollege: A({ email: 'kollege@example.de' }) });
  const an = [];
  const n = await sm.erinnerungenStartSenden(db, h, async (cfg, m) => { an.push(m.an); }, am(4));
  pruefe('Tag 4: nur das Konto ohne echte Fahrstunde (Beispiel und Planung zählen nicht; Stunde eines Angestellten zählt für die Schule)',
    n === 1 && an.length === 1 && an[0] === 'neu@example.de');
  const n2 = await sm.erinnerungenStartSenden(db, h, async (cfg, m) => { an.push(m.an); }, am(5));
  pruefe('am nächsten Tag nicht noch einmal', n2 === 0 && an.length === 1);
}

console.log('App (index.html, adk-platform.html, firebase.json)');
const app = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const admin = readFileSync(new URL('../adk-platform.html', import.meta.url), 'utf8');
const fb = JSON.parse(readFileSync(new URL('../firebase.json', import.meta.url), 'utf8'));
const ds = readFileSync(new URL('../datenschutz.html', import.meta.url), 'utf8');
pruefe('gleicher Stichtag in App und Server', app.includes(`const START_HILFE_AB = ${AB};`));
const bp = app.slice(app.indexOf('async function beispielPruefen'), app.indexOf('window.beispielLoeschen'));
pruefe('Beispiel nur für neue Konten (istNeuesKonto)', bp.includes('!istNeuesKonto()'));
pruefe('Beispiel nur, wenn der Server keine Schüler kennt', bp.includes('getDocsFromServer') && bp.includes('if (!vorhanden.empty)'));
pruefe('Beispiel wird vor dem Anlegen vermerkt', bp.indexOf("beispielAngelegt: Date.now() });\n    lsSet") < bp.indexOf("doc(db, 'students', 'beispiel_' + uid)"));
pruefe('Beispiel mit festen Kennungen (zwei Geräte -> nie zwei Lenas)', bp.includes("doc(db, 'students', 'beispiel_' + uid)") && bp.includes("doc(db, 'protokoll', 'beispiel_' + uid + '_' + nr)") && !bp.includes('dbAdd('));
pruefe('Beispiel ändert/löscht nichts Bestehendes (kein Update/Löschen fremder Schüler)', !/dbDel|sofortLoeschen|archiviert: true/.test(bp));
const bl = app.slice(app.indexOf('window.beispielLoeschen'), app.indexOf('function beispielBanner'));
pruefe('Löschen-Knopf nur für die Beispielschülerin', bl.includes("s.beispiel !== true) return"));
pruefe('Löschen markiert als gelöscht UND sofortLoeschen (sonst löscht der Server nichts)', bl.includes("archivGrund: 'geloescht'") && bl.includes('sofortLoeschen: true'));
pruefe('Erste Schritte ohne Beispiel', app.includes("const sl = (students || []).filter(x => x.beispiel !== true);"));
pruefe('kurzer Rundgang nur mit Beispiel', app.includes('beispielSchueler()) ? TUTORIAL_KURZ : TUTORIAL_STEPS'));
pruefe('Bestätigung prüft automatisch weiter', app.includes('auth.currentUser.emailVerified) { clearInterval(__evTimer)'));
pruefe('Admin-Statistik ohne Beispiel', (admin.match(/s\.beispiel !== true/g) || []).length === 2 && admin.includes("p.beispiel !== true"));
pruefe('Admin: Liste „Neue Konten – brauchen Hilfe“', admin.includes('function zeigeNeueKonten') && admin.includes('zeigeNeueKonten(alleStats);'));
pruefe('demo.html leitet zur Demo (Kurzlink auch ohne Firebase-Umleitung)', readFileSync(new URL('../demo.html', import.meta.url), 'utf8').includes("location.replace('index.html?start=demo')"));
pruefe('Demo-Kurzlink /demo', (fb.hosting.redirects || []).some(r => r.source === '/demo' && r.destination === '/index.html?start=demo'));
pruefe('Datenschutz nennt die Starthilfe-Mails (beide Fassungen)', ds.includes('Starthilfe per E-Mail') && app.includes('Starthilfe per E-Mail'));

console.log(`\n${ok} ok, ${schlecht} fehlgeschlagen`);
process.exit(schlecht ? 1 : 0);
