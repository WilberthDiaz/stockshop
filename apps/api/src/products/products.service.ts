import { Injectable, NotFoundException } from '@nestjs/common';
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

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateProductDto) {
    return this.prisma.product.create({
      data: {
        ...dto,
        slug: slugify(dto.slug ?? dto.name),
        specs: plainSpecs(dto.specs),
      },
      include: withCategory,
    });
  }

  async findAll(query: AdminProductsQueryDto) {
    const where: Prisma.ProductWhereInput = {
      categoryId: query.categoryId,
      status: query.status,
      // Compara dos columnas del mismo producto: stock <= minStock
      ...(query.lowStock && {
        stock: { lte: this.prisma.product.fields.minStock },
      }),
      ...(query.search && {
        OR: [
          { name: { contains: query.search, mode: 'insensitive' } },
          { sku: { contains: query.search, mode: 'insensitive' } },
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

  async update(id: number, dto: UpdateProductDto) {
    await this.findOne(id);
    return this.prisma.product.update({
      where: { id },
      data: {
        ...dto,
        ...(dto.slug && { slug: slugify(dto.slug) }),
        specs: plainSpecs(dto.specs),
      },
      include: withCategory,
    });
  }

  async remove(id: number) {
    await this.findOne(id);
    return this.prisma.product.delete({ where: { id } });
  }
}
