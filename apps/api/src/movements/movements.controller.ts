import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import type { SessionUser } from '../auth/session-user';
import { PaginationQueryDto } from '../common/pagination';
import { CreateMovementDto } from './dto/create-movement.dto';
import { MovementsService } from './movements.service';

// Entradas, salidas y ajustes de una pieza. No hay PATCH ni DELETE:
// un movimiento no se edita; un error se corrige con el movimiento contrario.
@Controller('admin/products/:productId/movements')
@UseGuards(AuthGuard, RolesGuard)
@Roles('ADMIN', 'SUPERADMIN')
export class MovementsController {
  constructor(private readonly movementsService: MovementsService) {}

  @Post()
  register(
    @CurrentUser() actor: SessionUser,
    @Param('productId', ParseIntPipe) productId: number,
    @Body() dto: CreateMovementDto,
  ) {
    return this.movementsService.register(actor, productId, dto);
  }

  @Get()
  findByProduct(
    @Param('productId', ParseIntPipe) productId: number,
    @Query() query: PaginationQueryDto,
  ) {
    return this.movementsService.findByProduct(productId, query);
  }
}
