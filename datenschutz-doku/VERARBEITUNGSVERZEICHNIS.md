# Verzeichnis von Verarbeitungstätigkeiten – FahrSync

Nach Art. 30 DSGVO. Stand: 16.12.2026. Bei jeder neuen Funktion, die personenbezogene Daten verarbeitet, hier ergänzen.

**Verantwortlicher / Auftragsverarbeiter:** Christopher Korting, FahrSync. Anschrift und Kontakt siehe https://fahrsync.de/impressum.html.
**Kontakt Datenschutz:** kontakt@fahrsync.de
**Datenschutzbeauftragter:** keiner bestellt. Nicht erforderlich, solange weniger als 20 Personen ständig mit der Verarbeitung personenbezogener Daten beschäftigt sind (§ 38 BDSG) und keine Kerntätigkeit nach Art. 37 Abs. 1 lit. b/c DSGVO vorliegt.
**Zuständige Aufsichtsbehörde:** Die Landesbeauftragte für den Datenschutz und für das Recht auf Akteneinsicht Brandenburg.

---

## Teil A – FahrSync als Verantwortlicher (Art. 30 Abs. 1 DSGVO)

Hier entscheidet FahrSync selbst über Zweck und Mittel.

### A1 Kundenkonten (Fahrschulen und Fahrlehrer)
| | |
|---|---|
| Zweck | Bereitstellung der Software, Anmeldung, Freischaltung, Support |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. b DSGVO (Vertrag) |
| Betroffene | Inhaber von Fahrschulen, Fahrlehrer |
| Daten | Name, E-Mail, Benutzername, Fahrschule, Rolle, Status, Zeitpunkte der Zustimmung zu AGB, Datenschutz und AVV, letzte Nutzung |
| Empfänger | Google (Firebase Authentication/Firestore), IONOS (Benachrichtigungs-Mail an den Betreiber bei neuer Registrierung) |
| Drittland | Firebase Authentication kann global verarbeiten (USA). Abgesichert über EU-Standardvertragsklauseln in den Google-Auftragsverarbeitungsbedingungen |
| Löschung | Selbst auslösbar in der App: Konto und alle Daten nach 30 Tagen Frist (functions/loeschen.js) |

### A2 Abrechnung (Abos, Rechnungen, Empfehlungsprogramm)
| | |
|---|---|
| Zweck | Abo-Verwaltung, Rechnungsstellung, Gutschriften aus dem Empfehlungsprogramm |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. b und lit. c DSGVO (§ 14b UStG, § 147 AO) |
| Betroffene | Zahlende Kunden |
| Daten | Name, Rechnungsanschrift, E-Mail, Tarif, Zahlungsart, Rechnungsnummern und -beträge, Empfehlungscode und Gutschriften |
| Empfänger | Stripe Payments Europe (Irland), PayPal (Europe) (Luxemburg), jeweils als eigene Verantwortliche für den Zahlungsvorgang |
| Löschung | Rechnungen nach Ablauf der gesetzlichen Aufbewahrungsfristen (§ 147 AO, § 14b UStG), Rest mit dem Konto |

### A3 Kontaktformular (start.html)
| | |
|---|---|
| Zweck | Beantwortung von Anfragen |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. a DSGVO (Einwilligung), bei Vertragsfragen lit. b |
| Betroffene | Interessenten, Kunden |
| Daten | Name, E-Mail, optional Telefon und Fahrschule, Anliegen, Nachricht |
| Empfänger | Google (Firestore, Frankfurt), IONOS (Mail an kontakt@fahrsync.de) |
| Löschung | Automatisch nach 2 Jahren (taeglichesAufraeumen), auf Wunsch früher |

### A4 Passwort-Anfragen
| | |
|---|---|
| Zweck | Hilfe bei vergessenem Passwort |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. b DSGVO |
| Daten | Benutzername, angegebene Kontaktmöglichkeit |
| Empfänger | Google (Firestore), IONOS (Mail an den Betreiber) |
| Löschung | Automatisch nach 30 Tagen |

### A5 Webseite und Besucherzählung
| | |
|---|---|
| Zweck | Auslieferung der Webseite, Reichweitenmessung ohne Cookies |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. f DSGVO |
| Daten | Beim Seitenabruf technisch: IP-Adresse (nur Verbindung, keine Speicherung durch FahrSync). Gezählt werden nur Zahlen je Tag, Seite und grobe Herkunft, ohne Personenbezug |
| Empfänger | Google (Firebase Hosting, Firestore) |
| Löschung | Zähler enthalten keine personenbezogenen Daten |

### A6 Push-Benachrichtigungen an Fahrlehrer und Betreiber
| | |
|---|---|
| Zweck | Hinweis auf neue Anfragen, Nachrichten, Anmeldungen |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. a DSGVO (Aktivierung durch den Nutzer) |
| Daten | Geräte-Token, Text der Benachrichtigung (ohne Schülernamen bei Stornierungen) |
| Empfänger | Google (Firebase Cloud Messaging) |
| Löschung | Beim Abmelden oder Deaktivieren, ungültige Tokens automatisch |

### A7 Starthilfe per E-Mail an neue Konten
| | |
|---|---|
| Zweck | Willkommen mit Einrichtungshinweisen, Hilfsangebot ohne eingetragene Fahrstunde (Tag 3–6), Erinnerung vor Ende der Testzeit (Tag 10–14) |
| Rechtsgrundlage | Art. 6 Abs. 1 lit. b DSGVO (Durchführung des Nutzungsvertrags) |
| Betroffene | Inhaber neuer Konten (registriert ab 20.12.2026) |
| Daten | E-Mail, Name, Registrierungsdatum, Abo-Stand, ob eine Fahrstunde eingetragen ist, Versandvermerk `users.startMails` |
| Empfänger | IONOS (Versand über das Postfach des Betreibers) |
| Widerspruch | In der App (`users.startMailsAus`) oder per Antwort „Stopp“ |
| Löschung | Mit dem Konto |

---

## Teil B – FahrSync als Auftragsverarbeiter (Art. 30 Abs. 2 DSGVO)

Für jede Fahrschule bzw. jeden eigenständigen Fahrlehrer, mit dem ein AVV besteht (https://fahrsync.de/avv.html, Zustimmung bei der Registrierung gespeichert: `users.avvAkzeptiert`).

| | |
|---|---|
| Verantwortliche | Die jeweilige Fahrschule bzw. der eigenständige Fahrlehrer (Liste: SuperAdmin-Bereich → Alle) |
| Kategorien der Verarbeitung | Schülerkartei (Stammdaten, Ausbildungsstand, Protokolle mit Unterschrift, Prüfungen, Fotos), Schüler-Portal und Chat, Kalender und Terminbuchung, Online-Anmeldung von Interessenten, amtlicher Ausbildungsnachweis, Abwesenheiten der Fahrlehrer |
| Betroffene | Fahrschüler, Fahrlehrer und Mitarbeitende, Interessenten (Online-Anmeldung) |
| Unterauftragsverarbeiter | Google Ireland Ltd. (Firebase: Hosting, Firestore und Storage in europe-west3/Frankfurt, Functions, Authentication, Cloud Messaging); IONOS SE (E-Mail-Versand an Fahrschüler, Deutschland) |
| Drittland | Firebase Authentication global (USA), abgesichert über EU-Standardvertragsklauseln. Alle anderen Daten in Frankfurt |
| TOM | Siehe AVV Anlage 1. Kurzfassung: Mandantentrennung per Sicherheitsregeln (automatisiert getestet vor jeder Veröffentlichung), TLS, Speicherort Frankfurt, tägliche (7 Tage) und wöchentliche (12 Wochen) Sicherungen, optionale App-Sperre mit PIN, Löschfristen, Papierkorb 90 Tage, minimierter Portal-Ausschnitt ohne Geburtsdatum und interne Notizen |
| Löschfristen | Zugangscodes 90 Tage nach Ablauf; Terminanfragen und Nachrichten 90 Tage; anonyme Portal-Sitzungen 60 Tage nach letzter Nutzung; nicht übernommene Online-Anmeldungen 180 Tage; gelöschte Schüler 90 Tage im Papierkorb; Hinweis an die Fahrschule bei archivierten Akten nach Ablauf der von ihr gewählten Aufbewahrungsfrist; alles bei Kontolöschung; Sicherungen bis 12 Wochen |

---

## Änderungsverlauf
| Datum | Änderung |
|---|---|
| 16.12.2026 | Erstfassung. EmailJS entfernt (alle Mails über IONOS); Sicherungen, Online-Anmeldung, Kontaktformular, App-Sperre und Aufbewahrungsfrist aufgenommen |
| 19.12.2026 | A7 Starthilfe per E-Mail aufgenommen; Beispielschülerin in neuen Konten (Teil B: wird vom Fahrlehrer gelöscht wie jeder Schüler) |
