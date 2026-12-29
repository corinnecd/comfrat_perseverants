-- Présence au culte, chaque dimanche, avec ou sans Com'Frat. source : « soi » (la personne) ou « pilier ».
CREATE TABLE IF NOT EXISTS culte (
  person  TEXT NOT NULL REFERENCES people (id) ON DELETE CASCADE,
  day     TEXT NOT NULL,
  present INTEGER NOT NULL DEFAULT 1,
  source  TEXT NOT NULL,
  author  TEXT NOT NULL,
  time    TEXT NOT NULL,
  PRIMARY KEY (person, day)
);
