"""HTTP-Integrationstests für CupPilot mit Python 3 und PHP ab 8.2.

    python3 tests/integration.py
    PHP_BIN=/pfad/zu/php python3 tests/integration.py

Die Tests verwenden eine temporäre Kopie des Backends mit eigener Datenbank,
eigenen Cookie-Speichern und generierten Testdaten. Kein externer Dienst nötig.
"""

import base64
import hashlib
import hmac
import json
import os
import secrets
import shutil
import socket
import struct
import subprocess
import tempfile
import time
import zlib
from contextlib import contextmanager
from copy import deepcopy
from http.cookiejar import CookieJar
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlencode, urlsplit
from urllib.request import HTTPCookieProcessor, ProxyHandler, Request, build_opener

ROOT = Path(__file__).resolve().parents[1]
PHP = os.getenv("PHP_BIN") or ROOT.parent / "runtime" / "php"
PNG = b"\x89PNG\r\n\x1a\n"


def check(ok, label):
    if not ok:
        raise AssertionError(label)


@contextmanager
def test_server():
    binary = shutil.which(str(PHP))
    if not binary and not os.getenv("PHP_BIN"):
        binary = shutil.which("php")
    if not binary:
        raise RuntimeError("PHP-CLI fehlt. Setze PHP_BIN auf die PHP-Datei.")
    with tempfile.TemporaryDirectory(prefix="cuppilot-test-") as tmp:
        base = Path(tmp)
        data, public = base / "data", base
        data.mkdir(mode=0o700)
        shutil.copyfile(ROOT / "index.php", public / "index.php")
        shutil.copytree(ROOT / "app", base / "app")
        mail = base / "mail"
        mail.mkdir(mode=0o700)
        # Die Kopie trennt auch einen möglichen Speicher-Fallback von der Installation.
        env = dict(os.environ, CUPPILOT_DATA_DIR=str(data), CUPPILOT_TEST_MAIL_DIR=str(mail), CUPPILOT_HTTPS="0", TMPDIR=tmp)
        env.pop("PHP_CLI_SERVER_WORKERS", None)
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            host, port = sock.getsockname()
        address = f"{host}:{port}"
        args = [str(Path(binary).resolve()), "-d", "display_errors=0", "-d",
                f"upload_tmp_dir={tmp}", "-S", address, "-t", str(public)]
        server = subprocess.Popen(args, cwd=base, env=env, stdin=subprocess.DEVNULL,
                                  stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            url = f"http://{address}"
            deadline = time.monotonic() + 10
            while server.poll() is None:
                try:
                    Client(url)
                    break
                except (URLError, ConnectionError):
                    if time.monotonic() >= deadline:
                        raise RuntimeError("PHP-Testserver antwortet nicht.") from None
                    time.sleep(0.05)
            check(server.poll() is None, "PHP-Testserver konnte nicht starten.")
            check((data / "cuppilot.sqlite").is_file() and (data / "master.key").is_file(),
                  "Temporärer Datenspeicher wurde nicht initialisiert.")
            yield url
        finally:
            if server.poll() is None:
                server.terminate()
                try:
                    server.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    server.kill()
                    server.wait()


class Client:
    """Ein eigener Browser-Kontext mit Cookies und aktuellem CSRF-Token."""

    def __init__(self, base):
        self.base, self.csrf = base, ""
        self.opener = build_opener(ProxyHandler({}), HTTPCookieProcessor(CookieJar()))
        check(self.call("session")["user"] is None and self.csrf, "Keine frische Sitzung")

    def call(self, endpoint, data=None, *, status=200, method=None, query=None, headers=None):
        method = method or ("GET" if data is None else "POST")
        route = "index.php?" + urlencode({"api": endpoint, **(query or {})})
        if endpoint.startswith("index.php?media="):
            route = endpoint
        opts = {"Origin": self.base, "X-CSRF-Token": self.csrf}
        if data is not None and not isinstance(data, bytes):
            opts["Content-Type"] = "application/json"
            data = json.dumps(data, ensure_ascii=False).encode()
        opts.update(headers or {})
        request = Request(self.base + "/" + route, data=data, method=method, headers=opts)
        try:
            response = self.opener.open(request, timeout=15)
        except HTTPError as exc:
            response = exc
        with response:
            # Fehlerausgaben enthalten weder die Anfrage noch die Serverantwort.
            label = f"{method} {endpoint.split('/')[0].split('?')[0]}"
            check(response.status == status, f"{label} erwartet HTTP {status}, erhielt {response.status}")
            content = response.read()
            mime = response.headers.get_content_type()
            if mime.startswith("image/"):
                return mime, content
            check(mime == "application/json", f"{label} erwartet JSON")
            payload = json.loads(content)
            if status >= 400:
                check(bool(payload.get("error")), f"{label} ohne Fehlerhinweis")
            self.csrf = payload.get("csrf", self.csrf)
            return payload

    def upload(self, kind, content, status=201):
        boundary = secrets.token_hex(18)
        parts = (f'--{boundary}\r\nContent-Disposition: form-data; name="kind"\r\n\r\n{kind}\r\n'
                 f'--{boundary}\r\nContent-Disposition: form-data; name="image"; filename="test.png"\r\n'
                 'Content-Type: image/png\r\n\r\n')
        body = parts.encode() + content + f"\r\n--{boundary}--\r\n".encode()
        reply = self.call("media", body, status=status,
                          headers={"Content-Type": "multipart/form-data; boundary=" + boundary})
        return reply.get("path")

    def verify(self, code, status=200):
        return self.call("auth/verify", {"code": code}, status=status)

    def update(self, item, status=200):
        reply = self.call("cups/" + item["id"], {"item": item}, method="PUT", status=status)
        if status == 200:
            check(reply["mine"] and reply["item"]["rev"] == item["rev"] + 1, "Revision nach Änderung")
            return reply["item"]

    def delete(self, item, status=200):
        reply = self.call("cups/" + item["id"], {"rev": item["rev"]}, method="DELETE", status=status)
        if status == 200:
            check(reply.get("ok"), "Bestätigung nach Löschen")

    def ids(self, endpoint="cups", **filters):
        payload = self.call(endpoint, query=filters)
        check(len(payload["items"]) == payload["total"], "Trefferzahl")
        return {entry["id"] for entry in payload["items"]}


def totp(setup, step):
    digest = hmac.new(base64.b32decode(setup), struct.pack(">Q", step), hashlib.sha1).digest()
    n = struct.unpack_from(">I", digest, digest[-1] & 15)[0] & 0x7fffffff
    return f"{n % 1000000:06d}"


def register(client, login):
    original = client.csrf
    config = client.call("auth/register", login)
    uri = urlsplit(config["uri"])
    check(uri.scheme == "otpauth" and uri.netloc == "totp"
          and parse_qs(uri.query)["secret"] == [config["setup"]], "TOTP-Einrichtung")
    client.call("mine", status=401)
    client.verify("ungültig", 422)
    step = int(time.time()) // 30
    code = totp(config["setup"], step)
    result = client.verify(code)
    email_required = bool(result.get("emailPending"))
    if email_required:
        check(client.csrf != original and result["email"] == login["email"], "E-Mail-Registrierung")
    else:
        check(client.csrf != original and result["user"]["name"] == login["name"], "Direkte Registrierung")
    check(len(set(result["codes"])) == 8, "Ersatzcodes")
    if email_required:
        confirmed = client.call("auth/email", {"token": result["verificationToken"]})
        check(confirmed["verified"] and confirmed["user"]["name"] == login["name"], "E-Mail bestätigt und Konto angemeldet")
    return config["setup"], step, code, result["codes"][0]


def accounts(url):
    login = {"name": "TestÄpfel", "password": secrets.token_hex(18), "email": "test@example.test",
             "fullName": "Test Benutzer", "street": "Teststraße 1", "postalCode": "1010",
             "city": "Wien", "country": "Österreich", "locale": "de"}
    owner, other, guest = (Client(url) for _ in range(3))
    guest.call("auth/register", login, status=403, headers={"X-CSRF-Token": ""})
    guest.call("auth/login", login, status=403, headers={"Origin": "https://example.invalid"})
    guest.call("auth/register", {**login, "password": "kurz"}, status=400)
    setup, step, used, backup = register(owner, login)
    login["name"] = login["name"].lower()
    guest.call("auth/register", login, status=409)
    guest.call("auth/login", {**login, "password": secrets.token_hex(16)}, status=422)
    second = Client(url)
    check(second.call("auth/login", login) == {"challenge": True}, "Passwort vor TOTP")
    second.call("mine", status=401)
    second.verify(used, 422)
    # Der Server toleriert einen Zeitschritt in beide Richtungen.
    current = max(int(time.time()) // 30, step + 1)
    while totp(setup, current) == used:
        time.sleep(1)
        current = int(time.time()) // 30 + 1
    check(second.verify(totp(setup, current))["recovered"] is False, "Login per TOTP")
    second.verify(used, 410)
    second.call("auth/logout", {})
    second.call("mine", status=401)
    second.call("auth/login", login)
    check(second.verify(backup)["recovered"] is True, "Anmeldung mit Ersatzcode")
    guest.call("auth/login", login)
    guest.verify(backup, 422)
    guest.call("mine", status=401)
    newpass = secrets.token_hex(20)
    second.call("auth/password", {"password": login["password"], "next": newpass})
    check(owner.call("session")["user"] is None, "Alte Sitzung nach Passwortwechsel")
    second.call("auth/replace", {"password": login["password"]}, status=422)
    config = second.call("auth/replace", {"password": newpass})
    check(setup != config["setup"], "Neuer Schlüssel nach Gerätewechsel")
    replacement = second.verify(totp(config["setup"], int(time.time()) // 30))
    check(len(set(replacement["codes"])) == 8, "Neue Ersatzcodes")
    second.call("auth/logout", {})
    second.call("auth/login", login, status=422)
    second.call("auth/login", {**login, "password": newpass})
    check(second.verify(replacement["codes"][0])["recovered"], "Ersatzcode nach Gerätewechsel")
    register(other, {"name": "TestBirnen", "password": secrets.token_hex(18), "email": "other@example.test",
                     "fullName": "Andere Benutzerin", "street": "Testweg 2", "postalCode": "1020",
                     "city": "Wien", "country": "Österreich", "locale": "de"})
    check(guest.call("session")["user"] is None, "Isolation der Gastsitzung")
    return second, other, guest


def png(width=8):
    def chunk(tag, content):
        return struct.pack(">I", len(content)) + tag + content + struct.pack(">I", zlib.crc32(tag + content))
    header = struct.pack(">IIBBBBB", width, 4, 8, 2, 0, 0, 0)
    pixels = (b"\x00" + b"\x80\x32\x65" * width) * 4
    return PNG + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(pixels)) + chunk(b"IEND", b"")


def tournament(count=8, mode="groups", groups=2, size=4):
    if mode == "groups":
        pool = count // groups
        matches = groups * pool * (pool - 1) // 2 + size  # inkl. Spiel um Platz 3
    else:
        matches = count if mode == "ko" else count * (count - 1) // 2
    games = [dict(status=0, score=[0, 0], elapsed=0, start=0) for _ in range(matches)]
    return dict(name="Frühlingscup", city="St. Pölten", zip="3100", place="Stadion", date="2028-05-04",
                time="10:00", sport="Fußball", mode=mode, count=count, fields=2, duration=12, pause=3,
                groups=groups, bronze=True, knockoutSize=size, published=False,
                teams=[f"Team {i+1}" for i in range(count)], badges=[-1] * count, games=games)


def formats(owner):
    for mode, count, groups, size, first in [
        ("league", 5, 2, 0, 0), ("ko", 7, 2, 0, 8),
        ("groups", 8, 2, 2, 2), ("groups", 8, 2, 8, 8), ("groups", 16, 4, 16, 16),
    ]:
        item = tournament(count, mode, groups, size)
        cup = owner.call("cups", {"item": item}, status=201)["item"]
        rounds = [g["round"] for g in cup["games"] if g["round"]]
        check(max((r for r in rounds if r != 3), default=0) == first, "Start der Finalrunde")
        if rounds:
            check(rounds[-2:] == [3, 2], "Spiel um Platz 3 und Finale")
        for game in cup["games"]:
            game.update(status=2, score=[2, 1])
        owner.delete(owner.update(cup))
    check(not owner.ids("mine"), "Testturniere entfernt")


def tournament_flow(owner, other, guest):
    guest.upload("logo", png(), 401)
    owner.upload("logo", b"kein PNG", 422)
    owner.upload("logo", png(521), 422)
    banner, logo = owner.upload("header", png()), owner.upload("logo", png())
    assets = [(banner, "image/jpeg", b"\xff\xd8"), (logo, "image/png", PNG)]

    def visible(viewer):
        for path, mime, magic in assets:
            actual, content = viewer.call(path)
            check(actual == mime and content.startswith(magic), "Bildformat")

    def hidden(viewer):
        for path, _, _ in assets:
            viewer.call(path, status=404)

    visible(owner)
    hidden(other)
    hidden(guest)
    sponsor = dict(name="Bäckerei", url="https://example.org/", logo=logo)
    draft = dict(tournament(), header=banner, sponsors=[sponsor, {"name": "Verein", "url": "", "logo": ""}])
    guest.call("cups", {"item": draft}, status=401)
    for patch, status in [({"header": logo}, 422), ({"sponsors": [dict(sponsor, logo=banner)]}, 422),
                          ({"sponsors": [dict(sponsor, url="http://example.org")]}, 400),
                          ({"published": True, "zip": "22"}, 422), ({"published": True, "city": ""}, 422),
                          ({"knockoutSize": 16}, 422)]:
        owner.call("cups", {"item": {**draft, **patch}}, status=status)
    created = owner.call("cups", {"item": draft}, status=201)
    item = created["item"]
    cid = item["id"]
    route = "cups/" + cid
    check(created["mine"] and item["rev"] == 1 and item["sponsors"] == draft["sponsors"]
          and item["header"] == banner, "Private Turnierdaten")
    check(owner.ids("mine") == {cid} and not other.ids("mine") and not guest.ids(), "Private Listen")
    for viewer in (guest, other):
        viewer.call(route, status=404)
        hidden(viewer)
    item = owner.update(dict(item, published=True))
    for viewer in (guest, other):
        check(viewer.call(route) == {"item": item, "mine": False}, "Öffentliche Leserechte")
        visible(viewer)
    guest.update(item, 401)
    other.update(item, 404)
    other.delete(item, 404)
    for patch in ({"header": banner}, {"sponsors": [sponsor]}):
        other.call("cups", {"item": dict(tournament(), **patch)}, status=422)

    another = dict(tournament(), city="Dresden", zip="01067", name="Elbcup", published=True)
    extra = other.call("cups", {"item": another}, status=201)["item"]
    check(guest.ids() == {cid, extra["id"]} and other.ids("mine") == {extra["id"]}, "Turnierlisten")
    check(guest.ids(zip="01") == {extra["id"]} and guest.ids(zip="3100") == {cid}, "PLZ-Suche")
    check(guest.ids(city="pOeLTEN", zip="31", q="frueh", state="planned", sport="Fußball") == {cid},
          "Kombinierte Orts-, Status- und Namenssuche")
    check(not guest.ids(city="Dresden", zip="31"), "Ortsfilter und PLZ müssen zusammenpassen")
    guest.call("cups", query={"zip": "31a"}, status=400)
    other.delete(extra)

    stale = deepcopy(item)
    games = item["games"]
    check([(g["a"], g["b"]) for g in games[-4:]] ==
          [("A1", "B2"), ("B1", "A2"), ("L12", "L13"), ("W12", "W13")], "Halbfinalzuordnung")
    games[12].update(status=1)
    owner.update(item, 422)
    games[12].update(status=0)
    games[0].update(status=1, score=[1, 0], start=int(time.time()*1000))
    games[2].update(status=1)
    owner.update(item, 422)
    games[2].update(status=0)
    item = owner.update(item)
    owner.update(stale, 409)
    owner.delete(stale, 409)
    check(guest.ids(state="live") == {cid} and guest.call(route)["item"] == item, "Live-Spielstand")
    for game in item["games"][:12]:
        game.update(status=2, score=[1, 1])
    item = owner.update(item)
    check(guest.ids(state="break") == {cid}, "Pause nach Vorrunde")
    item["games"][12].update(status=2, score=[2, 2])
    owner.update(item, 422)
    for game in item["games"][12:]:
        game.update(status=2, score=[3, 2])
    item = owner.update(item)
    check(guest.ids(state="done") == {cid}, "Abgeschlossenes Turnier")
    item = owner.update(dict(item, published=False, name="Herbstcup", sponsors=[sponsor]))
    check(owner.call(route)["item"] == item and not guest.ids(), "Rücknahme der Veröffentlichung")
    hidden(guest)
    hidden(other)
    visible(owner)
    guest.call(route, status=404)
    owner.delete(item)
    owner.call(route, status=404)
    hidden(owner)
    check(not owner.ids("mine") and not guest.ids(), "Löschen")


if __name__ == "__main__":
    with test_server() as base_url:
        organizer, competitor, visitor = accounts(base_url)
        print("OK  Registrierung, CSRF, TOTP, Wiedergabeschutz, Ersatzcodes und Sitzungen")
        formats(organizer)
        print("OK  Liga, K.-o., Gruppen und Finalrunden mit 2 bis 16 Teams")
        tournament_flow(organizer, competitor, visitor)
        print("OK  Bilder, Sponsoren, Rechte, Suche, Spielstände, Revisionen und Löschen")
