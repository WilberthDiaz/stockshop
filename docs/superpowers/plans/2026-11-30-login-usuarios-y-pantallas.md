# Login, usuarios y ajuste a pantallas — plan de implementación

> **Para agentes:** SUB-SKILL REQUERIDA: usar superpowers:subagent-driven-development (recomendado) o superpowers:executing-plans para implementar este plan tarea por tarea. Los pasos usan casillas (`- [ ]`) para el seguimiento.

**Meta:** el personal del taller puede iniciar sesión, y el superusuario puede crear, desactivar y reactivar admins. Las rutas `/admin` de la API quedan protegidas. La tienda se adapta del celular al monitor de 2560 px.

**Arquitectura:**
- La API agrega `User` y `AuditLog` en Prisma.
- Contraseñas con `scrypt` de Node. La sesión es un JWT dentro de una cookie httpOnly `session`.
- `AuthGuard` (usuario activo, rol leído de la base) + `RolesGuard` con `@Roles()`.
- `AuditService.record(tx, …)` se llama dentro de la misma transacción que la acción que registra.
- La web agrega `/login`, un `AdminLayout` con menú lateral y la página de Usuarios.
- Antes de escribir el CSS del admin, se separan los tokens a `styles/tokens.css`.

**Tecnologías:** NestJS 12, Prisma 7 / Postgres 16, `@nestjs/jwt`, `cookie-parser`, `@nestjs/throttler`, Jest 30 · React 19, React Router 8, TanStack Query 5, CSS plano.

**Spec:** `docs/superpowers/specs/2026-11-30-admin-inventario-auditoria-design.md`. Este plan cubre la **Parte 1** completa y la base de pantallas del admin. Inventario y movimientos (Parte 2) y Auditoría (Parte 3) van en planes aparte.

## Restricciones globales

- Interfaz y mensajes de error en español.
- Contraseñas: `scrypt` de `node:crypto`, sal aleatoria por usuario, comparación con `timingSafeEqual`, **mínimo 8 caracteres**. No se usan `bcrypt` ni `argon2`.
- Cookie `session`: `httpOnly`, `SameSite=Lax`, `Secure` solo si `NODE_ENV=production`, **`path=/`**, duración **8 h**. No hay refresh token.
- `JWT_SECRET`, `SUPERADMIN_EMAIL`, `SUPERADMIN_NAME` y `SUPERADMIN_PASSWORD` viven en `apps/api/.env`. Ninguna contraseña se escribe en el código.
- Los correos se guardan y comparan con `trim().toLowerCase()`.
- Los usuarios nunca se borran, solo se desactivan. Siempre debe quedar ≥ 1 `SUPERADMIN` activo, y nadie puede desactivarse a sí mismo.
- `passwordHash` nunca sale de la API y nunca entra a `AuditLog.changes`.
- Las acciones de usuario y su registro de auditoría se guardan en **una** transacción.
- Login con error: **401** y el mensaje genérico `Correo o contraseña incorrectos`, sea cual sea la causa.
- Los estilos nuevos usan tokens (`var(--…)`), sin colores hex escritos a mano.
- Pruebas de la API con `pnpm --filter api test` (lleva el flag ESM; correr `jest` directo falla).
- Commits: el usuario los pide de forma explícita. Si no lo pidió, el paso "Commit" se queda en "dejar listo para su revisión".

## Foco de revisión

1. **Correo con mayúsculas o espacios** (`" Maria@Taller.com "`): debe entrar igual que `maria@taller.com`. Prueba en la Tarea 4 y en la Tarea 6.
2. **Usuario desactivado con el token aún vigente**: su siguiente petición debe recibir 401. Prueba en la Tarea 5.
3. **El único superusuario se quita el rol o se desactiva**: debe responder 409. Prueba en la Tarea 6.
4. **La cookie pasa por el proxy de Vite** (`/api/auth/login` → `/auth/login`): `/api/auth/me` debe ver la sesión. Verificación con curl en la Tarea 4.
5. **La sesión vence (8 h) con el admin abierto**: la web debe mandar a `/login`, no mostrar una página rota. Verificación en la Tarea 9.

---

### Tarea 1: Modelos `User` y `AuditLog`

**Archivos:**
- Modificar: `apps/api/prisma/schema.prisma`
- Crear: migración `apps/api/prisma/migrations/<fecha>_auth_users_audit/`

**Interfaces:**
- Produce: `enum Role { SUPERADMIN ADMIN CUSTOMER }`, `User` y `AuditLog`, exactamente como en la sección "Datos (Prisma)" del spec, más:
  - `User.auditLogs AuditLog[]`
  - `AuditLog.user User @relation(fields:[userId], references:[id], onDelete: Restrict)`
  - `@@map("users")` y `@@map("audit_logs")`
  - `StockMovement` todavía **no**: va en la Parte 2.

- [ ] **Paso 1:** agregar los modelos al schema.
- [ ] **Paso 2:** `pnpm db:migrate --name auth_users_audit`. Se espera "Your database is now in sync" y el cliente regenerado.
- [ ] **Paso 3:** `cd apps/api && npx tsc --noEmit -p tsconfig.json`. Se espera que termine sin errores.
- [ ] **Paso 4:** Commit: `feat(api): modelos User y AuditLog`.

### Tarea 2: Hash de contraseñas

**Archivos:**
- Crear: `apps/api/src/auth/password.ts`
- Prueba: `apps/api/src/auth/password.spec.ts`

**Interfaces:**
- Produce:
  - `hashPassword(plain: string): Promise<string>`. Formato `scrypt$<sal hex 16 bytes>$<hash hex 64 bytes>`.
  - `verifyPassword(plain: string, stored: string): Promise<boolean>`. Devuelve `false`, sin lanzar error, si `stored` no tiene el formato esperado.

- [ ] **Paso 1: Escribir las pruebas que fallan**

```ts
it('no guarda la contraseña en claro y usa sal distinta cada vez', async () => {
  const a = await hashPassword('secreta123');
  const b = await hashPassword('secreta123');
  expect(a).not.toContain('secreta123');
  expect(a).not.toBe(b);
  expect(a).toMatch(/^scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
});
it('verifica la correcta y rechaza la incorrecta', async () => {
  const h = await hashPassword('secreta123');
  await expect(verifyPassword('secreta123', h)).resolves.toBe(true);
  await expect(verifyPassword('secreta124', h)).resolves.toBe(false);
});
it('devuelve false con un hash mal formado', async () => {
  await expect(verifyPassword('x', 'basura')).resolves.toBe(false);
});
```

- [ ] **Paso 2:** `pnpm --filter api test -- password`. Se espera FAIL porque el módulo no existe.
- [ ] **Paso 3:** implementar con `scrypt` (promisificado), `randomBytes(16)` y `timingSafeEqual`, con un `keylen` de 64.
- [ ] **Paso 4:** `pnpm --filter api test -- password`. Se espera PASS (3).
- [ ] **Paso 5:** Commit: `feat(api): hash de contraseñas con scrypt`.

### Tarea 3: `AuditService`

**Archivos:**
- Crear: `apps/api/src/audit/audit.module.ts` (`@Global`, exporta `AuditService`) y `apps/api/src/audit/audit.service.ts`
- Prueba: `apps/api/src/audit/audit.service.spec.ts`
- Modificar: `apps/api/src/app.module.ts` (importar `AuditModule`)

**Interfaces:**
- Produce:
  - `type AuditAction = 'LOGIN' | 'USER_CREATED' | 'USER_UPDATED' | 'USER_DEACTIVATED' | 'USER_PASSWORD_RESET'`. La Parte 2 agregará `PRODUCT_*`, `CATEGORY_*` y `STOCK_MOVEMENT`.
  - `interface AuditEntry { userId: number; action: AuditAction; entityType: 'user' | 'product' | 'category' | 'movement'; entityId?: number; summary: string; changes?: Record<string, { from: unknown; to: unknown }> }`.
  - `AuditService.record(tx: Prisma.TransactionClient, entry: AuditEntry): Promise<void>`. Quita las llaves `passwordHash` y `password` de `changes`. Si `changes` queda vacío o es `undefined`, no manda la propiedad.

- [ ] **Paso 1: Escribir las pruebas que fallan** (con un `tx = { auditLog: { create: jest.fn() } }`)

```ts
it('nunca guarda passwordHash ni password en changes', async () => {
  await service.record(tx as never, { userId: 1, action: 'USER_UPDATED', entityType: 'user', entityId: 2,
    summary: 'Editó a María', changes: { name: { from: 'Maria', to: 'María' },
      passwordHash: { from: 'a', to: 'b' }, password: { from: 'c', to: 'd' } } });
  expect(tx.auditLog.create.mock.calls[0][0].data.changes).toEqual({ name: { from: 'Maria', to: 'María' } });
});
it('omite changes cuando solo traía contraseñas', async () => {
  await service.record(tx as never, { userId: 1, action: 'USER_PASSWORD_RESET', entityType: 'user',
    entityId: 2, summary: 'Restableció la contraseña de María', changes: { passwordHash: { from: 'a', to: 'b' } } });
  expect(tx.auditLog.create.mock.calls[0][0].data).not.toHaveProperty('changes');
});
```

- [ ] **Paso 2:** `pnpm --filter api test -- audit`. Se espera FAIL.
- [ ] **Paso 3:** implementar.
- [ ] **Paso 4:** `pnpm --filter api test -- audit`. Se espera PASS (2).
- [ ] **Paso 5:** Commit: `feat(api): servicio de auditoría`.

### Tarea 4: Login, logout y `/auth/me`

**Archivos:**
- Dependencias de `api`: `@nestjs/jwt`, `cookie-parser`, `@nestjs/throttler` y, en dev, `@types/cookie-parser`.
- Crear:
  - `apps/api/src/auth/auth.module.ts`
  - `apps/api/src/auth/auth.service.ts`
  - `apps/api/src/auth/auth.controller.ts`
  - `apps/api/src/auth/dto/login.dto.ts`
  - `apps/api/src/auth/session-user.ts`
  - `apps/api/src/auth/session-cookie.ts`
- Prueba: `apps/api/src/auth/auth.service.spec.ts`
- Modificar:
  - `apps/api/src/main.ts`: `app.use(cookieParser())`
  - `apps/api/src/app.module.ts`: `AuthModule` y `ThrottlerModule`
  - `apps/api/.env.example` y `apps/api/.env`: `JWT_SECRET` aleatorio de 48 bytes en base64, más las 3 variables `SUPERADMIN_*`, con valores de prueba generados en el `.env` local

**Interfaces:**
- Consume: `verifyPassword` (Tarea 2), `AuditService.record` (Tarea 3).
- Produce:
  - `interface SessionUser { id: number; name: string; email: string; role: Role }`
  - `SESSION_COOKIE = 'session'` y `sessionCookieOptions(): CookieOptions` en `session-cookie.ts`, con `httpOnly`, `sameSite: 'lax'`, `secure` en producción, `path: '/'` y `maxAge: 8 * 60 * 60 * 1000`
  - `AuthService.login(email: string, password: string): Promise<{ token: string; user: SessionUser }>`
  - El payload del JWT es `{ sub: userId }`, con `expiresIn: '8h'`. `JwtModule` toma su secreto de `JWT_SECRET` con `getOrThrow`, así que sin esa variable la API no arranca.
  - `POST /auth/login` (`LoginDto { email: IsEmail; password: IsString, MinLength(1) }`) pone la cookie y responde `SessionUser`. Lleva `@Throttle({ default: { limit: 5, ttl: 60_000 } })`.
  - `POST /auth/logout` borra la cookie y responde 204.
  - `GET /auth/me` usa el `AuthGuard` de la Tarea 5 y responde `SessionUser`.

- [ ] **Paso 1: Escribir las pruebas que fallan.** Usan mocks de `prisma.user.findUnique`/`update`, de `$transaction(fn => fn(prisma))`, de `AuditService.record` y de `JwtService.signAsync → 'tok'`.

```ts
it('busca el correo sin espacios y en minúsculas', async () => {
  await service.login('  Maria@Taller.com ', 'secreta123').catch(() => {});
  expect(prisma.user.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { email: 'maria@taller.com' } }));
});
it.each([
  ['no existe', null],
  ['contraseña incorrecta', { ...maria, passwordHash: hashDeOtra }],
  ['está desactivado', { ...maria, isActive: false }],
])('responde 401 genérico si el usuario %s', async (_caso, user) => {
  prisma.user.findUnique.mockResolvedValue(user);
  await expect(service.login('maria@taller.com', 'secreta123'))
    .rejects.toThrow(new UnauthorizedException('Correo o contraseña incorrectos'));
});
it('al entrar guarda lastLoginAt, registra LOGIN y no devuelve el hash', async () => {
  const r = await service.login('maria@taller.com', 'secreta123');
  expect(r).toEqual({ token: 'tok', user: { id: 2, name: 'María', email: 'maria@taller.com', role: 'ADMIN' } });
  expect(prisma.user.update).toHaveBeenCalledWith(expect.objectContaining({ data: { lastLoginAt: expect.any(Date) } }));
  expect(audit.record).toHaveBeenCalledWith(prisma, expect.objectContaining({ userId: 2, action: 'LOGIN', entityType: 'user', entityId: 2 }));
});
```

  En el `beforeAll` se calcula `maria = { id: 2, name: 'María', email: 'maria@taller.com', role: 'ADMIN', isActive: true, passwordHash: await hashPassword('secreta123') }`.
- [ ] **Paso 2:** `pnpm --filter api test -- auth.service`. Se espera FAIL.
- [ ] **Paso 3:** implementar el servicio, el controlador y el módulo. El `summary` de LOGIN es `` `Inició sesión` ``.
- [ ] **Paso 4:** `pnpm --filter api test -- auth.service`. Se espera PASS (5).
- [ ] **Paso 5: Verificación a través del proxy** (después de la Tarea 7, que crea al superusuario; si se ejecuta en orden, este paso se hace al cerrar la Tarea 7):
  ```
  curl -s -c jar -H "Content-Type: application/json" -d "{\"email\":\"$SUPERADMIN_EMAIL\",\"password\":\"$SUPERADMIN_PASSWORD\"}" http://localhost:5173/api/auth/login
  curl -s -b jar http://localhost:5173/api/auth/me
  ```
  - Se espera que las dos respuestas sean el JSON del usuario, sin `passwordHash`, y que `jar` muestre la cookie `session` con `HttpOnly` y path `/`.
  - Con una contraseña mala, 6 intentos seguidos en un minuto: los primeros 5 dan 401 y el sexto 429.
- [ ] **Paso 6:** Commit: `feat(api): login con cookie de sesión`.

### Tarea 5: Guards y protección de `/admin`

**Archivos:**
- Crear:
  - `apps/api/src/auth/auth.guard.ts`
  - `apps/api/src/auth/roles.guard.ts`
  - `apps/api/src/auth/roles.decorator.ts` (`Roles(...roles: Role[])`)
  - `apps/api/src/auth/current-user.decorator.ts` (`CurrentUser()` → `SessionUser`)
- Prueba: `apps/api/src/auth/auth.guard.spec.ts` y `apps/api/src/auth/roles.guard.spec.ts`
- Modificar:
  - `products.controller.ts` y `categories.controller.ts`: `@UseGuards(AuthGuard, RolesGuard)` y `@Roles('ADMIN', 'SUPERADMIN')` a nivel de clase
  - `auth.controller.ts`: `me` con `AuthGuard`
  - `apps/api/requests.http`: un bloque de login al inicio que deje la cookie, para que sigan funcionando las peticiones de admin

**Interfaces:**
- Produce:
  - `AuthGuard`: lee `req.cookies.session`, ejecuta `verifyAsync` y busca al usuario por `sub`. Si no está o `!isActive`, responde 401 `Inicia sesión para continuar`. Pone `req.user: SessionUser` con nombre, correo y **rol tomados de la base**.
  - `RolesGuard`: si la ruta no tiene `@Roles`, pasa. Si el rol no está en la lista, responde 403 `No tienes permiso para esto`.

- [ ] **Paso 1: Escribir las pruebas que fallan**

```ts
// auth.guard.spec.ts — ctx(cookies) arma un ExecutionContext falso con req = { cookies }
it('401 sin cookie', () => expect(guard.canActivate(ctx({}))).rejects.toThrow('Inicia sesión para continuar'));
it('401 con token inválido', async () => {
  jwt.verifyAsync.mockRejectedValue(new Error('bad'));
  await expect(guard.canActivate(ctx({ session: 'x' }))).rejects.toThrow(UnauthorizedException);
});
it('401 si el usuario fue desactivado aunque el token siga vigente', async () => {
  jwt.verifyAsync.mockResolvedValue({ sub: 2 });
  prisma.user.findUnique.mockResolvedValue({ ...maria, isActive: false });
  await expect(guard.canActivate(ctx({ session: 'ok' }))).rejects.toThrow(UnauthorizedException);
});
it('pone req.user con el rol de la base', async () => {
  jwt.verifyAsync.mockResolvedValue({ sub: 2 });
  prisma.user.findUnique.mockResolvedValue({ ...maria, role: 'SUPERADMIN' });
  const c = ctx({ session: 'ok' });
  await expect(guard.canActivate(c)).resolves.toBe(true);
  expect(c.switchToHttp().getRequest().user).toEqual({ id: 2, name: 'María', email: 'maria@taller.com', role: 'SUPERADMIN' });
});
// roles.guard.spec.ts
it('pasa si la ruta no pide rol', ...);                       // reflector devuelve undefined → true
it('403 para ADMIN en ruta solo SUPERADMIN', ...);            // toThrow('No tienes permiso para esto')
it('deja pasar a SUPERADMIN en ruta ADMIN|SUPERADMIN', ...);  // → true
```

- [ ] **Paso 2:** `pnpm --filter api test -- guard`. Se espera FAIL.
- [ ] **Paso 3:** implementar los guards y los decoradores, y aplicarlos a los controladores.
- [ ] **Paso 4:** `pnpm --filter api test`. Se espera PASS en todas las suites, incluidas las 7 que ya existían.
- [ ] **Paso 5: Verificación.** `curl -s -o /dev/null -w "%{http_code}" http://localhost:5173/api/admin/products` → `401`. Con `-b jar` (Tarea 4) → `200`. `/api/store/products` sin cookie → `200`.
- [ ] **Paso 6:** Commit: `feat(api): proteger rutas de admin con sesión y rol`.

### Tarea 6: Usuarios (solo superusuario)

**Archivos:**
- Crear:
  - `apps/api/src/users/users.module.ts`
  - `apps/api/src/users/users.service.ts`
  - `apps/api/src/users/users.controller.ts`
  - `apps/api/src/users/dto/create-user.dto.ts`
  - `apps/api/src/users/dto/update-user.dto.ts`
- Prueba: `apps/api/src/users/users.service.spec.ts`
- Modificar: `app.module.ts`

**Interfaces:**
- Consume: `hashPassword`, `AuditService.record`, `SessionUser`, `@CurrentUser()`, los guards y `@Roles('SUPERADMIN')`.
- Produce:
  - `type PublicUser = { id; name; email; role; isActive; lastLoginAt: Date | null; createdAt }`. Se arma con un `select` fijo y nunca incluye `passwordHash`.
  - `CreateUserDto { name: IsString, NotEmpty, MaxLength(80); email: IsEmail; password: MinLength(8), MaxLength(72); role?: IsIn(['ADMIN','SUPERADMIN']) }`. El rol por defecto es `ADMIN`.
  - `UpdateUserDto { name?; role?: IsIn(['ADMIN','SUPERADMIN']); isActive?: IsBoolean; password?: MinLength(8), MaxLength(72) }`.
  - `UsersService`:
    - `findAll(): Promise<PublicUser[]>`, ordenado por `name`.
    - `create(actor: SessionUser, dto): Promise<PublicUser>`.
    - `update(actor: SessionUser, id: number, dto): Promise<PublicUser>`. 404 `El usuario N no existe`.
  - `GET /admin/users`, `POST /admin/users` y `PATCH /admin/users/:id`.
  - Acciones de auditoría y su `summary`:
    - `USER_CREATED`: `Creó al usuario María (maria@taller.com)`
    - `USER_DEACTIVATED`: `Desactivó a María`
    - `USER_PASSWORD_RESET`: `Restableció la contraseña de María`
    - `USER_UPDATED`, para el resto: `Editó a María`, con `changes` de nombre, rol o `isActive: true`
  - Si un mismo PATCH trae varias cosas, se escribe un registro por cada acción que aplique.

- [ ] **Paso 1: Escribir las pruebas que fallan**

```ts
it('crea con correo normalizado, contraseña con hash y rol ADMIN por defecto', async () => {
  await service.create(superadmin, { name: 'María', email: ' Maria@Taller.com ', password: 'secreta123' });
  const { data, select } = prisma.user.create.mock.calls[0][0];
  expect(data).toMatchObject({ email: 'maria@taller.com', role: 'ADMIN' });
  expect(data.passwordHash).toMatch(/^scrypt\$/);
  expect(select).not.toHaveProperty('passwordHash');
  expect(audit.record).toHaveBeenCalledWith(prisma, expect.objectContaining({ action: 'USER_CREATED', summary: 'Creó al usuario María (maria@taller.com)' }));
});
it('409 si el superusuario intenta desactivarse a sí mismo', () =>
  expect(service.update(superadmin, superadmin.id, { isActive: false }))
    .rejects.toThrow(new ConflictException('No puedes desactivarte a ti mismo')));
it.each([[{ role: 'ADMIN' }], [{ isActive: false }]])(
  '409 si dejaría sin superusuario activo (%o)', async (dto) => {
    prisma.user.findUnique.mockResolvedValue(otroSuper);   // el que se edita es SUPERADMIN activo
    prisma.user.count.mockResolvedValue(1);                // y es el único
    await expect(service.update(superadmin, otroSuper.id, dto as never))
      .rejects.toThrow(new ConflictException('Debe quedar al menos un superusuario activo'));
  });
it('restablecer contraseña registra USER_PASSWORD_RESET sin la contraseña', async () => {
  prisma.user.findUnique.mockResolvedValue(maria);
  await service.update(superadmin, maria.id, { password: 'nueva12345' });
  const entry = audit.record.mock.calls[0][1];
  expect(entry.action).toBe('USER_PASSWORD_RESET');
  expect(JSON.stringify(entry)).not.toContain('nueva12345');
});
it('desactivar registra USER_DEACTIVATED', ...); // isActive:false sobre maria → summary 'Desactivó a María'
```

- [ ] **Paso 2:** `pnpm --filter api test -- users`. Se espera FAIL.
- [ ] **Paso 3:** implementar. Las escrituras y `audit.record` van dentro de `prisma.$transaction(async (tx) => …)`. Un correo repetido ya lo convierte en 409 el `PrismaExceptionFilter`.
- [ ] **Paso 4:** `pnpm --filter api test`. Se espera PASS en todas.
- [ ] **Paso 5:** Commit: `feat(api): administración de usuarios para el superusuario`.

### Tarea 7: Superusuario desde el seed

**Archivos:**
- Modificar: `apps/api/prisma/seed.ts`

**Interfaces:**
- Consume: `hashPassword` (importado desde `../src/auth/password`).
- Produce: una función `seedSuperadmin()` que se llama desde `main()`:
  - Si falta alguna variable `SUPERADMIN_*`, imprime `Sin SUPERADMIN_* en .env: no se creó el superusuario` y sigue.
  - Si ya existe ese correo, **no** cambia su contraseña (así no pisa una que se haya cambiado después). Solo se asegura de que tenga `role: SUPERADMIN` y `isActive: true`.

- [ ] **Paso 1:** implementar.
- [ ] **Paso 2:** `pnpm db:seed` dos veces. Se espera `Seed listo…` y una sola fila en `users` (`docker exec stockshop-db psql -U stockshop -d stockshop -tc "select email, role from users"`).
- [ ] **Paso 3:** hacer la verificación del Paso 5 de la Tarea 4 y la del Paso 5 de la Tarea 5.
- [ ] **Paso 4:** Commit: `feat(api): superusuario inicial desde .env`.

### Tarea 8: Tokens y ajuste de la tienda a todas las pantallas

**Archivos:**
- Crear: `apps/web/src/styles/tokens.css`
- Modificar:
  - `apps/web/src/index.css`: quitar `:root`, agregar `@import './styles/tokens.css';` al inicio y las reglas responsive de abajo
  - `apps/web/src/components/Layout.tsx`: el texto "Iniciar sesión" va en `<span className="login-link__text">` para poder ocultarlo en el celular

**Interfaces:**
- Produce, en `tokens.css`:
  - Las variables actuales sin renombrar (`--navy`, `--red`, `--ink`, …), como paleta base.
  - Tokens de uso:
    - `--color-bg: var(--paper)`
    - `--color-surface: var(--surface)`
    - `--color-text: var(--ink)`
    - `--color-text-soft: var(--ink-soft)`
    - `--color-border: var(--line)`
    - `--color-brand: var(--navy)`
    - `--color-brand-deep: var(--navy-deep)`
    - `--color-action: var(--red)`
    - `--color-action-hover: var(--red-dark)`
    - `--color-on-dark: #fff`
    - `--color-danger-bg: var(--red-tint)`
  - Escala de espacios: `--space-1` a `--space-8` = 4, 8, 12, 16, 24, 32, 48, 64 px.
  - Ancho máximo: `--max: 1200px`; con `@media (min-width: 1600px)` pasa a `1440px`, y con `@media (min-width: 2200px)` a `1680px`.
  - En `html`, `font-size: 106.25%` desde 1600 px y `112.5%` desde 2200 px.
- Cambios de la tienda en `index.css`:
  - Los 13 `#fff` y los hex sueltos pasan a sus tokens de uso.
  - Por debajo de 640 px:
    - `.site-header__bar` es una cuadrícula de dos filas: (marca | acciones) y (buscador a todo el ancho).
    - `.login-link__text` queda `visually-hidden` (el ícono conserva su nombre accesible).
    - `.aisles` va en una sola fila con `flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none`.
    - El texto "Existencias actualizadas" de `.site-strip` se oculta.

- [ ] **Paso 1: Medir antes.** En Chrome, sobre `http://localhost:5173/`, usar iframes de 375, 768, 1366, 1920 y 2560 px. Anotar en cada ancho la altura de `.site-header` y el número de columnas de la cuadrícula de productos. En 375 px se espera ~270 px de encabezado, y en 2560 px, 4 columnas.
- [ ] **Paso 2:** crear `tokens.css`, mover `:root` y reemplazar los hex.
- [ ] **Paso 3:** agregar las reglas responsive.
- [ ] **Paso 4: Verificación.**
  - `pnpm --filter web build` y `pnpm --filter web lint` terminan sin errores.
  - Medir de nuevo:
    - Sin scroll horizontal en 320, 375, 768, 1024, 1366, 1920 ni 2560 px (`document.documentElement.scrollWidth <= ancho`).
    - En 375 px, `.site-header` mide ≤ 150 px.
    - En 1920 px hay ≥ 5 columnas, y en 2560 px, ≥ 6.
  - En 1366 px la página debe verse igual que antes (captura antes y después).
- [ ] **Paso 5:** Commit: `feat(web): tokens de diseño y tienda adaptable a todas las pantallas`.

### Tarea 9: Login en la web y sesión

**Archivos:**
- Modificar:
  - `apps/web/src/api/client.ts`: agregar `apiSend`, sacar el armado de errores a `toApiError(response)` y agregar el tipo `SessionUser`
  - `apps/web/src/App.tsx`: rutas y `QueryCache({ onError })`
- Crear:
  - `apps/web/src/auth/auth.ts`, con los hooks
  - `apps/web/src/auth/RequireAuth.tsx`
  - `apps/web/src/pages/LoginPage.tsx`
  - `apps/web/src/styles/login.css`, importado en `index.css`

**Interfaces:**
- Produce:
  - `apiSend<T>(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<T>`. Manda JSON y devuelve `undefined` con 204.
  - `type Role = 'SUPERADMIN' | 'ADMIN' | 'CUSTOMER'`
  - `interface SessionUser { id: number; name: string; email: string; role: Role }`
  - `useMe(): UseQueryResult<SessionUser | null>`, con la key `['me']`. Si `/auth/me` responde 401 devuelve `null`. Lleva `retry: false`.
  - `useLogin()`: una mutación que llama `POST /auth/login` y al terminar hace `setQueryData(['me'], user)`.
  - `useLogout()`: una mutación que llama `POST /auth/logout`, luego `setQueryData(['me'], null)` y `removeQueries({ queryKey: ['admin'] })`.
  - `<RequireAuth roles?: Role[]>`:
    - Mientras carga, muestra "Cargando…".
    - Con `null`, hace `<Navigate to="/login" replace state={{ from: location }} />`.
    - Si el rol no alcanza, muestra el texto `No tienes permiso para ver esta página` y un enlace a `/admin`.
    - Si todo está bien, `<Outlet/>`.
  - En `App.tsx`, `new QueryCache({ onError })`: un `ApiError` 401 en cualquier query que no sea `['me']` hace `queryClient.setQueryData(['me'], null)`.
  - Ruta `/login` **fuera** del `Layout` de la tienda.
  - `LoginPage`:
    - Una tarjeta centrada sobre `--color-brand` con el logo `gallo-marca-color.png`, el título "Iniciar sesión" y el subtítulo "Acceso para el personal del taller".
    - Campos `Correo` (`type=email`, `autoComplete=username`) y `Contraseña` (`autoComplete=current-password`).
    - Botón rojo "Entrar", que dice "Entrando…" y queda deshabilitado mientras espera.
    - El error del API va en `role="alert"`.
    - Un enlace "← Volver a la tienda".
    - Al entrar, navega a `state.from` o a `/admin/inventario`. Si ya hay sesión, redirige.

- [ ] **Paso 1:** implementar.
- [ ] **Paso 2:** `pnpm --filter web build` y `pnpm --filter web lint` terminan sin errores.
- [ ] **Paso 3: Verificación en Chrome.**
  - Con una contraseña mala aparece "Correo o contraseña incorrectos".
  - Con la buena, lleva a `/admin/inventario`.
  - Después de recargar, la sesión sigue.
  - Para el caso de sesión vencida: borrar la cookie `session` desde DevTools y navegar dentro del admin. Debe mandar a `/login`.
  - En 375 px, la tarjeta cabe sin scroll horizontal.
- [ ] **Paso 4:** Commit: `feat(web): página de inicio de sesión`.

### Tarea 10: `AdminLayout` y menú

**Archivos:**
- Crear:
  - `apps/web/src/admin/AdminLayout.tsx`
  - `apps/web/src/admin/AdminHomePage.tsx`, una página temporal de Inventario
  - `apps/web/src/styles/admin.css`
- Modificar: `App.tsx`, con las rutas `/admin` dentro de `<RequireAuth roles={['ADMIN','SUPERADMIN']}>`. `/admin` redirige a `/admin/inventario`.

**Interfaces:**
- Consume: `useMe` y `useLogout` (Tarea 9).
- Produce: el menú lateral `--color-brand` de 248 px de ancho, como en `Admin — inventario.pdf`.
  - Arriba, el logo con "Refrigeración / El Gallo".
  - Los enlaces, en este orden:
    - Resumen (Próximamente)
    - Inventario
    - Ventas (Próximamente)
    - Ver la tienda (`/`)
    - Proveedores (Próximamente)
    - Usuarios (solo SUPERADMIN)
    - Auditoría (solo SUPERADMIN, Próximamente)
  - "Próximamente" se ve como texto atenuado con `aria-disabled="true"`, sin enlace.
  - El enlace activo lleva fondo `--color-action`.
  - Abajo, una tarjeta con el nombre, el correo y el botón "Cerrar sesión", que lleva a `/login`.
  - Por debajo de 900 px, el menú se vuelve una barra superior con un botón "Menú" (`aria-expanded`) que abre o cierra la lista.
  - `AdminHomePage` muestra el título "Inventario" y el texto "La tabla de inventario llega en la siguiente parte."

- [ ] **Paso 1:** implementar.
- [ ] **Paso 2:** `pnpm --filter web build` y `pnpm --filter web lint` terminan sin errores.
- [ ] **Paso 3: Verificación en Chrome.**
  - Como superusuario se ven Usuarios y Auditoría.
  - Como admin (crear uno con `POST /api/admin/users` o con la Tarea 11) no se ven, y `/admin/usuarios` muestra "No tienes permiso…".
  - En 375 px el menú se abre y se cierra, sin scroll horizontal.
  - "Cerrar sesión" lleva a `/login`, y `/admin` vuelve a mandar a `/login`.
- [ ] **Paso 4:** Commit: `feat(web): estructura del panel de admin`.

### Tarea 11: Página de Usuarios

**Archivos:**
- Crear:
  - `apps/web/src/admin/users/UsersPage.tsx`
  - `apps/web/src/admin/users/users-api.ts`, con hooks de TanStack Query bajo la key `['admin', 'users']`
- Modificar:
  - `App.tsx`: ruta `/admin/usuarios` con `RequireAuth roles={['SUPERADMIN']}`
  - `admin.css`

**Interfaces:**
- Consume: `apiGet` y `apiSend` (Tarea 9) y la API de la Tarea 6.
- Produce:
  - `useUsers()`, `useCreateUser()` y `useUpdateUser()`. Las mutaciones invalidan `['admin','users']`.
  - Tabla con las columnas Nombre, Correo, Rol ("Superusuario" o "Admin"), Estado ("Activo" o "Desactivado"), Último acceso (`dd/mm/aaaa hh:mm` o "Nunca") y Acciones.
    - Acción "Desactivar" o "Reactivar". La fila propia no tiene "Desactivar".
    - Acción "Restablecer contraseña": abre un formulario en la misma fila con la nueva contraseña (mínimo 8) y los botones Guardar y Cancelar. No usa `window.prompt` ni `confirm`.
  - Formulario "Nuevo usuario" con Nombre, Correo, Contraseña temporal (mínimo 8) y Rol (Admin por defecto o Superusuario).
  - Los errores del API (409 por correo repetido, por ejemplo) se muestran con `role="alert"`.
  - En pantallas chicas, la tabla queda dentro de un contenedor con `overflow-x: auto`.

- [ ] **Paso 1:** implementar.
- [ ] **Paso 2:** `pnpm --filter web build` y `pnpm --filter web lint` terminan sin errores.
- [ ] **Paso 3: Verificación en Chrome (el flujo del spec).**
  1. El superusuario crea a "María" como admin.
  2. María entra en otra ventana privada.
  3. El superusuario desactiva a María, y su siguiente navegación la manda a `/login`.
  4. El superusuario la reactiva y le restablece la contraseña. María entra con la nueva.
  5. El intento de desactivarse a sí mismo no aparece en la interfaz, y por API responde 409.
  6. `select action, summary from audit_logs order by id` muestra `LOGIN`, `USER_CREATED`, `USER_DEACTIVATED`, `USER_UPDATED` y `USER_PASSWORD_RESET`, sin contraseñas.
- [ ] **Paso 4:** actualizar la bitácora del proyecto (Claude Doc "StockShop – Bitácora de desarrollo") con lo hecho, los problemas encontrados y cómo probarlo.
- [ ] **Paso 5:** Commit: `feat(web): administración de usuarios`.
