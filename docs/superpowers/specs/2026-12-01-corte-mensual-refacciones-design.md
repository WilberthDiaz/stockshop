# Corte mensual de refacciones — diseño corto

Fecha: 2026-12-01 · Proyecto: StockShop / Refrigeración El Gallo · Estado: **borrador para aprobación**

## Para qué

Saber al cierre de cada mes qué pasó con las refacciones: cuántas había, cuántas entraron, cuántas salieron (sobre todo a reparaciones) y cuántas quedan, y **cuánto costó** lo que salió. Hoy eso solo se ve pieza por pieza en el historial.

El dueño aprobó la propuesta el 2026-12-01 ("adelante con el corte mensual"):

- Se elige el **mes**, y por cada refacción se ve la **existencia al inicio**, las **entradas**, las **salidas** (separadas en reparación, venta y merma), los **ajustes** y la **existencia al final**.
- Abajo van los **totales**: cuántas piezas salieron a reparaciones y cuánto costaron, a precio de costo.
- Se puede **imprimir o guardar en PDF**, igual que los recibos de nómina.

## Metas

1. Pantalla **Inventario → Corte mensual** (`/admin/inventario/corte`), con un selector de mes. Por defecto, el mes actual, "al día de hoy".
2. Una fila por refacción: SKU, nombre, existencia al inicio, entradas, salidas a reparación, salidas por venta, merma, ajustes y existencia al final.
3. Totales en piezas y **en pesos a costo** por cada columna; destacado, **"Salió a reparaciones: N piezas · $X"**.
4. Filtro por categoría. Por defecto se muestran solo las piezas que tuvieron movimiento en el mes, con un interruptor para ver también las que no se movieron pero tienen existencia.
5. Botón **Imprimir / PDF**, con el encabezado del negocio y el mes, y el mismo estilo de impresión que los recibos de nómina.
6. Al hacer clic en una refacción se abre su historial (el que ya existe), filtrado a ese mes.

## Fuera de alcance

- "Cerrar" el mes (congelarlo como la nómina). El corte se calcula siempre desde los movimientos, que no se editan ni se borran, así que un mes pasado no cambia.
- Exportar a Excel.
- Ligar las salidas a una orden de servicio; eso viene con el módulo de Servicios.

## Anti-metas

- Que la cuenta no cuadre: en cada fila, **inicio + entradas − salidas ± ajustes = final** debe cumplirse siempre, y el final del mes actual debe ser igual a la existencia de hoy.
- Que un cambio de costo de hoy altere los pesos de un mes pasado (ver "Costo").
- Que el costo se vea en la tienda pública (ya no se envía; se mantiene así).

## Enfoques

| Enfoque | Decisión |
|---|---|
| **1. Calcularlo al momento desde los movimientos** (cada movimiento guarda la existencia antes y después) | **Elegido**: no duplica datos y siempre cuadra con el historial |
| 2. Guardar una "foto" del inventario al cierre de cada mes | Descartado por ahora: necesita una tarea programada y puede no coincidir con el historial |
| 3. Exportar los movimientos a Excel y que el dueño arme el corte | Descartado: es lo que se quiere evitar |

## Cómo se calcula

- **Mes** en hora del centro de México (`America/Mexico_City`): del día 1 a las 00:00 al último día a las 23:59. *(Decisión de Claude: el taller está en Coatzacoalcos y las fechas del panel ya se ven en esa hora.)*
- **Existencia al inicio:** el `stockAfter` del último movimiento antes del mes, o 0 si no hay ninguno.
- **Existencia al final:** el `stockAfter` del último movimiento hasta el fin del mes, o la existencia al inicio si no se movió.
- **Entradas:** `ENTRADA` (compra, devolución e inventario inicial). **Salidas:** `SALIDA` separadas por motivo (`USO_REPARACION`, `VENTA`, `MERMA`). **Ajustes:** `AJUSTE` (conteo físico), con signo.

## Costo

*(Decisión de Claude.)* El costo hoy solo existe en el producto y cambia cuando se edita. Para que los pesos de un mes no cambien después:

- `StockMovement` gana `unitCost`, el costo de la pieza **en el momento del movimiento**. Se llena solo en cada movimiento nuevo.
- Los movimientos anteriores a este cambio no lo tienen. Para ellos se usa el **costo actual** del producto, y el corte lo avisa: "Algunas piezas usan el costo actual porque sus movimientos son anteriores al 2 dic 2026".

## Permisos

El corte lo ven **ADMIN y SUPERADMIN**, igual que el inventario, que ya muestra el costo a los dos.

## Cómo se comprueba

1. Pruebas de la API con movimientos en varios meses: el inicio, las entradas, las salidas por motivo, los ajustes y el final cuadran, y movimientos del 30 a las 23:30 o del 1 a las 00:10 (hora de México) caen en el mes correcto.
2. En el mes actual, la existencia final de cada pieza es igual a su existencia en Inventario.
3. Un movimiento nuevo guarda su `unitCost`; si después se cambia el costo del producto, el corte de ese mes no cambia.
4. La impresión cabe en hoja carta y se ve bien en celular y computadora.
5. `pnpm --filter api test`, y el build y el lint de la web, pasan.
