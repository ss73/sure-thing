# Sure Thing question bank

Questions are written and edited in `staging/<category>.json`. These files are kept permanently: edit a question there, then rebuild. `questions.sqlite` is built from them and can be deleted and rebuilt at any time. The app never reads the database directly: small JSON bundles are exported from it at build time.

| Path | What it is |
| --- | --- |
| `AUTHORING.md` | Rules and JSON format for writing questions |
| `schema.sql` | Database schema |
| `REVIEW.md` | Questions flagged for a human fact-check |
| `staging/<category>.json` | The questions, one file per category. Edit here; never deleted by the build. |
| `questions.sqlite` | Built from `staging/`; don't edit it by hand |
| `dist/questions/` | Exported app bundles: `manifest.json`, `core/<category>.json`, `<lang>/<category>.json` |

## Commands (run from this folder)

```
python3 -I tools/validate.py staging/*.json   # format and consistency checks
python3 -I tools/build_db.py                  # staging/*.json -> questions.sqlite
python3 -I tools/check_sources.py             # every Wikipedia source link exists
python3 -I tools/export_bundles.py            # questions.sqlite -> dist/questions/
```

Source links are kept in the database for fact-checking and are not exported to the app.

All questions here are written for Sure Thing in original wording (`origin = original`, `license = own`). Facts were checked against the linked Wikipedia article.
