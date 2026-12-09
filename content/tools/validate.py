#!/usr/bin/env python3
"""Validate Sure Thing question files (staging/<category>.json). Usage: validate.py FILE [FILE...]"""
import json
import sys
from collections import Counter

CATEGORIES = {"geography": "geo", "history": "his", "science": "sci", "sports": "spo",
              "arts": "art", "entertainment": "ent", "food": "food", "technology": "tec"}
TYPES = {"mc", "tf", "hl", "ballpark"}
UNITS = {"km", "m", "cm", "km2", "kg", "tonnes", "year", "years", "people", "celsius", "percent",
         "count", "minutes", "hours", "days", "kmh", "ms", "usd"}
LANGS = ("en", "sv")


def check(q, seen_ids, seen_text):
    e = []
    qid = q.get("id", "?")
    cat = q.get("category")
    if cat not in CATEGORIES:
        e.append(f"bad category {cat!r}")
    elif not str(qid).startswith(CATEGORIES[cat] + "-"):
        e.append(f"id must start with {CATEGORIES[cat]}-")
    if qid in seen_ids:
        e.append("duplicate id")
    seen_ids.add(qid)
    t = q.get("type")
    if t not in TYPES:
        e.append(f"bad type {t!r}")
    if q.get("difficulty") not in (1, 2, 3):
        e.append("difficulty must be 1, 2 or 3")
    src = q.get("source_url", "")
    if not str(src).startswith("https://"):
        e.append("source_url must be an https URL")
    for lang in LANGS:
        block = q.get(lang)
        if not isinstance(block, dict):
            e.append(f"missing {lang} block")
            continue
        for f in ("text", "explanation"):
            if not isinstance(block.get(f), str) or len(block[f].strip()) < 5:
                e.append(f"{lang}.{f} missing or too short")
        if t == "mc":
            opts = block.get("options")
            if not (isinstance(opts, list) and len(opts) == 4 and all(isinstance(o, str) and o.strip() for o in opts)):
                e.append(f"{lang}.options must be 4 non-empty strings")
            elif len(set(o.strip().lower() for o in opts)) != 4:
                e.append(f"{lang}.options has duplicates")
        elif "options" in block:
            e.append(f"{lang}.options only allowed for mc")
    key = q.get("en", {}).get("text", "").strip().lower()
    if key and key in seen_text:
        e.append("duplicate English question text")
    seen_text.add(key)
    if t == "mc" and q.get("answer_index") not in (0, 1, 2, 3):
        e.append("mc needs answer_index 0-3")
    if t == "tf" and not isinstance(q.get("answer_bool"), bool):
        e.append("tf needs answer_bool true/false")
    if t in ("hl", "ballpark"):
        a = q.get("answer_num")
        if not isinstance(a, (int, float)) or isinstance(a, bool):
            e.append("needs numeric answer_num")
            a = None
        if q.get("unit") not in UNITS:
            e.append(f"unit must be one of {sorted(UNITS)}")
        if t == "hl":
            r = q.get("reference_num")
            if not isinstance(r, (int, float)) or isinstance(r, bool):
                e.append("hl needs numeric reference_num")
            elif a is not None and q.get("unit") == "year":
                if abs(r - a) < 3:
                    e.append("reference year must be at least 3 years from the answer")
            elif a is not None and abs(r - a) <= 0.05 * abs(a):
                e.append("reference_num within 5% of answer_num")
        else:
            s, lo, hi = q.get("scale"), q.get("min"), q.get("max")
            if s not in ("linear", "log"):
                e.append("ballpark needs scale linear|log")
            if not all(isinstance(x, (int, float)) and not isinstance(x, bool) for x in (lo, hi)):
                e.append("ballpark needs numeric min and max")
            elif a is not None:
                if not lo < a < hi:
                    e.append("answer_num must be strictly inside min..max")
                if s == "log" and lo <= 0:
                    e.append("log scale needs min > 0")
                if q.get("unit") == "year" and s != "linear":
                    e.append("years must use linear scale")
    for f in ("answer_index", "answer_bool"):
        if f in q and not ((f == "answer_index" and t == "mc") or (f == "answer_bool" and t == "tf")):
            e.append(f"{f} not allowed for type {t}")
    return [f"{qid}: {x}" for x in e]


def main(paths):
    total_err = 0
    for p in paths:
        try:
            data = json.load(open(p, encoding="utf-8"))
        except Exception as ex:  # noqa: BLE001
            print(f"{p}: cannot parse JSON: {ex}")
            total_err += 1
            continue
        if not isinstance(data, list):
            print(f"{p}: top level must be a JSON array")
            total_err += 1
            continue
        seen_ids, seen_text, errs = set(), set(), []
        for q in data:
            errs += check(q, seen_ids, seen_text)
        types = Counter(q.get("type") for q in data)
        diff = Counter(q.get("difficulty") for q in data)
        print(f"{p}: {len(data)} questions | types {dict(types)} | difficulty {dict(sorted(diff.items(), key=str))} | {len(errs)} errors")
        for x in errs:
            print("  " + x)
        total_err += len(errs)
    sys.exit(1 if total_err else 0)


if __name__ == "__main__":
    main(sys.argv[1:])
