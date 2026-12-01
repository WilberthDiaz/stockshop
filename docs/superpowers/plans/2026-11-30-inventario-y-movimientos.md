# Inventario con movimientos — plan de implementación (Parte 2)

> **Para agentes:** SUB-SKILL REQUERIDA: superpowers:executing-plans (elegido por el usuario) o superpowers:subagent-driven-development. Los pasos usan casillas (`- [ ]`).

**Meta:** el personal da de alta refacciones y registra **entradas, salidas y ajustes**. La existencia solo cambia así: nunca queda negativa ni pierde cambios. Cada alta, edición y movimiento queda en la auditoría. La pantalla de Inventario sigue `Admin — inventario.pdf`.

**Arquitectura:**
- Un modelo `StockMovement` que no se edita ni se borra.
- `MovementsService.register(actor, productId, dto)` hace todo dentro de una transacción interactiva:
  1. bloquea la fila con `SELECT … FOR UPDATE`;
  2. calcula el delta y valida que la existencia no quede negativa;
  3. actualiza la existencia;
  4. crea el movimiento;
  5. registra la auditoría con `AuditService.record(tx, …)`.
- `ProductsService` y `CategoriesService` también auditan dentro de una transacción.
- La web agrega Inventario (cifras, filtros, tabla), el formulario de producto con su historial, el diálogo de movimiento y una pantalla mínima de Categorías.

**Tecnologías:** las mismas de la Parte 1.

**Spec:** `docs/superpowers/specs/2026-11-30-admin-inventario-auditoria-design.md`, secciones "Reglas de inventario", "API nueva o cambiada" y "Pantallas".

## Restricciones globales

- Todo lo de la Parte 1 sigue vigente: español, tokens, auditoría en la misma transacción, `pnpm --filter api test`.
- Motivos válidos por tipo:

  | Tipo | Motivos |
  |---|---|
  | ENTRADA | INVENTARIO_INICIAL, COMPRA, DEVOLUCION |
  | SALIDA | USO_REPARACION, VENTA, MERMA |
  | AJUSTE | CONTEO_FISICO |

  `INVENTARIO_INICIAL` **solo** se crea al dar de alta un producto con existencia. No se acepta en el endpoint.
- La nota es obligatoria en `USO_REPARACION`, `MERMA` y `CONTEO_FISICO` (de 1 a 300 caracteres, ya recortada) y opcional en los demás motivos.
- Cantidades: entrada y salida, un entero entre 1 y 100000. Ajuste, una `countedStock` entera entre 0 y 100000. Un ajuste sin diferencia responde 400 `No hay diferencia con la existencia actual`.
- Una salida mayor a la existencia responde 409 `Solo hay N piezas` (con "Solo hay 1 pieza" cuando N = 1).
- Los movimientos son inmutables: no existen endpoints para editarlos ni borrarlos.
- `DELETE /admin/products/:id` responde 409 `Este producto tiene movimientos: archívalo en lugar de borrarlo` si tiene movimientos.
- "Stock bajo" significa `0 < stock <= minStock`, y "Agotado" significa `stock = 0`. Las cifras del resumen no cuentan los `ARCHIVED`.
- Los `Decimal` (precio y costo) van en `changes` como texto, por ejemplo `{ price: { from: '90', to: '95' } }`.

## Foco de revisión

1. **El seed vuelve a escribir la existencia.** Hoy `upsert` manda `stock` en `update`, así que correr `pnpm db:seed` cambiaría la existencia sin movimiento. La Tarea 2 lo prueba.
2. **Productos del seed sin historial.** Hoy tienen existencia pero ningún movimiento, y en la auditoría no "cuadran". La Tarea 2 crea su `INVENTARIO_INICIAL`.
3. **Doble clic en "Registrar" o dos personas a la vez.** No debe perderse ninguna salida ni quedar la existencia negativa. Hay una prueba de concurrencia real en la Tarea 4.
4. **Un ajuste mientras otra salida está en curso.** Se calcula con la existencia ya bloqueada, no con la que el usuario vio en pantalla. La Tarea 4 lo cubre.
5. **Una nota con solo espacios en un motivo que exige nota.** Debe responder 400. La Tarea 3 lo prueba.

---

### Tarea 1: Modelo `StockMovement`

**Archivos:** `apps/api/prisma/schema.prisma` y la migración `<fecha>_stock_movements`.

**Interfaces:**
- Produce `enum MovementType`, `enum MovementReason` y `model StockMovement`, exactamente como en el spec, más:
  - `product Product @relation(onDelete: Restrict)` y `user User @relation(onDelete: Restrict)`
  - `Product.movements StockMovement[]` y `User.movements StockMovement[]`
  - `@@map("stock_movements")`

- [ ] **Paso 1:** schema y `pnpm db:migrate --name stock_movements`. Se espera "in sync".
- [ ] **Paso 2:** `npx tsc --noEmit` termina sin errores.
- [ ] **Paso 3:** Commit `feat(api): modelo de movimientos de stock`.

### Tarea 2: El seed respeta los movimientos

**Archivos:** `apps/api/prisma/seed.ts`.

**Interfaces:**
- Consume `seedSuperadmin()` (Parte 1), que ahora devuelve `Promise<number | null>` con el id del superusuario.
- Produce lo siguiente:
  - El `upsert` de productos **no** manda `stock` en `update`.
  - Al **crear** un producto con `stock > 0`, y también si ya existe con `stock > 0` pero sin movimientos, se crea un `StockMovement` `ENTRADA / INVENTARIO_INICIAL` con `stockBefore 0`, `stockAfter = stock`, la nota `Carga inicial (seed)` y el usuario del superusuario.
  - Si no hay superusuario, los movimientos se omiten y se imprime un aviso.
  - Siguiendo el spec, lo que hace el seed no se audita.

- [ ] **Paso 1:** implementar.
- [ ] **Paso 2: Verificación.**
  1. `pnpm db:seed` dos veces.
  2. `select count(*) from stock_movements` = número de productos con stock > 0 (10). La segunda corrida no agrega más.
  3. Cambiar a mano `stock` de `REF-BIM01` a 99 en la base y correr el seed: sigue en 99.
  4. Regresarlo a 25 en la base.
- [ ] **Paso 3:** Commit `feat(api): el seed no pisa existencias y carga su inventario inicial`.

### Tarea 3: Registrar movimientos

**Archivos:**
- Crear:
  - `apps/api/src/movements/movements.module.ts`
  - `apps/api/src/movements/movements.service.ts`
  - `apps/api/src/movements/movements.controller.ts`
  - `apps/api/src/movements/dto/create-movement.dto.ts`
  - `apps/api/src/movements/dto/movements-query.dto.ts`
  - `apps/api/src/movements/movement-rules.ts`
- Prueba: `apps/api/src/movements/movement-rules.spec.ts` y `apps/api/src/movements/movements.service.spec.ts`
- Modificar: `audit.service.ts` (`AuditAction` + `'STOCK_MOVEMENT'`) y `app.module.ts`.

**Interfaces:**
- `CreateMovementDto { type: MovementType; reason: MovementReason; quantity?: int 1..100000; countedStock?: int 0..100000; note?: string, MaxLength(300) }`
- `movement-rules.ts`:
  - `REASONS_BY_TYPE: Record<MovementType, MovementReason[]>`
  - `REASON_LABEL: Record<MovementReason, string>`, en español: Inventario inicial, Compra a proveedor, Devolución de cliente, Uso en reparación, Venta, Merma, Conteo físico
  - `validateMovement(dto): { note: string | null }`. Lanza `BadRequestException` con estos mensajes:
    - `El motivo no corresponde al tipo de movimiento`
    - `El inventario inicial solo se registra al dar de alta el producto`
    - `Indica la cantidad`
    - `Indica la existencia contada`
    - `Escribe una nota para este motivo`
  - `deltaFor(dto, currentStock): number`. Con un 0 en un ajuste lanza 400 `No hay diferencia con la existencia actual`.
- `MovementsService`:
  - `register(actor: SessionUser, productId: number, dto): Promise<MovementView>`. Si el producto no existe, 404 `El producto N no existe`. Si no alcanza la existencia, 409.
  - `findByProduct(productId, query: PaginationQueryDto): Promise<Paginated<MovementView>>`, del más reciente al más viejo.
- `MovementView = { id, type, reason, quantity, stockBefore, stockAfter, note, createdAt, user: { id, name } }`
- Auditoría: `STOCK_MOVEMENT`, `entityType 'product'`, `entityId productId`, `changes { stock: { from, to } }`, y un `summary` como estos:
  - `Entrada de 3 · Compresor 1/5 HP R-134a 115 V (Compra a proveedor)`
  - `Salida de 1 · … (Uso en reparación: Reparación refri Mabe, Sr. Pérez)`
  - `Ajuste de -1 · … (Conteo físico: …)`
- Rutas: `POST /admin/products/:id/movements` y `GET /admin/products/:id/movements?page&limit`, para ADMIN y SUPERADMIN.

- [ ] **Paso 1: pruebas de reglas que fallan.**

```ts
it.each([
  ['ENTRADA', 'VENTA'], ['SALIDA', 'COMPRA'], ['AJUSTE', 'MERMA'],
])('400 si %s lleva el motivo %s', (type, reason) =>
  expect(() => validateMovement({ type, reason, quantity: 1 } as never))
    .toThrow('El motivo no corresponde al tipo de movimiento'));
it('400 si piden INVENTARIO_INICIAL por el endpoint', () =>
  expect(() => validateMovement({ type: 'ENTRADA', reason: 'INVENTARIO_INICIAL', quantity: 1 } as never))
    .toThrow('El inventario inicial solo se registra al dar de alta el producto'));
it.each(['USO_REPARACION', 'MERMA'])('400 si %s no trae nota (o solo espacios)', (reason) =>
  expect(() => validateMovement({ type: 'SALIDA', reason, quantity: 1, note: '   ' } as never))
    .toThrow('Escribe una nota para este motivo'));
it('recorta la nota y la deja null si es opcional y viene vacía', () => {
  expect(validateMovement({ type: 'ENTRADA', reason: 'COMPRA', quantity: 2, note: '  ' } as never)).toEqual({ note: null });
  expect(validateMovement({ type: 'ENTRADA', reason: 'COMPRA', quantity: 2, note: ' Fact A-1 ' } as never)).toEqual({ note: 'Fact A-1' });
});
it('400 si entrada/salida no trae quantity, o ajuste no trae countedStock', () => {
  expect(() => validateMovement({ type: 'SALIDA', reason: 'VENTA' } as never)).toThrow('Indica la cantidad');
  expect(() => validateMovement({ type: 'AJUSTE', reason: 'CONTEO_FISICO', note: 'x' } as never)).toThrow('Indica la existencia contada');
});
it('delta: entrada +, salida −, ajuste = contada − actual', () => {
  expect(deltaFor({ type: 'ENTRADA', quantity: 3 } as never, 5)).toBe(3);
  expect(deltaFor({ type: 'SALIDA', quantity: 2 } as never, 5)).toBe(-2);
  expect(deltaFor({ type: 'AJUSTE', countedStock: 4 } as never, 5)).toBe(-1);
  expect(() => deltaFor({ type: 'AJUSTE', countedStock: 5 } as never, 5)).toThrow('No hay diferencia con la existencia actual');
});
```

- [ ] **Paso 2:** `pnpm --filter api test -- movement-rules`. Se espera FAIL.
- [ ] **Paso 3:** implementar `movement-rules.ts`. Se espera PASS.
- [ ] **Paso 4: pruebas del servicio que fallan.** Usan un mock de `tx` con `$queryRaw` (que devuelve `[{ id, name, stock }]` o `[]`), `product.update`, `stockMovement.create` y `audit.record`.

```ts
it('404 si el producto no existe', ...);                                    // $queryRaw → []
it('409 "Solo hay 2 piezas" si la salida es mayor', ...);                  // stock 2, SALIDA 3; no llama update ni create
it('"Solo hay 1 pieza" en singular', ...);
it('salida: actualiza a stock−n, crea el movimiento con before/after y audita STOCK_MOVEMENT', ...);
//   expect(tx.product.update).toHaveBeenCalledWith({ where: { id: 1 }, data: { stock: 4 } })
//   expect(create.data).toMatchObject({ type: 'SALIDA', reason: 'USO_REPARACION', quantity: -1, stockBefore: 5, stockAfter: 4, note: 'Reparación refri Mabe, Sr. Pérez', userId: 2 })
//   expect(audit).toMatchObject({ action: 'STOCK_MOVEMENT', entityType: 'product', entityId: 1,
//     summary: 'Salida de 1 · Compresor (Uso en reparación: Reparación refri Mabe, Sr. Pérez)', changes: { stock: { from: 5, to: 4 } } })
it('ajuste usa la existencia bloqueada, no la que vio el usuario', ...);  // $queryRaw stock 7, countedStock 4 → quantity -3, before 7
```

- [ ] **Paso 5:** implementar el servicio, el DTO, el controlador y el módulo. El bloqueo se hace con `tx.$queryRaw<{ id: number; name: string; stock: number }[]>` y la consulta `SELECT id, name, stock FROM products WHERE id = ${productId} FOR UPDATE`.
- [ ] **Paso 6:** `pnpm --filter api test`. Se espera PASS en todo.
- [ ] **Paso 7:** Commit `feat(api): entradas, salidas y ajustes de stock`.

### Tarea 4: Concurrencia y atomicidad contra la base real

**Archivos:**
- Crear `apps/api/test/movements.e2e-spec.ts`.
- Modificar `apps/api/test/jest-e2e.json` si hace falta (ESM o `ts-jest`, como en las pruebas unitarias).

**Interfaces:**
- Consume `MovementsService` con `PrismaService` real (desde `.env`) y `AuditService`.
- Los datos de prueba llevan el SKU `TEST-MOV-<timestamp>` y un usuario `test-mov-<timestamp>@elgallo.test`. Al final se borran en `afterAll`: primero los movimientos, luego la auditoría, el producto y el usuario.

- [ ] **Paso 1: escribir las pruebas.**
  - **"dos salidas simultáneas sobre existencia 1":** dos `register(SALIDA 1, VENTA)` con `Promise.allSettled`. Una cumple y la otra falla con 409. La existencia queda en 0 y hay exactamente 1 movimiento de SALIDA.
  - **"si la auditoría falla, no queda movimiento ni cambia la existencia":** con un `AuditService` cuyo `record` lanza un error, `register` se rechaza. La existencia y el número de movimientos quedan igual que antes.
- [ ] **Paso 2:** `pnpm --filter api test:e2e -- movements`. Se espera PASS. Para confirmar que la prueba de concurrencia sirve, cambiar el bloqueo por un `findUnique` normal: debe FALLAR (quedan 2 movimientos o existencia -1). Después se regresa el bloqueo.
- [ ] **Paso 3:** Commit `test(api): concurrencia y atomicidad de movimientos`.

### Tarea 5: Productos con auditoría, resumen y filtro de existencia

**Archivos:**
- Modificar:
  - `products.service.ts` y `products.controller.ts`
  - `dto/admin-products-query.dto.ts`: `stock?: 'low' | 'out'`, que reemplaza a `lowStock`
  - `audit.service.ts`: agregar `PRODUCT_CREATED`, `PRODUCT_UPDATED` y `PRODUCT_DELETED` a `AuditAction`
- Prueba: `apps/api/src/products/products.service.spec.ts`

**Interfaces:**
- `create(actor, dto)`:
  - Transacción con el producto, y si `stock > 0`, un movimiento `ENTRADA / INVENTARIO_INICIAL` (nota `Alta del producto`), más la auditoría `PRODUCT_CREATED` con el summary `Dio de alta Compresor 1/5 HP (REF-CMP15) con 4 piezas`.
- `update(actor, id, dto)`:
  - Calcula `changes` solo de los campos que cambian (precio y costo como texto, `specs` como JSON). Si nada cambió, no escribe auditoría.
  - El summary es `Editó Compresor 1/5 HP (REF-CMP15)`.
  - Si `status` pasa a `ARCHIVED`, el summary es `Archivó …`. Si pasa a `PUBLISHED`, `Publicó …`.
- `remove(actor, id)`:
  - 409 si tiene movimientos.
  - Si no, borra y audita `PRODUCT_DELETED`.
- `summary(): Promise<{ total; lowStock; outOfStock; published }>`. Ninguna cifra cuenta los `ARCHIVED`.
- Rutas: `GET /admin/products/summary` (declarada **antes** de `:id`) y `stock=low|out` en el listado.

- [ ] **Paso 1: pruebas que fallan.**
  - "alta con existencia crea INVENTARIO_INICIAL y PRODUCT_CREATED"
  - "alta con existencia 0 no crea movimiento"
  - "editar precio audita `{ price: { from: '90', to: '95' } }`"
  - "editar sin cambios no audita"
  - "archivar usa el summary 'Archivó …'"
  - "borrar con movimientos responde 409 con el mensaje del spec"
  - "summary excluye ARCHIVED", con `count` llamado usando `status: { not: 'ARCHIVED' }`
  - "stock=low filtra `0 < stock <= minStock`"
- [ ] **Paso 2:** ver que fallan.
- [ ] **Paso 3:** implementar.
- [ ] **Paso 4:** `pnpm --filter api test`. Se espera PASS.
- [ ] **Paso 5:** Commit `feat(api): productos con auditoría, resumen y filtro de existencia`.

### Tarea 6: Categorías con auditoría

**Archivos:** `categories.service.ts`, `categories.controller.ts`, `audit.service.ts` (`CATEGORY_CREATED`, `CATEGORY_UPDATED` y `CATEGORY_DELETED`). Prueba: `categories.service.spec.ts`.

**Interfaces:** `create(actor, dto)`, `update(actor, id, dto)` y `remove(actor, id)` usan una transacción y auditoría. Los summary son `Creó la categoría Lavadoras`, `Editó la categoría Lavadoras` y `Borró la categoría Lavadoras (2 productos quedaron sin categoría)`.

- [ ] **Paso 1:** pruebas de los tres summary y de que el borrado cuenta los productos afectados. Ver que fallan.
- [ ] **Paso 2:** implementar. `pnpm --filter api test` debe pasar.
- [ ] **Paso 3:** Commit `feat(api): categorías con auditoría`.

### Tarea 7: Pantalla de Inventario

**Archivos:**
- Crear:
  - `apps/web/src/admin/inventory/inventory-api.ts`
  - `apps/web/src/admin/inventory/InventoryPage.tsx`
  - `apps/web/src/admin/inventory/StockCell.tsx`
- Modificar:
  - `App.tsx`: `inventario` pasa a `InventoryPage`, y se borra `AdminHomePage`
  - `admin.css`

**Interfaces:**
- Tipos:
  - `AdminProduct`: los campos de la API, con `price` y `cost` como texto.
  - `InventorySummary`, `MovementView` y `Paginated`.
- Hooks bajo `['admin', 'products', …]`:
  - `useInventory(filters)`
  - `useInventorySummary()`
  - `useAdminCategories()`
  - `useProduct(id)`
  - `useMovements(id, page)`
  - `useCreateProduct()`, `useUpdateProduct()` y `useRegisterMovement()`, que invalidan `['admin', 'products']`.
- La pantalla sigue el PDF:
  - Título y el texto "Lo que cambies aquí se actualiza en la tienda."
  - Los botones "Categorías" (secundario) y "Nuevo producto" (rojo).
  - 4 tarjetas: Productos registrados, Con stock bajo, Agotados y Publicados en la tienda.
  - Filtros (Buscar por nombre o SKU, Categoría, Existencia: Todas, Stock bajo o Agotados) guardados en la URL (`useSearchParams`) para que sobrevivan a la recarga.
  - Columnas de la tabla: Producto, SKU, Categoría, Existencia, Precio, En la tienda y Acción.
    - Existencia: número, barra y etiqueta "Stock bajo" o "Agotado". La barra se llena en proporción a `minStock × 3`, con un tope de 100 %. Va en azul, y en rojo con stock bajo.
    - En la tienda: Publicado, Borrador o Archivado.
    - Acción: Editar y Movimiento.
  - Pie de tabla: "Mostrando 1–12 de N" con Anterior y Siguiente.
- `StockCell({ stock, minStock })`.

- [ ] **Paso 1:** implementar.
- [ ] **Paso 2:** `pnpm --filter web build` y `pnpm --filter web lint` terminan sin errores.
- [ ] **Paso 3: Verificación en navegador.**
  - Las cifras coinciden con la base.
  - El filtro "Agotados" muestra solo la transmisión.
  - Buscar "timer" deja 2.
  - En 375 px la tabla se desliza sin romper la página.
- [ ] **Paso 4:** Commit `feat(web): pantalla de inventario`.

### Tarea 8: Alta y edición de producto con historial

**Archivos:**
- Crear:
  - `apps/web/src/admin/inventory/ProductFormPage.tsx`
  - `apps/web/src/admin/inventory/SpecsEditor.tsx`
  - `apps/web/src/admin/inventory/MovementHistory.tsx`
- Modificar: `App.tsx` (`inventario/nuevo` e `inventario/:id`).

**Interfaces:**
- Campos del formulario:
  - SKU (en mayúsculas, con la validación de la API)
  - Nombre
  - Categoría (select)
  - Descripción
  - Imagen (URL o ruta), con su vista previa
  - Costo y Precio (number, step 0.01)
  - Stock mínimo
  - Estado (Borrador, Publicado o Archivado)
  - Ficha técnica (`SpecsEditor`, con filas de label y value más los botones agregar y quitar, hasta 12)
- La **existencia inicial** solo se pide al crear.
- Al editar:
  - La existencia aparece como texto con el botón "Registrar movimiento" (el diálogo es la Tarea 9).
  - Debajo, `MovementHistory` con las columnas Fecha, Tipo, Cantidad, Antes→Después, Motivo y nota, y Usuario, paginado.
- Al guardar, aparece un aviso "Guardado". Al crear, lleva a `/admin/inventario/:id`. Los errores de la API van en `role="alert"`.

- [ ] **Paso 1:** implementar.
- [ ] **Paso 2:** build y lint terminan sin errores.
- [ ] **Paso 3: Verificación en navegador.**
  - Crear "Capacitor de arranque 88–108 µF" con 5 piezas: aparece en el historial como "Inventario inicial +5".
  - Editar su precio: en `audit_logs` queda el `from` y el `to`.
  - Un SKU repetido muestra el error.
- [ ] **Paso 4:** Commit `feat(web): alta y edición de producto con historial`.

### Tarea 9: Diálogo de movimiento

**Archivos:**
- Crear `apps/web/src/admin/inventory/MovementDialog.tsx`.
- Modificar `InventoryPage.tsx` (botón Movimiento), `ProductFormPage.tsx` y `admin.css`.

**Interfaces:**
- `MovementDialog({ product: { id; name; stock }, open, onClose })`, con el elemento `<dialog>` nativo y `showModal()`. No usa `alert` ni `confirm`.
  - Pestañas: Entrada, Salida y Ajuste.
  - El select de Motivo se filtra por tipo, con los textos de `REASON_LABEL`, copiados en la web.
  - "Cantidad", o "Existencia contada" en Ajuste.
  - "Nota", obligatoria según el motivo, con el placeholder `Ej. Reparación refri Mabe, Sr. Pérez`.
  - La vista previa `Existencia: 5 → 4` se pone roja y desactiva el botón si queda negativa.
  - El botón "Registrar" se desactiva mientras guarda, para que un doble clic no registre dos veces.
  - Al terminar, cierra y muestra el aviso "Movimiento registrado".

- [ ] **Paso 1:** implementar.
- [ ] **Paso 2:** build y lint terminan sin errores.
- [ ] **Paso 3: Verificación en navegador** (como María):
  - Salida de 1 compresor por "Uso en reparación" con su nota: la existencia baja, el historial lo muestra, y `audit_logs` dice "Salida de 1 · …".
  - Una salida de 99: el botón queda desactivado y, si se fuerza por API, responde 409.
  - Un ajuste a la existencia actual: muestra "No hay diferencia…".
- [ ] **Paso 4:** Commit `feat(web): registrar entradas, salidas y ajustes`.

### Tarea 10: Categorías (pantalla mínima)

**Archivos:**
- Crear `apps/web/src/admin/inventory/CategoriesPage.tsx`.
- Modificar `App.tsx` (`inventario/categorias`) y `inventory-api.ts`.

**Interfaces:**
- Lista con nombre y número de productos, más un formulario de alta, edición en la misma fila y "Borrar".
- Borrar pide confirmación dentro de la fila ("¿Borrar Lavadoras? 2 productos quedarán sin categoría", con Sí, borrar y Cancelar).

- [ ] **Paso 1:** implementar.
- [ ] **Paso 2:** build y lint terminan sin errores.
- [ ] **Paso 3:** crear, renombrar y borrar una categoría de prueba. Quedan 3 registros `CATEGORY_*` en la auditoría.
- [ ] **Paso 4:** Commit `feat(web): administración de categorías`.
- [ ] **Paso 5:** actualizar la bitácora (Claude Doc "StockShop – Bitácora de desarrollo") con la Parte 2.

### Tarea 11: Pantalla de Auditoría (Parte 3, adelantada a pedido del usuario)

**Archivos:**
- Crear:
  - `apps/api/src/audit/audit.controller.ts`
  - `apps/api/src/audit/dto/audit-query.dto.ts`
  - `apps/web/src/admin/audit/AuditPage.tsx`
  - `apps/web/src/admin/audit/audit-api.ts`
- Modificar:
  - `audit.service.ts`: `findAll(query)`
  - `audit.module.ts`: el controlador
  - `AdminLayout.tsx`: Auditoría con enlace
  - `App.tsx`: `auditoria` con `RequireAuth roles={['SUPERADMIN']}`
- Prueba: `audit.service.spec.ts`, con filtros

**Interfaces:**
- `GET /admin/audit?userId&action&productId&from&to&page&limit`, solo SUPERADMIN.
  - `from` y `to` en formato `YYYY-MM-DD`, en la hora de México: `to` incluye todo ese día.
  - `productId` filtra `entityType='product' AND entityId`.
  - Orden: `createdAt desc, id desc`.
- Respuesta `Paginated<{ id, action, entityType, entityId, summary, changes, createdAt, user: { id, name, email } }>`.
- Pantalla:
  - Filtros de Usuario (los de `/admin/users`), Acción (Inicios de sesión, Usuarios, Productos, Movimientos, Categorías), Desde y Hasta. Se guardan en la URL.
  - Una lista con fecha y hora, usuario, una etiqueta de acción y el summary. Un botón "Ver cambios" despliega `changes` como "Precio: $90 → $95".
  - Paginación.

- [ ] **Paso 1: pruebas que fallan.**
  - "filtra por usuario y acción" (where `{ userId: 3, action: { in: ['STOCK_MOVEMENT'] } }`, cuando el grupo es 'movements')
  - "to incluye todo el día" (`lt` el día siguiente)
  - "productId filtra por entidad producto"
- [ ] **Paso 2:** implementar la API. `pnpm --filter api test` debe pasar.
- [ ] **Paso 3:** implementar la web. Build y lint terminan sin errores.
- [ ] **Paso 4: Verificación del flujo pedido.**
  1. María entra y da de alta un producto, registra una entrada y una salida, y edita un precio.
  2. El superusuario abre Auditoría, filtra por María y ve las 4 acciones con sus cambios.
- [ ] **Paso 5:** Commit `feat: pantalla de auditoría para el superusuario`.
