import { Module } from '@nestjs/common';
import { ServicesModule } from '../services/services.module';
import { StoreController } from './store.controller';
import { StoreService } from './store.service';

@Module({
  imports: [ServicesModule],
  controllers: [StoreController],
  providers: [StoreService],
})
export class StoreModule {}
