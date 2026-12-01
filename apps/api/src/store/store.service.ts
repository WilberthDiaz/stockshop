import { Injectable, NotFoundException } from '@nestjs/common';
import { pageArgs, paginate } from '../common/pagination';
import { slugSearch } from '../common/slugify';
import { Prisma, ProductStatus } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  StoreProductsQueryDto,
  StoreSort,
} from './dto/store-products-query.dto';

// Lo que un cliente puede ver de un producto. Con `select` elegimos campo por
// campo, así que cost, minStock y status nunca salen de la base hacia la tienda.
const publicProduct = {
  id: true,
  sku: true,
  name: true,
  slug: true,
  description: true,
  imageUrl: true,
  specs: true,
  price: true,
  stock: true,
  category: { select: { name: true, slug: true } },
} satisfies Prisma.ProductSelect;

// Un producto es visible en la tienda si está publicado y tiene existencias
const visible = {
  status: ProductStatus.PUBLISHED,
  stock: { gt: 0 },
} satisfies Prisma.ProductWhereInput;

const sortOrders: Record<StoreSort, Prisma.ProductOrderByWithRelationInput> = {
  newest: { createdAt: 'desc' },
  price_asc: { price: 'asc' },
  price_desc: { price: 'desc' },
};

@Injectable()
export class StoreService {
  constructor(private readonly prisma: PrismaService) {}

  async findProducts(query: StoreProductsQueryDto) {
    const where: Prisma.ProductWhereInput = {
      ...visible,
      ...(query.category && { category: { slug: query.category } }),
      ...(query.search && {
        OR: [
          { name: { contains: query.search, mode: 'insensitive' } },
          { description: { contains: query.search, mode: 'insensitive' } },
          ...slugSearch(query.search),
        ],
      }),
    };

    const [data, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        select: publicProduct,
        orderBy: sortOrders[query.sort],
        ...pageArgs(query),
      }),
      this.prisma.product.count({ where }),
    ]);
    return paginate(data, total, query);
  }

  async findProduct(slug: string) {
    const product = await this.prisma.product.findFirst({
      where: { slug, ...visible },
      select: publicProduct,
    });
    if (!product) {
      throw new NotFoundException('Producto no disponible');
    }
    return product;
  }

  // Solo categorías que tienen al menos un producto visible
  async findCategories() {
    const categories = await this.prisma.category.findMany({
      where: { products: { some: visible } },
      orderBy: { name: 'asc' },
      select: {
        name: true,
        slug: true,
        _count: { select: { products: { where: visible } } },
      },
    });
    return categories.map(({ _count, ...category }) => ({
      ...category,
      productCount: _count.products,
    }));
  }
}
