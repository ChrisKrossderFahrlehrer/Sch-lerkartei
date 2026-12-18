# Notfallplan bei einer Datenpanne – FahrSync

**Datenpanne** = Personenbezogene Daten sind verloren gegangen, wurden verändert oder Unbefugte konnten sie sehen. Beispiele: Passwort des Betreiber-Kontos gestohlen, ein Fehler zeigt einer Fahrschule Daten einer anderen, Zugangsschlüssel öffentlich geworden, Handy mit offener App verloren, versehentlich gelöschte Daten.

> **Die Uhr läuft ab Bekanntwerden.**
> Als Verantwortlicher (eigene Kundendaten): Meldung an die Aufsichtsbehörde **innerhalb von 72 Stunden** (Art. 33 DSGVO).
> Als Auftragsverarbeiter (Schülerdaten der Fahrschulen): betroffene Fahrschulen **unverzüglich, spätestens nach 48 Stunden** informieren (AVV § 8). Melden an die Behörde müssen dann die Fahrschulen selbst; wir helfen ihnen dabei.

---

## Schritt 1: Ruhe bewahren, nichts löschen (sofort)
- **Nichts löschen und nichts „aufräumen“.** Spuren werden für die Aufklärung gebraucht.
- Notieren: **Wann** wurde es bemerkt, **von wem**, **was** genau ist passiert. Dazu Fotos vom Bildschirm machen.
- Bei Fragen zur Technik direkt eine Claude-Sitzung zum Repo öffnen und den Vorfall schildern.

## Schritt 2: Eindämmen (erste Stunde)
| Lage | Sofortmaßnahme |
|---|---|
| Betreiber-Passwort oder Google-Konto kompromittiert | Passwort ändern, alle Sitzungen abmelden (Google-Konto → Sicherheit), Zwei-Faktor-Anmeldung prüfen |
| GitHub-Konto kompromittiert | Passwort ändern, Sitzungen und Tokens widerrufen, letzte Commits prüfen |
| Dienstkonto-Schlüssel (GitHub-Secret `FIREBASE_SERVICE_ACCOUNT`) öffentlich | Google Cloud Console → IAM → Dienstkonten → Schlüssel **löschen**, neuen anlegen, Secret ersetzen |
| Stripe- oder PayPal-Schlüssel öffentlich | Im jeweiligen Dashboard den Schlüssel neu erzeugen (rollen) und im Secret Manager ersetzen |
| Fehler in der App zeigt fremde Daten | Letzten Merge rückgängig machen (Revert-PR) oder die Funktion abschalten; der automatische Ablauf veröffentlicht danach den alten Stand |
| Daten versehentlich gelöscht | **Nicht erneut anlegen**, siehe SICHERUNG.md (Wiederherstellung in eine getrennte Datenbank) |
| Handy eines Fahrlehrers verloren | Fahrlehrer: Passwort ändern. Firebase-Konsole → Authentication → Nutzer → Sitzungen widerrufen (bzw. Konto vorübergehend deaktivieren) |

## Schritt 3: Einschätzen (bis 24 Stunden)
Beantworten und notieren:
1. **Welche Daten?** z. B. Namen, Geburtsdaten, Adressen, Protokolle, Fotos, Chat, Rechnungsdaten
2. **Wessen Daten?** Welche Fahrschulen, wie viele Schüler bzw. Personen (Schätzung reicht)
3. **Was kann passieren?** Kein Risiko / Risiko / **hohes Risiko** (z. B. Fotos und Adressen Minderjähriger öffentlich)
4. Waren die Daten **verschlüsselt oder unlesbar**? Dann ist das Risiko meist gering.

## Schritt 4: Melden (bis 72 Stunden)
**a) Eigene Daten (Kundenkonten, Rechnungen, Kontaktanfragen): Meldung an die Aufsichtsbehörde**
- Zuständig: **Die Landesbeauftragte für den Datenschutz und für das Recht auf Akteneinsicht Brandenburg.** Sie hat ein Online-Meldeformular für Datenpannen auf ihrer Webseite.
- Keine Meldung ist nötig, wenn die Panne **voraussichtlich kein Risiko** für die Betroffenen mit sich bringt. Die Begründung trotzdem im Protokoll unten festhalten.
- Bei **hohem Risiko** zusätzlich die Betroffenen selbst informieren (Art. 34 DSGVO).
- Unvollständige Angaben sind erlaubt, man kann sie später nachreichen. Lieber rechtzeitig unvollständig melden als zu spät vollständig.

**b) Schülerdaten: betroffene Fahrschulen informieren (spätestens 48 Stunden)**
Vorlage (per E-Mail an den Inhaber, zusätzlich über die Nachricht im SuperAdmin-Bereich):

> Betreff: Wichtige Information zum Datenschutz – FahrSync
>
> Guten Tag,
> am [Datum] haben wir festgestellt, dass [kurze, verständliche Beschreibung].
> Betroffen sind bei Ihrer Fahrschule voraussichtlich [Datenarten] von [Anzahl] Schülern.
> Wir haben sofort [Maßnahmen] ergriffen. [Folgen / Risiko-Einschätzung].
> Als Verantwortliche entscheiden Sie, ob eine Meldung an Ihre Datenschutz-Aufsichtsbehörde (Art. 33 DSGVO) oder eine Information der Schüler (Art. 34 DSGVO) nötig ist. Wir unterstützen Sie dabei mit allen Angaben, die Sie brauchen.
> Ansprechpartner: Christopher Korting, kontakt@fahrsync.de
>
> Mit freundlichen Grüßen

## Schritt 5: Beheben und dokumentieren (danach)
- Ursache beheben und einen Test schreiben, der genau diesen Fehler künftig erkennt (tests/).
- Prüfen, ob AVV, Datenschutzerklärung oder Verarbeitungsverzeichnis angepasst werden müssen.
- **Jede Panne dokumentieren**, auch die nicht gemeldeten (Art. 33 Abs. 5 DSGVO):

| Datum/Uhrzeit bemerkt | Was ist passiert | Betroffene Daten/Personen | Risiko | Maßnahmen | Gemeldet an / am | Begründung, falls nicht gemeldet |
|---|---|---|---|---|---|---|
| | | | | | | |

---

## Vorbeugen (regelmäßig)
- [ ] Zwei-Faktor-Anmeldung bei Google, GitHub, IONOS, Stripe und PayPal eingeschaltet
- [ ] Dienstkonto-Schlüssel jährlich erneuern (Google Cloud → IAM → Dienstkonten)
- [ ] Einmal im Jahr: Liste der Konten mit Betreiber-Rechten prüfen (`superadmins`)
- [ ] Einmal im Jahr: diesen Plan und das Verarbeitungsverzeichnis durchlesen und aktualisieren
- [ ] Sicherungen vorhanden? (Google Cloud → Firestore → Notfallwiederherstellung)
