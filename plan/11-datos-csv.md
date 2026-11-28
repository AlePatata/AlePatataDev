# 11 — Datos: todos los movimientos en una tabla y exportar a CSV

Planificada el 2026-10-20. Adelanta "Exportar a CSV" de la [Fase 5](03-roadmap.md#fase-5--pulido).
Se trabaja en la rama `datos`: un commit por paso, con build, lint y tests limpios.

## Decisiones (2026-10-20)

- **Una página nueva, "Datos"** (`/app/datos`, solo la dueña), entre Gastos e Importar. Muestra **todos**
  los movimientos de todos los meses en una tabla tipo planilla: una fila por movimiento y una columna
  por campo, con encabezado fijo, orden por columna y filtros. Es de solo lectura: para editar está Gastos.
- **El CSV se arma en el navegador** con lo que muestra la tabla (mismos filtros y orden), en vez del
  `GET /api/export.csv` que proponía [02-arquitectura.md](02-arquitectura.md#api). Los datos ya están
  cargados y así "lo que veo es lo que exporto". Sin filtros, es la exportación completa.
- **Formato pensado para abrirlo en Excel en español**: separador `;`, UTF-8 con BOM (para las tildes),
  fechas `aaaa-mm-dd`, montos como enteros sin puntos (negativo = gasto). Google Sheets y Numbers también
  lo abren.
- Los textos que empiezan con `=`, `+`, `-` o `@` se exportan con un `'` delante, para que la planilla
  no los ejecute como fórmula (las descripciones vienen del banco y de comercios).

## Columnas

Fecha · Descripción · Monto · Categoría · Tipo (Gasto / Reembolso / Ingreso, según la categoría) ·
Cuenta · Cuota · Interno (Sí / No) · Origen (Cartola / Manual).

## Paso 1 — API (commit 1)

- `GET /api/transactions` sin `month` devuelve todos los movimientos (con `month`, igual que antes).
  Los demás filtros siguen funcionando.

Hecho 2026-10-20. Probado en local: sin `month` trae todos; `month=2026-09` filtra; `month=2026-13` → `400`.

## Paso 2 — CSV, lógica pura y tests (commit 2)

- `toCsv(header, rows)` en `src/app/csv.ts`: escapa comillas, `;` y saltos de línea, protege las
  fórmulas y agrega el BOM. Tests en `csv.test.ts`.

Hecho 2026-10-20.

## Paso 3 — Página Datos (commit 3)

- Filtros: búsqueda en la descripción (sin tildes ni mayúsculas), desde / hasta (mes), cuenta y categoría.
- Clic en un encabezado ordena por esa columna; otro clic invierte el orden. Por defecto, fecha descendente.
- Cantidad de filas y totales de cargos / abonos sin los internos, como en Gastos.
- Botón "Descargar CSV" → `movimientos-aaaa-mm-dd.csv`.
- En el celular la tabla se desplaza horizontalmente dentro de su tarjeta.

Hecho 2026-10-20. Build, lint y tests limpios.

Revisada en el navegador el 2026-11-28 (después de mergear `main`): 360px en claro y oscuro sin scroll
horizontal de la página, orden por columna, búsqueda sin tildes ("cafe" encuentra "Café") y descarga.
El CSV descargado trae BOM, `;` y CRLF; una descripción `=HYPERLINK("x"); Café "rico"` sale con `'`
delante, entre comillas y con las comillas dobladas. **Falta abrirlo en Excel / Google Sheets** para
confirmar a ojo.

## Paso 4 — Documentación

- `CLAUDE.md`, roadmap y [README.md](README.md). No hay migración nueva.

## Fuera de este cambio

- Exportar la wishlist, las categorías o las reglas (se puede agregar después con el mismo `toCsv`).
- Exportar a `.xlsx` (SheetJS ya está en el proyecto, si hace falta).
- Editar celdas desde la tabla.
