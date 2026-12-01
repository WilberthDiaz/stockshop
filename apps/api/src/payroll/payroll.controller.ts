import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import type { SessionUser } from '../auth/session-user';
import {
  CreatePayrollWeekDto,
  ReceiptSettingsDto,
  UpdatePayrollLineDto,
} from './dto/payroll.dto';
import { PayrollService } from './payroll.service';

// Nómina semanal: el admin crea, captura y cierra; solo el superusuario reabre.
@Controller('admin')
@UseGuards(AuthGuard, RolesGuard)
@Roles('ADMIN', 'SUPERADMIN')
export class PayrollController {
  constructor(private readonly payrollService: PayrollService) {}

  @Get('payroll')
  list() {
    return this.payrollService.list();
  }

  @Post('payroll')
  create(@CurrentUser() actor: SessionUser, @Body() dto: CreatePayrollWeekDto) {
    return this.payrollService.create(actor, dto.startDate);
  }

  @Get('payroll/:id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.payrollService.findOne(id);
  }

  @Patch('payroll/:id/lines/:lineId')
  updateLine(
    @CurrentUser() actor: SessionUser,
    @Param('id', ParseIntPipe) id: number,
    @Param('lineId', ParseIntPipe) lineId: number,
    @Body() dto: UpdatePayrollLineDto,
  ) {
    return this.payrollService.updateLine(actor, id, lineId, dto);
  }

  @Post('payroll/:id/close')
  @HttpCode(200)
  close(
    @CurrentUser() actor: SessionUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.payrollService.close(actor, id);
  }

  @Post('payroll/:id/reopen')
  @HttpCode(200)
  @Roles('SUPERADMIN')
  reopen(
    @CurrentUser() actor: SessionUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.payrollService.reopen(actor, id);
  }

  // Encabezado de los recibos (nombre del negocio, propietario, RFC)
  @Get('payroll-settings')
  getSettings() {
    return this.payrollService.getSettings();
  }

  @Put('payroll-settings')
  @Roles('SUPERADMIN')
  saveSettings(@Body() dto: ReceiptSettingsDto) {
    return this.payrollService.saveSettings(dto);
  }
}
