# Admin de inventario con movimientos y auditoría — diseño

Fecha: 2026-11-30 · Proyecto: StockShop / Refrigeración El Gallo · Estado: **borrador para aprobación**

## Para qué

El taller necesita llevar el control real de sus refacciones. El personal (admins como "María") da de alta las piezas y registra cada entrada y salida. El dueño (superusuario) debe poder hacer una **auditoría** y ver qué hizo cada persona: "María cargó 3 compresores", "María sacó 1 compresor para la reparación del refri del Sr. Pérez", "María cambió el precio del bimetal".

El éxito es que en una auditoría **toda pieza que entró o salió tenga quién, cuándo, cuánto y por qué**, y que nadie pueda cambiar la existencia sin dejar rastro.

## Metas

1. Iniciar sesión con usuario y contraseña. Roles: `SUPERADMIN`, `ADMIN` y `CUSTOMER` (este último se reserva para después).
2. El superusuario crea, desactiva y reactiva admins, y les asigna o restablece la contraseña.
3. Los admins y el superusuario dan de alta y editan refacciones y categorías.
4. La existencia solo cambia con **movimientos**: entrada, salida o ajuste, con motivo y nota.
5. Cada acción del admin queda en una **bitácora de auditoría** que solo ve el superusuario, filtrable por usuario, fechas, tipo de acción y producto.
6. Las pantallas del admin siguen el diseño `Admin — inventario.pdf` y se adaptan a pantallas chicas y grandes.
7. El botón "Iniciar sesión" del encabezado de la tienda (ya hecho) lleva al login.

## Fuera de alcance (por ahora)

- Órdenes de reparación, clientes y equipos como entidades. La salida "Usado en reparación" lleva una **nota libre**.
- Registro de clientes, compras en línea y órdenes de venta (tareas 14 y 16 de la hoja de ruta). El modelo sí deja lugar para que una venta genere un movimiento.
- Avisos en tiempo real (WhatsApp, correo, push). El superusuario consulta la auditoría cuando quiere.
- Recuperar la contraseña por correo. Si alguien la olvida, el superusuario se la restablece.
- Pantallas de Resumen, Ventas y Proveedores. Aparecen en el menú como "Próximamente".
- Mostrar u ocultar los agotados en la tienda: decisión aparte, sigue pendiente.

## Anti-metas (si pasa esto, falló aunque "funcione")

- Que la existencia de un producto cambie **sin** un movimiento registrado, o que un movimiento se pueda editar o borrar.
- Que dos admins registren salidas al mismo tiempo y una se pierda, o que la existencia quede negativa.
- Que la bitácora diga algo que no pasó. El movimiento o cambio y su registro de auditoría se guardan juntos o no se guarda ninguno.
- Que un admin pueda ver la auditoría o crear usuarios, o que la tienda pública deje ver el costo.
- Que la contraseña quede guardada en texto plano o aparezca en la bitácora.

## Restricciones

- El stack que ya existe: NestJS 12 + Prisma 7 + Postgres 16 en `apps/api`, y Vite + React 19 + React Router 8 + TanStack Query en `apps/web`. En desarrollo la web habla con la API por el proxy `/api` de Vite (mismo origen).
- `ValidationPipe` global con `whitelist` y `forbidNonWhitelisted`. `PrismaExceptionFilter` ya traduce los errores P2002, P2025 y P2003.
- `UpdateProductDto` ya excluye `stock` a propósito (Tarea 4). Se mantiene así.
- Las dependencias nativas dan lata con `pnpm` y `allowBuilds`. Hay que preferir librerías en JS puro o el `crypto` de Node.
- El usuario es quien hace los commits: se deja todo listo para revisar y no se hace commit.
- Idioma de la interfaz y de los mensajes de error: español.

## Enfoques considerados

| Enfoque | Qué es | A favor | En contra |
|---|---|---|---|
| **1. Movimientos + bitácora (elegido)** | Tabla `StockMovement` (la verdad del inventario) + tabla `AuditLog` (quién hizo qué, para todo). Cada acción escribe en las dos dentro de una transacción. | Reportes de inventario con SQL normal ("salidas de bimetal en noviembre"). Historial por persona completo. | Dos tablas que mantener. |
| 2. Solo bitácora | Todo, incluido el stock, va a `AuditLog` como JSON. | Una sola tabla. | Las preguntas de inventario se vuelven difíciles: los números quedan como JSON. No sirve como fuente de verdad del stock. |
| 3. Event sourcing | La existencia se calcula sumando los eventos. | Auditoría perfecta por construcción. | Demasiado para este proyecto y para aprender. |

El usuario eligió el **enfoque 1** el 2026-11-30, en este orden: login → inventario → auditoría.

## Diseño

### Partes (cada una se puede usar sola)

1. **Login, roles y usuarios.** Cubre las tareas 10 y 11 de la hoja de ruta.
2. **Admin de inventario con movimientos.** Cubre las tareas 9 y 15 (Inventario).
3. **Pantalla de Auditoría.**

### Datos (Prisma)

```prisma
enum Role { SUPERADMIN ADMIN CUSTOMER }

model User {
  id           Int      @id @default(autoincrement())
  name         String
  email        String   @unique        // se guarda en minúsculas
  passwordHash String                  // nunca sale de la API
  role         Role     @default(ADMIN)
  isActive     Boolean  @default(true) // no se borran usuarios: la auditoría los referencia
  lastLoginAt  DateTime?               // columna "Último acceso" en Usuarios
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt
}

enum MovementType { ENTRADA SALIDA AJUSTE }

enum MovementReason {
  INVENTARIO_INICIAL  // ENTRADA automática al dar de alta con existencia
  COMPRA              // ENTRADA
  DEVOLUCION          // ENTRADA (cliente regresa pieza)
  USO_REPARACION      // SALIDA
  VENTA               // SALIDA (mostrador ahora; órdenes en línea después)
  MERMA               // SALIDA (dañada, defectuosa)
  CONTEO_FISICO       // AJUSTE
}

model StockMovement {
  id          Int            @id @default(autoincrement())
  productId   Int            // onDelete: Restrict
  type        MovementType
  reason      MovementReason
  quantity    Int            // con signo: +3 entrada, -1 salida, ±n ajuste
  stockBefore Int
  stockAfter  Int
  note        String?        // obligatoria en USO_REPARACION, MERMA y CONTEO_FISICO
  userId      Int            // onDelete: Restrict
  createdAt   DateTime       @default(now())
  @@index([productId, createdAt])
  @@index([createdAt])
}

model AuditLog {
  id         Int      @id @default(autoincrement())
  userId     Int                   // quién
  action     String                // PRODUCT_CREATED, PRODUCT_UPDATED, STOCK_MOVEMENT,
                                   // CATEGORY_CREATED/UPDATED/DELETED, USER_CREATED,
                                   // USER_UPDATED, USER_DEACTIVATED, USER_PASSWORD_RESET, LOGIN
  entityType String                // "product" | "category" | "user" | "movement"
  entityId   Int?
  summary    String                // texto en español listo para mostrar
  changes    Json?                 // { campo: { from, to } } — nunca contraseñas
  createdAt  DateTime @default(now())
  @@index([userId, createdAt])
  @@index([createdAt])
  @@index([entityType, entityId])
}
```

Qué tipo de movimiento acepta cada motivo:
- ENTRADA: INVENTARIO_INICIAL, COMPRA, DEVOLUCION.
- SALIDA: USO_REPARACION, VENTA, MERMA.
- AJUSTE: CONTEO_FISICO.

La API rechaza cualquier combinación que no esté en esta lista.

### Reglas de inventario

- **Alta de producto** con `stock > 0`: en la misma transacción se crea el producto, un movimiento `ENTRADA / INVENTARIO_INICIAL` y su registro de auditoría.
- **Entrada y salida**: el admin manda una cantidad positiva y el servidor le pone el signo. **Ajuste**: el admin manda la existencia contada y el servidor calcula la diferencia. Si es 0, responde 400 con "No hay diferencia".
- **Nunca negativo.** Una salida mayor a la existencia responde 409 con "Solo hay N piezas".
- **Sin cambios perdidos.** La existencia se actualiza de forma atómica: `UPDATE … SET stock = stock + Δ WHERE id = ? AND stock + Δ >= 0`, o con un bloqueo de fila dentro de la transacción. `stockBefore` y `stockAfter` salen de ese mismo paso, nunca de una lectura anterior.
- **Inmutables.** No hay endpoints para editar ni borrar movimientos. Un error se corrige con el movimiento contrario.
- **Los productos no se borran.** Se archivan (`status: ARCHIVED`). `DELETE /admin/products/:id` responde 409 si el producto tiene movimientos. El admin no muestra el botón de borrar, solo "Archivar".
- **Categorías:** se pueden borrar (los productos quedan sin categoría, como hoy), y el borrado se registra en la auditoría.
- **Archivados:** un producto archivado sigue aceptando movimientos (por ejemplo, sacar las piezas que quedaban), porque el estado solo controla si sale en la tienda.
- **Lo que hace el seed no se audita.** No tiene un usuario detrás, y la auditoría empieza con el primer inicio de sesión real.

### Autenticación y permisos

- **Contraseñas:** `scrypt` de `node:crypto` con sal aleatoria por usuario, comparadas con `timingSafeEqual`. Así no hay dependencia nativa. Mínimo 8 caracteres.
- **Sesión:** un JWT (`@nestjs/jwt`) dentro de una **cookie httpOnly** (`SameSite=Lax`, `Secure` en producción) que dura 8 horas. No hay refresh token: al día siguiente se vuelve a entrar. `JWT_SECRET` va en `.env`.
- **Endpoints:**
  - `POST /auth/login`: con usuario inactivo o credenciales malas responde 401 con un mensaje genérico. Tiene un límite de intentos con `@nestjs/throttler`, unos 5 por minuto por IP.
  - `POST /auth/logout`.
  - `GET /auth/me`: devuelve `{id, name, email, role}`.
- **Guards:** `AuthGuard` lee la cookie y verifica el token, y además confirma en la base que el usuario siga activo. Así, desactivar a alguien corta su acceso en su siguiente petición. `RolesGuard` con el decorador `@Roles(...)`. El rol también se toma **de la base**, no del token, para que un cambio de rol aplique de inmediato.
- **Cookie detrás del proxy:** la API pone la cookie con `path=/`. Vite reescribe `/api/auth/login` como `/auth/login`, y una cookie con `path=/auth` no se mandaría en `/api/...`. `SameSite=Lax` más el cuerpo JSON en todas las escrituras cubren CSRF para este caso.
  - `/admin/products/**` y `/admin/categories/**`: `ADMIN` o `SUPERADMIN`.
  - `/admin/users/**` y `/admin/audit/**`: solo `SUPERADMIN`.
  - `/store/**`: público, sin cambios.
- **Primer superusuario:** el seed lo crea a partir de `SUPERADMIN_EMAIL`, `SUPERADMIN_NAME` y `SUPERADMIN_PASSWORD` del `.env`. Si faltan esas variables, lo avisa y no lo crea. Ninguna contraseña queda escrita en el código.
- **El superusuario no se puede desactivar a sí mismo**, y siempre queda al menos un `SUPERADMIN` activo.

### API nueva o cambiada (resumen)

| Método y ruta | Quién | Qué hace |
|---|---|---|
| `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` | todos / con sesión | Sesión |
| `GET/POST /admin/users`, `PATCH /admin/users/:id` | SUPERADMIN | Lista, alta y edición de usuarios (nombre, rol, activo, nueva contraseña) |
| `GET /admin/products/summary` | ADMIN+ | Las 4 cifras del diseño: registrados, stock bajo, agotados, publicados |
| `GET /admin/products` | ADMIN+ | Ya existe. Se agrega el filtro `stock=low|out` |
| `POST /admin/products/:id/movements` | ADMIN+ | Registra un movimiento `{type, reason, quantity \| countedStock, note}` |
| `GET /admin/products/:id/movements` | ADMIN+ | Historial de esa pieza, paginado, del más reciente al más viejo |
| `GET /admin/audit` | SUPERADMIN | Bitácora con filtros `userId`, `from`, `to`, `action`, `productId`, paginada |
| Productos y categorías (POST, PATCH, DELETE) | ADMIN+ | Igual que hoy, más el registro de auditoría en la misma transacción |

### Pantallas (web)

- **`/login`**: correo y contraseña, con el error en español. Al entrar lleva a `/admin/inventario`. Si ya hay sesión, redirige directo.
- **Rutas `/admin/*`** con su propio `AdminLayout`, sin el encabezado de la tienda:
  - Menú lateral navy, como en el diseño: Resumen*, Inventario, Ventas*, Ver la tienda, Proveedores*, Usuarios (solo superusuario), Auditoría (solo superusuario). Los que llevan * dicen "Próximamente".
  - Abajo del menú, la tarjeta con nombre y correo del usuario y el botón "Cerrar sesión".
  - Sin sesión, `/admin/*` manda a `/login`. Con rol insuficiente, muestra "No tienes permiso".
- **Inventario** (`/admin/inventario`), según el PDF:
  - Título y botón rojo "Nuevo producto".
  - Las 4 tarjetas de cifras.
  - Buscador por nombre o SKU, filtro de Categoría y filtro de Existencia (todas, stock bajo, agotados).
  - Tabla con Producto, SKU, Categoría, Existencia (número, barra y etiqueta "Stock bajo" o "Agotado"), Precio, En la tienda (Publicado, Borrador u Oculto) y Acciones (Editar y Movimiento).
  - Paginación con Anterior y Siguiente.
- **Nuevo y editar producto** (`/admin/inventario/nuevo`, `/admin/inventario/:id`):
  - Formulario con SKU, nombre, categoría, descripción, imagen (URL o ruta), costo, precio, stock mínimo, estado y ficha técnica (`specs`, que ya existe).
  - La existencia inicial solo se captura al crear. Al editar se muestra en solo lectura con su botón "Registrar movimiento".
  - En la página de edición va el **historial de movimientos** de la pieza.
- **Registrar movimiento**: un diálogo con pestañas Entrada, Salida y Ajuste.
  - Motivo, cantidad (en Ajuste, "existencia contada") y nota.
  - La nota es obligatoria según el motivo, con un texto de ayuda: "Ej. Reparación refri Mabe, Sr. Pérez".
  - Muestra la vista previa "Existencia: 5 → 4".
- **Usuarios** (`/admin/usuarios`): tabla con nombre, correo, rol, activo y último acceso, más el alta de admin y las acciones desactivar, reactivar y restablecer contraseña.
- **Auditoría** (`/admin/auditoria`):
  - Lista cronológica: fecha, usuario, acción, `summary` y el detalle de cambios al expandir.
  - Filtros por usuario, rango de fechas, tipo de acción y producto, paginada.
- **Estilos:**
  - Lo del admin usa tokens: un `styles/tokens.css` nuevo con paleta base y tokens de uso, extraídos del `:root` actual. No lleva colores escritos a mano.
  - El menú lateral se vuelve barra superior con menú desplegable por debajo de unos 900 px.
  - La tabla se desliza de lado en pantallas chicas, sin romper la página.
  - La refactorización completa de la tienda a tokens sigue siendo una tarea aparte.

### Pruebas

- **Unitarias (Jest, en la API):**
  - Reglas de movimientos: signo, motivo válido por tipo, salida mayor a la existencia, ajuste sin diferencia y nota obligatoria.
  - Hash y verificación de contraseña.
  - Que `AuditLog.changes` nunca incluya `passwordHash`.
- **Integración contra la base local:**
  - Dos salidas simultáneas sobre una existencia de 1: una pasa y la otra recibe 409, y la existencia termina en 0.
  - Un error a la mitad no deja el movimiento sin su registro de auditoría, ni al revés.
- **Permisos:** un ADMIN recibe 403 en `/admin/users` y `/admin/audit`. Sin cookie, 401 en `/admin/*`. Un usuario desactivado recibe 401 aunque tenga un token vigente.
- **Manual en el navegador:** el flujo completo (superusuario crea a María → María entra, da de alta y saca una pieza → el superusuario ve todo en la auditoría), en celular y en monitor grande.

## Decisiones tomadas por Claude (revísalas)

1. La salida para reparación usa **nota libre** y no queda ligada a una orden.
2. Contraseñas con `scrypt` de Node, no con `bcrypt` ni `argon2`, para evitar dependencias nativas.
3. Sesión en **cookie httpOnly** de 8 h, no en `localStorage`, para que un script malicioso no pueda robarla.
4. Los **admins sí ven y editan todo del producto**, incluidos el costo y el precio, y ven el historial de movimientos de cada pieza. Cada cambio de precio o costo queda en la auditoría con su valor anterior y el nuevo. Solo la auditoría general y los usuarios son exclusivos del superusuario.
5. Los productos se archivan y nunca se borran, y los usuarios se desactivan y nunca se borran.
6. La auditoría registra los inicios de sesión exitosos, pero no los fallidos.
7. Los motivos de movimiento son una lista fija (la de arriba). Agregar uno nuevo es un cambio de código.
8. La barra de existencia de la tabla se llena en proporción a `minStock × 3`, con un tope de 100 %. Es solo visual.

## Lo que queda a criterio de quien construya

- Los nombres exactos de archivos, módulos y componentes, siguiendo el estilo actual del repo.
- Si la actualización atómica del stock se hace con `updateMany` condicional o con `SELECT … FOR UPDATE`, siempre que pase la prueba de concurrencia.
- El formato visual del detalle de cambios en la auditoría.
- Cómo mostrar "Próximamente" en el menú.
