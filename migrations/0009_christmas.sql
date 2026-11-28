-- Ver plan/16-navidad.md. Wishlists navideñas de la familia, solo lectura desde /navidad.
-- Los datos se cargan con un SQL fuera del repo (private/navidad.sql): nunca nombres en migraciones.
CREATE TABLE christmas_lists (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  emoji TEXT,
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE christmas_items (
  id INTEGER PRIMARY KEY,
  list_id INTEGER NOT NULL REFERENCES christmas_lists(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  note TEXT,
  url TEXT,
  image_url TEXT,
  price INTEGER,                -- CLP, opcional
  position INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_christmas_items_list ON christmas_items(list_id, position);
