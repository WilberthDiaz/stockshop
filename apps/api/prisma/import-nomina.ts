// Importa la nómina del Excel del taller y comprueba que la app calcula lo mismo.
// Uso: pnpm --filter api import:nomina "C:/ruta/NOMINA 2026.xlsx"
//
// Los datos (nombres, salarios, RFC) solo pasan del Excel a TU base de datos:
// nunca quedan en el código. Si algún neto no cuadra al centavo, termina con error.
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import ExcelJS from 'exceljs';
import { PrismaClient } from '../src/generated/prisma/client';
import { computeLine } from '../src/payroll/payroll-math';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env['DATABASE_URL'] }),
});

// Valor de una celda: si es fórmula, el resultado que guardó Excel
function value(cell: ExcelJS.Cell): unknown {
  const v = cell.value;
  if (v && typeof v === 'object' && 'result' in v) return v.result;
  return v;
}
const num = (cell: ExcelJS.Cell) => Number(value(cell) ?? 0) || 0;
const text = (cell: ExcelJS.Cell) => String(value(cell) ?? '').trim();
const cents = (pesos: number) => Math.round(pesos * 100);
const milli = (pesos: number) => Math.round(pesos * 1000);

const MONTHS: Record<string, number> = {
  ENE: 0,
  FEB: 1,
  MAR: 2,
  ABR: 3,
  MAY: 4,
  JUN: 5,
  JUL: 6,
  AGO: 7,
  SEP: 8,
  OCT: 9,
  NOV: 10,
  DIC: 11,
};

// "DEL  26 DE OCT AL  01  DE NOV DEL 2026" → lunes 26 oct 2026
function parseRange(range: string): Date {
  const match = range
    .toUpperCase()
    .match(
      /DEL\s+(\d+)\s+DE\s+([A-Z]+)\s+AL\s+(\d+)\s+DE\s+([A-Z]+)\s+DEL\s+(\d{4})/,
    );
  if (!match) throw new Error(`No entendí el rango de fechas: "${range}"`);
  const [, startDay, startMonth, , endMonth, year] = match;
  const sm = MONTHS[startMonth.slice(0, 3)];
  const em = MONTHS[endMonth.slice(0, 3)];
  // Una semana de diciembre a enero empieza el año anterior
  const startYear = sm > em ? Number(year) - 1 : Number(year);
  return new Date(Date.UTC(startYear, sm, Number(startDay)));
}

async function main() {
  const path = process.argv[2];
  if (!path) throw new Error('Indica la ruta del Excel de nómina');

  const book = new ExcelJS.Workbook();
  await book.xlsx.readFile(path);
  const control = book.getWorksheet('Control Total');
  if (!control) throw new Error('El Excel no tiene la hoja "Control Total"');

  // Tabla de retardos y tiempo extra (filas 15+): tarifas e incidencias por empleado
  const incidents = new Map<
    string,
    {
      absences: number;
      lateMinutes: number;
      lateRate: number;
      absenceCost: number;
      overtimeMinutes: number;
      overtimeRate: number;
      daily: number;
    }
  >();
  for (let r = 15; r <= control.rowCount; r++) {
    const row = control.getRow(r);
    const name = text(row.getCell('A'));
    if (!name || name === 'Rango') break;
    incidents.set(name, {
      absences: num(row.getCell('B')),
      lateMinutes: num(row.getCell('C')),
      daily: cents(num(row.getCell('D'))),
      lateRate: milli(num(row.getCell('E'))),
      absenceCost: cents(num(row.getCell('G'))),
      overtimeMinutes: num(row.getCell('H')),
      overtimeRate: milli(num(row.getCell('I'))),
    });
  }

  // Rango de la semana (la celda debajo de "Rango")
  let range = '';
  control.eachRow((row) => {
    if (text(row.getCell('A')) === 'Rango')
      range = text(control.getRow(row.number + 1).getCell('A'));
  });
  const start = parseRange(range);
  const end = new Date(start.getTime() + 6 * 24 * 60 * 60 * 1000);

  // Encabezado del recibo (de la primera hoja de recibo)
  const receipt = book.worksheets.find((ws) => ws.name !== 'Control Total');
  if (receipt) {
    await prisma.receiptSettings.upsert({
      where: { id: 1 },
      update: {
        businessName: text(receipt.getCell('C2')),
        ownerLine: text(receipt.getCell('C3')),
      },
      create: {
        id: 1,
        businessName: text(receipt.getCell('C2')),
        ownerLine: text(receipt.getCell('C3')),
      },
    });
  }

  const week =
    (await prisma.payrollWeek.findUnique({ where: { startDate: start } })) ??
    (await prisma.payrollWeek.create({
      data: { startDate: start, endDate: end },
    }));
  if (week.status === 'CLOSED')
    throw new Error('Esa semana ya está cerrada en la app');

  console.log(
    `Semana del ${start.toISOString().slice(0, 10)} al ${end.toISOString().slice(0, 10)}`,
  );
  console.log(
    'Empleado'.padEnd(32) + 'Excel'.padStart(12) + 'App'.padStart(12) + '  ',
  );
  let mismatches = 0;
  let total = 0;

  // Rol de pagos (filas 3+): una fila por empleado hasta "Total"
  for (let r = 3; r <= control.rowCount; r++) {
    const row = control.getRow(r);
    const name = text(row.getCell('A'));
    if (!name || name === 'Total') break;
    const inc = incidents.get(name);
    if (!inc) throw new Error(`"${name}" no está en la tabla de retardos`);

    const excelPerceptions = cents(num(row.getCell('I')));
    const excelNet = cents(num(row.getCell('P')));
    const snapshot = {
      weeklySalary: cents(num(row.getCell('C'))),
      dailySalary: inc.daily,
      overtimeRate: inc.overtimeRate,
      lateRate: inc.lateRate,
      absenceCost: inc.absenceCost,
    };
    const capture = {
      // En el Excel, quien no trabajó tiene sus percepciones en 0
      notWorked: excelPerceptions === 0,
      days: num(row.getCell('E')),
      overtimeMinutes: inc.overtimeMinutes,
      bonus: cents(num(row.getCell('G'))),
      proportionalPay: cents(num(row.getCell('H'))),
      lateMinutes: inc.lateMinutes,
      absences: inc.absences,
      advance: cents(num(row.getCell('N'))),
      imss: cents(num(row.getCell('J'))),
      isr: cents(num(row.getCell('K'))),
      comments:
        text(row.getCell('R')) === '0' ? null : text(row.getCell('R')) || null,
    };
    const totals = computeLine({ ...snapshot, ...capture });

    const existing = await prisma.employee.findFirst({ where: { name } });
    const employee = existing
      ? await prisma.employee.update({
          where: { id: existing.id },
          data: { ...snapshot, position: text(row.getCell('B')) },
        })
      : await prisma.employee.create({
          data: { name, position: text(row.getCell('B')), ...snapshot },
        });

    await prisma.payrollLine.upsert({
      where: {
        weekId_employeeId: { weekId: week.id, employeeId: employee.id },
      },
      update: { ...snapshot, ...capture, ...totals },
      create: {
        weekId: week.id,
        employeeId: employee.id,
        ...snapshot,
        ...capture,
        ...totals,
      },
    });

    const ok = totals.netPay === excelNet;
    if (!ok) mismatches++;
    total += totals.netPay;
    console.log(
      name.padEnd(32) +
        (excelNet / 100).toFixed(2).padStart(12) +
        (totals.netPay / 100).toFixed(2).padStart(12) +
        (ok ? '  OK' : '  DIFERENCIA'),
    );
  }

  console.log(`Total a pagar: ${(total / 100).toFixed(2)}`);
  if (mismatches > 0) {
    console.error(`${mismatches} empleado(s) no cuadran con el Excel`);
    process.exit(1);
  }
  console.log('Todo cuadra al centavo con el Excel');
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
