import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import bwipjs from 'bwip-js';
import { AuditService } from '../audit/audit.service';
import { SessionUser } from '../auth/session-user';
import { pageArgs, paginate } from '../common/pagination';
import { slugSearch, slugify } from '../common/slugify';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AdminProductsQueryDto } from './dto/admin-products-query.dto';
import { CreateProductDto, ProductSpecDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';

const withCategory = {
  category: { select: { id: true, name: true, slug: true } },
} as const;

// El tipo Json de Prisma pide objetos planos, no instancias del DTO
const plainSpecs = (specs?: ProductSpecDto[]) =>
  specs?.map(({ label, value }) => ({ label, value }));

const pieces = (n: number) => (n === 1 ? '1 pieza' : `${n} piezas`);

// Campos que se comparan al editar para la auditoría (stock no: va por movimientos)
const TRACKED_FIELDS = [
  'sku',
  'barcode',
  'name',
  'slug',
  'description',
  'imageUrl',
  'cost',
  'price',
  'minStock',
  'status',
  'categoryId',
  'specs',
] as const;

// Valor comparable y legible: Decimal → "95", specs → JSON
function comparable(value: unknown): unknown {
  if (value instanceof Prisma.Decimal) return value.toString();
  if (typeof value === 'number') return String(value);
  if (value !== null && typeof value === 'object') return JSON.stringify(value);
  return value ?? null;
}

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // Alta: la existencia inicial entra como movimiento, para que todo cuadre
  async create(actor: SessionUser, dto: CreateProductDto) {
    const stock = dto.stock ?? 0;
    return this.prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          ...dto,
          stock,
          slug: slugify(dto.slug ?? dto.name),
          specs: plainSpecs(dto.specs),
        },
        include: withCategory,
      });
      if (stock > 0) {
        await tx.stockMovement.create({
          data: {
            productId: product.id,
            type: 'ENTRADA',
            reason: 'INVENTARIO_INICIAL',
            quantity: stock,
            stockBefore: 0,
            stockAfter: stock,
            note: 'Alta del producto',
            userId: actor.id,
          },
        });
      }
      await this.audit.record(tx, {
        userId: actor.id,
        action: 'PRODUCT_CREATED',
        entityType: 'product',
        entityId: product.id,
        summary: `Dio de alta ${product.name} (${product.sku}) con ${pieces(stock)}`,
      });
      return product;
    });
  }

  async findAll(query: AdminProductsQueryDto) {
    const minStock = this.prisma.product.fields.minStock;
    const where: Prisma.ProductWhereInput = {
      categoryId: query.categoryId,
      status: query.status,
      // "Stock bajo": hay piezas, pero igual o menos que su mínimo.
      // Compara dos columnas del mismo producto.
      ...(query.stock === 'low' && { stock: { gt: 0, lte: minStock } }),
      ...(query.stock === 'out' && { stock: 0 }),
      ...(query.search && {
        OR: [
          { name: { contains: query.search, mode: 'insensitive' } },
          { sku: { contains: query.search, mode: 'insensitive' } },
          // Escanear en el buscador encuentra por código de fábrica
          { barcode: query.search.trim() },
          ...slugSearch(query.search),
        ],
      }),
    };

    // Las dos consultas van en una transacción para que el total y la página coincidan
    const [data, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        include: withCategory,
        ...pageArgs(query),
      }),
      this.prisma.product.count({ where }),
    ]);
    return paginate(data, total, query);
  }

  // Las 4 cifras de la pantalla de Inventario (sin contar archivados)
  async summary() {
    const active = { status: { not: 'ARCHIVED' as const } };
    const [total, lowStock, outOfStock, published] = await Promise.all([
      this.prisma.product.count({ where: active }),
      this.prisma.product.count({
        where: {
          ...active,
          stock: { gt: 0, lte: this.prisma.product.fields.minStock },
        },
      }),
      this.prisma.product.count({ where: { ...active, stock: 0 } }),
      this.prisma.product.count({
        where: { status: { equals: 'PUBLISHED', not: 'ARCHIVED' } },
      }),
    ]);
    return { total, lowStock, outOfStock, published };
  }

  // Código de barras Code 128 para la etiqueta: el de fábrica o, si no hay, el SKU.
  // El número va debajo en HTML; en el SVG solo las barras (y un <title> accesible).
  async barcodeSvg(id: number): Promise<string> {
    const product = await this.findOne(id);
    const code = product.barcode ?? product.sku;
    const svg = bwipjs.toSVG({
      bcid: 'code128',
      text: code,
      scale: 3,
      height: 12,
      paddingwidth: 4,
      paddingheight: 2,
    });
    const close = svg.indexOf('>') + 1;
    return `${svg.slice(0, close)}<title>Código ${code}</title>${svg.slice(close)}`;
  }

  // Lo que escribe el lector de código de barras: código de fábrica o SKU
  async lookup(rawCode: string) {
    const code = rawCode.trim();
    const product = await this.prisma.product.findFirst({
      where: {
        OR: [{ barcode: code }, { sku: { equals: code, mode: 'insensitive' } }],
      },
      include: withCategory,
    });
    if (!product) {
      throw new NotFoundException(
        `No hay ningún producto con el código ${code}`,
      );
    }
    return product;
  }

  async findOne(id: number) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: withCategory,
    });
    if (!product) {
      throw new NotFoundException(`El producto ${id} no existe`);
    }
    return product;
  }

  async update(actor: SessionUser, id: number, dto: UpdateProductDto) {
    const current = await this.findOne(id);
    const next: Record<string, unknown> = {
      ...dto,
      ...(dto.slug && { slug: slugify(dto.slug) }),
      ...(dto.specs && { specs: plainSpecs(dto.specs) }),
    };

    // Solo lo que de verdad cambia (precio y costo como texto: "90" → "95")
    const changes: Record<string, { from: unknown; to: unknown }> = {};
    for (const field of TRACKED_FIELDS) {
      if (next[field] === undefined) continue;
      const from = comparable(current[field]);
      const to = comparable(next[field]);
      if (from !== to) {
        changes[field] =
          field === 'specs'
            ? { from: current.specs, to: next.specs }
            : { from, to };
      }
    }
    if (Object.keys(changes).length === 0) return current;

    const data = Object.fromEntries(
      Object.keys(changes).map((field) => [field, next[field]]),
    ) as Prisma.ProductUncheckedUpdateInput;

    return this.prisma.$transaction(async (tx) => {
      const product = await tx.product.update({
        where: { id },
        data,
        include: withCategory,
      });
      const verb =
        changes.status?.to === 'ARCHIVED'
          ? 'Archivó'
          : changes.status?.to === 'PUBLISHED'
            ? 'Publicó'
            : 'Editó';
      await this.audit.record(tx, {
        userId: actor.id,
        action: 'PRODUCT_UPDATED',
        entityType: 'product',
        entityId: id,
        summary: `${verb} ${product.name} (${product.sku})`,
        changes,
      });
      return product;
    });
  }

  // Solo se borra lo que nunca tuvo movimientos; lo demás se archiva
  async remove(actor: SessionUser, id: number) {
    const product = await this.findOne(id);
    const movements = await this.prisma.stockMovement.count({
      where: { productId: id },
    });
    if (movements > 0) {
      throw new ConflictException(
        'Este producto tiene movimientos: archívalo en lugar de borrarlo',
      );
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.product.delete({ where: { id } });
      await this.audit.record(tx, {
        userId: actor.id,
        action: 'PRODUCT_DELETED',
        entityType: 'product',
        entityId: id,
        summary: `Borró ${product.name} (${product.sku})`,
      });
    });
  }
}
