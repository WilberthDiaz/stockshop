import {
  Body,
  Controller,
  Delete,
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
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UsersService } from './users.service';

// Admins y superusuario entran. El servicio decide qué puede hacer cada uno:
// el admin solo crea admins y les restablece la contraseña.
@Controller('admin/users')
@UseGuards(AuthGuard, RolesGuard)
@Roles('ADMIN', 'SUPERADMIN')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  // ?role=CUSTOMER lista a los clientes (para darles contraseña nueva)
  @Get()
  findAll(@Query('role') role?: string) {
    return this.usersService.findAll(
      role === 'CUSTOMER' ? 'CUSTOMER' : undefined,
    );
  }

  @Post()
  create(@CurrentUser() actor: SessionUser, @Body() dto: CreateUserDto) {
    return this.usersService.create(actor, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser() actor: SessionUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateUserDto,
  ) {
    return this.usersService.update(actor, id, dto);
  }

  // Solo el superusuario elimina. No borra la fila: la auditoría la necesita.
  @Delete(':id')
  @HttpCode(204)
  @Roles('SUPERADMIN')
  remove(
    @CurrentUser() actor: SessionUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.usersService.remove(actor, id);
  }
}
