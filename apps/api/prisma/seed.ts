// Datos de ejemplo para desarrollo: refacciones de línea blanca.
// Se puede correr varias veces sin duplicar nada.
// Uso: pnpm db:seed
//
// Precios tomados de listados de Mercado Libre México (nov 2026), redondeados.
// El costo es ~60 % del precio: solo es un supuesto para tener datos en el admin.
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, ProductStatus } from '../src/generated/prisma/client';
import { slugify } from '../src/common/slugify';
import { hashPassword } from '../src/auth/password';
import { normalizeEmail } from '../src/auth/session-user';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env['DATABASE_URL'] }),
});

// El primer superusuario sale del .env (SUPERADMIN_*): ninguna contraseña en el código.
// Si ya existe, NO se cambia su contraseña (pudo cambiarla después);
// solo se asegura de que siga siendo superusuario y esté activo.
// Devuelve su id (los movimientos de carga inicial quedan a su nombre).
async function seedSuperadmin(): Promise<number | null> {
  const name = process.env['SUPERADMIN_NAME'];
  const rawEmail = process.env['SUPERADMIN_EMAIL'];
  const password = process.env['SUPERADMIN_PASSWORD'];
  if (!name || !rawEmail || !password) {
    console.log('Sin SUPERADMIN_* en .env: no se creó el superusuario');
    return null;
  }
  if (password.length < 8) {
    throw new Error('SUPERADMIN_PASSWORD debe tener al menos 8 caracteres');
  }

  const email = normalizeEmail(rawEmail);
  const user = await prisma.user.upsert({
    where: { email },
    update: { role: 'SUPERADMIN', isActive: true },
    create: {
      name,
      email,
      passwordHash: await hashPassword(password),
      role: 'SUPERADMIN',
    },
  });
  console.log(`Superusuario listo: ${email}`);
  return user.id;
}

// Características de ejemplo: solo usan lo que ya dice el nombre de la pieza.
// Cámbialas por las reales (marca, modelo, compatibilidad…) desde el admin.
type Spec = { label: string; value: string };
const specsBySku: Record<string, Spec[]> = {
  'REF-CMP15': [
    { label: 'Potencia', value: '1/5 HP' },
    { label: 'Refrigerante', value: 'R-134a' },
    { label: 'Voltaje', value: '115 V' },
    { label: 'Aparato', value: 'Refrigerador' },
  ],
  'REF-RLY13': [
    { label: 'Tipo', value: 'Relay con bobina' },
    { label: 'Compresor compatible', value: '1/3 HP' },
    { label: 'Aparato', value: 'Refrigerador' },
  ],
  'REF-BIM01': [
    { label: 'Tipo', value: 'Bimetal de deshielo' },
    { label: 'Compatibilidad', value: 'Universal' },
    { label: 'Aparato', value: 'Refrigerador' },
  ],
  'REF-TMR10': [
    { label: 'Tipo', value: 'Timer de deshielo' },
    { label: 'Ciclo', value: '10 h' },
    { label: 'Aparato', value: 'Refrigerador' },
  ],
  'REF-MVE30': [
    { label: 'Velocidad', value: '3000 rpm' },
    { label: 'Uso', value: 'Ventilador de evaporador' },
    { label: 'Aparato', value: 'Refrigerador' },
  ],
  'LAV-BOM85': [
    { label: 'Tipo', value: 'Bomba de desagüe' },
    { label: 'Potencia', value: '85 W' },
    { label: 'Voltaje', value: '120 V' },
    { label: 'Compatibilidad', value: 'Universal' },
    { label: 'Aparato', value: 'Lavadora' },
  ],
  'LAV-TMR04': [
    { label: 'Tipo', value: 'Timer' },
    { label: 'Terminales', value: '4' },
    { label: 'Aparato', value: 'Lavadora' },
  ],
  'LAV-TRA01': [
    { label: 'Tipo', value: 'Transmisión' },
    { label: 'Aparato', value: 'Lavadora' },
  ],
  'SEC-RES54': [
    { label: 'Tipo', value: 'Resistencia' },
    { label: 'Potencia', value: '5400 W' },
    { label: 'Aparato', value: 'Secadora' },
  ],
  'SEC-BND01': [
    { label: 'Tipo', value: 'Banda' },
    { label: 'Aparato', value: 'Secadora' },
  ],
  'SEC-TRM01': [
    { label: 'Tipo', value: 'Termostato limit' },
    { label: 'Aparato', value: 'Secadora' },
  ],
};

// Datos de prueba de antes del taller (audífonos, lámpara…): se borran.
const oldProductSkus = ['ELEC-001', 'ELEC-002', 'HOG-001'];
const oldCategorySlugs = ['electronica', 'hogar'];

// Categorías por aparato: el cliente busca "lo de mi lavadora", no el tipo de pieza.
const categories = [
  {
    name: 'Refrigeradores',
    description:
      'Compresores, relays, timers y ventiladores para refrigerador.',
  },
  {
    name: 'Lavadoras',
    description: 'Bombas, timers y transmisiones para lavadora.',
  },
  {
    name: 'Secadoras',
    description: 'Resistencias, bandas y termostatos para secadora.',
  },
];

interface SeedProduct {
  sku: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  minStock?: number;
  status?: ProductStatus;
}

// Hay uno con stock bajo, uno agotado y uno en borrador a propósito,
// para ver los avisos en la tienda y en el admin.
const products: SeedProduct[] = [
  {
    sku: 'REF-CMP15',
    name: 'Compresor 1/5 HP R-134a 115 V',
    category: 'Refrigeradores',
    price: 1750,
    stock: 4,
  },
  {
    sku: 'REF-RLY13',
    name: 'Relay con bobina para compresor 1/3 HP',
    category: 'Refrigeradores',
    price: 129,
    stock: 30,
  },
  {
    sku: 'REF-BIM01',
    name: 'Bimetal de deshielo universal',
    category: 'Refrigeradores',
    price: 95,
    stock: 25,
  },
  {
    sku: 'REF-TMR10',
    name: 'Timer de deshielo 10 h',
    category: 'Refrigeradores',
    price: 259,
    stock: 8,
  },
  {
    sku: 'REF-MVE30',
    name: 'Motor ventilador evaporador 3000 rpm',
    category: 'Refrigeradores',
    price: 279,
    stock: 2,
  },
  {
    sku: 'LAV-BOM85',
    name: 'Bomba de desagüe universal 85 W 120 V',
    category: 'Lavadoras',
    price: 390,
    stock: 10,
  },
  {
    sku: 'LAV-TMR04',
    name: 'Timer de 4 terminales para lavadora',
    category: 'Lavadoras',
    price: 299,
    stock: 6,
  },
  {
    sku: 'LAV-TRA01',
    name: 'Transmisión para lavadora',
    category: 'Lavadoras',
    price: 1790,
    stock: 0,
  },
  {
    sku: 'SEC-RES54',
    name: 'Resistencia para secadora 5400 W',
    category: 'Secadoras',
    price: 899,
    stock: 3,
    minStock: 2,
  },
  {
    sku: 'SEC-BND01',
    name: 'Banda para secadora',
    category: 'Secadoras',
    price: 790,
    stock: 5,
    minStock: 2,
  },
  {
    sku: 'SEC-TRM01',
    name: 'Termostato limit para secadora',
    category: 'Secadoras',
    price: 699,
    stock: 7,
    status: ProductStatus.DRAFT,
  },
];

// 60 % del precio, redondeado a pesos
const costOf = (price: number) => Math.round(price * 0.6);

async function main() {
  const superadminId = await seedSuperadmin();
  let initialMovements = 0;

  // Los productos primero: así ninguna categoría borrada deja productos huérfanos
  const removedProducts = await prisma.product.deleteMany({
    where: { sku: { in: oldProductSkus } },
  });
  const removedCategories = await prisma.category.deleteMany({
    where: { slug: { in: oldCategorySlugs } },
  });

  const categoryIds = new Map<string, number>();
  for (const category of categories) {
    const slug = slugify(category.name);
    const saved = await prisma.category.upsert({
      where: { slug },
      update: { name: category.name, description: category.description },
      create: { ...category, slug },
    });
    categoryIds.set(category.name, saved.id);
  }

  for (const { category, ...product } of products) {
    const data = {
      ...product,
      slug: slugify(product.name),
      cost: costOf(product.price),
      specs: specsBySku[product.sku],
      // Ilustración en apps/web/public/productos/, mientras llegan las fotos reales
      imageUrl: `/productos/${product.sku.toLowerCase()}.svg`,
      status: product.status ?? ProductStatus.PUBLISHED,
      categoryId: categoryIds.get(category),
    };
    // update también: si cambias un precio aquí y vuelves a correr el seed, se aplica.
    // Pero NUNCA la existencia: esa solo cambia con movimientos (entradas/salidas).
    const { stock: _stock, ...withoutStock } = data;
    const saved = await prisma.product.upsert({
      where: { sku: product.sku },
      update: withoutStock,
      create: data,
    });

    // Para que la existencia cuadre en la auditoría, la que trae el seed entra
    // como movimiento de inventario inicial (una sola vez por producto).
    if (saved.stock > 0 && superadminId !== null) {
      const hasMovements = await prisma.stockMovement.count({
        where: { productId: saved.id },
      });
      if (hasMovements === 0) {
        await prisma.stockMovement.create({
          data: {
            productId: saved.id,
            type: 'ENTRADA',
            reason: 'INVENTARIO_INICIAL',
            quantity: saved.stock,
            stockBefore: 0,
            stockAfter: saved.stock,
            note: 'Carga inicial (seed)',
            userId: superadminId,
          },
        });
        initialMovements++;
      }
    }
  }
  if (superadminId === null) {
    console.log(
      'Sin superusuario: no se registró el inventario inicial como movimiento',
    );
  }

  console.log(
    `Seed listo: ${categories.length} categorías, ${products.length} productos` +
      ` (borrados de prueba: ${removedProducts.count} productos, ${removedCategories.count} categorías;` +
      ` inventario inicial nuevo: ${initialMovements})`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
