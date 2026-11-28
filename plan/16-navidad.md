# 16 — Wishlists navideñas de la familia

Planificada el 2026-11-27. Se trabaja en la rama `navidad`.

## Qué es

Una página pública, `/navidad`, con las wishlists de Navidad de mi familia, para que la vean desde el
celular. Pide una contraseña (una sola, compartida con la familia). Desde la Wishlist de la app y desde
el menú del portafolio ("crismas") hay un link a ella.

**Cambiado el 2026-11-27:** al principio era solo lectura; ahora **cualquiera que sepa la contraseña
puede agregar, editar y borrar** personas y regalos, para que cada uno arme su lista (incluida yo). Los
links de tienda se leen solos, igual que en la wishlist (`readProductMeta`).

## Decisiones

- **Los datos viven solo en D1**, nunca en el repo ni en el bundle: el repo es público y cualquiera puede
  leer el JS de la página, así que una contraseña que solo esconda la vista no protegería nada. Los
  nombres de la familia tampoco van en migraciones.
- **La primera carga fue con un archivo SQL fuera del repo** (`private/navidad.sql`, en `.gitignore`):
  `npx wrangler d1 execute datita --remote --file private/navidad.sql`. Ojo: borra y vuelve a insertar
  todo, así que **no se corre de nuevo** una vez que la familia empiece a editar desde la página.
- **Contraseña:** secreto `FAMILY_PASSWORD` (`wrangler secret put`). No pasa por Cloudflare Access
  (la familia no tiene cuenta): va bajo `/api/public/*`, que ya tiene Bypass.
  - `POST /api/public/navidad/login` con `{ password }` → `{ token }`, o 401.
  - El token es `HMAC-SHA256(FAMILY_PASSWORD, "navidad")`: no se guarda nada en el servidor, y si cambio
    la contraseña todos los tokens viejos dejan de servir. El celular guarda el token (no la
    contraseña) en `localStorage` para no pedirla cada vez.
  - Todo lo demás pide `Authorization: Bearer <token>` y responde con `Cache-Control: no-store`:
    `GET /` (las listas), `POST /lists`, `PATCH|DELETE /lists/:id`, `POST /lists/:id/items`,
    `PATCH|DELETE /items/:id` y `POST /preview` (leer el link de una tienda).
  - Validación pura y testeada (`validateList`, `validateChristmasItem`): links solo `http(s)` públicos
    (un `javascript:` en un href sería XSS), textos con largo máximo, precio entero opcional, y tope de
    30 personas y 60 regalos por persona (`CHRISTMAS_LIMITS`).
  - Comparación en tiempo constante. El login tiene un límite de intentos por IP (binding de rate
    limiting de Workers, 10 por minuto) para que no se pueda adivinar la contraseña a la fuerza.
  - Sin `FAMILY_PASSWORD` configurada, la API responde 503 y la página dice que todavía no está lista.
- La página pide `noindex` para que no aparezca en buscadores.

## Datos

```sql
christmas_lists (id, name, emoji, position)            -- una por persona
christmas_items (id, list_id, name, note, url, image_url, price, position)
```

`price` es opcional (CLP). Las imágenes se muestran con `referrerPolicy="no-referrer"` y un ícono si no
cargan, como en la wishlist.

## Página

Pensada para 360 px: pantalla de contraseña simple; después, chips con el nombre de cada persona (se
desplazan de lado si no caben, el último es "Agregar persona") y las tarjetas de sus regalos (imagen,
nombre con link, precio, nota) con lápiz y basurero. Abajo, "Agregar regalo para …". Un solo
formulario abierto a la vez. Botón para salir (borra el token).

## Pasos

1. [x] Plan.
2. [x] Migración `0009_christmas.sql`, lógica pura del token (con tests) y API pública.
3. [x] Página `/navidad` y link desde la Wishlist.
4. [x] Editable por la familia y link "crismas" en el portafolio.
5. [ ] Cargar las listas reales (`private/navidad.sql`) y `FAMILY_PASSWORD` en producción.
