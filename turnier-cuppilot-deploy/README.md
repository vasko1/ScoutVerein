# CupPilot für PHP

CupPilot verwaltet Turniere, Teams, Spielpläne, Tabellen, Ergebnisse, Titelbilder und Sponsoren. Wer zuschaut, kann veröffentlichte Turniere ohne Anmeldung nach Ort, PLZ, Name, Sportart und Status filtern. Die Anwendung zeigt Beispiele, bis jemand das erste Turnier veröffentlicht.

## Mehrsprachige Konten und Verwaltung

- Das Sprachmenü enthält 24 EU-Amtssprachen sowie Bosnisch, Albanisch, Serbisch, Montenegrinisch, Mazedonisch und Türkisch. Die gewählte Sprache wird im Browser und Konto gespeichert.
- Bei einer neuen Registrierung werden Benutzername, E-Mail, vollständiger Name und Adresse erfasst. Die Anmeldung wird erst nach Klick auf den E-Mail-Bestätigungslink aktiviert.
- Der erste Benutzer einer neuen Installation erhält die Administratorrolle. Bestehende Installationen erhalten beim Datenbank-Update die Rolle für das älteste Konto. Weitere Administratoren lassen sich nur im Adminbereich ernennen.
- Im Spielplan können mehrere kompatible, geplante Spiele gleichzeitig markiert und gestartet werden.
- Der Adminbereich zeigt Benutzer, Turniere und Zahlungen. Benutzer können gesperrt/aktiviert werden, Turniere veröffentlicht/privat gestellt oder gelöscht, und Abo-Pakete verwaltet werden.

## Turniermodi

- **Gruppen + Finale:** Gruppenspiele, danach K.-o.-Runde mit wählbarem Einstieg von Finale bis Achtelfinale.
- **Gruppen ohne Finale:** Jede Gruppe spielt „jeder gegen jeden“; die Gruppentabellen sind das Endergebnis.
- **Jeder gegen jeden (Liga):** Eine gemeinsame Tabelle ohne Ausscheiden.
- **Finalrunde (K.-o.):** Direkter K.-o.-Baum, optional mit Spiel um Platz 3.
- **Gewinner-/Verlierergruppe:** Zwei Vorrundengruppen; die obere Hälfte erreicht die Gewinnergruppe, die untere Hälfte die Verlierergruppe. Beide Gruppen spielen anschließend „jeder gegen jeden“.

Für **Gewinner-/Verlierergruppe** wird eine durch vier teilbare Teamzahl benötigt (4, 8, 12, …, 32).

## Installation auf einem Webserver

1. Entpacke das **gesamte ZIP** auf deinem Webspace. Behalte die Struktur der Ordner bei. Die Datei `index.php` liegt im Hauptordner und lädt Programmteile aus `app/` und `src/`.
2. Stelle den Zielordner als Webpfad bereit (z. B. `https://deine-domain.at/turnier/`). `index.php` ist bereits die Startdatei, URL-Umschreibungen sind nicht nötig.
3. Gib dem PHP-Prozess Schreibrechte auf `storage/` (empfohlen: 700). Falls dein Hosting einen externen privaten Pfad unterstützt, setze `CUPPILOT_DATA_DIR` auf diesen Pfad.
4. Öffne deine HTTPS-Adresse. Beim ersten Laden richtet CupPilot die SQLite-Datenbank und den Schlüssel ein. Lege unter **Anmelden → Konto erstellen** dein erstes Konto an.

**Voraussetzungen** sind PHP ab 8.2, SQLite3 mit SQLite ab 3.25, Sessions, OpenSSL, mbstring und GD mit JPEG und PNG. Aktiviere Datei-Uploads. Empfohlen sind mindestens 128 MB PHP-Speicher, 4 MB je Upload und 8 MB für POST-Daten. Erlaube GET, POST, PUT und DELETE an `index.php`. Verwende synchronisierte Serverzeit und einen aktuellen Browser mit JavaScript und Cookies.

### SMTP für Registrierung

Setze diese Variablen im Hosting-Panel oder in der PHP-/Apache-Konfiguration:

```text
CUPPILOT_PUBLIC_URL=https://deine-domain.at/turnier
CUPPILOT_SMTP_HOST=smtp.dein-hoster.at
CUPPILOT_SMTP_PORT=587
CUPPILOT_SMTP_ENCRYPTION=tls
CUPPILOT_SMTP_USER=mailbox@deine-domain.at
CUPPILOT_SMTP_PASSWORD=DEIN-SMTP-PASSWORT
CUPPILOT_SMTP_FROM=mailbox@deine-domain.at
```

Ohne funktionierende SMTP-Verbindung wird keine neue Registrierung angelegt. Niemals SMTP- oder PayPal-Passwörter in JavaScript oder das Repository schreiben.

### PayPal-Abos und Spenden

```text
CUPPILOT_PAYPAL_ENV=sandbox
CUPPILOT_PAYPAL_CLIENT_ID=DEINE-PAYPAL-CLIENT-ID
CUPPILOT_PAYPAL_SECRET=DEIN-PAYPAL-CLIENT-GEHEIMNIS
CUPPILOT_PAYPAL_WEBHOOK_ID=DEINE-PAYPAL-WEBHOOK-ID
```

Für den Live-Betrieb ist `CUPPILOT_PAYPAL_ENV=live` zu verwenden. Erstelle im PayPal-Dashboard ein wiederkehrendes Produkt/Plan und trage die PayPal-Plan-ID im Adminbereich beim Abo-Paket ein. Webhook-Ziel ist `https://deine-domain.at/turnier/index.php?api=payments%2Fwebhook`. Aktiviere mindestens Abonnementereignisse und erfolgreiche Zahlungserfassungen. Die serverseitige PayPal-Signaturprüfung lehnt ungültige Webhooks ab.

Das Paket kommt ohne Composer, Node-Server, Mailserver und externen KI-Schlüssel aus. Alle Schriften, Icons und der QR-Generator liegen lokal vor. Die PHP-Ausgabe hat eine eigene Benutzer- und Turnierdatenbank. Vorhandene Turniere aus einer früheren Ausgabe lassen sich einzeln über den JSON-Export und **Mein Konto → Sicherung importieren** übernehmen. Neue Kopien sind privat.

### Wenn dein Hoster den Webordner vorgibt

Bei einem festen Verzeichnis wie `public_html` lade den gesamten Ordner (inklusive `index.php`, `app/`, `src/`, `storage/`) in ein eigenes Unterverzeichnis, z. B. `public_html/turnier`. Die mitgelieferten `.htaccess`-Dateien sperren private Verzeichnisse auf Apache automatisch. Liegen private Daten in einem anderen Pfad, setze `CUPPILOT_DATA_DIR` auf diesen Pfad.

Bei einem Reverse Proxy darf `CUPPILOT_HTTPS=1` nur serverseitig gesetzt werden, wenn der vertrauenswürdige Proxy HTTPS erzwingt und der Ursprungsserver von außen nicht direkt erreichbar ist. Reiche den ursprünglichen Hostnamen und die vom Proxy verifizierte Client-IP an PHP durch. Setze bei Bedarf `CUPPILOT_DATA_DIR` auf einen absoluten privaten Speicherpfad. Schalte Caching für die Anwendung aus. Prüfe vor dem öffentlichen Betrieb die Hosting-Konfiguration, Datensicherung, Registrierungslimits und die für deinen Verein nötigen Datenschutzinformationen.

## Lokal ausprobieren

Öffne im Terminal den entpackten Ordner `CupPilot-PHP` und starte mit installiertem PHP die Vorschau.

```sh
php -S 127.0.0.1:8080
```

Öffne [CupPilot auf diesem Rechner](http://127.0.0.1:8080/index.php) und lass das Terminal geöffnet. Mit Strg+C beendest du die Vorschau. Der PHP-Entwicklungsserver ist für lokale Tests vorgesehen. Eine Verbindung ohne HTTPS akzeptiert die Anwendung nur über die lokale Loopback-Adresse. Ein lokaler Zuschauerlink funktioniert ausschließlich auf demselben Gerät.

## Anmelden und Zugang behalten

- Wähle **Anmelden → Konto erstellen**, einen Benutzernamen und ein langes, eindeutiges Passwort mit mindestens zwölf Zeichen.
- Scanne den QR-Code mit einer Authenticator-App. Alternativ kannst du den angezeigten Schlüssel eintippen. Gib den sechsstelligen App-Code ein. Erst damit wird das Konto angelegt.
- Speichere die acht einmaligen Ersatzcodes getrennt vom Passwort. Jeder Code funktioniert einmal anstelle des zweiten Faktors. Wenn du dich sofort erneut anmeldest, warte auf einen neuen App-Code.
- Bei Geräteverlust verwende nach dem Passwort **Stattdessen Ersatzcode nutzen** und dann innerhalb von zehn Minuten **Mein Konto → Authenticator neu einrichten**. Nach Bestätigung des neuen Geräts verfallen der alte Schlüssel, alte Ersatzcodes und weitere Anmeldungen.
- Das Passwort kannst du unter **Mein Konto** ändern. Es gibt keinen E-Mail-Versand und keine automatische Rücksetzung eines vergessenen Passworts. Ohne Passwort oder bei Verlust beider zweiten Faktoren ist keine selbstständige Wiederherstellung möglich.

Die App nutzt zeitbasierte Einmalcodes nach [RFC 6238](https://www.rfc-editor.org/rfc/rfc6238.html), einen lokalen QR-Generator und verschlüsselt die App-Schlüssel mit AES-256-GCM. Sie prüft bereits verbrauchte Codes, begrenzt Anmeldeversuche und schützt Schreibzugriffe mit einem Sitzungstoken. Passwörter werden über [PHP password_hash](https://www.php.net/manual/en/function.password-hash.php) mit Argon2id verarbeitet, sofern verfügbar. Andernfalls kommt bcrypt mit einem schlüsselgebundenen HMAC zum Einsatz. Sitzungen enden spätestens nach zwölf Stunden oder nach einer Stunde ohne schreibende Aktion. Hinweise zum Betrieb bieten die OWASP-Empfehlungen für [Mehrfaktor-Anmeldung](https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html) und [Datei-Uploads](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html).

## Das erste Turnier

1. Wähle **Turnier erstellen** oder **KI-Assistent**. Probiere etwa „8 Teams in 2 Gruppen, danach direkt ins Finale, 2 Plätze, 12 Minuten pro Spiel, 1050 Wien“. Ein lokales Modell erkennt den Modus. Regeln werten Angaben wie Zeiten, Teamzahl und Finalrunde aus. Prüfe den Vorschlag vor dem Speichern.
2. Trage Name, Datum, Startzeit und Spielzeiten ein. Für die Startseite sind Ort und vier- oder fünfstellige PLZ erforderlich. Deaktiviere **Auf der Startseite veröffentlichen**, wenn du zunächst privat planen möchtest.
3. Wähle **Gruppen + K.-o.**, die Gruppenzahl und **Start der Finalrunde**. Die Auswahl passt sich an die Teamzahl an. Wähle **Teams festlegen**, trage die Namen ein und speichere.
4. Öffne im Turnier das **Zahnrad → Titelbild und Sponsoren**. Lade ein breites Titelbild hoch oder behalte das Stadionmotiv. Mit **Standardbild** stellst du es wieder her. Pro Turnier sind bis zu zwölf Sponsoren mit Namen, optionalem Logo und optionalem HTTPS-Link möglich. Die Sponsoren erscheinen unter dem Titelbild, auch in der Zuschaueransicht. Verwende Bilder, für die du die Nutzungsrechte hast.
5. Klicke im Spielplan auf ein Spiel. Starte die Uhr, erfasse einen Zwischenstand oder speichere direkt das Ergebnis. Die Tabellen und die nächsten Paarungen werden automatisch berechnet. Bei einem K.-o.-Spiel muss das Ergebnis einen Sieger ergeben. Trage bei Bedarf den Endstand einschließlich Entscheidungsschießen ein.
6. Über **Teilen** erhältst du für ein veröffentlichtes Turnier einen Live-Link. Die Zuschaueransicht ruft etwa alle 14 Sekunden den aktuellen Stand ab. Eine heruntergeladene HTML-Zuschauerdatei zeigt den gespeicherten Stand.

### Beispiele für die Finalrunde

| Teams | Gruppen | Start der Finalrunde | Wer kommt weiter? |
| --- | --- | --- | --- |
| 8 | 2 | Direkt ins Finale | Die Gruppensieger A1 und B1 |
| 8 | 2 | Halbfinale | Die ersten zwei jeder Gruppe |
| 16 | 4 | Viertelfinale | Die ersten zwei jeder Gruppe |
| 24 | 4 | Achtelfinale | Die ersten vier jeder Gruppe |

Die übrigen Runden folgen automatisch bis zum Finale. Mit zwei Vierergruppen und direktem Finale gibt es zwölf Gruppenspiele und ein Finale. Aktivierst du **Spiel um Platz 3**, spielen zusätzlich A2 und B2 gegeneinander. Bei anderen Finalrunden spielen die Verlierer der Halbfinale um Platz drei. Bei einer Änderung des Formats können bisherige Ergebnisse nach Bestätigung zurückgesetzt werden. Sichere vorher den Stand.

Für Bilder sind JPG, PNG und WebP mit bis zu 16 MB möglich. Der Browser verkleinert sie vor dem Upload. PHP prüft und kodiert sie erneut. Die Anwendung begrenzt den Bildspeicher pro Konto auf 100 MiB.

## Datenbank, Sicherung und Updates

- Die leere SQLite-Vorlage liegt in `app/vorlage.sqlite`. `app/schema.sql` enthält die Tabellen und Indizes. CupPilot verwendet beim ersten Start eine private Kopie in `storage/cuppilot.sqlite`. Die Datenbank enthält Konten, Turniere, Spielstände, Sponsoren und Bilder. Die Vorlage enthält keine Anmeldedaten.
- **Sichere die Datenbank und die zugehörige Datei `storage/master.key` gemeinsam als zusammengehörigen Stand und bewahre beide geschützt auf.** Ohne den passenden Schlüssel können Authenticator-Daten der vorhandenen Konten nicht entschlüsselt werden. Ein Schlüssel wird nur bei einer neuen Installation angelegt.
- Verwende für laufende Instanzen eine konsistente SQLite-Sicherung, zum Beispiel `sqlite3 storage/cuppilot.sqlite ".backup '/privater/pfad/cuppilot.sqlite'"`. Alternativ stoppe alle Zugriffe und sichere das Datenbankverzeichnis samt vorhandenen WAL-Dateien und Schlüssel. Sitzungsdateien brauchst du beim Wiederherstellen nicht.
- Zur Wiederherstellung stoppe den Zugriff, stelle Datenbank und passenden Schlüssel in einem neuen privaten Speicherordner wieder her, kontrolliere Rechte und Datenbankintegrität und teste eine Anmeldung. Bei Updates bleibt dein Speicherordner erhalten. Veröffentliche weder diesen Ordner noch die Backups.
- Einzelne Turniere lassen sich über **Zahnrad → Sicherung herunterladen** exportieren. Die JSON-Datei enthält Teams, Spielstände, Sponsoren und eingebettete Bilder. Sie ersetzt keine Sicherung der Benutzerkonten.

## Tests für Entwickler

Die Testprogramme verwenden Testdaten. Für die folgenden Befehle werden zusätzlich Python 3 und Node.js benötigt. PHP muss im Suchpfad stehen, alternativ kann `PHP_BIN` auf das PHP-Programm zeigen.

```sh
python3 tests/integration.py
node tests/engine.cjs
node tests/rounds.cjs
node tests/data.cjs
node tests/ai.cjs
```

Die Lizenzen für Inter, Lucide und den QR-Generator findest du im Verzeichnis `src/`.
