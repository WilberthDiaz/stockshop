# Nómina semanal — plan de implementación

> **Para agentes:** SUB-SKILL REQUERIDA: superpowers:executing-plans (ejecución nativa, elegida por el usuario). Pasos con casillas `- [ ]`.

**Meta:** la nómina semanal del Excel, automatizada: empleados con sus tarifas, captura por semana, cálculo al centavo, importe en letra, recibos para imprimir, cierre y reapertura auditados.

**Arquitectura:**
- La API agrega `Employee`, `PayrollWeek`, `PayrollLine` y `ReceiptSettings` en Prisma.
- `payroll-math.ts` es puro (centavos y milésimas) y contiene `computeLine` y `amountInWords`.
- `EmployeesModule` y `PayrollModule` llaman a `AuditService.record` dentro de transacciones.
- Un script de importación que lee el Excel con `exceljs`.
- En la web:
  - Rutas `/admin/nomina`, `/admin/nomina/:id`, `/admin/nomina/:id/recibos` y `/admin/empleados`.
  - Nómina reemplaza a "Ventas · Próximamente" en el menú, y se agrega Empleados.

**Spec:** `docs/superpowers/specs/2026-12-01-nomina-semanal-design.md`.

## Restricciones globales

- El resultado es idéntico al Excel. Los montos van en centavos enteros y las tarifas por minuto en milésimas de peso (0.83 → 830).
- Redondeo: cada concepto con `Math.round` sobre la mitad hacia arriba. Se calcula como `round(minutos × milésimas / 10)` para obtener centavos.
- No va ningún dato real de empleados ni el RFC en el código ni en el seed.
- Mensajes en español, tokens CSS, auditoría en la misma transacción, `pnpm --filter api test`.
- Una semana empieza en **lunes**. La fecha de fin es el domingo (inicio + 6 días). Una sola semana por lunes.
- Una semana CERRADA no acepta cambios en sus filas: responde 409 `La semana está cerrada`.

## Foco de revisión

1. **Redondeos que no cuadren con el Excel.** Por ejemplo, 54 × 0.46 = 24.84 y 710 × 0.83 = 589.30. La Tarea 2 prueba los 5 empleados del Excel.
2. **Importe en letra con centavos y "UN" frente a "UNO".** Por ejemplo, $2,000.62 → "DOS MIL PESOS 62/100 M.N." y $1,001.00 → "MIL UN PESOS 00/100 M.N.". La Tarea 2 lo cubre.
3. **Cambiar la tarifa de un empleado con semanas ya creadas.** Las semanas pasadas no se mueven, porque guardan una copia de la tarifa. La Tarea 4 lo cubre.
4. **Capturar en una semana cerrada.** Debe responder 409. La Tarea 4 lo cubre.
5. **Crear una semana con fecha que no sea lunes, o repetida.** Debe responder 400 o 409. La Tarea 4 lo cubre.

---

### Tarea 1: Modelos
- [ ] `Employee`, `PayrollWeek` (enum `PayrollStatus { OPEN CLOSED }`), `PayrollLine` (`@@unique([weekId, employeeId])`) y `ReceiptSettings` (una sola fila, `id = 1`), según el spec. Migración `payroll`.
- [ ] `tsc` sin errores. Commit `feat(api): modelos de nómina`.

### Tarea 2: `payroll-math.ts`, cálculo puro
**Interfaces:**
- `computeLine(input: LineInput): LineTotals`
  - Entrada: `{ weeklySalary, overtimeMinutes, overtimeRate, bonus, proportionalPay, lateMinutes, lateRate, absences, absenceCost, imss, isr, advance, notWorked }`
  - Salida: `{ overtimePay, lateDeduction, absenceDeduction, totalPerceptions, totalDeductions, netPay }`, todo en centavos
- `amountInWords(cents: number): string`
- `autoObservation(absences, lateMinutes, overtimeMinutes): string`, por ejemplo "2 faltas · 54 min de retardo · 50 min extra", o "Sin incidencias".
- [ ] **Pruebas primero.** Los 5 empleados del Excel dan percepciones, deducciones y neto exactos. El Empleado D con `notWorked` da 0. Importes en letra: 1807.66, 2572.66, 1831.92, 2000.62, 1001.00, 21.00, 100.00, 1000000.00 y 0.
- [ ] Implementar. Commit `feat(api): cálculo de nómina y importe en letra`.

### Tarea 3: Empleados (API)
- [ ] `GET /admin/employees` para ADMIN y SUPERADMIN. `POST` y `PATCH /admin/employees/:id` solo para SUPERADMIN.
- [ ] Al editar se audita `EMPLOYEE_UPDATED` con los cambios; los montos van como texto en pesos, por ejemplo `"1452.08"`.
- [ ] La baja es `active: false`: no se borra. Al crear se audita `EMPLOYEE_CREATED`.
- [ ] Pruebas: que un ADMIN no edite, y que los cambios se auditen. Commit.

### Tarea 4: Semanas y captura (API)
- [ ] `GET /admin/payroll`: semanas con su total y estado, de la más reciente a la más vieja.
- [ ] `POST /admin/payroll` con `{ startDate: 'YYYY-MM-DD' }`:
  - Valida que sea lunes; si no, 400 `La semana debe empezar en lunes`.
  - Una semana repetida da 409 `Ya existe la nómina de esa semana`.
  - Crea una fila por cada empleado activo, **copiando** su salario y sus tarifas.
  - Audita `PAYROLL_WEEK_CREATED`.
- [ ] `GET /admin/payroll/:id`: la semana con sus filas, el nombre y cargo de cada empleado, y los totales.
- [ ] `PATCH /admin/payroll/:id/lines/:lineId` con las capturas:
  - Recalcula y guarda los totales.
  - Audita `PAYROLL_LINE_UPDATED` con los cambios, por ejemplo "Bono del Empleado B: $347.92 → $547.92".
  - Si la semana está cerrada, 409.
- [ ] `POST /admin/payroll/:id/close` (ADMIN y SUPERADMIN) y `POST /admin/payroll/:id/reopen` (SUPERADMIN), auditados.
- [ ] `GET` y `PUT /admin/payroll-settings`: encabezado del recibo. Leer: ADMIN y SUPERADMIN. Editar: SUPERADMIN.
- [ ] Pruebas: fecha que no es lunes, semana repetida, copia de tarifas, cambios en semana cerrada, auditoría de la captura. Commit.

### Tarea 5: Importar el Excel y comprobar al centavo
- [ ] Agregar `exceljs` como dependencia de desarrollo de `api`, y crear el script `scripts/import-nomina.ts <ruta>`. El script:
  1. Lee la hoja "Control Total" y la tabla de retardos y tiempo extra.
  2. Por cada fila de empleado, saca las tarifas: minuto extra = "Costo x minuto" y retardo = "Precio/retardo".
  3. Crea o actualiza los empleados y la semana de la celda "Rango" (DEL 26 DE OCT AL 01 DE NOV DEL 2026), con sus capturas.
  4. Imprime una comparación por empleado: neto de la app frente al neto del Excel, con OK o DIFERENCIA. Si hay alguna diferencia, sale con código 1.
  5. Los encabezados del recibo (negocio, RFC) se leen de la hoja de recibo y se guardan en `ReceiptSettings`.
- [ ] Correr el script con el archivo del usuario: los 5 empleados deben salir OK. Commit, **solo del script** (sin datos).

### Tarea 6: Pantallas (web) y rutas
- [ ] En el menú, "Nómina" (`/admin/nomina`) reemplaza a "Ventas · Próximamente", y se agrega "Empleados" (`/admin/empleados`).
- [ ] Rutas: `/admin/nomina`, `/admin/nomina/:id`, `/admin/nomina/:id/recibos` y `/admin/empleados`.
- [ ] **Lista de semanas:** cada semana con su periodo, total y estado (Abierta o Cerrada), más "Nueva semana" con un selector del lunes.
- [ ] **Semana:**
  - Una tabla editable, una fila por empleado, con días, minutos extra, bono, pago proporcional, minutos de retardo, faltas, anticipo, IMSS, ISR, "no trabajó" y comentarios.
  - El neto se calcula en vivo con la misma fórmula, copiada en la web.
  - "Guardar fila" manda el PATCH.
  - Abajo, el total a pagar.
  - Arriba, "Cerrar semana", "Reabrir" (solo superusuario), "Imprimir recibos" y "Hoja de control".
- [ ] **Recibos** (`/recibos`):
  - Un recibo por empleado con el formato del Excel: encabezado, percepciones, deducciones, importe a pagar, importe en letra, observaciones y firma.
  - CSS `@media print`, con un salto de página por recibo.
  - Al final, la hoja de control de la semana.
- [ ] **Empleados:** tabla con salario y tarifas. Solo el superusuario ve "Nuevo empleado", "Editar" y "Dar de baja".
- [ ] Build y lint sin errores.
- [ ] Verificación en navegador:
  - La semana importada muestra los netos del Excel.
  - Cambiar el bono del Empleado B se refleja en el neto y en la Auditoría.
  - Cerrar la semana bloquea la captura.
  - Los recibos se ven listos para imprimir.
  - En 375 px la tabla se desliza sin romper la página.
- [ ] Commit, push y bitácora.
