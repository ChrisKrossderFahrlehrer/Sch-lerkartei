# Datensicherung

Firestore sichert die **gesamte Datenbank automatisch**:

| Plan | Wann | Aufbewahrt |
|---|---|---|
| täglich | jeden Tag | 7 Tage |
| wöchentlich | sonntags | 12 Wochen |

Eingerichtet wird das von `werkzeug/sicherung-einrichten.mjs`, automatisch
nach jedem Merge (Schritt „Datensicherung sicherstellen“). Das Skript legt
nur fehlende Pläne an und ändert oder löscht nie etwas.

Kosten: Bei der Größe von FahrSync nur Cent-Beträge im Monat. Abgerechnet wird
der Speicherplatz der Sicherungen.

## Falls der Schritt eine Warnung zeigt („Keine Berechtigung“)

Dem Dienstkonto aus dem GitHub-Secret eine Rolle geben (einmalig):

1. console.cloud.google.com → Projekt `fahrschule-ebc65` → *IAM und Verwaltung → IAM*
2. Beim Dienstkonto `github-deploy@…` auf den Stift → *Weitere Rolle hinzufügen*
3. **Cloud Datastore-Inhaber** (*Cloud Datastore Owner*) → Speichern
4. *GitHub → Actions → Prüfen und Deployen → Run workflow → main*

## Sicherungen ansehen

console.cloud.google.com → *Firestore* → *Notfallwiederherstellung* (Disaster
Recovery). Dort stehen alle vorhandenen Sicherungen mit Datum.

## Wiederherstellen (Notfall)

Eine Wiederherstellung legt eine **neue, zusätzliche Datenbank** an. Die
laufende wird dabei **nicht** überschrieben. Daraus werden dann gezielt die
verlorenen Daten zurückgeholt, zum Beispiel die Schüler einer Fahrschule. So
geht nichts verloren, was seit der Sicherung neu dazugekommen ist.

Im Notfall: nichts löschen, nichts „reparieren“, sondern sofort melden, mit
Uhrzeit und was fehlt. Die Wiederherstellung selbst erledigt dann Claude über
die Werkzeuge im Repo.
