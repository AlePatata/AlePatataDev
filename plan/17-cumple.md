# 17 — Cuenta regresiva del cumple y actividades para invitados

Planificada el 2026-11-28. Se trabaja en la rama `cumple`.

## Qué es

Una página pública, `/cum` (sin contraseña, link "cum" en el menú del portafolio; `/cumple` redirige ahí), con una
cuenta regresiva hasta mi cumpleaños y, abajo, actividades para los invitados. La primera es una
**nube de palabras al estilo Menti**: yo hago una pregunta, cada invitado escribe hasta 3 palabras
desde su celular y la nube crece en vivo (las más repetidas, más grandes).

## Decisiones

- **La fecha va en el código** (`BIRTHDAY` en `src/shared/cumple.ts`), en hora de Chile. Por ahora es
  un placeholder: cambiarla antes de compartir el link.
- **Las preguntas las manejo yo** desde Ajustes → Cum (solo dueña, detrás de Access): crear, editar,
  mostrar una (solo una está "en pantalla" a la vez, como al presentar en Menti), abrir/cerrar las
  respuestas, borrar una palabra (moderación: cualquiera puede escribir) y reiniciar.
- **Los invitados no tienen cuenta.** Cada navegador genera un id al azar (`localStorage`) que manda en
  el header `X-Cumple-Voter`; el servidor no acepta más de 3 palabras por id y pregunta. No es una
  barrera fuerte (basta borrar el localStorage), así que además hay un límite por IP con un binding de
  rate limiting (`CUMPLE_ANSWER_LIMIT`, 20 por minuto) y un tope de respuestas por pregunta. La IP no se
  guarda.
- **Validación pura y testeada** (`cumpleLogic.ts`): palabras de 1 a 25 caracteres, sin saltos de línea;
  se agrupan por una clave normalizada (minúsculas, sin tildes, espacios colapsados), así "Café" y
  "cafe" suman juntas.
- **En vivo por polling** (reemplazado por WebSockets el 2026-12-02, ver [20](20-cumple-en-vivo.md)): la página pide la nube cada 4 s mientras la pestaña está visible. Para una
  fiesta alcanza y no necesita WebSockets ni Durable Objects.
- La nube es HTML/CSS hecho a mano (sin librería): palabras centradas con tamaño según la raíz de su
  cantidad, las grandes al medio, con los colores del tema (`accent`, `chart-strong`, `ink-soft`).
- La cuenta regresiva es una función pura (`countdown`) testeada; se actualiza cada segundo.
- La página pide `noindex`.

## API

Pública (`/api/public/cumple`, ya tiene Bypass en Access), con `Cache-Control: no-store`:

- `GET /` → `{ question: { id, prompt, open } | null, words: [{ word, count }], mine }`
  (`mine` = cuántas palabras ya mandó este navegador).
- `POST /answers` con `{ questionId, word }` → lo mismo que `GET /`, o 400/403/429.

De la dueña (`/api/cumple`, detrás de Access):

- `GET /questions` → todas, con sus palabras.
- `POST /questions` `{ prompt }`, `PATCH /questions/:id` `{ prompt?, open?, active? }`,
  `DELETE /questions/:id`.
- `DELETE /questions/:id/words/:key` borra una palabra; `DELETE /questions/:id/answers` reinicia.

## Datos

```sql
cumple_questions (id, prompt, active, open, created_at)   -- a lo más una con active = 1
cumple_answers   (id, question_id, voter, word, word_key, created_at)
```

## Pasos

1. [x] Plan.
2. [x] Migración `0010_cumple.sql`, lógica pura (con tests) y API.
3. [x] Página `/cum` (cuenta regresiva + nube) y link en el portafolio.
4. [x] Ajustes → Cum.
5. [x] Nube más desordenada y con los colores del gato arcoíris: va sobre un cielo azul con estrellitas de
   pixel art (igual en los dos temas, colores fijos `space`, `star`, `rainbow-1…7` en `index.css`; el morado
   se aclaró para que se lea). Cada palabra tiene giro, salto y espacio fijos sacados de un hash de su
   texto, así no se mueve al actualizar. El gato (`public/cumple/nyan.png`, fondo transparente) cruza el
   cielo; si falta la imagen, no se muestra.
6. [ ] Poner la fecha real y aplicar la migración en producción.

Después: más actividades (encuesta con opciones, preguntas y respuestas…).
