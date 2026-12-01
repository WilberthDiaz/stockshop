import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { AuditQueryService } from './audit-query.service';
import { AuditQueryDto } from './dto/audit-query.dto';

// Solo el superusuario ve quién hizo qué
@Controller('admin/audit')
@UseGuards(AuthGuard, RolesGuard)
@Roles('SUPERADMIN')
export class AuditController {
  constructor(private readonly auditQuery: AuditQueryService) {}

  @Get()
  findAll(@Query() query: AuditQueryDto) {
    return this.auditQuery.findAll(query);
  }
}
