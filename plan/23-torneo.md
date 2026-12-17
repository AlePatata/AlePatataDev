# 23 — Torneo familiar navideño en `/navidad`

Planificado el 2026-12-17. Se trabaja en la rama `torneo`.

## Qué es

Mi hermano organiza un torneo familiar para Navidad: varias actividades con premios, por **equipos**. En
`/navidad`, después de la contraseña, hay dos pestañas: **Wishlists** (lo que ya existía) y **Torneo**, con
tres vistas:

- **Puntajes**: el scoreboard, la suma de los puntos de cada equipo en todas las actividades, de mayor a
  menor (los empates comparten lugar: 1, 1, 3). Abajo se editan los equipos (emoji, nombre, integrantes).
- **Actividades**: la tabla de actividades: nombre, cuándo, premio, reglas y los puntos que sacó cada
  equipo (el que más sacó, con 🏆). "Anotar puntos" abre un número por equipo.
- **Llaves**: eliminación simple de **8 equipos** (cuartos → semis → final → campeón). Es **independiente
  del scoreboard**: no suma puntos ni se siembra con él. Tiene título (qué se juega) y premio.

## Decisiones

- **Mismo acceso que las wishlists**: quien sabe `FAMILY_PASSWORD` ve y edita todo. Las rutas van bajo
  `/api/public/navidad/torneo`, detrás del mismo `requireFamily`. Sin secretos ni bindings nuevos.
- **Los nombres viven solo en D1** (equipos e integrantes son texto libre que escribe la familia), nunca en
  el repo ni en migraciones.
- **Las llaves se guardan en una sola fila** (`tournament_bracket`, id = 1): `seeds` (8 ids de equipo o
  `null`, en orden de la llave) y `winners` (7 ids o `null`: 4 cuartos, 2 semis, la final) en JSON. Quién
  juega cada partido no se guarda: sale de las semillas y los ganadores anteriores. La lógica es pura y
  testeada en `src/shared/torneo.ts` (la usan la página para dibujar y el Worker para validar):
  - `resolveBracket` arma los partidos; un ganador que ya no juega ese partido (porque cambió algo antes) se
    descarta, y eso se propaga a las rondas siguientes.
  - `setWinner`, `placeSeed` (si el equipo ya estaba en otra llave, se intercambian) y `drawSeeds`
    (sorteo) devuelven el estado nuevo ya normalizado; el Worker siempre guarda lo normalizado.
  - Un partido con un solo equipo (faltan equipos) se puede dar por ganado igual: es un pase libre.
- **Para no romper las llaves al borrar un equipo**, se saca de las semillas y ganadores en la misma
  operación (SQLite puede reusar el id más alto, y un equipo nuevo heredaría su lugar).
- **Editar las llaves pide entrar a "Editar llaves"**: así un toque sin querer no cambia un resultado. En
  ese modo cada cuarto de final tiene selectores de equipo, se toca un equipo para darlo como ganador (y otra
  vez para quitarlo), y hay "Sortear" (pide confirmar si ya hay resultados).
- **Sin polling** (lección de `/cum`): la página carga una vez, tiene un botón "Actualizar" y vuelve a
  cargar al volver a la pestaña si pasaron más de 30 s. Cada carga es un `batch` de 4 consultas chicas.
- **Validación pura y testeada** (`torneoLogic.ts`): textos con largo máximo, puntos enteros entre
  −10 000 y 10 000, semillas sin equipos repetidos. Topes: 16 equipos, 40 actividades.
- En el celular la final y el campeón quedan fuera de la pantalla (scroll de lado), así que arriba de las
  llaves se muestra "Campeón: …" cuando lo hay, o una pista para deslizar.
- **Video de la actividad (agregado el 2026-12-17):** link opcional a un TikTok o Instagram (`video_url`,
  migración `0016`). Los links de video de TikTok (`/@usuario/video/<id>`) e Instagram (`/reel/…`, `/p/…`) se
  ven dentro de la tarjeta con su reproductor embebido; el iframe se arma con el id (`videoEmbed`, puro y
  testeado), nunca con el link tal cual, y se carga solo al tocar "Ver video". Los links cortos
  (`vm.tiktok.com`) no traen el id, así que esos y cualquier otro sitio quedan como link que se abre aparte.
- El dibujo de las llaves es CSS a mano (columnas con flex y líneas con bordes), con scroll de lado en el
  celular: en 360 px no caben cuatro columnas.

## API

Todo bajo `/api/public/navidad/torneo`, con `Authorization: Bearer <token>`:

- `GET /` → `{ teams, activities, bracket }` (`activities[].scores` es `{ [teamId]: puntos }`).
- `POST /teams`, `PATCH|DELETE /teams/:id` — `{ name, emoji?, members? }`.
- `POST /activities`, `PATCH|DELETE /activities/:id` — `{ name, when?, prize?, rules?, videoUrl? }`.
- `PUT /activities/:id/scores` — `{ scores: { [teamId]: puntos | null } }`, reemplaza todos los puntos de esa
  actividad (`null` o sin el equipo = no jugó).
- `PATCH /bracket` — `{ title?, prize?, seeds? }`.
- `PUT /bracket/matches/:index` — `{ winner: teamId | null }`.

## Datos

```sql
tournament_teams (id, name, emoji, members, position)
tournament_activities (id, name, when_text, prize, rules, video_url, position)
tournament_scores (activity_id, team_id, points)          -- PK (activity_id, team_id)
tournament_bracket (id = 1, title, prize, seeds, winners)  -- seeds y winners en JSON
```

## Pasos

1. [x] Plan.
2. [x] Migración `0015_tournament.sql`, lógica pura con tests (`shared/torneo.ts`, `worker/torneoLogic.ts`) y API.
3. [x] Pestaña Torneo en `/navidad`: puntajes, actividades y llaves.
4. [ ] Aplicar las migraciones (`0015`, `0016`) en producción antes de mergear.
