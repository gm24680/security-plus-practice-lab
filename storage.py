"""Single private profile. Every write compares a revision inside a SQLite transaction."""
import datetime as dt
import json
import logging
import os
from pathlib import Path
import re
import secrets
import sqlite3
from contextlib import closing
import time

DATA = Path(os.getenv("LAB_DATA", Path(__file__).parent / "private"))
DB = DATA / "lab.sqlite3"
CAT = json.loads(Path(__file__).with_name("catalog.json").read_text())
QUESTIONS = set(CAT["questions"])
DOMAINS = list("12345")
OBJECTIVES = CAT["objectives"]
KINDS = CAT["topics"] + DOMAINS + OBJECTIVES + ["mixed", "exam", "missed"]
KINDS += [f"range-{a}-{b}" for a in OBJECTIVES for b in OBJECTIVES]


def check(ok):
    if not ok:
        raise ValueError("invalid progress")


def integer(x, low=0, high=10**13):
    check(type(x) is int and low <= x <= high)


def order(value):
    check(type(value) is list and sorted(value) == [0, 1, 2, 3])
    for i in value:
        integer(i)


def step(item):
    check(item["id"] in QUESTIONS)
    order(item["order"])
    check(type(item["graded"]) is bool)
    if item["graded"] or item["pick"] is not None:
        integer(item["pick"], 0, 3)


def validate(data):
    check(set(data) == {"practice", "exams"})
    p = data["practice"]
    check(p["version"] == 1 and p["page"] in
          ["practice", "progress", "missed", "flashcards", "quiz", "exams"])
    check(p["mode"] in ["light", "dark"] and p["layout"] in ["list", "grid"])
    check(p["filter"] in DOMAINS + ["all", "2.3"])
    check(p["rangeFrom"] in OBJECTIVES and p["rangeTo"] in OBJECTIVES)
    check(p["length"] in [10, 20, 40, 60, len(QUESTIONS)])
    f = p["flash"]
    check(f["domain"] in DOMAINS + ["all"] and f["scope"] in ["all", "range"])
    check(f["type"] in ["all", "acronym", "vocab"] and type(f["flipped"]) is bool)
    check(type(f["order"]) is list and set(f["order"]) <= set(CAT["cards"]))
    integer(f["index"], 0, max(0, len(f["order"]) - 1))
    for mapping, keys in [(f["known"], CAT["cards"]), (p["bookmarks"], QUESTIONS)]:
        check(all(k in keys and v is True for k, v in mapping.items()))
    for key, r in p["records"].items():
        check(key in QUESTIONS and type(r["miss"]) is bool)
        integer(r["count"], 1)
        integer(r["right"], 0, r["count"])
        integer(r["lastPick"], 0, 3)
        order(r["order"])
    session = p["session"]
    if session is None:
        check(p["page"] != "quiz")
    else:
        check(session["kind"] in KINDS and type(session["done"]) is bool)
        steps = session["steps"]
        check(type(steps) is list and len({x["id"] for x in steps}) == len(steps))
        integer(session["index"], 0, len(steps)-1)
        for x in steps:
            step(x)
    check(type(p["history"]) is list)
    for x in p["history"]:
        step(x)
        check(x["graded"] and x["kind"] in KINDS + ["legacy"])
        if x["at"] is not None:
            integer(x["at"])
    for day, seconds in p["days"].items():
        check(dt.date.fromisoformat(day).isoformat() == day)
        integer(seconds)
    check(set(data["exams"]) == set("ABC"))
    for exam in data["exams"].values():
        seen = set()
        check(type(exam["history"]) is list)
        for a in exam["history"] + ([] if exam["active"] is None else [exam["active"]]):
            integer(a["started"])
            integer(a["deadline"])
            check(a["deadline"] == a["started"] + 5400000)
            check(a["id"] == str(a["started"]) and a["id"] not in seen)
            seen.add(a["id"])
            integer(a["number"], 1, 90)
            for k, v in a["responses"].items():
                integer(int(k), 1, 90)
                check(type(v) is str and (len(v) <= 5000 if int(k) <= 5 else re.fullmatch("[A-H]{1,8}", v)))
            for k, v in a["flags"].items():
                integer(int(k), 1, 90)
                check(v is True)
            for k, v in a["grades"].items():
                integer(int(k), 1, 5)
                check(type(v) in (int, float) and v in (0, 0.5, 1))
            if a is exam["active"]:
                check(a["finished"] is None)
            else:
                integer(a["finished"])
                check(set(a["correct"]) == set(map(str, range(6, 91))))
                check(all(type(v) is bool for v in a["correct"].values()))


def init():
    DATA.mkdir(mode=0o700, parents=True, exist_ok=True)
    DATA.chmod(0o700)
    with closing(sqlite3.connect(DB)) as db, db:
        db.execute("CREATE TABLE IF NOT EXISTS state(rev TEXT, saved INTEGER, payload TEXT)")
        db.execute("CREATE TABLE IF NOT EXISTS book(id INTEGER PRIMARY KEY, pdf BLOB)")
        db.execute("INSERT INTO state SELECT ?,0,'null' WHERE NOT EXISTS(SELECT 1 FROM state)",
                   (secrets.token_hex(16),))


def backup():
    folder = DATA / "backups"
    folder.mkdir(mode=0o700, exist_ok=True)
    today = dt.datetime.now(dt.UTC).date()
    path = folder / f"{today}.sqlite3"
    if not path.exists():
        tmp = path.with_suffix(".tmp")
        with closing(sqlite3.connect(DB)) as src, closing(sqlite3.connect(tmp)) as dst:
            src.backup(dst)
            check(dst.execute("PRAGMA integrity_check").fetchone() == ("ok",))
        tmp.replace(path)
    for old in folder.glob("????-??-??.sqlite3"):
        if (today - dt.date.fromisoformat(old.stem)).days >= 30:
            old.unlink()


def schedule():
    while True:
        try:
            backup()
        except Exception:
            logging.exception("Backup failed")
        time.sleep(900)


def api(handler, write):
    path = handler.path
    if path not in ("/api/state", "/api/book"):
        return handler.reply(404)
    book = path == "/api/book"
    if write:
        check(handler.headers.get_content_type() == ("application/pdf" if book else "application/json"))
        size = int(handler.headers["Content-Length"])
        integer(size, 1, (64 if book else 16)*1024**2)
        body = handler.rfile.read(size)
        check(len(body) == size)
        if book:
            check(body.startswith(b"%PDF-") and b"%%EOF" in body[-2048:])
        else:
            data = json.loads(body)
            validate(data)
            body = json.dumps(data, allow_nan=False, separators=(",", ":"))
    with closing(sqlite3.connect(DB)) as db, db:
        if write:
            db.execute("BEGIN IMMEDIATE")
        else:
            db.execute("BEGIN")
        rev, saved = db.execute("SELECT rev,saved FROM state").fetchone()
        if write:
            if handler.headers.get("If-Match") != rev:
                return handler.reply(409)
            rev, saved = secrets.token_hex(16), int(time.time()*1000)
            db.execute("UPDATE state SET rev=?,saved=?", (rev, saved))
            if book:
                db.execute("INSERT OR REPLACE INTO book VALUES(1,?)", (body,))
            else:
                db.execute("UPDATE state SET payload=?", (body,))
            db.commit()
            result = b""
        elif book:
            row = db.execute("SELECT pdf FROM book").fetchone()
            if not row:
                return handler.reply(404)
            result = row[0]
        elif handler.headers.get("If-None-Match") == rev:
            return handler.reply(304)
        else:
            result = db.execute("SELECT payload FROM state").fetchone()[0].encode()
    handler.reply(200, result, "application/pdf" if book else "application/json", rev, saved)
