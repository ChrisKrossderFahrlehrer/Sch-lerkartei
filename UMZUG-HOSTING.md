# Umzug von fahrsync.de: GitHub Pages → Firebase Hosting

Ziel: Das GitHub-Repo kann **privat** werden, ohne dass fahrsync.de ausfällt.
Bei einem privaten Repo stellt GitHub Pages (kostenloser Tarif) die Seite ein.
Firebase Hosting ist im Firebase-Projekt `fahrschule-ebc65` kostenlos enthalten.

**Grundsatz: Kein Schritt schaltet etwas ab, bevor das Neue nachweislich läuft.**
Beide Wege liefern dieselben Dateien aus. Während der Umstellung ist es egal,
welcher Besucher bei welchem landet.

---

## Schritt 1: Merge (erledigt der automatische Ablauf)

Nach dem Merge lädt *Actions → Prüfen und Deployen* die Webseite zusätzlich zu
Firebase Hosting hoch (Schritt „Webseite zu Firebase Hosting“).

- **Grün:** weiter mit Schritt 2.
- **Gelbe Warnung:** Meist ist Hosting im Projekt noch nicht eingeschaltet.
  console.firebase.google.com → Projekt → *Hosting* → **„Jetzt starten“** und die
  Schritte einfach durchklicken (nichts installieren, nichts hochladen).
  Danach *Actions → Prüfen und Deployen → Run workflow → main*.

## Schritt 2: Testen unter der Firebase-Adresse

**https://fahrschule-ebc65.web.app** öffnen und prüfen:

- Startseite, Anmelden, Kartei öffnen, Protokoll, Ausbildungsnachweis
- Schüler-Portal (`/schueler-portal.html`) und Kalender (`/kalender.html`)

Die Anmeldung funktioniert dort, weil `web.app` in Firebase automatisch freigegeben ist.
fahrsync.de läuft in dieser Zeit unverändert über GitHub weiter.

## Schritt 3: Domain verbinden (ohne Ausfall)

1. Firebase-Konsole → *Hosting* → **„Benutzerdefinierte Domain hinzufügen“** → `fahrsync.de`
2. Falls angeboten: **erweiterte Einrichtung** („Advanced“) wählen. Dann erstellt
   Firebase das SSL-Zertifikat, **bevor** die Besucher umgeleitet werden.
3. Firebase zeigt dir DNS-Einträge an. Diese trägst du bei deinem Domain-Anbieter ein
   (dort, wo du fahrsync.de gekauft hast):
   - zuerst den **TXT-Eintrag** (Bestätigung, dass dir die Domain gehört)
   - dann die **A-Einträge** für `fahrsync.de`: die bisherigen GitHub-Adressen
     `185.199.108.153`, `185.199.109.153`, `185.199.110.153` und `185.199.111.153`
     **ersetzen** durch die Adresse(n), die Firebase anzeigt
   - **MX-Einträge (E-Mail) NICHT anfassen**
4. Dasselbe für `www.fahrsync.de` (Firebase: „Weiterleiten auf fahrsync.de“).
5. Warten, bis Firebase **„Verbunden“** anzeigt. Das dauert meist 1 bis 24 Stunden.

Zahlungen (Stripe, PayPal), Google-Kalender und die Anmeldung bleiben unberührt,
weil die Adresse `fahrsync.de` gleich bleibt.

## Schritt 4: 2 Tage beobachten

fahrsync.de normal benutzen. Zeigt Firebase weiterhin „Verbunden“ und läuft alles,
geht es weiter.

## Schritt 5: Repo privat stellen

github.com → Repo → *Settings* → *General* → ganz unten *Danger Zone* →
**Change repository visibility → Make private**.

- GitHub Pages hört dann auf. Das ist jetzt egal, die Seite kommt von Firebase.
- Der automatische Ablauf (Tests und Deploy) läuft weiter. Private Repos haben
  2.000 kostenlose Minuten im Monat, FahrSync braucht etwa 80.
- Danach kann die Datei `CNAME` (nur für GitHub Pages) entfernt werden.

## Notfall

Läuft nach Schritt 3 etwas nicht: die A-Einträge wieder auf die vier
GitHub-Adressen oben zurückstellen. Solange das Repo noch öffentlich ist,
liefert GitHub Pages sofort wieder aus.
