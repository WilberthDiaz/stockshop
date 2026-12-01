import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import type { SessionUser } from '../auth/session-user';
import { CreateBatchDto } from './dto/create-batch.dto';
import { MovementsService } from './movements.service';

// Recepción / salida con lector de código de barras: varias piezas de una vez
@Controller('admin/movements')
@UseGuards(AuthGuard, RolesGuard)
@Roles('ADMIN', 'SUPERADMIN')
export class BatchMovementsController {
  constructor(private readonly movementsService: MovementsService) {}

  @Post('batch')
  registerBatch(
    @CurrentUser() actor: SessionUser,
    @Body() dto: CreateBatchDto,
  ) {
    return this.movementsService.registerBatch(actor, dto);
  }
}
