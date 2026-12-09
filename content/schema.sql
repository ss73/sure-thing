-- Sure Thing question bank. Master copy of all questions; app bundles are exported from here.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS language (
  code TEXT PRIMARY KEY,            -- BCP 47, e.g. 'en', 'sv'
  name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS category (
  id     TEXT PRIMARY KEY,          -- e.g. 'geography'
  prefix TEXT NOT NULL UNIQUE,      -- id prefix of its questions, e.g. 'geo'
  sort   INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS category_text (
  category_id TEXT NOT NULL REFERENCES category(id),
  lang        TEXT NOT NULL REFERENCES language(code),
  name        TEXT NOT NULL,
  PRIMARY KEY (category_id, lang)
);

-- Language-neutral part of a question.
CREATE TABLE IF NOT EXISTS question (
  id            TEXT PRIMARY KEY,
  category_id   TEXT NOT NULL REFERENCES category(id),
  type          TEXT NOT NULL CHECK (type IN ('mc', 'tf', 'hl', 'ballpark')),
  difficulty    INTEGER NOT NULL CHECK (difficulty BETWEEN 1 AND 3),
  answer_index  INTEGER CHECK (answer_index BETWEEN 0 AND 3),   -- mc
  answer_bool   INTEGER CHECK (answer_bool IN (0, 1)),          -- tf
  answer_num    REAL,                                          -- hl, ballpark
  reference_num REAL,                                          -- hl
  unit          TEXT,                                          -- hl, ballpark
  scale         TEXT CHECK (scale IN ('linear', 'log')),       -- ballpark
  min           REAL,                                          -- ballpark slider
  max           REAL,
  max_width     REAL,                                          -- optional override of the width rule
  source_url    TEXT NOT NULL,                                 -- stored, never shown in the app
  origin        TEXT NOT NULL DEFAULT 'original',              -- 'original', 'player', ...
  license       TEXT NOT NULL DEFAULT 'own',                   -- 'own', or a licence id for content from elsewhere
  status        TEXT NOT NULL DEFAULT 'checked'
                CHECK (status IN ('draft', 'checked', 'approved', 'retired')),
  checked_at    TEXT,                                          -- ISO date of the last fact check
  CHECK ((type = 'mc') = (answer_index IS NOT NULL)),
  CHECK ((type = 'tf') = (answer_bool IS NOT NULL)),
  CHECK ((type IN ('hl', 'ballpark')) = (answer_num IS NOT NULL AND unit IS NOT NULL)),
  CHECK ((type = 'hl') = (reference_num IS NOT NULL)),
  CHECK ((type = 'ballpark') = (scale IS NOT NULL AND min IS NOT NULL AND max IS NOT NULL))
);

-- Wording per language. A question is playable in a language only if it has a row here.
CREATE TABLE IF NOT EXISTS question_text (
  question_id TEXT NOT NULL REFERENCES question(id) ON DELETE CASCADE,
  lang        TEXT NOT NULL REFERENCES language(code),
  text        TEXT NOT NULL,
  options     TEXT,                 -- JSON array of 4 strings, mc only, same order as answer_index
  explanation TEXT,
  PRIMARY KEY (question_id, lang)
);

CREATE INDEX IF NOT EXISTS question_by_category ON question (category_id, status, difficulty);
