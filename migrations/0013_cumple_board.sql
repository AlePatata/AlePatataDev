-- Ver plan/18-pizarra.md. La pizarra ya codificada (BoardState.cells) en una sola fila: el polling lee
-- 1 fila en vez de las ~1024 de cumple_pixels, que agotaban las lecturas diarias de D1.
-- Si falta la fila, el Worker la arma desde cumple_pixels (que sigue guardando quién pintó qué).
CREATE TABLE cumple_board (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  cells TEXT NOT NULL
);
