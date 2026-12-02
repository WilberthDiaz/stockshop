# Servicios (solicitud en línea, catálogo y órdenes) — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** El cliente contrata servicios en `/servicios` con su cuenta (teléfono + contraseña), la oficina administra el catálogo de servicios y las órdenes en el panel (asigna técnico según los servicios que atiende y mueve etapas), y el cliente sigue su orden en "Mis servicios".

**Architecture:** Extiende `User` (rol `CUSTOMER` existente, nuevo rol `TECHNICIAN`, teléfono, correo opcional). Tablas nuevas: `Service` (catálogo), `TechnicianService`, `ServiceOrder` y `ServiceOrderEvent`. Módulos NestJS `services` (catálogo), `service-orders` (cliente y admin). Web: páginas públicas, de cuenta y de panel, con el mismo estilo que el sitio.

**Tech Stack:** NestJS 11 + Prisma 7 + PostgreSQL, Jest (unitarias y e2e contra la base real con prefijo de prueba); React 19 + React Router + TanStack Query; pnpm.

**Spec:** `docs/superpowers/specs/2026-12-01-servicios-solicitud-en-linea-design.md` (incluye la sección "Catálogo de servicios y técnicos").

## Global Constraints

- Todo texto visible en español de México. Datos de ejemplo ficticios: el repositorio es público.
- Etapas, en este orden: `RECIBIDO → ASIGNADO → EN_CAMINO → EN_REPARACION → LISTO → ENTREGADO`, más `CANCELADO`.
- Folio: `OS-` + id con 6 dígitos (`OS-000312`).
- Teléfono: 10 dígitos. Se guarda solo con dígitos; si llega con `52` al inicio (12 dígitos), se le quita.
- Sesión: `CUSTOMER` 30 días; los demás roles, 8 horas (como hoy).
- Máximo **3 órdenes abiertas** por cliente (abiertas = ni `ENTREGADO` ni `CANCELADO`).
- Un cliente solo ve **sus** órdenes: la de otro responde 404.
- Las rutas `admin/*` siguen con `@Roles('ADMIN', 'SUPERADMIN')`. `CUSTOMER` y `TECHNICIAN` nunca entran.
- Cada acción de escritura se audita con `AuditService.record` en la misma transacción.
- **Commits:** los hace el usuario. Cada tarea termina en un punto de revisión.
- **Archivos web:** otra sesión (la app de escritorio) estaba editando la web. Antes de las Tareas 6 a 10, confirmar con el usuario y revisar `git status`.

## Review Focus

1. Teléfono escrito con espacios, guiones o `+52` (`"923 555-0192"`, `"+52 9235550192"`) → se reconoce como el mismo número al registrarse y al entrar. *(Tarea 2)*
2. Solicitud enviada dos veces (doble clic) sin sesión → la segunda da 409 "Ya tienes cuenta con ese teléfono…", no crea un segundo usuario. *(Tarea 4)*
3. Servicio oculto del catálogo, pero que aún está en una solicitud abierta en el navegador → 400 "Ese servicio ya no está disponible". *(Tarea 4)*
4. La oficina intenta avanzar una orden `CANCELADO` o `ENTREGADO`, o avanzar de `RECIBIDO` sin técnico → 409 con mensaje claro. *(Tarea 5)*
5. Fecha preferida en el pasado o a más de 14 días → 400. *(Tarea 4)*

---

### Task 1: Base de datos

**Files:**
- Modify: `apps/api/prisma/schema.prisma`
- Create: `apps/api/prisma/migrations/20261202100000_services/migration.sql`

**Interfaces — Produces (Prisma):**
- `enum Role { SUPERADMIN ADMIN CUSTOMER TECHNICIAN }`
- `User`:
  - `email String? @unique` (ahora opcional)
  - `phone String? @unique`
  - `vehicle String?` · `plates String?`
  - relaciones `technicianServices`, `customerOrders`, `technicianOrders`, `orderEvents`
- `Service`: `id`, `name`, `slug @unique`, `description`, `icon String` (una de: `mantenimiento|llave|minisplit|lupa|refrigerador|lavadora|rayo|gota`), `priceFrom Decimal(10,2)?`, `visible Boolean @default(true)`, `sortOrder Int @default(0)`, `createdAt`, `updatedAt`. Tabla `services`.
- `TechnicianService`: `userId`, `serviceId`, `@@id([userId, serviceId])`. Tabla `technician_services`.
- `enum ApplianceType { REFRIGERADOR LAVADORA SECADORA MINISPLIT ESTUFA OTRO }`
- `enum VisitWindow { MANANA TARDE }`
- `enum ServiceStatus { RECIBIDO ASIGNADO EN_CAMINO EN_REPARACION LISTO ENTREGADO CANCELADO }`
- `ServiceOrder`:
  - Relaciones: `customerId`, `serviceId`, `technicianId?`.
  - Aparato: `appliance ApplianceType`, `applianceDetail String?` ("2 puertas" u "Otro: …"), `brand?`, `model?`, `faults String[]`, `description String`.
  - Domicilio: `street`, `colonia`, `references?`.
  - Fechas: `preferredDate DateTime @db.Date`, `preferredWindow VisitWindow`, `visitDate DateTime? @db.Date`, `visitWindow VisitWindow?`.
  - Estado: `status ServiceStatus @default(RECIBIDO)`, `cancelReason?`, `internalNote?`, `createdAt`, `updatedAt`.
  - Índices: `[status, createdAt]`, `[customerId]`, `[technicianId, status]`. Tabla `service_orders`.
- `ServiceOrderEvent`: `id`, `orderId`, `status ServiceStatus`, `message String` (para el cliente), `userId` (quién), `createdAt`. Índice `[orderId, createdAt]`. Tabla `service_order_events`.

- [ ] **Step 1:** Editar el schema. Generar el SQL con `pnpm --filter api exec prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --script` contra el schema anterior, o escribirlo a mano, y guardarlo como la migración. Al final, el SQL agrega los 4 servicios iniciales (`INSERT INTO "services"`) con los textos de la página de inicio y sus iconos (`mantenimiento`, `llave` para Reparación, `minisplit`, `lupa`), `sortOrder` del 1 al 4 y sin precio.
- [ ] **Step 2:** `pnpm --filter api exec prisma migrate deploy && pnpm --filter api exec prisma generate`. Debe aplicar sin pedir confirmación.
- [ ] **Step 3:** `pnpm --filter api exec tsc --noEmit` y `pnpm --filter api test`. Arreglar los usos de `user.email` que ahora pueden ser `null` (en `SessionUser`, `email: string | null`, y en el resumen de auditoría de usuarios usar `email ?? phone`). Todo PASA.
- [ ] **Step 4:** Punto de revisión.

### Task 2: Entrar con teléfono o correo y sesión por rol

**Files:**
- Modify: `apps/api/src/auth/session-user.ts` (`normalizePhone`, `SessionUser.phone`), `auth/dto/login.dto.ts`, `auth/auth.service.ts`, `auth/auth.controller.ts`, `auth/session-cookie.ts`, `auth/auth.module.ts`
- Test: `apps/api/src/auth/auth.service.spec.ts`, `apps/api/src/auth/session-user.spec.ts` (nuevo)

**Interfaces — Produces:**
- `normalizePhone(raw: string): string | null`: 10 dígitos, o `null` si no lo es.
- `LoginDto { identifier: string; password: string }`. Si `identifier` tiene `@` es correo; si no, teléfono.
- `SessionUser { id; name; email: string | null; phone: string | null; role }`.
- `sessionHours(role: Role): number` → 720 (30 días) para `CUSTOMER` y 8 para los demás.
- `AuthService.issueSession(user): Promise<{ token: string; maxAgeMs: number }>`, reutilizado al registrarse en la Tarea 4.

- [ ] **Step 1: Pruebas que fallan:**
  - `normalizePhone`: `'923 555-0192'` y `'+52 923 555 0192'` dan `'9235550192'`; `'12345'` da `null`.
  - `login('923-555-0192', pw)` busca por `phone: '9235550192'`.
  - `login('Maria@Taller.com', pw)` busca por correo normalizado.
  - El error sigue siendo un solo mensaje, ahora "Teléfono, correo o contraseña incorrectos".
  - `sessionHours('CUSTOMER') === 720`.
- [ ] **Step 2:** `pnpm --filter api test -- auth session-user` → FALLA.
- [ ] **Step 3:** Implementar. El JWT se firma con `expiresIn` según el rol y la cookie usa `maxAge` según el rol (`sessionCookieOptions(maxAgeMs)`). `AuthGuard` llena `phone` en `req.user`.
- [ ] **Step 4:** Todas las pruebas de la API PASAN.
- [ ] **Step 5:** Punto de revisión.

### Task 3: Catálogo de servicios (API)

**Files:**
- Create: `apps/api/src/services/services.module.ts`, `services.service.ts`, `admin-services.controller.ts`, `dto/create-service.dto.ts`, `dto/update-service.dto.ts`
- Modify: `apps/api/src/store/store.controller.ts` (ruta pública) y `app.module.ts`
- Test: `apps/api/src/services/services.service.spec.ts`

**Interfaces — Produces:**
- `GET /admin/services`: todos, ordenados por `sortOrder` y nombre, con `openOrders` (órdenes abiertas que lo usan).
- `POST /admin/services` y `PATCH /admin/services/:id`: `{ name, description, icon, priceFrom?: string | null, visible?, sortOrder? }`. El slug se genera con el `slugify` de `common`.
- `GET /store/services`: solo los visibles: `{ id, name, slug, description, icon, priceFrom: string | null }`.
- `SERVICE_ICONS` (la lista fija de iconos), exportada desde `services/service-icons.ts`.

- [ ] **Step 1: Pruebas que fallan:**
  - Crear audita `SERVICE_CREATED` con el resumen "Agregó el servicio Lavado de minisplit".
  - Un nombre repetido da 409 "Ya existe un servicio con ese nombre".
  - Un icono fuera de la lista da 400.
  - Ocultar (`visible: false`) audita `SERVICE_UPDATED` y desaparece de la ruta pública.
- [ ] **Step 2:** FALLA.
- [ ] **Step 3:** Implementar, siguiendo el estilo de `categories`.
- [ ] **Step 4:** PASA.
- [ ] **Step 5:** Punto de revisión.

### Task 4: Solicitud y órdenes del cliente (API)

**Files:**
- Create: `apps/api/src/service-orders/service-orders.module.ts`, `customer-orders.controller.ts`, `customer-orders.service.ts`, `service-order-rules.ts` (funciones puras), `dto/create-service-request.dto.ts`, `auth/optional-auth.guard.ts`
- Test: `apps/api/src/service-orders/service-order-rules.spec.ts`, `apps/api/test/service-requests.e2e-spec.ts`

**Interfaces — Produces:**
- `folio(id: number): string` → `'OS-000312'`.
- `STATUS_FLOW` y `nextStatus(s: ServiceStatus): ServiceStatus | null`.
- `isOpen(s)`.
- `customerMessage(status, ctx: { technicianName?: string; visitDate?: Date; visitWindow?: VisitWindow; cancelReason?: string }): string`, con los textos de la tabla de etapas del diseño (por ejemplo "Técnico: Amador · visita el vie 5 dic, por la mañana").
- `POST /service-requests` (con `OptionalAuthGuard` y `ThrottlerGuard`, 5 por minuto). Cuerpo: los campos de la orden más `account?: { name, phone, password, email? }`.
  - Sin sesión: `account` es obligatorio; se crea el usuario `CUSTOMER` y la orden en una transacción, y se pone la cookie.
  - Con sesión de cliente: se ignora `account`.
  - Responde `{ id, folio }`.
- `GET /me/service-orders`, `GET /me/service-orders/:id` (con eventos, técnico `{ name, vehicle, plates }` y servicio) y `POST /me/service-orders/:id/cancel`. Solo `CUSTOMER`.
- `GET /me/service-orders/last-address` → `{ street, colonia, references } | null`.

- [ ] **Step 1: Pruebas que fallan:**
  - **Unitarias:** `folio(312) === 'OS-000312'`; `nextStatus('RECIBIDO') === 'ASIGNADO'`; `nextStatus('ENTREGADO') === null`; el mensaje de `ASIGNADO` con técnico y fecha.
  - **e2e** (datos con teléfono `999000xxxx` y prefijo `TEST-SRV`, que se borran al terminar):
    - Sin sesión y con cuenta, crea el usuario y la orden `RECIBIDO` con su evento "Recibimos tu solicitud", y pone la cookie.
    - Repetir con el mismo teléfono da 409 "Ya tienes cuenta con ese teléfono. Entra con tu contraseña.".
    - Un servicio oculto da 400 "Ese servicio ya no está disponible".
    - Una fecha de ayer o a 15 días da 400.
    - La cuarta orden abierta da 409 "Ya tienes 3 servicios en curso…".
    - Otro cliente que pide la orden recibe 404.
    - Cancelar en `RECIBIDO` funciona; en `ASIGNADO` da 409.
- [ ] **Step 2:** FALLA.
- [ ] **Step 3:** Implementar. `OptionalAuthGuard` hace lo mismo que `AuthGuard`, pero sin cookie o con token inválido deja `req.user` vacío en vez de lanzar error. La fecha se valida en hora de México (UTC−6): de hoy a hoy + 14 días.
- [ ] **Step 4:** PASA (`test` y `test:e2e`).
- [ ] **Step 5:** Punto de revisión.

### Task 5: Órdenes en el panel, técnicos y usuarios (API)

**Files:**
- Create: `apps/api/src/service-orders/admin-orders.controller.ts`, `admin-orders.service.ts`, `dto/assign-order.dto.ts`, `dto/admin-orders-query.dto.ts`
- Modify: `apps/api/src/users/*` (técnicos con teléfono, vehículo, placas y `serviceIds`; contraseña nueva para clientes)
- Test: `apps/api/src/service-orders/admin-orders.service.spec.ts`, `apps/api/src/users/users.service.spec.ts`

**Interfaces — Produces:**
- `GET /admin/service-orders?status=&technicianId=&q=&page=`: `q` busca por folio, nombre o teléfono. Las nuevas (`RECIBIDO`) primero.
- `GET /admin/service-orders/count-new` → `{ count }`.
- `GET /admin/service-orders/:id`: todo, más los eventos con quién los hizo, más la nota interna.
- `PATCH /admin/service-orders/:id/assign` `{ technicianId, visitDate, visitWindow }`: desde `RECIBIDO` pasa a `ASIGNADO`; desde `ASIGNADO` reasigna y agrega un evento.
- `POST /admin/service-orders/:id/advance` → la siguiente etapa.
- `POST /admin/service-orders/:id/cancel` `{ reason }`.
- `PATCH /admin/service-orders/:id/note` `{ internalNote }`.
- `GET /admin/technicians?serviceId=`: técnicos activos `{ id, name, phone, vehicle, plates, serviceIds, openOrders, attendsService: boolean }`, primero los que atienden ese servicio y luego por menos órdenes abiertas.
- `CreateUserDto.role` acepta `TECHNICIAN`. Para técnicos se exige `phone`; `email` es opcional; se aceptan `vehicle`, `plates` y `serviceIds`.
- `UpdateUserDto` acepta lo mismo. Un `ADMIN` puede ponerle contraseña nueva a un `CUSTOMER` o `TECHNICIAN`.

- [ ] **Step 1: Pruebas que fallan:**
  - Asignar a un usuario que no es técnico da 400.
  - Asignar crea el evento `ASIGNADO` con el mensaje del técnico y la fecha, y audita.
  - Avanzar desde `RECIBIDO` da 409 "Primero asigna un técnico".
  - Avanzar `CANCELADO` o `ENTREGADO` da 409.
  - Cancelar sin motivo da 400.
  - El orden de `technicians`: primero el que atiende el servicio y, entre iguales, el de menos órdenes abiertas.
  - Crear un técnico sin teléfono da 400.
- [ ] **Step 2:** FALLA.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** PASA.
- [ ] **Step 5:** Punto de revisión.

### Task 5b: Órdenes creadas en el taller y cancelación registrada (API)

**Files:**
- Modify: `apps/api/prisma/schema.prisma` + migración `20261202110000_service_orders_taller`
  - `ServiceOrder`: `customerId` opcional; nuevos `contactName String`, `contactPhone String?`, `origin ServiceOrigin @default(EN_LINEA)` (`enum ServiceOrigin { EN_LINEA TALLER }`), `cancelledAt DateTime?`, `cancelledById Int?`.
  - Opcionales en órdenes de taller: `appliance`, `description`, `street`, `colonia`, `preferredDate` y `preferredWindow`.
  - *(Si la Tarea 1 aún no está aplicada, se juntan en su migración.)*
- Modify: `admin-orders.controller.ts`, `admin-orders.service.ts`; Create: `dto/create-shop-order.dto.ts`
- Test: `admin-orders.service.spec.ts`

**Interfaces — Produces:**
- `POST /admin/service-orders`: `{ serviceId, contactName?, contactPhone?, appliance?, applianceDetail?, brand?, model?, faults?, description?, street?, colonia?, references?, technicianId?, visitDate?, visitWindow? }` → `{ id, folio }`.
  - `origin: TALLER`. Si `contactPhone` coincide con un `CUSTOMER`, se liga `customerId`.
  - Con técnico pasa a `ASIGNADO`; sin técnico, a `RECIBIDO`. El evento dice "Orden levantada en el taller".
- `POST /admin/service-orders/:id/cancel` guarda `cancelledAt` y `cancelledById` en cualquier etapa menos `ENTREGADO`.
- `GET /admin/service-orders/:id/print` → los datos para imprimir la hoja 1: folio, cliente, domicilio, aparato, servicio, técnico, fecha, falla y estado.

- [ ] **Step 1: Pruebas que fallan:**
  - Crear con solo `serviceId` → folio, `RECIBIDO`, `TALLER`.
  - El teléfono de un cliente existente liga `customerId`.
  - Cancelar en `EN_REPARACION` guarda `cancelledAt` y `cancelledById` y audita "Canceló la orden OS-… (motivo)".
  - Cancelar `ENTREGADO` da 409.
- [ ] **Step 2:** FALLA. **Step 3:** Implementar. **Step 4:** PASA. **Step 5:** Punto de revisión.

### Task 6: Web — sesión de clientes

**Files:**
- Modify: `apps/web/src/api/client.ts` (`Role` agrega `TECHNICIAN`; `SessionUser` con `email: string | null` y `phone`), `auth/auth.ts` (`useLogin` envía `identifier`), `pages/LoginPage.tsx` (campo "Correo o teléfono"), `components/SessionLinks.tsx`, `auth/RequireAuth.tsx` (prop `loginPath`)
- Create: `apps/web/src/pages/CustomerLoginPage.tsx` (`/entrar`)

- [ ] **Step 1:** Implementar:
  - `/entrar`, "Entra a tu cuenta", con "Teléfono o correo" y contraseña. Al entrar, el cliente va a `/cuenta/servicios` y el personal a `/admin`.
  - `SessionLinks`:
    - sin sesión → "Iniciar sesión" a `/entrar`;
    - cliente → "Mis servicios · \<nombre\>" y "Cerrar sesión";
    - personal → como hoy.
  - `RequireAuth` manda a `loginPath`: `/entrar` para las rutas de cuenta y `/login` para el panel.
- [ ] **Step 2:** `pnpm --filter web build` y `npx oxlint` sin errores. En el navegador, el personal sigue entrando con correo.
- [ ] **Step 3:** Punto de revisión.

### Task 7: Web — panel: catálogo de servicios y técnicos

**Files:**
- Create: `apps/web/src/admin/services/services-api.ts`, `ServicesCatalogPage.tsx`, `ServiceIcon.tsx` (dibuja los iconos de `SERVICE_ICONS`; reutiliza los SVG de `InicioPage.tsx`)
- Modify: `apps/web/src/admin/users/UsersPage.tsx` y `users-api.ts` (rol Técnico, con teléfono, vehículo, placas y casillas de servicios; contraseña nueva a clientes), `App.tsx` (rutas perezosas)

- [ ] **Step 1:** Implementar "Servicios → Catálogo":
  - Lista con icono, nombre, precio desde, visible y órdenes abiertas.
  - Formulario para agregar o editar: nombre, descripción, icono a elegir de la lista y precio desde opcional.
  - Interruptor "Se ve en la página" y flechas para cambiar el orden.
- [ ] **Step 2:** Build y lint sin errores. En el navegador, agregar un servicio y que aparezca en `GET /api/store/services`; ocultarlo y que desaparezca.
- [ ] **Step 3:** Punto de revisión.

### Task 8: Web — panel: órdenes de servicio

**Files:**
- Create: `apps/web/src/admin/services/orders-api.ts`, `ServiceOrdersPage.tsx`, `ServiceOrderPage.tsx`, `StatusBadge.tsx`
- Modify: `apps/web/src/admin/AdminLayout.tsx` (menú "Servicios" con contador de nuevas, sondeado cada 60 s), `App.tsx`, `styles/admin.css` o un archivo nuevo `styles/services.css`

- [ ] **Step 1:** Implementar:
  - **Lista:** filtros por etapa y técnico, búsqueda, y las nuevas resaltadas.
  - **Detalle:**
    - Cliente, con "Llamar" y "WhatsApp".
    - Aparato, fallas y domicilio.
    - Línea de tiempo.
  - **Acciones:**
    - "Asignar técnico", con el selector de la Tarea 5 que marca "Atiende este servicio" y sus órdenes abiertas, más el día y la mañana o tarde.
    - "Avanzar a \<siguiente etapa\>".
    - "Cancelar", con el motivo.
    - Nota interna.
    - **"Avisar por WhatsApp"**: abre `wa.me/52<tel>` con "Hola \<nombre\>, tu servicio \<folio\>: \<mensaje de la etapa\>".
  - **"Nueva orden de servicio"** (Tarea 5b): formulario con todo opcional menos el servicio. Al guardar, abre la impresión.
  - **Imprimir orden (hoja 1):** `ServiceOrderPrint.tsx` en `/admin/servicios/:id/imprimir`, copia fiel de "Orden de servicio — hoja 1" (OneDrive/Pictures/Stockshop): encabezado con logo y folio, secciones 1 a 4 con lo capturado ya escrito y líneas vacías para lo demás, casillas marcadas según el aparato y el servicio, y el rótulo y el comprobante recortables. Hoja carta; botón "Imprimir" (`window.print()`).
- [ ] **Step 2:** Build y lint sin errores. En el navegador:
  - Llevar una orden de prueba de `RECIBIDO` a `ENTREGADO`.
  - Crear una orden de taller y que la impresión quepa en una hoja carta.
  - Cancelar una orden y que muestre su motivo, quién la canceló y cuándo.
- [ ] **Step 3:** Punto de revisión.

### Task 9: Web — `/servicios` (solicitud) y página de inicio

**Files:**
- Create: `apps/web/src/lib/appliances.ts` (la lista `APPLIANCE_SERVICES` que hoy está en `InicioPage.tsx`, más las variantes: refrigerador 1, 2 o 3 puertas; lavadora 1 o 2 tinas), `apps/web/src/pages/ServiciosPage.tsx`, `apps/web/src/services/request-api.ts`, `apps/web/src/styles/servicios.css`
- Modify: `apps/web/src/pages/InicioPage.tsx` (leer el catálogo de `/store/services`; botones y menú a `/servicios`; el formulario "Solicita tu servicio" se cambia por la tarjeta "Solicitar servicio en línea" + "Prefiero WhatsApp"), `App.tsx`

- [ ] **Step 1:** Implementar los 6 pasos del diseño (sección 1): servicio, aparato y falla, dónde, cuándo, tus datos, y revisar y enviar.
  - Barra de avance; tarjetas grandes con estado seleccionado (borde y check en rojo); fallas como chips.
  - En el celular, un paso por pantalla con "Siguiente" abajo; en la computadora, un resumen fijo a la derecha.
  - `?servicio=<slug>` deja el servicio ya elegido.
  - Con sesión se salta "Tus datos" y se llena el domicilio desde `last-address`.
  - Si el 409 dice que ya tiene cuenta, se muestra el campo de contraseña para entrar ahí mismo y se reenvía.
  - Si hay un error, no se pierde lo escrito.
  - Pantalla de éxito: "¡Listo! Recibimos tu solicitud OS-…", con "Así trabajamos" y los botones "Ver mi servicio" y "Escribirnos por WhatsApp".
- [ ] **Step 2:** Build y lint sin errores. En el navegador, a 390 px y 1360 px, una solicitud completa sin cuenta y otra con sesión.
- [ ] **Step 3:** Punto de revisión.

### Task 10: Web — "Mis servicios" del cliente

**Files:**
- Create: `apps/web/src/account/MyServicesPage.tsx`, `MyServicePage.tsx`, `account-api.ts`, `apps/web/src/styles/account.css`
- Modify: `App.tsx` (`/cuenta/servicios` y `/cuenta/servicios/:id` con `RequireAuth roles={['CUSTOMER']} loginPath="/entrar"`)

- [ ] **Step 1:** Implementar:
  - **Lista** (mockup Cliente 1).
  - **Detalle** (mockup Cliente 2): línea de tiempo de 6 etapas, con la actual marcada "AHORA", y las fechas de cada evento.
  - En `EN_CAMINO`, la tarjeta del técnico con vehículo y placas (mockup 3A, sin PIN).
  - "Cancelar solicitud" solo en `RECIBIDO`; "Llamar al taller" y "WhatsApp".
  - En la computadora, la línea de tiempo a la izquierda y la tarjeta a la derecha.
- [ ] **Step 2:** Build y lint sin errores. Recorrer el flujo completo de "Cómo se comprueba" del diseño (pasos 1 a 7).
- [ ] **Step 3:** Punto de revisión final: explicar al usuario los cambios, actualizar la bitácora y hacer la revisión completa por un revisor.

## Self-review

- **Cobertura del diseño:**
  - Metas 1 a 6 → Tareas 9, 2 y 6, 1 y 4, 5 y 8, 10, y la auditoría en 3, 4 y 5.
  - Catálogo y técnicos → Tareas 1, 3, 5 y 7.
  - Página de inicio → Tarea 9.
  - Seguridad → Tareas 4 y 5 y las Global Constraints.
- **Tipos:** `SessionUser.email` pasa a `string | null` en la API (Tarea 1) y en la web (Tarea 6). Los nombres de las rutas coinciden entre las Tareas 3, 4 y 5 y las Tareas 7 a 10.
