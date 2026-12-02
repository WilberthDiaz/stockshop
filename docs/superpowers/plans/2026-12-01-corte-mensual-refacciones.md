# Corte mensual de refacciones — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pantalla Inventario → Corte mensual: por mes, cada refacción con existencia al inicio, entradas, salidas (reparación, venta, merma), ajustes y existencia al final, con totales en piezas y en pesos a costo, imprimible.

**Architecture:** El corte se calcula al momento desde `stock_movements` (cada movimiento ya guarda `stockBefore`/`stockAfter`). Una función pura resume los movimientos de una pieza; un servicio NestJS carga los datos del mes y la usa. Cada movimiento nuevo guarda `unitCost` para que los pesos de un mes no cambien al editar el costo del producto.

**Tech Stack:** NestJS + Prisma 7 + PostgreSQL (API, Jest), React + React Router + TanStack Query (web), pnpm.

**Spec:** `docs/superpowers/specs/2026-12-01-corte-mensual-refacciones-design.md`

## Global Constraints

- Todo texto visible en español de México.
- Mes en hora del centro de México: **UTC−6 fijo** (México quitó el horario de verano en 2022). Noviembre 2026 = `[2026-11-01T06:00:00Z, 2026-12-01T06:00:00Z)`.
- Montos del corte en **centavos enteros** en la API (como la nómina); la web los muestra con `formatPrice(centavos / 100)`.
- Salidas se muestran como números positivos; ajustes con signo.
- Lo ven `ADMIN` y `SUPERADMIN` (mismos guards que `movements.controller.ts`).
- El costo nunca se envía a la tienda pública.
- **Commits:** los hace el usuario. Cada tarea termina en un punto de revisión, sin `git commit`.

## Review Focus

1. Mes sin ningún movimiento → tabla vacía con "No hubo movimientos en noviembre 2026", totales en 0, no error. *(prueba en Tarea 3)*
2. `month` inválido (`2026-13`, `26-11`, vacío) o un mes que aún no empieza → 400 con mensaje claro. *(Tarea 3)*
3. Pieza creada a mitad de mes con `INVENTARIO_INICIAL` → inicio 0, entradas = lo inicial. *(Tarea 2)*
4. Pieza archivada con movimientos en el mes → sí aparece (el corte es histórico). *(Tarea 3)*
5. Movimiento a las 23:59 del 30 nov (hora México) cuenta en noviembre; uno a las 00:00 del 1 dic, en diciembre. *(Tarea 2)*

---

### Task 1: Cada movimiento guarda su costo (`unitCost`)

**Files:**
- Modify: `apps/api/prisma/schema.prisma` (model `StockMovement`)
- Create: `apps/api/prisma/migrations/20261202090000_movement_unit_cost/migration.sql`
- Modify: `apps/api/src/movements/movements.service.ts` (`applyInTx`)
- Test: `apps/api/src/movements/movements.service.spec.ts`

**Interfaces:**
- Produces: `StockMovement.unitCost: Decimal(10,2) | null`, el costo del producto en el momento del movimiento. `null` en los movimientos anteriores a esta migración.

- [ ] **Step 1: Prueba que falla** en `movements.service.spec.ts`, dentro de `describe('MovementsService.register')`: `it('guarda el costo de la pieza en el movimiento (unitCost)')`. El `$queryRaw` simulado devuelve `{ id, name, stock: 5, cost: '120.50' }`; se espera que `tx.stockMovement.create` reciba `data` con `unitCost: '120.50'`.
- [ ] **Step 2:** `pnpm --filter api test -- movements.service` → FALLA (`unitCost` no está en `data`).
- [ ] **Step 3:** Agregar `unitCost Decimal? @db.Decimal(10, 2)` a `StockMovement`, con el comentario "Costo de la pieza al momento del movimiento; null en los anteriores a dic 2026". La migración se escribe a mano: `ALTER TABLE "stock_movements" ADD COLUMN "unitCost" DECIMAL(10,2);`, con un comentario en español. Se aplica con `pnpm --filter api exec prisma migrate deploy` y luego `prisma generate`. En `applyInTx`, el `SELECT ... FOR UPDATE` también trae `cost`, y se pasa `unitCost: product.cost` al crear.
- [ ] **Step 4:** `pnpm --filter api test` → todo PASA (incluye las pruebas anteriores de movimientos).
- [ ] **Step 5:** Punto de revisión (sin commit).

### Task 2: Cálculo puro del corte

**Files:**
- Create: `apps/api/src/monthly-cut/monthly-cut.calc.ts`
- Test: `apps/api/src/monthly-cut/monthly-cut.calc.spec.ts`

**Interfaces:**
- Produces:
  ```ts
  export function monthRange(month: string): { from: Date; to: Date } // 'YYYY-MM', to exclusivo, UTC−6
  export interface CutMovement {
    type: 'ENTRADA' | 'SALIDA' | 'AJUSTE'
    reason: MovementReason
    quantity: number      // con signo
    stockBefore: number
    stockAfter: number
    unitCostCents: number | null
  }
  export interface CutNumbers {
    start: number; entries: number; repairOut: number; saleOut: number
    wasteOut: number; adjustments: number; end: number
    entriesCost: number; repairCost: number; saleCost: number; wasteCost: number // centavos
    usesCurrentCost: boolean
  }
  // movements en orden cronológico; startStock = existencia antes del mes
  export function summarizeProduct(startStock: number, movements: CutMovement[], currentCostCents: number): CutNumbers
  export function addTotals(rows: CutNumbers[]): Omit<CutNumbers, 'usesCurrentCost'>
  ```

- [ ] **Step 1: Pruebas que fallan:**
  - `monthRange('2026-11')` → `from` = `2026-11-01T06:00:00.000Z`, `to` = `2026-12-01T06:00:00.000Z`; `monthRange('2026-12').to` = `2027-01-01T06:00:00.000Z`.
  - `'cuadra: inicio + entradas − salidas + ajustes = final'`: inicio 4; ENTRADA +6 COMPRA (costo 10000), SALIDA −2 USO_REPARACION (10000), SALIDA −1 VENTA, SALIDA −1 MERMA, AJUSTE −1 → `entries 6, repairOut 2, saleOut 1, wasteOut 1, adjustments -1, end 5`, `repairCost 20000`.
  - `'pieza nueva a mitad de mes'`: inicio 0, ENTRADA +3 INVENTARIO_INICIAL → `start 0, entries 3, end 3`.
  - `'sin movimientos: final = inicio y todo en 0'`.
  - `'movimiento sin unitCost usa el costo actual y lo marca'`: unitCostCents null, currentCostCents 9500, SALIDA −2 USO_REPARACION → `repairCost 19000, usesCurrentCost true`.
  - `'addTotals suma cada columna'` con dos filas.
- [ ] **Step 2:** `pnpm --filter api test -- monthly-cut.calc` → FALLA (el módulo no existe).
- [ ] **Step 3:** Implementar en `monthly-cut.calc.ts`. `end` sale de `startStock` más la suma de `quantity` (no del último `stockAfter`), para que la regla de cuadre se cumpla por construcción. Los costos son `|quantity| × (unitCostCents ?? currentCostCents)`.
- [ ] **Step 4:** Las pruebas PASAN.
- [ ] **Step 5:** Punto de revisión.

### Task 3: API del corte y filtro por mes en el historial

**Files:**
- Create: `apps/api/src/monthly-cut/monthly-cut.module.ts`, `monthly-cut.controller.ts`, `monthly-cut.service.ts`, `dto/monthly-cut-query.dto.ts`
- Modify: `apps/api/src/app.module.ts` (registrar el módulo)
- Modify: `apps/api/src/movements/movements.service.ts` (`findByProduct`) y su DTO de query
- Test: `apps/api/test/monthly-cut.e2e-spec.ts` (base real; datos con prefijo `TEST-CUT`, se borran al terminar, como `movements.e2e-spec.ts`)

**Interfaces:**
- Consumes: `monthRange`, `summarizeProduct`, `addTotals` (Tarea 2); `StockMovement.unitCost` (Tarea 1).
- Produces: `GET /admin/inventory/monthly-cut?month=2026-11&categoryId=3&includeIdle=true` →
  ```ts
  interface MonthlyCutRow extends CutNumbers { productId: number; sku: string; name: string; category: string | null }
  interface MonthlyCut { month: string; rows: MonthlyCutRow[]; totals: Omit<CutNumbers,'usesCurrentCost'>; anyCurrentCost: boolean }
  ```
  Filas ordenadas por nombre. `GET /admin/products/:productId/movements?month=2026-11` filtra el historial a ese mes (sin `month`, igual que hoy).

- [ ] **Step 1: Pruebas que fallan** (e2e, llamando a `MonthlyCutService.build` como hace `movements.e2e-spec.ts`):
  - `'inicio y final salen de los movimientos'`: pieza con movimientos con `createdAt` forzado en oct (+5), nov (+3 COMPRA, −2 USO_REPARACION) y dic (−1). En nov: `start 5, entries 3, repairOut 2, end 6`.
  - `'límites del mes en hora de México'`: un movimiento en `2026-12-01T05:59:59Z` cuenta en nov; uno en `2026-12-01T06:00:00Z` no.
  - `'el costo queda fijo aunque cambie el del producto'`: se registra una salida con `MovementsService.register`, se cambia `product.cost` y `repairCost` del corte no cambia.
  - `'includeIdle: muestra piezas sin movimiento con su existencia'`: pieza con un único movimiento en oct (+4): sin `includeIdle` no aparece en nov; con `includeIdle`, `start 4, end 4`.
  - `'pieza archivada con movimientos sí aparece'`.
  - `'mes sin movimientos → rows [] y totales en 0'` (usar un mes como `2001-01`).
  - `'month inválido o futuro → BadRequestException'`: `'2026-13'` → "Escribe el mes como AAAA-MM"; el mes siguiente al actual → "Ese mes todavía no empieza".
  - `'mes actual: final = existencia de hoy'` para la pieza de prueba.
- [ ] **Step 2:** `pnpm --filter api test:e2e -- monthly-cut` → FALLA.
- [ ] **Step 3:** Implementar.
  - **DTO:** `month` con `@Matches(/^\d{4}-(0[1-9]|1[0-2])$/)` y el mensaje de arriba; `categoryId?` con `@Type(() => Number)`; `includeIdle?` se transforma con `value === 'true'`.
  - **Servicio:** (1) los movimientos del rango `[from, to)` con su producto, ordenados por `createdAt, id`; (2) el inicio de cada pieza = `stockBefore` de su primer movimiento del mes; (3) si `includeIdle`, para las piezas sin movimiento en el mes, el `stockAfter` del último movimiento antes de `from` (`distinct: ['productId']`, orden desc), omitiendo las que quedan en 0. `categoryId` filtra por `product.categoryId`. Costos: `Math.round(Number(decimal) * 100)`.
  - **Controller:** `@Controller('admin/inventory')`, `@Get('monthly-cut')`, con los mismos guards y `@Roles('ADMIN', 'SUPERADMIN')` que `movements.controller.ts`.
  - **Historial:** `findByProduct` acepta un `month` opcional, validado igual, y filtra `createdAt` con `monthRange`.
- [ ] **Step 4:** `pnpm --filter api test` y `pnpm --filter api test:e2e` PASAN.
- [ ] **Step 5:** Punto de revisión.

### Task 4: Pantalla "Corte mensual"

**Files:**
- Create: `apps/web/src/admin/inventory/monthly-cut-api.ts`, `apps/web/src/admin/inventory/MonthlyCutPage.tsx`
- Modify: `apps/web/src/App.tsx` (ruta perezosa `inventario/corte`, igual que las demás pantallas del panel)
- Modify: `apps/web/src/admin/inventory/InventoryPage.tsx` (botón "Corte mensual" junto a "Etiquetas")
- Modify: `apps/web/src/admin/inventory/MovementHistory.tsx` (prop opcional `month?: string`) y `ProductFormPage.tsx` (lee `?mes=` y se lo pasa)
- Modify: `apps/web/src/styles/inventory.css` (tabla e impresión)

**Interfaces:**
- Consumes: `GET /admin/inventory/monthly-cut` y `GET /admin/products/:id/movements?month=` (Tarea 3).
- Produces: `useMonthlyCut(month: string, categoryId: number | null, includeIdle: boolean)` en `monthly-cut-api.ts`, con los tipos `MonthlyCutRow` y `MonthlyCut` de la Tarea 3.

- [ ] **Step 1:** Implementar la pantalla:
  - **Título:** "Corte mensual de refacciones".
  - **Controles** (`no-print`): `<input type="month">` con `max` = mes actual y el mes actual por defecto; select de categoría ("Todas"); casilla "Mostrar también piezas sin movimiento"; botón "Imprimir / PDF" (`window.print()`).
  - **Tabla:** SKU · Pieza · Inicio · Entradas · Reparación · Venta · Merma · Ajustes · Final. Los ajustes llevan signo ("+2" / "−1"); el resto, número.
  - **Pie de la tabla:** totales en piezas y una fila de pesos a costo (Entradas, Reparación, Venta, Merma).
  - **Destacado** arriba de la tabla: "Salió a reparaciones: **N piezas · $X**".
  - **Aviso** si `anyCurrentCost`: "Algunas piezas usan el costo actual porque sus movimientos se registraron antes de que el sistema guardara el costo de cada movimiento."
  - **Mes actual:** el subtítulo dice "Noviembre 2026" y, si es el mes en curso, "al día de hoy".
  - **Sin filas:** "No hubo movimientos en noviembre 2026."
  - **Clic en una fila:** abre `/admin/inventario/:id?mes=2026-11`, y el historial de esa pieza muestra solo ese mes, con el aviso "Mostrando noviembre 2026 · Ver todo".
  - **Impresión:** encabezado con el nombre del negocio y el mes. La tabla cabe en hoja carta horizontal (`@page { size: letter landscape }` solo en esta pantalla, mediante una clase en el contenedor). En celular la tabla se desliza de lado sin romper la página.
- [ ] **Step 2:** `pnpm --filter web build` y `cd apps/web && npx oxlint` → sin errores.
- [ ] **Step 3: Verificación en el navegador** (sesión del usuario; Claude no escribe su contraseña):
  - El mes actual muestra los movimientos de hoy, y el final de cada pieza es igual a su existencia en Inventario.
  - Cambiar de mes y de categoría funciona.
  - La vista de impresión se ve bien.
  - El clic en una fila abre el historial filtrado.
- [ ] **Step 4:** Punto de revisión. Explicarle al usuario qué cambió, en español sencillo, y actualizar la bitácora.

## Self-review

- **Cobertura del diseño:**
  - Metas 1 a 5 → Tarea 4; meta 6 → Tareas 3 y 4.
  - Costo fijo → Tareas 1 y 3; hora de México → Tareas 2 y 3; permisos → Tarea 3.
  - Comprobaciones 1 a 3 → pruebas de las Tareas 2 y 3; comprobación 4 → Tarea 4, paso 3; comprobación 5 → Tareas 3 y 4.
- **Tipos:** `CutNumbers`, `MonthlyCutRow` y `MonthlyCut` se usan igual en las Tareas 2, 3 y 4. Los montos van en centavos en todas.
