# 19 — Wordle diario del cumple

Planificado el 2026-11-28. Se trabaja en la rama `wordle`, que parte de `cumple` (con la pizarra, aún
sin merge) y tiene `main` al día.

## Qué es

La tercera actividad de `/cum`: un **Wordle diario** para los invitados, con la palabra que yo elijo
para cada día. Quienes lo resuelven aparecen en un **ranking del día por hora de resolución**: no hay
cuentas, solo el id al azar del navegador que ya usan la nube y la pizarra.

## Decisiones

- **Las palabras las defino yo** en Ajustes → Cum, como las preguntas de la nube: una lista de
  "fecha → palabra" donde agrego, veo y borro. Una palabra por día como máximo. El "hoy" se calcula en
  hora de Chile (`todayInChile`), igual que el dashboard.
- **La palabra nunca llega al navegador** (salvo al perder): `GET` solo dice el largo. Cada intento se
  manda al servidor (`POST .../wordle/guesses`), que responde los colores. Así no se puede leer en el
  código de la página.
- **Palabras de 4 a 7 letras**, A–Z y Ñ. Se normalizan: mayúsculas y sin tildes (la Ñ se conserva).
  **No hay diccionario**: se acepta cualquier combinación de letras del largo correcto. Un diccionario en
  español pesaría mucho y para una fiesta no hace falta.
- **6 intentos, contados en el servidor**: se guardan los intentos de cada id por día
  (`cumple_wordle_guesses`). El insert solo pasa si van menos de 6 y no lo ha resuelto, así que no se
  puede adivinar a la fuerza. Recargar la página recupera el tablero. Si se borra el id se puede jugar de
  nuevo, pero el ranking va por hora y ya llegaría tarde. Además hay un límite por IP
  (`CUMPLE_WORDLE_LIMIT`, 120 por minuto, holgado por el wifi compartido).
- **Colores como en Wordle**, con letras repetidas bien contadas (primero las verdes, después las
  amarillas según las que quedan). Lógica pura y testeada en `cumpleWordleLogic.ts`. Se reusan los colores
  del tema `wordle-hit/near/miss` y las amarillas llevan un punto, como en `/hobbies`.
- **Ranking**: al resolverlo se guarda la hora del servidor y en cuántos intentos
  (`cumple_wordle_solvers`). Después se puede poner un nombre (1–20 caracteres, una sola vez); sin nombre
  sale como "Anónimo". Se muestran los 10 primeros del día, la hora en Chile y los intentos; la fila
  propia se marca. El id del navegador nunca sale en la respuesta.
- **Moderación**: en Ajustes → Cum veo quién lo resolvió cada día y puedo borrar una fila del ranking
  (por si alguien pone un nombre feo).
- **Teclado en pantalla** en español (QWERTY con Ñ), con los colores de lo que ya se probó, y también
  funciona el teclado físico.

## Datos

```sql
cumple_wordles        (date PRIMARY KEY, word, created_at)            -- date = 'YYYY-MM-DD' en Chile
cumple_wordle_guesses (date, voter, n, guess, created_at)             -- PRIMARY KEY (date, voter, n)
cumple_wordle_solvers (id, date, voter, name, tries, solved_at)       -- UNIQUE (date, voter); solved_at en ms
```

## API

- `GET  /api/public/cumple/wordle` → `{ date, length, maxTries, guesses: [{ guess, marks }], solved,
  answer?, leaderboard }` (o `{ date, length: 0 }` si hoy no hay palabra)
- `POST /api/public/cumple/wordle/guesses` `{ guess }` → el mismo estado
- `POST /api/public/cumple/wordle/name` `{ name }` → el mismo estado
- Dueña: `GET/POST /api/cumple/wordles`, `DELETE /api/cumple/wordles/:date`,
  `DELETE /api/cumple/wordles/:date/solvers/:id`

## Pasos

1. [x] Plan.
2. [x] Migración `0012_cumple_wordle.sql`, `src/shared/cumpleWordle.ts`, lógica pura con tests y API.
3. [x] Wordle en `/cum`: tablero, teclado y ranking.
4. [x] Palabras por día y ranking en Ajustes → Cum.
5. [ ] Aplicar las migraciones en producción antes del merge.
