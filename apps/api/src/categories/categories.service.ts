import { Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { SessionUser } from '../auth/session-user';
import { slugify } from '../common/slugify';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@Injectable()
export class CategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  create(actor: SessionUser, dto: CreateCategoryDto) {
    return this.prisma.$transaction(async (tx) => {
      const category = await tx.category.create({
        data: { ...dto, slug: slugify(dto.slug ?? dto.name) },
      });
      await this.audit.record(tx, {
        userId: actor.id,
        action: 'CATEGORY_CREATED',
        entityType: 'category',
        entityId: category.id,
        summary: `Creó la categoría ${category.name}`,
      });
      return category;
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

  async update(actor: SessionUser, id: number, dto: UpdateCategoryDto) {
    const current = await this.findOne(id);
    const data = { ...dto, ...(dto.slug && { slug: slugify(dto.slug) }) };

    const changes: Record<string, { from: unknown; to: unknown }> = {};
    for (const field of ['name', 'slug', 'description'] as const) {
      if (data[field] !== undefined && data[field] !== current[field]) {
        changes[field] = { from: current[field], to: data[field] };
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const category = await tx.category.update({ where: { id }, data });
      if (Object.keys(changes).length > 0) {
        await this.audit.record(tx, {
          userId: actor.id,
          action: 'CATEGORY_UPDATED',
          entityType: 'category',
          entityId: id,
          summary: `Editó la categoría ${category.name}`,
          changes,
        });
      }
      return category;
    });
  }

  async remove(actor: SessionUser, id: number) {
    const category = await this.findOne(id);
    const affected = category._count.products;
    await this.prisma.$transaction(async (tx) => {
      // Los productos de esta categoría quedan sin categoría (onDelete: SetNull)
      await tx.category.delete({ where: { id } });
      await this.audit.record(tx, {
        userId: actor.id,
        action: 'CATEGORY_DELETED',
        entityType: 'category',
        entityId: id,
        summary:
          `Borró la categoría ${category.name}` +
          (affected > 0
            ? ` (${affected === 1 ? '1 producto quedó' : `${affected} productos quedaron`} sin categoría)`
            : ''),
      });
    });
  }
}
