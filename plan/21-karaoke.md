# 21 — Karaoke en `/cum`

Planificado el 2026-12-02. Se trabaja en la rama `karaoke` (sale de `cumple-en-vivo`, porque usa su WebSocket).

## Qué es

Una cuarta actividad en `/cum`: la lista del karaoke. Está enlazada a una playlist de YouTube y muestra las
últimas canciones agregadas (título, canal, hace cuánto) con su link a YouTube, más un botón para abrir la
playlist completa.

## Decisiones

- **No toca D1.** La base remota se quedó sin lecturas diarias el 2026-12-02 (ver [20](20-cumple-en-vivo.md)),
  y la lista ya vive en YouTube. El Worker la lee de la **YouTube Data API v3** (`playlistItems.list`, 1
  unidad de cuota por página de 50; la cuota gratis es 10.000 por día).
- **YouTube se lee solo cuando yo sincronizo**, con el botón de Ajustes → Cum (`POST /api/cumple/karaoke/sync`).
  Nada de polling ni de caché con vencimiento: lo mínimo posible de llamadas.
- **El resultado lo guarda el Durable Object de `/cum` en vivo** (un pedazo `karaoke` más en `LiveShared`, en el
  storage del objeto) y llega a todos por el WebSocket que la página ya tiene abierto: al conectarse en la foto
  completa, y al tiro cuando sincronizo. Para los invitados no hay ni una llamada extra. Si el objeto se
  pierde, el karaoke queda vacío hasta la próxima sincronización.
- ~~Solo en el plan B (sin WebSocket), la actividad pide `GET /api/public/cumple/karaoke`, que lee del objeto, cada
  30 s mientras está en pantalla, igual que las demás.~~ Se sacó el 2026-12-09: ya nada hace polling.
- **La playlist va en el código** (`KARAOKE_PLAYLIST_ID` en `src/shared/karaoke.ts`), como `BIRTHDAY`. Es
  pública de todas formas: el link sale en la página.
- **La API key es un secreto** (`YOUTUBE_API_KEY`), restringida en Google Cloud a "YouTube Data API v3".
- **"Últimas agregadas"** = ordenadas por `snippet.publishedAt`, que en `playlistItems` es la fecha en que
  se agregó el video a la playlist (no la de subida). Se leen todas las páginas (máximo 10, o sea 500
  canciones) porque YouTube las entrega en el orden de la playlist. Se guardan las 15 más nuevas, sin
  privados, borrados ni repetidos.
- **Lógica pura y testeada** (`karaokeLogic.ts`): leer la respuesta de YouTube sin confiar en su forma,
  ordenar y filtrar; `addedAgo` (en `src/shared/karaoke.ts`) para el "hace 5 min".
- Las miniaturas vienen de `i.ytimg.com` con `referrerPolicy="no-referrer"`.

## API

- `POST /api/cumple/karaoke/sync` (dueña) → `{ songs: [{ videoId, title, channel, addedAt }], total, syncedAt }`;
  503 si falta configurar, 502 si YouTube falla.
- ~~`GET /api/public/cumple/karaoke`~~: se sacó con el plan B el 2026-12-09 (ver [20](20-cumple-en-vivo.md)).

## Pasos

1. [x] Plan.
2. [x] Lógica pura con tests, sincronización desde Ajustes y reparto por el objeto en vivo.
3. [x] Actividad en `/cum`.
4. [ ] Crear la playlist, poner su id, crear la API key y `npx wrangler secret put YOUTUBE_API_KEY`.
