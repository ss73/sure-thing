#!/usr/bin/env python3
"""Rebuild questions.sqlite from schema.sql and staging/*.json.

Usage: python3 -I tools/build_db.py [--checked-at YYYY-MM-DD]
Run from the content/ folder. Every staging file must pass tools/validate.py first.
"""
import argparse
import datetime
import glob
import json
import os
import sqlite3
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DB = os.path.join(ROOT, "questions.sqlite")

LANGUAGES = [("en", "English"), ("sv", "Svenska")]
CATEGORIES = [  # id, prefix, en name, sv name
    ("geography", "geo", "Geography", "Geografi"),
    ("history", "his", "History", "Historia"),
    ("science", "sci", "Science and nature", "Vetenskap och natur"),
    ("sports", "spo", "Sports and leisure", "Sport och fritid"),
    ("arts", "art", "Arts and literature", "Konst och litteratur"),
    ("entertainment", "ent", "Film, TV and music", "Film, tv och musik"),
    ("food", "food", "Food and drink", "Mat och dryck"),
    ("technology", "tec", "Technology", "Teknik"),
]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--checked-at", default=datetime.date.today().isoformat())
    args = ap.parse_args()

    tmp = DB + ".tmp"
    if os.path.exists(tmp):
        os.remove(tmp)
    con = sqlite3.connect(tmp)
    con.execute("PRAGMA foreign_keys = ON")
    con.executescript(open(os.path.join(ROOT, "schema.sql"), encoding="utf-8").read())
    con.executemany("INSERT INTO language VALUES (?, ?)", LANGUAGES)
    for i, (cid, prefix, en, sv) in enumerate(CATEGORIES):
        con.execute("INSERT INTO category VALUES (?, ?, ?)", (cid, prefix, i))
        con.executemany("INSERT INTO category_text VALUES (?, ?, ?)", [(cid, "en", en), (cid, "sv", sv)])

    n = 0
    for path in sorted(glob.glob(os.path.join(ROOT, "staging", "*.json"))):
        if ".part" in os.path.basename(path):
            continue
        for q in json.load(open(path, encoding="utf-8")):
            ab = q.get("answer_bool")
            con.execute(
                """INSERT INTO question (id, category_id, type, difficulty, answer_index, answer_bool,
                   answer_num, reference_num, unit, scale, min, max, max_width, source_url,
                   origin, license, status, checked_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (q["id"], q["category"], q["type"], q["difficulty"], q.get("answer_index"),
                 None if ab is None else int(ab), q.get("answer_num"), q.get("reference_num"),
                 q.get("unit"), q.get("scale"), q.get("min"), q.get("max"), q.get("max_width"),
                 q["source_url"], q.get("origin", "original"), q.get("license", "own"),
                 q.get("status", "checked"), q.get("checked_at", args.checked_at)))
            for lang, _ in LANGUAGES:
                b = q[lang]
                con.execute("INSERT INTO question_text VALUES (?, ?, ?, ?, ?)",
                            (q["id"], lang, b["text"].strip(),
                             json.dumps(b["options"], ensure_ascii=False) if "options" in b else None,
                             b.get("explanation", "").strip() or None))
            n += 1
    con.commit()
    con.execute("VACUUM")
    con.close()
    os.replace(tmp, DB)
    print(f"Wrote {DB} with {n} questions")


if __name__ == "__main__":
    sys.exit(main())
