// © 2026 Christopher Korting, FahrSync (fahrsync.de). Alle Rechte vorbehalten.
// Kopieren, Veraendern und Weiterverwenden ohne schriftliche Zustimmung untersagt. Siehe LICENSE.
// Besucherzaehler fuer fahrsync.de - ohne Cookies, ohne Speicher im Browser,
// ohne IP oder Geraete-Kennung. Jeder Seitenaufruf zaehlt im Tages-Dokument
// besuche/JJJJ-MM-TT drei Zahlen um 1 hoch: gesamt, die Seite und die Quelle
// (woher der Besuch kam). Was erlaubt ist, legen die Firestore-Regeln fest
// (match /besuche/{tag}). Auswertung: SuperAdmin -> Stats.
//
// Laeuft nur auf fahrsync.de, nie lokal oder in Tests, und nie fuer Bots.
// Ein Fehler hier darf die Seite nie stoeren - alles ist in try/catch.
(function () {
  try {
    if (location.hostname !== 'fahrsync.de' && location.hostname !== 'www.fahrsync.de') return;
    if (navigator.webdriver) return;
    if (/bot|crawl|spider|slurp|lighthouse|headless|preview|facebookexternalhit/i.test(navigator.userAgent || '')) return;

    var pfad = location.pathname.split('/').pop() || 'index.html';
    var param = new URLSearchParams(location.search);
    var seite = null;
    if (pfad === 'start.html') seite = 's_start';
    else if (pfad === 'index.html') seite = 's_app';
    else if (pfad === 'schueler-portal.html') seite = 's_portal';
    else if (pfad === 'kalender.html' && param.get('schueler')) seite = 's_buchung';
    if (!seite) return;

    var quelle = 'q_direkt';
    var von = (param.get('von') || '').toLowerCase();
    var herkunft = '';
    try { herkunft = document.referrer ? new URL(document.referrer).hostname.toLowerCase() : ''; } catch (e) {}
    if (von === 'flyer' || von === 'qr') quelle = 'q_flyer';
    else if (von === 'instagram' || von === 'insta' || von === 'ig') quelle = 'q_instagram';
    else if (von === 'facebook' || von === 'fb') quelle = 'q_facebook';
    else if (param.get('ref')) quelle = 'q_empfehlung';
    else if (herkunft === location.hostname) quelle = 'q_intern';
    else if (/(^|\.)(google|bing|duckduckgo|ecosia|yahoo|startpage|qwant)\./.test(herkunft)) quelle = 'q_suche';
    else if (/(^|\.)instagram\.com$/.test(herkunft)) quelle = 'q_instagram';
    else if (/(^|\.)(facebook\.com|fb\.com|fb\.me)$/.test(herkunft)) quelle = 'q_facebook';
    else if (herkunft) quelle = 'q_sonstige';

    // Datum nach deutscher Zeit (nicht UTC), z.B. 2026-12-11
    var tag = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tag)) return;

    var projekt = 'fahrschule-ebc65';
    var plus = function (f) { return { fieldPath: f, increment: { integerValue: '1' } }; };
    var senden = function () {
      try {
        fetch('https://firestore.googleapis.com/v1/projects/' + projekt + '/databases/(default)/documents:commit?key=AIzaSyD490kLzTOq3h3VdQ9ZqWZd_aXcDRfxBOs', {
          method: 'POST',
          keepalive: true,
          credentials: 'omit',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ writes: [{ transform: {
            document: 'projects/' + projekt + '/databases/(default)/documents/besuche/' + tag,
            fieldTransforms: [plus('gesamt'), plus(seite), plus(quelle)],
          } }] }),
        }).catch(function () {});
      } catch (e) {}
    };
    // Erst wenn die Seite geladen ist - der Zaehler soll nichts ausbremsen.
    if (document.readyState === 'complete') setTimeout(senden, 800);
    else window.addEventListener('load', function () { setTimeout(senden, 800); });
  } catch (e) {}
})();
