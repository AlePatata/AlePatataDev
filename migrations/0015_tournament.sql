-- Ver plan/23-torneo.md. Torneo familiar navideño en /navidad: equipos, actividades con puntos y llaves de 8.
-- Los nombres los escribe la familia desde la página: nunca en migraciones.
CREATE TABLE tournament_teams (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  emoji TEXT,
  members TEXT,                         -- texto libre: "Ana, Pedro y la Tía"
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE tournament_activities (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  when_text TEXT,                       -- texto libre: "24 dic · 19:00"
  prize TEXT,
  rules TEXT,
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE tournament_scores (
  activity_id INTEGER NOT NULL REFERENCES tournament_activities(id) ON DELETE CASCADE,
  team_id INTEGER NOT NULL REFERENCES tournament_teams(id) ON DELETE CASCADE,
  points INTEGER NOT NULL,
  PRIMARY KEY (activity_id, team_id)
);

-- Una sola fila. seeds: 8 ids de equipo o null en orden de la llave; winners: 7 ids o null
-- (4 cuartos, 2 semis, la final). Quién juega cada partido se deduce de ambos (src/shared/torneo.ts).
CREATE TABLE tournament_bracket (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  title TEXT,
  prize TEXT,
  seeds TEXT NOT NULL,
  winners TEXT NOT NULL
);
INSERT INTO tournament_bracket (id, seeds, winners)
VALUES (1, '[null,null,null,null,null,null,null,null]', '[null,null,null,null,null,null,null]');
