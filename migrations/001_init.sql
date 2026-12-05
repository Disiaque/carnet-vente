-- Schéma initial. Chaque enregistrement garde son objet complet en JSON (colonne data)
-- pour suivre l'évolution des champs côté app sans migration à chaque ajout ;
-- id et date sont extraits en colonnes pour le tri et les requêtes.

CREATE TABLE sales (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL,
  data TEXT NOT NULL CHECK (json_valid(data)),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX sales_date_idx ON sales (date);

CREATE TABLE stock (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL,
  data TEXT NOT NULL CHECK (json_valid(data)),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Réglages : notes, fees, lastCountry, round (valeur JSON)
CREATE TABLE meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL CHECK (json_valid(value))
);
