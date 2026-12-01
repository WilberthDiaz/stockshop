import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { SessionUser } from '../auth/session-user';
import { pageArgs, paginate, PaginationQueryDto } from '../common/pagination';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '../generated/prisma/client';
import { CreateBatchDto } from './dto/create-batch.dto';
import { CreateMovementDto } from './dto/create-movement.dto';
import { deltaFor, REASON_LABEL, validateMovement } from './movement-rules';

const TYPE_LABEL = { ENTRADA: 'Entrada', SALIDA: 'Salida', AJUSTE: 'Ajuste' };

const movementSelect = {
  id: true,
  type: true,
  reason: true,
  quantity: true,
  stockBefore: true,
  stockAfter: true,
  note: true,
  createdAt: true,
  user: { select: { id: true, name: true } },
} as const;

@Injectable()
export class MovementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async register(
    actor: SessionUser,
    productId: number,
    dto: CreateMovementDto,
  ) {
    const { note } = validateMovement(dto);
    return this.prisma.$transaction((tx) =>
      this.applyInTx(tx, actor, productId, dto, note, false),
    );
  }

  // Lo que se escaneó con el lector: varias piezas con el mismo motivo y nota.
  // Todo o nada: si una salida no alcanza, no se registra ninguna.
  async registerBatch(actor: SessionUser, dto: CreateBatchDto) {
    const { note } = validateMovement({
      type: dto.type,
      reason: dto.reason,
      quantity: 1,
      note: dto.note,
    });

    // El mismo producto escaneado varias veces cuenta como un solo renglón
    const totals = new Map<number, number>();
    for (const item of dto.items) {
      totals.set(
        item.productId,
        (totals.get(item.productId) ?? 0) + item.quantity,
      );
    }
    // Se bloquean en orden de id: dos recepciones al mismo tiempo no se traban
    const rows = [...totals.entries()].sort(([a], [b]) => a - b);

    return this.prisma.$transaction(async (tx) => {
      const movements: Awaited<ReturnType<MovementsService['applyInTx']>>[] =
        [];
      for (const [productId, quantity] of rows) {
        movements.push(
          await this.applyInTx(
            tx,
            actor,
            productId,
            { type: dto.type, reason: dto.reason, quantity },
            note,
            true,
          ),
        );
      }
      return movements;
    });
  }

  // Un movimiento dentro de una transacción abierta
  private async applyInTx(
    tx: Prisma.TransactionClient,
    actor: SessionUser,
    productId: number,
    dto: CreateMovementDto,
    note: string | null,
    nameInConflict: boolean,
  ) {
    // FOR UPDATE bloquea la fila hasta terminar la transacción: si dos personas
    // registran al mismo tiempo, la segunda espera y ve la existencia ya cambiada.
    const [product] = await tx.$queryRaw<
      { id: number; name: string; stock: number }[]
    >`SELECT id, name, stock FROM products WHERE id = ${productId} FOR UPDATE`;
    if (!product) {
      throw new NotFoundException(`El producto ${productId} no existe`);
    }

    const delta = deltaFor(dto, product.stock);
    const stockAfter = product.stock + delta;
    if (stockAfter < 0) {
      const pieces =
        product.stock === 1
          ? 'Solo hay 1 pieza'
          : `Solo hay ${product.stock} piezas`;
      throw new ConflictException(
        nameInConflict ? `${pieces} de ${product.name}` : pieces,
      );
    }

    await tx.product.update({
      where: { id: productId },
      data: { stock: stockAfter },
    });
    const movement = await tx.stockMovement.create({
      data: {
        productId,
        type: dto.type,
        reason: dto.reason,
        quantity: delta,
        stockBefore: product.stock,
        stockAfter,
        note,
        userId: actor.id,
      },
      select: movementSelect,
    });

    // "Salida de 1 · Compresor (Uso en reparación: Refri del Sr. Pérez)"
    const amount = dto.type === 'AJUSTE' ? delta : Math.abs(delta);
    const why = REASON_LABEL[dto.reason] + (note ? `: ${note}` : '');
    await this.audit.record(tx, {
      userId: actor.id,
      action: 'STOCK_MOVEMENT',
      entityType: 'product',
      entityId: productId,
      summary: `${TYPE_LABEL[dto.type]} de ${amount} · ${product.name} (${why})`,
      changes: { stock: { from: product.stock, to: stockAfter } },
    });
    return movement;
  }

  // Historial de una pieza, del más reciente al más viejo
  async findByProduct(productId: number, query: PaginationQueryDto) {
    // Un producto que no existe responde 404, no una lista vacía
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      select: { id: true },
    });
    if (!product) {
      throw new NotFoundException(`El producto ${productId} no existe`);
    }
    const where = { productId };
    const [data, total] = await this.prisma.$transaction([
      this.prisma.stockMovement.findMany({
        where,
        select: movementSelect,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        ...pageArgs(query),
      }),
      this.prisma.stockMovement.count({ where }),
    ]);
    return paginate(data, total, query);
  }
}
