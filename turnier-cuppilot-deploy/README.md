# CupPilot (vereinfacht, MySQL + Installer)

Dieses Projekt ist auf **MySQL** umgestellt und nutzt eine **Installationsseite**.  
Anmeldung erfolgt mit **Benutzername + Passwort**. Neue Konten werden über **E-Mail-Bestätigungslink** aktiviert. **Kein 2FA**.

## Voraussetzungen

- PHP 8.2+
- PHP-Erweiterungen: `pdo_mysql`, `openssl`, `mbstring`, `gd`, `session`
- MySQL/MariaDB

## Installation

1. Kompletten Projektordner auf den Server hochladen.
2. `storage/` muss für PHP beschreibbar sein.
3. Im Browser `https://deine-domain/.../index.php` öffnen.
4. Der Installer erscheint automatisch.
5. Dort eingeben:
   - MySQL Host, Port, Datenbankname, Benutzer, Passwort
   - Öffentliche URL (optional)
   - SMTP-Daten (für E-Mail-Bestätigungslink)
   - optional PayPal-Daten
6. Auf **Installation starten** klicken.

Danach startet die App direkt.  
Das erste registrierte Konto wird automatisch **Admin**.

## Wichtige Hinweise

- Installer speichert die Konfiguration in `storage/install-config.php`.
- Ohne funktionierende SMTP-Daten ist Registrierung gesperrt.
- Für PayPal muss zusätzlich Webhook in PayPal eingerichtet werden.
