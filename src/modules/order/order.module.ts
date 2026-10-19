import { Module } from '@nestjs/common';

import { RepositoriesModule } from '../../repositories/repositories.module';
import { OrderSettlementService } from './order-settlement.service';
import { OrderController } from './order.controller';
import { OrderService } from './order.service';

@Module({
  imports: [RepositoriesModule],
  controllers: [OrderController],
  providers: [OrderService, OrderSettlementService],
  exports: [OrderService],
})
export class OrderModule {}
