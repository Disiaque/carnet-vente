-- Date de configuration du compte, affichée dans « Mon compte » (ADR-0013, confiance au premier accès).
ALTER TABLE users ADD COLUMN setup_at TEXT;
