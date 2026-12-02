import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Response } from 'express';
import { AuthGuard, type RequestWithUser } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { OptionalAuthGuard } from '../auth/optional-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { SESSION_COOKIE, sessionCookieOptions } from '../auth/session-cookie';
import type { SessionUser } from '../auth/session-user';
import { CustomerOrdersService } from './customer-orders.service';
import { CreateServiceRequestDto } from './dto/create-service-request.dto';

// Pedir un servicio desde /servicios (pública). Sin sesión crea la cuenta del
// cliente y lo deja conectado. Máximo 5 por minuto, como el login.
@Controller('service-requests')
export class ServiceRequestsController {
  constructor(private readonly orders: CustomerOrdersService) {}

  @Post()
  @HttpCode(201)
  @UseGuards(OptionalAuthGuard, ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async create(
    @Req() req: RequestWithUser,
    @Body() dto: CreateServiceRequestDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { session, ...result } = await this.orders.create(req.user, dto);
    if (session) {
      res.cookie(
        SESSION_COOKIE,
        session.token,
        sessionCookieOptions(session.maxAgeMs),
      );
    }
    return result;
  }
}

// "Mis servicios": solo el cliente dueño de cada orden
@UseGuards(AuthGuard, RolesGuard)
@Roles('CUSTOMER')
@Controller('me/service-orders')
export class MyServiceOrdersController {
  constructor(private readonly orders: CustomerOrdersService) {}

  @Get()
  list(@CurrentUser() me: SessionUser) {
    return this.orders.listMine(me);
  }

  @Get('last-address')
  lastAddress(@CurrentUser() me: SessionUser) {
    return this.orders.lastAddress(me);
  }

  @Get(':id')
  findOne(
    @CurrentUser() me: SessionUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.orders.findMine(me, id);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  cancel(
    @CurrentUser() me: SessionUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.orders.cancelMine(me, id);
  }
}
