import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import type { SessionUser } from '../auth/session-user';
import { AdminOrdersService } from './admin-orders.service';
import {
  AdminOrdersQueryDto,
  AssignOrderDto,
  CancelOrderDto,
  CreateShopOrderDto,
  OrderNoteDto,
} from './dto/admin-orders.dto';

// Órdenes de servicio en el panel: solo personal con sesión
@UseGuards(AuthGuard, RolesGuard)
@Roles('ADMIN', 'SUPERADMIN')
@Controller('admin')
export class AdminOrdersController {
  constructor(private readonly orders: AdminOrdersService) {}

  @Get('service-orders')
  list(@Query() query: AdminOrdersQueryDto) {
    return this.orders.list(query);
  }

  @Get('service-orders/count-new')
  countNew() {
    return this.orders.countNew();
  }

  @Get('service-orders/:id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.orders.findOne(id);
  }

  // "Nueva orden de servicio" (cliente en el taller o por teléfono)
  @Post('service-orders')
  create(@CurrentUser() actor: SessionUser, @Body() dto: CreateShopOrderDto) {
    return this.orders.createShopOrder(actor, dto);
  }

  @Patch('service-orders/:id/assign')
  assign(
    @CurrentUser() actor: SessionUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AssignOrderDto,
  ) {
    return this.orders.assign(actor, id, dto);
  }

  @Post('service-orders/:id/advance')
  @HttpCode(200)
  advance(
    @CurrentUser() actor: SessionUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.orders.advance(actor, id);
  }

  @Post('service-orders/:id/cancel')
  @HttpCode(200)
  cancel(
    @CurrentUser() actor: SessionUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CancelOrderDto,
  ) {
    return this.orders.cancel(actor, id, dto);
  }

  @Patch('service-orders/:id/note')
  setNote(
    @CurrentUser() actor: SessionUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: OrderNoteDto,
  ) {
    return this.orders.setNote(actor, id, dto);
  }

  // ?serviceId=2: primero los que atienden ese servicio
  @Get('technicians')
  technicians(@Query('serviceId') serviceId?: string) {
    const id = Number(serviceId);
    return this.orders.technicians(
      Number.isInteger(id) && id > 0 ? id : undefined,
    );
  }
}
