-- Comptes multiples et chiffrement de bout en bout (ADR-0012, ADR-0013).
-- Les anciennes tables en clair sont supprimées : un carnet existant revient par une
-- sauvegarde JSON restaurée dans l'app (ADR-0013, ADR-0015).

DROP TABLE sales;
DROP TABLE stock;
DROP TABLE meta;

-- Le serveur ne connaît ni le mot de passe ni la clé de données : il stocke
-- l'empreinte de authKey (dérivée dans le navigateur) et la clé de données (DEK)
-- enveloppée par le mot de passe et par la clé de secours.
CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('admin', 'vendeur')),
  status TEXT NOT NULL DEFAULT 'actif' CHECK (status IN ('actif', 'suspendu')),
  salt TEXT NOT NULL,
  auth_hash TEXT NOT NULL,
  wrapped_dek_pwd TEXT,
  wrapped_dek_rec TEXT,
  rec_hash TEXT,
  must_setup INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Le cookie porte un jeton aléatoire ; seule son empreinte est stockée.
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

-- Ventes, achats et réglages chiffrés (blob = base64 de iv || texte chiffré AES-GCM).
-- La méta a l'id 0.
CREATE TABLE records (
  user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('sale', 'stock', 'meta')),
  id INTEGER NOT NULL,
  blob TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (user_id, kind, id)
);

-- Tentatives récentes de connexion et de récupération (clé « email:… » ou « ip:… », horodatage en ms).
CREATE TABLE login_attempts (
  key TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX login_attempts_idx ON login_attempts (key, at);
