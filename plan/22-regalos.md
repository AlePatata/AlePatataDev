# 22 — Lista de regalos en `/cum`

Planificada el 2026-12-09. Se trabaja en la rama `regalos` (sale de `karaoke`, porque usa el mismo WebSocket).

## Qué es

Una quinta actividad en `/cum`: mi lista de regalos. Cada invitado puede **marcar el regalo que va a
comprar**, así no llegan repetidos, y **sugerir regalos de forma anónima** (ideas que no están en la lista;
quedan a la vista de los demás para que también las puedan marcar).

## Decisiones

- **Los regalos de la lista los manejo yo** desde Ajustes → Cum: nombre, nota, link de la tienda, imagen y
  precio (con el mismo "leer desde el link" de la wishlist, `/api/wishlist/preview`). Ahí también borro
  sugerencias (moderación: cualquiera puede escribir) y libero reservas.
- **Las sugerencias son anónimas**: nombre del regalo, y opcionalmente una nota y un link. Se guarda el id
  al azar del navegador (`X-Cumple-Voter`, como en las otras actividades) solo para que esa persona pueda
  borrar la suya; nunca se muestra. Sin imagen ni lectura del link (sería una puerta pública para que el
  Worker vaya a buscar páginas). Máximo 5 por navegador.
- **Reservar = "yo lo regalo"**: también por id del navegador, sin nombre, así para los demás (y para mí si
  miro `/cum`) solo dice "Alguien ya lo va a regalar". Solo quien lo reservó puede soltarlo; si borró el
  `localStorage`, lo libero yo desde Ajustes. Se reserva con un `UPDATE … WHERE claimed_by IS NULL`, así
  dos personas a la vez no se quedan con el mismo. Máximo 5 reservas por navegador.
- **En vivo**: la lista (igual para todos) es un pedazo más de `LiveShared` (`gifts`) y va por el
  WebSocket; lo propio (qué reservé y qué sugerí yo) por HTTP. Cada cambio arma la lista una vez y la
  publica con `notifyLive`.
- Límite por IP con un binding nuevo (`CUMPLE_GIFT_LIMIT`, 30 por minuto) y tope de 100 regalos en total.
- **Validación pura y testeada** (`cumpleGiftsLogic.ts`): textos con largo máximo, links solo `http(s)`
  públicos (`isSafePublicUrl`), precio entero en pesos.
- Orden: primero los míos (en el orden en que los agregué), después las sugerencias; los reservados se
  ven atenuados pero en su lugar, para que la lista no salte.

## API

Pública (`/api/public/cumple/gifts`, con `X-Cumple-Voter`):

- `GET /` → `{ gifts: PublicGift[], claimed: number[], suggested: number[] }` (los dos últimos, de este navegador).
- `POST /suggestions` `{ name, note?, url? }` → lo mismo, 201.
- `DELETE /suggestions/:id` → borra una sugerencia propia.
- `POST /:id/claim` y `DELETE /:id/claim` → reservar y soltar.

De la dueña (`/api/cumple/gifts`, detrás de Access): `GET /`, `POST /`, `PATCH /:id`, `DELETE /:id`
(también sugerencias), `DELETE /:id/claim` (liberar).

## Datos

```sql
cumple_gifts (id, name, note, url, image_url, price, suggested_by, claimed_by, claimed_at, created_at)
-- suggested_by NULL = lo agregué yo; si no, el id del navegador que lo sugirió
```

## Pasos

1. [x] Plan.
2. [x] Migración, lógica pura con tests, API y pedazo `gifts` en vivo.
3. [x] Actividad en `/cum`.
4. [x] Ajustes → Cum.
5. [ ] Aplicar la migración en producción y cargar la lista.
