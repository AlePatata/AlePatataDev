# 21 — Karaoke en `/cum`

Planificado el 2026-12-02. Se trabaja en la rama `cumple-karaoke` (sale de `cumple-en-vivo`).

## Qué es

Una cuarta actividad en `/cum`: la lista del karaoke. Está enlazada a una playlist de YouTube y muestra las
últimas canciones agregadas (título, canal, hace cuánto) con su link a YouTube, más un botón para abrir la
playlist completa.

## Decisiones

- **No toca D1.** La base remota se quedó sin lecturas diarias el 2026-12-02 (ver [20](20-cumple-en-vivo.md)),
  y la lista ya vive en YouTube: no hay nada que guardar. El Worker la lee de la **YouTube Data API v3**
  (`playlistItems.list`, 1 unidad de cuota por página de 50; la cuota gratis es 10.000 por día).
- **La playlist va en el código** (`KARAOKE_PLAYLIST_ID` en `src/shared/karaoke.ts`), como `BIRTHDAY`. Es
  pública de todas formas: el link sale en la página.
- **La API key es un secreto** (`YOUTUBE_API_KEY`), restringida en Google Cloud a "YouTube Data API v3".
  Sin key (o sin playlist) la actividad igual muestra el botón para abrir la playlist.
- **"Últimas agregadas"** = ordenadas por `snippet.publishedAt`, que en `playlistItems` es la fecha en que
  se agregó el video a la playlist (no la de subida). Se leen todas las páginas (máximo 10, o sea 500
  canciones) porque YouTube las entrega en el orden de la playlist, no por fecha. Se ocultan los videos
  privados o borrados y los repetidos.
- **Caché de 60 s en el borde** (Cache API) para que 30 celulares no gasten cuota ni llamadas a YouTube.
- **Sin WebSocket**: los cambios pasan en YouTube, no en el Worker, así que el Durable Object no se entera.
  La página la pide al abrir y cada 2 minutos mientras la actividad está en pantalla y la pestaña visible.
  Con la caché, eso no llega a YouTube más de una vez por minuto.
- **Lógica pura y testeada** (`karaokeLogic.ts`): leer la respuesta de YouTube sin confiar en su forma,
  ordenar y filtrar; y `addedAgo` (en `src/shared/karaoke.ts`) para el "hace 5 min".
- Las miniaturas vienen de `i.ytimg.com` con `referrerPolicy="no-referrer"`.

## API

Pública, `GET /api/public/cumple/karaoke` → `{ songs: [{ videoId, title, channel, addedAt }], total }`,
o 503 si falta configurar, 502 si YouTube falla.

## Pasos

1. [x] Plan.
2. [ ] Lógica pura con tests, ruta del Worker con caché.
3. [ ] Actividad en `/cum`.
4. [ ] Crear la playlist, poner su id, crear la API key y `npx wrangler secret put YOUTUBE_API_KEY`.
