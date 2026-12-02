# 18 — Pizarra de pixeles para el cumple

Planificada el 2026-11-28. Se trabaja en la rama `cumple`, después de [17](17-cumple.md).

## Qué es

La segunda actividad de `/cum`, debajo de la nube de palabras: una **pizarra cuadriculada** donde
cualquiera puede pintar **un cuadrito cada 20 segundos**. Hay una paleta de colores fijos, un relojito que
muestra cuánto falta para poder pintar de nuevo y una descripción muy chiquita.

## Decisiones

- **Grilla de 32×32** guardada en D1 (`cumple_pixels`, una fila por casilla pintada). Se manda al
  navegador como un texto de 1024 caracteres: un carácter por casilla (`.` vacía, si no el índice del
  color en base 36). Así cada actualización pesa ~1 KB (ahora llega por WebSocket, ver [20](20-cumple-en-vivo.md)).
- **Paleta fija** en `src/shared/pizarra.ts`: los colores del gato arcoíris (rojo, naranjo, amarillo,
  verde, azul, morado, rosado del pan, masa, gris, negro, blanco y el azul del cielo) más los 14 acentos
  de Catppuccin Mocha. Son colores de contenido, no del tema: se ven igual en modo claro y oscuro. Se
  guarda el índice, así que **solo se agregan colores al final**, nunca se reordenan.
- **Un cuadrito cada 20 segundos por navegador** (`BOARD.cooldownMs`; al principio era un minuto, pero se hacía largo): se usa el mismo id al azar de la nube (`X-Cumple-Voter`). El
  servidor guarda cuándo pintó cada id (`cumple_painters`) y lo actualiza con un upsert condicional
  (solo si ya pasó la espera), así dos clics al mismo tiempo no pintan dos veces. Como el id se puede
  borrar, hay además un límite por IP (`CUMPLE_PIXEL_LIMIT`, 200 por minuto: holgado porque en la fiesta
  muchos invitados comparten el wifi).
- **El servidor manda cuánto falta** (`waitMs`), y el relojito cuenta desde ahí: no depende de que la
  hora del celular esté bien.
- **Tocar y confirmar**: en el celular las casillas miden ~10 px, así que tocar una solo la elige (se
  marca y muestra el color) y se pinta con el botón "Pintar". Con teclado: flechas para moverse, Enter
  para pintar.
- **La grilla es un SVG** (un `rect` por casilla pintada) con un solo manejador de clics, no 1024
  botones.
- **Relojito**: un círculo que se va llenando y una manecilla que da la vuelta mientras dura la espera, con los
  segundos al medio. Con "reducir movimiento" solo cambian los números.
- **Moderación**: en Ajustes → Cum puedo borrar toda la pizarra. Pintar encima es la otra forma de tapar
  algo, y de a un cuadrito cuesta dibujar algo feo.
- Validación pura y testeada (`pizarraLogic.ts`): casilla dentro de la grilla, color de la paleta.

## Datos

```sql
cumple_pixels   (x, y, color, voter, updated_at)   -- PRIMARY KEY (x, y)
cumple_painters (voter PRIMARY KEY, last_at)       -- last_at en ms
cumple_board    (id = 1, cells)                    -- la pizarra ya codificada, una sola fila
```

`cumple_board` llegó el 2026-12-02: leer todas las casillas en cada polling de 4 s agotó las 5M lecturas
diarias gratis de D1 y `/cum` entero dio error 500. Ahora el polling lee 1 fila; al pintar se cambia su
carácter con `substr` en el mismo batch que `cumple_pixels` (que sigue guardando quién pintó qué). Si la
fila no existe (recién migrada o pizarra borrada), el Worker la arma desde `cumple_pixels`.

## API

- `GET  /api/public/cumple/board` → `{ cells, waitMs }`
- `POST /api/public/cumple/pixels` `{ x, y, color }` → `{ cells, waitMs }` (429 con `waitMs` si aún no
  pasa la espera)
- `DELETE /api/cumple/pixels` (dueña) → borra la pizarra

## Pasos

1. [x] Plan.
2. [x] Migración `0011_cumple_pizarra.sql`, `src/shared/pizarra.ts`, lógica pura con tests y API.
3. [x] Pizarra, paleta y relojito en `/cum`.
4. [x] Botón "Borrar pizarra" en Ajustes → Cum.
5. [ ] Aplicar la migración en producción antes del merge.
