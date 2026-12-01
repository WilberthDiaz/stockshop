import { Injectable, NotFoundException } from '@nestjs/common';
import { slugify } from '../common/slugify';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateCategoryDto) {
    return this.prisma.category.create({
      data: { ...dto, slug: slugify(dto.slug ?? dto.name) },
    });
  }

  findAll() {
    return this.prisma.category.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { products: true } } },
    });
  }

  async findOne(id: number) {
    const category = await this.prisma.category.findUnique({
      where: { id },
      include: { _count: { select: { products: true } } },
    });
    if (!category) {
      throw new NotFoundException(`La categoría ${id} no existe`);
    }
    return category;
  }

  async update(id: number, dto: UpdateCategoryDto) {
    await this.findOne(id);
    return this.prisma.category.update({
      where: { id },
      data: { ...dto, ...(dto.slug && { slug: slugify(dto.slug) }) },
    });
  }

  async remove(id: number) {
    await this.findOne(id);
    // Los productos de esta categoría quedan sin categoría (onDelete: SetNull)
    return this.prisma.category.delete({ where: { id } });
  }
}
