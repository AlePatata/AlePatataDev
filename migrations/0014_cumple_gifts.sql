-- Ver plan/22-regalos.md. Lista de regalos de /cum: los míos y las sugerencias anónimas de los invitados.
CREATE TABLE cumple_gifts (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  note TEXT,
  url TEXT,
  image_url TEXT,
  price INTEGER,                       -- CLP
  suggested_by TEXT,                   -- NULL = lo agregué yo; si no, el id al azar del navegador (nunca se muestra)
  claimed_by TEXT,                     -- id al azar del navegador que lo va a regalar
  claimed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_cumple_gifts_claimed ON cumple_gifts(claimed_by);
CREATE INDEX idx_cumple_gifts_suggested ON cumple_gifts(suggested_by);
