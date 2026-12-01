import { Module } from '@nestjs/common';
import { BatchMovementsController } from './batch.controller';
import { MovementsController } from './movements.controller';
import { MovementsService } from './movements.service';

@Module({
  controllers: [MovementsController, BatchMovementsController],
  providers: [MovementsService],
  exports: [MovementsService],
})
export class MovementsModule {}
