import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AdminOrdersController } from './admin-orders.controller';
import { AdminOrdersService } from './admin-orders.service';
import {
  MyServiceOrdersController,
  ServiceRequestsController,
} from './customer-orders.controller';
import { CustomerOrdersService } from './customer-orders.service';

@Module({
  imports: [AuthModule],
  controllers: [
    ServiceRequestsController,
    MyServiceOrdersController,
    AdminOrdersController,
  ],
  providers: [CustomerOrdersService, AdminOrdersService],
})
export class ServiceOrdersModule {}
