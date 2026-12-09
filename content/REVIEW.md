# Questions to review by hand

All 894 questions passed `validate.py`, and every `source_url` points to an existing Wikipedia article (checked 2026-12-09). The facts were checked against Wikipedia by the AI agents that wrote them. The questions below are the ones they were least sure about. A person should look at each, then edit `staging/<category>.json` and rebuild.

General notes:

- **History:** Swedish names and terms were not checked against sv.wikipedia.
- **Food and drink:** facts were checked through a page-summarising tool rather than the raw article text, so the checks are less direct than in other categories.

| ID | Question | Why it's flagged |
| --- | --- | --- |
| tec-076 | Drais's 1817 running machine, "the earliest bicycle" | Depends on what counts as a bicycle |
| tec-100 | Hedy Lamarr's invention | Explanation says frequency hopping "fed into" later wireless tech: loose wording |
| tec-106 | First traffic light (1868, London) | "First" follows Wikipedia's framing |
| tec-107 | Fax invented before the telephone | Treats Bain's 1843 printing telegraph as the first fax |
| spo-057 | Kubb World Championship | Wikipedia calls the Viking origin a myth; the explanation says so |
| art-083 | Petronas Towers height | Height confirmed; the "tallest building 1998–2004" claim is disputed in a footnote |
| art-095 | Seats in the theatre of Epidaurus | Wikipedia gives 13,000–14,000; the answer uses 14,000 |
| ent-005 | Avicii's real name | Wrong options are Axwell's and Robyn's real names; unchecked |
| ent-019 | Freddie Mercury's birthplace | Explanation's boarding school in India is unchecked |
| ent-022 | Game of Thrones episode count | Episode counts of the last two seasons (7 and 6) unchecked |
| ent-084 | ABBA's "Dancing Queen" at the royal wedding gala | Wikipedia line carries "citation needed" |
| ent-105 | Måns Zelmerlöw, Eurovision 2015 | Explanation says Vienna hosted the 2015 contest; unchecked |
| food-019 | Origin of the word "ketchup" | Worded as "one leading theory" |
| food-024 | The king who died after eating semlor | Worded as "is said to" |
| food-032 | Oldest known winery (Areni, Armenia) | Age given as "about 6,000 years" |
| food-103 | Oldest evidence of bread, about 14,500 years | Wikipedia's text says 14,500; its citation says 14,400 |
| geo-018 | Russia's time zones | Answer tied to "today" |
| geo-040 | African UN members | Answer tied to 2024 |
| geo-106 | Death Valley heat record (1913) | Record is disputed but still official; the question says "official" |
| geo-108 | Mauna Kea taller than Everest from its base | Wikipedia: "some authorities" say so |
| his-053 | Length of the Anglo-Zanzibar War | Wikipedia gives 38–45 minutes; answer uses 38 |
| his-068 | Length of the Winter War, 105 days | Counted from start and end dates |
| his-072 | Chernobyl detected at Forsmark | "First sign" is the agent's wording |
| his-109 | Mongol Empire area | Estimates vary; uses the infobox figure |
| sci-015 | Red blood cell lifespan | Wikipedia says 100–120 days; answer uses 115 |
| sci-023 | Koala fingerprints | Rests on one study cited on Wikipedia |
| sci-025 | Greenland shark lifespan | Age estimate is very wide (272–510 years) |
| sci-088 | Arrhenius and CO₂ | Question avoids the 1896 date and "doubled CO₂", which couldn't be confirmed |
| sci-103 | High Coast land uplift | English Wikipedia says about 300 m; Swedish sources often say 286 m |
