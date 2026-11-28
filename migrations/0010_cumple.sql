-- Ver plan/17-cumple.md. Nube de palabras para los invitados del cumple.
CREATE TABLE cumple_questions (
  id INTEGER PRIMARY KEY,
  prompt TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 0,   -- la que se ve en /cumple (a lo más una)
  open INTEGER NOT NULL DEFAULT 1,     -- acepta respuestas
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE cumple_answers (
  id INTEGER PRIMARY KEY,
  question_id INTEGER NOT NULL REFERENCES cumple_questions(id) ON DELETE CASCADE,
  voter TEXT NOT NULL,                 -- id al azar del navegador, no la IP
  word TEXT NOT NULL,                  -- como se escribió
  word_key TEXT NOT NULL,              -- normalizada, para agrupar
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_cumple_answers_question ON cumple_answers(question_id, word_key);
CREATE INDEX idx_cumple_answers_voter ON cumple_answers(question_id, voter);
