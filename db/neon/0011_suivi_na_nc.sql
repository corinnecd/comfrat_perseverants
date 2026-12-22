-- Suivi des NA et NC sur 90 jours. Uniquement de nouvelles tables : aucune table existante n'est modifiée.
-- Appliqué automatiquement au premier accès (db/schema.ts) ; fichier conservé comme référence.
CREATE TABLE IF NOT EXISTS suivi_files (
  person       TEXT PRIMARY KEY NOT NULL REFERENCES people (id) ON DELETE CASCADE,
  arrival      TEXT NOT NULL,
  pilier       TEXT,
  validated    TEXT,
  received_by  TEXT NOT NULL DEFAULT '',
  civility     TEXT NOT NULL DEFAULT '',
  maiden_name  TEXT NOT NULL DEFAULT '',
  address      TEXT NOT NULL DEFAULT '',
  country      TEXT NOT NULL DEFAULT '',
  born_again   TEXT NOT NULL DEFAULT '',
  bapteme      TEXT NOT NULL DEFAULT '',
  bapteme_date TEXT NOT NULL DEFAULT '',
  bapteme_icc  TEXT NOT NULL DEFAULT '',
  courses      TEXT NOT NULL DEFAULT '',
  created      TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS suivi_files_pilier ON suivi_files (pilier);
CREATE TABLE IF NOT EXISTS suivi_steps (
  person   TEXT NOT NULL REFERENCES people (id) ON DELETE CASCADE,
  step     TEXT NOT NULL,
  answers  TEXT NOT NULL,
  done_at  TEXT NOT NULL,
  done_by  TEXT NOT NULL,
  reported TEXT,
  PRIMARY KEY (person, step)
);
CREATE TABLE IF NOT EXISTS suivi_absences (
  person TEXT NOT NULL REFERENCES people (id) ON DELETE CASCADE,
  day    TEXT NOT NULL,
  author TEXT NOT NULL,
  time   TEXT NOT NULL,
  PRIMARY KEY (person, day)
);
CREATE TABLE IF NOT EXISTS suivi_piliers (
  name           TEXT PRIMARY KEY NOT NULL,
  email          TEXT NOT NULL DEFAULT '',
  phone          TEXT NOT NULL DEFAULT '',
  code_hash      TEXT,
  invite_hash    TEXT,
  invite_expires TEXT,
  attempts       INTEGER NOT NULL DEFAULT 0,
  attempts_from  TEXT,
  relanced       TEXT
);
CREATE TABLE IF NOT EXISTS suivi_sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  pilier     TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS suivi_reminders (
  person TEXT NOT NULL REFERENCES people (id) ON DELETE CASCADE,
  step   TEXT NOT NULL,
  kind   TEXT NOT NULL,
  day    TEXT NOT NULL,
  PRIMARY KEY (person, step, kind, day)
);
