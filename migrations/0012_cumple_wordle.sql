-- Ver plan/19-wordle.md. Wordle diario del cumple: una palabra por día y el ranking de quienes lo resuelven.
CREATE TABLE cumple_wordles (
  date TEXT PRIMARY KEY,               -- 'YYYY-MM-DD' en hora de Chile
  word TEXT NOT NULL,                  -- normalizada: mayúsculas, sin tildes, con Ñ
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE cumple_wordle_guesses (
  date TEXT NOT NULL,
  voter TEXT NOT NULL,                 -- id al azar del navegador
  n INTEGER NOT NULL,                  -- número de intento, desde 1
  guess TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (date, voter, n)
);

CREATE TABLE cumple_wordle_solvers (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL,
  voter TEXT NOT NULL,
  name TEXT,                           -- lo pone quien lo resolvió; NULL = "Anónimo"
  tries INTEGER NOT NULL,
  solved_at INTEGER NOT NULL,          -- ms, hora del servidor
  UNIQUE (date, voter)
);
CREATE INDEX idx_cumple_wordle_solvers_rank ON cumple_wordle_solvers(date, solved_at);
