# 20 — `/cum` en vivo con WebSockets

Planificado el 2026-12-02. Se trabaja en la rama `cumple-en-vivo`. Tiene que estar en producción y
probado con varios celulares **antes del 13 de diciembre**, una semana antes del cumple (20 de diciembre).

## Por qué

El 2026-12-02 `/cum` entero dio error 500: se agotaron las **5M lecturas diarias gratis de D1**. Las tres
actividades se actualizaban preguntando al servidor cada 4–8 s ("polling"), aunque nada hubiera cambiado, y
cada pregunta leía la base de datos. La pizarra leía todas sus casillas cada vez (arreglado con
`cumple_board`, ver [18](18-pizarra.md)), pero la nube y el Wordle siguen igual. Estimando 30 invitados con
la página abierta:

| Límite (plan gratis) | Con polling | Se agota en |
|---|---|---|
| 100.000 llamadas al Worker por día | ~2.250 por hora por invitado (las tres actividades a la vez) | ~1,5 horas |
| 5M filas leídas de D1 por día | nube ~2,7M/hora, Wordle ~1M/hora | ~2 horas |

La solución es invertir la dirección: que **el servidor avise** cuando algo cambia, en vez de que cada
celular pregunte. Así la base de datos solo se toca cuando alguien hace algo.

## Qué es

Un **Durable Object** (`CumpleLive`, una sola instancia) al que cada celular en `/cum` se conecta con un
WebSocket. Cuando alguien manda una palabra, pinta, resuelve el Wordle o yo cambio algo en Ajustes, el
Worker guarda en D1 como hoy y le pasa al objeto lo que cambió. El objeto se lo manda al tiro a todos los
conectados. Se termina el polling, y además todo aparece al instante en vez de cada 4 s.

## Decisiones

- **D1 sigue siendo la fuente de verdad.** El objeto solo reparte cambios y guarda la última foto de lo
  compartido. Ajustes, moderación y migraciones siguen como están. Si el objeto se pierde, se reconstruye
  leyendo D1 una vez.
- **Las acciones siguen siendo HTTP** (`POST /answers`, `/pixels`, `/wordle/guesses`, `/wordle/name`):
  ya tienen validación, límite por IP y respuestas con lo propio de cada uno (cuántas palabras me quedan,
  `waitMs`, mis intentos, mi puesto). Al terminar, el Worker llama al objeto por RPC con el pedazo nuevo.
  **El celular nunca manda mensajes por el WebSocket:** así no hay nada que validar ahí y los mensajes
  entrantes (que se cobran como requests) no existen.
- **Por el WebSocket solo viaja lo que es igual para todos**, en tres "pedazos":
  - `cloud`: la pregunta activa y sus palabras (`{ question, words }`).
  - `board`: el texto de la pizarra (`cells`).
  - `wordle`: fecha, largo, ranking y cantidad de resueltos (sin la palabra, sin ids).

  Lo propio de cada navegador (`mine`, `waitMs`, intentos, `myRank`) se carga una vez por HTTP al abrir la
  página y viene en la respuesta de cada acción, como hoy.
- **Al conectarse llega una foto completa** (`{ type: 'snapshot', cloud, board, wordle }`); después solo
  llegan pedazos (`{ type: 'cloud', ... }`). Un solo formato de mensaje, con tipos en
  `src/shared/cumpleLive.ts` y un parser puro y testeado en el navegador (ignora mensajes que no entiende).
- **WebSocket Hibernation API** (`ctx.acceptWebSocket`): mientras nadie hace nada, el objeto duerme y no
  gasta tiempo de cómputo aunque haya conexiones abiertas. Como al dormir pierde su memoria, la foto se
  guarda en el storage SQLite del propio objeto (el plan gratis solo permite objetos con SQLite). Una
  conexión nueva lee de ahí, no de D1.
- **Ping/pong sin despertar al objeto:** `setWebSocketAutoResponse('ping' → 'pong')`. El celular manda
  `ping` cada 30 s para darse cuenta si la conexión murió (los celulares la cortan en segundo plano). Las
  respuestas automáticas no despiertan al objeto ni se cobran.
- **Reconexión:** si se cierra, el celular reintenta con espera creciente (1 s, 2 s, 4 s… hasta 30 s, con
  algo de azar para que no reconecten todos a la vez), y al tiro al volver a la pestaña. Al reconectar
  llega la foto completa, así que no se pierde nada. Mientras no hay conexión se muestra un aviso chiquito
  ("Reconectando…") y lo último que se tenía.
- **El cambio de día del Wordle** (medianoche en Chile): el objeto programa una alarma para esa hora, lee
  la palabra del día nuevo y manda el pedazo `wordle`. El celular, al ver una fecha nueva, vuelve a pedir
  su estado propio por HTTP (intentos en cero).
- **Cuánto se lee de D1 al cambiar algo:**
  - Nube: el `POST /answers` ya calcula la nube para responder; se le pasa esa misma al objeto (0 lecturas
    extra). Borrar una palabra, reiniciar o cambiar la pregunta activa desde Ajustes la recalcula una vez.
  - Pizarra: 1 fila (`cumple_board`).
  - Wordle: el ranking (≤10 filas) y el conteo, solo cuando alguien lo resuelve o pone su nombre.
- **Límites contra abuso:** un límite por IP para abrir conexiones (`CUMPLE_LIVE_LIMIT`, 60 por minuto,
  holgado por el wifi compartido) y un máximo de conexiones en el objeto (500); pasado eso, la conexión
  se rechaza y la página muestra "Sin conexión" (ver abajo).
- ~~Plan B sin WebSocket: polling cada 30 s~~ (sacado el 2026-12-09, ver "Sin polling" abajo).
- **Ajustes → Cum** deja de recargar cada 5 s: se conecta al mismo WebSocket y recarga su lista cuando
  llega un pedazo `cloud` o `wordle`.
- **Sin dependencias nuevas:** WebSocket del navegador y Durable Objects del runtime. En desarrollo
  funcionan con `npm run dev` (el plugin de Vite levanta el objeto).

## Cuánto gasta (30 invitados, 4 horas de fiesta)

| | Polling (hoy) | En vivo |
|---|---|---|
| Llamadas al Worker | ~270.000 | conexiones (~10 por invitado por hora, contando cortes del celular) + acciones (~30 por invitado por hora): ~5.000 |
| Requests al objeto | — | conexiones + llamadas RPC de las acciones: ~5.000 (límite gratis: 100.000/día) |
| Filas leídas de D1 | ~15M | algunas miles |

Los mensajes que el objeto manda a los celulares no se cobran.

## Dónde va

```
src/shared/cumpleLive.ts         tipos de los mensajes (snapshot y pedazos)
src/worker/cumpleLive.ts         clase CumpleLive (Durable Object) y la ruta GET /api/public/cumple/live
src/worker/cumpleLiveLogic.ts    puro y testeado: parsear mensajes, espera de reconexión, próxima medianoche en Chile
src/pages/cumple/useCumpleLive.ts  hook: conectar, reconectar, ping, recargar si la versión es vieja
src/worker/index.ts              exporta la clase (el runtime la busca en el entry)
wrangler.jsonc                   binding CUMPLE_LIVE, migración del objeto (new_sqlite_classes) y CUMPLE_LIVE_LIMIT
```

`cumple.ts` y `cumpleWordle.ts` siguen con sus rutas; después de cada cambio llaman a
`c.env.CUMPLE_LIVE.get(idFromName('cumple')).cloud(...)` / `.board(...)` / `.wordle(...)`. Las rutas de
Ajustes que cambian algo visible (pregunta activa, abrir/cerrar, borrar palabra, reiniciar, borrar
pizarra, palabra del día, borrar del ranking) hacen lo mismo.

## API

- `GET /api/public/cumple/live` con `Upgrade: websocket` → se pasa al objeto. Sin header de voter: es
  igual para todos.
- Mensajes del servidor: `snapshot`, `cloud`, `board`, `wordle` (ver `src/shared/cumpleLive.ts`).
- Del celular: solo `ping` (respuesta automática `pong`).
- Las rutas `GET` de hoy (`/`, `/board`, `/wordle`) se quedan para la carga inicial del estado propio y
  para el plan B.

## Riesgos

- **Si los mensajes entrantes del WebSocket cuentan para las 100.000 requests diarias en el plan gratis:**
  la documentación no lo dice claro. No importa, porque el celular solo manda `ping`, y esos los responde
  la respuesta automática sin llegar al objeto. Hay que confirmarlo en el dashboard de Cloudflare durante
  la prueba.
- **Nube con muchas respuestas:** si borro palabras seguido con 2.000 respuestas, cada borrado lee esas
  2.000 filas. Es raro y acotado.
- **Celulares que se duermen:** la reconexión más el aviso "Reconectando…" lo cubren. Hay que probarlo con
  un celular real, bloqueando y desbloqueando la pantalla.

## Pasos

1. [x] Plan.
2. [x] `src/shared/cumpleLive.ts` y `cumpleLiveLogic.ts` con tests (mensajes, reconexión, medianoche).
3. [x] Durable Object `CumpleLive` + ruta `/live` + binding, migración del objeto y límite en
   `wrangler.jsonc` (`npx wrangler types`).
4. [x] Las rutas públicas y de Ajustes avisan al objeto después de cada cambio.
5. [x] `useCumpleLive` en `/cum`: las tres actividades dejan el polling y escuchan los pedazos; aviso de
   reconexión; plan B cada 30 s solo para lo que se ve.
6. [x] Ajustes → Cum escucha el WebSocket en vez de recargar cada 5 s.
7. [ ] Probar en local con dos navegadores (y la pantalla bloqueada en un celular con `npm run dev -- --host`).
   Hecho con dos clientes WebSocket de Node: foto al conectar, nube y pizarra llegan a ambos, `ping` → `pong`,
   426 sin upgrade. Falta probarlo en navegadores y celulares de verdad.
8. [x] Actualizar `CLAUDE.md` (sección Cumple) y [17](17-cumple.md)–[19](19-wordle.md) donde dicen "polling".
9. [ ] Confirmar que la migración `0013_cumple_board.sql` ya está aplicada en producción (de 2026-12-02).
10. [ ] Merge y deploy; probar con varios celulares y revisar en Cloudflare requests del Worker, del
    objeto y lecturas de D1 (`npx wrangler d1 insights datita`).

## Sin polling (2026-12-09)

Entre el 6 y el 8 de diciembre el Worker recibió ~4.500 requests por hora, día y noche (~108 mil al día, sobre
las 100 mil gratis). `wrangler d1 insights` mostró que eran la nube y la pizarra cada 4 s y el Wordle cada 8 s:
**dos pestañas con el código de antes del WebSocket** (una SPA no se recarga sola), visibles por dos días.
El `/cum` en vivo no tenía la culpa, pero podía pasar de nuevo. Cambios:

- **Nada pregunta cada tanto.** Se sacó el plan B por HTTP (y `GET /api/public/cumple/karaoke`). Sin socket,
  la página dice "Sin conexión · Reintentar" y sigue intentando conectarse (hasta cada 60 s), **solo con la
  pestaña a la vista**; al conectarse, la foto completa trae todo. Lo propio de cada navegador se pide una
  vez al abrir y después cambia solo con lo que hace ese navegador.
- **Versión en la foto.** El `snapshot` trae `build` (`__BUILD_ID__`, el mismo en la página y el Worker,
  definido en `vite.config.ts`). Un deploy corta las conexiones; al reconectarse, una pestaña con otra
  versión se recarga sola (una vez por versión, con `sessionStorage`, para no entrar en loop).
- Las pestañas viejas que ya existen no se pueden arreglar desde el código: si vuelve a pasar, basta con
  cerrarlas (o una regla del WAF que bloquee `/api/public/cumple/*` sin WebSocket).

