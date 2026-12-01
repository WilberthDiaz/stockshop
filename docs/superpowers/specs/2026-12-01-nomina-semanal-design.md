# Nómina semanal — diseño

Fecha: 2026-12-01 · Proyecto: StockShop / Refrigeración El Gallo · Estado: **borrador para aprobación**

## Para qué

Hoy la nómina se lleva en un Excel (`NOMINA 2026.xlsx`). Se captura a mano, las fórmulas están rotas en varios lugares y el importe en letra se escribe a mano. La app debe hacer **lo mismo que el Excel, pero sola**: alguien anota cada semana lo que pasó con cada empleado y la app calcula, arma los recibos y deja registro de todo.

**Regla principal: nadie gana distinto que hoy.** Las reglas legales (ISR, IMSS, salario mínimo) y el reloj checador se revisan después. Esta versión solo automatiza lo que ya se hace.

**Cómo se comprueba:** al cargar la semana del 26 de octubre al 1 de noviembre de 2026, el neto de cada empleado y el total deben salir **idénticos al centavo** a los del Excel:

| Empleado | Neto en el Excel |
|---|---|
| Empleado A | $1,807.66 |
| Empleado B | $2,572.66 |
| Empleado C | $1,831.92 |
| Empleado D | $0.00 (no trabajó esa semana) |
| Empleado E | $2,000.62 |
| **Total** | **$8,212.86** |

## Metas

1. Una ficha por **empleado**: nombre, cargo, salario semanal, salario diario y **sus propias tarifas** (minuto extra, minuto de retardo y falta). Son las mismas del Excel, aunque cambien de persona a persona.
2. Una **nómina por semana** (del lunes al domingo, por ejemplo "26 oct – 1 nov 2026"), con una fila por empleado.
3. El Admin captura por empleado:
   - días;
   - minutos de tiempo extra;
   - bono extra;
   - pago proporcional;
   - minutos de retardo;
   - faltas;
   - anticipo;
   - IMSS e ISR (montos a mano, hoy en 0);
   - comentarios.
4. La app calcula sola tiempo extra, retardos, faltas, total de percepciones, total de deducciones, neto, **importe en letra** y una observación automática ("2 faltas · 54 min de retardo").
5. **Recibo** por empleado listo para imprimir y firmar, con el formato del Excel, más la hoja de control de toda la semana.
6. **Cerrar semana**: la congela. Solo el superusuario la puede reabrir.
7. Todo queda en la **Auditoría**: quién capturó, cambió, cerró o reabrió, con el valor anterior y el nuevo.

## Fuera de alcance (por ahora)

- Calcular ISR, IMSS o subsidio, y timbrar recibos ante el SAT.
- Leer los datos del reloj checador.
- Que los empleados entren a la app. Los empleados **no son usuarios** del panel.
- Corregir las reglas que no cuadran (ver "Por revisar después"). La app las reproduce tal cual.

## Anti-metas

- Que algún empleado cobre un centavo distinto que con el Excel para los mismos datos.
- Que se pueda cambiar una semana cerrada sin que quede rastro.
- Que nombres de empleados, salarios o el RFC del negocio queden en el código, porque el repositorio está en GitHub.

## Enfoques considerados

| Enfoque | Qué es | Decisión |
|---|---|---|
| **1. Copia fiel del Excel con cálculo automático** | Las mismas reglas y tarifas por empleado; la app calcula y arma los recibos | **Elegido por el usuario (2026-12-01)** |
| 2. Reglas iguales para todos | Tarifas calculadas a partir del salario | Descartado: cambia lo que gana cada quien |
| 3. Subir el Excel cada semana | Se sigue capturando en Excel | Descartado: se quedan los mismos errores |

## Cálculo (igual que el Excel)

Todo el dinero se guarda en **centavos (enteros)**. Así se evitan errores como `2572.6600000000003`. Cada concepto se redondea al centavo, con la mitad hacia arriba.

```
tiempoExtra    = minutosExtra   × tarifaMinutoExtra
retardos       = minutosRetardo × tarifaMinutoRetardo
faltasMonto    = faltas         × costoFalta            (hoy 0 para todos)
percepciones   = salarioSemanal + tiempoExtra + bono + pagoProporcional
deducciones    = imss + isr + faltasMonto + retardos + anticipo
neto           = percepciones − deducciones
```

- **"No trabajó esta semana"** (el caso del Empleado D): una casilla que deja la fila en $0 y fuera del total, igual que el Excel.
- **Los días** se guardan y salen en el recibo, pero **no cambian el pago**, igual que hoy.
- **Importe en letra**, en formato mexicano: `MIL OCHOCIENTOS SIETE PESOS 66/100 M.N.`
- Al crear la semana, cada fila **copia** el salario y las tarifas del empleado en ese momento. Si después se cambia la tarifa de alguien, las semanas pasadas no se mueven.

## Permisos

| Acción | Admin | Superusuario |
|---|---|---|
| Ver empleados, nóminas y recibos | Sí | Sí |
| Crear semana, capturar filas e imprimir recibos | Sí | Sí |
| Cerrar semana | Sí | Sí |
| Reabrir una semana cerrada | No | Sí |
| Dar de alta empleados, cambiar salario y tarifas, dar de baja | No | Sí |
| Ver la Auditoría | No | Sí |

## Datos

- `Employee`: id, nombre, cargo, salario semanal, salario diario, tarifa de minuto extra, tarifa de minuto de retardo, costo por falta, CURP (opcional), número de seguro social (opcional), activo y fechas. Los montos van en centavos y las tarifas por minuto en milésimas de peso, porque en el Excel hay tarifas como 0.83 o 0.46.
- `PayrollWeek`: id, fecha de inicio (un lunes, única), fecha de fin, estado (ABIERTA o CERRADA), quién y cuándo la cerró.
- `PayrollLine`: semana, empleado, **copia** del salario y las tarifas, las capturas, los totales calculados en centavos, comentarios y la marca "no trabajó". Es única por semana y empleado.
- Encabezado del recibo (nombre del negocio, propietario, RFC y ciudad): se guarda en la **base de datos**, lo edita el superusuario y **no va en el código**.
- Nuevas acciones de auditoría:
  - `EMPLOYEE_CREATED`, `EMPLOYEE_UPDATED`
  - `PAYROLL_WEEK_CREATED`, `PAYROLL_WEEK_CLOSED`, `PAYROLL_WEEK_REOPENED`
  - `PAYROLL_LINE_UPDATED`, con los cambios campo por campo

## Cargar lo que ya existe

Un **script local** (`pnpm --filter api import:nomina <ruta del Excel>`) lee tu Excel y crea los empleados con sus tarifas y la semana del 26 de oct al 1 de nov. Los datos se quedan en tu computadora y nunca pasan por el código. Este mismo script sirve como **prueba de que cuadra**: compara al centavo lo que calcula la app contra lo que dice el Excel.

## Pantallas

- **Nómina** (en el menú, en lugar de "Ventas · Próximamente"): lista de semanas con su total y estado, más el botón "Nueva semana".
- **Semana**:
  - Una tabla con un empleado por fila, campos editables y el neto que se actualiza al momento.
  - El total abajo.
  - Los botones "Guardar", "Cerrar semana", "Imprimir recibos" y "Hoja de control".
- **Recibo**: una página para imprimir por empleado, con el mismo contenido que tu hoja de recibo, el importe en letra y el espacio para la firma.
- **Empleados** (solo el superusuario puede editar): una lista con su salario y tarifas.

## Por revisar después (lo que no cuadra en el Excel)

1. Las faltas se cuentan pero no se descuentan: el costo por falta está en $0. El Empleado E tiene 7 faltas en la semana y cobra completo.
2. La columna "Días" no cambia el pago.
3. Las tarifas por minuto cambian sin una regla clara: el tiempo extra va de $0.60 a $0.83 y el retardo de $0.46 a $0.52.
4. El total de bonos del Excel es un texto fijo ("347.92"), no una suma.
5. Las observaciones escritas a mano no coinciden con los datos: El recibo del Empleado A dice "5 RETARDOS", pero la tabla registra 2 faltas y 54 minutos.
6. El salario diario pagado ($207.44) está por debajo del salario mínimo que anota el mismo archivo ($314.04).
7. IMSS e ISR están vacíos.

## A criterio de quien construya

- Nombres de archivos y componentes, siguiendo el estilo del repositorio.
- El diseño visual de la tabla de captura y del recibo, usando los tokens existentes.
- El detalle de la conversión de número a letra, que debe cubrir hasta millones y pasar pruebas con los 5 importes del Excel.
