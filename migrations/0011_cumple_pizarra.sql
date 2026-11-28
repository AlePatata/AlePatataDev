-- Ver plan/18-pizarra.md. Pizarra de pixeles del cumple: un cuadrito cada 20 segundos por navegador.
CREATE TABLE cumple_pixels (
  x INTEGER NOT NULL,
  y INTEGER NOT NULL,
  color INTEGER NOT NULL,              -- índice en PALETTE (src/shared/pizarra.ts)
  voter TEXT NOT NULL,                 -- quién lo pintó al último (id al azar del navegador)
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (x, y)
);

CREATE TABLE cumple_painters (
  voter TEXT PRIMARY KEY,
  last_at INTEGER NOT NULL             -- cuándo pintó por última vez, en ms
);
