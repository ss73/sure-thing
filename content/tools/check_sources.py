#!/usr/bin/env python3
"""Check that every Wikipedia source_url in questions.sqlite points to an existing article.

Usage: python3 -I tools/check_sources.py   (run from content/; needs curl and internet)
Non-Wikipedia URLs are listed for manual checking.
"""
import json
import os
import sqlite3
import subprocess
import sys
import time
import urllib.parse
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UA = "SureThingQuizBuilder/0.1"


def query(host, titles, tries=8):
    url = (f"https://{host}/w/api.php?action=query&format=json&redirects=1&titles="
           + urllib.parse.quote("|".join(titles)))
    wait = 30
    for attempt in range(tries):
        res = subprocess.run(["curl", "-s", "-A", UA, "-w", "\n%{http_code}", url],
                             capture_output=True, text=True, check=True).stdout
        body, _, code = res.rpartition("\n")
        if code == "200":
            time.sleep(2)  # stay well under Wikipedia's rate limit
            return json.loads(body)["query"]
        print(f"  {host} answered HTTP {code}; retrying in {wait} s", file=sys.stderr)
        time.sleep(wait)
        wait = min(wait * 2, 300)
    raise SystemExit(f"Gave up: {host} kept refusing requests (last HTTP {code}). Try again later.")


def main():
    con = sqlite3.connect(os.path.join(ROOT, "questions.sqlite"))
    by_host = defaultdict(lambda: defaultdict(list))
    other = []
    for qid, url in con.execute("SELECT id, source_url FROM question ORDER BY id"):
        p = urllib.parse.urlparse(url)
        if p.netloc.endswith("wikipedia.org") and p.path.startswith("/wiki/"):
            title = urllib.parse.unquote(p.path[len("/wiki/"):]).split("#")[0].replace("_", " ")
            by_host[p.netloc][title].append(qid)
        else:
            other.append((qid, url))
    missing = []
    for host, titles in by_host.items():
        names = sorted(titles)
        for i in range(0, len(names), 50):
            q = query(host, names[i:i + 50])
            norm = {n["from"]: n["to"] for n in q.get("normalized", [])}
            for page in q["pages"].values():
                if "missing" in page or "invalid" in page:
                    title = page.get("title", "")
                    orig = next((k for k, v in norm.items() if v == title), title)
                    missing.append((host, orig, titles.get(orig, titles.get(title, []))))
    total = sum(len(t) for t in by_host.values())
    print(f"Checked {total} distinct Wikipedia articles; {len(missing)} missing")
    for host, title, ids in missing:
        print(f"  MISSING {host} {title!r} used by {', '.join(ids)}")
    if other:
        print(f"{len(other)} non-Wikipedia sources to check by hand:")
        for qid, url in other:
            print(f"  {qid} {url}")
    return 1 if missing else 0


if __name__ == "__main__":
    sys.exit(main())
