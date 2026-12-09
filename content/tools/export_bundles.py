#!/usr/bin/env python3
"""Export app bundles from questions.sqlite into dist/questions/.

Layout (matches the spec):
  dist/questions/manifest.json            categories, languages, counts, content version
  dist/questions/core/<category>.json     language-neutral records (no source URLs)
  dist/questions/<lang>/<category>.json   wording by question id

Usage: python3 -I tools/export_bundles.py [--out DIR] [--status checked,approved]
"""
import argparse
import hashlib
import json
import os
import sqlite3

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CORE_FIELDS = ["id", "type", "difficulty", "answer_index", "answer_bool", "answer_num",
               "reference_num", "unit", "scale", "min", "max", "max_width"]


def dump(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    data = json.dumps(obj, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(data)
    return data


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=os.path.join(ROOT, "dist", "questions"))
    ap.add_argument("--status", default="checked,approved")
    args = ap.parse_args()
    statuses = tuple(args.status.split(","))

    con = sqlite3.connect(os.path.join(ROOT, "questions.sqlite"))
    con.row_factory = sqlite3.Row
    langs = [r["code"] for r in con.execute("SELECT code FROM language ORDER BY code")]
    digest = hashlib.sha256()
    manifest = {"languages": langs, "categories": []}
    marks = ",".join("?" * len(statuses))
    for cat in con.execute("SELECT id FROM category ORDER BY sort"):
        cid = cat["id"]
        rows = con.execute(f"SELECT * FROM question WHERE category_id = ? AND status IN ({marks}) ORDER BY id",
                           (cid, *statuses)).fetchall()
        core = []
        for r in rows:
            rec = {k: r[k] for k in CORE_FIELDS if r[k] is not None}
            if "answer_bool" in rec:
                rec["answer_bool"] = bool(rec["answer_bool"])
            core.append(rec)
        digest.update(dump(os.path.join(args.out, "core", f"{cid}.json"), core).encode())
        names, counts = {}, {}
        for lang in langs:
            names[lang] = con.execute("SELECT name FROM category_text WHERE category_id=? AND lang=?",
                                      (cid, lang)).fetchone()[0]
            texts = {}
            for t in con.execute(
                    f"""SELECT t.* FROM question_text t JOIN question q ON q.id = t.question_id
                        WHERE q.category_id = ? AND t.lang = ? AND q.status IN ({marks})""",
                    (cid, lang, *statuses)):
                rec = {"text": t["text"]}
                if t["options"]:
                    rec["options"] = json.loads(t["options"])
                if t["explanation"]:
                    rec["explanation"] = t["explanation"]
                texts[t["question_id"]] = rec
            counts[lang] = len(texts)
            digest.update(dump(os.path.join(args.out, lang, f"{cid}.json"), texts).encode())
        manifest["categories"].append({"id": cid, "name": names, "questions": len(core), "byLanguage": counts})
    manifest["version"] = digest.hexdigest()[:12]
    dump(os.path.join(args.out, "manifest.json"), manifest)
    total = sum(c["questions"] for c in manifest["categories"])
    print(f"Exported {total} questions in {len(manifest['categories'])} categories to {args.out} (version {manifest['version']})")


if __name__ == "__main__":
    main()
