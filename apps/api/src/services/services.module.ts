import { Module } from '@nestjs/common';
import { AdminServicesController } from './admin-services.controller';
import { ServicesService } from './services.service';

@Module({
  controllers: [AdminServicesController],
  providers: [ServicesService],
  exports: [ServicesService],
})
export class ServicesModule {}
