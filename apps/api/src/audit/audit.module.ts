import { Global, Module } from '@nestjs/common';
import { AuditService } from './audit.service';

// Global: cualquier módulo puede registrar acciones sin importarlo
@Global()
@Module({
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}
